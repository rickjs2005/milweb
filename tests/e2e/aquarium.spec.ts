import { expect, test, type Page } from "@playwright/test";
import { enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

// Numbers from src/game/world/layout/floors.json (the office's `aquarium` and its stand).
const LIFT = { z: [-6.3, -10.8] };
const STAND = { x0: -1.62, x1: -0.9, z0: -12.15, z1: -9.45 };
/** Where one stands to look into it: by its long glass on the room's side. */
const WATCH = { x: -0.12, z: -10.8 };
const FLOOR_Y = 108;

const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

const prompt = (page: Page) => page.getByTestId("interact-prompt");
/** What the HUD says of the tank: who is there for it, how many fish at the glass, how many hiding. */
const tank = async (page: Page) => {
  const [who = "", glass = "0", hiding = "0"] = ((await hud(page).getAttribute("data-tank")) ?? "").split(":");
  return { who, glass: Number(glass), hiding: Number(hiding) };
};

/** By the menu to the office, out of the cabin by the second lift, and across the room to the tank. */
async function toTheTank(page: Page) {
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("go-office").click();
  await expect(hud(page)).toHaveAttribute("data-place", "office", { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
  expect((await walkTo(page, { x: 10, z: LIFT.z[0] })).reached).toBe(true);
  expect((await walkTo(page, { x: 10, z: LIFT.z[1] })).reached).toBe(true);
  expect((await walkTo(page, { x: 2.4, z: WATCH.z }, { run: true })).reached).toBe(true);
  expect((await walkTo(page, WATCH, { tolerance: 0.35 })).reached).toBe(true);
}

test.describe("the office's aquarium", () => {
  test.beforeEach(async ({ page }) => {
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("stands in the way of nobody, stops a body at its glass, and is looked into: the fish come to the visitor", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheTank(page);
    // By its glass the key offers to look into it, and the tank knows somebody is there.
    await expect(prompt(page)).toHaveAttribute("data-kind", "aquarium");
    await expect.poll(async () => (await tank(page)).who).toBe("near");

    // Straight at it: the body stops at the glass, on the room's side.
    const stopped = await walkTo(page, { x: (STAND.x0 + STAND.x1) / 2, z: WATCH.z }, { timeout: 8_000 });
    expect(stopped.reached).toBe(false);
    expect(stopped.at.x).toBeGreaterThan(STAND.x1);
    expect(stopped.at.y).toBeCloseTo(FLOOR_Y, 1);
    expect((await walkTo(page, WATCH, { tolerance: 0.35 })).reached).toBe(true);

    // Looking in: the camera goes down to the water, a bar says what lives there, and some of the
    // fish come over to the glass.
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("aquarium-panel")).toBeVisible();
    await expect.poll(async () => (await tank(page)).who).toBe("watch");
    await expect.poll(async () => (await tank(page)).glass, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);

    // Escape gives the visitor back their character, where they stood.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("aquarium-panel")).toHaveCount(0);
    await expect.poll(async () => (await tank(page)).who).toBe("near");
    const back = await player(page);
    expect(Math.hypot(back.x - WATCH.x, back.z - WATCH.z)).toBeLessThan(0.6);
    expect(errors).toEqual([]);
  });
});
