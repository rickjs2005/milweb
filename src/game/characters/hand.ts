import { AnimationClip, AnimationMixer, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, type Bone, type Object3D, type Skeleton, type SkinnedMesh } from "three";
import type { MadeGesture } from "./contract";
import { aim, turnInWorld } from "./seat";

/**
 * An open hand, held out to one side: how somebody shows a thing without pointing at it (23 Dec 2026, for whoever
 * receives in the lobby). No file carries it, so it is worked out from the skeleton once for each figure, as
 * sitting down is (seat.ts): the upper arm a little away from the body, the forearm out and just over level,
 * the palm turned up, the fingers as straight as the file's own bind pose has them. The bones are turned and
 * never moved: nothing of the figure is stretched. The clip moves one arm and leaves everything else to the
 * cycle under it.
 */
export const INDICATE = { rise: 0.55, fall: 0.6, seconds: 3.1 } as const;

/** The two ends of the movement, in the figure's own directions: out to the side, up, forward. */
const HELD = { upper: [0.44, -0.88, 0.16], fore: [0.93, 0.2, 0.3] } as const;
const BEGUN = { upper: [0.2, -0.96, 0.14], fore: [0.5, -0.45, 0.74] } as const;
/** Of the turn that brings the palm up, the part the forearm takes; the wrist takes the rest. */
const FOREARM_SHARE = 0.55;

const FINGERS = ["Index", "Middle", "Ring", "Pinky"] as const;

const at = (bone: Object3D) => bone.getWorldPosition(new Vector3());

/** How a bone is turned in its parent when the figure is as its file binds it: arms out, hands open. */
function boundTurn(skeleton: Skeleton, bone: Object3D): Quaternion | null {
  const index = skeleton.bones.indexOf(bone as Bone);
  const parent = skeleton.bones.indexOf(bone.parent as Bone);
  if (index < 0 || parent < 0) return null;
  const world = new Matrix4().copy(skeleton.boneInverses[index]!).invert();
  const local = new Matrix4().copy(skeleton.boneInverses[parent]!).multiply(world);
  const turn = new Quaternion();
  local.decompose(new Vector3(), turn, new Vector3());
  return turn;
}

/**
 * The clip of an arm held out to its own side, for a figure standing in its idle. `side` is 1 for its left.
 * @returns null when the figure has not got the bones this needs
 */
export function openHand(figure: Object3D, idle: AnimationClip, side: 1 | -1): AnimationClip | null {
  const mark = side > 0 ? "L" : "R";
  const bone = (name: string) => figure.getObjectByName(`${name}${mark}`) ?? null;
  const [upper, fore, wrist] = [bone("UpperArm"), bone("LowerArm"), bone("Wrist")];
  let skinned: SkinnedMesh | null = null;
  figure.traverse((object) => {
    if (!skinned && (object as SkinnedMesh).isSkinnedMesh) skinned = object as SkinnedMesh;
  });
  const skeleton = (skinned as SkinnedMesh | null)?.skeleton;
  if (!upper || !fore || !wrist || !skeleton) return null;

  const mixer = new AnimationMixer(figure);
  mixer.clipAction(idle).play();
  mixer.setTime(0);
  figure.updateWorldMatrix(true, true);

  const out = new Vector3().setFromMatrixColumn(figure.matrixWorld, 0).normalize().multiplyScalar(side);
  const up = new Vector3().setFromMatrixColumn(figure.matrixWorld, 1).normalize();
  const forward = new Vector3().setFromMatrixColumn(figure.matrixWorld, 2).normalize();
  const along = ([o, u, f]: readonly [number, number, number]) => new Vector3().addScaledVector(out, o).addScaledVector(up, u).addScaledVector(forward, f).normalize();

  // Which side of the hand is the palm: the one the fingers, half closed in the idle, curl towards.
  const [index, middle, pinky] = [bone("Index1"), bone("Middle1"), bone("Pinky1")];
  const tip = bone("Middle3") ?? bone("Middle2");
  const across = () => new Vector3().crossVectors(at(index!).sub(at(wrist)), at(pinky!).sub(at(wrist))).normalize();
  let palm = 0;
  if (index && middle && pinky && tip) {
    const line = at(middle).sub(at(wrist)).normalize();
    const curl = at(tip).sub(at(middle));
    curl.addScaledVector(line, -curl.dot(line));
    palm = Math.sign(across().dot(curl)) || 0;
  }

  const digits = [...FINGERS.flatMap((finger) => [1, 2, 3, 4].map((joint) => bone(`${finger}${joint}`))), ...[1, 2, 3].map((joint) => bone(`Thumb${joint}`))].filter((digit): digit is Object3D => digit !== null);
  const parts = [upper, fore, wrist, ...digits];
  const rest = new Map(parts.map((part) => [part, part.quaternion.clone()]));

  /** Puts the arm in one of the two poses, and reads what every bone of it is turned by. */
  const posed = (pose: typeof HELD | typeof BEGUN): Map<Object3D, Quaternion> => {
    for (const [part, turn] of rest) part.quaternion.copy(turn);
    figure.updateWorldMatrix(true, true);
    aim(upper, fore, along(pose.upper));
    aim(fore, wrist, along(pose.fore));
    // The hand goes on from the forearm, and opens: both as the file binds them.
    for (const part of [wrist, ...digits]) {
      const bound = boundTurn(skeleton, part);
      if (bound) part.quaternion.copy(bound);
    }
    figure.updateWorldMatrix(true, true);
    if (palm !== 0) {
      // The palm up: a turn about the forearm's own line, shared between the forearm and the wrist.
      const line = at(wrist).sub(at(fore)).normalize();
      const flat = (v: Vector3) => v.addScaledVector(line, -v.dot(line)).normalize();
      const now = flat(across().multiplyScalar(palm));
      const wanted = flat(up.clone().addScaledVector(out, -0.22));
      const angle = Math.atan2(new Vector3().crossVectors(now, wanted).dot(line), now.dot(wanted));
      turnInWorld(fore, new Quaternion().setFromAxisAngle(line, angle * FOREARM_SHARE));
      turnInWorld(wrist, new Quaternion().setFromAxisAngle(line, angle * (1 - FOREARM_SHARE)));
    }
    return new Map(parts.map((part) => [part, part.quaternion.clone()]));
  };

  const [begun, held] = [posed(BEGUN), posed(HELD)];
  const { rise, fall, seconds } = INDICATE;
  const times = [0, rise, seconds - fall, seconds];
  const tracks = parts.map((part) => {
    const [a, b] = [begun.get(part)!, held.get(part)!];
    // The short way round from one to the other.
    if (a.dot(b) < 0) a.set(-a.x, -a.y, -a.z, -a.w);
    return new QuaternionKeyframeTrack(`${part.name}.quaternion`, times, [...a.toArray(), ...b.toArray(), ...b.toArray(), ...a.toArray()]);
  });

  // The figure goes back to what it was doing: whoever plays the clip decides when the hand goes out.
  for (const [part, turn] of rest) part.quaternion.copy(turn);
  mixer.stopAllAction();
  mixer.uncacheRoot(figure);
  figure.updateWorldMatrix(true, true);
  const name: MadeGesture = side > 0 ? "indicateLeft" : "indicateRight";
  return new AnimationClip(name, seconds, tracks);
}
