import {
  AnimationClip,
  AnimationMixer,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
  type KeyframeTrack,
  type Object3D,
} from "three";

/**
 * Sitting down. The characters' files carry no sitting clip (they are a library's fighters and
 * walkers), so the seated pose is worked out from the skeleton itself, once for each figure, and
 * given to the mixer as a clip like any other.
 *
 * It is worked out the way a body does it. The feet stay where they stand. The hips go back and
 * down until they are over the seat; with the hip and the foot both fixed, the knee can only be
 * in one place (two bones of known length between two points), and that is where it is put: the
 * thigh and the shin are turned to pass through it, and are never stretched. The hands are laid
 * on the thighs the same way — shoulder and hand fixed, the elbow where the arm's two lengths
 * put it. The trunk leans back a little. Nothing else is touched: the chest, the neck, the head
 * and the fingers go on with the standing clip's breathing, which is why the seated clip is
 * that clip with a dozen tracks replaced.
 */
export interface SeatFit {
  /** How high the top of the seat is over the floor the feet stand on, in metres. */
  readonly seat: number;
  /** How far behind the standing feet the hips come to rest, in metres. */
  readonly back: number;
}

/** The bones the pose moves, by the names three.js gives them (it drops the dots of "UpperLeg.L"). */
const PELVIS = "Body";
const TRUNK = "Hips";
const SIDES = [
  { thigh: "UpperLegL", shin: "LowerLegL", foot: "FootL", upperArm: "UpperArmL", forearm: "LowerArmL", wrist: "WristL", out: 1 },
  { thigh: "UpperLegR", shin: "LowerLegR", foot: "FootR", upperArm: "UpperArmR", forearm: "LowerArmR", wrist: "WristR", out: -1 },
] as const;

/** The hip joint rides this far over the seat's top: half a thigh's thickness (metres). */
const HIP_OVER_SEAT = 0.085;
/** How far the trunk leans back (radians): hardly — somebody listening sits up. */
const RECLINE = 0.06;
/** Each foot comes this far out to its side as the knees part (metres). */
const FEET_APART = 0.035;
/**
 * Where a wrist rests over its thigh: this far along the thigh from the hip (a fraction of its
 * length — these figures' arms are short, and reach no further), this far over the bone and
 * this far out to the side (metres).
 */
const HAND_ON_THIGH = { along: 0.32, over: 0.11, out: 0.025 };

const MathClamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Where the middle joint of two bones is, when their two ends are fixed: `a` long from `from`,
 * `b` long to `to`, bent towards `pole`. Ends further apart than the bones reach are treated
 * as just within reach: the limb is then straight, and never longer than it is.
 */
export function middleJoint(from: Vector3, to: Vector3, a: number, b: number, pole: Vector3, into = new Vector3()): Vector3 {
  const along = new Vector3().subVectors(to, from);
  const apart = MathClamp(along.length(), Math.abs(a - b) + 1e-4, a + b - 1e-4);
  along.normalize();
  // From `from`, the joint is `near` along the line and `off` out of it.
  const near = (a * a - b * b + apart * apart) / (2 * apart);
  const off = Math.sqrt(Math.max(0, a * a - near * near));
  const bend = new Vector3().copy(pole).addScaledVector(along, -pole.dot(along));
  if (bend.lengthSq() < 1e-10) bend.set(0, 1, 0).addScaledVector(along, -along.y);
  bend.normalize();
  return into.copy(from).addScaledVector(along, near).addScaledVector(bend, off);
}

const worldPosition = (bone: Object3D) => bone.getWorldPosition(new Vector3());
const worldQuaternion = (bone: Object3D) => bone.getWorldQuaternion(new Quaternion());

/** Turns a bone in the world by `turn`, whatever its parent is doing, and brings its children along. */
export function turnInWorld(bone: Object3D, turn: Quaternion): void {
  const parent = bone.parent ? worldQuaternion(bone.parent) : new Quaternion();
  const world = worldQuaternion(bone).premultiply(turn);
  bone.quaternion.copy(parent.invert().multiply(world));
  bone.updateMatrixWorld(true);
}

/** Puts a bone's origin at a point of the world. */
function placeInWorld(bone: Object3D, at: Vector3): void {
  const local = at.clone();
  bone.parent?.worldToLocal(local);
  bone.position.copy(local);
  bone.updateMatrixWorld(true);
}

/** Turns a bone so that the line from it to `end` (one of its descendants) points along `towards`. */
export function aim(bone: Object3D, end: Object3D, towards: Vector3): void {
  const now = worldPosition(end).sub(worldPosition(bone)).normalize();
  turnInWorld(bone, new Quaternion().setFromUnitVectors(now, towards.clone().normalize()));
}

export interface SeatedPose {
  /** The standing clip with the seated pose in it: plays as a cycle, breathing and all. */
  readonly clip: AnimationClip;
  /** Where things ended up, in the world, for whoever wants to check the pose: metres. */
  readonly measured: {
    readonly hips: Vector3;
    readonly knees: readonly [Vector3, Vector3];
    readonly feet: readonly [Vector3, Vector3];
    readonly hands: readonly [Vector3, Vector3];
    /** Length of each thigh and shin, standing and seated: the same, or the pose is wrong. */
    readonly limbs: readonly { readonly standing: number; readonly seated: number }[];
    /** Where the hips and the feet were while the figure stood (as its standing clip begins). */
    readonly stood: { readonly hips: Vector3; readonly feet: readonly [Vector3, Vector3] };
  };
}

/**
 * Works out the seated pose of a figure and returns it as a clip. `figure` is the model as it
 * stands in the scene (its world matrix says which way it faces and how big it is); `ground` is
 * the point of the world its feet are on.
 *
 * @returns null when the figure has not got the bones this needs (another library's skeleton)
 */
export function seatedPose(figure: Object3D, idle: AnimationClip, ground: Vector3, fit: SeatFit): SeatedPose | null {
  const bone = (name: string) => figure.getObjectByName(name) ?? null;
  const pelvis = bone(PELVIS);
  const trunk = bone(TRUNK);
  const sides = SIDES.map((side) => ({
    out: side.out,
    thigh: bone(side.thigh),
    shin: bone(side.shin),
    foot: bone(side.foot),
    upperArm: bone(side.upperArm),
    forearm: bone(side.forearm),
    wrist: bone(side.wrist),
  }));
  if (!pelvis || !trunk || sides.some((side) => !side.thigh || !side.shin || !side.foot || !side.upperArm || !side.forearm || !side.wrist)) {
    return null;
  }

  // Stand the figure as its standing clip begins: that is the pose the seated one is made from.
  const mixer = new AnimationMixer(figure);
  mixer.clipAction(idle).play();
  mixer.setTime(0);
  figure.updateWorldMatrix(true, true);

  // The figure's own directions, in the world.
  const left = new Vector3().setFromMatrixColumn(figure.matrixWorld, 0).normalize();
  const up = new Vector3().setFromMatrixColumn(figure.matrixWorld, 1).normalize();
  const forward = new Vector3().setFromMatrixColumn(figure.matrixWorld, 2).normalize();

  const standing = sides.map((side) => {
    const hip = worldPosition(side.thigh!);
    const knee = worldPosition(side.shin!);
    const foot = worldPosition(side.foot!);
    return { hip, knee, foot, thigh: hip.distanceTo(knee), shin: knee.distanceTo(foot) };
  });

  // The hips: back, and down to the seat.
  const middle = new Vector3().addVectors(standing[0]!.hip, standing[1]!.hip).multiplyScalar(0.5);
  const drop = fit.seat + HIP_OVER_SEAT - middle.clone().sub(ground).dot(up);
  const shift = new Vector3().addScaledVector(up, drop).addScaledVector(forward, -fit.back);
  placeInWorld(pelvis, worldPosition(pelvis).add(shift));

  // The trunk leans back: about the figure's left, up turning away from forward.
  turnInWorld(trunk, new Quaternion().setFromAxisAngle(left, -RECLINE));

  // The legs: feet where they stood, a little apart; knees where the two lengths put them.
  const kneePole = new Vector3().copy(up).addScaledVector(forward, 0.6);
  const knees: Vector3[] = [];
  const feet: Vector3[] = [];
  sides.forEach((side, index) => {
    const was = standing[index]!;
    const hip = worldPosition(side.thigh!);
    const foot = was.foot.clone().addScaledVector(left, side.out * FEET_APART);
    const knee = middleJoint(hip, foot, was.thigh, was.shin, new Vector3().copy(kneePole).addScaledVector(left, side.out * 0.08));
    aim(side.thigh!, side.shin!, knee.clone().sub(hip));
    // The foot is not the shin's child in this skeleton: it is put where the shin ends, and the
    // shin is turned to point at it.
    placeInWorld(side.foot!, foot);
    const from = worldPosition(side.shin!);
    const pointing = was.foot.clone().sub(was.knee).normalize();
    // The shin's own line: it pointed at the foot while standing; turn it by what the foot has moved round the knee.
    turnInWorld(side.shin!, new Quaternion().setFromUnitVectors(pointing.applyQuaternion(shinTurn(side.thigh!, was)), foot.clone().sub(from).normalize()));
    knees.push(from);
    feet.push(foot);
  });

  // The hands, on the thighs: shoulder and hand fixed, the elbow back and out.
  const hands: Vector3[] = [];
  sides.forEach((side, index) => {
    const shoulder = worldPosition(side.upperArm!);
    const elbowNow = worldPosition(side.forearm!);
    const wristNow = worldPosition(side.wrist!);
    const upper = shoulder.distanceTo(elbowNow);
    const fore = elbowNow.distanceTo(wristNow);
    const hip = worldPosition(side.thigh!);
    const rest = hip
      .clone()
      .lerp(knees[index]!, HAND_ON_THIGH.along)
      .addScaledVector(up, HAND_ON_THIGH.over)
      .addScaledVector(left, side.out * HAND_ON_THIGH.out);
    const elbowPole = new Vector3().addScaledVector(forward, -1).addScaledVector(left, side.out * 0.7).addScaledVector(up, -0.3);
    const elbow = middleJoint(shoulder, rest, upper, fore, elbowPole);
    aim(side.upperArm!, side.forearm!, elbow.clone().sub(shoulder));
    aim(side.forearm!, side.wrist!, rest.clone().sub(worldPosition(side.forearm!)));
    hands.push(worldPosition(side.wrist!));
  });

  // What was moved, as the tracks of a clip; everything else keeps the standing clip's.
  const held = new Map<string, KeyframeTrack>();
  const hold = (node: Object3D, what: "position" | "quaternion") => {
    const name = `${node.name}.${what}`;
    const values = what === "position" ? node.position.toArray() : node.quaternion.toArray();
    const times = [0, idle.duration];
    held.set(
      name,
      what === "position" ? new VectorKeyframeTrack(name, times, [...values, ...values]) : new QuaternionKeyframeTrack(name, times, [...values, ...values]),
    );
  };
  hold(pelvis, "position");
  hold(pelvis, "quaternion");
  hold(trunk, "quaternion");
  for (const side of sides) {
    hold(side.thigh!, "quaternion");
    hold(side.shin!, "quaternion");
    hold(side.foot!, "position");
    hold(side.foot!, "quaternion");
    hold(side.upperArm!, "quaternion");
    hold(side.forearm!, "quaternion");
  }
  const tracks = idle.tracks.filter((track) => !held.has(track.name)).map((track) => track.clone());
  const clip = new AnimationClip("seated", idle.duration, [...tracks, ...held.values()]);

  const measured = {
    stood: { hips: middle.clone(), feet: [standing[0]!.foot.clone(), standing[1]!.foot.clone()] as const },
    hips: new Vector3().addVectors(worldPosition(sides[0]!.thigh!), worldPosition(sides[1]!.thigh!)).multiplyScalar(0.5),
    knees: [knees[0]!, knees[1]!] as const,
    feet: [feet[0]!, feet[1]!] as const,
    hands: [hands[0]!, hands[1]!] as const,
    limbs: sides.flatMap((side, index) => {
      const hip = worldPosition(side.thigh!);
      const knee = worldPosition(side.shin!);
      const foot = worldPosition(side.foot!);
      return [
        { standing: standing[index]!.thigh, seated: hip.distanceTo(knee) },
        { standing: standing[index]!.shin, seated: knee.distanceTo(foot) },
      ];
    }),
  };

  // The figure goes back to what it was doing: whoever plays the clip decides when it sits.
  mixer.stopAllAction();
  mixer.uncacheRoot(figure);
  figure.updateWorldMatrix(true, true);
  return { clip, measured };
}

/**
 * How the thigh has turned since the figure stood: the shin hangs on it, so the line the shin
 * pointed along while standing has turned with it.
 */
function shinTurn(thigh: Object3D, was: { hip: Vector3; knee: Vector3 }): Quaternion {
  const before = was.knee.clone().sub(was.hip).normalize();
  const child = thigh.children.find((candidate) => candidate.name.startsWith("LowerLeg")) ?? thigh.children[0]!;
  const now = worldPosition(child).sub(worldPosition(thigh)).normalize();
  return new Quaternion().setFromUnitVectors(before, now);
}
