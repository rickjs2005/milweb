import { describe, expect, it } from "vitest";
import type { MoveIntent } from "@/game/input/InputState";
import { BACKING_FROM, PLAYER_MOTOR, PlayerMotor, shortestAngle, type Displacement } from "@/game/player/motor";

const DT = 1 / 60;
const forward: MoveIntent = { x: 0, y: 1, run: false };
const running: MoveIntent = { x: 0, y: 1, run: true };
const still: MoveIntent = { x: 0, y: 0, run: false };

/**
 * Runs the motor on open ground: whatever it asks for horizontally, it gets. `withView` is the
 * visitor's own character, whose body turns with the view.
 */
function drive(motor: PlayerMotor, intent: MoveIntent, cameraYaw: number, seconds: number, withView = false): Displacement {
  const travelled = { x: 0, y: 0, z: 0 };
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    const step = motor.step(intent, cameraYaw, DT, withView);
    motor.resolve({ x: step.x, y: 0, z: step.z }, true, DT);
    travelled.x += step.x;
    travelled.z += step.z;
  }
  return travelled;
}

describe("PlayerMotor", () => {
  it("eases up to walking speed instead of jumping to it", () => {
    const motor = new PlayerMotor();
    drive(motor, forward, 0, 0.05);
    expect(motor.speed).toBeGreaterThan(0);
    expect(motor.speed).toBeLessThan(PLAYER_MOTOR.walkSpeed * 0.6);
    drive(motor, forward, 0, 0.5);
    expect(motor.speed).toBeCloseTo(PLAYER_MOTOR.walkSpeed, 3);
  });

  it("runs with the run flag and settles back to a walk without it", () => {
    const motor = new PlayerMotor();
    drive(motor, running, 0, 1);
    expect(motor.speed).toBeCloseTo(PLAYER_MOTOR.runSpeed, 3);
    drive(motor, forward, 0, 0.05);
    expect(motor.speed).toBeLessThan(PLAYER_MOTOR.runSpeed);
    expect(motor.speed).toBeGreaterThan(PLAYER_MOTOR.walkSpeed);
    drive(motor, forward, 0, 1);
    expect(motor.speed).toBeCloseTo(PLAYER_MOTOR.walkSpeed, 3);
  });

  it("slows to a stop when the keys are released, in a short distance", () => {
    const motor = new PlayerMotor();
    drive(motor, running, 0, 1);
    const coast = drive(motor, still, 0, 1);
    expect(motor.speed).toBe(0);
    const distance = Math.hypot(coast.x, coast.z);
    expect(distance).toBeGreaterThan(0.2);
    expect(distance).toBeLessThan(1.2);
  });

  it("moves away from the camera on forward, wherever the camera is", () => {
    // Camera yaw 0 looks towards -z.
    expect(drive(new PlayerMotor(), forward, 0, 1).z).toBeLessThan(-1);
    // Quarter turn: the camera now looks towards -x.
    const turned = drive(new PlayerMotor(), forward, Math.PI / 2, 1);
    expect(turned.x).toBeLessThan(-1);
    expect(Math.abs(turned.z)).toBeLessThan(1e-6);
    // Strafing right with the camera looking towards -z goes to +x.
    expect(drive(new PlayerMotor(), { x: 1, y: 0, run: false }, 0, 1).x).toBeGreaterThan(1);
  });

  it("scales speed with how far an analogue stick is pushed", () => {
    const motor = new PlayerMotor();
    drive(motor, { x: 0, y: 0.5, run: false }, 0, 1);
    expect(motor.speed).toBeCloseTo(PLAYER_MOTOR.walkSpeed * 0.5, 3);
  });

  it("turns the body towards where it is going, the short way round", () => {
    const motor = new PlayerMotor();
    motor.reset(Math.PI); // facing -z
    drive(motor, { x: 1, y: 0, run: false }, 0, 0.05);
    const early = shortestAngle(Math.PI, motor.heading);
    expect(Math.abs(early)).toBeGreaterThan(0.05);
    expect(Math.abs(early)).toBeLessThan(Math.PI / 2);
    drive(motor, { x: 1, y: 0, run: false }, 0, 1);
    // +x is a heading of PI / 2.
    expect(shortestAngle(motor.heading, Math.PI / 2)).toBeCloseTo(0, 3);
  });

  it("keeps its heading when it stops", () => {
    const motor = new PlayerMotor();
    drive(motor, { x: 1, y: 0, run: false }, 0, 1);
    const heading = motor.heading;
    drive(motor, still, 0, 1);
    expect(motor.heading).toBe(heading);
  });

  it("stops against a wall, and leaves it from rest rather than at full speed", () => {
    const motor = new PlayerMotor();
    drive(motor, running, 0, 1);
    const step = motor.step(running, 0, DT);
    expect(step.z).toBeLessThan(0);
    motor.resolve({ x: 0, y: 0, z: 0 }, true, DT);
    expect(motor.speed).toBe(0);

    // The wall is gone (a door opened): the first free step is an acceleration, not a lunge.
    const free = motor.step(running, 0, DT);
    motor.resolve({ x: free.x, y: 0, z: free.z }, true, DT);
    expect(motor.speed).toBeGreaterThan(0);
    expect(motor.speed).toBeLessThan(PLAYER_MOTOR.runSpeed * 0.2);
  });

  it("keeps its pace up a slope instead of grinding to a halt", () => {
    // What a 22-degree ramp does: about 86% of the horizontal movement comes back, plus a rise.
    const motor = new PlayerMotor();
    let climbed = 0;
    for (let t = 0; t < 2; t += DT) {
      const step = motor.step(forward, 0, DT);
      motor.resolve({ x: step.x * 0.86, y: Math.abs(step.z) * 0.4, z: step.z * 0.86 }, true, DT);
      climbed += step.z * 0.86;
    }
    expect(motor.speed).toBeCloseTo(PLAYER_MOTOR.walkSpeed * 0.86, 2);
    expect(climbed).toBeLessThan(-2.5);
  });

  it("slides along a wall met at an angle without bleeding speed away", () => {
    const motor = new PlayerMotor();
    drive(motor, forward, 0, 1);
    for (let t = 0; t < 2; t += DT) {
      const step = motor.step(forward, 0, DT);
      // The wall lets through only part of the movement, sideways.
      motor.resolve({ x: step.z * 0.5, y: 0, z: step.z * 0.5 }, true, DT);
    }
    expect(motor.speed).toBeCloseTo(PLAYER_MOTOR.walkSpeed * Math.SQRT1_2, 2);
  });

  it("asks for no vertical movement while standing on the ground", () => {
    const motor = new PlayerMotor();
    expect(motor.step(still, 0, DT).y).toBe(0);
    expect(motor.step(forward, 0, DT).y).toBe(0);
  });

  it("falls under gravity when the ground is gone and lands at rest", () => {
    const motor = new PlayerMotor();
    let fallen = 0;
    motor.resolve({ x: 0, y: 0, z: 0 }, false, DT); // walked off an edge
    for (let i = 0; i < 30; i += 1) {
      const step = motor.step(still, 0, DT);
      fallen += step.y;
      motor.resolve(step, false, DT);
    }
    // Half a second of free fall: about g t^2 / 2.
    expect(fallen).toBeLessThan(-0.5 * PLAYER_MOTOR.gravity * 0.5 * 0.5 * 0.9);
    expect(fallen).toBeGreaterThan(-0.5 * PLAYER_MOTOR.gravity * 0.5 * 0.5 * 1.15);
    expect(motor.velocity.y).toBeLessThan(0);

    motor.resolve({ x: 0, y: 0, z: 0 }, true, DT);
    expect(motor.grounded).toBe(true);
    expect(motor.velocity.y).toBe(0);
  });

  it("never falls faster than terminal velocity", () => {
    const motor = new PlayerMotor();
    motor.resolve({ x: 0, y: 0, z: 0 }, false, DT);
    for (let i = 0; i < 600; i += 1) motor.resolve(motor.step(still, 0, DT), false, DT);
    expect(motor.velocity.y).toBe(-PLAYER_MOTOR.terminalVelocity);
  });

});

describe("PlayerMotor — the visitor's character turns with the view", () => {
  const back: MoveIntent = { x: 0, y: -1, run: false };
  /** A view yaw of 0 looks towards -z, which is a heading of PI. */
  const AHEAD = Math.PI;

  it("standing still, turns to face where the view looks", () => {
    const motor = new PlayerMotor();
    motor.reset(AHEAD);
    // The view swings a quarter turn: it now looks towards -x, a heading of -PI / 2.
    drive(motor, still, Math.PI / 2, 0.05, true);
    const early = Math.abs(shortestAngle(AHEAD, motor.heading));
    expect(early).toBeGreaterThan(0.05);
    expect(early).toBeLessThan(Math.PI / 2);
    drive(motor, still, Math.PI / 2, 1, true);
    expect(shortestAngle(motor.heading, -Math.PI / 2)).toBeCloseTo(0, 3);
    // Turning on the spot is not walking.
    expect(motor.speed).toBe(0);
    expect(motor.backward).toBe(false);
  });

  it("stays as it was put when it is nobody's to steer: on the selection, in a moving lift", () => {
    const motor = new PlayerMotor();
    motor.reset(0.4);
    drive(motor, still, Math.PI / 2, 1);
    expect(motor.heading).toBe(0.4);
  });

  it("walking forward, goes where the view looks as the view turns", () => {
    const motor = new PlayerMotor();
    drive(motor, forward, 0, 1, true);
    drive(motor, forward, Math.PI / 2, 1, true);
    expect(shortestAngle(motor.heading, -Math.PI / 2)).toBeCloseTo(0, 3);
    expect(motor.backward).toBe(false);
  });

  it("steps backwards still facing ahead, and never faster than a walk", () => {
    const motor = new PlayerMotor();
    const travelled = drive(motor, back, 0, 1, true);
    // Towards the camera, which stands on the +z side.
    expect(travelled.z).toBeGreaterThan(1);
    expect(Math.abs(travelled.x)).toBeLessThan(1e-6);
    expect(shortestAngle(motor.heading, AHEAD)).toBeCloseTo(0, 6);
    expect(motor.backward).toBe(true);
    expect(motor.speed).toBeCloseTo(PLAYER_MOTOR.walkSpeed, 3);

    drive(motor, { ...back, run: true }, 0, 1, true);
    expect(motor.speed).toBeCloseTo(PLAYER_MOTOR.walkSpeed, 3);
  });

  it("backs away on a diagonal with the body turned the other way, like reversing round a corner", () => {
    const motor = new PlayerMotor();
    const travelled = drive(motor, { x: -Math.SQRT1_2, y: -Math.SQRT1_2, run: false }, 0, 1.5, true);
    expect(travelled.x).toBeLessThan(-0.5);
    expect(travelled.z).toBeGreaterThan(0.5);
    // Going back and to the left, it faces forward and to the right: an eighth of a turn.
    expect(shortestAngle(motor.heading, AHEAD - Math.PI / 4)).toBeCloseTo(0, 3);
    expect(motor.backward).toBe(true);
    expect(Math.atan2(Math.SQRT1_2, Math.SQRT1_2)).toBeLessThan(BACKING_FROM);
  });

  it("turns the body for a step to the side, and brings it back to the view when it stops", () => {
    const motor = new PlayerMotor();
    drive(motor, { x: 1, y: 0, run: false }, 0, 1, true);
    expect(shortestAngle(motor.heading, Math.PI / 2)).toBeCloseTo(0, 3);
    expect(motor.backward).toBe(false);
    drive(motor, still, 0, 1, true);
    expect(shortestAngle(motor.heading, AHEAD)).toBeCloseTo(0, 3);
  });

  it("plays the legs in reverse only once the body is really going backwards", () => {
    const motor = new PlayerMotor();
    drive(motor, running, 0, 1, true);
    // Asked to go back while still carried forward: it brakes facing ahead, legs forward.
    drive(motor, back, 0, 0.1, true);
    expect(motor.speed).toBeGreaterThan(1);
    expect(motor.backward).toBe(false);
    expect(shortestAngle(motor.heading, AHEAD)).toBeCloseTo(0, 6);
    drive(motor, back, 0, 1, true);
    expect(motor.backward).toBe(true);
    // Stopped, it is not going anywhere, backwards included.
    drive(motor, still, 0, 1, true);
    expect(motor.backward).toBe(false);
  });

  it("without the view, turns round to walk back, as anybody who is not the visitor does", () => {
    const motor = new PlayerMotor();
    drive(motor, back, 0, 1);
    expect(shortestAngle(motor.heading, 0)).toBeCloseTo(0, 3);
    expect(motor.backward).toBe(false);
  });
});

describe("shortestAngle", () => {
  it("always takes the short way", () => {
    expect(shortestAngle(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 9);
    expect(shortestAngle(0, (3 * Math.PI) / 2)).toBeCloseTo(-Math.PI / 2, 9);
    expect(shortestAngle(3, -3)).toBeCloseTo(2 * Math.PI - 6, 9);
    expect(shortestAngle(10 * Math.PI + 0.2, 0.1)).toBeCloseTo(-0.1, 9);
  });
});
