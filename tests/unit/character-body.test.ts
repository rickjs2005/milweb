import RAPIER from "@dimforge/rapier3d-compat";
import { beforeAll, describe, expect, it } from "vitest";
import type { MoveIntent } from "@/game/input/InputState";
import { exteriorColliders } from "@/game/physics/colliders";
import { CHARACTER_CAPSULE, RapierCharacterBody } from "@/game/physics/RapierCharacterBody";
import { PLAYER_MOTOR, PlayerMotor } from "@/game/player/motor";
import { HQ, STAIRS_BOTTOM_Z } from "@/game/world/layout";

/**
 * The character's body in the real physics engine, on the building's real colliders, driven by
 * the real motor: what PlayWorld assembles, without React. The game steps physics 60 times a
 * second.
 */
const DT = 1 / 60;
const H = HQ.podium.height;
const forward: MoveIntent = { x: 0, y: 1, run: false };
const back: MoveIntent = { x: 0, y: -1, run: false };
const still: MoveIntent = { x: 0, y: 0, run: false };

function stage(feet: readonly [number, number, number]) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = DT;
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  for (const collider of exteriorColliders()) {
    const [hx, hy, hz] = collider.halfExtents;
    const [x, y, z] = collider.center;
    const pitch = collider.pitch ?? 0;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation(x, y, z)
        .setRotation({ x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) }),
      fixed,
    );
  }
  const { radius, height, skin } = CHARACTER_CAPSULE;
  const rigid = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...feet));
  const capsule = world.createCollider(
    RAPIER.ColliderDesc.capsule(height / 2 - radius, radius).setTranslation(0, height / 2 + skin, 0),
    rigid,
  );
  world.step();
  const body = new RapierCharacterBody(RAPIER, world, rigid, capsule);
  const motor = new PlayerMotor();

  /** Holds `intent` for a while, with the view looking at the building (yaw 0 looks towards -z). */
  const drive = (intent: MoveIntent, seconds: number, yaw = 0) => {
    let airborne = 0;
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      const { moved, grounded } = body.move(motor.step(intent, yaw, DT, true));
      motor.resolve(moved, grounded, DT);
      world.step();
      if (!grounded) airborne += 1;
    }
    return { airborne };
  };
  return { drive, motor, at: () => rigid.translation(), dispose: () => (body.dispose(), world.free()) };
}

describe("the character's body, in the physics engine", () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it("walks down the stairs with its feet on them, and stands on the plaza, not over it", () => {
    // From the terrace, with the view turned round to look at the plaza (yaw PI looks towards +z).
    const { drive, motor, at, dispose } = stage([0, H, 4]);
    const { airborne } = drive(forward, 6, Math.PI);
    expect(at().z).toBeGreaterThan(STAIRS_BOTTOM_Z + 3);
    // It used to arrive 3.5 cm up and stay there: grounded, so never asked to come down.
    expect(Math.abs(at().y)).toBeLessThan(0.01);
    expect(motor.grounded).toBe(true);
    // And it never left the ramp on the way: feet that are in the air make no sound.
    expect(airborne).toBe(0);
    expect(motor.speed).toBeCloseTo(PLAYER_MOTOR.walkSpeed, 2);
    dispose();
  });

  it("does the same stepping backwards, which is always a walk", () => {
    const { drive, motor, at, dispose } = stage([0, H, 4]);
    const { airborne } = drive(back, 6);
    expect(at().z).toBeGreaterThan(STAIRS_BOTTOM_Z + 3);
    expect(Math.abs(at().y)).toBeLessThan(0.01);
    expect(airborne).toBe(0);
    expect(motor.backward).toBe(true);
    dispose();
  });

  it("runs down them too, and comes to rest on the plaza", () => {
    const { drive, at, dispose } = stage([0, H, 4]);
    drive({ ...forward, run: true }, 3, Math.PI);
    drive(still, 1, Math.PI);
    expect(at().z).toBeGreaterThan(STAIRS_BOTTOM_Z + 3);
    expect(Math.abs(at().y)).toBeLessThan(0.01);
    dispose();
  });

  it("still climbs them at its pace, and stands on the terrace", () => {
    const { drive, motor, at, dispose } = stage([0, 0, 12]);
    drive(forward, 2.5);
    // Half-way up the ramp it is keeping most of its walking pace.
    expect(at().y).toBeGreaterThan(0.2);
    expect(at().y).toBeLessThan(H);
    expect(motor.speed).toBeGreaterThan(PLAYER_MOTOR.walkSpeed * 0.8);
    drive(forward, 2.5);
    expect(at().z).toBeLessThan(HQ.podium.frontZ - 1);
    expect(at().y).toBeCloseTo(H, 2);
    expect(motor.grounded).toBe(true);
    dispose();
  });

  it("stands where it was put, and walks the flat plaza without rising or sinking", () => {
    const { drive, at, dispose } = stage([0, 0, 30]);
    drive(still, 1);
    expect(at().y).toBeCloseTo(0, 3);
    drive(forward, 3);
    expect(Math.abs(at().y)).toBeLessThan(0.005);
    expect(at().z).toBeLessThan(26);
    dispose();
  });

  it("falls off the edge of the terrace where there are no stairs, and lands", () => {
    // East of the stairs and of their cheek the podium ends in a drop.
    const { drive, motor, at, dispose } = stage([15, H, 5]);
    const { airborne } = drive(forward, 3, Math.PI);
    expect(airborne).toBeGreaterThan(5);
    expect(at().z).toBeGreaterThan(HQ.podium.frontZ + 1);
    expect(Math.abs(at().y)).toBeLessThan(0.01);
    expect(motor.grounded).toBe(true);
    dispose();
  });
});
