import { expect, test, type Page } from "@playwright/test";
import { SPAWN } from "@/game/camera/shots";
import {
  camera,
  dragView,
  enterSelection,
  freeMouse,
  holdMouse,
  holdPoint,
  hud,
  player,
  pointerHint,
  rendersInSoftware,
  slideMouse,
  startPlaying,
  trackErrors,
  waitForPhase,
  walkTo,
} from "./helpers";

// Numbers from src/game/world/layout/hq-layout.json, the motor and the camera.
const PODIUM = 0.9;
const BODY_RADIUS = 0.32;
const FACADE_Z = 0;
const GLAZING_Z = -2.7;
/** The front of the slab of dark metal, right of the arch: the nearest solid wall to the terrace. */
const SLAB_Z = 0.9;
const SLAB_X = 22;
const DESK_FRONT_Z = -12.45;
const TERRACE_EDGE_Z = 6.3;
const WALK_SPEED = 1.75;
const RUN_SPEED = 4.4;
/** Where play begins, on the axis of the plaza: the scene's own figure, since it moves with the composition of the first picture. */
const START_Z = SPAWN[2];
/**
 * `heldReach`: what a pixel of a held mouse's travel is worth, in dragged pixels (bindings.ts). `opening`: play begins with
 * the camera further back than anywhere else, and it comes up as the visitor walks (camera/arrival.ts): how far exactly is
 * a matter of composition, so what is held here is that it is a good deal further than the usual, and not out in the street.
 */
const CAMERA = { default: 5.4, min: 2.2, max: 9, opening: { least: 8, most: 15 }, radiansPerPixel: 0.0046, heldReach: 0.6 };

const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

const speed = (page: Page) => async () => (await player(page)).speed;
const state = (page: Page) => async () => (await player(page)).state;
/** 1 when the body faces exactly where the camera looks (its back to it), -1 when it faces the camera. */
const facingTheView = (page: Page) => async () => {
  const at = await player(page);
  return Math.cos(at.heading - at.cameraYaw - Math.PI);
};

test.describe("playing", () => {
  test.beforeEach(async ({ page }) => {
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("starts on the plaza, behind the chosen character and well back from them, with one thing to learn", async ({ page }) => {
    const errors = trackErrors(page);
    const start = await player(page);
    expect(start.zone).toBe("plaza");
    expect(Math.abs(start.x)).toBeLessThan(0.05);
    expect(start.z).toBeCloseTo(START_Z, 1);
    expect(Math.abs(start.y)).toBeLessThan(0.03);
    expect(start.state).toBe("idle");
    expect(start.grounded).toBe(true);

    // Right behind a character that faces the building, far enough for the whole of it to be in the picture; the distance
    // the visitor is said to have asked for is the usual one all the same.
    const view = await camera(page);
    expect(Math.cos(view.yaw)).toBeCloseTo(1, 3);
    expect(view.distance).toBeGreaterThan(CAMERA.opening.least);
    expect(view.distance).toBeLessThan(CAMERA.opening.most);
    expect(view.wanted).toBeCloseTo(CAMERA.default, 2);

    await expect(page.getByTestId("zone-label")).toHaveText("Praça");
    // One line, and not eight: how to walk. The rest of the keys are in the menu, whenever they are wanted.
    const lesson = page.getByTestId("first-steps");
    await expect(lesson).toHaveAttribute("data-lesson", "walk");
    await expect(lesson).toHaveText("Segure W ou ↑ para andar");
    await expect(page.getByTestId("controls-guide")).toHaveCount(0);
    await expect(pointerHint(page)).toHaveCount(0);
    await expect(page.getByTestId("character-select")).toHaveCount(0);
    await page.getByTestId("menu-toggle").click();
    for (const keys of ["W A S D", "Shift", "Mouse", "Rolar", "E", "M"]) await expect(page.getByTestId("menu-panel").locator("dt", { hasText: new RegExp(`^${keys}$`) })).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test("the camera comes up behind the visitor by as much as they walk, and never goes away from them again", async ({ page }) => {
    const first = await camera(page);
    // Turned by hand, it is theirs: the view goes round, and neither its height nor its distance jumps for it.
    await dragView(page, 60);
    await expect.poll(async () => first.yaw - (await camera(page)).yaw).toBeCloseTo(60 * CAMERA.radiansPerPixel, 2);
    const turned = await camera(page);
    expect(turned.pitch).toBeCloseTo(first.pitch, 2);
    expect(turned.distance).toBeCloseTo(first.distance, 1);

    // Part of the way across, part of the way up.
    expect((await walkTo(page, { x: 0, z: 20 }, { run: true })).reached).toBe(true);
    const between = await camera(page);
    expect(between.distance).toBeLessThan(first.distance - 1);
    expect(between.distance).toBeGreaterThan(CAMERA.default + 0.3);
    // At the foot of the stairs it is where it always is, and it stays there for whoever turns back.
    expect((await walkTo(page, { x: 0, z: 11 }, { run: true })).reached).toBe(true);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 8_000 }).toBeCloseTo(CAMERA.default, 1);
    expect((await walkTo(page, { x: 0, z: 24 }, { run: true })).reached).toBe(true);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 8_000 }).toBeCloseTo(CAMERA.default, 1);
  });

  test("walks, runs, and stops when the keys are released", async ({ page }) => {
    const start = await player(page);

    await page.keyboard.down("KeyW");
    await expect.poll(state(page), { timeout: 5_000 }).toBe("walk");
    await expect.poll(speed(page), { timeout: 5_000 }).toBeCloseTo(WALK_SPEED, 1);

    await page.keyboard.down("ShiftLeft");
    await expect.poll(state(page), { timeout: 5_000 }).toBe("run");
    await expect.poll(speed(page), { timeout: 5_000 }).toBeCloseTo(RUN_SPEED, 1);

    // Letting go of Shift alone settles back into a walk.
    await page.keyboard.up("ShiftLeft");
    await expect.poll(state(page), { timeout: 5_000 }).toBe("walk");
    await expect.poll(speed(page), { timeout: 5_000 }).toBeCloseTo(WALK_SPEED, 1);

    await page.keyboard.up("KeyW");
    await expect.poll(speed(page), { timeout: 5_000 }).toBe(0);
    await expect.poll(state(page), { timeout: 5_000 }).toBe("idle");

    const end = await player(page);
    // Straight down the axis, towards the building, and not far enough to have reached it.
    expect(end.z).toBeLessThan(start.z - 2);
    expect(end.z).toBeGreaterThan(10);
    expect(Math.abs(end.x)).toBeLessThan(0.2);
    expect(end.zone).toBe("plaza");
  });

  test("moves relative to the camera: drag the view round and forward follows it", async ({ page }) => {
    const start = await player(page);
    const before = await camera(page);

    // Dragging left swings the view left, towards -x: a quarter turn.
    const pixels = Math.round(Math.PI / 2 / CAMERA.radiansPerPixel);
    await dragView(page, -pixels);
    await expect.poll(async () => (await camera(page)).yaw - before.yaw).toBeCloseTo(Math.PI / 2, 1);
    // Looking around does not move anybody: the character turns with the view, where it stands.
    await expect.poll(facingTheView(page), { timeout: 5_000 }).toBeGreaterThan(0.999);
    const turned = await player(page);
    expect(turned.speed).toBe(0);
    expect(turned.state).toBe("idle");
    expect(Math.hypot(turned.x - start.x, turned.z - start.z)).toBeLessThan(0.02);

    await page.keyboard.down("KeyW");
    await page.waitForTimeout(2_000);
    await page.keyboard.up("KeyW");
    await expect.poll(speed(page), { timeout: 5_000 }).toBe(0);

    const end = await player(page);
    expect(end.x).toBeLessThan(start.x - 2.5);
    expect(Math.abs(end.z - start.z)).toBeLessThan(0.3);
  });

  test("looks up and down within limits", async ({ page }) => {
    const before = await camera(page);
    await dragView(page, 0, 120);
    await expect.poll(async () => (await camera(page)).pitch).toBeGreaterThan(before.pitch + 0.4);

    // Far more than the range allows, both ways.
    for (let pull = 0; pull < 3; pull += 1) await dragView(page, 0, 300);
    await expect.poll(async () => (await camera(page)).pitch).toBeCloseTo(1.1, 2);
    for (let pull = 0; pull < 4; pull += 1) await dragView(page, 0, -300);
    await expect.poll(async () => (await camera(page)).pitch).toBeCloseTo(-0.3, 2);

    // From below the shoulder the ground is in the way: the camera stays above it, closer in.
    await expect.poll(async () => (await camera(page)).distance, { timeout: 8_000 }).toBeLessThan(CAMERA.default - 0.3);
    expect((await camera(page)).wanted).toBeCloseTo(CAMERA.default, 2);
  });

  test("one click gives the mouse to the scene: the view turns with it, and the character with the view", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await expect(hud(page)).toHaveAttribute("data-pointer", "free");
    test.skip(!(await holdMouse(page)), "This browser does not lock the pointer for an automated click.");
    await expect(hud(page)).toHaveAttribute("data-pointer", "held");
    // Whose the mouse is, is not written down here: it was a line that never went away, conversation and all.
    await expect(pointerHint(page)).toHaveCount(0);

    // No button is down: moving the mouse to the right swings the view to the right. First the
    // automation's own mouse, as a hand would move it; then the rest of the way by its travel.
    const before = await camera(page);
    const perPixel = CAMERA.heldReach * CAMERA.radiansPerPixel;
    const from = holdPoint(page);
    await page.mouse.move(from.x + 150, from.y, { steps: 10 });
    await expect.poll(async () => before.yaw - (await camera(page)).yaw).toBeCloseTo(150 * perPixel, 2);
    await slideMouse(page, 250);
    await expect.poll(async () => before.yaw - (await camera(page)).yaw).toBeCloseTo(400 * perPixel, 2);

    // The character turned with it, on the spot: its back is to the camera again.
    await expect.poll(facingTheView(page), { timeout: 5_000 }).toBeGreaterThan(0.999);
    const stand = await player(page);
    expect(stand.speed).toBe(0);
    expect(stand.z).toBeCloseTo(START_Z, 1);
    expect(Math.abs(stand.x)).toBeLessThan(0.05);

    // Forward is now where the mouse points: to the right of the axis, towards the building.
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(1_500);
    await page.keyboard.up("KeyW");
    await expect.poll(speed(page), { timeout: 5_000 }).toBe(0);
    const walked = await player(page);
    const yaw = (await camera(page)).yaw;
    const along = (walked.x - stand.x) * -Math.sin(yaw) + (walked.z - stand.z) * -Math.cos(yaw);
    expect(along).toBeGreaterThan(1.5);
    expect(Math.hypot(walked.x - stand.x, walked.z - stand.z) - along).toBeLessThan(0.05);
    expect(walked.x).toBeGreaterThan(stand.x + 1);

    // Up and down too, and no jump a hand could not make turns anything.
    const level = await camera(page);
    await slideMouse(page, 0, 100);
    await expect.poll(async () => (await camera(page)).pitch - level.pitch).toBeCloseTo(100 * perPixel, 2);
    const settled = await camera(page);
    await slideMouse(page, 4_000, 0, 1);
    await page.waitForTimeout(400);
    expect((await camera(page)).yaw).toBeCloseTo(settled.yaw, 3);

    // The cursor back (the visitor's Esc): the mouse is the visitor's, and turns nothing.
    await freeMouse(page);
    const free = await camera(page);
    await page.mouse.move(300, 300);
    await page.mouse.move(900, 420, { steps: 8 });
    await page.waitForTimeout(400);
    expect((await camera(page)).yaw).toBeCloseTo(free.yaw, 3);
    expect((await camera(page)).pitch).toBeCloseTo(free.pitch, 3);
    // And the interface is within reach of it again.
    await page.getByTestId("menu-toggle").click();
    await expect(page.getByTestId("menu-panel")).toContainText("Mouse");
    expect(errors).toEqual([]);
  });

  test("steps back from what it faces without turning its back on it, and not at a run", async ({ page }) => {
    const start = await player(page);
    await page.keyboard.down("KeyS");
    await expect.poll(state(page), { timeout: 5_000 }).toBe("walk");
    await expect.poll(speed(page), { timeout: 5_000 }).toBeCloseTo(WALK_SPEED, 1);

    // Shift is for where one is looking: nobody sprints backwards.
    await page.keyboard.down("ShiftLeft");
    await page.waitForTimeout(900);
    const going = await player(page);
    expect(going.speed).toBeLessThan(WALK_SPEED + 0.15);
    expect(going.state).toBe("walk");
    // Still facing the building (a heading of PI), going the other way.
    expect(Math.cos(going.heading - Math.PI)).toBeGreaterThan(0.999);
    await page.keyboard.up("ShiftLeft");
    await page.keyboard.up("KeyS");
    await expect.poll(speed(page), { timeout: 5_000 }).toBe(0);

    const end = await player(page);
    expect(end.z).toBeGreaterThan(start.z + 1.5);
    expect(Math.abs(end.x)).toBeLessThan(0.2);
    expect(Math.cos(end.heading - Math.PI)).toBeGreaterThan(0.999);

    // A step to the side turns the body that way, and it comes back to the view when it stops.
    await page.keyboard.down("KeyD");
    await expect
      .poll(async () => Math.cos((await player(page)).heading - Math.PI / 2), { timeout: 5_000 })
      .toBeGreaterThan(0.99);
    await page.keyboard.up("KeyD");
    await expect.poll(facingTheView(page), { timeout: 5_000 }).toBeGreaterThan(0.999);
  });

  test("zooms with the wheel between its limits, without moving the character", async ({ page }) => {
    const viewport = page.viewportSize()!;
    const stand = await player(page);
    await page.mouse.move(viewport.width / 2, viewport.height / 2);

    // Asked nearer from the first picture of the plaza, the camera gives that picture up and comes all the way in.
    for (let notch = 0; notch < 24; notch += 1) await page.mouse.wheel(0, -100);
    await expect.poll(async () => (await camera(page)).wanted).toBeCloseTo(CAMERA.min, 2);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 10_000 }).toBeCloseTo(CAMERA.min, 1);

    // One notch out. The camera travels there; it does not jump.
    await page.mouse.wheel(0, 100);
    await expect.poll(async () => (await camera(page)).wanted).toBeGreaterThan(CAMERA.min + 0.2);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 8_000 }).toBeGreaterThan(CAMERA.min + 0.2);

    for (let notch = 0; notch < 24; notch += 1) await page.mouse.wheel(0, 100);
    await expect.poll(async () => (await camera(page)).wanted).toBeCloseTo(CAMERA.max, 2);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 8_000 }).toBeCloseTo(CAMERA.max, 1);

    const after = await player(page);
    expect(after.x).toBeCloseTo(stand.x, 2);
    expect(after.z).toBeCloseTo(stand.z, 2);
  });

  test("climbs the stairs, the doors open for the player, and the reception desk stops it", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await expect(hud(page)).toHaveAttribute("data-doors", "closed");

    const terrace = await walkTo(page, { x: 0, z: 3 }, { run: true });
    expect(terrace.reached).toBe(true);
    expect(terrace.visited).toEqual(["plaza", "stairs", "terrace"]);
    expect(terrace.at.y).toBeGreaterThan(PODIUM - 0.02);
    expect(terrace.at.y).toBeLessThan(PODIUM + 0.05);
    expect(terrace.at.grounded).toBe(true);
    // Within reach of the sensor now.
    await expect(hud(page)).toHaveAttribute("data-doors", "open", { timeout: 10_000 });
    // Having walked this far, nobody has to be told how to.
    await expect(page.locator('[data-testid="first-steps"][data-lesson="walk"]')).toHaveCount(0);

    // Keep going, well past the desk: it must not be reachable.
    const inside = await walkTo(page, { x: 0, z: DESK_FRONT_Z - 2 }, { timeout: 30_000 });
    expect(inside.reached).toBe(false);
    expect(inside.visited).toEqual(["terrace", "portal", "reception"]);
    expect(inside.at.zone).toBe("reception");
    expect(inside.at.z).toBeGreaterThan(DESK_FRONT_Z + BODY_RADIUS - 0.05);
    expect(inside.at.z).toBeLessThan(DESK_FRONT_Z + BODY_RADIUS + 0.4);
    await expect(page.getByTestId("zone-label")).toHaveText("Recepção");
    // In here there is somebody to talk to: what was not learnt outside (nobody has turned the view yet) is not taught inside.
    await expect(page.getByTestId("first-steps")).toHaveCount(0);

    // Walk back out; with nobody near, the doors close behind.
    const out = await walkTo(page, { x: 0, z: 14 }, { run: true });
    expect(out.reached).toBe(true);
    expect(out.at.zone).toBe("plaza");
    expect(Math.abs(out.at.y)).toBeLessThan(0.03);
    await expect(hud(page)).toHaveAttribute("data-doors", "closed", { timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test("cannot walk through glass, metal or stone", async ({ page }) => {
    test.slow();
    // Up to the terrace, then at the glass wall of the lobby, right of the vestibule.
    expect((await walkTo(page, { x: 0, z: 4 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 8, z: 4 }, { run: true })).reached).toBe(true);

    const wall = await walkTo(page, { x: 8, z: FACADE_Z - 3 });
    expect(wall.reached).toBe(false);
    expect(wall.at.zone).toBe("terrace");
    expect(wall.at.z).toBeGreaterThan(FACADE_Z + BODY_RADIUS - 0.05);
    expect(wall.at.z).toBeLessThan(FACADE_Z + BODY_RADIUS + 0.4);

    // The slab of dark metal beyond the arch is as solid as it looks.
    expect((await walkTo(page, { x: SLAB_X, z: 4 }, { run: true })).reached).toBe(true);
    const metal = await walkTo(page, { x: SLAB_X, z: SLAB_Z - 3 });
    expect(metal.reached).toBe(false);
    expect(metal.at.z).toBeGreaterThan(SLAB_Z + BODY_RADIUS - 0.05);
    expect(metal.at.z).toBeLessThan(SLAB_Z + BODY_RADIUS + 0.4);

    // Into the vestibule, then at the fixed pane beside the doors.
    expect((await walkTo(page, { x: 3, z: 4 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 3, z: 2 })).reached).toBe(true);
    const pane = await walkTo(page, { x: 3, z: GLAZING_Z - 3 });
    expect(pane.reached).toBe(false);
    expect(pane.at.zone).toBe("portal");
    expect(pane.at.z).toBeGreaterThan(GLAZING_Z + BODY_RADIUS);
    expect(pane.at.z).toBeLessThan(GLAZING_Z + BODY_RADIUS + 0.5);
  });

  test("the camera stops at a solid wall instead of going through it, and looks through glass", async ({ page }) => {
    test.slow();
    expect((await walkTo(page, { x: 0, z: 4 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: SLAB_X, z: 4 }, { run: true })).reached).toBe(true);
    // Nose to the slab, camera behind on the open terrace: nothing in its way.
    expect((await walkTo(page, { x: SLAB_X, z: SLAB_Z - 3 })).reached).toBe(false);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 8_000 }).toBeCloseTo(CAMERA.default, 1);

    // Half a turn: now the camera would have to stand inside the metal to keep its distance.
    const halfTurn = Math.round(Math.PI / CAMERA.radiansPerPixel);
    await dragView(page, -halfTurn);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 5_000 }).toBeLessThan(0.3);
    const squeezed = await camera(page);
    expect(squeezed.distance).toBeGreaterThan(0.05);
    expect(squeezed.wanted).toBeCloseTo(CAMERA.default, 2);

    // Turn back and it eases out to where the visitor had it.
    await dragView(page, halfTurn);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 8_000 }).toBeCloseTo(CAMERA.default, 1);

    // Back along the front of the terrace (the foot of the arch stands between the slab and the
    // lobby), with the lobby's tall glass behind: the camera goes in through it as if it were not there.
    expect((await walkTo(page, { x: 9, z: 4 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 7.6, z: 1.7 })).reached).toBe(true);
    await dragView(page, -halfTurn);
    await page.waitForTimeout(1_500);
    expect((await camera(page)).distance).toBeCloseTo(CAMERA.default, 1);
    await dragView(page, halfTurn);

    // Inside, beside the doorway, the posts of the glass would stand between the two: there the camera stays in
    // with the visitor, nearer but not against them, and has its distance back further in (23 Dec 2026).
    expect((await walkTo(page, { x: 0, z: 2 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 0, z: -5.2 })).reached).toBe(true);
    const beside = await walkTo(page, { x: 3, z: -5.2 });
    expect(beside.reached).toBe(true);
    expect(beside.at.zone).toBe("reception");
    await page.waitForTimeout(1_200);
    const near = await camera(page);
    expect(near.distance).toBeGreaterThan(1.7);
    expect(beside.at.z + near.distance).toBeLessThan(GLAZING_Z);
    expect((await walkTo(page, { x: 3, z: -9.6 })).reached).toBe(true);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 8_000 }).toBeCloseTo(CAMERA.default, 1);
  });

  test("walks off the terrace edge, falls and lands on the plaza", async ({ page }) => {
    test.slow();
    expect((await walkTo(page, { x: 0, z: 4 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 15, z: 4 }, { run: true })).reached).toBe(true);
    expect((await player(page)).y).toBeGreaterThan(PODIUM - 0.02);

    // There are no stairs here: the podium ends in a drop.
    const landed = await walkTo(page, { x: 15, z: TERRACE_EDGE_Z + 3 });
    expect(landed.reached).toBe(true);
    expect(landed.at.zone).toBe("plaza");
    expect(Math.abs(landed.at.y)).toBeLessThan(0.03);
    expect(landed.at.grounded).toBe(true);

    // And the same drop is a wall from below.
    const back = await walkTo(page, { x: 15, z: 4 });
    expect(back.reached).toBe(false);
    expect(back.at.z).toBeGreaterThan(TERRACE_EDGE_Z + BODY_RADIUS - 0.05);
    expect(Math.abs(back.at.y)).toBeLessThan(0.03);
  });

  test("the grounds have an edge: the character cannot leave them", async ({ page }) => {
    test.slow();
    // The plaza is 30.6 m to each side of the axis; the walkable ground ends a little beyond.
    const edge = await walkTo(page, { x: 80, z: 30 }, { run: true, timeout: 40_000 });
    expect(edge.reached).toBe(false);
    expect(edge.at.x).toBeGreaterThan(30);
    expect(edge.at.x).toBeLessThan(47);
    expect(edge.at.grounded).toBe(true);
    expect(Math.abs(edge.at.y)).toBeLessThan(0.03);
  });

  test("goes back to the selection from the menu and returns as someone else", async ({ page }) => {
    await page.keyboard.down("KeyW");
    await expect.poll(async () => (await player(page)).z, { timeout: 8_000 }).toBeLessThan(START_Z - 1.5);
    await page.keyboard.up("KeyW");
    // Off with their eyes somewhere else: whoever comes on next does not begin half turned to it.
    await dragView(page, 300);

    await page.getByTestId("menu-toggle").click();
    await expect(page.getByTestId("menu-panel")).toContainText("Rafa");
    await expect(page.getByTestId("menu-panel")).toContainText("W A S D");
    await page.getByTestId("change-character").click();

    await waitForPhase(page, "select", 30_000);
    await expect(hud(page)).toHaveCount(0);
    await page.getByTestId("character-nina").click();
    await startPlaying(page);

    await expect(hud(page)).toHaveAttribute("data-character", "nina");
    // Play starts again from the plaza mark, not from where the last character stood, and with its first picture. Walking has
    // been learnt: it is not taught again to the same person in other shoes.
    expect((await player(page)).z).toBeCloseTo(START_Z, 1);
    const view = await camera(page);
    expect(view.distance).toBeGreaterThan(CAMERA.opening.least);
    expect(Math.cos(view.yaw)).toBeCloseTo(1, 3);
    await expect(page.locator('[data-testid="first-steps"][data-lesson="walk"]')).toHaveCount(0);
  });

  test("keys held while the window loses focus do not keep the character walking", async ({ page }) => {
    await page.keyboard.down("KeyW");
    await expect.poll(speed(page), { timeout: 5_000 }).toBeGreaterThan(1);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect.poll(speed(page), { timeout: 5_000 }).toBe(0);
    await page.keyboard.up("KeyW");
  });

  test("a key that was down when play was left is not remembered on the way back", async ({ page }) => {
    await page.keyboard.down("KeyW");
    await expect.poll(speed(page), { timeout: 5_000 }).toBeGreaterThan(1);

    // Still holding it: off to the selection and straight back.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("change-character").click();
    await waitForPhase(page, "select", 30_000);
    await startPlaying(page);

    await page.waitForTimeout(1_000);
    const back = await player(page);
    expect(back.speed).toBe(0);
    expect(back.z).toBeCloseTo(START_Z, 1);
    await page.keyboard.up("KeyW");
  });
});

test.describe("playing on a phone", () => {
  test("the stick walks and runs the character; dragging the scene turns the view @responsive", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "touch input is exercised on the phone project");
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);

    const stick = page.getByTestId("touch-stick");
    await expect(stick).toBeVisible();
    const lesson = page.getByTestId("first-steps");
    await expect(lesson).toHaveText("Arraste o direcional para andar");
    await expect(page.getByTestId("controls-guide")).toHaveCount(0);

    const viewport = page.viewportSize()!;
    const box = (await stick.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

    // The line stands over the stick, whole, not written across it.
    const lineBox = (await lesson.boundingBox())!;
    expect(lineBox.x).toBeGreaterThanOrEqual(0);
    expect(lineBox.x + lineBox.width).toBeLessThanOrEqual(viewport.width);
    expect(lineBox.y).toBeGreaterThanOrEqual(0);
    expect(lineBox.y + lineBox.height).toBeLessThanOrEqual(box.y);

    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number; id: number }[]) =>
      client.send("Input.dispatchTouchEvent", { type, touchPoints: points });

    const start = await player(page);
    const before = await camera(page);

    // A gentle push forward: walking.
    await touch("touchStart", [{ ...centre, id: 1 }]);
    await touch("touchMove", [{ x: centre.x, y: centre.y - 24, id: 1 }]);
    await expect.poll(state(page), { timeout: 6_000 }).toBe("walk");
    // Done, it is not said any longer; how to look is, for as long as nobody has.
    await expect(page.locator('[data-testid="first-steps"][data-lesson="walk"]')).toHaveCount(0);
    await expect(lesson).toHaveText("Arraste a tela para olhar", { timeout: 8_000 });

    // To the rim: running.
    const rim = { x: centre.x, y: centre.y - 60, id: 1 };
    await touch("touchMove", [rim]);
    await expect.poll(state(page), { timeout: 6_000 }).toBe("run");

    // A second finger drags the scene while the first keeps the stick: the view turns.
    const look = { x: viewport.width * 0.75, y: viewport.height * 0.4 };
    await touch("touchStart", [rim, { ...look, id: 2 }]);
    for (let step = 1; step <= 8; step += 1) {
      await touch("touchMove", [rim, { x: look.x - step * 20, y: look.y, id: 2 }]);
    }
    // The second finger lifts. A touchEnd names the fingers that END, not the ones that stay:
    // naming the stick's here lifted the stick, and this test then passed only when it read the
    // state before the character had slowed down (`node .audit/touch-probe.mjs` shows both).
    await touch("touchEnd", [{ x: look.x - 160, y: look.y, id: 2 }]);
    await expect.poll(async () => (await camera(page)).yaw).toBeGreaterThan(before.yaw + 0.5);
    await expect(lesson).toHaveCount(0);
    // The stick is still held: the character is still running, now along the new heading.
    await expect.poll(state(page), { timeout: 6_000 }).toBe("run");
    await page.waitForTimeout(700);

    await touch("touchEnd", []);
    await expect.poll(speed(page), { timeout: 6_000 }).toBe(0);

    const end = await player(page);
    expect(end.z).toBeLessThan(start.z - 1.5);
    // Having turned the view left while running, the path bent towards -x.
    expect(end.x).toBeLessThan(start.x - 0.4);
    expect(errors).toEqual([]);
  });
});
