import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  ARRIVAL_PITCH,
  closeUpOpacity,
  FOLLOW_CAMERA,
  FollowCamera,
  REST_PITCH,
  RUN_WIDENING,
  widening,
  type ObstructionQuery,
} from "@/game/camera/follow";
import { PLAYER_MOTOR } from "@/game/player/motor";
import { HQ } from "@/game/world/layout";
import { floorById, ROOM } from "@/game/world/places";

const DT = 1 / 60;
const pose = () => ({ position: new Vector3(), target: new Vector3() });

function run(camera: FollowCamera, feet: Vector3, seconds: number, obstruction: ObstructionQuery | null = null) {
  const out = pose();
  for (let t = 0; t < seconds; t += DT) camera.update(feet, DT, obstruction, out);
  return out;
}

describe("closeUpOpacity", () => {
  it("leaves the character solid at every distance the visitor can choose", () => {
    expect(closeUpOpacity(FOLLOW_CAMERA.minDistance)).toBe(1);
    expect(closeUpOpacity(FOLLOW_CAMERA.maxDistance)).toBe(1);
  });

  it("thins it out, then removes it, as a wall squeezes the camera in", () => {
    expect(closeUpOpacity(1.25)).toBeGreaterThan(0);
    expect(closeUpOpacity(1.25)).toBeLessThan(1);
    expect(closeUpOpacity(1.4)).toBeGreaterThan(closeUpOpacity(1.1));
    expect(closeUpOpacity(0.5)).toBe(0);
  });
});

describe("FollowCamera", () => {
  it("steps out of a lift low and level: the doorway frames the floor's name, its head does not cut it", () => {
    const camera = new FollowCamera();
    // A floor whose doors open on the visitor still in the cabin, its name on the far wall (the sketch
    // room was it until it became the atelier, 20 Dec 2026, whose doors open on the visitor out on its floor).
    const floor = floorById("projects");
    // Three steps out of the cabin, facing the room (-x); the camera is still inside the doorway.
    const feet = new Vector3(HQ.lifts.wallX - 3.5, floor.y, HQ.lifts.centersZ[0]!);
    camera.snapBehind(feet, -Math.PI / 2, ARRIVAL_PITCH);
    expect(camera.pitch).toBe(ARRIVAL_PITCH);
    const { position } = run(camera, feet, 0.1);
    expect(position.x).toBeGreaterThan(HQ.lifts.wallX);
    const eye = position.y - floor.y;
    expect(eye).toBeLessThanOrEqual(2.2);

    // The line of sight from the camera to the top of the name on the far wall passes under
    // the head of the doorway. From its usual height it does not: that was the fault.
    const mural = floor.mural!;
    const top = mural.centre + mural.height / 2;
    const heightAtDoor = (from: Vector3) => {
      const reach = from.x - ROOM.west;
      return from.y - floor.y + ((top - (from.y - floor.y)) * (from.x - HQ.lifts.wallX)) / reach;
    };
    expect(heightAtDoor(position)).toBeLessThan(HQ.lifts.doorHeight - 0.1);

    const usual = new FollowCamera();
    usual.snapBehind(feet, -Math.PI / 2);
    expect(usual.pitch).toBe(REST_PITCH);
    expect(run(usual, feet, 0.1).position.y - floor.y).toBeGreaterThan(HQ.lifts.doorHeight - 0.1);
  });

  it("sits behind the character and looks at a point above its feet", () => {
    const camera = new FollowCamera();
    const feet = new Vector3(2, 0.9, 10);
    camera.snapBehind(feet, Math.PI); // character faces -z
    const { position, target } = run(camera, feet, 0.1);

    expect(target.x).toBeCloseTo(2, 3);
    expect(target.y).toBeCloseTo(0.9 + FOLLOW_CAMERA.pivotHeight, 3);
    expect(position.z).toBeGreaterThan(feet.z + 3); // behind = +z
    expect(position.x).toBeCloseTo(2, 3);
    expect(position.y).toBeGreaterThan(target.y);
    expect(position.distanceTo(target)).toBeCloseTo(FOLLOW_CAMERA.defaultDistance, 2);
  });

  it("follows with a little lag and catches up", () => {
    const camera = new FollowCamera();
    const feet = new Vector3(0, 0, 0);
    camera.snapBehind(feet, Math.PI);
    feet.set(0, 0, -3);
    const lagging = run(camera, feet, DT * 3);
    expect(lagging.target.z).toBeLessThan(0);
    expect(lagging.target.z).toBeGreaterThan(-2.5);
    expect(run(camera, feet, 2).target.z).toBeCloseTo(-3, 2);
  });

  it("swings the view right when the pointer goes right, and looks down when it goes down", () => {
    const camera = new FollowCamera();
    const feet = new Vector3();
    camera.snapBehind(feet, Math.PI);
    const before = run(camera, feet, 0.1).position.clone();

    camera.orbit(120, 0);
    const swung = run(camera, feet, 0.1).position;
    // Looking further right from behind means the camera itself moved to the left (-x).
    expect(swung.x).toBeLessThan(before.x - 0.5);

    camera.orbit(0, 100);
    expect(run(camera, feet, 0.1).position.y).toBeGreaterThan(before.y + 0.5);
  });

  it("limits pitch so the view never flips over or dives under the ground", () => {
    const camera = new FollowCamera();
    camera.orbit(0, 100_000);
    expect(camera.pitch).toBe(FOLLOW_CAMERA.maxPitch);
    camera.orbit(0, -100_000);
    expect(camera.pitch).toBe(FOLLOW_CAMERA.minPitch);
  });

  it("zooms within its limits", () => {
    const camera = new FollowCamera();
    for (let i = 0; i < 100; i += 1) camera.zoom(1);
    expect(camera.distance).toBe(FOLLOW_CAMERA.maxDistance);
    for (let i = 0; i < 100; i += 1) camera.zoom(-1);
    expect(camera.distance).toBe(FOLLOW_CAMERA.minDistance);
    camera.zoom(1);
    expect(camera.distance).toBeGreaterThan(FOLLOW_CAMERA.minDistance);
  });

  it("pulls in front of a wall at once and never ends up behind it", () => {
    const camera = new FollowCamera();
    const feet = new Vector3();
    camera.snapBehind(feet, Math.PI);
    run(camera, feet, 0.2);

    const wall: ObstructionQuery = (_origin, _direction, max) => Math.min(max, 2);
    const out = pose();
    for (let frame = 0; frame < 30; frame += 1) {
      camera.update(feet, DT, wall, out);
      // From the very first frame: easing in is allowed, being behind the wall is not.
      expect(out.position.distanceTo(out.target), `frame ${frame}`).toBeLessThanOrEqual(2 + 1e-6);
    }
    expect(out.position.distanceTo(out.target)).toBeCloseTo(2 - FOLLOW_CAMERA.collisionMargin, 2);
    expect(camera.actualDistance).toBeCloseTo(2 - FOLLOW_CAMERA.collisionMargin, 2);
    expect(camera.distance).toBe(FOLLOW_CAMERA.defaultDistance);
  });

  it("with nowhere to go, stays just off the pivot rather than crossing the obstacle", () => {
    const camera = new FollowCamera();
    const feet = new Vector3();
    camera.snapBehind(feet, Math.PI);
    // A character with its back against a wall: a hand's breadth of room, less than the margin.
    const out = run(camera, feet, 0.5, (_o, _d, max) => Math.min(max, 0.14));
    const distance = out.position.distanceTo(out.target);
    expect(distance).toBeGreaterThan(0.05);
    expect(distance).toBeLessThanOrEqual(0.14);
  });

  it("eases back out slowly once the view is clear", () => {
    const camera = new FollowCamera();
    const feet = new Vector3();
    camera.snapBehind(feet, Math.PI);
    run(camera, feet, 1, (_o, _d, max) => Math.min(max, 2));

    const soon = run(camera, feet, 0.1);
    expect(soon.position.distanceTo(soon.target)).toBeLessThan(FOLLOW_CAMERA.defaultDistance - 1);
    const later = run(camera, feet, 3);
    expect(later.position.distanceTo(later.target)).toBeCloseTo(FOLLOW_CAMERA.defaultDistance, 1);
  });

  it("asks the world along its own line of sight, a margin beyond where it wants to be", () => {
    const camera = new FollowCamera();
    const feet = new Vector3(1, 0, 1);
    camera.snapBehind(feet, Math.PI);
    const calls: { origin: Vector3; direction: Vector3; max: number }[] = [];
    const out = pose();
    camera.update(feet, DT, (origin, direction, max) => {
      calls.push({ origin: origin.clone(), direction: direction.clone(), max });
      return max;
    }, out);

    expect(calls).toHaveLength(1);
    expect(calls[0]!.direction.length()).toBeCloseTo(1, 6);
    expect(calls[0]!.max).toBeCloseTo(FOLLOW_CAMERA.defaultDistance + FOLLOW_CAMERA.collisionMargin, 6);
    expect(calls[0]!.origin.y).toBeCloseTo(FOLLOW_CAMERA.pivotHeight, 3);
    const along = out.position.clone().sub(out.target).normalize();
    expect(along.dot(calls[0]!.direction)).toBeCloseTo(1, 5);
  });
});

describe("the view while running", () => {
  const { walkSpeed, runSpeed } = PLAYER_MOTOR;

  it("is the same standing and walking, and opens a little at a run", () => {
    expect(widening(0, walkSpeed, runSpeed)).toBe(0);
    expect(widening(walkSpeed, walkSpeed, runSpeed)).toBe(0);
    expect(widening(runSpeed, walkSpeed, runSpeed)).toBe(RUN_WIDENING);
    const between = widening((walkSpeed + runSpeed) / 2, walkSpeed, runSpeed);
    expect(between).toBeGreaterThan(0);
    expect(between).toBeLessThan(RUN_WIDENING);
    // A few degrees: enough to be felt at the edges of the picture, not enough to bend it.
    expect(RUN_WIDENING).toBeGreaterThan(2);
    expect(RUN_WIDENING).toBeLessThan(6);
  });
});
