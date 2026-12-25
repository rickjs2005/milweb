import { expect, test, type Page } from "@playwright/test";
import { camera, dragView, enterSelection, experience, holdMouse, hud, player, pointerHint, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

/**
 * The Neural Core over the Lab's pit (Rick's brief of 24 Dec 2026, part 10): what a visitor does with it
 * from the lobby on, with the mouse, the keyboard and a finger. The exercise in Python, which is one of
 * its six forms, has its own file (hole.spec.ts); the shapes as data have theirs (tests/unit/neural.test.ts).
 */

const OUT_OF_THE_LIFT = { x: 10.6, z: -6.3 };
const RAILING = { x: 3.75, z: -8.55 };
/** Beside the post and out of its reach: whoever is only passing. */
const PASSING = { x: 6.6, z: -8.55 };
const BEFORE_MODEL = { x: -9.2, z: -9 };
const SOFTWARE = "the scene is drawn on the CPU here: nothing timed against it means anything";
const SLUGS = ["llm-interview-academy", "my-company-ai", "rick-clone", "buraco-negro", "vorcaro-film", "milclip"] as const;

const prompt = (page: Page) => page.getByTestId("interact-prompt");
const panel = (page: Page) => page.getByTestId("neural-panel");
const surface = (page: Page) => page.getByTestId("neural-surface");
const card = (page: Page) => page.getByTestId("neural-card");
const form = (page: Page) => page.getByTestId("neural-form");

/** The core as the scene has it: the shape it is in or leaving, the one it is asked for, how far between them, how far into the hole, its points, its sparks, and whether its brain is a real one's. */
async function core(page: Page) {
  const [shapes = ">", progress = "0", fall = "0", points = "0", sparks = "0", greetings = "0", made = "", brain = ""] = ((await hud(page).getAttribute("data-neural")) ?? "").split(":");
  const [from = "", to = ""] = shapes.split(">");
  return { from, to, progress: Number(progress), fall: Number(fall), points: Number(points), sparks: Number(sparks), greetings: Number(greetings), made: made.split(","), brain };
}

async function hand(page: Page) {
  const [yaw = 0, pitch = 0, zoom = 1] = ((await hud(page).getAttribute("data-neural-hand")) ?? "0:0:1").split(":").map(Number);
  return { yaw, pitch, zoom };
}

/** Waits until the cloud stands in a shape. */
async function stands(page: Page, shape: string) {
  await expect
    .poll(async () => {
      const now = await core(page);
      return `${now.from}>${now.to}:${now.progress}:${now.fall}`;
    }, { timeout: 12_000 })
    .toBe(`${shape}>${shape}:1:0`);
}

async function intoTheLab(page: Page, touch = false) {
  const press = (id: string) => (touch ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("menu-toggle");
  await press("go-lab");
  await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
  expect((await walkTo(page, OUT_OF_THE_LIFT)).reached).toBe(true);
}

async function toThePost(page: Page, touch = false) {
  await intoTheLab(page, touch);
  expect((await walkTo(page, RAILING, { tolerance: 0.45 })).reached).toBe(true);
  await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
}

async function open(page: Page, touch = false) {
  if (touch) await prompt(page).tap();
  else await page.keyboard.press("KeyE");
  await expect(panel(page)).toBeVisible();
}

/** Turns the core with the mouse held on a free part of the picture. */
async function drag(page: Page, dx: number, dy = 0) {
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width * 0.36, height * 0.7);
  await page.mouse.down();
  await page.mouse.move(width * 0.36 + dx, height * 0.7 + dy, { steps: 12 });
  await page.mouse.up();
}

test.describe("the Neural Core", () => {
  test.beforeEach(async ({ page }) => {
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("the Lab chosen at the miniature sends one wave over it for each choice, and the lift takes the visitor there", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    /** How many waves there have been, and how far the one under way has gone ("" when none is). */
    const wave = async () => {
      const [waves = "0", along = ""] = ((await hud(page).getAttribute("data-reception")) ?? "").split(":").slice(-2);
      return { waves: Number(waves), along };
    };
    expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 0, z: -7.4 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, BEFORE_MODEL, { run: true })).reached).toBe(true);
    for (let turn = 0; turn < 8; turn += 1) {
      const { yaw } = await camera(page);
      const off = Math.atan2(Math.sin(Math.PI / 2 - yaw), Math.cos(Math.PI / 2 - yaw));
      if (Math.abs(off) < 0.05) break;
      await dragView(page, Math.max(-700, Math.min(700, -off / 0.0046)));
      await page.waitForTimeout(250);
    }
    // Decided on with a button of its own: the list goes with it, and is opened again for another.
    const open = async () => {
      if ((await page.getByTestId("model-panel").count()) > 0) return;
      await expect(prompt(page)).toHaveAttribute("data-kind", "model");
      await page.keyboard.press("KeyE");
      await expect(page.getByTestId("model-panel")).toBeVisible();
    };
    const decide = async (floor: string) => {
      await open();
      await page.getByTestId(`floor-${floor}`).click();
      await page.getByTestId("floor-trace").click();
      await expect(page.getByTestId("lobby-way")).toHaveAttribute("data-destination", floor);
    };
    await open();
    expect((await wave()).waves).toBe(0);
    // Looked at, and not chosen: nothing.
    await page.getByTestId("floor-lab").hover();
    await page.waitForTimeout(400);
    expect((await wave()).waves).toBe(0);

    await decide("lab");
    await expect.poll(async () => (await wave()).waves).toBe(1);
    // The choice waits for nothing: another floor in the middle of the wave, and it is put out.
    await decide("media");
    await expect.poll(async () => (await wave()).along, { timeout: 3000 }).toBe("");
    await page.waitForTimeout(1600);
    expect((await wave()).waves).toBe(1);
    // Back to the Lab: one more, once, and the miniature as it was after it.
    await decide("lab");
    await expect.poll(async () => (await wave()).waves).toBe(2);
    await expect.poll(async () => (await wave()).along, { timeout: 5000 }).toBe("");
    await page.waitForTimeout(1500);
    expect(await wave()).toEqual({ waves: 2, along: "" });
    // Nothing of the Lab has been fetched for it.
    expect(await page.evaluate(() => performance.getEntriesByType("resource").filter((entry) => entry.name.includes("/experiments/neural")).length)).toBe(0);

    await expect(page.getByTestId("model-panel")).toHaveCount(0);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-lab").click();
    await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    await stands(page, "brain");
    expect((await core(page)).points).toBeGreaterThanOrEqual(12_000);
    expect(errors).toEqual([]);
  });

  test("opens for whoever asks and for nobody who passes; turned, tapped, gone through and closed, the visitor is where they were", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheLab(page);
    // Passing in front of the post, nothing opens and nothing is offered.
    expect((await walkTo(page, PASSING)).reached).toBe(true);
    await page.waitForTimeout(600);
    await expect(panel(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveCount(0);

    expect((await walkTo(page, RAILING, { tolerance: 0.45 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
    await expect(prompt(page)).toContainText("Explorar o núcleo");
    await expect(page.getByTestId("interact-prompt")).toHaveCount(1);
    // Come to: one spark goes down to the post, and one only.
    await expect.poll(async () => (await core(page)).greetings, { timeout: 5000 }).toBe(1);
    // (The camera is being put behind them for the picture at the post: it is read once it is there.)
    await page.waitForTimeout(1600);
    const before = await player(page);
    const seen = await camera(page);
    await open(page);

    await expect(panel(page)).toHaveAccessibleName(/Núcleo/);
    await expect(page.getByTestId("neural-alt")).toContainText("Um cérebro feito de pontos dourados");
    await expect(form(page)).toHaveText("Cérebro");
    await expect(page.getByTestId("zone-label")).toHaveText("Núcleo 04");
    // The visitor's keys are not heard by their legs.
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(400);
    await page.keyboard.up("KeyW");
    const still = await player(page);
    expect(Math.hypot(still.x - before.x, still.z - before.z)).toBeLessThan(0.05);

    // A finger that slips a little is a tap and turns nothing; held and drawn, it turns the core. (Its own time to get to the picture first.)
    await page.waitForTimeout(900);
    await drag(page, 4, 2);
    expect(await hand(page)).toEqual({ yaw: 0, pitch: 0, zoom: 1 });
    await expect(page.getByTestId("neural-reset")).toHaveCount(0);
    await drag(page, 220, -40);
    await expect.poll(async () => (await hand(page)).yaw).toBeGreaterThan(1);
    expect((await hand(page)).pitch).toBeLessThan(0);
    // A light that has gone behind it cannot be picked through it.
    await expect.poll(() => page.locator('.nc-mark[data-shown="0"]').count()).toBeGreaterThan(0);
    // Nearer with the wheel, within what the hall leaves free.
    await page.mouse.move(520, 300);
    for (let i = 0; i < 12; i += 1) await page.mouse.wheel(0, -400);
    await expect.poll(async () => (await hand(page)).zoom).toBeCloseTo(1.42, 2);
    const reset = page.getByTestId("neural-reset");
    await expect(reset).toHaveAccessibleName("Voltar à posição inicial");
    await reset.click();
    await expect.poll(async () => hand(page)).toEqual({ yaw: 0, pitch: 0, zoom: 1 });

    // Quick clicks: it ends where the last of them asked, and never jumps to a third shape on the way.
    for (let i = 0; i < 2; i += 1) await page.getByTestId("neural-next").click();
    await expect(form(page)).toHaveText("Galáxia");
    await page.getByTestId("neural-previous").click();
    await expect(form(page)).toHaveText("DNA");
    await stands(page, "dna");

    // Straight to any of them, by name.
    await page.getByTestId("neural-forms").click();
    await expect(page.getByTestId("neural-layer").getByRole("button")).toHaveCount(6);
    await expect(page.getByTestId("neural-credit")).toContainText("Anderson M. Winkler");
    // Escape closes that and nothing else.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("neural-layer")).toHaveCount(0);
    await expect(panel(page)).toBeVisible();
    await page.getByTestId("neural-forms").click();
    await page.getByTestId("neural-form-genesis").click();
    await stands(page, "genesis");
    await expect(card(page)).toContainText("Project Genesis");
    await expect(card(page)).toContainText(/em planejamento/i);
    await page.getByTestId("neural-explain").click();
    await expect(page.getByTestId("neural-concept")).toBeVisible();
    // An idea told as one: nothing to write to it in, and nothing that says it is there to answer.
    await expect(panel(page).getByRole("textbox")).toHaveCount(0);
    await expect(panel(page)).not.toContainText(/online|conectado|ao vivo|ouvindo/i);

    // Closed: the hall, the camera and the visitor as they were, and the core a brain again.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("neural-concept")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
    await stands(page, "brain");
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
    await expect.poll(async () => Math.abs((await camera(page)).yaw - seen.yaw) + Math.abs((await camera(page)).pitch - seen.pitch)).toBeLessThan(0.05);
    // And the controls are the visitor's.
    expect((await walkTo(page, PASSING)).reached).toBe(true);
    expect(errors).toEqual([]);
  });

  test("the six projects are in its lights: each picked by its own, filtered by what it was made with, listed for whoever would rather not aim", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toThePost(page);
    await open(page);
    await page.waitForTimeout(900);

    // Six, each once, in the catalogue's order, each a target as large as a finger.
    const marks = page.locator(".nc-mark");
    await expect(marks).toHaveCount(6);
    expect(await marks.evaluateAll((all) => all.map((mark) => mark.getAttribute("data-testid")!.replace("neural-mark-", "")))).toEqual([...SLUGS]);
    for (const box of await marks.evaluateAll((all) => all.map((mark) => mark.getBoundingClientRect().toJSON() as { width: number; height: number }))) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);

    // The galaxy: a star to an arm, every one of them picked.
    await page.getByTestId("neural-forms").click();
    await page.getByTestId("neural-form-galaxy").click();
    await stands(page, "galaxy");
    await expect(page.locator('.nc-mark[data-shown="1"]')).toHaveCount(6);
    const titles: string[] = [];
    for (const [index, slug] of SLUGS.entries()) {
      await page.getByTestId(`neural-mark-${slug}`).click();
      await expect(card(page)).toHaveAttribute("data-piece", slug);
      await expect(card(page)).toContainText(new RegExp(`projeto 0${index + 1} / 06`, "i"));
      await expect(page.getByTestId(`neural-mark-${slug}`)).toHaveAttribute("aria-pressed", "true");
      titles.push(await card(page).locator("h3").innerText());
    }
    expect(new Set(titles).size).toBe(6);
    expect(titles).toContain("My Company AI");
    // Taken to the brain, the same project is the one that is lit; put down, none is.
    await page.getByTestId("neural-unpick").click();
    await expect(card(page)).toHaveCount(0);

    // The helix: a technology lights only what was made with it.
    await page.getByTestId("neural-forms").click();
    await page.getByTestId("neural-form-dna").click();
    await stands(page, "dna");
    await page.locator('[data-testid="neural-technologies"] [data-technology="Three.js"]').click();
    await expect(card(page)).toHaveAttribute("data-technology", "Three.js");
    const made = await card(page).getByRole("listitem").count();
    expect(made).toBeGreaterThan(0);
    expect(made).toBeLessThan(6);
    for (const slug of await card(page).locator("[data-testid^='neural-made-']").evaluateAll((all) => all.map((one) => one.getAttribute("data-testid")!.replace("neural-made-", "")))) expect(SLUGS).toContain(slug);
    await page.getByTestId("neural-clear").click();
    await expect(page.getByTestId("neural-technologies")).toBeVisible();

    // By the keyboard alone, from the list: named, picked, and the focus back where it was.
    await page.getByTestId("neural-list").focus();
    await page.keyboard.press("Enter");
    const items = page.getByTestId("neural-layer").getByRole("button");
    await expect(items).toHaveCount(6);
    await expect(items.first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("neural-list")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(items.first()).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(card(page)).toHaveAttribute("data-piece", "my-company-ai");
    await expect(page.getByTestId("neural-gallery")).toBeFocused();

    // On the brain, a light that is behind it comes round to whoever picks it from the list.
    await page.getByTestId("neural-unpick").click();
    await page.keyboard.press("ArrowLeft");
    await expect(form(page)).toHaveText("Cérebro");
    await stands(page, "brain");
    await drag(page, 420);
    await expect(page.locator('.nc-mark[data-shown="0"]')).not.toHaveCount(0);
    await page.getByTestId("neural-list").click();
    await page.getByTestId("neural-item-milclip").click();
    await expect(page.getByTestId("neural-mark-milclip")).toHaveAttribute("data-shown", "1", { timeout: 5000 });
    await expect(card(page)).toContainText("MilClip");
    expect(errors).toEqual([]);
  });

  test("a project's place in the gallery is a step away, and closing it comes back to the same light", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toThePost(page);
    await open(page);
    await page.waitForTimeout(900);
    await page.getByTestId("neural-forms").click();
    await page.getByTestId("neural-form-galaxy").click();
    await stands(page, "galaxy");
    await drag(page, 90);
    // (The numbers on the page are written four times a second.)
    await page.waitForTimeout(600);
    const turned = await hand(page);
    expect(Math.abs(turned.yaw)).toBeGreaterThan(0.3);
    await page.getByTestId("neural-mark-my-company-ai").click();
    await page.getByTestId("neural-gallery").click();

    // The gallery's own panel, on that project; nothing of the core or of the terminal under it.
    await expect(page.getByTestId("showcase-panel")).toBeVisible({ timeout: 30_000 });
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId("hole-panel")).toHaveCount(0);
    await expect(hud(page)).toHaveAttribute("data-experiment", "my-company-ai");
    const there = await player(page);
    expect((await core(page)).to).toBe("galaxy");
    const exit = page.getByTestId("showcase-exit");
    await expect(exit).toContainText("Voltar ao núcleo");
    await exit.click();

    await expect(panel(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("showcase-panel")).toHaveCount(0);
    await expect(form(page)).toHaveText("Galáxia");
    await expect(card(page)).toHaveAttribute("data-piece", "my-company-ai");
    expect(await hand(page)).toEqual(turned);
    // The visitor was never put on the bench or over the pit.
    expect(Math.hypot(there.x + 2.6, there.z + 8.55)).toBeGreaterThan(5.4);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);

    // Left, it goes back to how it stands: a brain, and not turned.
    await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
    await expect.poll(async () => hand(page)).toEqual({ yaw: 0, pitch: 0, zoom: 1 });
    await stands(page, "brain");

    // Gone to the gallery from it, and from the gallery on to the exercise, which is somewhere else: nothing waits to be come back to.
    await open(page);
    await page.waitForTimeout(700);
    await page.getByTestId("neural-list").click();
    await page.getByTestId("neural-item-buraco-negro").click();
    await page.getByTestId("neural-gallery").click();
    await expect(page.getByTestId("showcase-panel")).toBeVisible({ timeout: 30_000 });
    await page.getByTestId("showcase-action").click();
    await expect(page.getByTestId("hole-panel")).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("hole-panel")).toHaveCount(0);
    await expect(panel(page)).toHaveCount(0);
    await expect(hud(page)).toHaveAttribute("data-core04", "brain:brain:::::0:");
    expect(errors).toEqual([]);
  });

  test("lets go of the mouse the game was holding, and offers it back after", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toThePost(page);
    test.skip(!(await holdMouse(page)), "this browser gives no pointer lock");
    await page.keyboard.press("KeyE");
    await expect(panel(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.pointerLockElement === null)).toBe(true);
    // The pointer is the page's: a button is a button.
    await page.waitForTimeout(700);
    await page.getByTestId("neural-next").click();
    await expect(form(page)).toHaveText("DNA");
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(pointerHint(page)).toBeVisible();
    expect(await holdMouse(page)).toBe(true);
    expect(errors).toEqual([]);
  });

  test("the headquarters is its floors: one lit at a time, and the lift goes to the one that is asked for", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toThePost(page);
    await open(page);
    await page.waitForTimeout(700);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(form(page)).toHaveText("Sede");
    await stands(page, "house");
    await expect(card(page).getByRole("listitem")).toHaveCount(6);
    await page.getByTestId("neural-storey-lab").click();
    await expect(card(page)).toHaveAttribute("data-storey", "lab");
    // Nobody is taken to where they are.
    await expect(page.getByTestId("neural-go")).toHaveCount(0);
    await page.getByTestId("neural-storey-sketches").click();
    await expect(card(page).locator('[aria-pressed="true"]')).toHaveCount(1);
    await page.getByTestId("neural-go").click();
    await expect(panel(page)).toHaveCount(0);
    await expect(hud(page)).toHaveAttribute("data-place", "sketches", { timeout: 60_000 });
    expect(await hud(page).getAttribute("data-neural")).toBe("");
    expect(errors).toEqual([]);
  });

  test("the door of the Genesis is shown the way to, on foot, and nothing of it answers", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toThePost(page);
    await open(page);
    await page.waitForTimeout(700);
    await page.keyboard.press("ArrowLeft");
    await expect(form(page)).toHaveText("Genesis");
    await stands(page, "genesis");
    await expect(panel(page).getByRole("textbox")).toHaveCount(0);
    await page.getByTestId("neural-door").click();
    await expect(panel(page)).toHaveCount(0);
    await expect.poll(async () => (await player(page)).z, { timeout: 30_000 }).toBeLessThan(-14.5);
    // The door is as it was: shut until it is asked for, there.
    await expect(hud(page)).toHaveAttribute("data-genesis-door", /^closed:/);
    expect(errors).toEqual([]);
  });

  test("falls for Python's answer and for nothing else: no form, no number refused, no key held", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toThePost(page);
    await open(page);
    await page.waitForTimeout(700);
    await page.getByTestId("neural-forms").click();
    await page.getByTestId("neural-form-galaxy").click();
    await stands(page, "galaxy");
    // The form is the exercise, with the last shape whole behind it.
    await page.getByTestId("neural-next").click();
    await expect(page.getByTestId("hole-panel")).toBeVisible();
    await expect(form(page)).toHaveText("Buraco negro");
    await page.waitForTimeout(1200);
    expect(await core(page)).toMatchObject({ from: "galaxy", to: "galaxy", fall: 0 });
    // What is typed is the field's: the arrows in it go through no forms.
    const field = page.getByTestId("hole-mass");
    await expect(field).toBeFocused();
    for (const bad of ["", "4", "31", "7.5", "dez"]) {
      await field.fill(bad);
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("hole-problem")).toBeVisible();
    }
    await field.fill("12");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowRight");
    await expect(form(page)).toHaveText("Buraco negro");
    expect((await core(page)).fall).toBe(0);

    await field.fill("10");
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await core(page)).fall, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect.poll(async () => (await core(page)).fall, { timeout: 8000 }).toBe(1);
    await expect(page.getByTestId("hole-radius")).toHaveText("Raio do horizonte ≈ 29,5 km");
    // It stays while it is looked at.
    await page.waitForTimeout(2500);
    expect((await core(page)).fall).toBe(1);
    await expect(page.getByTestId("hole-back")).toHaveText("Voltar ao núcleo");
    await page.getByTestId("hole-back").click();
    await expect(panel(page)).toBeVisible();
    await expect(form(page)).toHaveText("Galáxia");
    await stands(page, "galaxy");
    // Another form straight from the result: the cloud comes out of the hole as that.
    await page.getByTestId("neural-python").click();
    await field.fill("30");
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await core(page)).fall, { timeout: 15_000 }).toBe(1);
    await page.getByTestId("neural-next").click();
    await expect(form(page)).toHaveText("Sede");
    await stands(page, "house");
    expect(errors).toEqual([]);
  });

  test("the lift asked for in the middle of a change, and the tab left and come back to: nothing is lost and nothing is left over", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toThePost(page);
    await open(page);
    await page.waitForTimeout(700);
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await core(page)).progress).toBeLessThan(1);
    // Hidden for a while in the middle of it, and shown again.
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      delete (document as unknown as { hidden?: boolean }).hidden;
      delete (document as unknown as { visibilityState?: string }).visibilityState;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await stands(page, "dna");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    // Away in the middle of the change back to a brain: the floor lets go of all of it.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-ground").click();
    await expect(hud(page)).toHaveAttribute("data-place", "ground", { timeout: 60_000 });
    expect(await hud(page).getAttribute("data-neural")).toBe("");
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    await intoTheLab(page);
    await stands(page, "brain");
    expect(await hand(page)).toEqual({ yaw: 0, pitch: 0, zoom: 1 });
    expect(errors).toEqual([]);
  });
});

test.describe("the Neural Core, otherwise", () => {
  test("five visits to the floor and back leave nothing on the graphics card, no listener and no worker", async ({ page }) => {
    test.setTimeout(420_000);
    // What is alive on the card and on the page, counted as it is made and let go.
    await page.addInitScript(() => {
      const alive = { buffer: 0, texture: 0, vertexArray: 0, program: 0, listeners: 0 };
      (window as unknown as { __alive: typeof alive }).__alive = alive;
      const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
      for (const [kind, make, drop] of [["buffer", "createBuffer", "deleteBuffer"], ["texture", "createTexture", "deleteTexture"], ["vertexArray", "createVertexArray", "deleteVertexArray"], ["program", "createProgram", "deleteProgram"]] as const) {
        const [made, dropped] = [gl[make]!, gl[drop]!];
        const known = new WeakSet<object>();
        gl[make] = function (...args) {
          const thing = made.apply(this, args) as object | null;
          if (thing) {
            known.add(thing);
            alive[kind] += 1;
          }
          return thing;
        };
        gl[drop] = function (...args) {
          const thing = args[0] as object | null;
          if (thing && known.has(thing)) {
            known.delete(thing);
            alive[kind] -= 1;
          }
          return dropped.apply(this, args);
        };
      }
      const [add, remove] = [EventTarget.prototype.addEventListener, EventTarget.prototype.removeEventListener];
      const heard = new WeakMap<object, Set<string>>();
      const names = new WeakMap<object, number>();
      let count = 0;
      const key = (type: string, listener: object, options: unknown) => {
        if (!names.has(listener)) names.set(listener, (count += 1));
        return `${type}:${names.get(listener)}:${typeof options === "boolean" ? options : Boolean((options as { capture?: boolean } | undefined)?.capture)}`;
      };
      const standing = (target: EventTarget) => target === window || target === document;
      EventTarget.prototype.addEventListener = function (type, listener, options) {
        if (listener && standing(this) && !(typeof options === "object" && options?.once)) {
          const set = heard.get(this) ?? new Set<string>();
          heard.set(this, set);
          const name = key(type, listener, options);
          if (!set.has(name)) alive.listeners += 1;
          set.add(name);
        }
        return add.call(this, type, listener, options);
      };
      EventTarget.prototype.removeEventListener = function (type, listener, options) {
        if (listener && standing(this) && heard.get(this)?.delete(key(type, listener, options))) alive.listeners -= 1;
        return remove.call(this, type, listener, options);
      };
    });
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    const alive = () => page.evaluate(() => ({ ...(window as unknown as { __alive: Record<string, number> }).__alive }));
    const rounds: Record<string, number>[] = [];
    for (let visit = 0; visit < 5; visit += 1) {
      await toThePost(page);
      await expect.poll(async () => (await core(page)).made.length, { timeout: 20_000 }).toBe(5);
      await open(page);
      for (const shape of ["dna", "galaxy", "house", "genesis"]) {
        await page.getByTestId("neural-forms").click();
        await page.getByTestId(`neural-form-${shape}`).click();
        await expect.poll(async () => (await core(page)).to).toBe(shape);
      }
      await page.getByTestId("neural-python").click();
      await page.getByTestId("hole-mass").fill("10");
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("hole-body")).toHaveAttribute("data-view", "result", { timeout: 20_000 });
      await page.keyboard.press("Escape");
      await expect(panel(page)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(panel(page)).toHaveCount(0);
      await page.getByTestId("menu-toggle").click();
      await page.getByTestId("go-ground").click();
      await expect(hud(page)).toHaveAttribute("data-place", "ground", { timeout: 60_000 });
      await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
      await page.waitForTimeout(600);
      expect(page.workers().filter((worker) => worker.url().includes("/python/"))).toHaveLength(0);
      rounds.push(await alive());
    }
    test.info().annotations.push({ type: "alive", description: JSON.stringify(rounds) });
    console.log(`alive after each visit: ${JSON.stringify(rounds)}`);
    // The first visit may bring what stays (what the ride and the lobby draw for the first time); from the second on nothing grows.
    const [second, last] = [rounds[1]!, rounds.at(-1)!];
    for (const kind of ["buffer", "texture", "vertexArray", "program", "listeners"]) expect(last[kind]! - second[kind]!, kind).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test("when the brain's file does not come there is one drawn in its place, and everything it does", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    const unexpected = () => errors.filter((error) => !/neural|ERR_FAILED|Failed to (load|fetch)/i.test(error));
    await page.route("**/experiments/neural-cerebro*.bin", (route) => route.abort());
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toThePost(page);
    expect((await core(page)).brain).toBe("drawn");
    await open(page);
    await page.waitForTimeout(900);
    await page.getByTestId("neural-list").click();
    await page.getByTestId("neural-item-rick-clone").click();
    await expect(card(page)).toHaveAttribute("data-piece", "rick-clone");
    await expect(page.getByTestId("neural-gallery")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByTestId("neural-next").click();
    await stands(page, "dna");
    await page.getByTestId("neural-python").click();
    await page.getByTestId("hole-mass").fill("10");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("hole-radius")).toHaveText("Raio do horizonte ≈ 29,5 km", { timeout: 20_000 });
    expect(unexpected()).toEqual([]);
  });

  test("with less movement asked for it stands still, changes at once, and the camera is there and not on its way", async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toThePost(page);
    await page.waitForTimeout(3000);
    expect(await core(page)).toMatchObject({ sparks: 0, greetings: 0 });
    await open(page);
    await page.getByTestId("neural-forms").click();
    const asked = Date.now();
    await page.getByTestId("neural-form-galaxy").click();
    await stands(page, "galaxy");
    // (The numbers on the page are written four times a second.)
    expect(Date.now() - asked).toBeLessThan(1500);
    await page.getByTestId("neural-python").click();
    await page.getByTestId("hole-mass").fill("10");
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await core(page)).fall, { timeout: 15_000 }).toBe(1);
    await page.getByTestId("hole-back").click();
    await stands(page, "galaxy");
    // The focus is somewhere that can be seen, all the way.
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => { const at = document.activeElement as HTMLElement | null; return at !== null && at !== document.body && at.matches(":focus-visible"); })).toBe(true);
    expect(errors).toEqual([]);
  });

  test("is quiet with the sound off, and its choices are heard with it on", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toThePost(page);
    await page.keyboard.press("KeyM");
    await expect(experience(page)).toHaveAttribute("data-audio", "off");
    await open(page);
    await page.keyboard.press("ArrowRight");
    await stands(page, "dna");
    await expect(experience(page)).toHaveAttribute("data-audio", "off");
    await page.keyboard.press("KeyM");
    await expect(experience(page)).toHaveAttribute("data-audio", "running");
    await expect(panel(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  for (const [path, words] of [
    ["/en", { prompt: "Explore the core", forms: ["Brain", "DNA", "Galaxy", "Black hole", "Headquarters", "Genesis"], gallery: "View in gallery", planning: /in planning/i, python: "Make a black hole with Python" }],
    ["/es", { prompt: "Explorar el núcleo", forms: ["Cerebro", "ADN", "Galaxia", "Agujero negro", "Sede", "Genesis"], gallery: "Ver en la galería", planning: /en planificación/i, python: "Crear un agujero negro con Python" }],
  ] as const) {
    test(`speaks the visitor's language (${path}), and nothing it says runs out of its place`, async ({ page }) => {
      test.slow();
      const errors = trackErrors(page);
      await enterSelection(page, path);
      test.skip(await rendersInSoftware(page), SOFTWARE);
      await startPlaying(page);
      await toThePost(page);
      await expect(prompt(page)).toContainText(words.prompt);
      await open(page);
      await expect(page.getByTestId("neural-python")).toHaveText(words.python);
      await page.getByTestId("neural-forms").click();
      const names = await page.getByTestId("neural-layer").getByRole("button").evaluateAll((all) => all.map((one) => (one.querySelector("span")!.firstChild as Text).data));
      expect(names).toEqual([...words.forms]);
      await page.getByTestId("neural-form-genesis").click();
      await expect(card(page)).toContainText(words.planning);
      await page.getByTestId("neural-list").click();
      await page.getByTestId("neural-item-vorcaro-film").click();
      await expect(page.getByTestId("neural-gallery")).toContainText(words.gallery);
      for (const width of [1440, 1024, 900]) {
        await page.setViewportSize({ width, height: 700 });
        await page.waitForTimeout(250);
        const over = await surface(page).evaluate((root) => {
          const wide = window.innerWidth;
          return [...root.querySelectorAll<HTMLElement>("button, h3, p")].filter((one) => { const box = one.getBoundingClientRect(); return box.width > 1 && !one.classList.contains("nc-mark") && (box.left < -0.5 || box.right > wide + 0.5 || one.scrollWidth > one.clientWidth + 1); }).map((one) => one.textContent);
        });
        expect(over, `${width} px`).toEqual([]);
      }
      expect(errors).toEqual([]);
    });
  }
});

test.describe("on a phone", () => {
  test("the form between its arrows, one sheet at the foot, every target as large as a finger; upright and on its side @responsive", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toThePost(page, true);
    await expect(prompt(page)).toContainText("Explorar o núcleo");
    await open(page, true);
    await expect(page.getByTestId("touch-stick")).toHaveCount(0);
    await page.waitForTimeout(900);
    const viewport = page.viewportSize()!;
    const within = async (id: string) => {
      const box = (await page.getByTestId(id).first().boundingBox())!;
      expect(Math.min(box.width, box.height), id).toBeGreaterThanOrEqual(44);
      expect(box.x, id).toBeGreaterThanOrEqual(0);
      expect(box.y, id).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, id).toBeLessThanOrEqual(page.viewportSize()!.width);
      expect(box.y + box.height, id).toBeLessThanOrEqual(page.viewportSize()!.height);
      return box;
    };
    for (const id of ["neural-close", "neural-previous", "neural-next", "neural-forms", "neural-list", "neural-python"]) await within(id);

    // Turned with a finger, and brought nearer with two.
    const touch = await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", points: readonly (readonly [number, number])[]) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const [cx, cy] = [viewport.width / 2, viewport.height * 0.52];
    await send("touchStart", [[cx, cy]]);
    for (let i = 1; i <= 8; i += 1) await send("touchMove", [[cx + i * 12, cy]]);
    await send("touchEnd", []);
    await expect.poll(async () => (await hand(page)).yaw).toBeGreaterThan(0.3);
    await send("touchStart", [[cx - 40, cy], [cx + 40, cy]]);
    for (let i = 1; i <= 8; i += 1) await send("touchMove", [[cx - 40 - i * 8, cy], [cx + 40 + i * 8, cy]]);
    await send("touchEnd", []);
    await expect.poll(async () => (await hand(page)).zoom).toBeGreaterThan(1.2);
    await page.getByTestId("neural-reset").tap();
    await expect.poll(async () => hand(page)).toEqual({ yaw: 0, pitch: 0, zoom: 1 });

    // The galaxy, a star, its sheet: the number, the name, the way to the gallery and the way back to the stars.
    await page.getByTestId("neural-next").tap();
    await page.getByTestId("neural-next").tap();
    await stands(page, "galaxy");
    await page.getByTestId("neural-mark-my-company-ai").tap();
    await expect(card(page)).toContainText("My Company AI");
    const sheet = (await card(page).boundingBox())!;
    expect(sheet.x).toBe(0);
    expect(sheet.width).toBe(viewport.width);
    expect(sheet.y + sheet.height).toBeCloseTo(viewport.height, 0);
    expect(sheet.height).toBeLessThan(viewport.height * 0.5);
    for (const id of ["neural-gallery", "neural-unpick", "neural-previous", "neural-next"]) await within(id);
    // The star is over the sheet, and in the picture.
    const star = (await page.getByTestId("neural-mark-my-company-ai").boundingBox())!;
    expect(star.y + star.height / 2).toBeLessThan(sheet.y);
    await page.getByTestId("neural-unpick").tap();
    await expect(card(page)).toHaveCount(0);

    // A list as long as the sheet lets it be, and one thing that scrolls: the page itself never does.
    await page.getByTestId("neural-forms").tap();
    const layer = page.getByTestId("neural-layer");
    await expect(layer).toBeVisible();
    expect((await layer.boundingBox())!.height).toBeLessThanOrEqual(viewport.height * 0.63);
    expect(await page.evaluate(() => [document.scrollingElement!.scrollHeight <= window.innerHeight + 1, [...document.querySelectorAll<HTMLElement>(".nc *")].filter((one) => one.scrollHeight > one.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(one).overflowY)).length <= 1])).toEqual([true, true]);
    await page.getByTestId("neural-form-dna").tap();
    await stands(page, "dna");
    await page.locator('[data-technology="React"]').first().tap();
    await expect(page.getByTestId("neural-clear")).toBeVisible();
    await page.getByTestId("neural-clear").tap();

    // On its side: the core still whole and over nothing, everything within reach.
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
    await page.waitForTimeout(700);
    for (const id of ["neural-close", "neural-previous", "neural-next", "neural-forms", "neural-python"]) await within(id);
    await page.getByTestId("neural-previous").tap();
    await stands(page, "brain");
    await page.getByTestId("neural-list").tap();
    await page.getByTestId("neural-item-buraco-negro").tap();
    await within("neural-gallery");
    const aside = (await card(page).boundingBox())!;
    expect(aside.x).toBeGreaterThan(viewport.height * 0.5);
    await page.setViewportSize(viewport);
    await page.waitForTimeout(500);
    await within("neural-gallery");
    await page.getByTestId("neural-close").tap();
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId("touch-stick")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
