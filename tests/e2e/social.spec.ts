import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  camera,
  dragView,
  enterSelection,
  holdMouse,
  hud,
  player,
  pointerHint,
  rendersInSoftware,
  startPlaying,
  trackErrors,
  walkTo,
} from "./helpers";

// Numbers from src/game/world/layout/hq-layout.json and floors.json (see places.ts: socialAt).
const LIFT = { z: [-6.3, -10.8] };
const FLOOR_Y = 108;
/** Where one stands to use each thing. */
const STAND = {
  linkedin: { x: 10.2, z: -15.6 },
  instagram: { x: 7.2, z: -14.85 },
  youtube: { x: -5.4, z: -15.05 },
  github: { x: -9.3, z: -5.25 },
  whatsapp: { x: 2.21, z: -11.75 },
} as const;
/** Where each network lives: the light site's own addresses (src/data/social.ts). */
const ADDRESS = {
  linkedin: /^https:\/\/www\.linkedin\.com\/in\/[a-z0-9-]+$/,
  instagram: /^https:\/\/www\.instagram\.com\/milweb01\/$/,
  github: /^https:\/\/github\.com\/rickjs2005$/,
  whatsapp: /^https:\/\/wa\.me\/\d{10,15}\?text=/,
} as const;

const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

const card = (page: Page) => page.getByTestId("social-card");
const prompt = (page: Page) => page.getByTestId("interact-prompt");

/** Nothing of this suite goes out to the networks themselves: every one of them answers from here. */
async function stubNetworks(context: BrowserContext) {
  await context.route(/^https:\/\/([a-z0-9-]+\.)?(linkedin\.com|instagram\.com|github\.com|youtube\.com|wa\.me|whatsapp\.com)\//, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>stub</title>" }),
  );
}

/** Does something that opens a tab, and says where the tab went. The tab is shut again. */
async function opened(page: Page, act: () => Promise<unknown>): Promise<string> {
  const [tab] = await Promise.all([page.context().waitForEvent("page", { timeout: 15_000 }), act()]);
  await tab.waitForLoadState("domcontentloaded").catch(() => {});
  const url = tab.url();
  await tab.close();
  await page.bringToFront();
  return url;
}

/** By the menu to the office, and out of the cabin into the room. */
async function intoTheOffice(page: Page) {
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("go-office").click();
  await expect(hud(page)).toHaveAttribute("data-place", "office", { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
  // The menu's ride arrives in the first cabin.
  expect((await walkTo(page, { x: 10, z: LIFT.z[0] })).reached).toBe(true);
}

/** Turns the view until it looks at the back wall (a yaw of 0 looks along -z). */
async function faceTheBackWall(page: Page) {
  for (let turn = 0; turn < 6; turn += 1) {
    const { yaw } = await camera(page);
    const off = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    if (Math.abs(off) < 0.06) return;
    // A dragged pixel turns the view by about 4.6 thousandths of a radian, the other way.
    await dragView(page, Math.max(-420, Math.min(420, Math.round(off / 0.0046))));
    await page.waitForTimeout(250);
  }
  expect(Math.abs(Math.atan2(Math.sin((await camera(page)).yaw), Math.cos((await camera(page)).yaw)))).toBeLessThan(0.12);
}

/**
 * Moves the mouse about a part of the screen, as somebody looking for a thing would, until the
 * card says the thing under it is `network`.
 * @returns the point it was found at
 */
async function pointAt(
  page: Page,
  network: string,
  region: { x0: number; x1: number; y0: number; y1: number },
): Promise<{ x: number; y: number }> {
  for (let y = region.y0; y <= region.y1; y += 24) {
    for (let x = region.x0; x <= region.x1; x += 24) {
      await page.mouse.move(x, y, { steps: 2 });
      await page.waitForTimeout(120);
      if ((await card(page).getAttribute("data-network", { timeout: 250 }).catch(() => null)) === network) return { x, y };
    }
  }
  throw new Error(`No point of the region is over "${network}".`);
}

test.describe("the things that lead to Rick's networks", () => {
  test.beforeEach(async ({ page, context }) => {
    await stubNetworks(context);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("in the office each says where it leads, and the key opens it in another tab", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheOffice(page);
    await expect(card(page)).toHaveCount(0);

    // The plate on the wall by the lifts: LinkedIn.
    expect((await walkTo(page, STAND.linkedin, { run: true })).reached).toBe(true);
    await expect(card(page)).toHaveAttribute("data-network", "linkedin");
    await expect(card(page)).toContainText("LinkedIn");
    await expect(card(page)).toContainText("Conheça a trajetória.");
    // A thing with a card of its own has no one-line prompt as well.
    await expect(prompt(page)).toHaveCount(0);
    const link = card(page).getByTestId("social-open");
    await expect(link).toHaveAttribute("href", ADDRESS.linkedin);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(link).toContainText("Abrir o perfil");
    await expect(link.locator("kbd")).toHaveText("E");
    expect(await opened(page, () => page.keyboard.press("KeyE"))).toMatch(ADDRESS.linkedin);
    // The visitor is where they were, and the game goes on.
    expect((await player(page)).y).toBeCloseTo(FLOOR_Y, 1);

    // The photographs over the bench: Instagram.
    expect((await walkTo(page, STAND.instagram)).reached).toBe(true);
    await expect(card(page)).toHaveAttribute("data-network", "instagram");
    await expect(card(page).getByTestId("social-open")).toHaveAttribute("href", ADDRESS.instagram);

    // The screen in the shelving: YouTube. It opens the channel when the channel has an
    // address, and says so when it has none yet: either way it never opens something else.
    expect((await walkTo(page, STAND.youtube, { run: true })).reached).toBe(true);
    await expect(card(page)).toHaveAttribute("data-network", "youtube");
    await expect(card(page)).toContainText("YouTube");
    const channel = card(page).getByTestId("social-open");
    if ((await channel.count()) > 0) {
      await expect(channel).toHaveAttribute("href", /^https:\/\/(www\.)?youtube\.com\//);
    } else {
      await expect(card(page).getByTestId("social-soon")).toBeVisible();
      const tabs = page.context().pages().length;
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(700);
      expect(page.context().pages()).toHaveLength(tabs);
    }

    // The computer on the desk: GitHub. And in front of whoever keeps the room, the talk.
    expect((await walkTo(page, STAND.github, { run: true })).reached).toBe(true);
    await expect(card(page)).toHaveAttribute("data-network", "github");
    await expect(card(page).getByTestId("social-open")).toHaveAttribute("href", ADDRESS.github);
    expect(await opened(page, () => page.keyboard.press("KeyE"))).toMatch(ADDRESS.github);
    expect((await walkTo(page, { x: -7.6, z: -5.8 })).reached).toBe(true);
    await expect(card(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "contact");
    expect(errors).toEqual([]);
  });

  test("the host of the office is there, and says hello by the visitor's name", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    // A name given at the door (the selection's field writes the same store).
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("change-character").click();
    await page.getByTestId("visitor-name").fill("Ana Clara");
    await startPlaying(page);
    await intoTheOffice(page);

    const hello = page.getByTestId("host-hello");
    await expect(hello).toHaveCount(0);
    // Across the room towards the desk: within a few steps of it he waves.
    expect((await walkTo(page, { x: -1, z: -6.6 }, { run: true })).reached).toBe(true);
    await expect(hello).toBeVisible();
    await expect(hello).toContainText("Rick");
    await expect(hello).toContainText("Olá, Ana Clara!");
    await expect(page.getByTestId("greeter-hello")).toHaveCount(0);
    // Nobody walks through him: straight at where he stands, the body stops short.
    const stopped = await walkTo(page, { x: -7.65, z: -2.16 }, { timeout: 15_000, tolerance: 0.2 });
    expect(stopped.reached).toBe(false);
    expect(errors).toEqual([]);
  });

  test("a free mouse points at them: a hand, the card, a click that opens; a click elsewhere takes the mouse", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheOffice(page);
    // In the aisle, looking at the wall the photographs and the plate hang on.
    expect((await walkTo(page, { x: 8.3, z: -12.4 }, { tolerance: 0.3 })).reached).toBe(true);
    await faceTheBackWall(page);
    const scene = page.locator("canvas").first();

    // Over a photograph, left of the character: a hand, and where it leads.
    await page.mouse.move(560, 300, { steps: 6 });
    await expect(card(page)).toHaveAttribute("data-network", "instagram");
    await expect(scene).toHaveCSS("cursor", "pointer");
    // Nothing else is within reach here, so the key is the pointed thing's too.
    await expect(card(page).locator("kbd")).toHaveText("E");
    // Over the plate, to the right of the photographs.
    const plate = await pointAt(page, "linkedin", { x0: 760, x1: 1120, y0: 330, y1: 470 });
    await expect(card(page)).toHaveAttribute("data-network", "linkedin");
    // Over bare wall: nothing, and the cursor is the arrow again.
    await page.mouse.move(330, 120, { steps: 6 });
    await expect(card(page)).toHaveCount(0);
    await expect(scene).not.toHaveCSS("cursor", "pointer");

    // A click on the thing opens it, and does not hand the mouse to the scene.
    await page.mouse.move(plate.x, plate.y, { steps: 6 });
    await expect(card(page)).toHaveAttribute("data-network", "linkedin");
    expect(await opened(page, () => page.mouse.click(plate.x, plate.y))).toMatch(ADDRESS.linkedin);
    await expect(pointerHint(page)).toHaveAttribute("data-pointer", "free");

    // From the thing onto its card: the card stays, and its link is the same way out.
    await page.mouse.move(plate.x, plate.y, { steps: 6 });
    await expect(card(page)).toHaveAttribute("data-network", "linkedin");
    const link = card(page).getByTestId("social-open");
    const box = (await link.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
    await expect(card(page)).toHaveAttribute("data-network", "linkedin");
    expect(await opened(page, () => link.click())).toMatch(ADDRESS.linkedin);

    // A click on the scene anywhere else still takes the mouse; and with the mouse held, a click
    // uses what is within reach.
    await page.mouse.move(330, 120, { steps: 6 });
    await expect(card(page)).toHaveCount(0);
    if (await holdMouse(page)) {
      await expect(pointerHint(page)).toHaveAttribute("data-pointer", "held");
      expect((await walkTo(page, STAND.linkedin)).reached).toBe(true);
      await expect(card(page)).toHaveAttribute("data-network", "linkedin");
      expect(await opened(page, () => page.mouse.click(720, 360))).toMatch(ADDRESS.linkedin);
    }
    expect(errors).toEqual([]);
  });

  test("the phone on the reception's desk starts a WhatsApp conversation; the menu lists the networks", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 0, z: -7 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, STAND.whatsapp)).reached).toBe(true);
    await expect(card(page)).toHaveAttribute("data-network", "whatsapp");
    await expect(card(page)).toContainText("Fale direto com o Rick.");
    await expect(card(page).getByTestId("social-open")).toHaveAttribute("href", ADDRESS.whatsapp);
    const chat = await opened(page, () => page.keyboard.press("KeyE"));
    expect(chat).toMatch(ADDRESS.whatsapp);
    expect(decodeURIComponent(chat)).toContain("Vim da sede da MilWeb");
    // In front of the receptionist it is still her the key talks to.
    expect((await walkTo(page, { x: 0, z: -11.2 })).reached).toBe(true);
    await expect(card(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "reception");

    // For whoever would rather not look for the things: the same addresses, in the menu.
    await page.getByTestId("menu-toggle").click();
    const networks = page.getByTestId("networks");
    for (const id of ["github", "instagram", "whatsapp", "linkedin"] as const) {
      const link = networks.getByTestId(`network-${id}`);
      await expect(link).toHaveAttribute("href", ADDRESS[id]);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", /noopener/);
    }
    // A network with no address is not listed: a link that leads nowhere is worse than none.
    for (const link of await networks.getByRole("link").all()) await expect(link).toHaveAttribute("href", /^https:\/\//);
    expect(await opened(page, () => networks.getByTestId("network-github").click())).toMatch(ADDRESS.github);
    expect(errors).toEqual([]);
  });
});

test.describe("on a touch screen", () => {
  test("a tap points at a thing, and its card carries the link", async ({ browser, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the same scene, with fingers: once is enough");
    test.slow();
    const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 810 }, hasTouch: true });
    const page = await context.newPage();
    try {
      await stubNetworks(context);
      const errors = trackErrors(page);
      await enterSelection(page);
      test.skip(await rendersInSoftware(page), SOFTWARE);
      await startPlaying(page);
      await intoTheOffice(page);
      expect((await walkTo(page, { x: 8.3, z: -12.4 }, { tolerance: 0.3 })).reached).toBe(true);
      await faceTheBackWall(page);
      await page.mouse.move(40, 780);
      await expect(card(page)).toHaveCount(0);

      await page.touchscreen.tap(560, 300);
      await expect(card(page)).toHaveAttribute("data-network", "instagram");
      const link = card(page).getByTestId("social-open");
      await expect(link).toHaveAttribute("href", ADDRESS.instagram);
      // The tap pointed; it did not open anything by itself.
      expect(context.pages()).toHaveLength(1);
      expect(await opened(page, () => link.tap())).toMatch(ADDRESS.instagram);
      // A tap on nothing lets go of it.
      await page.touchscreen.tap(330, 120);
      await expect(card(page)).toHaveCount(0);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test("on a phone the networks are in the menu, and the reception's phone has a link to tap @responsive", async ({
    page,
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    await stubNetworks(context);
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);

    await page.getByTestId("menu-toggle").tap();
    const networks = page.getByTestId("networks");
    await networks.scrollIntoViewIfNeeded();
    for (const id of ["github", "instagram", "whatsapp", "linkedin"] as const) {
      await expect(networks.getByTestId(`network-${id}`)).toHaveAttribute("href", ADDRESS[id]);
    }
    const viewport = page.viewportSize()!;
    const listed = (await networks.getByTestId("network-whatsapp").boundingBox())!;
    expect(listed.height).toBeGreaterThanOrEqual(40);
    expect(listed.x + listed.width).toBeLessThanOrEqual(viewport.width);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("menu-panel")).toHaveCount(0);

    expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 0, z: -7 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, STAND.whatsapp)).reached).toBe(true);
    await expect(card(page)).toHaveAttribute("data-network", "whatsapp");
    const link = card(page).getByTestId("social-open");
    await expect(link).toHaveAttribute("href", ADDRESS.whatsapp);
    // With a finger there is no key to name; the card fits the screen and its link is a full target.
    await expect(link.locator("kbd")).toHaveCount(0);
    const box = (await card(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await opened(page, () => link.tap())).toMatch(ADDRESS.whatsapp);
    expect(errors).toEqual([]);
  });
});
