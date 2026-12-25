import { AnimationClip, PropertyBinding, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack, type KeyframeTrack, type Object3D } from "three";
import type { CharacterModelId, MadeGesture, StanceName } from "./contract";
import { middleJoint } from "./seat";

/**
 * Standing like somebody (24 Dec 2026, Rick's brief "Stephany Bernardi"). The files' standing clip has the weight
 * on both feet, the shoulders level and the two arms hanging alike: it breathes, and it looks like a figure put down.
 * What a person does while they stand is worked out here from the skeleton, once for each figure, as sitting down is
 * (seat.ts), and played as a cycle over the standing one.
 *
 * It is worked out the way a body does it. The weight goes on one leg: the hips move over it and tip, the other hip
 * lower; both feet stay where they stood, so each knee can only be in one place (two bones of known length between two
 * points), and the free one comes forward by itself. The spine bends back over the hips, so that the shoulders tip the
 * other way, and the neck keeps the face level. The arms are turned from the shoulder, never stretched, and never the
 * two alike. The standing clip's breathing goes on underneath: the pose is worked out at several moments of it.
 */

/** A direction in the figure's own terms: out to the side of the arm it is of, up, forward. */
type Way = readonly [out: number, up: number, forward: number];

/**
 * An arm, by the ways its two bones go; what the palm looks at; how the hand is bent from the forearm's line, and how
 * much further than in the standing clip its fingers close (radians, both towards the palm).
 */
interface ArmPose {
  readonly upper: Way;
  readonly fore: Way;
  readonly palm: Way;
  readonly bend?: number;
  readonly curl?: number;
}

interface Stance {
  /** The leg the weight is on: 1 is the left. */
  readonly on: 1 | -1;
  /** How far the hips go over it, to its side (metres), and how far they tip towards the other one (radians). */
  readonly shift: number;
  readonly tilt: number;
  /** How far the shoulders tip the other way (radians). */
  readonly counter: number;
  /** How far the trunk leans forward, from the hips up (radians). The face stays level: where it looks is the look's (CharacterAvatar). */
  readonly lean: number;
  /** How far the head is inclined to the free side (radians): somebody listening. */
  readonly incline: number;
  readonly left: ArmPose;
  readonly right: ArmPose;
}

/** The knee of the leg that carries the weight keeps this much of a bend (radians): a locked knee is a soldier's. */
const LOADED_KNEE = 0.15;
/** The free knee goes out to its side by this much of the way it goes forward. */
const FREE_KNEE_OUT = 0.22;
/** Of what the spine has to bend, twist or lean, the part each of its bones takes, from the waist up. */
export const SPINE = { Abdomen: 0.32, Torso: 0.36, Chest: 0.32 } as const;
/** Of the lean, the part that is the hips' own: somebody leaning over a desk bends at the hip first. */
const HIPS_LEAN = 0.35;
/** Of the turn that brings the palm where it is to look, the part the forearm takes; the wrist takes the rest. */
const FOREARM_SHARE = 0.6;
/** At how many moments of the standing cycle a pose is worked out: its breathing is slow. */
const MOMENTS = 6;

/** The ways of standing. `casting` is each visitor's own: on the screen where one is chosen, and nowhere else. */
export const POSES = {
  // Before somebody, nothing asked of her yet: one hand resting before the hip, the other hanging.
  ease: {
    on: 1, shift: 0.046, tilt: 0.075, counter: 0.05, lean: 0, incline: 0.02,
    left: { upper: [0.36, -0.92, -0.14], fore: [0.14, -0.94, 0.3], palm: [-0.8, 0, -0.6] },
    right: { upper: [0.4, -0.9, -0.04], fore: [-0.28, -0.74, 0.61], palm: [-0.55, -0.3, -0.78], bend: 0.08 },
  },
  // Listening: one forearm across the waist, its hand laid by the other wrist; the other arm loose, free to show.
  listen: {
    on: 1, shift: 0.042, tilt: 0.07, counter: 0.045, lean: 0.02, incline: 0.06,
    left: { upper: [0.3, -0.91, 0.28], fore: [-0.87, -0.345, 0.36], palm: [-0.35, -0.1, -0.93], bend: 0.3, curl: 0.35 },
    right: { upper: [0.454, -0.891, -0.026], fore: [-0.036, -0.886, 0.462], palm: [-0.9, 0, -0.42] },
  },
  // At the small screen: one forearm folded across the waist, and the elbow of the other resting by it, its hand ready.
  work: {
    on: -1, shift: 0.044, tilt: 0.07, counter: 0.045, lean: 0.15, incline: 0,
    left: { upper: [0.28, -0.93, 0.22], fore: [-0.28, 0.2, 0.94], palm: [-0.6, -0.78, 0.1], bend: 0.4, curl: 0.25 },
    right: { upper: [0.28, -0.9, 0.33], fore: [-0.922, -0.297, 0.248], palm: [-0.2, 0.5, -0.85], bend: 0.5, curl: 0.4 },
  },
} as const satisfies Readonly<Record<string, Stance>>;

export const CASTING: Readonly<Partial<Record<CharacterModelId, Stance>>> = {
  // Rafa: a hand in his pocket (the cloth takes the fingers in: there is no hole in it), the thumb out, at the waist; the other loose.
  "casual-man": {
    on: -1, shift: 0.05, tilt: 0.075, counter: 0.05, lean: 0, incline: 0.02,
    left: { upper: [0.48, -0.87, -0.1], fore: [-0.25, -0.92, 0.32], palm: [-0.55, -0.1, -0.83], bend: 0.25 },
    right: { upper: [0.24, -0.96, -0.14], fore: [0.02, -0.94, 0.34], palm: [-0.8, 0, -0.6] },
  },
  // Nina: a hand on the hip she stands on, the elbow out; the other hanging.
  "casual-woman": {
    on: 1, shift: 0.05, tilt: 0.085, counter: 0.055, lean: 0, incline: 0.03,
    left: { upper: [0.78, -0.47, -0.42], fore: [-0.42, -0.86, 0.29], palm: [-0.85, -0.2, -0.5], bend: -0.35 },
    right: { upper: [0.27, -0.95, -0.14], fore: [0.06, -0.94, 0.32], palm: [-0.8, 0, -0.6] },
  },
};

/* ---------------------------------------------------------------- the figure's bones */

const FINGERS = ["Index", "Middle", "Ring", "Pinky"] as const;

/*
 * Every bone's matrix is kept right as it goes along (whatever is moved brings its own children along at once), so what
 * follows reads them as they are. three.js's own readers work out the whole chain up to the scene each time they are
 * asked: a tenth of a second for the seven clips of one person, on the machine this is made on, against a few hundredths.
 */
const at = (bone: Object3D) => new Vector3().setFromMatrixPosition(bone.matrixWorld);
const SCALE = new Vector3();
const PLACE = new Vector3();
const facing = (bone: Object3D): Quaternion => {
  const turn = new Quaternion();
  bone.matrixWorld.decompose(PLACE, turn, SCALE);
  return turn;
};

/** Turns a bone in the world by `turn`, whatever its parent is doing, and brings its children along. */
function turnInWorld(bone: Object3D, turn: Quaternion): void {
  const parent = bone.parent ? facing(bone.parent) : new Quaternion();
  bone.quaternion.copy(parent.invert().multiply(turn).multiply(facing(bone)));
  bone.updateMatrixWorld(true);
}

/** Turns a bone so that the line from it to `end` (one of its descendants) points along `towards`. */
function aim(bone: Object3D, end: Object3D, towards: Vector3): void {
  turnInWorld(bone, new Quaternion().setFromUnitVectors(at(end).sub(at(bone)).normalize(), towards.clone().normalize()));
}

interface ArmBones {
  readonly side: 1 | -1;
  readonly shoulder: Object3D;
  readonly upper: Object3D;
  readonly fore: Object3D;
  readonly wrist: Object3D;
  /** The way the hand goes is to the middle finger's knuckle; the way across it, from the little finger's to the index's. */
  readonly middle: Object3D;
  readonly index: Object3D;
  readonly pinky: Object3D;
  readonly tip: Object3D;
  /** The two joints of each finger that close it, and every joint of the hand that can be moved. */
  readonly fingers: readonly (readonly [Object3D, Object3D])[];
  readonly digits: readonly Object3D[];
}

interface Rig {
  readonly figure: Object3D;
  readonly pelvis: Object3D;
  readonly spine: readonly { readonly bone: Object3D; readonly share: number }[];
  readonly neck: Object3D;
  readonly head: Object3D;
  readonly legs: readonly { readonly side: 1 | -1; readonly thigh: Object3D; readonly shin: Object3D; readonly foot: Object3D }[];
  readonly arms: Readonly<Record<"left" | "right", ArmBones>>;
  /** The figure's own directions in the world: to its left, up, forward. */
  readonly left: Vector3;
  readonly up: Vector3;
  readonly forward: Vector3;
}

/** The bones a pose needs, by the names three.js gives them; null for a skeleton of another library. */
function rigOf(figure: Object3D): Rig | null {
  let missing = false;
  const bone = (name: string): Object3D => {
    const found = figure.getObjectByName(name);
    if (!found) missing = true;
    return found ?? figure;
  };
  const arm = (mark: "L" | "R"): ArmBones => ({
    side: mark === "L" ? 1 : -1,
    shoulder: bone(`Shoulder${mark}`),
    upper: bone(`UpperArm${mark}`),
    fore: bone(`LowerArm${mark}`),
    wrist: bone(`Wrist${mark}`),
    // (The first joint of every finger is in one and the same place in these files: the hand's own shape begins at the second.)
    middle: bone(`Middle2${mark}`),
    index: bone(`Index2${mark}`),
    pinky: bone(`Pinky2${mark}`),
    tip: bone(`Index4${mark}`),
    fingers: FINGERS.map((finger) => [bone(`${finger}2${mark}`), bone(`${finger}3${mark}`)] as const),
    digits: [...FINGERS.flatMap((finger) => [2, 3, 4].map((joint) => bone(`${finger}${joint}${mark}`))), ...[1, 2, 3].map((joint) => bone(`Thumb${joint}${mark}`))],
  });
  const leg = (mark: "L" | "R") => ({ side: mark === "L" ? 1 : -1, thigh: bone(`UpperLeg${mark}`), shin: bone(`LowerLeg${mark}`), foot: bone(`Foot${mark}`) }) as const;
  figure.updateWorldMatrix(true, true);
  const way = (axis: 0 | 1 | 2) => new Vector3().setFromMatrixColumn(figure.matrixWorld, axis).normalize();
  const rig: Rig = {
    figure,
    pelvis: bone("Body"),
    spine: Object.entries(SPINE).map(([name, share]) => ({ bone: bone(name), share })),
    neck: bone("Neck"),
    head: bone("Head"),
    legs: [leg("L"), leg("R")],
    arms: { left: arm("L"), right: arm("R") },
    left: way(0),
    up: way(1),
    forward: way(2),
  };
  return missing ? null : rig;
}

/** How every bone of the figure is now, to be put back: @returns what puts it back. */
function keep(figure: Object3D): () => void {
  const was = new Map<Object3D, { readonly turn: Quaternion; readonly place: Vector3 }>();
  figure.traverse((bone) => was.set(bone, { turn: bone.quaternion.clone(), place: bone.position.clone() }));
  return () => {
    for (const [bone, { turn, place }] of was) {
      bone.quaternion.copy(turn);
      bone.position.copy(place);
    }
    figure.updateWorldMatrix(true, true);
  };
}

/** @returns what puts the figure as a clip has it at a moment: every bone the clip moves, whatever has been done to it since. */
function striker(figure: Object3D, clip: AnimationClip): (time: number) => void {
  const parts = clip.tracks.flatMap((track) => {
    const { nodeName, propertyName } = PropertyBinding.parseTrackName(track.name);
    const bone = figure.getObjectByName(nodeName);
    return bone ? [{ bone, propertyName, values: track.InterpolantFactoryMethodLinear() }] : [];
  });
  return (time) => {
    for (const { bone, propertyName, values } of parts) {
      const value = values.evaluate(time) as ArrayLike<number>;
      if (propertyName === "quaternion") bone.quaternion.set(value[0]!, value[1]!, value[2]!, value[3]!).normalize();
      else if (propertyName === "position") bone.position.set(value[0]!, value[1]!, value[2]!);
    }
    figure.updateMatrixWorld(true);
  };
}

const turned = (axis: Vector3, angle: number) => new Quaternion().setFromAxisAngle(axis, angle);

/** A direction given in the figure's terms, for one of its sides, in the world. */
const along = (rig: Rig, side: 1 | -1, [out, up, forward]: Way): Vector3 =>
  new Vector3().addScaledVector(rig.left, out * side).addScaledVector(rig.up, up).addScaledVector(rig.forward, forward).normalize();

/** What the palm of a hand looks at, and the way the hand goes, in the world. */
function handNow(arm: ArmBones): { readonly palm: Vector3; readonly line: Vector3 } {
  const line = at(arm.middle).sub(at(arm.wrist)).normalize();
  const palm = line.clone().cross(at(arm.index).sub(at(arm.pinky))).multiplyScalar(arm.side).normalize();
  return { palm, line };
}

/** The hand bent at the wrist, towards its palm, and its fingers closed, each at two joints (radians). */
function bendHand(arm: ArmBones, bend: number, curl = 0): void {
  const { palm, line } = handNow(arm);
  const across = line.cross(palm).normalize();
  turnInWorld(arm.wrist, turned(across, bend));
  if (curl) for (const finger of arm.fingers) for (const joint of finger) turnInWorld(joint, turned(across, curl));
}

/** The palm to where it is to look: a turn about the forearm's own line, shared between the forearm and the wrist. */
function turnPalm(rig: Rig, arm: ArmBones, towards: Way): void {
  const line = at(arm.wrist).sub(at(arm.fore)).normalize();
  const flat = (v: Vector3) => v.addScaledVector(line, -v.dot(line)).normalize();
  const now = flat(handNow(arm).palm);
  const wanted = flat(along(rig, arm.side, towards));
  const angle = Math.atan2(now.clone().cross(wanted).dot(line), now.dot(wanted));
  turnInWorld(arm.fore, turned(line, angle * FOREARM_SHARE));
  turnInWorld(arm.wrist, turned(line, angle * (1 - FOREARM_SHARE)));
}

/** Puts an arm in a pose: its two bones along their ways, the hand going on from the forearm, the palm turned to what it looks at. */
function poseArm(rig: Rig, arm: ArmBones, pose: ArmPose): void {
  aim(arm.upper, arm.fore, along(rig, arm.side, pose.upper));
  aim(arm.fore, arm.wrist, along(rig, arm.side, pose.fore));
  turnPalm(rig, arm, pose.palm);
  bendHand(arm, pose.bend ?? 0, pose.curl);
}

type LegBones = Rig["legs"][number];

/** A leg as the standing clip has it: its joints, its two lengths, and the way its knee bends (the free one a little out to its side). */
function legNow(rig: Rig, leg: LegBones, free: boolean) {
  const [hip, knee, foot] = [at(leg.thigh), at(leg.shin), at(leg.foot)];
  const line = foot.clone().sub(hip).normalize();
  const pole = knee.clone().sub(hip);
  pole.addScaledVector(line, -pole.dot(line)).normalize();
  if (free) pole.addScaledVector(rig.left, leg.side * FREE_KNEE_OUT).normalize();
  return { shinLine: foot.clone().sub(knee).normalize(), foot, thigh: hip.distanceTo(knee), shin: knee.distanceTo(foot), pole };
}

/** A leg between a hip and a foot that are both where they are to be: the knee where its two lengths put it. */
function poseLeg(leg: LegBones, was: ReturnType<typeof legNow>, foot: Vector3 = was.foot): void {
  const hip = at(leg.thigh);
  const knee = middleJoint(hip, foot, was.thigh, was.shin, was.pole);
  // The shin hangs on the thigh, and the foot on neither (it is where the clip has it): the shin's own line is turned to end there.
  const before = at(leg.shin).sub(hip).normalize();
  const turn = new Quaternion().setFromUnitVectors(before, knee.sub(hip).normalize());
  turnInWorld(leg.thigh, turn);
  turnInWorld(leg.shin, new Quaternion().setFromUnitVectors(was.shinLine.clone().applyQuaternion(turn), foot.clone().sub(at(leg.shin)).normalize()));
}

/** A bone moved by so much of the world. */
function move(bone: Object3D, by: Vector3): void {
  const place = at(bone).add(by);
  bone.parent?.worldToLocal(place);
  bone.position.copy(place);
  bone.updateMatrixWorld(true);
}

/* ---------------------------------------------------------------- a stance */

/** One turn after another, as one: a bone is moved once, and what hangs on it follows once. */
const both = (first: Quaternion, then: Quaternion) => then.multiply(first);

/**
 * The hips over one leg, and the legs under them. The feet do not move. `drop` is how far the hips come down for it, as
 * the first moment of the cycle found; null to find it. @returns it
 */
function poseHips(rig: Rig, stance: Stance, drop: number | null): number {
  const { pelvis } = rig;
  const { on, shift, tilt, lean } = stance;
  const legs = rig.legs.map((leg) => ({ leg, was: legNow(rig, leg, leg.side !== on) }));
  // The side the weight is on is the higher one; and a lean begins at the hips.
  const turn = both(turned(rig.forward, on * tilt), turned(rig.left, lean * HIPS_LEAN));
  const over = new Vector3().addScaledVector(rig.left, on * shift);
  let down = drop;
  if (down === null) {
    // They come down until the leg that carries the weight has the bend it is to have.
    const { leg, was } = legs.find((one) => one.leg.side === on)!;
    const reach = Math.sqrt(was.thigh ** 2 + was.shin ** 2 + 2 * was.thigh * was.shin * Math.cos(LOADED_KNEE));
    const apart = at(leg.thigh).sub(at(pelvis)).applyQuaternion(turn).add(at(pelvis)).add(over).sub(was.foot);
    const high = apart.dot(rig.up);
    down = high - Math.sqrt(Math.max(0, reach ** 2 - (apart.lengthSq() - high ** 2)));
  }
  move(pelvis, over.addScaledVector(rig.up, -down));
  turnInWorld(pelvis, turn);
  for (const { leg, was } of legs) poseLeg(leg, was);
  return down;
}

/** The spine back over the hips: the shoulders tipped the other way, the trunk leaning, and the face as level as it was. */
function poseSpine(rig: Rig, stance: Stance): void {
  const { on, tilt, counter, lean, incline } = stance;
  for (const { bone, share } of rig.spine) turnInWorld(bone, both(turned(rig.forward, -on * (tilt + counter) * share), turned(rig.left, lean * (1 - HIPS_LEAN) * share)));
  // What the trunk has done to the neck and the head is undone, a third in the one and the rest in the other.
  for (const [bone, share] of [[rig.neck, 0.35], [rig.head, 0.65]] as const) turnInWorld(bone, both(turned(rig.forward, on * (counter + incline) * share), turned(rig.left, -lean * share)));
}

/** Turns one after another, each the short way round from the last: what lies between two of them is then what lies between the poses. */
function nearest(values: number[]): number[] {
  for (let i = 4; i < values.length; i += 4) {
    let dot = 0;
    for (let k = 0; k < 4; k += 1) dot += values[i + k]! * values[i + k - 4]!;
    if (dot < 0) for (let k = 0; k < 4; k += 1) values[i + k] = -values[i + k]!;
  }
  return values;
}

/** The standing cycle with a pose in it; null for a figure that has not got the bones. */
function stand(figure: Object3D, idle: AnimationClip, name: StanceName, stance: Stance): AnimationClip | null {
  const rig = rigOf(figure);
  if (!rig) return null;
  const { pelvis, head } = rig;
  const restore = keep(figure);
  const strike = striker(figure, idle);
  // How the trunk and the arms are held is worked out at the first moment. They are held so all through, and go with the
  // breath of what carries them; the hips, the legs under them and the head are worked out again at every moment of it.
  strike(0);
  const [headWas, still] = [head.quaternion.clone(), [...rig.spine.map(({ bone }) => bone), rig.neck, ...[rig.arms.left, rig.arms.right].flatMap((arm) => [arm.upper, arm.fore, arm.wrist, ...arm.fingers.flat()])]];
  const drop = poseHips(rig, stance, null);
  poseSpine(rig, stance);
  poseArm(rig, rig.arms.left, stance.left);
  poseArm(rig, rig.arms.right, stance.right);
  const held = still.map((bone) => new QuaternionKeyframeTrack(`${bone.name}.quaternion`, [0], bone.quaternion.toArray()));
  const levelled = head.quaternion.clone().multiply(headWas.invert());

  const breathing = [pelvis, head, ...rig.legs.flatMap((leg) => [leg.thigh, leg.shin])];
  const [times, turns, places] = [[] as number[], breathing.map(() => [] as number[]), [] as number[]];
  for (let moment = 0; moment <= MOMENTS; moment += 1) {
    times.push((idle.duration * moment) / MOMENTS);
    if (moment === MOMENTS) {
      // The last moment is the first again: the cycle closes on itself.
      for (const values of turns) values.push(...values.slice(0, 4));
      places.push(...places.slice(0, 3));
      break;
    }
    if (moment > 0) {
      strike(times[moment]!);
      poseHips(rig, stance, drop);
      head.quaternion.premultiply(levelled);
    }
    breathing.forEach((bone, index) => turns[index]!.push(...bone.quaternion.toArray()));
    places.push(...pelvis.position.toArray());
  }
  restore();
  const tracks: KeyframeTrack[] = [
    ...held,
    ...breathing.map((bone, index) => new QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, nearest(turns[index]!))),
    new VectorKeyframeTrack(`${pelvis.name}.position`, times, places),
  ];
  const made = new Set(tracks.map((track) => track.name));
  return new AnimationClip(name, idle.duration, [...idle.tracks.filter((track) => !made.has(track.name)).map((track) => track.clone()), ...tracks]);
}

export const easeStance = (figure: Object3D, idle: AnimationClip): AnimationClip | null => stand(figure, idle, "ease", POSES.ease);
export const listenStance = (figure: Object3D, idle: AnimationClip): AnimationClip | null => stand(figure, idle, "listen", POSES.listen);
export const workStance = (figure: Object3D, idle: AnimationClip): AnimationClip | null => stand(figure, idle, "work", POSES.work);

/** How far the trunk leans in a way of standing (radians): the head tips on it. */
export const leanOf = (name: StanceName): number => (name === "casting" ? 0 : POSES[name].lean);

/** How somebody the visitor can be stands while they are being chosen; null for a figure that is nobody's to choose. */
export function castingStance(figure: Object3D, idle: AnimationClip, model: CharacterModelId): AnimationClip | null {
  const stance = CASTING[model];
  return stance ? stand(figure, idle, "casting", stance) : null;
}

/* ---------------------------------------------------------------- what the hands do */

/**
 * The gestures made here, each over the pose of a clip (the way she stands when she makes it). A gesture has no way in and
 * no way out of its own: whoever plays it brings the arm from wherever it is, over `blend` seconds, and takes it back.
 */
export const GESTURES = {
  /**
   * A hand to the screen, down on it from `above` (metres) in `lower` seconds, small movements of the wrist (when, and how
   * long each; how far off it in between, radians), and back; the trunk leaning to it a little more and the shoulder coming forward.
   */
  touch: { seconds: 1.6, blend: 0.42, above: 0.1, lower: 0.46, taps: [0.54, 0.78, 1.02], tap: 0.12, lift: 0.17, lean: 0.11, shoulder: 0.38 },
  /** A wave with the elbow by the body: twice to and fro. */
  wave: { seconds: 1.3, blend: 0.36, swing: 0.16, period: 0.44, from: 0.24 },
  /** An open hand held out to one side, the palm up, for something to be looked at. */
  indicate: { seconds: 3.1, blend: 0.5, open: 0.55 },
} as const;

/** The nearest to straight an elbow comes, reaching for something (radians): an arm at its whole length is a pole. */
const LEAST_BEND = 0.45;
/** A fingertip is this far past its last joint (of the hand's length to it). */
const FINGERTIP = 0.12;
/** How many moments of a movement are worked out in a second: so many for one that is quick, and half of them for an arm that opens. */
const PER_SECOND = 20;
const moments = (from: number, to: number, rate = PER_SECOND): number[] => {
  const count = Math.max(1, Math.round((to - from) * rate));
  return Array.from({ length: count + 1 }, (_, moment) => from + ((to - from) * moment) / count);
};

const WAVING: ArmPose = { upper: [0.34, -0.92, 0.16], fore: [0.2, 0.92, 0.33], palm: [-0.1, 0.1, 1], bend: -0.06 };
const OFFERED: ArmPose = { upper: [0.42, -0.87, 0.26], fore: [0.84, 0.2, 0.5], palm: [-0.3, 0.94, 0.14], bend: -0.16, curl: -0.1 };
const OFFERING: ArmPose = { ...OFFERED, upper: [0.32, -0.92, 0.22], fore: [0.62, 0.06, 0.78], bend: 0.1, curl: 0.22 };

/** The angle to one side (radians, from straight ahead) that the open hand is held out at: what is asked of it is counted from there (CharacterAvatar.aimHand). */
export const OFFERED_AT = Math.atan2(OFFERED.fore[0], OFFERED.fore[2]);

/** Turns a spine about the body's upright, each bone its part: the shoulders round to something, over hips that stay. */
export function twist(spine: readonly { readonly bone: Object3D; readonly share: number }[], up: Vector3, angle: number): void {
  for (const { bone, share } of spine) turnInWorld(bone, turned(up, angle * share));
}

/**
 * A clip of what `pose` does to some bones, at each of some moments. It is done over the pose a clip begins with and
 * whatever `first` does to it, once. The first of the bones carries all the others.
 */
function act(rig: Rig, base: AnimationClip, name: MadeGesture, times: readonly number[], bones: readonly Object3D[], first: () => void, pose: (time: number) => void): AnimationClip {
  const restore = keep(rig.figure);
  striker(rig.figure, base)(0);
  first();
  const held = bones.map((bone) => bone.quaternion.clone());
  const values = bones.map(() => [] as number[]);
  for (const time of times) {
    bones.forEach((bone, index) => bone.quaternion.copy(held[index]!));
    bones[0]!.updateMatrixWorld(true);
    pose(time);
    bones.forEach((bone, index) => values[index]!.push(...bone.quaternion.toArray()));
  }
  restore();
  return new AnimationClip(name, times.at(-1)!, bones.map((bone, index) => new QuaternionKeyframeTrack(`${bone.name}.quaternion`, [...times], nearest(values[index]!))));
}
const nothing = () => {};

const ease = (value: number) => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};
const between = (a: ArmPose, b: ArmPose, t: number): ArmPose => {
  const way = (p: Way, q: Way): Way => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const number = (p = 0, q = 0) => p + (q - p) * t;
  return { upper: way(a.upper, b.upper), fore: way(a.fore, b.fore), palm: way(a.palm, b.palm), bend: number(a.bend, b.bend), curl: number(a.curl, b.curl) };
};
const armBones = (arm: ArmBones): readonly Object3D[] => [arm.upper, arm.fore, arm.wrist, ...arm.digits];

/** An open hand held out to one side (1 is the figure's left), over the way it stands in `base`. */
export function offerGesture(figure: Object3D, base: AnimationClip, side: 1 | -1): AnimationClip | null {
  const rig = rigOf(figure);
  if (!rig) return null;
  const arm = side > 0 ? rig.arms.left : rig.arms.right;
  const { seconds, open } = GESTURES.indicate;
  // It is held in the middle: only its two ends are worked out.
  const times = [...moments(0, open, PER_SECOND / 2), ...moments(seconds - open, seconds, PER_SECOND / 2)];
  return act(rig, base, side > 0 ? "indicateLeft" : "indicateRight", times, armBones(arm), nothing, (time) =>
    poseArm(rig, arm, between(OFFERING, OFFERED, ease(time / open) * (1 - ease((time - (seconds - open)) / open)))),
  );
}

/** A small wave of the right hand. */
export function waveGesture(figure: Object3D, base: AnimationClip): AnimationClip | null {
  const rig = rigOf(figure);
  if (!rig) return null;
  const arm = rig.arms.right;
  const { seconds, swing, period, from } = GESTURES.wave;
  return act(rig, base, "wave", moments(0, seconds), armBones(arm), () => poseArm(rig, arm, WAVING), (time) => {
    // The forearm goes to and fro from the elbow, and the hand a little after it.
    const phase = (moment: number) => Math.sin((Math.max(0, moment - from) / period) * Math.PI * 2);
    turnInWorld(arm.fore, turned(rig.forward, arm.side * swing * phase(time)));
    turnInWorld(arm.wrist, turned(rig.forward, arm.side * swing * 0.7 * phase(time - 0.05)));
  });
}

/** A point in a figure's own terms, in metres from the ground between its feet: to its left, up, forward. */
export type Spot = readonly [left: number, up: number, forward: number];

/** What a hand is asked to touch: where, and how the shoulders are turned to it while it does (radians, to the left; the look's: CharacterAvatar). */
export interface Touch {
  readonly at: Spot;
  readonly shoulders: number;
}

/**
 * A hand to a screen, over the way she stands in `base`: she leans to it a little more, the shoulder comes forward, and the
 * arm goes as far as it goes. `short` is how far from it the finger stays (metres): 0 when the arm is long enough. It is
 * never stretched to it, nor straightened.
 */
export function touchGesture(figure: Object3D, base: AnimationClip, ground: Vector3, touch: Touch): { readonly clip: AnimationClip; readonly short: number } | null {
  const rig = rigOf(figure);
  if (!rig) return null;
  const arm = rig.arms.left;
  const { seconds, taps, tap, lift, lean, shoulder, above, lower } = GESTURES.touch;
  const [left, up, forward] = touch.at;
  const target = ground.clone().addScaledVector(rig.left, left).addScaledVector(rig.up, up).addScaledVector(rig.forward, forward);
  const spine = rig.spine.map(({ bone }) => bone);
  const chain = [arm.upper, arm.fore, arm.wrist];
  let short = 0;
  let [over, on]: [Quaternion[], Quaternion[]] = [[], []];
  const reach = () => {
    for (const { bone, share } of rig.spine) turnInWorld(bone, turned(rig.left, lean * share));
    const leaning = spine.map((bone) => bone.quaternion.clone());
    twist(rig.spine, rig.up, touch.shoulders);
    turnInWorld(arm.shoulder, turned(rig.up, -arm.side * shoulder));
    pointFinger(arm);
    // It comes down on the screen from over it, and goes back the same way: the edge of the desk is under it.
    reachFor(rig, arm, target.clone().addScaledVector(rig.up, above));
    over = chain.map((bone) => bone.quaternion.clone());
    short = reachFor(rig, arm, target);
    on = chain.map((bone) => bone.quaternion.clone());
    // The turn of the shoulders is not the gesture's to keep: it is the look's, and is added again when the clip is played.
    spine.forEach((bone, index) => bone.quaternion.copy(leaning[index]!));
    spine[0]!.updateMatrixWorld(true);
  };
  const clip = act(rig, base, "touch", moments(0, seconds), [...spine, arm.shoulder, ...armBones(arm)], reach, (time) => {
    const there = ease(time / lower) * ease((seconds - 0.06 - time) / lower);
    chain.forEach((bone, index) => bone.quaternion.slerpQuaternions(over[index]!, on[index]!, there));
    arm.upper.updateMatrixWorld(true);
    // Off the screen between one touch and the next: the wrist, and nothing else.
    const down = taps.reduce((most, moment) => Math.max(most, Math.cos(Math.min(1, Math.abs(time - moment) / tap) * (Math.PI / 2)) ** 2), 0);
    bendHand(arm, -lift * (1 - down));
  });
  return { clip, short };
}

/** The hand of somebody pointing: the index finger out, the others closed. */
function pointFinger(arm: ArmBones): void {
  const { palm, line } = handNow(arm);
  const across = line.cross(palm).normalize();
  arm.fingers.forEach((finger, index) => finger.forEach((joint) => turnInWorld(joint, turned(across, index === 0 ? -0.12 : 0.55))));
}

/** The index finger to a point, the palm down. @returns how far from it the finger stays (metres) */
function reachFor(rig: Rig, arm: ArmBones, target: Vector3): number {
  const shoulder = at(arm.upper);
  const [upper, fore] = [shoulder.distanceTo(at(arm.fore)), at(arm.fore).distanceTo(at(arm.wrist))];
  const longest = Math.sqrt(upper ** 2 + fore ** 2 + 2 * upper * fore * Math.cos(LEAST_BEND));
  const pole = along(rig, arm.side, [0.55, -1, -0.1]);
  const finger = () => at(arm.tip).lerp(at(arm.wrist), -FINGERTIP);
  // The hand hangs on the forearm, and where its finger is depends on how both are turned: a few rounds put it there, each
  // half of the way that is left (the whole of it would overshoot: the hand is as long as the forearm that carries it).
  const wrist = target.clone().addScaledVector(target.clone().sub(shoulder).normalize(), -finger().distanceTo(at(arm.wrist)));
  for (let round = 0; round < 12; round += 1) {
    const reach = wrist.clone().sub(shoulder);
    if (reach.length() > longest) wrist.copy(shoulder).addScaledVector(reach.normalize(), longest);
    const elbow = middleJoint(shoulder, wrist, upper, fore, pole);
    aim(arm.upper, arm.fore, elbow.clone().sub(shoulder));
    aim(arm.fore, arm.wrist, wrist.clone().sub(at(arm.fore)));
    turnPalm(rig, arm, [-0.25, -1, 0.1]);
    wrist.addScaledVector(target.clone().sub(finger()), 0.55);
  }
  return finger().distanceTo(target);
}

/* ---------------------------------------------------------------- turning on the spot */

/** Turning where one stands: the feet go up in turn, and the weight goes from one to the other (seconds, metres, radians). */
export const STEPS = { seconds: 0.86, lift: 0.045, toe: 0.32, sway: 0.026, drop: 0.012 } as const;

/** The cycle of the legs while the body turns on the spot. It moves nothing over the hips: the way she stands goes on above them. */
export function stepsOnTheSpot(figure: Object3D, idle: AnimationClip): AnimationClip | null {
  const rig = rigOf(figure);
  if (!rig) return null;
  const restore = keep(figure);
  const strike = striker(figure, idle);
  const { seconds, lift, toe, sway, drop } = STEPS;
  const bones = [rig.pelvis, ...rig.legs.flatMap((leg) => [leg.thigh, leg.shin, leg.foot])];
  const placed = [rig.pelvis, ...rig.legs.map((leg) => leg.foot)];
  const [turns, places] = [bones.map(() => [] as number[]), placed.map(() => [] as number[])];
  const times = moments(0, seconds, PER_SECOND / 1.5);
  for (const time of times) {
    strike(0);
    const phase = (time / seconds) * Math.PI * 2;
    const legs = rig.legs.map((leg) => ({ leg, was: legNow(rig, leg, false) }));
    // The left foot is up in the first half of it, the right in the second; the hips are over the other one.
    move(rig.pelvis, new Vector3().addScaledVector(rig.left, -sway * Math.sin(phase)).addScaledVector(rig.up, -drop));
    for (const { leg, was } of legs) {
      const up = Math.max(0, leg.side * Math.sin(phase)) ** 2;
      move(leg.foot, new Vector3().addScaledVector(rig.up, lift * up));
      turnInWorld(leg.foot, turned(rig.left, toe * up));
      poseLeg(leg, was, at(leg.foot));
    }
    bones.forEach((bone, index) => turns[index]!.push(...bone.quaternion.toArray()));
    placed.forEach((bone, index) => places[index]!.push(...bone.position.toArray()));
  }
  restore();
  return new AnimationClip("steps", seconds, [
    ...bones.map((bone, index) => new QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, nearest(turns[index]!))),
    ...placed.map((bone, index) => new VectorKeyframeTrack(`${bone.name}.position`, times, places[index]!)),
  ]);
}
