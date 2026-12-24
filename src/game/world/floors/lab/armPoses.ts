import type { ShapeId } from "./neural/plan";
import { ARMS, HOLE, PIT, RING, armBase } from "./plan";

/**
 * The two arms as numbers (no drawing here: lab/Arms.ts draws them, tests walk their paths).
 *
 * An arm is a chain: a base fixed to the floor, a turntable that turns on it, a shoulder, the
 * main segment, an elbow, the forearm, a wrist, and two fingers opposite each other. Every axis
 * goes through the middle of its bearing and every length is rigid: a pose is five angles, and
 * going from one pose to another is going from five angles to five others — never a stretch.
 */
export const ARM_BUILT = {
  /** The top of the steel base over the floor: the turntable turns on it. */
  plinth: 0.52,
  /** The shoulder's axis from the turntable's foot: ahead of it and over it. */
  shoulder: { forward: 0.22, up: 1.02 },
  /** Shoulder to elbow, elbow to wrist, wrist to the fingertips. */
  upper: 2.9,
  fore: 2.1,
  hand: 0.78,
  /** Where the fingers turn, along the hand and off its line; and how far each opens (radians). */
  knuckle: { along: 0.36, off: 0.07 },
  spread: 0.5,
} as const;

/**
 * How big the arms stand in the hall against the drawing they were modelled at (`ARM_BUILT`, the
 * numbers lab/armModel.ts builds with): the whole of each is that much smaller, base and all —
 * a size it is built at, never one it is brought to as it moves.
 */
export const ARM_SIZE = 0.84;

/** The same lengths as they stand in the hall: what the poses are worked out with. */
export const ARM = {
  plinth: ARM_BUILT.plinth * ARM_SIZE,
  shoulder: { forward: ARM_BUILT.shoulder.forward * ARM_SIZE, up: ARM_BUILT.shoulder.up * ARM_SIZE },
  upper: ARM_BUILT.upper * ARM_SIZE,
  fore: ARM_BUILT.fore * ARM_SIZE,
  hand: ARM_BUILT.hand * ARM_SIZE,
  knuckle: { along: ARM_BUILT.knuckle.along * ARM_SIZE, off: ARM_BUILT.knuckle.off * ARM_SIZE },
  spread: ARM_BUILT.spread,
} as const;

/**
 * A pose. `yaw` turns the turntable away from facing the pit's middle; `shoulder`, `elbow` and
 * `wrist` are how far over the horizontal the main segment, the forearm and the hand point, in
 * the upright plane the arm works in; `grip` is how open the fingers are (0 shut, 1 wide).
 */
export interface Joints {
  yaw: number;
  shoulder: number;
  elbow: number;
  wrist: number;
  grip: number;
}

/** How far each joint goes: the turntable, the shoulder, the elbow's bend (forearm against main segment) and the wrist's (hand against forearm). */
export const LIMITS = {
  yaw: [-1.25, 1.25],
  shoulder: [0.45, 1.95],
  bend: [-2.9, -0.15],
  flex: [-1.9, 1.9],
} as const;

const clamp = (value: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, value));

/** The same pose, held inside the joints' limits. */
export function within(joints: Joints, out: Joints = { ...joints }): Joints {
  out.yaw = clamp(joints.yaw, LIMITS.yaw);
  out.shoulder = clamp(joints.shoulder, LIMITS.shoulder);
  out.elbow = out.shoulder + clamp(joints.elbow - out.shoulder, LIMITS.bend);
  out.wrist = out.elbow + clamp(joints.wrist - out.elbow, LIMITS.flex);
  out.grip = Math.min(1, Math.max(0, joints.grip));
  return out;
}

/** Part of the way from one pose to another, angle by angle (`k` from 0 to 1, already eased), inside the limits. */
export function between(from: Joints, to: Joints, k: number, out: Joints): Joints {
  out.yaw = from.yaw + (to.yaw - from.yaw) * k;
  out.shoulder = from.shoulder + (to.shoulder - from.shoulder) * k;
  out.elbow = from.elbow + (to.elbow - from.elbow) * k;
  out.wrist = from.wrist + (to.wrist - from.wrist) * k;
  out.grip = from.grip + (to.grip - from.grip) * k;
  return within(out, out);
}

/** How a move goes: slow away, slow in (the fifth-order ease: no jerk at either end). */
export function eased(k: number): number {
  const t = Math.min(1, Math.max(0, k));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

type Point = [number, number, number];

/** Where an arm's joints are in the hall (y over the floor), and which way it faces on the plan. */
export interface Reach {
  heading: number;
  shoulder: Point;
  elbow: Point;
  wrist: Point;
  tip: Point;
}

export function emptyReach(): Reach {
  return { heading: 0, shoulder: [0, 0, 0], elbow: [0, 0, 0], wrist: [0, 0, 0], tip: [0, 0, 0] };
}

/** The joints of the arm that stands at `angle` round the pit, in a pose. */
export function reach(angle: number, joints: Joints, out: Reach = emptyReach()): Reach {
  const base = armBase(angle);
  const heading = angle + Math.PI + joints.yaw;
  const fx = Math.cos(heading);
  const fz = Math.sin(heading);
  let u = ARM.shoulder.forward;
  let v = ARM.plinth + ARM.shoulder.up;
  const set = (point: Point) => {
    point[0] = base.x + fx * u;
    point[1] = v;
    point[2] = base.z + fz * u;
  };
  out.heading = heading;
  set(out.shoulder);
  u += ARM.upper * Math.cos(joints.shoulder);
  v += ARM.upper * Math.sin(joints.shoulder);
  set(out.elbow);
  u += ARM.fore * Math.cos(joints.elbow);
  v += ARM.fore * Math.sin(joints.elbow);
  set(out.wrist);
  u += ARM.hand * Math.cos(joints.wrist);
  v += ARM.hand * Math.sin(joints.wrist);
  set(out.tip);
  return out;
}

/**
 * The pose that puts the fingertips of the arm at `angle` on a point of the hall, the hand
 * pointing `pitch` over the horizontal: the turntable turns to it, and shoulder and elbow are
 * the one way two rigid lengths reach it with the elbow up.
 */
export function aim(angle: number, tip: { x: number; y: number; z: number }, pitch: number, grip: number): Joints {
  const base = armBase(angle);
  const dx = tip.x - base.x;
  const dz = tip.z - base.z;
  const yaw = Math.atan2(Math.sin(Math.atan2(dz, dx) - angle - Math.PI), Math.cos(Math.atan2(dz, dx) - angle - Math.PI));
  let u = Math.hypot(dx, dz) - ARM.hand * Math.cos(pitch) - ARM.shoulder.forward;
  let v = tip.y - ARM.hand * Math.sin(pitch) - (ARM.plinth + ARM.shoulder.up);
  const far = Math.hypot(u, v) || 1e-6;
  const d = Math.min(ARM.upper + ARM.fore - 0.02, Math.max(Math.abs(ARM.upper - ARM.fore) + 0.02, far));
  u *= d / far;
  v *= d / far;
  const lift = Math.acos(Math.min(1, Math.max(-1, (ARM.upper * ARM.upper + d * d - ARM.fore * ARM.fore) / (2 * ARM.upper * d))));
  const shoulder = Math.atan2(v, u) + lift;
  const elbow = Math.atan2(v - ARM.upper * Math.sin(shoulder), u - ARM.upper * Math.cos(shoulder));
  return within({ yaw, shoulder, elbow, wrist: pitch, grip });
}

/**
 * How far from the sight each arm's fingertips wait, either side of it, on the line the beam crosses:
 * clear of the core's round and of everything of it that moves (neural/plan.ts, WIDEST).
 */
export const SIGHT_GAP = 3.62;

/**
 * The guide the calibration piece is seated in: on the steel band at the end of a coil, the one
 * nearest the arm that places it. `angle` is where round the pit; the piece is `height` tall and
 * the fingers hold it `held` over its foot.
 */
export const GUIDE = { angle: -(69 * Math.PI) / 180, lift: 0.035, height: 0.2, held: 0.12 } as const;

/** The top of the guide, in the hall. */
export function guideAt(): { x: number; y: number; z: number } {
  return { x: PIT.x + Math.cos(GUIDE.angle) * RING.radius, y: RING.y + RING.band + GUIDE.lift, z: PIT.z + Math.sin(GUIDE.angle) * RING.radius };
}

/** The poses of an arm (the brief's four, and the steps of the calibration between them). */
export interface Poses {
  /** Waiting: the fingertips on the sight's line, a little off the sight, the beam between the two arms. */
  wait: Joints;
  /** Where the arm that holds the sight comes down from as the visitor arrives. */
  high: Joints;
  /** Over the guide with the piece, and on it. */
  hover: Joints;
  seat: Joints;
  /** Clearance: the wrist up and back, the fingers wide — the first of the two steps away from the pit. */
  clear: Joints;
  /** Drawn back: folded over its own base, outside the railing and outside the light of the largest hole. */
  back: Joints;
}

/**
 * How the two arms wait on each shape of the core: how far from the sight either side of it, how high
 * the fingertips of each are over it (the checker's is on the visitor's left, the placer's on their
 * right), how the hand points and how open its fingers are. A thing that leans is held at its two
 * ends; one that is narrow is held nearer. All of them clear of the core's round where it has one.
 */
export const ATTEND: Readonly<Record<ShapeId, { readonly gap: number; readonly left: number; readonly right: number; readonly pitch: number; readonly grip: number }>> = {
  brain: { gap: SIGHT_GAP, left: 0.2, right: 0.2, pitch: -0.24, grip: 0.35 },
  dna: { gap: SIGHT_GAP, left: -0.75, right: 0.85, pitch: -0.12, grip: 0.55 },
  galaxy: { gap: SIGHT_GAP, left: 0, right: 0.3, pitch: 0.02, grip: 0.8 },
  house: { gap: SIGHT_GAP, left: -0.35, right: -0.1, pitch: -0.3, grip: 0.2 },
  genesis: { gap: 2.7, left: 0.55, right: 0.55, pitch: -0.3, grip: 0.7 },
};

/** The pose an arm waits on a shape in. */
export function attending(which: "placer" | "checker", shape: ShapeId): Joints {
  const angle = ARMS[which].angle;
  const side = Math.sign(angle) || 1;
  const { gap, left, right, pitch, grip } = ATTEND[shape];
  return aim(angle, { x: HOLE.x, y: HOLE.y + (which === "checker" ? left : right), z: HOLE.z + side * gap }, pitch, grip);
}

export function posesOf(which: "placer" | "checker"): Poses {
  const angle = ARMS[which].angle;
  const side = Math.sign(angle) || 1;
  const guide = guideAt();
  // The guide is on the placer's side of the hall; the other arm's is its mirror, never used.
  const gz = PIT.z + (guide.z - PIT.z) * (which === "placer" ? 1 : -1);
  const out = { x: PIT.x + Math.cos(angle) * 4.5, y: 4.9, z: PIT.z + Math.sin(angle) * 4.5 };
  return {
    wait: aim(angle, { x: HOLE.x, y: HOLE.y, z: HOLE.z + side * SIGHT_GAP }, -0.24, 0.35),
    high: aim(angle, { x: HOLE.x + 0.35, y: HOLE.y + 1.05, z: HOLE.z + side * (SIGHT_GAP + 0.55) }, -0.08, 0.7),
    hover: aim(angle, { x: guide.x, y: guide.y + GUIDE.held + 0.8, z: gz }, -Math.PI / 2, 0),
    seat: aim(angle, { x: guide.x, y: guide.y + GUIDE.held, z: gz }, -Math.PI / 2, 0),
    clear: aim(angle, out, 0.5, 1),
    back: within({ yaw: 0, shoulder: 1.64, elbow: -1.152, wrist: -1.745, grip: 0.6 }),
  };
}
