import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

// Sofia, Caio and the visitor on the Projects floor (src/store/show.ts, floors/projects/conduct.ts, reply.ts, DuetTable.ts;
// Rick's brief of 23 Dec 2026, "Projetos 03"): its table of what must be seen to happen.
const SOFTWARE = "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";
const prompt = (page: Page) => page.getByTestId("interact-prompt");
const stagePanel = (page: Page) => page.getByTestId("stage-panel");
const duet = (page: Page) => page.getByTestId("duet-panel");
/** Who has the word, as the HUD publishes it: phase, voice, line, and whoever is on their way. */
const turn = async (page: Page) => (((await hud(page).getAttribute("data-turn")) ?? "").split(":") as [string, string, string, string]);
const says = (page: Page, voice: string, line: string, timeout = 9_000) => expect.poll(async () => (await turn(page)).slice(1, 3).join(":"), { timeout }).toBe(`${voice}:${line}`);
/** Where the floor's people are: "id:state:x,z:seat;…". */
async function people(page: Page): Promise<Record<string, { x: number; z: number }>> {
  return Object.fromEntries(((await hud(page).getAttribute("data-staff")) ?? "").split(";").filter(Boolean).map((row) => {
    const [id, , at] = row.split(":");
    const [x, z] = (at ?? "0,0").split(",").map(Number);
    return [id!, { x: x!, z: z! }];
  }));
}

async function keepInside(context: BrowserContext) {
  const outside: string[] = [];
  const sent: string[] = [];
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (!/^https?:$/.test(url.protocol)) return;
    if (!["localhost", "127.0.0.1"].includes(url.hostname)) outside.push(request.url());
    if (request.method() !== "GET" && request.method() !== "HEAD") sent.push(request.url());
  });
  await context.route(/^https:\/\//, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>stub</title>" }));
  return { outside, sent };
}
async function ride(page: Page, place: string, touch = false) {
  const press = (id: string) => (touch ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("menu-toggle");
  await press(`go-${place}`);
  await expect(hud(page)).toHaveAttribute("data-place", place, { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
}
async function toTheProjects(page: Page, touch = false) {
  await enterSelection(page);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await startPlaying(page);
  await ride(page, "projects", touch);
}
/** A work, from the archive, whatever is open. */
async function choose(page: Page, slug: string) {
  await page.getByTestId((await stagePanel(page).count()) > 0 ? "stage-all" : "dock-choose").click();
  await page.getByTestId(`index-${slug}`).click();
  await expect(stagePanel(page).locator("[data-slug]")).toHaveAttribute("data-slug", slug, { timeout: 15_000 });
}

test("a client's work: Sofia asks, the way to the bench is lit, the two pages stand side by side; Caio comes when he is asked, and speaks after the hand has left the control", async ({ page, context }) => {
  test.setTimeout(120_000);
  const { outside, sent } = await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page);
  await page.getByTestId("show-other").click({ timeout: 12_000 });
  await page.getByTestId("guide-way-client").click();
  // The way is lit, and said in words; nothing has opened.
  await expect(hud(page)).toHaveAttribute("data-lead", "bench:duet");
  await expect(page.getByTestId("show-line")).toContainText("Siga a luz no chão até a bancada");
  await expect(duet(page)).toHaveCount(0);
  await page.getByTestId("show-open").click();
  await expect(duet(page)).toBeVisible();
  await expect(hud(page)).toHaveAttribute("data-lead", "");
  await expect(page.getByTestId("duet-line")).toContainText("Você procuraria um drone ou iria primeiro conhecer a empresa?");
  // Neither is chosen for them, and neither opens anything outside.
  await expect(duet(page).locator("[data-side]")).toHaveAttribute("data-side", "");
  await page.getByTestId("duet-product").click();
  await expect(page.getByTestId("duet-line")).toContainText("escolher um equipamento");
  await expect(page.getByTestId("duet-first")).toContainText("Pedir orçamento");
  // His help is offered, and taken: one yes.
  await page.getByTestId("say-phone").click();
  await expect(page.getByTestId("duet-line")).toContainText("Quer que o Caio mostre");
  await page.getByTestId("say-yes").click();
  await says(page, "caio", "test");
  await expect(page.getByTestId("duet-line")).toHaveAttribute("data-who", "caio");
  // The two of them are there, at their ends of the bench: they have walked.
  await expect.poll(async () => (await people(page)).caio!.x, { timeout: 9_000 }).toBeGreaterThan(13.4);
  // He has asked for something: only the visitor does it.
  await expect(duet(page).locator("[data-device]")).toHaveAttribute("data-device", "desktop");
  await page.getByTestId("duet-phone").click();
  await expect(page.getByTestId("duet-line")).toContainText("ocupa a largura da tela");
  // The brass piece dragged across the scene: silent on the way, one line where it rests.
  const view = page.viewportSize()!;
  await page.mouse.move(view.width * 0.3, view.height * 0.55);
  await page.mouse.down();
  for (let pull = 0; pull < 10; pull += 1) await page.mouse.move(view.width * (pull % 2 ? 0.2 : 0.62), view.height * 0.55, { steps: 3 });
  await expect(page.getByTestId("duet-line")).toContainText("ocupa a largura da tela");
  await page.mouse.move(view.width * 0.66, view.height * 0.55, { steps: 4 });
  await page.mouse.up();
  await expect(duet(page).locator("[data-side]")).toHaveAttribute("data-side", "company");
  await expect(page.getByTestId("duet-line")).toContainText("As placas do menu recolhem");
  await page.getByTestId("duet-desktop").click();
  await expect(page.getByTestId("duet-line")).toContainText("Uma entrada pede o orçamento");
  // Thanked, he goes; Escape gives the room back, and nobody asks anything else.
  await page.getByTestId("say-thanks").click();
  await expect(page.getByTestId("duet-line")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(duet(page)).toHaveCount(0);
  await page.waitForTimeout(2_500);
  await expect(page.getByTestId("show-cue")).toHaveCount(0);
  const { x, z } = await player(page);
  expect((await walkTo(page, { x: x - 1.5, z }, { tolerance: 0.5 })).reached).toBe(true);
  expect(outside).toEqual([]);
  expect(sent).toEqual([]);
  expect(errors).toEqual([]);
});

test("the lit way walked: it goes out on arrival, and the key opens what was chosen; declined, a phone's page is not offered again", async ({ page, context }) => {
  test.setTimeout(120_000);
  await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page);
  await page.getByTestId("show-other").click({ timeout: 12_000 });
  await page.getByTestId("guide-way-client").click();
  await expect(hud(page)).toHaveAttribute("data-lead", "bench:duet");
  expect((await walkTo(page, { x: 11.8, z: -10.6 }, { tolerance: 0.6 })).reached).toBe(true);
  expect((await walkTo(page, { x: 12.05, z: -12.7 }, { tolerance: 0.5 })).reached).toBe(true);
  await expect(hud(page)).toHaveAttribute("data-lead", "");
  await expect(page.getByTestId("show-cue")).toHaveCount(0);
  await expect(prompt(page)).toHaveAttribute("data-kind", "inspect");
  await page.keyboard.press("KeyE");
  await expect(duet(page)).toBeVisible();
  // With the keyboard alone, from here on.
  await page.getByTestId("duet-dial").focus();
  await page.keyboard.press("Home");
  await expect(page.getByTestId("duet-dial")).toHaveAttribute("aria-valuetext", "Produto");
  await expect(page.getByTestId("duet-line")).toContainText("escolher um equipamento");
  await page.getByTestId("say-phone").press("Enter");
  await page.getByTestId("say-no").press("Enter");
  await expect(page.getByTestId("say-phone")).toHaveCount(0);
  await expect(duet(page).locator("[data-device]")).toHaveAttribute("data-device", "desktop");
  await page.getByTestId("duet-dial").focus();
  await page.keyboard.press("End");
  await expect(page.getByTestId("duet-line")).toContainText("começa pelo campo");
  await expect(page.getByTestId("say-phone")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(duet(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Caio asked over the stage: late, his answer is nobody's; ten quick drags are one remark; Escape leaves him first, and the work after", async ({ page, context }) => {
  test.setTimeout(120_000);
  await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page);
  await choose(page, "terral");
  await expect(page.getByTestId("stage-line")).toContainText("Quer descobrir de onde vem esse café");
  await page.getByTestId("say-caio").click();
  // On his way: said so, and the controls are the visitor's already.
  await expect(page.getByTestId("stage-line")).toContainText("a caminho");
  await choose(page, "ace-diving-miami");
  await expect(page.getByTestId("stage-line")).toHaveAttribute("data-who", "sofia");
  await page.waitForTimeout(5_500);
  await expect(page.getByTestId("stage-line")).toHaveAttribute("data-who", "sofia");
  await expect(page.getByTestId("stage-line")).toContainText("Quer explorar um recife");

  await page.getByTestId("say-caio").click();
  await says(page, "caio", "tries");
  await expect.poll(async () => (await people(page)).caio!.x, { timeout: 9_000 }).toBeLessThan(5.6);
  const lines = await page.evaluateHandle(() => {
    const seen: string[] = [];
    const root = document.querySelector('[data-testid="play-hud"]')!;
    new MutationObserver(() => seen.push(root.getAttribute("data-turn")!)).observe(root, { attributes: true, attributeFilter: ["data-turn"] });
    return seen;
  });
  const view = page.viewportSize()!;
  await page.mouse.move(view.width * 0.2, view.height * 0.4);
  await page.mouse.down();
  for (let pull = 0; pull < 10; pull += 1) await page.mouse.move(view.width * (pull % 2 ? 0.22 : 0.5), view.height * 0.4, { steps: 2 });
  await page.waitForTimeout(700);
  expect(await lines.evaluate((seen) => seen.length)).toBe(0);
  await page.mouse.move(view.width * 0.5, view.height * 0.4, { steps: 3 });
  await page.mouse.up();
  await says(page, "caio", "shows");
  await page.waitForTimeout(1_200);
  expect(await lines.evaluate((seen) => [...new Set(seen)])).toEqual(["demo:caio:shows:"]);
  await page.keyboard.press("Escape");
  await expect(stagePanel(page)).toBeVisible();
  await expect(page.getByTestId("stage-line")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(stagePanel(page)).toHaveCount(0);
  // Back to his bench, on his own feet.
  await expect.poll(async () => (await people(page)).caio!.z, { timeout: 15_000 }).toBeLessThan(-14);
  expect(errors).toEqual([]);
});

test("two paints under one light: the first is A, the second B, compared and let go; a sample that does not come leaves the one before it", async ({ page, context }) => {
  test.setTimeout(100_000);
  await keepInside(context);
  await context.route(/aurex-motors-glacier/, (route) => route.abort());
  await toTheProjects(page);
  await choose(page, "aurex-motors");
  const paint = page.getByTestId("stage-paint");
  await expect(page.getByTestId("stage-compare")).toHaveCount(0);
  await page.getByTestId("stage-step-vermelho").click();
  await expect(page.getByTestId("stage-step-vermelho")).toHaveAttribute("data-tag", "A");
  await expect(page.getByTestId("stage-compare")).toHaveCount(0);
  await expect(page.getByTestId("stage-step-vermelho")).not.toHaveAttribute("aria-busy", "true");
  // The one that does not come: said, and undone.
  await page.getByTestId("stage-step-glacier").click();
  await expect(page.getByTestId("stage-trouble")).toBeVisible();
  await expect(paint).toHaveAttribute("data-a", "2");
  await expect(paint).toHaveAttribute("data-b", "");
  await expect(page.getByTestId("stage-step-vermelho")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("stage-step-grafite").click();
  await expect(page.getByTestId("stage-step-grafite")).toHaveAttribute("data-tag", "B");
  await page.getByTestId("say-caio").click();
  await says(page, "caio", "tries");
  await page.getByTestId("stage-compare").click();
  await says(page, "caio", "shows");
  await expect(page.getByTestId("stage-line")).toContainText("Só o acabamento mudou");
  await page.getByTestId("stage-dial").focus();
  await page.keyboard.press("Home");
  await expect(page.getByTestId("stage-dial")).toHaveAttribute("aria-valuetext", "A 0%, B 100%");
  // Innermost first: the comparison, then him, then the work.
  await page.keyboard.press("Escape");
  await expect(paint).toHaveAttribute("data-on", "false");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("stage-line")).toHaveCount(0);
  await expect(stagePanel(page)).toBeVisible();
});

test("the portfolio's two versions are compared in silence, and left the same way: nothing opens by itself, and no way out leads to a contact", async ({ page, context }) => {
  test.setTimeout(100_000);
  const { outside } = await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page);
  await choose(page, "rockverse");
  await choose(page, "milweb");
  await expect(page.getByTestId("stage-line")).toHaveCount(0);
  await expect(page.getByTestId("stage-hint")).toContainText("Arraste o divisor");
  for (const [step, mark] of [["atual", "Escolher projeto"], ["anterior", "pasta Projetos"]] as const) {
    await page.getByTestId(`stage-step-${step}`).click();
    await expect(page.getByTestId("stage-mark")).toContainText(mark);
  }
  const view = page.viewportSize()!;
  await page.mouse.move(view.width * 0.5, view.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(view.width * 0.24, view.height * 0.4, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(1_500);
  await expect(page.getByTestId("stage-line")).toHaveCount(0);
  expect((await turn(page))[1]).toBe("");
  await expect(page.getByTestId("stage-next")).toHaveCount(0);
  await expect(page.getByTestId("stage-ending").locator("button")).toHaveCount(3);
  await expect(page.getByTestId("ending-again")).toContainText("ROCKVERSE");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1_500);
  await expect(hud(page)).toHaveAttribute("data-place", "projects");
  await expect(page.getByTestId("contact-panel")).toHaveCount(0);
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test("across the hall without stopping, nobody stops one; in silence, on the way back too; and Caio, called, gives just the answer", async ({ page, context }) => {
  test.setTimeout(120_000);
  await keepInside(context);
  const errors = trackErrors(page);
  await enterSelection(page);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await startPlaying(page);
  await ride(page, "projects");
  // Straight off, running: no card, no panel, and the camera stays the visitor's.
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1_300);
  await expect(page.getByTestId("show-cue")).toHaveCount(0);
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await page.keyboard.up("KeyW");
  await page.keyboard.up("ShiftLeft");
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("menu-team").click();
  await expect(hud(page)).toHaveAttribute("data-quiet", "true");
  await ride(page, "sketches");
  await ride(page, "projects");
  await page.waitForTimeout(3_500);
  await expect(page.getByTestId("show-cue")).toHaveCount(0);
  // The archive as it was left, and a work with nobody speaking of it.
  await page.getByTestId("dock-choose").click();
  await page.getByTestId("archive-search").fill("millead");
  await page.getByTestId("index-millead").click();
  await expect(stagePanel(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("stage-line")).toHaveCount(0);
  await page.getByTestId("stage-caio").click();
  await says(page, "caio", "tries");
  await page.getByTestId("stage-act").click();
  await page.waitForTimeout(1_200);
  expect((await turn(page))[2]).toBe("tries");
  await page.getByTestId("stage-all").click();
  await expect(page.getByTestId("archive-search")).toHaveValue("millead");
  expect(errors).toEqual([]);
});

test("one of Kavita's pages does not come: no comparison is made up, nobody is left waiting, and the work that is there opens", async ({ page, context }) => {
  test.setTimeout(90_000);
  await keepInside(context);
  await context.route(/devices\/kavita-institucional-desktop/, (route) => route.abort());
  await toTheProjects(page);
  await choose(page, "kavita-drones");
  await page.getByTestId("stage-duet").click();
  await expect(page.getByTestId("duet-lost")).toContainText("não há comparação para mostrar", { timeout: 15_000 });
  await expect(page.getByTestId("duet-line")).toHaveCount(0);
  await expect(page.getByTestId("duet-caio")).toHaveCount(0);
  await expect(page.getByTestId("duet-instead-company")).toHaveCount(0);
  await page.getByTestId("duet-instead-product").click();
  await expect(stagePanel(page).locator("[data-slug]")).toHaveAttribute("data-slug", "kavita-drones");
});

test("a sheet opened and shut with the keyboard gives the focus back to what opened it", async ({ page, context }) => {
  test.setTimeout(90_000);
  await keepInside(context);
  await toTheProjects(page);
  await choose(page, "kavita-drones");
  // A model off the shelf reaches the summary; the comparison opens over it and gives it back.
  await page.getByTestId("stage-step-modelos").press("Enter");
  await page.getByTestId("stage-model-1").press("Enter");
  await expect(page.getByTestId("stage-result")).toContainText("DJI Agras T70P no resumo");
  await page.getByTestId("stage-duet").press("Enter");
  await expect(duet(page).locator("[data-side]")).toHaveAttribute("data-side", "product");
  await page.keyboard.press("Escape");
  await expect(stagePanel(page)).toBeVisible();
  await expect(page.getByTestId("stage-model-1")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("stage-duet")).toBeFocused();
});

test("on a phone: one page at a time by its tab, the place kept, and a finger on the controls moves nobody @responsive", async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "the phone's own layout");
  test.setTimeout(110_000);
  await keepInside(context);
  const errors = trackErrors(page);
  await toTheProjects(page, true);
  await page.getByTestId("show-other").tap({ timeout: 12_000 });
  await page.getByTestId("guide-way-client").tap();
  await page.getByTestId("show-open").tap();
  await expect(duet(page)).toBeVisible();
  const before = await player(page);
  const viewport = page.viewportSize()!;
  await page.getByTestId("duet-company").tap();
  await expect(page.getByTestId("duet-first")).toContainText("WhatsApp");
  await page.getByTestId("say-phone").tap();
  await page.getByTestId("say-yes").tap();
  await says(page, "caio", "test");
  await page.getByTestId("duet-phone").tap();
  await expect(page.getByTestId("duet-line")).toContainText("As placas do menu recolhem");
  await page.getByTestId("duet-product").tap();
  await expect(duet(page).locator("[data-device]")).toHaveAttribute("data-device", "phone");
  for (const button of await duet(page).locator("button").all()) {
    const box = (await button.boundingBox())!;
    expect(box.height, (await button.textContent()) ?? "").toBeGreaterThanOrEqual(43.5);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5);
  }
  const after = await player(page);
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
  expect(errors).toEqual([]);
});
