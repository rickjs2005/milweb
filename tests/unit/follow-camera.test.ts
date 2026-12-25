import { PerspectiveCamera, Vector3 } from "three";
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
import { openingLeft, PLAZA_PITCH, plazaOpening } from "@/game/camera/arrival";
import { verticalFov } from "@/game/camera/framing";
import { FOLLOW_FOV } from "@/game/camera/rig";
import { SPAWN } from "@/game/camera/shots";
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

describe("the picture play begins with", () => {
  const START = new Vector3(...SPAWN);
  const begin = (aspect: number) => {
    const camera = new FollowCamera();
    camera.snapBehind(START, Math.PI);
    camera.pitch = PLAZA_PITCH;
    camera.open(plazaOpening(aspect));
    camera.settle();
    return camera;
  };
  /** Where a point lands in the picture, from its left and from its top (0 to 1). */
  const lands = ({ position, target }: { position: Vector3; target: Vector3 }, aspect: number, point: readonly [number, number, number]) => {
    const lens = new PerspectiveCamera(verticalFov(FOLLOW_FOV, aspect), aspect, 0.1, 500);
    lens.position.copy(position);
    lens.lookAt(target);
    lens.updateMatrixWorld();
    const at = new Vector3(...point).project(lens);
    return [(at.x + 1) / 2, (1 - at.y) / 2] as const;
  };
  const { slab, wing, arch, sign, monogram, podium, signWall } = HQ;

  it("has the building whole on a wide screen: both peaks, the name, the monogram and the door, the visitor's head under it", () => {
    for (const [width, height] of [[1440, 900], [1920, 870], [1280, 720], [1366, 768]] as const) {
      const aspect = width / height;
      const picture = run(begin(aspect), START, 0.02);
      const inside = (point: readonly [number, number, number], label: string) => {
        const [x, y] = lands(picture, aspect, point);
        expect(x, `${width}x${height} ${label} x`).toBeGreaterThan(0.005);
        expect(x, `${width}x${height} ${label} x`).toBeLessThan(0.995);
        expect(y, `${width}x${height} ${label} y`).toBeGreaterThan(0.02);
        expect(y, `${width}x${height} ${label} y`).toBeLessThan(0.98);
      };
      inside([wing.apexX, wing.apexY, wing.eaveZ], "wing");
      inside([slab.summitX, slab.summitY, slab.frontZ], "slab");
      inside([arch.apexX, arch.outerApexY, arch.frontZ], "arch");
      inside([sign.left, sign.centerY, podium.frontZ], "name");
      inside([monogram.centerX + monogram.width / 2, monogram.centerY + monogram.height / 2, slab.frontZ], "monogram");
      const [, threshold] = lands(picture, aspect, [0, podium.height, 0]);
      const [, head] = lands(picture, aspect, [0, 1.8, SPAWN[2]]);
      const [, feet] = lands(picture, aspect, [0, 0, SPAWN[2]]);
      expect(head, `${width}x${height}`).toBeGreaterThan(threshold);
      expect(feet, `${width}x${height}`).toBeLessThan(1);
      expect(signWall.top).toBeGreaterThan(sign.centerY);
    }
  });

  it("on an upright screen has the opening of the arch from side to side, and the visitor no smaller for the rest of it", () => {
    const aspect = 390 / 844;
    const picture = run(begin(aspect), START, 0.02);
    const [left] = lands(picture, aspect, [arch.left.innerX, podium.height, 0]);
    const [right] = lands(picture, aspect, [arch.right.innerX, podium.height, 0]);
    expect(left).toBeGreaterThan(-0.12);
    expect(right).toBeLessThan(1.12);
    const tall = lands(picture, aspect, [0, 0, SPAWN[2]])[1] - lands(picture, aspect, [0, 1.8, SPAWN[2]])[1];
    expect(tall).toBeGreaterThan(0.1);
  });

  it("comes up behind the visitor by as much as they walk, with no jump, and never goes away from them again", () => {
    const camera = begin(1.6);
    let distance = Infinity;
    for (let walked = 0; walked <= 19; walked += 0.03) {
      camera.open(camera.opened && openingLeft(walked) > 0 ? plazaOpening(1.6) : null, openingLeft(walked));
      const { position, target } = run(camera, new Vector3(0, 0, SPAWN[2] - walked), DT);
      expect(position.distanceTo(target)).toBeGreaterThan(1);
      expect(camera.reach).toBeLessThanOrEqual(distance + 1e-9);
      if (distance !== Infinity) expect(distance - camera.reach).toBeLessThan(0.06);
      distance = camera.reach;
    }
    expect(camera.opened).toBe(false);
    expect(camera.reach).toBe(FOLLOW_CAMERA.defaultDistance);
    expect(camera.height).toBeCloseTo(PLAZA_PITCH, 6);
  });

  it("is the visitor's from the first move of the mouse: its height does not jump, and is not taken back", () => {
    const camera = begin(1.6);
    const before = camera.height;
    camera.orbit(0, 0);
    expect(camera.height).toBe(before);
    camera.orbit(40, 30);
    expect(camera.height).toBeCloseTo(before + 30 * FOLLOW_CAMERA.sensitivity, 6);
    const theirs = camera.height;
    for (let walked = 0; walked < 12; walked += 0.05) {
      camera.open(plazaOpening(1.6), openingLeft(walked));
      run(camera, new Vector3(0, 0, SPAWN[2] - walked), DT);
    }
    expect(camera.height).toBeCloseTo(theirs, 6);
    // Asked nearer, it comes, over a moment: no cut.
    const wheel = begin(1.6);
    wheel.zoom(-1);
    const from = wheel.reach;
    run(wheel, START, DT);
    expect(from - wheel.reach).toBeLessThan(0.6);
    run(wheel, START, 4);
    expect(wheel.opened).toBe(false);
    expect(wheel.reach).toBeLessThan(FOLLOW_CAMERA.defaultDistance);
  });
});
