import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { enterSelection, hud, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

// Numbers from src/game/world/layout/floors.json (the Projects floor: fins, screens, `pitch`).
const LIFT = { z: [-6.3, -10.8] };
/** In front of the screen that faces the lifts from the first fin: the first piece, the floor's highlight. */
const FIRST = { x: 9.2, z: -3.6 };
/** In front of the screen beside it, on the wall of the same bay: a piece made for a client. */
const CLIENT = { x: 9.37, z: -1.7 };
/** In front of the screen on that fin's other face, in the next bay: a proposal made for a real company. */
const PROPOSAL = { x: 5.46, z: -3.6 };
/** Where one stands at the counter of the last bay. */
const COUNTER = { x: 11, z: -13.3 };
/** The side of the nave the first bays open onto. */
const NAVE = -6.3;
const WHATSAPP = /^https:\/\/wa\.me\/\d{10,15}\?text=/;

const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

const prompt = (page: Page) => page.getByTestId("interact-prompt");

/** Nothing of this suite goes out to WhatsApp or to a project's own address: they answer from here. */
async function stubOutside(context: BrowserContext) {
  await context.route(/^https:\/\/([a-z0-9-]+\.)?(wa\.me|whatsapp\.com|vercel\.app)\//, (route) =>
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

/** By the menu to the Projects floor, and out of the cabin into the nave. */
async function intoTheGallery(page: Page, touch = false) {
  const press = (id: string) => (touch ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("menu-toggle");
  await press("go-projects");
  await expect(hud(page)).toHaveAttribute("data-place", "projects", { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
  expect((await walkTo(page, { x: 10.6, z: LIFT.z[0] })).reached).toBe(true);
}

test.describe("the gallery of projects", () => {
  test.beforeEach(async ({ page, context }) => {
    await stubOutside(context);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("the highlight faces the lifts, a client's piece says so, a proposal says it is one, and each leads to a project of one's own", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheGallery(page);

    // The screen that faces the lifts: the piece Rick chose as the floor's highlight.
    await expect(hud(page)).toHaveAttribute("data-screen", "0");
    expect((await walkTo(page, FIRST, { tolerance: 0.6 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "exhibit");
    // Whoever stops at it is shown more of the piece: the screen moves on to its next picture,
    // and goes back to its own when they walk on (checked below, on the way to the next screen).
    await expect(hud(page)).toHaveAttribute("data-screen", "1", { timeout: 12_000 });
    await page.keyboard.press("KeyE");
    const piece = page.getByTestId("exhibit-panel");
    await expect(piece).toBeVisible();
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "terral");
    await expect(piece).toContainText("01 · Projetos");
    // It is his own project, online, and the panel says both in the light site's words.
    await expect(page.getByTestId("exhibit-status")).toContainText("Projeto autoral · no ar");
    await expect(page.getByTestId("exhibit-metric")).toContainText("5 capítulos");
    await expect(page.getByTestId("exhibit-note")).toHaveCount(0);
    await expect(page.getByTestId("exhibit-live")).toHaveAttribute("href", /^https:\/\/terral-/);

    // The way to a project of one's own is the first thing the keyboard is on, and names the piece.
    const quote = page.getByTestId("exhibit-quote");
    await expect(quote).toBeFocused();
    await expect(quote).toContainText("Quero um projeto assim");
    await expect(quote).toHaveAttribute("href", WHATSAPP);
    await expect(quote).toHaveAttribute("target", "_blank");
    await expect(quote).toHaveAttribute("rel", /noopener/);
    const chat = decodeURIComponent(await opened(page, () => quote.click()));
    expect(chat).toMatch(WHATSAPP);
    expect(chat).toContain("Vim da sede da MilWeb");
    expect(chat).toContain("TERRAL");
    // Under it, the guarantees the light site lists there.
    await expect(piece.getByTestId("trust-seals").locator("li")).toHaveCount(4);
    await expect(piece.getByTestId("trust-seals")).toContainText("O código é seu");

    // The piece as each kind of screen shows it: a desktop first, then whichever is asked for.
    const devices = page.getByTestId("exhibit-devices");
    await expect(devices).toHaveAttribute("data-device", "desktop");
    await expect(devices.locator("img")).toHaveAttribute("src", /\/portfolio\/devices\/terral-desktop\.webp$/);
    await page.getByTestId("exhibit-device-phone").click();
    await expect(devices).toHaveAttribute("data-device", "phone");
    await expect(devices.locator("img")).toHaveAttribute("src", /terral-phone\.webp$/);
    await expect(page.getByTestId("exhibit-device-phone")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("exhibit-device-tablet").click();
    await expect(devices.locator("img")).toHaveAttribute("src", /terral-tablet\.webp$/);

    // And more of the piece than the wall shows: how it was made, and three more screens,
    // each said what it is, none fetched before it is scrolled to.
    await expect(page.getByTestId("exhibit-highlights").locator("li")).toHaveCount(3);
    const screens = page.getByTestId("exhibit-gallery").locator("figure");
    await expect(screens).toHaveCount(3);
    await expect(screens.first().locator("img")).toHaveAttribute("loading", "lazy");
    await expect(page.getByTestId("exhibit-quote-end")).toHaveAttribute("href", /TERRAL/);
    await page.keyboard.press("Escape");
    await expect(piece).toHaveCount(0);

    // Beside it, on the wall of the same bay: made for a client, and said to be. Its address
    // is not offered (Rick asked for that), but how it looks on each screen is shown.
    expect((await walkTo(page, CLIENT, { tolerance: 0.5 })).reached).toBe(true);
    await page.keyboard.press("KeyE");
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "kavita-drones");
    await expect(piece).toContainText("Cliente: Kavita Agro");
    await expect(page.getByTestId("exhibit-metric")).toContainText("Cliente real");
    await expect(page.getByTestId("exhibit-live")).toHaveCount(0);
    await expect(page.getByTestId("exhibit-devices")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(piece).toHaveCount(0);

    // Round the fin, on its other face: a demo made for a real company, which says so twice —
    // what it is, and that it is not that company's own site — and whose address opens.
    expect((await walkTo(page, { x: FIRST.x, z: NAVE }, { tolerance: 0.5 })).reached).toBe(true);
    await expect(hud(page)).toHaveAttribute("data-screen", "0");
    expect((await walkTo(page, { x: PROPOSAL.x, z: NAVE }, { tolerance: 0.5 })).reached).toBe(true);
    expect((await walkTo(page, PROPOSAL, { tolerance: 0.6 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "exhibit");
    await page.keyboard.press("KeyE");
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "debby-tour");
    await expect(piece).toContainText("04 · Projetos");
    await expect(page.getByTestId("exhibit-status")).toContainText("Proposta comercial · demo");
    await expect(page.getByTestId("exhibit-note")).toContainText("não é o site oficial");
    await expect(page.getByTestId("exhibit-live")).toHaveAttribute("href", /^https:\/\/debby-tour\./);
    await expect(page.getByTestId("exhibit-quote")).toHaveAttribute("href", /Debby/);
    await page.getByTestId("panel-close").click();
    await expect(piece).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the counter of the last bay asks for a quote, in the light site's own words", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheGallery(page);

    expect((await walkTo(page, { x: COUNTER.x, z: LIFT.z[1] }, { run: true })).reached).toBe(true);
    // In the nave, nothing is offered; at the counter, the quote and nothing else.
    await expect(prompt(page)).toHaveCount(0);
    expect((await walkTo(page, COUNTER, { tolerance: 0.5 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "quote");
    await expect(prompt(page)).toContainText("Pedir um orçamento");

    await page.keyboard.press("KeyE");
    const panel = page.getByTestId("quote-panel");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("Vamos fazer o seu?");
    await expect(page.getByTestId("quote-headline")).toContainText("Sites e sistemas que fazem seu negócio vender.");
    await expect(page.getByTestId("quote-lead")).toContainText("orçamento gratuito, sem compromisso");
    await expect(panel.getByTestId("trust-seals").locator("li")).toHaveCount(4);
    await expect(page.getByTestId("quote-about")).toContainText("desenvolvedor freelancer");
    // How a project goes, step by step; and what is said of the quote and of the payment.
    await expect(page.getByTestId("quote-process").locator("li")).toHaveCount(4);
    await expect(page.getByTestId("quote-process")).toContainText("Descoberta");
    await expect(page.getByTestId("quote-budget")).toContainText("Como funciona o orçamento?");
    await expect(page.getByTestId("quote-payment")).toContainText("Orçamento gratuito");
    await expect(page.getByTestId("quote-email")).toHaveAttribute("href", /^mailto:/);

    const whatsapp = page.getByTestId("quote-whatsapp");
    await expect(whatsapp).toBeFocused();
    await expect(whatsapp).toContainText("Pedir orçamento pelo WhatsApp");
    await expect(whatsapp).toHaveAttribute("href", WHATSAPP);
    const chat = decodeURIComponent(await opened(page, () => whatsapp.click()));
    expect(chat).toContain("Vim da sede da MilWeb");

    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    // The room is the visitor's again: the prompt is back, and legs that walk.
    await expect(prompt(page)).toHaveAttribute("data-kind", "quote", { timeout: 10_000 });
    expect((await walkTo(page, { x: COUNTER.x, z: LIFT.z[1] }, { tolerance: 0.5 })).reached).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe("the sketch room", () => {
  test.beforeEach(async ({ page, context }) => {
    await stubOutside(context);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("a sketch opens as a sheet of work in progress: the camera steps up to it, the wall shows what is picked, nothing sells", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-sketches").click();
    await expect(hud(page)).toHaveAttribute("data-place", "sketches", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    expect((await walkTo(page, { x: 10.6, z: LIFT.z[0] })).reached).toBe(true);
    // The third sheet on the back wall: a fan's concept.
    expect((await walkTo(page, { x: 2.25, z: -12 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 2.25, z: -15.4 }, { tolerance: 0.5 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "exhibit");
    await page.keyboard.press("KeyE");

    const sheet = page.getByTestId("exhibit-panel");
    await expect(sheet.locator("[data-sheet]")).toHaveAttribute("data-sheet", "sketch");
    await expect(sheet.locator("[data-slug]")).toHaveAttribute("data-slug", "akatsuki");
    await expect(sheet).toContainText("Rascunho 03");
    await expect(sheet).toContainText("Conceito não oficial");
    // A sketch is not sold: no guarantees, and the way to a quote is a plain link at the foot.
    await expect(sheet.getByTestId("trust-seals")).toHaveCount(0);
    await expect(page.getByTestId("exhibit-quote")).not.toHaveClass(/hq-action/);
    // Its screens, to pick from: the first has the keyboard, and the wall shows what is picked.
    const frames = page.getByTestId("exhibit-frames");
    await expect(frames.locator("button")).toHaveCount(4);
    await expect(page.getByTestId("exhibit-frame-0")).toBeFocused();
    await page.getByTestId("exhibit-frame-2").click();
    await expect(page.getByTestId("exhibit-frame-2")).toHaveAttribute("aria-pressed", "true");
    await expect(frames).toHaveAttribute("data-frame", "2");
    await expect(hud(page)).toHaveAttribute("data-screen", "2", { timeout: 6_000 });
    await page.getByTestId("exhibit-frame-0").click();
    await expect(hud(page)).toHaveAttribute("data-screen", "0", { timeout: 6_000 });
    await expect(page.getByTestId("exhibit-highlights").locator("li")).toHaveCount(4);
    await expect(page.getByTestId("exhibit-case")).toHaveAttribute("href", /\/work\/akatsuki$/);

    // Closed, the room is the visitor's again: they walk on, and the screen goes back to its own.
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    expect((await walkTo(page, { x: 2.25, z: -11 }, { tolerance: 0.5 })).reached).toBe(true);
    await expect(hud(page)).toHaveAttribute("data-screen", "0");
    expect(errors).toEqual([]);
  });
});

test.describe("the Lab", () => {
  test.beforeEach(async ({ page, context }) => {
    await stubOutside(context);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("its core maps what every piece was made with: a screen lights its own, a technology asked for lights where it is", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-lab").click();
    await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    expect((await walkTo(page, { x: 10.6, z: LIFT.z[0] })).reached).toBe(true);
    await expect(hud(page)).toHaveAttribute("data-core", "");

    // In front of the core, on the side of the lifts: the key offers its technologies.
    expect((await walkTo(page, { x: 1.75, z: -8.55 }, { tolerance: 0.45 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "tech");
    await expect(prompt(page)).toContainText("Ver as tecnologias");
    await page.keyboard.press("KeyE");
    const panel = page.getByTestId("tech-panel");
    await expect(panel).toBeVisible();
    await expect(page.getByTestId("tech-total")).toHaveText(/\d+ projetos · \d+ tecnologias/i);
    // The most used first, and it has the keyboard.
    const first = page.getByTestId("tech-list").locator("button").first();
    await expect(first).toBeFocused();
    await expect(first).toContainText("Next.js");
    // Asked about one: the core lights it and every piece made with it, and they are named here.
    await page.getByTestId("tech-react").click();
    await expect(hud(page)).toHaveAttribute("data-core", "tech:React");
    await expect(page.getByTestId("tech-pieces").locator("li").first()).toBeVisible();
    expect(await page.getByTestId("tech-pieces").locator("li").count()).toBeGreaterThan(4);
    // Asked again: back to going round by itself.
    await page.getByTestId("tech-react").click();
    await expect(hud(page)).toHaveAttribute("data-core", "");
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);

    // At a station of the Lab: it lights up, and the core lights its piece; the piece's sheet is
    // an experiment's, which sells nothing. Round the dais, down the room and in to the station.
    await expect(hud(page)).toHaveAttribute("data-station", "");
    expect((await walkTo(page, { x: 1.75, z: -12.0 })).reached).toBe(true);
    expect((await walkTo(page, { x: -5.2, z: -12.0 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: -5.2, z: -15.5 }, { tolerance: 0.45 })).reached).toBe(true);
    await expect(hud(page)).toHaveAttribute("data-station", "creative");
    await expect(prompt(page)).toHaveAttribute("data-kind", "exhibit");
    await expect(hud(page)).toHaveAttribute("data-core", "piece:vorcaro-film");
    await page.keyboard.press("KeyE");
    const sheet = page.getByTestId("exhibit-panel");
    await expect(sheet.locator("[data-sheet]")).toHaveAttribute("data-sheet", "lab");
    await expect(sheet).toContainText("Experimento 05");
    await expect(sheet.getByTestId("trust-seals")).toHaveCount(0);
    const modules = page.getByTestId("exhibit-modules").locator("button");
    expect(await modules.count()).toBeGreaterThan(2);
    await expect(page.getByTestId("exhibit-module-next-js")).toContainText("projetos");
    await page.getByTestId("exhibit-module-next-js").click();
    await expect(page.getByTestId("exhibit-module-next-js")).toHaveAttribute("aria-pressed", "true");
    await expect(hud(page)).toHaveAttribute("data-core", "tech:Next.js");
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(hud(page)).toHaveAttribute("data-core", "piece:vorcaro-film");
    expect(errors).toEqual([]);
  });
});

test.describe("on a phone", () => {
  test("the counter's panel fits the screen, with targets a finger can hit @responsive", async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    await stubOutside(context);
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await intoTheGallery(page, true);
    expect((await walkTo(page, { x: COUNTER.x, z: LIFT.z[1] }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, COUNTER, { tolerance: 0.5 })).reached).toBe(true);

    await page.getByTestId("interact-prompt").tap();
    const panel = page.getByTestId("quote-panel");
    await expect(panel).toBeVisible();
    const viewport = page.viewportSize()!;
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    const whatsapp = page.getByTestId("quote-whatsapp");
    const target = (await whatsapp.boundingBox())!;
    expect(target.height).toBeGreaterThanOrEqual(44);
    expect(target.x + target.width).toBeLessThanOrEqual(viewport.width);
    await expect(whatsapp).toHaveAttribute("href", WHATSAPP);
    await expect(page.getByTestId("quote-process").locator("li")).toHaveCount(4);
    await page.getByTestId("panel-close").tap();
    await expect(panel).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the cinema's bar leaves the big screen above it, with targets a finger can hit @responsive", async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    await stubOutside(context);
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await page.getByTestId("menu-toggle").tap();
    await page.getByTestId("go-media").tap();
    await expect(hud(page)).toHaveAttribute("data-place", "media", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    // Out of the cabin, and across the studio to the back of the editor's chair.
    expect((await walkTo(page, { x: 10, z: LIFT.z[0] })).reached).toBe(true);
    expect((await walkTo(page, { x: -7.2, z: -8.55 }, { run: true, tolerance: 0.4 })).reached).toBe(true);
    await expect(page.getByTestId("interact-prompt")).toHaveAttribute("data-kind", "cinema");
    await page.getByTestId("interact-prompt").tap();

    const bar = page.getByTestId("cinema-panel");
    await expect(bar).toBeVisible();
    await expect(page.getByTestId("film-caption")).toHaveAttribute("data-film", "cosmos");
    const viewport = page.viewportSize()!;
    const box = (await bar.boundingBox())!;
    // The bar keeps to the lower part of the screen: the upper half is the big screen's.
    expect(box.y).toBeGreaterThanOrEqual(viewport.height * 0.4);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
    for (const id of ["film-previous", "film-pause", "film-next", "cinema-whatsapp"]) {
      const target = (await page.getByTestId(id).boundingBox())!;
      expect(target.height, id).toBeGreaterThanOrEqual(44);
      expect(target.x + target.width, id).toBeLessThanOrEqual(viewport.width);
    }
    await expect(page.getByTestId("cinema-whatsapp")).toHaveAttribute("href", WHATSAPP);
    await page.getByTestId("film-next").tap();
    await expect(page.getByTestId("film-caption")).toHaveAttribute("data-film", "explosion");
    await page.getByTestId("panel-close").tap();
    await expect(bar).toHaveCount(0);
    await expect(hud(page)).toHaveAttribute("data-film", "");
    expect(errors).toEqual([]);
  });
});
