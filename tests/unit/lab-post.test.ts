import { beforeEach, describe, expect, it } from "vitest";
import { compose, MARGINS } from "@/game/camera/compose";
import { FOLLOW_CAMERA } from "@/game/camera/follow";
import { verticalFov } from "@/game/camera/framing";
import { readReviewSeat, reviewSeat } from "@/game/camera/seatView";
import { Crew, forgetGreetings, holesOf, navigationOf } from "@/game/staff/crew";
import { distanceToSegment, PASSING } from "@/game/staff/navigation";
import { routineOf } from "@/game/staff/routines";
import { project } from "@/game/world/floors/lab/galleryView";
import { holeView, inHolePicture } from "@/game/world/floors/lab/holeView";
import { ARMS, armBase, CORE_STAND, coreVolume, GALLERY_SIDE, PIT, POST, POST_STAND, walkable } from "@/game/world/floors/lab/plan";
import { HQ } from "@/game/world/layout";
import { floorById, ROOM } from "@/game/world/places";

/**
 * The command post at the pit's railing, and the hall about it (20 Dec 2026): where the visitor
 * stands to type the line, the picture the camera makes on reaching it, who of the floor keeps
 * out of the exercise's picture, and how they walk round the two arms' bases and each other.
 */

const lab = floorById("lab");
const STEP = 1 / 30;

describe("the place at the command post", () => {
  it("is beside the post, on the floor, a step from where the key is offered", () => {
    expect(walkable(POST_STAND.x, POST_STAND.z, 0.2)).toBe(true);
    // Not on the post, nor in front of its screen: the screen is seen past the visitor.
    expect(Math.abs(POST_STAND.z - POST.z)).toBeGreaterThan(POST.width / 2 + 0.25);
    // To the picture's left of it, as in the reference: +z is the left of whoever comes from the lifts.
    expect(POST_STAND.z).toBeGreaterThan(POST.z);
    expect(Math.hypot(POST_STAND.x - PIT.x, POST_STAND.z - PIT.z)).toBeGreaterThan(PIT.rim + 0.3);
    expect(Math.hypot(POST_STAND.x - CORE_STAND.x, POST_STAND.z - CORE_STAND.z)).toBeLessThan(1.2);
  });

  it("faces the middle of the pit, where the sight is", () => {
    const ahead = { x: Math.sin(POST_STAND.heading), z: Math.cos(POST_STAND.heading) };
    const toPit = { x: PIT.x - POST_STAND.x, z: PIT.z - POST_STAND.z };
    const far = Math.hypot(toPit.x, toPit.z);
    expect((ahead.x * toPit.x + ahead.z * toPit.z) / far).toBeCloseTo(1, 9);
  });
});

describe("the picture made on reaching the post", () => {
  const pitches = [0.24, 0.2, 0.14, 0.09] as const;
  const foot = 0.2;

  for (const [name, width, height] of [["1908 × 872", 1908, 872], ["1440 × 810", 1440, 810], ["1366 × 768", 1366, 768]] as const) {
    it(`holds the machine whole with the visitor's feet over the key's hint, at ${name}`, () => {
      const aspect = width / height;
      const volume = coreVolume(aspect);
      const feet = { x: CORE_STAND.x, z: CORE_STAND.z };
      const made = compose(volume, { feet, yaw: Math.PI / 2, distance: FOLLOW_CAMERA.defaultDistance, aspect, fov: 46, pivot: FOLLOW_CAMERA.pivotHeight, centre: true, foot, pitches });
      expect(made.whole).toBe(true);
      expect(pitches).toContain(made.pitch);
      // The camera as the follow camera will put it.
      const back = made.distance * Math.cos(made.pitch);
      const eye: [number, number, number] = [feet.x + Math.sin(made.yaw) * back, FOLLOW_CAMERA.pivotHeight + made.distance * Math.sin(made.pitch), feet.z + Math.cos(made.yaw) * back];
      const pitch = Math.atan2(FOLLOW_CAMERA.pivotHeight + made.lift - eye[1], back);
      const tanHalf = Math.tan((verticalFov(46, aspect) * Math.PI) / 360);
      const see = (point: [number, number, number]) => project(point, eye, -made.yaw, pitch, tanHalf, aspect);
      // Behind the visitor, on the line from the pit's middle through them.
      expect(eye[0]).toBeGreaterThan(feet.x);
      expect(Math.abs(eye[2] - PIT.z)).toBeLessThan(0.05);
      // The feet over the hint; the head under the picture's middle band, the sight over it.
      expect(see([feet.x, 0, feet.z]).v).toBeGreaterThanOrEqual(foot - 0.005);
      // The two bases, with the picture's margin; the arms' joints as they wait, under its top.
      for (const arm of [ARMS.placer, ARMS.checker]) {
        const base = armBase(arm.angle);
        const out = Math.sign(base.z - PIT.z) * ARMS.foot;
        const edge = see([base.x, 0, base.z + out]);
        expect(edge.u).toBeGreaterThan(MARGINS.side - 0.01);
        expect(edge.u).toBeLessThan(1 - MARGINS.side + 0.01);
        expect(see([base.x, ARMS.rest, base.z]).v).toBeLessThan(1 - MARGINS.top + 0.005);
      }
    });
  }

  it("takes the usual margin and the usual pitches when none are given", () => {
    const ask = { feet: { x: 9.4, z: -6.3 }, yaw: Math.PI / 2, distance: FOLLOW_CAMERA.defaultDistance, aspect: 16 / 9, fov: 46, pivot: FOLLOW_CAMERA.pivotHeight, centre: true as const };
    const usual = compose(coreVolume(), ask);
    const given = compose(coreVolume(), { ...ask, foot: MARGINS.foot });
    expect(given).toEqual(usual);
  });
});

describe("the exercise's picture, kept clear of the floor's people", () => {
  const view = holeView(16 / 9, lab.y, 0)!;
  const eye = { x: view.position[0], z: view.position[2] };

  it("is what lies between its camera and the pit, about the copper's line", () => {
    // Where the visitor stands, the post, the line of sight to the pit.
    expect(inHolePicture(eye, CORE_STAND.x, CORE_STAND.z)).toBe(true);
    expect(inHolePicture(eye, POST_STAND.x, POST_STAND.z)).toBe(true);
    expect(inHolePicture(eye, (eye.x + POST.x) / 2, PIT.z)).toBe(true);
    // Right by the camera, to either side of it.
    expect(inHolePicture(eye, eye.x - 0.6, eye.z + 1.2)).toBe(true);
    expect(inHolePicture(eye, eye.x - 0.6, eye.z - 1.2)).toBe(true);
  });

  it("leaves the rest of the hall to them: the gallery, the far side of the pit, behind the camera", () => {
    for (const side of GALLERY_SIDE) expect(inHolePicture(eye, side.x, side.z)).toBe(false);
    expect(inHolePicture(eye, PIT.x - PIT.rim - 2, PIT.z)).toBe(false);
    expect(inHolePicture(eye, eye.x + 2.5, eye.z)).toBe(false);
    // The two arms' bases are the machine's, and the walks behind them the floor's.
    for (const arm of [ARMS.placer, ARMS.checker]) {
      const base = armBase(arm.angle);
      expect(inHolePicture(eye, base.x, base.z + Math.sign(base.z - PIT.z) * 1.6)).toBe(false);
    }
  });

  it("has nobody of the floor standing in it a while after the exercise is opened", () => {
    const clear = (x: number, z: number) => inHolePicture(eye, x, z);
    const visitor = { x: POST_STAND.x, y: lab.y, z: POST_STAND.z };
    for (const seed of [3, 7, 11, 19]) {
      forgetGreetings();
      const crew = new Crew("lab", { canSit: () => true, seed });
      for (let time = 0; time < 40 + seed * 9; time += STEP) crew.update(STEP, null, null as never, false);
      crew.keepClear(clear);
      let standing = 0;
      for (let time = 0; time < 60; time += STEP) {
        crew.update(STEP, visitor, null as never, true);
        if (time > 16) for (const brain of crew.brains) if (brain.speed === 0 && clear(brain.where.x, brain.where.z)) standing += 1;
      }
      expect(standing, `seed ${seed}`).toBe(0);
      crew.keepClear(null);
    }
  });
});

describe("the ways of the floor's people round the machine", () => {
  beforeEach(() => forgetGreetings());

  it("have the two bases on their map, as round things beside the pit", () => {
    const holes = holesOf("lab");
    expect(holes).toHaveLength(3);
    expect(holes[0]).toEqual({ x: PIT.x, z: PIT.z, radius: PIT.rim });
    for (const arm of [ARMS.placer, ARMS.checker]) {
      const base = armBase(arm.angle);
      expect(holes.some((hole) => hole.x === base.x && hole.z === base.z && hole.radius === ARMS.foot)).toBe(true);
    }
    // No other floor has any.
    expect(holesOf("projects")).toEqual([]);
  });

  it("go round the pit by either side without touching a base, the post or the railing", () => {
    const navigation = navigationOf("lab");
    const routine = routineOf("lab");
    for (const point of routine.waypoints) expect(navigation.standable(point), `${point.x}, ${point.z}`).toBe(true);
    const east = { x: 5.2, z: -8.55 };
    const west = { x: -10.9, z: -7.3 };
    const north = navigation.route(east, west)!;
    expect(north).not.toBeNull();
    const walked = [east, ...north];
    for (let i = 1; i < walked.length; i += 1) {
      const a = walked[i - 1]!;
      const b = walked[i]!;
      expect(distanceToSegment({ x: PIT.x, z: PIT.z }, a, b)).toBeGreaterThan(PIT.rim + 0.2);
      for (const arm of [ARMS.placer, ARMS.checker]) expect(distanceToSegment(armBase(arm.angle), a, b)).toBeGreaterThan(ARMS.foot + 0.2);
      expect(distanceToSegment({ x: POST.x, z: POST.z }, a, b)).toBeGreaterThan(0.5);
    }
    // And by the south: from the gallery's end to the lifts' side of the pit.
    const south = navigation.route({ x: -7.6, z: -13.7 }, { x: 4.9, z: -11.3 })!;
    const round = [{ x: -7.6, z: -13.7 }, ...south];
    for (let i = 1; i < round.length; i += 1) {
      for (const arm of [ARMS.placer, ARMS.checker]) expect(distanceToSegment(armBase(arm.angle), round[i - 1]!, round[i]!)).toBeGreaterThan(ARMS.foot + 0.2);
    }
  });

  it("pass a colleague who stands at the railing, where there is a way that does", () => {
    const navigation = navigationOf("lab");
    const station = routineOf("lab").spots.find((spot) => spot.id === "station")!;
    const from = { x: 1, z: -1.2 };
    const to = GALLERY_SIDE[0]!;
    const nearest = (way: readonly { x: number; z: number }[]) => {
      const walked = [from, ...way];
      let least = Infinity;
      for (let i = 1; i < walked.length; i += 1) least = Math.min(least, distanceToSegment(station, walked[i - 1]!, walked[i]!));
      return least;
    };
    // As if nobody were there, the shortest way brushes the station; told of who stands at it, it does not.
    const plain = navigation.route(from, to)!;
    const round = navigation.route(from, to, [station])!;
    expect(nearest(plain)).toBeLessThan(PASSING);
    expect(nearest(round)).toBeGreaterThanOrEqual(PASSING);
    // Somebody at either end is not gone round: they are left, or come to.
    expect(navigation.route(from, to, [{ x: from.x + 0.4, z: from.z }])).toEqual(plain);
    expect(navigation.route(from, to, [{ x: to.x + 0.3, z: to.z + 0.3 }])).toEqual(plain);
    // And where no way keeps clear of them, the way is the one there is.
    const boxed = [station, { x: -1.5, z: -1.1 }, { x: -8.6, z: -1.9 }, { x: 2.4, z: -13.7 }, { x: -7.6, z: -13.7 }, { x: -2.6, z: -14.7 }];
    expect(navigation.route(from, to, boxed)).not.toBeNull();
  });

  it("do not set out to meet each other across a picture that is kept clear", () => {
    // A picture nobody is in: only that one is kept matters.
    const nowhere = (x: number) => x > 100;
    for (const seed of [3, 7]) {
      const kept = new Crew("lab", { canSit: () => true, seed });
      kept.keepClear(nowhere);
      let met = 0;
      for (let time = 0; time < 240; time += STEP) {
        kept.update(STEP, null, null as never, false);
        if (kept.brains.some((brain) => brain.meeting !== null)) met += 1;
      }
      expect(met, `seed ${seed}`).toBe(0);
      // Left alone, the same people do meet in that time.
      forgetGreetings();
      const free = new Crew("lab", { canSit: () => true, seed });
      let together = 0;
      for (let time = 0; time < 240; time += STEP) {
        free.update(STEP, null, null as never, false);
        if (free.brains.some((brain) => brain.meeting !== null)) together += 1;
      }
      expect(together, `seed ${seed}`).toBeGreaterThan(0);
    }
  });
});

describe("the camera put somewhere to check the picture (the address's #look=)", () => {
  beforeEach(() => readReviewSeat(""));

  it("is seven numbers: where it stands, what it looks at, its lens", () => {
    readReviewSeat("#look=1.5,2,-8.55,-2.6,0.45,-8.55,38");
    expect(reviewSeat.view).toEqual({ position: [1.5, 2, -8.55], target: [-2.6, 0.45, -8.55], fov: 38, exact: true });
    // Among other things in the fragment.
    readReviewSeat("#andar=lab&look=0,12,0,0,0,-1,60");
    expect(reviewSeat.view?.position).toEqual([0, 12, 0]);
  });

  it("is nothing for anything else, and gone when it is taken out of the address", () => {
    readReviewSeat("#look=1,2,3,4,5,6,40");
    expect(reviewSeat.view).not.toBeNull();
    for (const hash of ["", "#", "#look=", "#look=1,2,3", "#look=1,2,3,4,5,6,7,8", "#look=a,b,c,d,e,f,g", "#lookout=1,2,3,4,5,6,40", "#look=1,2,3,4,5,6,"]) {
      readReviewSeat("#look=1,2,3,4,5,6,40");
      readReviewSeat(hash);
      expect(reviewSeat.view, hash).toBeNull();
    }
  });

  it("keeps its lens between a telescope's and a fisheye's", () => {
    readReviewSeat("#look=0,1,0,0,1,-1,1");
    expect(reviewSeat.view?.fov).toBe(5);
    readReviewSeat("#look=0,1,0,0,1,-1,170");
    expect(reviewSeat.view?.fov).toBe(120);
  });

  it("stays in the hall's coordinates: what it is given is what the camera gets", () => {
    readReviewSeat(`#look=${HQ.lifts.wallX - 1},${lab.y + 2},${ROOM.back + 1},${PIT.x},${lab.y},${PIT.z},48`);
    expect(reviewSeat.view?.target).toEqual([PIT.x, lab.y, PIT.z]);
  });
});
