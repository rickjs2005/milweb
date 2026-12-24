import { expect, test, type Page } from "@playwright/test";
import { camera, dragView, enterSelection, hud, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

/**
 * The night outside (src/game/world/night): the Moon at the end of the avenue, and the falling
 * star that goes by for whoever stops and looks at it for five seconds. The HUD only says what
 * the sky is doing; there is nothing here, or anywhere, that makes it happen sooner. The long
 * waits (45 to 90 seconds of the terrace) are tested against a clock of their own in
 * tests/unit/night.test.ts.
 */
const SOFTWARE = "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";
const CITY = Math.PI;
/** Radians of view per CSS pixel dragged (camera/follow.ts). */
const PER_PIXEL = 0.0046;

interface Night {
  seen: boolean;
  count: number;
  flying: boolean;
  focused: number;
  moon: number;
}
const night = async (page: Page): Promise<Night> => {
  const [seen, count, flying, focused, moon] = ((await hud(page).getAttribute("data-night")) ?? "").split(":").map(Number);
  return { seen: seen === 1, count: count ?? 0, flying: flying === 1, focused: focused ?? 0, moon: moon ?? 0 };
};

/** Turns the view with the mouse until it looks where it is asked to. */
async function look(page: Page, yaw: number, pitch: number) {
  const { width, height } = page.viewportSize()!;
  for (let attempt = 0; attempt < 14; attempt += 1) {
    const at = await camera(page);
    const aside = Math.atan2(Math.sin(yaw - at.yaw), Math.cos(yaw - at.yaw));
    const over = pitch - at.pitch;
    if (Math.abs(aside) < 0.03 && Math.abs(over) < 0.03) return;
    const within = (value: number, most: number) => Math.max(-most, Math.min(most, value));
    await dragView(page, within(-aside / PER_PIXEL, width * 0.6), within(over / PER_PIXEL, height * 0.3));
    await page.waitForTimeout(260);
  }
  throw new Error("The view could not be turned to where it was asked.");
}

/** Out of the plaza, up the stairs, and still. */
async function toTheTerrace(page: Page) {
  expect((await walkTo(page, { x: 0, z: 4.6 }, { run: true })).reached).toBe(true);
  await expect(hud(page)).toHaveAttribute("data-zone", "terrace");
}

test.describe("the night outside", () => {
  test("a star falls after five seconds on end of looking at the Moon, once @responsive", async ({ page }) => {
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheTerrace(page);
    await look(page, CITY, 0);
    await expect.poll(async () => (await night(page)).moon).toBeGreaterThan(0.5);

    // Four seconds, and a look aside: nothing falls, and the count is gone.
    await expect.poll(async () => (await night(page)).focused, { timeout: 8_000, intervals: [60] }).toBeGreaterThan(3.6);
    await dragView(page, 160);
    await expect.poll(async () => (await night(page)).focused, { intervals: [60] }).toBe(0);
    expect((await night(page)).count).toBe(0);

    // Back on the Moon it takes its five seconds again.
    await look(page, CITY, 0);
    await expect.poll(async () => (await night(page)).focused, { intervals: [60] }).toBeGreaterThan(0);
    const from = Date.now() - (await night(page)).focused * 1000;
    await expect.poll(async () => (await night(page)).count, { timeout: 12_000, intervals: [60] }).toBe(1);
    expect(Date.now() - from).toBeGreaterThan(4_600);
    expect((await night(page)).seen).toBe(true);

    // It is gone in under a second, and looking on brings no other.
    await expect.poll(async () => (await night(page)).flying, { timeout: 2_500 }).toBe(false);
    await page.waitForTimeout(6_500);
    expect(await night(page)).toMatchObject({ count: 1, flying: false, focused: 0 });
    expect(errors).toEqual([]);
  });

  test("the look does not count with the menu open, with the page hidden or on the move", async ({ page }) => {
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheTerrace(page);
    await look(page, CITY, 0);
    const counting = () => expect.poll(async () => (await night(page)).focused, { timeout: 6_000, intervals: [60] }).toBeGreaterThan(1.5);
    const stopped = () => expect.poll(async () => (await night(page)).focused, { intervals: [60] }).toBe(0);

    await counting();
    await page.getByTestId("menu-toggle").click();
    await stopped();
    await page.waitForTimeout(1_200);
    expect((await night(page)).focused).toBe(0);
    await page.keyboard.press("Escape");

    await counting();
    // The browser of the tests is never hidden for real: the page is told that it is.
    const hide = (hidden: boolean) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await hide(true);
    await stopped();
    await hide(false);

    await counting();
    await page.keyboard.down("KeyD");
    await stopped();
    await page.keyboard.up("KeyD");
    expect((await night(page)).count).toBe(0);
  });

  test("somebody who asked for less motion has the Moon, and a sky that stays still", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await enterSelection(page, "/?quality=low");
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheTerrace(page);
    await look(page, CITY, 0);
    await expect.poll(async () => (await night(page)).moon).toBeGreaterThan(0.5);
    await page.waitForTimeout(6_500);
    expect(await night(page)).toMatchObject({ seen: false, count: 0, focused: 0, flying: false });
  });

  test("what was seen stays seen after a visit to a floor", async ({ page }) => {
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheTerrace(page);
    await look(page, CITY, 0);
    await expect.poll(async () => (await night(page)).count, { timeout: 15_000 }).toBe(1);

    const go = async (stop: string) => {
      await page.getByTestId("menu-toggle").click();
      await page.getByTestId(`go-${stop}`).click();
      await expect(hud(page)).toHaveAttribute("data-place", stop, { timeout: 60_000 });
      await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    };
    await go("projects");
    expect((await night(page)).flying).toBe(false);
    await go("ground");
    expect(await night(page)).toMatchObject({ seen: true, count: 1, flying: false });
    expect(errors).toEqual([]);
  });
});
