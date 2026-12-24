import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

// The Projects floor as an exhibition (src/game/world/floors/projects, src/store/show.ts; Rick's brief of 22 Dec 2026).
const SOFTWARE = "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";
/** Before the stage, before Caio's bench, before the archive's board (floors.json, `show`). */
const STAGE = { x: 6.4, z: -8.55 };
const BENCH = { x: 12.05, z: -13.1 };
const BOARD = { x: 8.95, z: -12.95 };

const prompt = (page: Page) => page.getByTestId("interact-prompt");
const stagePanel = (page: Page) => page.getByTestId("stage-panel");
/** What the exhibition is at, as the HUD publishes it: the work, its place, how far, its example, and how many works have been on. */
async function stage(page: Page) {
  const [slug, step, progress, sim, version] = ((await hud(page).getAttribute("data-stage")) ?? "").split(":");
  const [view, count, moved] = (sim ?? "").split(",").map(Number);
  return { slug, step: Number(step), progress: Number(progress), view, count, moved: moved === 1, version: Number(version) };
}

/** Nothing of these tests reaches anybody: an address outside the house answers from here, and is written down. */
async function keepInside(context: BrowserContext) {
  const outside: string[] = [];
  const sent: string[] = [];
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (!/^https?:$/.test(url.protocol)) return;
    if (!["localhost", "127.0.0.1"].includes(url.hostname)) outside.push(request.url());
    if (request.method() !== "GET" && request.method() !== "HEAD") sent.push(`${request.method()} ${request.url()}`);
  });
  await context.route(/^https:\/\//, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>stub</title>" }));
  return { outside, sent };
}

async function toTheProjects(page: Page, url = "/", touch = false) {
  await enterSelection(page, url);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await startPlaying(page);
  await ride(page, "projects", touch);
}
async function ride(page: Page, place: string, touch = false) {
  const press = (id: string) => (touch ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("menu-toggle");
  await press(`go-${place}`);
  await expect(hud(page)).toHaveAttribute("data-place", place, { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
}
const walk = async (page: Page, to: { x: number; z: number }, tolerance = 0.4) => expect((await walkTo(page, to, { tolerance })).reached, `${to.x},${to.z}`).toBe(true);
/** The work on the stage, opened by answering Sofia. */
async function begin(page: Page) {
  await page.getByTestId("show-start").click({ timeout: 12_000 });
  await expect(stagePanel(page)).toBeVisible({ timeout: 15_000 });
}
/** Puts a work on the stage from its sheet: through the archive, by its name. */
async function choose(page: Page, slug: string) {
  await page.getByTestId("stage-all").click();
  await page.getByTestId(`index-${slug}`).click();
  await expect(stagePanel(page).locator("[data-slug]")).toHaveAttribute("data-slug", slug, { timeout: 15_000 });
}

test("the first minute: the coffee's five places in any order, its site in a tab of its own, the company with two sites, Caio's bench, and back to where one was", async ({ page, context }) => {
  test.setTimeout(150_000);
  const { outside } = await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page);

  // By the lifts, the three ways to begin; and Sofia asks once.
  await expect(page.getByTestId("dock-choose")).toHaveText("Escolher projeto");
  await expect(page.getByTestId("dock-sofia")).toBeVisible();
  await expect(page.getByTestId("dock-alone")).toBeVisible();
  const cue = page.getByTestId("show-cue");
  await expect(cue).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("show-line")).toContainText("Agente de IA");
  // She holds nobody: the way to the stage is walked with her line still up, and the key opens the work that stands there.
  await walk(page, STAGE, 0.7);
  await expect(prompt(page)).toHaveAttribute("data-kind", "stage");
  await expect(prompt(page)).toContainText("Explorar o café");
  // By the work, what can be done with it, without talking to anybody.
  await expect(page.getByTestId("dock-explore")).toHaveText("Explorar o café");
  await expect(page.getByTestId("dock-inside")).toBeVisible();
  await expect(page.getByTestId("dock-site")).toHaveAttribute("href", /^https:\/\/terral-/);
  await expect(page.getByTestId("dock-all")).toBeVisible();
  await page.keyboard.press("KeyE");
  await expect(stagePanel(page)).toBeVisible();
  await expect(cue).toHaveCount(0);

  // The five, straight to any of them and in either direction.
  for (const [id, step] of [["xicara", 4], ["caparao", 0], ["moenda", 3], ["terreiro", 1], ["tambor", 2]] as const) {
    await page.getByTestId(`stage-step-${id}`).click();
    await expect(page.getByTestId(`stage-step-${id}`)).toHaveAttribute("aria-pressed", "true");
    expect(await stage(page)).toMatchObject({ slug: "terral", step });
  }
  // Its site, in another tab: this one is as it was when they come back.
  const [tab] = await Promise.all([context.waitForEvent("page"), page.getByTestId("stage-open").click()]);
  expect(tab.url()).toMatch(/^https:\/\/terral-/);
  await tab.close();
  await page.bringToFront();
  await expect(stagePanel(page)).toBeVisible();
  expect(await stage(page)).toMatchObject({ slug: "terral", step: 2 });
  // What it leads to is offered with its reason, and opens only when taken.
  await expect(page.getByTestId("stage-next")).toHaveAttribute("data-next", "atelier-vertex");

  // The company that asked for two sites: two works, two first steps.
  await choose(page, "kavita-drones");
  await expect(page.getByTestId("stage-context")).toContainText("começa no produto");
  await page.getByTestId("stage-next-see").click();
  await expect(stagePanel(page).locator("[data-slug]")).toHaveAttribute("data-slug", "kavita-institucional");
  await expect(page.getByTestId("stage-context")).toContainText("começa no campo");
  await page.getByTestId("stage-step-lavoura").click();

  // Inside: Caio has the same work, with nothing to choose again, and has the word: one exchange, and no second question.
  await page.getByTestId("stage-inside").click();
  const bench = page.getByTestId("bench-panel");
  await expect(bench.locator("[data-slug]")).toHaveAttribute("data-slug", "kavita-institucional");
  await expect(page.getByTestId("bench-line")).toHaveAttribute("data-who", "caio");
  await page.getByTestId("bench-phone").click();
  await expect(page.getByTestId("bench-phone")).toHaveAttribute("aria-pressed", "true");
  // What he says changed is what is seen to change, on this very page.
  await expect(page.getByTestId("bench-line")).toContainText("As placas do menu recolhem");
  // Back: the work where it was left, then the room, with legs that walk.
  await page.keyboard.press("Escape");
  await expect(stagePanel(page).locator("[data-slug]")).toHaveAttribute("data-slug", "kavita-institucional");
  expect(await stage(page)).toMatchObject({ step: 2 });
  await page.keyboard.press("Escape");
  await expect(stagePanel(page)).toHaveCount(0);
  const before = await player(page);
  await walk(page, { x: before.x + 2, z: before.z }, 0.5);
  // Its line was said once: it is not said again. And the only address outside was the one that was opened.
  await expect(cue).toHaveCount(0);
  expect(outside.every((url) => /^https:\/\/terral-/.test(url)), outside.join("\n")).toBe(true);
  expect(errors).toEqual([]);
});

test("the archive finds a work without its accents, tells the two shops and the two AUREX apart, counts what it shows; and Said's private demo is nowhere", async ({ page, context }) => {
  test.setTimeout(120_000);
  const { outside } = await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page);
  // At its board, by the lifts.
  await walk(page, { x: 11.6, z: -10.4 }, 0.6);
  await walk(page, BOARD, 0.6);
  await expect(prompt(page)).toHaveAttribute("data-kind", "projects");
  await page.keyboard.press("KeyE");
  const search = page.getByTestId("archive-search");
  const list = page.getByTestId("archive-list").locator("li");
  await expect(list).toHaveCount(27);
  await search.fill("aurea");
  await expect(list).toHaveCount(1);
  await expect(list).toContainText("AURÉA");
  await search.fill("iphone");
  await expect(list).toHaveCount(2);
  await expect(page.getByTestId("index-loja-de-iphone")).toBeVisible();
  await expect(page.getByTestId("index-loja-iphone")).toBeVisible();
  await search.fill("aurex");
  await expect(list).toHaveCount(2);
  await search.fill("isto não existe");
  await expect(page.getByTestId("archive-none")).toBeVisible();
  await page.getByTestId("archive-clear").click();
  await expect(list).toHaveCount(27);
  // Theme and nature are asked apart, each with how many it would leave.
  await page.getByTestId("archive-collection-commerce").click();
  await expect(page.getByTestId("archive-count")).toHaveAttribute("data-count", "6");
  await page.getByTestId("archive-nature-own").click();
  await expect(list).toHaveCount(Number(await page.getByTestId("archive-count").getAttribute("data-count")));
  await page.getByTestId("archive-clear").click();

  // A proposal says it is one, and its address is the catalogue's; Said's is private, and there is no way to it.
  await page.getByTestId("index-debby-tour").click();
  await expect(stagePanel(page)).toContainText("Proposta · demonstração", { timeout: 15_000 });
  await expect(page.getByTestId("stage-open")).toHaveAttribute("data-way", "demo");
  await choose(page, "said-zanzibar");
  await expect(page.getByTestId("stage-open")).toHaveText("Ver resumo");
  await expect(stagePanel(page).locator("a[href^='http']")).toHaveCount(0);
  await page.getByTestId("stage-step-ritmo").click();
  await page.getByTestId("stage-inside").click();
  await expect(page.getByTestId("bench-panel")).toBeVisible();
  await expect(page.getByTestId("bench-panel").locator("a[href^='http']")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByTestId("stage-open").click();
  await expect(page.getByTestId("exhibit-panel")).toContainText("Said");
  await expect(page.getByTestId("exhibit-live")).toHaveCount(0);
  const html = await page.content();
  expect(html).not.toMatch(/said[a-z0-9-]*\.vercel\.app/i);
  expect(outside, outside.join("\n")).toEqual([]);
  expect(errors).toEqual([]);
});

test("the examples of the systems change and are taken back here, and nothing of them is sent or kept", async ({ page, context }) => {
  test.setTimeout(120_000);
  const { outside, sent } = await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page);
  await begin(page);
  const kept = () => page.evaluate(() => JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort(), document.cookie]));
  const before = await kept();

  await choose(page, "millead");
  await expect(stagePanel(page)).toContainText("Ferramenta interna");
  await expect(page.getByTestId("stage-result")).toContainText("Análise");
  await page.getByTestId("stage-act").click();
  await expect(page.getByTestId("stage-result")).toContainText("Revisão");
  await page.getByTestId("stage-undo").click();
  await expect(page.getByTestId("stage-result")).toContainText("Análise");

  await choose(page, "ecommerce-do-agro");
  await page.getByTestId("stage-act").click();
  for (const view of [2, 0, 1]) await page.getByTestId(`stage-view-${view}`).click();
  await expect(page.getByTestId("stage-result")).toContainText("A01");
  expect(await stage(page)).toMatchObject({ view: 1, moved: true });

  await choose(page, "loja-iphone");
  await page.getByTestId("stage-act").click();
  await expect(page.getByTestId("stage-result")).toContainText("lista de espera");
  await page.getByTestId("stage-undo").click();

  await choose(page, "rjs-laticinios");
  await page.getByTestId("stage-more").click();
  await page.getByTestId("stage-more").click();
  await page.getByTestId("stage-view-1").click();
  await expect(page.getByTestId("stage-result")).toHaveText("3 x Iogurte natural, 1 L");

  await choose(page, "ecoa");
  await page.getByTestId("stage-act").click();
  await expect(page.getByTestId("stage-result")).toContainText("Publicada no exemplo");
  // Another work, and this one again: as it was before anybody touched it.
  await choose(page, "millead");
  expect(await stage(page)).toMatchObject({ slug: "millead", moved: false });

  expect(sent).toEqual([]);
  expect(outside).toEqual([]);
  expect(await kept()).toBe(before);
  expect(errors).toEqual([]);
});

test("with the keyboard alone: answered with a number, a building raised and taken down with the arrows, a watch opened and closed on itself, a route walked and left", async ({ page, context }) => {
  test.setTimeout(120_000);
  await keepInside(context);
  const errors = trackErrors(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toTheProjects(page);
  await expect(page.getByTestId("show-cue")).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Digit1");
  await expect(stagePanel(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("stage-step-caparao")).toBeFocused();
  await page.getByTestId("stage-next-see").focus();
  await page.keyboard.press("Enter");
  await expect(stagePanel(page).locator("[data-slug]")).toHaveAttribute("data-slug", "atelier-vertex");
  const dial = page.getByTestId("stage-dial");
  await dial.focus();
  await page.keyboard.press("End");
  expect(await stage(page)).toMatchObject({ progress: 1, step: 3 });
  for (let press = 0; press < 5; press += 1) await page.keyboard.press("ArrowLeft");
  expect((await stage(page)).progress).toBeCloseTo(0.95, 2);
  await page.keyboard.press("Home");
  expect(await stage(page)).toMatchObject({ progress: 0, step: 0 });
  await expect(dial).toHaveAttribute("aria-valuetext", /Andaime/);
  // The wheel over the page is not the control's.
  await page.mouse.move(400, 400);
  await page.mouse.wheel(0, 900);
  expect((await stage(page)).progress).toBe(0);

  await choose(page, "aurex-timepieces");
  await page.getByTestId("stage-step-mecanismo").press("Enter");
  await page.getByTestId("stage-part-3").press("Enter");
  await expect(page.getByTestId("stage-part-3")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("stage-step-fechado").press("Enter");
  expect(await stage(page)).toMatchObject({ progress: 0 });
  // Tab stays in the sheet, and Escape gives the room back.
  for (let press = 0; press < 14; press += 1) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.closest('[data-testid="stage-panel"]') !== null)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(stagePanel(page)).toHaveCount(0);

  // Sofia, spoken to: her four routes; one taken, followed a stop, and left.
  await walk(page, { x: 6.6, z: -10.9 }, 0.5);
  await expect(prompt(page)).toHaveAttribute("data-kind", "guide");
  await page.keyboard.press("KeyE");
  await page.getByTestId("guide-way-route-systems").press("Enter");
  await expect(page.getByTestId("stage-route")).toContainText("Parada 1 de 3", { timeout: 15_000 });
  await page.getByTestId("route-next").press("Enter");
  await expect(stagePanel(page).locator("[data-slug]")).toHaveAttribute("data-slug", "ecommerce-do-agro");
  await page.getByTestId("route-leave").press("Enter");
  await expect(page.getByTestId("stage-route")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("whoever would rather be alone is left alone, on the way back too; straight to Caio, with nothing chosen first; and called, Sofia answers", async ({ page, context }) => {
  test.setTimeout(150_000);
  await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page);
  await page.getByTestId("show-alone").click({ timeout: 10_000 });
  await expect(hud(page)).toHaveAttribute("data-quiet", "true");
  await expect(page.getByTestId("show-cue")).toHaveCount(0);

  // Caio's bench, first thing: it has the work that is on the stage.
  await walk(page, { x: 11.8, z: -10.6 }, 0.6);
  await walk(page, BENCH, 0.6);
  await expect(prompt(page)).toHaveAttribute("data-kind", "inspect");
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("bench-panel").locator("[data-slug]")).toHaveAttribute("data-slug", "terral");
  await expect(page.getByTestId("bench-line")).toHaveCount(0);
  await page.getByTestId("bench-layers").click();
  await expect(page.getByTestId("bench-panel").locator("[data-bench]")).toHaveAttribute("data-bench", "layers");
  // The menu wanted with the bench open: a press up there closes it, as it does any panel of the building.
  const menu = (await page.getByTestId("menu-toggle").boundingBox())!;
  await page.mouse.click(menu.x + menu.width / 2, menu.y + menu.height / 2);
  await expect(page.getByTestId("bench-panel")).toHaveCount(0);
  // Out by the lift, and back: nothing of it comes back, and nobody speaks.
  await ride(page, "sketches");
  await expect(page.getByTestId("bench-panel")).toHaveCount(0);
  await ride(page, "projects");
  await page.waitForTimeout(3_500);
  await expect(page.getByTestId("show-cue")).toHaveCount(0);
  await expect(stagePanel(page)).toHaveCount(0);

  // All the way round the stage, by the one end and by the other, past Sofia at hers.
  for (const corner of [{ x: 8.6, z: -7 }, { x: 6.4, z: -6.6 }, { x: 6, z: -5.2 }, { x: 1.7, z: -5 }, { x: 1.7, z: -12.3 }, { x: 6.2, z: -12.7 }, { x: 6.7, z: -11.5 }, { x: 8.8, z: -10.6 }]) await walk(page, corner, 0.6);

  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("menu-team").click();
  await expect(page.getByTestId("show-cue")).toHaveAttribute("data-cue", "called");
  await page.getByTestId("show-all").click();
  await expect(page.getByTestId("project-index")).toBeVisible();
  await page.keyboard.press("Escape");
  // And out again by the third stop, with the archive just closed.
  await ride(page, "ground");
  await expect(page.getByTestId("show-dock")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("pictures that do not come leave the work, its words and its ways out; and a scene that is lost offers the projects as text", async ({ page, context }) => {
  test.setTimeout(120_000);
  await keepInside(context);
  await context.route(/\/portfolio\/(stage\/terral|devices\/terral|devices\/ecoa)/, (route) => route.abort());
  await toTheProjects(page);
  await begin(page);
  await page.getByTestId("stage-step-tambor").click();
  await expect(page.getByTestId("stage-context")).toBeVisible();
  await expect(page.getByTestId("stage-open")).toHaveAttribute("href", /^https:\/\/terral-/);
  // From one to another faster than any picture comes: the last one asked for is the one that is up.
  await page.getByTestId("stage-next-see").click();
  await page.getByTestId("stage-next-see").click();
  await page.getByTestId("stage-next-see").click();
  await expect(stagePanel(page).locator("[data-slug]")).toHaveAttribute("data-slug", "terral");
  await choose(page, "ecoa");
  await page.getByTestId("stage-inside").click();
  await expect(page.getByTestId("bench-panel")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.evaluate(() => {
    const gl = document.querySelector("canvas")!.getContext("webgl2")!;
    gl.getExtension("WEBGL_lose_context")!.loseContext();
  });
  await expect(page.getByTestId("scene-error")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("retry")).toBeVisible();
  await page.getByTestId("error-projects").click();
  const text = page.getByTestId("text-index");
  await expect(text.locator('[data-floor="projects"]')).toBeInViewport();
  await expect(text.locator('[data-floor="projects"]')).toContainText("Cinco capítulos com a mesma estrutura");
});

test("in English and in Spanish it is the same exhibition, in their words", async ({ page, context }) => {
  test.setTimeout(150_000);
  await keepInside(context);
  const errors = trackErrors(page);
  for (const [path, explore, says, bench] of [
    ["/en", "Explore the coffee", "Would you like to see where this coffee comes from", "Caio's bench"],
    ["/es", "Explorar el café", "¿Quieres descubrir de dónde viene este café", "La mesa de Caio"],
  ] as const) {
    await toTheProjects(page, path);
    await expect(page.getByTestId("show-start")).toContainText(explore, { timeout: 12_000 });
    await page.getByTestId("show-start").click();
    await expect(page.getByTestId("stage-line")).toContainText(says, { timeout: 15_000 });
    await page.getByTestId("stage-inside").click();
    await expect(page.getByTestId("bench-panel")).toContainText(bench);
  }
  expect(errors).toEqual([]);
});

test("on a phone: the work over its sheet, everything within a finger's reach, the bench, the archive @responsive", async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "the phone's own layout");
  test.setTimeout(120_000);
  await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page, "/", true);
  const viewport = page.viewportSize()!;
  await page.getByTestId("show-start").tap({ timeout: 12_000 });
  const panel = stagePanel(page);
  await expect(panel).toBeVisible({ timeout: 15_000 });
  const fits = async (testId: string) => {
    const box = (await page.getByTestId(testId).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5);
    return box;
  };
  // The sheet is the picture's lower half: the work is over it.
  expect((await fits("stage-panel")).y).toBeGreaterThan(viewport.height * 0.42);
  for (const button of await panel.locator("button, a").all()) expect((await button.boundingBox())!.height, (await button.textContent()) ?? "").toBeGreaterThanOrEqual(43.5);
  await page.getByTestId("stage-step-xicara").tap();
  expect(await stage(page)).toMatchObject({ step: 4 });
  await page.getByTestId("stage-inside").tap();
  await expect(page.getByTestId("bench-panel")).toBeVisible();
  await fits("bench-panel");
  await page.getByTestId("bench-phone").tap();
  await expect(page.getByTestId("bench-phone")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("panel-close").tap();
  await page.getByTestId("panel-close").tap();
  await expect(panel).toHaveCount(0);
  await page.getByTestId("dock-all").tap();
  await fits("project-index");
  await page.getByTestId("index-kavita-drones").tap();
  await expect(panel.locator("[data-slug]")).toHaveAttribute("data-slug", "kavita-drones", { timeout: 15_000 });
  expect(errors).toEqual([]);
});
