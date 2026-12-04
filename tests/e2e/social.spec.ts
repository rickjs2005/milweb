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

// Numbers from src/game/world/layout/floors.json (see places.ts: networkIcons, socialOf).
const LIFT = { z: [-6.3, -10.8] };
const FLOOR_Y = 108;
const NETWORKS = ["github", "youtube", "instagram", "whatsapp", "linkedin"] as const;
type Network = (typeof NETWORKS)[number];
/** Where one stands to use each token: in front of it, on the room's side of its table. */
const STAND: Record<Network, { x: number; z: number }> = {
  github: { x: -0.56, z: -5.12 },
  youtube: { x: -1.18, z: -5.12 },
  instagram: { x: -1.8, z: -5.12 },
  whatsapp: { x: -2.42, z: -5.12 },
  linkedin: { x: -3.04, z: -5.12 },
};
/** The same token from the other side of the table: between it and the window. */
const FAR_SIDE = { z: -2.98 };
/** In the room, facing the table from far enough that nothing is within reach: only pointing. */
const ACROSS = { x: -1.8, z: -8.6 };
/** Where each network lives (src/data/social.ts): the light site's addresses, and the channel Rick gave. */
const ADDRESS: Record<Network, RegExp> = {
  github: /^https:\/\/github\.com\/rickjs2005$/,
  youtube: /^https:\/\/www\.youtube\.com\/@rickjs2000$/,
  instagram: /^https:\/\/www\.instagram\.com\/milweb01\/$/,
  whatsapp: /^https:\/\/wa\.me\/\d{10,15}\?text=/,
  linkedin: /^https:\/\/www\.linkedin\.com\/in\/[a-z0-9-]+$/,
};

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
async function intoTheOffice(page: Page, touch = false) {
  const press = (id: string) => (touch ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("menu-toggle");
  await press("go-office");
  await expect(hud(page)).toHaveAttribute("data-place", "office", { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
  // The menu's ride arrives in the first cabin.
  expect((await walkTo(page, { x: 10, z: LIFT.z[0] })).reached).toBe(true);
}

/**
 * In front of a token. The tokens stand half a metre apart and the nearest is the one offered,
 * so "near enough" here is a hand's width: the last of the way is made in short taps of the
 * keys, read against the HUD (which says where the visitor is five times a second).
 */
async function standAt(page: Page, network: Network, side: "room" | "window" = "room") {
  const spot = side === "room" ? STAND[network] : { x: STAND[network].x, z: FAR_SIDE.z };
  await walkTo(page, spot, { tolerance: 0.5, run: true, timeout: 25_000 });
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    const at = await player(page);
    const dx = spot.x - at.x;
    const dz = spot.z - at.z;
    // The tokens are 62 cm apart: within 20 cm of one's own, it is the nearest by a wide margin.
    if (Math.abs(dx) < 0.2 && Math.abs(dz) < 0.4) return;
    // With yaw 0 the camera looks along -z; forward and right turn with it.
    const yaw = at.cameraYaw;
    const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const aside = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const alongView = Math.abs(ahead) > Math.abs(aside);
    const key = alongView ? (ahead > 0 ? "KeyW" : "KeyS") : aside > 0 ? "KeyD" : "KeyA";
    await page.keyboard.down(key);
    // A tap shorter than the way left: it creeps up on the spot instead of swinging across it.
    await page.waitForTimeout(Math.min(260, 40 + Math.max(Math.abs(ahead), Math.abs(aside)) * 300));
    await page.keyboard.up(key);
    await page.waitForTimeout(330);
  }
  const at = await player(page);
  throw new Error(`Could not stand in front of "${network}": at ${at.x.toFixed(2)}, ${at.z.toFixed(2)}.`);
}

/** Turns the view until it looks the way `yaw` says (0 looks along -z, π at the window and the desk). */
async function face(page: Page, yaw: number) {
  const off = async () => {
    const current = (await camera(page)).yaw - yaw;
    return Math.atan2(Math.sin(current), Math.cos(current));
  };
  for (let turn = 0; turn < 8; turn += 1) {
    const by = await off();
    if (Math.abs(by) < 0.06) return;
    // A dragged pixel turns the view by about 4.6 thousandths of a radian, the other way.
    await dragView(page, Math.max(-420, Math.min(420, Math.round(by / 0.0046))));
    await page.waitForTimeout(250);
  }
  expect(Math.abs(await off())).toBeLessThan(0.12);
}

const shown = (page: Page) =>
  page.evaluate(() => document.querySelector('[data-testid="social-card"]')?.getAttribute("data-network") ?? null);

/**
 * Moves the mouse about a part of the screen, as somebody looking for a thing would, until the
 * card says the thing under it is `network`.
 * @returns the point it was found at
 */
async function pointAt(
  page: Page,
  network: Network,
  region: { x0: number; x1: number; y0: number; y1: number },
  step = 20,
): Promise<{ x: number; y: number }> {
  const over = async (x: number, y: number) => {
    await page.mouse.move(x, y, { steps: 2 });
    await page.waitForTimeout(90);
    return (await shown(page)) === network;
  };
  for (let y = region.y0; y <= region.y1; y += step) {
    for (let x = region.x0; x <= region.x1; x += step) {
      if (!(await over(x, y))) continue;
      // The first point over it is on its edge, a hair from its neighbour: go on to its far
      // edge, across and then down, and come back to the middle of it — where a breath of
      // the camera, on a machine that is busy, changes nothing.
      let right = x;
      while (right + step <= region.x1 + 200 && (await over(right + step, y))) right += step;
      const middle = Math.round((x + right) / 2);
      let foot = y;
      while (foot + step <= y + 160 && (await over(middle, foot + step))) foot += step;
      const point = { x: middle, y: Math.round((y + foot) / 2) };
      if (await over(point.x, point.y)) return point;
      await over(x, y);
      return { x, y };
    }
  }
  throw new Error(`No point of the region is over "${network}".`);
}

/** The tokens as seen from ACROSS, facing their table: a band across the middle of the screen. */
const DESK = { x0: 380, x1: 1060, y0: 250, y1: 470 };
/** A point of the screen where there is only glass and the city. */
const NOWHERE = { x: 240, y: 110 };

test.describe("the tokens of Rick's networks, over their table", () => {
  test.beforeEach(async ({ page, context }) => {
    await stubNetworks(context);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("each says where it leads to whoever stands by it, and the key opens it in another tab", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheOffice(page);
    await expect(card(page)).toHaveCount(0);

    // Along the table, from the end nearer the lifts: the five, in the order they are in.
    for (const network of NETWORKS) {
      await standAt(page, network);
      await expect(card(page)).toHaveAttribute("data-network", network);
      const link = card(page).getByTestId("social-open");
      await expect(link).toHaveAttribute("href", ADDRESS[network]);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", /noopener/);
      await expect(link.locator("kbd")).toHaveText("E");
      // A thing with a card of its own has no one-line prompt as well.
      await expect(prompt(page)).toHaveCount(0);

      if (network === "github") {
        await expect(card(page)).toContainText("GitHub");
        await expect(card(page)).toContainText("Veja o meu código.");
        await expect(link).toContainText("Abrir o perfil");
        expect(await opened(page, () => page.keyboard.press("KeyE"))).toMatch(ADDRESS.github);
        // The visitor is where they were, and the game goes on.
        expect((await player(page)).y).toBeCloseTo(FLOOR_Y, 1);
      }
      if (network === "youtube") {
        // The channel has its address now: the token opens it, and nothing says "on its way".
        await expect(card(page).getByTestId("social-soon")).toHaveCount(0);
        await expect(link).toContainText("Abrir o canal");
        expect(await opened(page, () => page.keyboard.press("KeyE"))).toMatch(ADDRESS.youtube);
      }
      if (network === "whatsapp") {
        await expect(card(page)).toContainText("Fale direto com o Rick.");
        const chat = await opened(page, () => page.keyboard.press("KeyE"));
        expect(chat).toMatch(ADDRESS.whatsapp);
        expect(decodeURIComponent(chat)).toContain("Vim da sede da MilWeb");
      }
    }

    // Round the end of the table to its other side, between it and the window: the same token.
    expect((await walkTo(page, { x: -4.4, z: -5.1 }, { tolerance: 0.3 })).reached).toBe(true);
    expect((await walkTo(page, { x: -4.4, z: FAR_SIDE.z }, { tolerance: 0.3 })).reached).toBe(true);
    await standAt(page, "linkedin", "window");
    await expect(card(page)).toHaveAttribute("data-network", "linkedin");
    expect(await opened(page, () => page.keyboard.press("KeyE"))).toMatch(ADDRESS.linkedin);

    // At his desk, in front of whoever keeps the room, it is the talk that is offered: the desk
    // has nothing of the networks on it.
    expect((await walkTo(page, { x: -4.4, z: -5.6 }, { tolerance: 0.3 })).reached).toBe(true);
    expect((await walkTo(page, { x: -7.65, z: -5.4 }, { tolerance: 0.3 })).reached).toBe(true);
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
    expect((await walkTo(page, ACROSS, { run: true, tolerance: 0.35 })).reached).toBe(true);
    await face(page, Math.PI);
    const scene = page.locator("canvas").first();
    await page.mouse.move(NOWHERE.x, NOWHERE.y, { steps: 4 });
    await expect(card(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveCount(0);

    // Over the first token from the left: a hand, and where it leads.
    const github = await pointAt(page, "github", DESK);
    await expect(card(page)).toHaveAttribute("data-network", "github");
    await expect(scene).toHaveCSS("cursor", "pointer");
    // Nothing is within reach here, so the key is the pointed token's too.
    await expect(card(page).locator("kbd")).toHaveText("E");
    // Further along the same row, the last: they are five different things to point at.
    const linkedin = await pointAt(page, "linkedin", { x0: github.x, x1: DESK.x1, y0: github.y, y1: github.y }, 10);
    expect(linkedin.x).toBeGreaterThan(github.x + 60);
    // Over the glass: nothing, and the cursor is the arrow again.
    await page.mouse.move(NOWHERE.x, NOWHERE.y, { steps: 6 });
    await expect(card(page)).toHaveCount(0);
    await expect(scene).not.toHaveCSS("cursor", "pointer");

    // A click on the token opens it, and does not hand the mouse to the scene.
    await page.mouse.move(github.x, github.y, { steps: 6 });
    await expect(card(page)).toHaveAttribute("data-network", "github");
    expect(await opened(page, () => page.mouse.click(github.x, github.y))).toMatch(ADDRESS.github);
    await expect(pointerHint(page)).toHaveAttribute("data-pointer", "free");

    // From the token onto its card: the card stays, and its link is the same way out.
    await page.mouse.move(linkedin.x, linkedin.y, { steps: 6 });
    await expect(card(page)).toHaveAttribute("data-network", "linkedin");
    const link = card(page).getByTestId("social-open");
    const box = (await link.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
    await expect(card(page)).toHaveAttribute("data-network", "linkedin");
    expect(await opened(page, () => link.click())).toMatch(ADDRESS.linkedin);

    // A click on the scene anywhere else still takes the mouse; and with the mouse held, a click
    // uses what is within reach.
    await page.mouse.move(NOWHERE.x, NOWHERE.y, { steps: 6 });
    await expect(card(page)).toHaveCount(0);
    if (await holdMouse(page)) {
      await expect(pointerHint(page)).toHaveAttribute("data-pointer", "held");
      await standAt(page, "instagram");
      await expect(card(page)).toHaveAttribute("data-network", "instagram");
      expect(await opened(page, () => page.mouse.click(720, 360))).toMatch(ADDRESS.instagram);
    }
    expect(errors).toEqual([]);
  });

  test("the menu lists the five networks as plain links; downstairs nothing leads out", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    // For whoever would rather not go up and look: the same addresses, in the menu.
    await page.getByTestId("menu-toggle").click();
    const networks = page.getByTestId("networks");
    for (const id of NETWORKS) {
      const link = networks.getByTestId(`network-${id}`);
      await expect(link).toHaveAttribute("href", ADDRESS[id]);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", /noopener/);
    }
    await expect(networks.getByRole("link")).toHaveCount(NETWORKS.length);
    expect(await opened(page, () => networks.getByTestId("network-youtube").click())).toMatch(ADDRESS.youtube);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("menu-panel")).toHaveCount(0);

    // The telephone on the reception's desk is a telephone and nothing more.
    expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 0, z: -7 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 2.21, z: -11.75 })).reached).toBe(true);
    await page.waitForTimeout(600);
    await expect(card(page)).toHaveCount(0);
    // In front of the receptionist it is her the key talks to, as before.
    expect((await walkTo(page, { x: 0, z: -11.2 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
    expect(errors).toEqual([]);
  });
});

test.describe("on a touch screen", () => {
  test("a tap points at a token, and its card carries the link", async ({ browser, baseURL }, testInfo) => {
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
      expect((await walkTo(page, ACROSS, { run: true, tolerance: 0.35 })).reached).toBe(true);
      await face(page, Math.PI);
      // Where a token is on the screen is found with a mouse; then the mouse is put away.
      const github = await pointAt(page, "github", DESK);
      await page.mouse.move(40, 780);
      await expect(card(page)).toHaveCount(0);

      await page.touchscreen.tap(github.x, github.y);
      await expect(card(page)).toHaveAttribute("data-network", "github");
      const link = card(page).getByTestId("social-open");
      await expect(link).toHaveAttribute("href", ADDRESS.github);
      // The tap pointed; it did not open anything by itself.
      expect(context.pages()).toHaveLength(1);
      expect(await opened(page, () => link.tap())).toMatch(ADDRESS.github);
      // A tap on nothing lets go of it.
      await page.touchscreen.tap(NOWHERE.x, NOWHERE.y);
      await expect(card(page)).toHaveCount(0);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test("on a phone the networks are in the menu, and a token's card has a link to tap @responsive", async ({ page, context }, testInfo) => {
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
    for (const id of NETWORKS) await expect(networks.getByTestId(`network-${id}`)).toHaveAttribute("href", ADDRESS[id]);
    const viewport = page.viewportSize()!;
    const listed = (await networks.getByTestId("network-whatsapp").boundingBox())!;
    expect(listed.height).toBeGreaterThanOrEqual(40);
    expect(listed.x + listed.width).toBeLessThanOrEqual(viewport.width);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("menu-panel")).toHaveCount(0);

    await intoTheOffice(page, true);
    await standAt(page, "whatsapp");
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
