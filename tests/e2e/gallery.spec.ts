import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

// Numbers from src/game/world/layout/floors.json (the Projects floor: fins, screens, `pitch`).
const LIFT = { z: [-6.3, -10.8] };
/** Before the stage opposite the lifts, where the floor's highlight stands (tests/e2e/projects.spec.ts has the exhibition itself). */
const FIRST = { x: 6.4, z: -8.55 };
/** In front of the screen beside it, on the wall of the same bay: a piece made for a client. */
const CLIENT = { x: 9.37, z: -1.7 };
const WHATSAPP = /^https:\/\/wa\.me\/\d{10,15}\?text=/;

// Numbers from src/game/world/floors/lab/plan.ts (the Lab as a cavern).
/** The pit under the intelligence, and its railing. */
const PIT = { x: -2.6, z: -8.55, rim: 5.4 };
/** The west end of the gallery's bench: whoever presents it stands beyond it. */
const GALLERY = { west: -13.3 };
/** From the railing by the lifts to where the gallery is looked at from, round the pit by the south. */
const TO_THE_GALLERY = [
  { x: 4.2, z: -13.6 },
  // Outside the base of the arm that stands at the railing there: between it and the hall's back.
  { x: 1.3, z: -15.9 },
  { x: -1.6, z: -15.9 },
  { x: -5.4, z: -14.1 },
  { x: -8.8, z: -13.5 },
];
/** The same, by the north and the west. */
const TO_THE_GALLERY_BY_THE_NORTH = [
  { x: 3.6, z: -3.4 },
  // Outside the other arm's base: between it and the hall's front.
  { x: 1.3, z: -1.2 },
  { x: -2.6, z: -1.2 },
  { x: -9.6, z: -5.4 },
  { x: -10.4, z: -11.2 },
  { x: -8.8, z: -13.5 },
];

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

  test("the highlight is on the stage, its whole sheet a step behind it; a client's piece says so, a proposal says it is one, and each leads to a project of one's own", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheGallery(page);

    // Opposite the lifts: the piece Rick chose as the floor's highlight. Its sheet is asked for from there.
    expect((await walkTo(page, FIRST, { tolerance: 0.6 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "stage");
    await page.keyboard.press("KeyE");
    const stage = page.getByTestId("stage-panel");
    await expect(stage.locator("[data-slug]")).toHaveAttribute("data-slug", "terral");
    await page.getByTestId("stage-dossier").click();
    const piece = page.getByTestId("exhibit-panel");
    await expect(piece).toBeVisible();
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "terral");
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-chapter", "overview");
    await expect(page.getByTestId("project-position")).toHaveText("Narrativa · projeto 01 / 27");
    // The presentation opens on the site's film.
    await expect(page.getByTestId("project-film")).toHaveAttribute("src", /\/portfolio\/films\/terral-filme\.mp4$/);
    // It is his own project, online, and the presentation says both in the light site's words.
    await expect(page.getByTestId("exhibit-status")).toContainText("no ar");
    await expect(page.getByTestId("exhibit-status")).toContainText("Projeto autoral");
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

    // Its chapters: the challenge and what was delivered…
    await page.keyboard.press("ArrowRight");
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-chapter", "challenge");
    await expect(page.getByTestId("project-problem")).toContainText("Sites de café especial");
    // …the experience: the piece as each kind of screen shows it, a desktop first, then whichever is asked for…
    await page.getByTestId("project-chapter-experience").click();
    const devices = page.getByTestId("exhibit-devices");
    await expect(devices).toHaveAttribute("data-device", "desktop");
    await expect(devices.locator("img")).toHaveAttribute("src", /\/portfolio\/devices\/terral-desktop\.webp$/);
    await page.getByTestId("exhibit-device-phone").click();
    await expect(devices).toHaveAttribute("data-device", "phone");
    await expect(devices.locator("img")).toHaveAttribute("src", /terral-phone\.webp$/);
    await expect(page.getByTestId("exhibit-device-phone")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("exhibit-device-tablet").click();
    await expect(devices.locator("img")).toHaveAttribute("src", /terral-tablet\.webp$/);

    // …and three more screens than the wall shows, each said what it is, none fetched before it is shown;
    const screens = page.getByTestId("exhibit-gallery").locator("figure");
    await expect(screens).toHaveCount(3);
    await expect(screens.first().locator("img")).toHaveAttribute("loading", "lazy");
    // how it was made;
    await page.getByTestId("project-chapter-making").click();
    await expect(page.getByTestId("exhibit-highlights").locator("li")).toHaveCount(3);
    await expect(page.getByTestId("project-stack")).toContainText("GSAP");
    // and its live site and the way to a project of one's own, with the guarantees the light site lists there.
    await page.getByTestId("project-chapter-contact").click();
    await expect(page.getByTestId("exhibit-quote-end")).toHaveAttribute("href", /TERRAL/);
    await expect(page.getByTestId("exhibit-live-end")).toHaveAttribute("href", /^https:\/\/terral-/);
    await expect(piece.getByTestId("trust-seals").locator("li")).toHaveCount(4);
    await expect(piece.getByTestId("trust-seals")).toContainText("O código é seu");
    await expect(page.getByTestId("project-up-next")).toContainText("Kavita Drones");
    // Closed, the stage is there again; closed too, the room.
    await page.keyboard.press("Escape");
    await expect(piece).toHaveCount(0);
    await expect(stage).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(stage).toHaveCount(0);

    // On a wall by the lifts: made for a client, and said to be. Its screen puts it on the stage. Its address
    // is not offered (Rick asked for that), but how it looks on each screen is shown.
    expect((await walkTo(page, { x: 9.37, z: -6.3 }, { tolerance: 0.5 })).reached).toBe(true);
    expect((await walkTo(page, CLIENT, { tolerance: 0.5 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "exhibit");
    await page.keyboard.press("KeyE");
    await expect(stage.locator("[data-slug]")).toHaveAttribute("data-slug", "kavita-drones", { timeout: 15_000 });
    await expect(stage).toContainText("Kavita Agro");
    await expect(page.getByTestId("stage-open")).toHaveText("Ver processo");
    await page.getByTestId("stage-open").click();
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "kavita-drones");
    await expect(piece).toContainText("Cliente: Kavita Agro");
    await expect(page.getByTestId("exhibit-metric")).toContainText("Cliente real");
    await expect(page.getByTestId("exhibit-live")).toHaveCount(0);
    await page.getByTestId("project-chapter-experience").click();
    await expect(page.getByTestId("exhibit-devices")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(piece).toHaveCount(0);

    // A demo made for a real company, which says so twice — what it is, and that it is not that
    // company's own site — and whose address opens.
    await page.getByTestId("stage-all").click();
    await page.getByTestId("index-debby-tour").click();
    await expect(stage).toContainText("Proposta · demonstração");
    await page.getByTestId("stage-dossier").click();
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "debby-tour");
    await expect(page.getByTestId("project-position")).toHaveText("Viagens · projeto 04 / 27");
    await expect(page.getByTestId("exhibit-status")).toContainText("Proposta comercial");
    await expect(page.getByTestId("exhibit-status")).toContainText("demo");
    await expect(page.getByTestId("exhibit-note")).toContainText("não é o site oficial");
    await expect(page.getByTestId("exhibit-live")).toHaveAttribute("href", /^https:\/\/debby-tour\./);
    await expect(page.getByTestId("exhibit-quote")).toHaveAttribute("href", /Debby/);
    await page.getByTestId("panel-close").click();
    await expect(piece).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the archive in the menu takes the visitor to the stage with a project on it, from any floor, and its sheet goes from one project to the next", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    // From the lobby: the archive lists every project.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("menu-projects").click();
    const index = page.getByTestId("project-index");
    await expect(index).toBeVisible();
    await expect(index.locator('[data-testid^="index-"]')).toHaveCount(27);
    await page.getByTestId("index-serengeti-wildlife-safaris").click();
    // Up in the lift, stood before the stage, the work on it and open.
    await expect(hud(page)).toHaveAttribute("data-place", "projects", { timeout: 60_000 });
    const stage = page.getByTestId("stage-panel");
    await expect(stage.locator("[data-slug]")).toHaveAttribute("data-slug", "serengeti-wildlife-safaris", { timeout: 20_000 });
    await page.getByTestId("stage-dossier").click();
    const piece = page.getByTestId("exhibit-panel");
    await expect(page.getByTestId("project-position")).toHaveText("Viagens · projeto 07 / 27");
    // The next project, and the one before it: the sheet goes along the floor's list, and the stage with it.
    await page.getByTestId("project-next").click();
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "samira-store");
    await page.getByTestId("project-previous").click();
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "serengeti-wildlife-safaris");
    await page.getByTestId("project-next").click();
    await page.keyboard.press("Escape");
    await expect(stage.locator("[data-slug]")).toHaveAttribute("data-slug", "samira-store");
    // Escape again gets up: the visitor is at the stage, its prompt within reach.
    await page.keyboard.press("Escape");
    await expect(stage).toHaveCount(0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "stage");
    await expect(prompt(page)).toContainText("Explorar Samira Store");
    expect(errors).toEqual([]);
  });

  test("a project of one's own is asked for from the stage, in the light site's own words, and what the walls used to say is there", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheGallery(page);
    await page.getByTestId("show-start").click({ timeout: 12_000 });
    const stage = page.getByTestId("stage-panel");
    await expect(stage).toBeVisible({ timeout: 15_000 });
    await page.getByTestId("stage-quote").click();
    const panel = page.getByTestId("quote-panel");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("Vamos fazer o seu?");
    await expect(page.getByTestId("quote-headline")).toContainText("Sites e sistemas que fazem seu negócio vender.");
    await expect(page.getByTestId("quote-lead")).toContainText("orçamento gratuito, sem compromisso");
    await expect(panel.getByTestId("trust-seals").locator("li")).toHaveCount(4);
    await expect(page.getByTestId("quote-delivers").locator("li")).toHaveCount(6);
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

    // Closed, the work is there again; closed too, the room is the visitor's, with legs that walk.
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(stage).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(prompt(page)).toHaveAttribute("data-kind", "stage", { timeout: 10_000 });
    expect((await walkTo(page, { x: 10, z: -8.55 }, { tolerance: 0.5 })).reached).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe("the guides of the departments", () => {
  test.beforeEach(async ({ page, context }) => {
    await stubOutside(context);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  /** In front of a floor's guide, where one talks to them (floors.json `guide`, interactables GUIDE_STAND). */
  const TALK = { x: 6.6, z: -10.9 };
  /** In front of Leon, in the cavern: a step from (8.6, -4.6) towards (13.4, -6.9). */
  const LEON_TALK = { x: 9.77, z: -5.16 };

  test("Sofia greets whoever steps out of the lift, says what she is, and goes a short way with the visitor, from the featured project", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheGallery(page);
    await expect(page.getByTestId("show-cue")).toContainText("Sofia", { timeout: 10_000 });
    expect((await walkTo(page, TALK, { tolerance: 0.4 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "guide");
    await expect(prompt(page)).toContainText("Falar com a Sofia");

    await page.keyboard.press("KeyE");
    const panel = page.getByTestId("guide-panel");
    await expect(panel).toBeVisible();
    await expect(page.getByTestId("guide-role")).toHaveText("Gerente de projetos");
    await expect(page.getByTestId("guide-note")).toContainText("agente de IA");
    // A client's work, three short ways, Caio, every project, going about alone, and a project of one's own.
    await expect(page.getByTestId("guide-ways").locator("button")).toHaveCount(8);
    await expect(page.getByTestId("guide-way-client")).toBeFocused();
    // What she is asked, she answers with what is known, there where she stands.
    await page.getByTestId("guide-ask-sales").click();
    await expect(page.getByTestId("guide-intro")).toContainText("Não tenho números confirmados");
    await page.getByTestId("guide-way-route-story").click();
    // The work open on the stage she stands by.
    const piece = page.getByTestId("stage-panel");
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "terral", { timeout: 20_000 });
    await page.keyboard.press("Escape");
    await expect(piece).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("Caio, the developer, answers to Sofia: spoken to at his bench he says so, opens the stage's work on it, and calls her over", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheGallery(page);
    // The people of the floor, as the HUD publishes them: "id:state:x,z:seat;…".
    const people = async () =>
      Object.fromEntries(
        ((await hud(page).getAttribute("data-staff")) ?? "")
          .split(";")
          .filter(Boolean)
          .map((row) => {
            const [id, state, at, seat] = row.split(":");
            const [x, z] = (at ?? "0,0").split(",").map(Number);
            return [id, { state, x: x ?? 0, z: z ?? 0, seat: Number(seat) }];
          }),
      );
    // On the arrival: Sofia by her stage, who waves, shows the work and is back at her place; Caio at work at his bench.
    const post = (await people()).sofia!;
    expect(Math.hypot(post.x - 5.5, post.z + 11.6)).toBeLessThan(0.3);
    await expect.poll(async () => (await people()).sofia?.state, { timeout: 12_000 }).toBe("idle");
    expect((await people()).caio?.state).toBe("working");
    const toCaio = async () => {
      expect((await walkTo(page, { x: 11.2, z: -11.4 }, { tolerance: 0.5 })).reached).toBe(true);
      expect((await walkTo(page, { x: 10.5, z: -13.7 }, { tolerance: 0.35 })).reached).toBe(true);
    };
    await toCaio();
    await expect(prompt(page)).toContainText("Falar com o Caio");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("guide-role")).toHaveText("Desenvolvedor");
    await expect(page.getByTestId("guide-team")).toContainText("Sofia");
    await expect(page.getByTestId("guide-note")).toContainText("agente de IA");
    await expect.poll(async () => (await people()).caio?.state, { timeout: 5_000 }).toBe("talking");
    // The work on the stage, on his bench: with nothing to choose first.
    await page.getByTestId("guide-way-screens").click();
    await expect(page.getByTestId("bench-panel").locator("[data-slug]")).toHaveAttribute("data-slug", "terral");
    await page.keyboard.press("Escape");
    await expect(prompt(page)).toContainText("Falar com o Caio");
    await page.keyboard.press("KeyE");
    // He calls the director over: she leaves her stage and comes to wait by the visitor.
    await page.getByTestId("guide-call").click();
    await expect(page.getByTestId("guide-panel")).toHaveCount(0);
    await expect
      .poll(
        async () => {
          const sofia = (await people()).sofia;
          const at = await player(page);
          return sofia ? Math.hypot(sofia.x - at.x, sofia.z - at.z) < 2.2 && sofia.state === "assisting" : false;
        },
        { timeout: 25_000 },
      )
      .toBe(true);
    expect(errors).toEqual([]);
  });

  test("Leon, in the Lab, takes the visitor to the core of technologies", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-lab").click();
    await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    expect((await walkTo(page, { x: 10.6, z: LIFT.z[0] })).reached).toBe(true);
    // The Lab is a cavern: Leon receives left of the way in, by the crystals (floors.json `guide`).
    expect((await walkTo(page, LEON_TALK, { tolerance: 0.4 })).reached).toBe(true);
    await expect(prompt(page)).toContainText("Falar com o Leon");
    await page.keyboard.press("KeyE");
    // The black hole made with Python (tests/e2e/hole.spec.ts), the core, the gallery of experiments, and each of the six in it — each with what is said of it.
    await expect(page.getByTestId("guide-ways").locator("button")).toHaveCount(9);
    await expect(page.getByTestId("guide-ways").locator("button").first()).toContainText("Criar um buraco negro com uma linha de Python");
    await expect(page.getByTestId("guide-way-piece-buraco-negro")).toContainText("experimento 04");
    await page.getByTestId("guide-way-core").click();
    await expect(page.getByTestId("tech-panel")).toBeVisible({ timeout: 20_000 });
    expect(errors).toEqual([]);
  });

  test("Leon takes the visitor to an experiment: the gallery opens on it, and he presents it from its end", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-lab").click();
    await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    expect((await walkTo(page, { x: 10.6, z: LIFT.z[0] })).reached).toBe(true);
    expect((await walkTo(page, LEON_TALK, { tolerance: 0.4 })).reached).toBe(true);
    await page.keyboard.press("KeyE");
    await page.getByTestId("guide-way-piece-rick-clone").click();
    await expect(page.getByTestId("showcase-panel")).toBeVisible({ timeout: 20_000 });
    await expect(hud(page)).toHaveAttribute("data-experiment", "rick-clone");
    await expect(page.getByTestId("showcase-item-rick-clone")).toHaveAttribute("aria-pressed", "true");
    // Only the black hole is made at the pit: the others leave the ring as it is (20 Dec 2026).
    await expect(hud(page)).toHaveAttribute("data-core", "");
    // Whoever presents it stands at the gallery's end, west of its bench: never in front of the panel.
    await expect
      .poll(async () => ((await hud(page).getAttribute("data-staff")) ?? "").split(";").some((part) => part.includes(":presenting:")), { timeout: 30_000 })
      .toBe(true);
    const staff = ((await hud(page).getAttribute("data-staff")) ?? "").split(";").filter(Boolean);
    const presenter = staff.find((part) => part.includes(":presenting:"))!;
    const [px] = presenter.split(":")[2]!.split(",").map(Number);
    expect(px).toBeLessThan(GALLERY.west - 0.2);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("showcase-panel")).toHaveCount(0);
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

  test("a sketch opens from the atelier's notebook as a sheet of work in progress, nothing sells, and closes back to the notebook", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-sketches").click();
    await expect(hud(page)).toHaveAttribute("data-place", "sketches", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    // The atelier (20 and 21 Dec 2026): every sketch is in the notebook of every sketch by the lifts.
    expect((await walkTo(page, { x: 10.55, z: -13.05 }, { run: true, tolerance: 0.3 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "sketchIndex");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("index-panel")).toBeVisible({ timeout: 10_000 });
    // A fan's concept: its notebook, and from there its study.
    await page.locator('[data-testid="index-item"][data-slug="akatsuki"]').click();
    await expect(page.getByTestId("draft-panel")).toBeVisible({ timeout: 10_000 });
    await page.getByTestId("draft-study").click();

    const sheet = page.getByTestId("exhibit-panel");
    await expect(sheet.locator("[data-sheet]")).toHaveAttribute("data-sheet", "sketch");
    await expect(sheet.locator("[data-slug]")).toHaveAttribute("data-slug", "akatsuki");
    await expect(sheet).toContainText("Rascunho 03");
    await expect(sheet).toContainText("Conceito não oficial");
    // A sketch is not sold: no guarantees, and the way to a quote is a plain link at the foot.
    await expect(sheet.getByTestId("trust-seals")).toHaveCount(0);
    await expect(page.getByTestId("exhibit-quote")).not.toHaveClass(/hq-action/);
    // Its screens, to pick from: the first has the keyboard.
    const frames = page.getByTestId("exhibit-frames");
    await expect(frames.locator("button")).toHaveCount(4);
    await expect(page.getByTestId("exhibit-frame-0")).toBeFocused();
    await page.getByTestId("exhibit-frame-2").click();
    await expect(page.getByTestId("exhibit-frame-2")).toHaveAttribute("aria-pressed", "true");
    await expect(frames).toHaveAttribute("data-frame", "2");
    await expect(page.getByTestId("exhibit-highlights").locator("li")).toHaveCount(4);
    await expect(page.getByTestId("exhibit-case")).toHaveCount(0);

    // Closed, the sheet gives the visitor back to the notebook it was opened from, and that to the index; closed, the room is theirs again.
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(page.getByTestId("draft-panel")).toBeVisible({ timeout: 5_000 });
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("index-panel")).toBeVisible({ timeout: 5_000 });
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("index-panel")).toHaveCount(0);
    expect((await walkTo(page, { x: 8.0, z: -11 }, { tolerance: 0.5 })).reached).toBe(true);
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
    // The gallery's experiment — My Company AI, on a first visit — lights nothing at the pit: only the
    // black hole is made there (Rick, 20 Dec 2026), and only its channel lights for the gallery.
    await expect(hud(page)).toHaveAttribute("data-experiment", "my-company-ai");
    await expect(hud(page)).toHaveAttribute("data-core", "");

    // The technologies of the house are asked of Leon, who takes the visitor to the railing in
    // front of the intelligence. (The key at the railing is the exercise in Python: hole.spec.ts.)
    expect((await walkTo(page, { x: 9.77, z: -5.16 }, { tolerance: 0.4 })).reached).toBe(true);
    await page.keyboard.press("KeyE");
    await page.getByTestId("guide-way-core").click();
    const panel = page.getByTestId("tech-panel");
    await expect(panel).toBeVisible({ timeout: 25_000 });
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
    // Asked again: back to nothing lit.
    await page.getByTestId("tech-react").click();
    await expect(hud(page)).toHaveAttribute("data-core", "");
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);

    // The gallery of experiments on the workshop's front, round the pit: one long panel, six small
    // pictures on a bench. Stood at, the key offers it; nothing takes the camera until it is asked.
    await expect(hud(page)).toHaveAttribute("data-station", "");
    for (const step of TO_THE_GALLERY) expect((await walkTo(page, step, { run: true, tolerance: 0.45 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "showcase");
    await expect(prompt(page)).toContainText("Ver os experimentos");
    await expect(page.getByTestId("showcase-panel")).toHaveCount(0);
    const before = await player(page);
    await page.keyboard.press("KeyE");
    // The camera goes square to the panel; once it is there the interface is laid on the panel itself.
    const surface = page.getByTestId("showcase-surface");
    await expect(surface).toHaveAttribute("data-ready", "true", { timeout: 15_000 });
    await expect(surface).toHaveAttribute("data-mode", "panel");
    await expect(surface).toHaveAttribute("data-slug", "my-company-ai");
    await expect(hud(page)).toHaveAttribute("data-surface", "true");
    await expect(page.getByTestId("showcase-stage")).toContainText("02 / 06");
    await expect(page.getByTestId("showcase-items").locator("button")).toHaveCount(6);
    await expect(page.getByTestId("showcase-action")).toBeFocused();
    // One title, and it is on the panel: nothing beside it says the same again.
    await expect(page.getByTestId("showcase-title")).toHaveCount(1);
    // The scene is not the mouse's while it is looked at.
    await expect(page.getByTestId("pointer-hint")).toHaveCount(0);
    // The panel and the six small pictures are whole inside the window: each a finger's size, under
    // the panel, and none under another.
    const view = page.viewportSize()!;
    const stage = (await page.getByTestId("showcase-stage").boundingBox())!;
    expect(stage.x).toBeGreaterThan(0);
    expect(stage.x + stage.width).toBeLessThan(view.width);
    expect(stage.width / view.width).toBeGreaterThan(0.6);
    const thumbs = await page
      .getByTestId("showcase-items")
      .locator("button")
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const box = button.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
        }),
      );
    thumbs.forEach((thumb, index) => {
      expect(thumb.left).toBeGreaterThanOrEqual(0);
      expect(thumb.right).toBeLessThanOrEqual(view.width);
      expect(thumb.bottom).toBeLessThanOrEqual(view.height);
      expect(thumb.bottom - thumb.top).toBeGreaterThanOrEqual(44);
      expect(thumb.top).toBeGreaterThanOrEqual(stage.y + stage.height - 1);
      if (index > 0) expect(thumb.left).toBeGreaterThanOrEqual(thumbs[index - 1]!.right - 1);
    });

    // 02 · My Company AI: one task for one press, from desk to desk, and what is handed in goes nowhere.
    const experiment = page.getByTestId("showcase-experiment");
    await expect(page.getByTestId("showcase-stage")).toContainText("Simulação local");
    await expect(page.getByTestId("showcase-status")).toContainText("Preparar uma publicação sobre o laboratório");
    await page.getByTestId("showcase-action").click();
    await expect(experiment).toHaveAttribute("data-phase", "running");
    // Pressed again while it is on its way (the button says it is busy, and takes the press all
    // the same): it is still the one task.
    await expect(page.getByTestId("showcase-action")).toHaveAttribute("aria-disabled", "true");
    await page.getByTestId("showcase-action").click({ force: true });
    await expect(experiment).toHaveAttribute("data-sent", "1");
    await expect(experiment).toHaveAttribute("data-phase", "running");
    await expect(experiment).toHaveAttribute("data-phase", "delivered", { timeout: 30_000 });
    await expect(experiment).toHaveAttribute("data-sent", "1");
    await expect(page.getByTestId("showcase-delivery")).toBeVisible();
    await expect(page.getByTestId("showcase-status")).toContainText("Nada foi publicado");
    await page.getByTestId("showcase-action").click();
    await expect(experiment).toHaveAttribute("data-phase", "revised");

    // Another one, by its button: the panel, the bench and the page agree on it; the pit is not its.
    await page.getByTestId("showcase-item-vorcaro-film").click();
    await expect(hud(page)).toHaveAttribute("data-experiment", "vorcaro-film");
    await expect(hud(page)).toHaveAttribute("data-core", "");
    await expect(surface).toHaveAttribute("data-slug", "vorcaro-film");
    await expect(page.getByTestId("showcase-item-vorcaro-film")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("showcase-item-my-company-ai")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("showcase-stage")).toContainText("05 / 06");
    // 05 · The film opens where the catalogue says it is, in another tab, and says so.
    await expect(page.getByTestId("showcase-action")).toHaveAttribute("href", "https://vorcaro-film.vercel.app");
    await expect(page.getByTestId("showcase-action")).toHaveAttribute("target", "_blank");
    await expect(page.getByTestId("showcase-stage")).toContainText("abre em outra aba");
    expect(await opened(page, () => page.getByTestId("showcase-action").click())).toMatch(/^https:\/\/vorcaro-film\.vercel\.app/);
    // The arrows go through them, round the ends, and the keyboard goes with the choice.
    await page.getByTestId("showcase-item-vorcaro-film").focus();
    await page.keyboard.press("ArrowRight");
    await expect(hud(page)).toHaveAttribute("data-experiment", "milclip");
    await page.keyboard.press("ArrowRight");
    await expect(hud(page)).toHaveAttribute("data-experiment", "llm-interview-academy");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(hud(page)).toHaveAttribute("data-experiment", "vorcaro-film");
    await expect(page.getByTestId("showcase-item-vorcaro-film")).toBeFocused();
    // Asked for fast, thirty times over: the last one asked for is the one shown, and it is alone.
    const quick = ["rick-clone", "milclip", "my-company-ai", "buraco-negro", "llm-interview-academy", "vorcaro-film"];
    for (let n = 0; n < 30; n += 1) await page.getByTestId(`showcase-item-${quick[n % quick.length]}`).click();
    await expect(hud(page)).toHaveAttribute("data-experiment", "vorcaro-film");
    await expect(surface).toHaveAttribute("data-slug", "vorcaro-film");
    await expect(experiment).toHaveCount(1);

    // How it was built takes the same panel: what the catalogue has of it, and its address.
    await page.getByTestId("showcase-how").click();
    await expect(hud(page)).toHaveAttribute("data-sheet", "true");
    const how = page.getByTestId("showcase-how-view");
    await expect(how).toHaveAttribute("data-slug", "vorcaro-film");
    await expect(page.getByTestId("showcase-back")).toBeFocused();
    await expect(page.getByTestId("showcase-summary")).toBeVisible();
    await expect(page.getByTestId("showcase-panel").getByTestId("trust-seals")).toHaveCount(0);
    expect(await page.getByTestId("showcase-modules").locator("li").count()).toBeGreaterThan(2);
    await expect(page.getByTestId("showcase-module-next-js")).toContainText("projetos");
    await expect(page.getByTestId("showcase-live")).toHaveAttribute("href", "https://vorcaro-film.vercel.app");
    expect(await opened(page, () => page.getByTestId("showcase-quote").click())).toMatch(WHATSAPP);
    // The experiment waits under it: one title is read, not two.
    await expect(page.getByTestId("showcase-title")).toBeHidden();
    // Esc closes it first, and the button that opened it has the keyboard again; the gallery stays.
    await page.keyboard.press("Escape");
    await expect(hud(page)).toHaveAttribute("data-sheet", "false");
    await expect(how).toHaveCount(0);
    await expect(page.getByTestId("showcase-how")).toBeFocused();
    await expect(surface).toHaveAttribute("data-slug", "vorcaro-film");
    // One with no address has no link to it, and no sentence about not having one.
    await page.getByTestId("showcase-item-my-company-ai").click();
    await page.getByTestId("showcase-how").click();
    await expect(how).toHaveAttribute("data-slug", "my-company-ai");
    await expect(page.getByTestId("showcase-live")).toHaveCount(0);
    await expect(how).not.toContainText("link público");
    await page.getByTestId("showcase-back").click();
    await expect(how).toHaveCount(0);
    await expect(page.getByTestId("showcase-how")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("showcase-panel")).toHaveCount(0);
    // Out: the visitor is where they stood, the camera theirs again, and the choice is kept.
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.15);
    await expect(prompt(page)).toHaveAttribute("data-kind", "showcase");
    await expect(page.getByTestId("pointer-hint")).toBeVisible();
    await expect(hud(page)).toHaveAttribute("data-surface", "false");
    await expect(hud(page)).toHaveAttribute("data-experiment", "my-company-ai");
    await expect(hud(page)).toHaveAttribute("data-core", "");
    expect((await walkTo(page, { x: -8.8, z: -11.9 }, { tolerance: 0.5 })).reached).toBe(true);
    expect(errors).toEqual([]);
  });

  test("each of the six does what it says: a correction, an answer in steps, a cut, the way to the core", async ({ page }) => {
    test.setTimeout(360_000);
    const errors = trackErrors(page);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-lab").click();
    await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    expect((await walkTo(page, { x: 10.6, z: LIFT.z[0] })).reached).toBe(true);
    for (const step of TO_THE_GALLERY) expect((await walkTo(page, step, { run: true, tolerance: 0.45 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "showcase");
    await page.keyboard.press("KeyE");
    const surface = page.getByTestId("showcase-surface");
    await expect(surface).toHaveAttribute("data-ready", "true", { timeout: 15_000 });
    const experiment = page.getByTestId("showcase-experiment");
    const stage = page.getByTestId("showcase-stage");
    /** Nothing in the page that could be heard is playing: the pictures move in silence. */
    const silent = () => page.evaluate(() => [...document.querySelectorAll("video, audio")].every((media) => (media as HTMLMediaElement).muted || (media as HTMLMediaElement).paused));

    // 01 · LLM Interview Academy: the question stays in English, the sample is a sample, and the
    // correction puts the article in — marked for whoever sees it and said for whoever does not.
    await page.getByTestId("showcase-item-llm-interview-academy").click();
    await expect(surface).toHaveAttribute("data-slug", "llm-interview-academy");
    await expect(page.getByTestId("showcase-title")).toHaveText("Tell me about yourself.");
    await expect(page.getByTestId("showcase-answer")).toContainText("I am developer from Brazil.");
    await expect(page.getByTestId("showcase-answer")).toContainText(/exemplo/i);
    await expect(page.getByTestId("showcase-added")).toHaveCount(0);
    await page.getByTestId("showcase-action").click();
    await expect(experiment).toHaveAttribute("data-corrected", "true");
    await expect(page.getByTestId("showcase-added")).toHaveText("a");
    await expect(page.getByTestId("showcase-answer")).toContainText("I am a developer from Brazil.");
    await expect(page.getByTestId("showcase-live")).toHaveAttribute("href", "https://llm-interview-academy.vercel.app");
    await page.getByTestId("showcase-action").click();
    await expect(experiment).toHaveAttribute("data-corrected", "false");
    expect(await silent()).toBe(true);

    // 03 · Rick Clone: a view of the process, said so. Each question is answered in four steps,
    // with no service behind it, and the answer is there in words when it has been through them.
    await page.getByTestId("showcase-item-rick-clone").click();
    await expect(stage).toContainText("Visualização do processo");
    await expect(page.getByTestId("showcase-note")).toContainText("Não é o Rick");
    await page.getByTestId("showcase-action").click();
    await expect(experiment).toHaveAttribute("data-asked", "0");
    await expect(page.getByTestId("showcase-caption")).not.toHaveText("");
    await expect(experiment).toHaveAttribute("data-over", "true", { timeout: 60_000 });
    await expect(page.getByTestId("showcase-told").locator("li")).toHaveCount(4);
    await page.getByTestId("showcase-question-2").click();
    await expect(experiment).toHaveAttribute("data-asked", "1");
    await expect(experiment).toHaveAttribute("data-over", "false");
    await expect(page.getByTestId("showcase-caption")).not.toHaveText("");
    expect(await silent()).toBe(true);
    // Left while it speaks: its words go with it.
    await page.getByTestId("showcase-item-milclip").click();
    await expect(surface).toHaveAttribute("data-slug", "milclip");
    await expect(page.getByTestId("showcase-caption")).toHaveCount(0);

    // 06 · MilClip: the window of the cut and the two marks answer the keyboard, the first mark
    // never passes the last, and the cut is a preview — nothing is exported. (A browser without
    // the film's codec says so and shows the still: either way the cut is made.)
    await expect
      .poll(async () => (await experiment.getAttribute("data-ready")) === "true" || (await experiment.getAttribute("data-failed")) === "true", { timeout: 20_000 })
      .toBe(true);
    const film = (await experiment.getAttribute("data-ready")) === "true";
    const windowBefore = Number(await experiment.getAttribute("data-window"));
    await page.getByTestId("showcase-window").focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    expect(Number(await experiment.getAttribute("data-window"))).toBeLessThan(windowBefore);
    // The arrows were the window's: the experiment did not change.
    await expect(hud(page)).toHaveAttribute("data-experiment", "milclip");
    await page.getByTestId("showcase-mark-start").focus();
    for (let n = 0; n < 40; n += 1) await page.keyboard.press("ArrowRight");
    const from = Number(await experiment.getAttribute("data-start"));
    const to = Number(await experiment.getAttribute("data-end"));
    expect(from).toBeGreaterThan(5);
    expect(from).toBeLessThan(to);
    await page.getByTestId("showcase-action").click();
    await expect(experiment).toHaveAttribute("data-phase", "played", { timeout: 30_000 });
    await expect(page.getByTestId("showcase-status")).toContainText(film ? "Nenhum arquivo é exportado" : "O vídeo não carregou");
    await expect(stage).toContainText("Big Buck Bunny");
    expect(await silent()).toBe(true);
    await page.getByTestId("showcase-action").click();
    await expect(experiment).toHaveAttribute("data-phase", "marking");

    // 04 · The black hole is the way to the core: the gallery lets go, the visitor is at the post
    // in front of the pit and the exercise in Python is the one there is — still experiment 04.
    await page.getByTestId("showcase-item-buraco-negro").click();
    // The one experiment made at the pit: its channel of the ring lights for it.
    await expect(hud(page)).toHaveAttribute("data-core", "piece:buraco-negro");
    await expect(stage).toContainText("Mude a massa com Python.");
    await page.getByTestId("showcase-action").click();
    await expect(page.getByTestId("showcase-panel")).toHaveCount(0, { timeout: 20_000 });
    await expect(hud(page)).toHaveAttribute("data-surface", "false");
    await expect(page.getByTestId("hole-panel")).toBeVisible({ timeout: 30_000 });
    await expect(hud(page)).toHaveAttribute("data-experiment", "buraco-negro");
    const post = await player(page);
    expect(Math.hypot(post.x - PIT.x, post.z - PIT.z)).toBeGreaterThan(PIT.rim);
    expect(errors).toEqual([]);
  });

  test("three visits: out of the lift, round the pit, every experiment, how one was built, back, the lift — nobody ever over the pit", async ({ page }) => {
    test.setTimeout(600_000);
    const errors = trackErrors(page);
    /** Whether anybody of the floor, or the visitor, is inside the pit's railing now. */
    const overThePit = async () => {
      const at = await player(page);
      const people = ((await hud(page).getAttribute("data-staff")) ?? "").split(";").filter(Boolean).map((part) => part.split(":")[2]!.split(",").map(Number));
      return [[at.x, at.z], ...people].some(([x, z]) => Math.hypot(x! - PIT.x, z! - PIT.z) < PIT.rim - 0.05);
    };
    const staffNow = async () =>
      ((await hud(page).getAttribute("data-staff")) ?? "").split(";").filter(Boolean).map((part) => {
        const [x, z] = part.split(":")[2]!.split(",").map(Number);
        return { x: x!, z: z! };
      });
    /**
     * To the next mark of the way. Somebody of the floor may be standing on it (they have a body,
     * and the walk goes by places of theirs): the visitor goes round them, as anybody would, on
     * the side away from the pit. Anything else in the way is a failure, and says where.
     */
    const walkOn = async (step: { x: number; z: number }) => {
      let result = await walkTo(page, step, { run: true, tolerance: 0.5 });
      for (let tries = 0; !result.reached && tries < 3; tries += 1) {
        const at = await player(page);
        const blocker = (await staffNow()).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
        if (!blocker || Math.hypot(blocker.x - at.x, blocker.z - at.z) > 1.5) break;
        const length = Math.hypot(step.x - at.x, step.z - at.z);
        const aside = [1, -1]
          .map((side) => ({ x: blocker.x + ((step.z - at.z) / length) * 1.5 * side, z: blocker.z - ((step.x - at.x) / length) * 1.5 * side }))
          .sort((a, b) => Math.hypot(b.x - PIT.x, b.z - PIT.z) - Math.hypot(a.x - PIT.x, a.z - PIT.z))[0]!;
        await walkTo(page, aside, { run: true, tolerance: 0.5, timeout: 12_000 });
        expect(await overThePit()).toBe(false);
        result = await walkTo(page, step, { run: true, tolerance: 0.5 });
      }
      // Somebody standing on the mark itself: a walker stops for a visitor close in front of them
      // (brain.ts, MINDING.yieldAhead), and may have stopped on it — their body then keeps the
      // visitor off it, however they come at it. The way is open all the same: come up beside
      // them, the visitor has passed the mark, and the next one says whether the way goes on.
      if (!result.reached) {
        const at = await player(page);
        const onTheMark = (await staffNow()).some((person) => Math.hypot(person.x - step.x, person.z - step.z) < 1.2);
        if (onTheMark && Math.hypot(at.x - step.x, at.z - step.z) < 1.6) return;
      }
      const people = (await staffNow()).map((person) => `${person.x},${person.z}`).join(" · ");
      expect(result.reached, `to ${step.x},${step.z}: stopped at ${result.at.x.toFixed(2)},${result.at.z.toFixed(2)}, the people of the floor at ${people}`).toBe(true);
    };
    const order = ["llm-interview-academy", "my-company-ai", "rick-clone", "buraco-negro", "vorcaro-film", "milclip"];
    /** The one each visit ends on: the next visit finds it still chosen. */
    const lasts = ["buraco-negro", "llm-interview-academy", "milclip"];
    for (let visit = 0; visit < 3; visit += 1) {
      await page.getByTestId("menu-toggle").click();
      await page.getByTestId("go-lab").click();
      await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
      await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
      // The last one chosen is still the one shown: the first time, My Company AI.
      await expect(hud(page)).toHaveAttribute("data-experiment", visit === 0 ? "my-company-ai" : lasts[visit - 1]!);
      // Straight out of whichever cabin the lift came up in.
      const cabin = await player(page);
      expect((await walkTo(page, { x: 10.6, z: cabin.z })).reached).toBe(true);
      expect(await overThePit()).toBe(false);
      // Straight at the pit: the railing stops the visitor.
      await walkTo(page, { x: PIT.x, z: PIT.z }, { run: true });
      expect(await overThePit()).toBe(false);
      const stopped = await player(page);
      expect(Math.hypot(stopped.x - PIT.x, stopped.z - PIT.z)).toBeGreaterThan(PIT.rim);
      // Back off the railing toward the lifts first: from where the railing stopped them, the command
      // post of the black hole (at the railing's east side) can stand right in the straight line on.
      await walkOn({ x: 6.6, z: cabin.z });
      // Round it, by the south one time and the north the next.
      const way = visit % 2 === 0 ? TO_THE_GALLERY : TO_THE_GALLERY_BY_THE_NORTH;
      for (const step of way) {
        await walkOn(step);
        expect(await overThePit()).toBe(false);
      }
      await expect(prompt(page)).toHaveAttribute("data-kind", "showcase");
      const stood = await player(page);
      await page.keyboard.press("KeyE");
      const surface = page.getByTestId("showcase-surface");
      await expect(surface).toHaveAttribute("data-ready", "true", { timeout: 15_000 });
      // It opens on the one the visit found chosen.
      await expect(surface).toHaveAttribute("data-slug", visit === 0 ? "my-company-ai" : lasts[visit - 1]!);
      for (const slug of order) {
        await page.getByTestId(`showcase-item-${slug}`).click();
        await expect(hud(page)).toHaveAttribute("data-experiment", slug);
        await expect(surface).toHaveAttribute("data-slug", slug);
        await expect(page.getByTestId("showcase-experiment")).toHaveCount(1);
        expect(await overThePit()).toBe(false);
      }
      const last = lasts[visit]!;
      await page.getByTestId(`showcase-item-${last}`).click();
      await expect(hud(page)).toHaveAttribute("data-experiment", last);
      // How it was built, and back: Esc closes that first, then the gallery.
      await page.getByTestId("showcase-how").click();
      await expect(page.getByTestId("showcase-how-view")).toHaveAttribute("data-slug", last);
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("showcase-how-view")).toHaveCount(0);
      await expect(page.getByTestId("showcase-how")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("showcase-panel")).toHaveCount(0);
      expect(await overThePit()).toBe(false);
      // Out: the scene offers the mouse again, the visitor is where they stood, and walks on.
      await expect(page.getByTestId("pointer-hint")).toBeVisible();
      const back = await player(page);
      expect(Math.hypot(back.x - stood.x, back.z - stood.z)).toBeLessThan(0.15);
      await walkOn({ x: -8.8, z: -12.3 });
      expect(await overThePit()).toBe(false);
      // Off the floor and back.
      await page.getByTestId("menu-toggle").click();
      await page.getByTestId("go-sketches").click();
      await expect(hud(page)).toHaveAttribute("data-place", "sketches", { timeout: 60_000 });
      await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    }
    expect(errors).toEqual([]);
  });
});

test.describe("on a phone", () => {
  test("the panel of a project of one's own fits the screen, with targets a finger can hit @responsive", async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    await stubOutside(context);
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await intoTheGallery(page, true);
    await page.getByTestId("show-start").tap({ timeout: 12_000 });
    await expect(page.getByTestId("stage-panel")).toBeVisible({ timeout: 15_000 });
    await page.getByTestId("stage-quote").tap();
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

  test("Sofia's panel fits the screen, with ways a finger can hit, and one of them leads to the featured project @responsive", async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    await stubOutside(context);
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await intoTheGallery(page, true);
    expect((await walkTo(page, { x: 6.6, z: -10.9 }, { tolerance: 0.4 })).reached).toBe(true);
    await page.getByTestId("interact-prompt").tap();
    const panel = page.getByTestId("guide-panel");
    await expect(panel).toBeVisible();
    const viewport = page.viewportSize()!;
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    for (const way of await page.getByTestId("guide-ways").locator("button").all()) {
      const target = (await way.boundingBox())!;
      expect(target.height).toBeGreaterThanOrEqual(44);
      expect(target.x + target.width).toBeLessThanOrEqual(viewport.width);
    }
    await page.getByTestId("guide-way-route-story").tap();
    await expect(page.getByTestId("stage-panel").locator("[data-slug]")).toHaveAttribute("data-slug", "terral", { timeout: 20_000 });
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
    // Without walking: the floor's own bar puts its film on the big screen.
    await page.getByTestId("walk-watch").tap();

    const bar = page.getByTestId("cinema-panel");
    await expect(bar).toBeVisible();
    await expect(page.getByTestId("film-caption")).toHaveAttribute("data-film", "terral-filme");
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
    await expect(page.getByTestId("film-caption")).toHaveAttribute("data-film", "kavita-drones-filme");
    await page.getByTestId("panel-close").tap();
    await expect(bar).toHaveCount(0);
    await expect(hud(page)).toHaveAttribute("data-film", "");
    expect(errors).toEqual([]);
  });
});
