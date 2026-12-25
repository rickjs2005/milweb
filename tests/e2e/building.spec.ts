import { expect, test, type Page } from "@playwright/test";
import {
  enterSelection,
  experience,
  hud,
  lobby,
  player,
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

/** From the plaza, through the doors, to the middle of the lobby. */
async function intoTheLobby(page: Page) {
  expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
  expect((await walkTo(page, { x: 0, z: -7 }, { run: true })).reached).toBe(true);
}

/** Walks into a cabin from the room it opens on. Upstairs its doors part for whoever comes near; in the lobby, for whoever walks right up to them. */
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
  // The number and the name come once the picture is dark, the list of the floors gone (ground.spec.ts watches a ride frame by frame).
  await page.locator('[data-testid="travel"][data-dark="true"]').waitFor({ state: "visible" });
  await expect(page.getByTestId("lift-panel")).toHaveCount(0);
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

  test("the lift goes up to the projects and comes back down", async ({ page }) => {
    test.setTimeout(300_000);
    const errors = trackErrors(page);
    await intoTheLobby(page);
    await intoTheCabin(page, 0);
    // With no floor decided on, a cabin is a place to choose one in: it goes nowhere by itself.
    await expect(prompt(page)).toContainText("Escolher andar");
    await expect(page.getByTestId("travel")).toHaveCount(0);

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
    // Out of the cabin already, the stage ahead with the floor's highlight on it.
    expect(arrived.x).toBeLessThan(LIFT.wallX);
    await expect(page.getByTestId("zone-label")).toHaveText("Projetos");
    expect((await walkTo(page, { x: 6.4, z: -8.55 }, { run: true, tolerance: 0.6 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "stage");
    await page.keyboard.press("KeyE");
    const piece = page.getByTestId("stage-panel");
    await expect(piece).toBeVisible();
    await expect(piece.locator("[data-slug]")).toHaveAttribute("data-slug", "terral");
    await expect(piece.getByRole("heading", { level: 2 })).toContainText("TERRAL");
    // The building is milweb.com.br: the case is the panel itself, with no page elsewhere to send to.
    await expect(page.getByTestId("exhibit-case")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(piece).toHaveCount(0);

    // The walls are walls up here too.
    const wall = await walkTo(page, { x: 11, z: 2 });
    expect(wall.reached).toBe(false);
    expect(wall.at.z).toBeLessThan(0);

    // Back down, in the other cabin.
    expect((await walkTo(page, { x: 10, z: LIFT.z[1] }, { run: true })).reached).toBe(true);
    await intoTheCabin(page, 1);
    await rideTo(page, "ground");
    const back = await player(page);
    expect(back.y).toBeCloseTo(PODIUM, 1);
    expect(back.z).toBeCloseTo(LIFT.z[1], 0);
    // Come down in it, and out of it: nobody has called a lift, and nothing says to step into one.
    expect(await lobby(page)).toMatchObject({ destination: "", cabin: "" });
    expect((await walkTo(page, { x: 12.8, z: LIFT.z[1] }, { tolerance: 0.4 })).reached).toBe(true);
    await expect(page.getByTestId("lift-says")).toHaveCount(0);
    expect((await walkTo(page, { x: 8, z: LIFT.z[1] })).reached).toBe(true);
    await expect(page.getByTestId("zone-label")).toHaveText("Recepção");
    expect((await lobby(page)).cabin).toBe("");
    expect(errors).toEqual([]);
  });

  // The media floor itself has a file of its own: media.spec.ts.
  test("the office is where one talks to Rick, a ride from the media floor away", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await intoTheLobby(page);
    await intoTheCabin(page, 1);
    await rideTo(page, "media");
    expect((await walkTo(page, { x: 9, z: LIFT.z[1] })).reached).toBe(true);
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
    // It is a ride like any other. On the Lab the doors open on the visitor already out on the hall's floor (lab/plan.ts, ARRIVAL).
    await expect(page.getByTestId("zone-label")).toHaveText("Laboratório");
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
    await page.getByTestId("go-office").click();
    await expect(hud(page)).toHaveAttribute("data-place", "office", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });

    // At the office the visitor arrives in a cabin, so the lift is within reach at once: on a touch screen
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

    // A study in the sketch room says it is one, in the visitor's language: opened from its notebook (the atelier).
    expect((await walkTo(page, { x: 10.55, z: -13.05 }, { run: true, tolerance: 0.3 })).reached).toBe(true);
    await expect(prompt(page)).toContainText("Leaf through the index");
    await page.keyboard.press("KeyE");
    await page.getByTestId("index-item").first().click();
    await page.getByTestId("draft-study").click();
    await expect(page.getByTestId("exhibit-panel")).toContainText("unofficial concept study");
    await expect(page.getByTestId("exhibit-case")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
