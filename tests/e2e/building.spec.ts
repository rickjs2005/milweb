import { expect, test, type Page } from "@playwright/test";
import {
  enterSelection,
  experience,
  freeMouse,
  holdMouse,
  hud,
  player,
  pointerHint,
  rendersInSoftware,
  startPlaying,
  trackErrors,
  waitForPhase,
  walkTo,
} from "./helpers";

// Numbers from src/game/world/layout/hq-layout.json and floors.json.
const PODIUM = 0.9;
const LIFT = { wallX: 14.4, cabinX: 15.6, z: [-6.3, -10.8] };
const FLOOR_Y = { projects: 60, media: 72, sketches: 84, lab: 96, office: 108 } as const;
type Floor = keyof typeof FLOOR_Y;

const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

const prompt = (page: Page) => page.getByTestId("interact-prompt");
/** Half the width of the reception desk (hq-layout.json). */
const DESK_HALF_WIDTH = 2.7;

/** From the plaza, through the doors, to the middle of the lobby. */
async function intoTheLobby(page: Page) {
  expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
  expect((await walkTo(page, { x: 0, z: -7 }, { run: true })).reached).toBe(true);
}

/** Walks into a cabin from the room it opens on (the doors part for whoever comes near). */
async function intoTheCabin(page: Page, cabin: 0 | 1) {
  expect((await walkTo(page, { x: 12.2, z: LIFT.z[cabin] }, { run: true })).reached).toBe(true);
  expect((await walkTo(page, { x: LIFT.cabinX, z: LIFT.z[cabin] }, { tolerance: 0.35 })).reached).toBe(true);
  await expect(hud(page)).toHaveAttribute("data-zone", "lift");
  await expect(prompt(page)).toHaveAttribute("data-kind", "lift");
}

/** Asks the lift for a stop and waits for the doors to open on it. */
async function rideTo(page: Page, stop: Floor | "ground") {
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("lift-panel")).toBeVisible();
  await page.getByTestId(`lift-stop-${stop}`).click();
  await expect(page.getByTestId("travel")).toHaveAttribute("data-to", stop);
  await expect(hud(page)).toHaveAttribute("data-place", stop, { timeout: 60_000 });
  await expect(page.getByTestId("travel")).toHaveCount(0);
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
  await expect(page.getByTestId("arrival")).toHaveAttribute("data-place", stop);
}

test.describe("inside the building", () => {
  test.beforeEach(async ({ page }) => {
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("the desk answers and the memorial says where its words come from", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheLobby(page);
    await expect(prompt(page)).toHaveCount(0);

    // The desk: whoever the visitor is not is behind it, and says what is on each floor.
    expect((await walkTo(page, { x: 0, z: -11.2 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
    await expect(prompt(page)).toContainText("Falar com a recepção");
    // By now the scene has the visitor's mouse: they clicked on it to look around.
    const mouseHeld = await holdMouse(page);
    await page.keyboard.press("KeyE");
    const desk = page.getByTestId("reception-panel");
    await expect(desk).toBeVisible();
    // A panel needs a cursor: the scene lends the mouse for as long as the panel is open.
    if (mouseHeld) await expect(pointerHint(page)).toHaveAttribute("data-pointer", "free");
    await expect(desk).toHaveAttribute("aria-modal", "true");
    // Whoever walks in, the receptionist is Samili; nobody said what to call this visitor.
    await expect(desk.getByRole("heading", { level: 2 })).toHaveText("Samili");
    await expect(page.getByTestId("reception-greeting")).toContainText("Meu nome é Samili");
    await expect(page.getByTestId("reception-greeting")).toContainText("Boas-vindas à MilWeb.");
    await expect(desk.getByRole("listitem")).toHaveCount(5);
    await expect(desk).toContainText("Escritório");

    // With a panel open the keys are not for walking.
    const before = await player(page);
    await page.keyboard.down("KeyS");
    await page.waitForTimeout(600);
    await page.keyboard.up("KeyS");
    const held = await player(page);
    expect(Math.hypot(held.x - before.x, held.z - before.z)).toBeLessThan(0.05);

    await page.keyboard.press("Escape");
    await expect(desk).toHaveCount(0);
    await expect(prompt(page)).toBeVisible();
    // ...and has it back when the panel closes, with no second click. Then the visitor's own
    // Esc frees the cursor, for the click on the prompt further on.
    if (mouseHeld) {
      await expect(pointerHint(page)).toHaveAttribute("data-pointer", "held");
      await freeMouse(page);
    }

    // The memorial: the sentence, as it was said, and its source.
    expect((await walkTo(page, { x: -9.5, z: -8.5 }, { run: true })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "memorial");
    await prompt(page).click();
    const memorial = page.getByTestId("memorial-panel");
    await expect(memorial).toContainText("Steve Jobs");
    await expect(memorial).toContainText("1995");
    await expect(memorial.locator('[lang="en"]')).toContainText("teaches you how to think");
    await page.getByTestId("panel-close").click();
    await expect(memorial).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the receptionist waves and calls the visitor by the name they gave", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    // Back to the selection, to say what to be called (the name is typed where one chooses who walks in).
    await page.getByTestId("menu-toggle").click();
    await expect(page.getByTestId("menu-visitor")).toHaveText("Rafa");
    await page.getByTestId("change-character").click();
    await waitForPhase(page, "select", 30_000);
    const field = page.getByTestId("visitor-name");
    await expect(field).toHaveValue("");
    // A name is short, and what is not part of one does not get in.
    await field.fill("A".repeat(40));
    await expect(field).toHaveValue("A".repeat(24));
    await field.fill("<Ana> 🎉 Clara");
    await expect(field).toHaveValue("Ana Clara");
    // Enter in the field walks in, as the button does.
    await field.press("Enter");
    await waitForPhase(page, "playing", 30_000);
    await expect(hud(page)).toHaveAttribute("data-zone", "plaza");
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    // The keys were the field's while it was being typed in: nobody has moved or muted anything.
    expect((await player(page)).z).toBeCloseTo(30, 1);

    await page.getByTestId("menu-toggle").click();
    await expect(page.getByTestId("menu-visitor")).toHaveText("Ana Clara, como Rafa");
    await page.keyboard.press("Escape");

    // Across the plaza she says nothing: the hello is for somebody who has come in.
    const hello = page.getByTestId("greeter-hello");
    await expect(hello).toHaveCount(0);
    expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    await expect(hello).toHaveCount(0);
    expect((await walkTo(page, { x: 0, z: -7.5 }, { run: true })).reached).toBe(true);
    await expect(hello).toBeVisible();
    await expect(hello).toContainText("Samili");
    await expect(hello).toContainText("Olá, Ana Clara!");

    // At the desk she says it again, in full; and the hello is not said over the panel.
    expect((await walkTo(page, { x: 0, z: -11.2 })).reached).toBe(true);
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("reception-greeting")).toContainText("Boas-vindas à MilWeb, Ana Clara. Meu nome é Samili.");
    await expect(hello).toHaveCount(0);
    await page.keyboard.press("Escape");
    // Said once: it goes after a few seconds, and standing at the desk does not bring it back.
    await expect(hello).toHaveCount(0, { timeout: 12_000 });
    await page.waitForTimeout(1_500);
    await expect(hello).toHaveCount(0);

    // The name is kept in this browser, and only there: it is in the field on the next visit.
    await page.reload();
    await waitForPhase(page, "ready");
    await page.keyboard.press("Enter");
    await waitForPhase(page, "select");
    await expect(page.getByTestId("visitor-name")).toHaveValue("Ana Clara");
    expect(errors).toEqual([]);
  });

  test("three more sentences on the lobby's walls say where they come from, and nobody walks through the receptionist", async ({
    page,
  }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheLobby(page);
    const panel = page.getByTestId("memorial-panel");
    /** Walks up to a wall, reads what is on it, and checks who said it, when, and in what words. */
    const read = async (at: { x: number; z: number }, id: string, author: string, year: string, said: string) => {
      expect((await walkTo(page, at, { run: true })).reached).toBe(true);
      await expect(prompt(page)).toHaveAttribute("data-kind", "memorial");
      await expect(prompt(page)).toHaveAttribute("data-target", `memorial:${id}`);
      await expect(prompt(page)).toContainText("Ler a frase");
      await page.keyboard.press("KeyE");
      await expect(panel.getByRole("heading", { level: 2 })).toHaveText(author);
      await expect(panel.locator("blockquote")).toHaveAttribute("data-sentence", id);
      await expect(panel).toContainText(year);
      // The visitor reads a translation; what was actually said is under it.
      await expect(panel.locator('[lang="en"]')).toContainText(said);
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
    };

    // Over the lifts, facing the memorial across the room.
    await read({ x: 10.8, z: -8.55 }, "huang", "Jensen Huang", "2025", "someone who uses AI");
    // On the back wall, to the right of the panel with the monogram.
    await read({ x: 9.9, z: -14 }, "ng", "Andrew Ng", "2017", "Just as electricity transformed almost everything 100 years ago");

    // Behind the desk is the receptionist's place: the way to the other side is round the front.
    const behind = await walkTo(page, { x: 0, z: -14.3 });
    expect(behind.reached).toBe(false);
    expect(behind.at.x).toBeGreaterThan(DESK_HALF_WIDTH + 0.25);
    expect((await walkTo(page, { x: 4.5, z: -11 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: -4.5, z: -11 }, { run: true })).reached).toBe(true);

    // And to the left of the panel.
    await read({ x: -9.9, z: -14 }, "turing", "Alan Turing", "1950", "We can only see a short distance ahead");
    expect(errors).toEqual([]);
  });

  test("the lift goes up to the projects and comes back down", async ({ page }) => {
    test.setTimeout(300_000);
    const errors = trackErrors(page);
    await intoTheLobby(page);
    await intoTheCabin(page, 0);

    await page.keyboard.press("KeyE");
    const panel = page.getByTestId("lift-panel");
    await expect(panel).toBeVisible();
    // Six stops, the one the visitor is at marked and not a choice.
    await expect(panel.getByRole("button", { name: /Térreo/ })).toBeDisabled();
    await expect(panel.locator("[data-testid^=lift-stop-]")).toHaveCount(6);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);

    await rideTo(page, "projects");
    const arrived = await player(page);
    expect(arrived.y).toBeCloseTo(FLOOR_Y.projects, 1);
    expect(arrived.x).toBeGreaterThan(LIFT.wallX);
    await expect(page.getByTestId("zone-label")).toHaveText("Elevador");

    // Out of the cabin, to the first screen on the right: the first piece of work.
    expect((await walkTo(page, { x: 10, z: LIFT.z[0] })).reached).toBe(true);
    await expect(page.getByTestId("zone-label")).toHaveText("Projetos");
    expect((await walkTo(page, { x: 5.4, z: -15.4 }, { run: true })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "exhibit");
    await page.keyboard.press("KeyE");
    const piece = page.getByTestId("exhibit-panel");
    await expect(piece).toBeVisible();
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "kavita-drones");
    await expect(piece.getByRole("heading", { level: 2 })).toHaveText("Kavita Drones");
    await expect(page.getByTestId("exhibit-case")).toHaveAttribute("href", /\/work\/kavita-drones$/);
    await page.keyboard.press("Escape");
    await expect(piece).toHaveCount(0);

    // The walls are walls up here too.
    const wall = await walkTo(page, { x: 5.4, z: -19 });
    expect(wall.reached).toBe(false);
    expect(wall.at.z).toBeGreaterThan(-17.1);

    // Back down, in the other cabin.
    expect((await walkTo(page, { x: 10, z: LIFT.z[1] }, { run: true })).reached).toBe(true);
    await intoTheCabin(page, 1);
    await rideTo(page, "ground");
    const back = await player(page);
    expect(back.y).toBeCloseTo(PODIUM, 1);
    expect(back.z).toBeCloseTo(LIFT.z[1], 0);
    expect((await walkTo(page, { x: 8, z: LIFT.z[1] })).reached).toBe(true);
    await expect(page.getByTestId("zone-label")).toHaveText("Recepção");
    expect(errors).toEqual([]);
  });

  test("the media floor plays a film, and the office is where one talks to Rick", async ({ page }) => {
    test.setTimeout(300_000);
    const errors = trackErrors(page);
    await intoTheLobby(page);
    await intoTheCabin(page, 1);
    await rideTo(page, "media");

    expect((await walkTo(page, { x: 10, z: LIFT.z[1] })).reached).toBe(true);
    expect((await walkTo(page, { x: 5.4, z: -15.4 }, { run: true })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "clip");
    await expect(prompt(page)).toContainText("Passar este filme");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("film-caption")).toHaveAttribute("data-film", "cosmos");
    // The same key, at the same poster, stops it.
    await expect(prompt(page)).toContainText("Parar o filme");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("film-caption")).toHaveCount(0);

    expect((await walkTo(page, { x: 10, z: LIFT.z[1] }, { run: true })).reached).toBe(true);
    await intoTheCabin(page, 1);
    await rideTo(page, "office");
    expect((await player(page)).y).toBeCloseTo(FLOOR_Y.office, 1);

    expect((await walkTo(page, { x: 10, z: LIFT.z[1] })).reached).toBe(true);
    expect((await walkTo(page, { x: -7.6, z: -5.8 }, { run: true })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "contact");
    await page.keyboard.press("KeyE");
    const contact = page.getByTestId("contact-panel");
    await expect(contact).toBeVisible();
    await expect(page.getByTestId("contact-whatsapp")).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=/);
    await expect(page.getByTestId("contact-email")).toHaveAttribute("href", /^mailto:/);
    await page.keyboard.press("Escape");

    // Choosing somebody else from up here ends on the ground, in front of the building.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("change-character").click();
    await waitForPhase(page, "select");
    await page.getByTestId("character-nina").click();
    await startPlaying(page);
    await expect(hud(page)).toHaveAttribute("data-place", "ground");
    expect((await player(page)).y).toBeLessThan(1);
    expect(errors).toEqual([]);
  });

  test("the menu takes whoever would rather not walk straight to a floor", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.getByTestId("menu-toggle").click();
    const directory = page.getByTestId("directory");
    await expect(directory.getByRole("button")).toHaveCount(6);
    await expect(page.getByTestId("go-ground")).toBeDisabled();
    await page.getByTestId("go-lab").click();
    await expect(page.getByTestId("menu-panel")).toHaveCount(0);
    await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    expect((await player(page)).y).toBeCloseTo(FLOOR_Y.lab, 1);
    // It is a ride like any other: the visitor arrives in a cabin and walks out of it.
    await expect(page.getByTestId("zone-label")).toHaveText("Elevador");
    expect((await walkTo(page, { x: 10, z: LIFT.z[0] })).reached).toBe(true);
    await expect(page.getByTestId("zone-label")).toHaveText("Laboratório");
    expect(errors).toEqual([]);
  });

  test("the office is furnished: its meeting table stops a body, and the way to the desk stays open", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-office").click();
    await expect(hud(page)).toHaveAttribute("data-place", "office", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    expect((await walkTo(page, { x: 10, z: LIFT.z[0] })).reached).toBe(true);
    // Straight at the middle of the table by the glass: the body never gets there.
    const stopped = await walkTo(page, { x: 4.5, z: -3.4 }, { timeout: 15_000 });
    expect(stopped.reached).toBe(false);
    // The table is x 1.8 to 7.2 and z -4.05 to -2.7 (floors.json), and a body is 0.32 m to each
    // side of its middle: wherever it was stopped, round the table or at its chairs, it is not in it.
    const { x, z } = stopped.at;
    expect(x > 1.8 - 0.25 && x < 7.2 + 0.25 && z > -4.05 - 0.25 && z < -2.7 + 0.25, JSON.stringify(stopped.at)).toBe(false);
    expect(stopped.at.y).toBeCloseTo(FLOOR_Y.office, 1);
    // Back to the aisle, and on to the desk between the table and the sofas: nothing in the way.
    expect((await walkTo(page, { x: 8.4, z: LIFT.z[0] })).reached).toBe(true);
    expect((await walkTo(page, { x: -7.6, z: -5.8 }, { run: true })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "contact");
    expect(errors).toEqual([]);
  });

  test("a floor that mirrors the room keeps its picture through every change of quality", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-office").click();
    await expect(hud(page)).toHaveAttribute("data-place", "office", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });

    // Down to the quality that has no mirror pass, up to the one with the largest, and back:
    // each way the floor's shader is rebuilt with the room on stage, and the one pass the
    // building owns is given back or taken up again.
    for (const [label, tier] of [["Baixa", "low"], ["Alta", "high"], ["Média", "medium"]] as const) {
      await page.getByTestId("menu-toggle").click();
      await page.getByTestId("menu-panel").getByText(label, { exact: true }).click();
      await expect(experience(page)).toHaveAttribute("data-tier", tier);
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("menu-panel")).toHaveCount(0);
      // Long enough for the new programs to be linked and drawn with.
      await page.waitForTimeout(1500);
    }

    // The room is still a room: out of the cabin, across the floor that shows the city.
    expect((await walkTo(page, { x: 9, z: LIFT.z[0] })).reached).toBe(true);
    await expect(page.getByTestId("zone-label")).toHaveText("Escritório");
    expect((await player(page)).y).toBeCloseTo(FLOOR_Y.office, 1);
    expect(errors).toEqual([]);
  });

  test("a floor that does not arrive leaves the visitor where they were, and says so", async ({ page }) => {
    test.slow();
    await page.route("**/models/environments/floor-lab.glb*", (route) => route.abort());
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-lab").click();
    await expect(page.getByTestId("travel-failed")).toBeVisible({ timeout: 60_000 });
    await expect(hud(page)).toHaveAttribute("data-place", "ground");
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    // Still on the plaza, still in control, and the building is still there to walk into.
    const here = await player(page);
    expect(here.y).toBeLessThan(1);
    expect((await walkTo(page, { x: 0, z: 26 })).reached).toBe(true);

    // The next ride clears the notice, and another floor is still a ride away.
    await page.unroute("**/models/environments/floor-lab.glb*");
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-projects").click();
    await expect(page.getByTestId("travel-failed")).toHaveCount(0);
    await expect(hud(page)).toHaveAttribute("data-place", "projects", { timeout: 60_000 });
  });

  test("@responsive the stops, the prompt and the panels work with a finger", async ({ page }, testInfo) => {
    test.slow();
    const phone = testInfo.project.name === "phone";
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-projects").click();
    await expect(hud(page)).toHaveAttribute("data-place", "projects", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });

    // The visitor arrives in a cabin, so the lift is within reach at once: on a touch screen
    // the prompt is a button that says so, and it is the key.
    await expect(prompt(page)).toHaveAttribute("data-kind", "lift");
    await expect(prompt(page)).toContainText(phone ? "Usar" : "E");
    await prompt(page).click();
    const panel = page.getByTestId("lift-panel");
    await expect(panel).toBeVisible();
    // The whole panel is on the screen: every stop can be chosen.
    const box = await panel.boundingBox();
    const viewport = page.viewportSize()!;
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(box!.height).toBeLessThanOrEqual(viewport.height + 1);
    await page.getByTestId("lift-stop-ground").scrollIntoViewIfNeeded();
    await page.getByTestId("lift-stop-ground").click();
    await expect(hud(page)).toHaveAttribute("data-place", "ground", { timeout: 60_000 });
    expect((await player(page)).y).toBeCloseTo(PODIUM, 1);
  });
});

test.describe("inside the building, in another language", () => {
  test("the lift, the floors and the walls speak English at /en", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page, "/en");
    test.skip(await rendersInSoftware(page), SOFTWARE);
    // The server already says which language the page is in.
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await startPlaying(page);

    await page.getByTestId("menu-toggle").click();
    await expect(page.getByTestId("go-office")).toContainText("Office");
    await expect(page.getByTestId("go-ground")).toContainText("Ground floor");
    await page.getByTestId("go-sketches").click();
    await expect(page.getByTestId("travel")).toContainText("Going up");
    await expect(hud(page)).toHaveAttribute("data-place", "sketches", { timeout: 60_000 });
    await expect(page.getByTestId("arrival")).toContainText("Sketch room");
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });

    // A study in the sketch room says it is one, in the visitor's language.
    expect((await walkTo(page, { x: 10, z: LIFT.z[0] })).reached).toBe(true);
    expect((await walkTo(page, { x: 2.7, z: -15.4 }, { run: true })).reached).toBe(true);
    await expect(prompt(page)).toContainText("See this project");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("exhibit-panel")).toContainText("unofficial concept study");
    await expect(page.getByTestId("exhibit-case")).toHaveAttribute("href", /\/en\/work\//);
    expect(errors).toEqual([]);
  });
});
