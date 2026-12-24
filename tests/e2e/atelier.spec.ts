import { expect, test, type Page } from "@playwright/test";
import { worksOf } from "@/data/portfolio";
import { BENCH_SPECS, benchStand, collection } from "@/game/world/floors/atelier/plan";
import { draftAction, PRESENTATION } from "@/data/atelier";
import { camera, dragView, enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

/**
 * The sketch room as an atelier (Rick's brief of 20 Dec 2026, "O Ateliê do Impossível", and "A arara
 * de papel"): the lifts open on the macaw; it is taken from the drawing to the feathers and back by
 * the arrows, a drag and a touch; the coffee farm's book is looked into and its own sheet opened from
 * it; every sketch hangs as a sheet on one of four benches and opens its notebook there (Rick's
 * brief of 21 Dec 2026, "Os projetos do ateliê"), and is in the notebook of every sketch (the lectern,
 * the notebook under the macaw, the menu); the wave answers a push; the paper city rises; the artist
 * says her line and offers her three ways. Nothing else changes on other floors.
 */

const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";
const prompt = (page: Page) => page.getByTestId("interact-prompt");
/** What the scene says: the macaw's stage, the wave's energy, the city risen, the book looked into. */
const atelier = async (page: Page) => {
  const [stage = "0", wave = "0", city = "0", book = "0"] = ((await hud(page).getAttribute("data-atelier")) ?? "").split(":");
  return { stage: Number(stage), wave: Number(wave), city: Number(city), book: Number(book) };
};

async function face(page: Page, yaw: number) {
  for (let turn = 0; turn < 8; turn += 1) {
    const now = (await camera(page)).yaw - yaw;
    const by = Math.atan2(Math.sin(now), Math.cos(now));
    if (Math.abs(by) < 0.08) return;
    await dragView(page, Math.max(-420, Math.min(420, Math.round(by / 0.0046))));
    await page.waitForTimeout(250);
  }
}

async function toTheAtelier(page: Page) {
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("go-sketches").click();
  await expect(hud(page)).toHaveAttribute("data-place", "sketches", { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 20_000 });
}

/** Walks a route, each step reached. */
async function along(page: Page, steps: { x: number; z: number }[], tolerance = 0.4) {
  for (const step of steps) expect((await walkTo(page, step, { run: true, tolerance })).reached, `${step.x}, ${step.z}`).toBe(true);
}

test.describe("the atelier", () => {
  test.beforeEach(async ({ page }) => {
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("opens the lifts on the visitor out on its floor, the macaw over its table, and gives the macaw life from the drawing to the feathers and back", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheAtelier(page);
    const out = await player(page);
    expect(out.x).toBeLessThan(10);
    // At rest the three matters are there at once.
    await expect.poll(async () => (await atelier(page)).stage, { timeout: 5_000 }).toBeCloseTo(0.5, 1);
    await along(page, [{ x: 0.35, z: -7.4 }], 0.35);
    await face(page, 1.1);
    await expect(prompt(page)).toHaveAttribute("data-kind", "macaw");
    await expect(prompt(page)).toContainText("Dar vida ao desenho");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("macaw-panel")).toBeVisible({ timeout: 10_000 });
    // The arrows take it to the drawing, then to the feathers; the range says where it is.
    for (let i = 0; i < 9; i += 1) await page.keyboard.press("ArrowLeft");
    await expect.poll(async () => (await atelier(page)).stage, { timeout: 5_000 }).toBeLessThan(0.05);
    for (let i = 0; i < 16; i += 1) await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await atelier(page)).stage, { timeout: 5_000 }).toBeGreaterThan(0.95);
    // A drag sideways over the scene, back towards the drawing; the visitor does not walk meanwhile.
    const before = await player(page);
    const view = page.viewportSize()!;
    await page.mouse.move(view.width * 0.7, view.height * 0.45);
    await page.mouse.down();
    await page.mouse.move(view.width * 0.25, view.height * 0.45, { steps: 12 });
    await page.mouse.up();
    await expect.poll(async () => (await atelier(page)).stage, { timeout: 5_000 }).toBeLessThan(0.6);
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
    // Its model's credit, as its licence asks.
    await expect(page.getByTestId("macaw-credit")).toContainText("Mateus Schwaab");
    await expect(page.getByTestId("macaw-credit")).toContainText("CC BY 4.0");
    // Let go, it goes back to the drawing it was at rest.
    await page.getByTestId("macaw-back").click();
    await expect(page.getByTestId("macaw-panel")).toHaveCount(0);
    await expect.poll(async () => (await atelier(page)).stage, { timeout: 6_000 }).toBeCloseTo(0.5, 1);
    expect(errors).toEqual([]);
  });

  test("opens Império do Café's notebook at its sheet on the bench of games: its question, the result under the tracing paper, the farm looked into from it, and the room again", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheAtelier(page);
    await along(page, [benchStand("games", 0)], 0.3);
    await face(page, Math.PI);
    await expect(prompt(page)).toHaveAttribute("data-kind", "draft");
    await expect(prompt(page)).toContainText("Ver rascunho · Império do Café");
    await page.keyboard.press("KeyE");
    const draft = page.getByTestId("draft-panel");
    await expect(draft).toBeVisible({ timeout: 10_000 });
    await expect(draft.locator("[data-slug]").first()).toHaveAttribute("data-slug", "imperio-cafe");
    await expect(page.getByTestId("draft-question")).toHaveText("Como simular uma safra de café inteira num celular?");
    await expect(page.getByTestId("draft-back")).toContainText("Voltar à sala");
    // The tracing paper over the real result (its film, the piece's own picture as its cover): dragged aside by the hand.
    await expect(page.getByTestId("draft-film")).toHaveAttribute("poster", /imperio-cafe/);
    // The illustration on its page is the one of this piece, not the drawing it falls back on.
    await expect(page.getByTestId("draft-left").getByTestId("draft-drawing")).toHaveAttribute("data-shown", "art");
    await expect(page.getByTestId("draft-left").getByTestId("draft-drawing")).toHaveAttribute("data-art", "cafe");
    const figure = (await page.getByTestId("draft-result").boundingBox())!;
    await page.mouse.move(figure.x + figure.width * 0.1, figure.y + figure.height / 2);
    await page.mouse.down();
    await page.mouse.move(figure.x + figure.width * 0.9, figure.y + figure.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(draft.locator("[data-lifted]").first()).toHaveAttribute("data-lifted", "1");
    // Its film of a minute, played where the picture is.
    await expect(draft.locator("[data-action]").first()).toHaveAttribute("data-action", "demo");
    await page.getByTestId("draft-action").click();
    const film = page.getByTestId("draft-film");
    await expect(film).toHaveAttribute("src", /imperio-cafe-60s\.mp4/);
    await expect.poll(() => film.evaluate((video: HTMLVideoElement) => video.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.5);
    await page.screenshot({ path: test.info().outputPath("demo.png") });
    // The third of its frames takes the film to that second.
    await expect(page.getByTestId("draft-moment")).toHaveCount(3);
    await page.getByTestId("draft-moment").nth(2).click();
    await expect.poll(() => film.evaluate((video: HTMLVideoElement) => video.currentTime), { timeout: 15_000 }).toBeGreaterThan(45);
    // The farm, looked into from here; its tab comes back to the notebook.
    await page.getByTestId("draft-gesture").click();
    await expect(page.getByTestId("book-panel")).toBeVisible({ timeout: 10_000 });
    await expect.poll(async () => (await atelier(page)).book, { timeout: 5_000 }).toBe(1);
    const tab = page.getByTestId("book-open");
    const box = (await tab.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await tab.click();
    await expect(page.getByTestId("draft-panel")).toBeVisible({ timeout: 5_000 });
    await expect(page.getByTestId("book-panel")).toHaveCount(0);
    // Closed, the visitor has the room and the bench again.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("draft-panel")).toHaveCount(0);
    await page.waitForTimeout(600);
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "draft", { timeout: 15_000 });
    expect(errors).toEqual([]);
  });

  test("has every sketch in the notebook of every sketch, by its title, a tab for each bench; a title opens its notebook, and closing it comes back to the same tab", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheAtelier(page);
    const works = worksOf("sketches");
    // From the lectern by the lifts.
    await along(page, [{ x: 10.55, z: -13.05 }], 0.3);
    await face(page, -0.55);
    await expect(prompt(page)).toHaveAttribute("data-kind", "sketchIndex");
    await page.keyboard.press("KeyE");
    const index = page.getByTestId("index-panel");
    await expect(index).toBeVisible({ timeout: 10_000 });
    await expect(index).toContainText(`Ver todos os rascunhos (${works.length})`);
    await expect(page.getByTestId("index-item")).toHaveCount(works.length);
    expect(await page.getByTestId("index-item").evaluateAll((items) => items.map((item) => item.getAttribute("data-slug")))).toEqual(works.map((work) => work.slug));
    // Every one opens its own notebook, and closing it comes back here.
    for (const work of works) {
      await page.locator(`[data-testid="index-item"][data-slug="${work.slug}"]`).click();
      const draft = page.getByTestId("draft-panel");
      await expect(draft).toBeVisible({ timeout: 10_000 });
      await expect(draft.locator("[data-slug]").first()).toHaveAttribute("data-slug", work.slug);
      await expect(draft.locator("[data-action]").first()).toHaveAttribute("data-action", draftAction(work) ?? "");
      await expect(page.getByTestId("draft-back")).toContainText("Voltar ao índice");
      if (work.live) await expect(page.getByTestId("draft-action")).toHaveAttribute("href", work.live);
      // Its own illustration, and its film of a minute whatever else can be done with it.
      const drawn = page.getByTestId("draft-left").getByTestId("draft-drawing");
      await expect(drawn).toHaveAttribute("data-art", PRESENTATION[work.slug]!.art!);
      await expect(drawn).toHaveAttribute("data-shown", "art");
      await expect(page.getByTestId("draft-film")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(index).toBeVisible({ timeout: 5_000 });
    }
    // A bench's tab, kept when its notebook is closed.
    await page.getByTestId("index-tab-stories").click();
    await expect(page.getByTestId("index-item")).toHaveCount(4);
    await page.locator('[data-testid="index-item"][data-slug="age-of-dragons"]').click();
    await expect(page.getByTestId("draft-panel")).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("index-list")).toHaveAttribute("data-tab", "stories", { timeout: 5_000 });
    await page.keyboard.press("Escape");
    await expect(index).toHaveCount(0);
    // From the notebook under the macaw, its slip saying how many there are.
    await along(page, [{ x: 4.5, z: -10.6 }, { x: 0.35, z: -9.75 }], 0.3);
    await face(page, 1.3);
    await expect(prompt(page)).toHaveAttribute("data-kind", "sketchIndex");
    // And from the menu, anywhere.
    await page.getByTestId("menu-toggle").click();
    await expect(page.getByTestId("menu-sketches")).toContainText(`Ver todos os rascunhos (${works.length})`);
    await page.getByTestId("menu-sketches").click();
    await expect(index).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
  });

  test("turns from one sketch to the next and the one before, round the whole room, by its buttons and the arrows, and gives the visitor back where they stood", async ({ page }) => {
    const errors = trackErrors(page);
    await toTheAtelier(page);
    const works = worksOf("sketches");
    const before = await player(page);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("menu-sketches").click();
    await page.locator(`[data-testid="index-item"][data-slug="${works[0]!.slug}"]`).click();
    const book = page.getByTestId("draft-panel").locator("[data-slug]").first();
    await expect(book).toHaveAttribute("data-slug", works[0]!.slug);
    // Quickly through them all: what is on the page at the end is the last one asked for, with its own illustration.
    for (let i = 0; i < works.length + 2; i += 1) await page.getByTestId("draft-next").click();
    await expect(book).toHaveAttribute("data-slug", works[2]!.slug);
    const drawn = page.getByTestId("draft-left").getByTestId("draft-drawing");
    await expect(drawn).toHaveAttribute("data-art", PRESENTATION[works[2]!.slug]!.art!);
    await expect(drawn).toHaveAttribute("data-shown", "art");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(book).toHaveAttribute("data-slug", works.at(-1)!.slug);
    await expect(page.getByTestId("draft-next")).toBeFocused();
    // Its whole record, and back; then the index, then the room, the visitor where they were.
    await page.getByTestId("draft-study").click();
    await expect(page.getByTestId("exhibit-panel")).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Escape");
    await expect(book).toHaveAttribute("data-slug", works.at(-1)!.slug);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("index-panel")).toBeVisible({ timeout: 5_000 });
    await page.keyboard.press("Escape");
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
    expect(errors).toEqual([]);
  });

  test("keeps the room's own drawings where the illustrations do not come", async ({ page }) => {
    // Missing pictures are what this is about: the browser's own notice of them is not an error of the page.
    await page.route("**/atelier/folhas-*.webp", (route) => route.abort());
    await toTheAtelier(page);
    await expect.poll(async () => (await hud(page).getAttribute("data-atelier"))?.split(":")[4], { timeout: 20_000 }).toBe(String(collection(worksOf("sketches")).sheets.length));
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("menu-sketches").click();
    await page.locator('[data-testid="index-item"][data-slug="spiderman-bnd"]').click();
    await expect(page.getByTestId("draft-left").getByTestId("draft-drawing")).toHaveAttribute("data-shown", "drawing");
    await expect(page.getByTestId("draft-action")).toBeVisible();
  });

  test("hangs every sketch as a sheet on its bench, each lit as one comes to it and opening its own notebook there, the scene still under it", async ({ page }) => {
    test.slow();
    test.setTimeout(420_000);
    const errors = trackErrors(page);
    await toTheAtelier(page);
    const works = worksOf("sketches");
    const shown = collection(works);
    await expect.poll(async () => (await hud(page).getAttribute("data-atelier"))?.split(":")[4], { timeout: 20_000 }).toBe(String(shown.sheets.length));
    const yaw = { front: Math.PI, back: 0, far: Math.PI / 2 } as const;
    // Round the room: the games, the showcases, the archives, the stories.
    const order = ["games", "showcases", "archives", "stories"] as const;
    const via: Record<(typeof order)[number], { x: number; z: number }[]> = { games: [], showcases: [{ x: 3.2, z: -11.6 }], archives: [{ x: -4, z: -12.2 }], stories: [] };
    for (const bench of order) {
      for (const step of via[bench]) await walkTo(page, step, { run: true, tolerance: 0.5 });
      const sheets = shown.sheets.filter((sheet) => sheet.bench === bench);
      for (const sheet of sheets) {
        const work = works.find((each) => each.slug === sheet.slug)!;
        // Up to its stand (again, nearer, if a step too many left the visitor at the next sheet's).
        for (let tries = 0; tries < 3; tries += 1) {
          await walkTo(page, benchStand(bench, sheet.slot), { tolerance: tries === 0 ? 0.3 : 0.15 });
          await face(page, yaw[BENCH_SPECS[bench].wall]);
          await expect(prompt(page)).toHaveAttribute("data-kind", "draft", { timeout: 15_000 });
          if ((await prompt(page).textContent())?.includes(work.title)) break;
        }
        await expect(prompt(page)).toContainText(work.title);
        await page.keyboard.press("KeyE");
        const draft = page.getByTestId("draft-panel");
        await expect(draft).toBeVisible({ timeout: 10_000 });
        await expect(draft.locator("[data-slug]").first()).toHaveAttribute("data-slug", work.slug);
        await page.keyboard.press("Escape");
        await expect(draft).toHaveCount(0);
      }
    }
    expect(errors).toEqual([]);
  });

  test("sets the wave going with a push and lets it stop by itself; raises the paper city while its piece is looked at", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheAtelier(page);
    await along(page, [{ x: 4.5, z: -11.4 }, { x: 6.0, z: -13.45 }], 0.35);
    await face(page, 0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "wave");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("wave-panel")).toBeVisible({ timeout: 10_000 });
    await page.getByTestId("wave-push").click();
    await expect.poll(async () => (await atelier(page)).wave, { timeout: 3_000 }).toBeGreaterThan(0.01);
    await expect(page.getByTestId("wave-how")).toBeVisible();
    await expect.poll(async () => (await atelier(page)).wave, { timeout: 30_000 }).toBeLessThan(0.002);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("wave-panel")).toHaveCount(0);
    // The paper city, on the bench of games: unfolded from Pânico de Estado's notebook, back to it after.
    await along(page, [{ x: 4.5, z: -8.0 }, benchStand("games", 1)], 0.3);
    await face(page, Math.PI);
    await expect(prompt(page)).toContainText("Pânico de Estado", { timeout: 15_000 });
    const resting = (await atelier(page)).city;
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("draft-panel")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("draft-action")).toHaveText(/Jogar/);
    await page.getByTestId("draft-gesture").click();
    await expect(page.getByTestId("city-panel")).toContainText("Pânico de Estado");
    await expect.poll(async () => (await atelier(page)).city, { timeout: 8_000 }).toBeGreaterThan(0.95);
    expect(resting).toBeLessThan(0.5);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("draft-panel")).toBeVisible({ timeout: 5_000 });
    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
  });

  test("its artist says her line, offers her three ways, and a way followed leads to the bench chosen", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheAtelier(page);
    // She draws at her bench, and now and then goes to look at something in the room: the visitor goes up to her where she is.
    const maya = async () => {
      const part = ((await hud(page).getAttribute("data-staff")) ?? "").split(";").find((each) => each.startsWith("maya:"))!;
      const [x, z] = part.split(":")[2]!.split(",").map(Number);
      return { x: x!, z: z! };
    };
    for (let tries = 0; tries < 8; tries += 1) {
      const at = await maya();
      const me = await player(page);
      const away = Math.hypot(me.x - at.x, me.z - at.z) || 1;
      await walkTo(page, { x: at.x + ((me.x - at.x) / away) * 1.3, z: at.z + ((me.z - at.z) / away) * 1.3 }, { run: true, tolerance: 0.5, timeout: 12_000 });
      if ((await prompt(page).textContent().catch(() => ""))?.includes("Maya")) break;
      await page.waitForTimeout(800);
    }
    await expect(prompt(page)).toContainText("Maya", { timeout: 10_000 });
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("guide-intro")).toHaveText("Aqui dentro, até as ideias que deram errado ganharam vida. Cuidado com o que você toca.");
    await expect(page.getByTestId("guide-ways").locator("button")).toHaveText([/Explorar conceitos/, /Testar uma habilidade/, /Explorar sozinho/]);
    // Exploring alone ends the conversation.
    await page.getByTestId("guide-way-alone").click();
    await expect(page.getByTestId("guide-panel")).toHaveCount(0);
    // Asked again: a skill to try — the visitor is taken to the wave, and it opens there.
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("guide-panel")).toBeVisible({ timeout: 10_000 });
    await page.getByTestId("guide-way-skill").click();
    await expect(page.getByTestId("wave-panel")).toBeVisible({ timeout: 40_000 });
    expect(errors).toEqual([]);
  });

  test("speaks the visitor's language (/en), and is left and come back to three times with nothing doubled", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page, "/en");
    await startPlaying(page);
    for (let visit = 0; visit < 3; visit += 1) {
      await toTheAtelier(page);
      await expect(page.getByTestId("arrival")).toContainText("Sketch room");
      await page.getByTestId("menu-toggle").click();
      await page.getByTestId("go-media").click();
      await expect(hud(page)).toHaveAttribute("data-place", "media", { timeout: 60_000 });
      await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 20_000 });
    }
    await toTheAtelier(page);
    await along(page, [{ x: 0.35, z: -7.4 }], 0.35);
    await face(page, 1.1);
    await expect(prompt(page)).toContainText("Bring the drawing to life");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("macaw-panel")).toHaveCount(1);
    await expect(page.getByTestId("macaw-hint")).toContainText("from line to feather");
    await page.keyboard.press("Escape");
    // The notebook of every sketch in English, a sketch's notebook too.
    await page.getByTestId("menu-toggle").click();
    await expect(page.getByTestId("menu-sketches")).toContainText(`See every sketch (${worksOf("sketches").length})`);
    await page.getByTestId("menu-sketches").click();
    await expect(page.getByTestId("index-tab-showcases")).toContainText("Showcases");
    await page.locator('[data-testid="index-item"][data-slug="nexus-geek"]').click();
    await expect(page.getByTestId("draft-question")).toHaveText("How do you make light bend in the browser?");
    await expect(page.getByTestId("draft-action")).toContainText("Watch the demo");
    await expect(page.getByTestId("draft-next")).toContainText("Next");
    expect(errors).toEqual([]);
  });
});

test.describe("the atelier on a phone", () => {
  test("opens a sketch's notebook from the menu, its question, its picture and its action one under the other @responsive", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheAtelier(page);
    await page.getByTestId("menu-toggle").tap();
    await page.getByTestId("menu-sketches").tap();
    await page.locator('[data-testid="index-item"][data-slug="nexus-geek"]').tap();
    await expect(page.getByTestId("draft-panel")).toBeVisible({ timeout: 10_000 });
    const top = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
    const question = await top("draft-question");
    const result = await top("draft-result");
    const action = await top("draft-action");
    expect(question).toBeLessThan(result);
    expect(result).toBeLessThan(action);
    const view = page.viewportSize()!;
    const right = (await page.getByTestId("draft-right").boundingBox())!;
    expect(right.x + right.width).toBeLessThanOrEqual(view.width + 1);
    // The ways back, before and after: in sight and big enough for a finger, however far the notebook is read.
    await page.getByTestId("draft-study").scrollIntoViewIfNeeded();
    for (const id of ["draft-back", "draft-previous", "draft-next"]) {
      const way = (await page.getByTestId(id).boundingBox())!;
      expect(way.height, id).toBeGreaterThanOrEqual(44);
      expect(way.y, id).toBeGreaterThanOrEqual(0);
      expect(way.x + way.width, id).toBeLessThanOrEqual(view.width);
    }
    await page.getByTestId("draft-next").tap();
    await expect(page.getByTestId("draft-panel").locator("[data-slug]").first()).toHaveAttribute("data-slug", "age-of-dragons");
    await expect.poll(() => page.evaluate(() => document.querySelector(".nb-desk")!.scrollTop)).toBe(0);
    await page.getByTestId("draft-action").tap();
    await expect(page.getByTestId("draft-panel").locator("[data-lifted]").first()).toHaveAttribute("data-lifted", "1");
    await page.getByTestId("draft-back").tap();
    await expect(page.getByTestId("index-panel")).toBeVisible({ timeout: 5_000 });
    expect(errors).toEqual([]);
  });

  test("gives the macaw life with a finger: the verb without a key, targets a finger can hit, the way back in sight @responsive", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheAtelier(page);
    await along(page, [{ x: 0.35, z: -7.4 }], 0.35);
    await face(page, 1.1);
    await expect(prompt(page)).toHaveAttribute("data-kind", "macaw");
    const target = (await prompt(page).boundingBox())!;
    expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
    await prompt(page).tap();
    await expect(page.getByTestId("macaw-panel")).toBeVisible({ timeout: 10_000 });
    const range = (await page.getByTestId("macaw-stage").boundingBox())!;
    expect(range.height).toBeGreaterThanOrEqual(44);
    const back = (await page.getByTestId("macaw-back").boundingBox())!;
    expect(back.height).toBeGreaterThanOrEqual(44);
    // The panel stays on the screen.
    const panel = (await page.getByTestId("macaw-panel").boundingBox())!;
    const view = page.viewportSize()!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(view.width + 1);
    await page.getByTestId("macaw-back").tap();
    await expect(page.getByTestId("macaw-panel")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
