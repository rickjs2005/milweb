import { describe, expect, it } from "vitest";
import { ARM, GUIDE, LIMITS, SIGHT_GAP, aim, between, eased, guideAt, posesOf, reach, within, type Joints } from "@/game/world/floors/lab/armPoses";
import { ARMS, HOLE, HOLE_LARGEST, PIT, RAIL, RING, SIGHT, armBase } from "@/game/world/floors/lab/plan";

const WHICH = ["placer", "checker"] as const;
const POSES = ["wait", "high", "hover", "seat", "clear", "back"] as const;

/** How far a point of the hall is from the pit's axis. */
const fromAxis = (p: readonly [number, number, number]) => Math.hypot(p[0] - PIT.x, p[2] - PIT.z);

describe("the two arms that calibrate the ring, as numbers", () => {
  it("stand outside the railing, one to each side of the copper's line, clear of each other", () => {
    const placer = armBase(ARMS.placer.angle);
    const checker = armBase(ARMS.checker.angle);
    for (const base of [placer, checker]) expect(Math.hypot(base.x - PIT.x, base.z - PIT.z) - ARMS.foot).toBeGreaterThan(PIT.rim + 0.01);
    expect(Math.sign(placer.z - PIT.z)).toBe(-Math.sign(checker.z - PIT.z));
    expect(placer.x).toBeCloseTo(checker.x, 9);
  });

  it.each(WHICH)("%s: every pose is inside the joints' limits, as it was asked for", (which) => {
    const poses = posesOf(which);
    for (const name of POSES) {
      const joints = poses[name];
      // Held inside the limits changes nothing: nothing was clamped on the way to it.
      expect(within(joints), name).toEqual(joints);
      expect(joints.yaw, name).toBeGreaterThanOrEqual(LIMITS.yaw[0]);
      expect(joints.yaw, name).toBeLessThanOrEqual(LIMITS.yaw[1]);
      expect(joints.shoulder, name).toBeGreaterThanOrEqual(LIMITS.shoulder[0]);
      expect(joints.shoulder, name).toBeLessThanOrEqual(LIMITS.shoulder[1]);
      expect(joints.elbow - joints.shoulder, name).toBeGreaterThanOrEqual(LIMITS.bend[0] - 1e-9);
      expect(joints.elbow - joints.shoulder, name).toBeLessThanOrEqual(LIMITS.bend[1] + 1e-9);
      expect(Math.abs(joints.wrist - joints.elbow), name).toBeLessThanOrEqual(LIMITS.flex[1] + 1e-9);
    }
  });

  it.each(WHICH)("%s: waiting, its fingertips are on the sight's line, a little off the sight", (which) => {
    const angle = ARMS[which].angle;
    const tip = reach(angle, posesOf(which).wait).tip;
    expect(tip[0]).toBeCloseTo(SIGHT.x, 6);
    expect(tip[1]).toBeCloseTo(SIGHT.y, 6);
    expect(Math.abs(tip[2] - SIGHT.z)).toBeCloseTo(SIGHT_GAP, 6);
    expect(Math.sign(tip[2] - SIGHT.z)).toBe(Math.sign(angle));
  });

  it("the placer seats the piece on a band of the coil nearest it, coming straight down on it", () => {
    const guide = guideAt();
    // On the ring's line, on the band at the end of the housing on the placer's side.
    expect(Math.hypot(guide.x - PIT.x, guide.z - PIT.z)).toBeCloseTo(RING.radius, 9);
    expect(guide.y).toBeGreaterThan(RING.y + RING.band);
    const poses = posesOf("placer");
    const seat = reach(ARMS.placer.angle, poses.seat);
    const hover = reach(ARMS.placer.angle, poses.hover);
    expect(seat.tip[0]).toBeCloseTo(guide.x, 6);
    expect(seat.tip[2]).toBeCloseTo(guide.z, 6);
    expect(seat.tip[1]).toBeCloseTo(guide.y + GUIDE.held, 6);
    // Straight down: the hand over the guide, the wrist over the fingertips.
    expect(poses.seat.wrist).toBeCloseTo(-Math.PI / 2, 9);
    expect(seat.wrist[0]).toBeCloseTo(seat.tip[0], 6);
    expect(seat.wrist[2]).toBeCloseTo(seat.tip[2], 6);
    expect(hover.tip[1] - seat.tip[1]).toBeCloseTo(0.8, 6);
  });

  it.each(WHICH)("%s: its lengths are rigid, whatever the pose and on the way between any two", (which) => {
    const angle = ARMS[which].angle;
    const poses = posesOf(which);
    const scratch: Joints = { ...poses.wait };
    const length = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    for (const from of POSES) {
      for (const to of POSES) {
        for (let step = 0; step <= 20; step += 1) {
          const at = reach(angle, between(poses[from], poses[to], eased(step / 20), scratch));
          expect(length(at.shoulder, at.elbow)).toBeCloseTo(ARM.upper, 9);
          expect(length(at.elbow, at.wrist)).toBeCloseTo(ARM.fore, 9);
          expect(length(at.wrist, at.tip)).toBeCloseTo(ARM.hand, 9);
        }
      }
    }
  });

  it.each(WHICH)("%s: drawn back, it is folded over its own base, outside the railing and outside the largest hole's light", (which) => {
    const angle = ARMS[which].angle;
    const at = reach(angle, posesOf(which).back);
    // The disc of the heaviest hole reaches eleven radii of its horizon from the sight.
    const disc = 11 * HOLE_LARGEST;
    for (const point of [at.wrist, at.tip]) {
      expect(fromAxis(point)).toBeGreaterThan(PIT.rim);
      expect(Math.hypot(point[0] - HOLE.x, point[1] - HOLE.y, point[2] - HOLE.z)).toBeGreaterThan(disc);
    }
    expect(at.elbow[1]).toBeLessThan(ARMS.top);
  });

  it.each(WHICH)("%s: on the way from the sight to drawn back, nothing of it goes through the railing or a coil", (which) => {
    const angle = ARMS[which].angle;
    const poses = posesOf(which);
    const scratch: Joints = { ...poses.wait };
    const legs: [Joints, Joints][] = [
      [poses.wait, poses.clear],
      [poses.clear, poses.back],
      [poses.back, poses.wait],
      [poses.high, poses.wait],
      [poses.hover, poses.seat],
      [poses.hover, poses.wait],
      [poses.seat, poses.back],
      [poses.back, poses.hover],
    ];
    for (const [from, to] of legs) {
      for (let step = 0; step <= 40; step += 1) {
        const at = reach(angle, between(from, to, eased(step / 40), scratch));
        // Along the forearm and the hand: over the railing's bar where they cross it, and over the coils inside it.
        for (const [a, b] of [[at.elbow, at.wrist], [at.wrist, at.tip]] as const) {
          for (let k = 0; k <= 10; k += 1) {
            const p: [number, number, number] = [a[0] + ((b[0] - a[0]) * k) / 10, a[1] + ((b[1] - a[1]) * k) / 10, a[2] + ((b[2] - a[2]) * k) / 10];
            const r = fromAxis(p);
            if (Math.abs(r - PIT.rim) < 0.25) expect(p[1], `railing, step ${step}`).toBeGreaterThan(RAIL.height + 0.2);
            // Only the fingers that seat the piece come down to a coil, and only over its guide.
            const seating = from === poses.hover && to === poses.seat;
            if (!seating && from !== poses.seat && Math.abs(r - RING.radius) < RING.band + 0.1) expect(p[1], `coil, step ${step}`).toBeGreaterThan(RING.y + RING.band + 0.12);
          }
        }
      }
    }
  });

  it("aims where it is told, with the hand at the pitch it is told", () => {
    const angle = ARMS.checker.angle;
    const target = { x: PIT.x + 0.4, y: 3.6, z: PIT.z + 2.9 };
    const joints = aim(angle, target, -0.3, 0.5);
    const at = reach(angle, joints);
    expect(at.tip[0]).toBeCloseTo(target.x, 6);
    expect(at.tip[1]).toBeCloseTo(target.y, 6);
    expect(at.tip[2]).toBeCloseTo(target.z, 6);
    expect(joints.wrist).toBeCloseTo(-0.3, 9);
    expect(joints.grip).toBe(0.5);
  });
});
