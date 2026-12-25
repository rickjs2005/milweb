import {
  Box3,
  DataTexture,
  Euler,
  Group,
  LinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RGBAFormat,
  type SkinnedMesh,
  UnsignedByteType,
  Vector3,
  type AnimationClip,
  type Material,
  type Object3D,
} from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { CharacterDefinition } from "@/data/characters";
import type { CharacterModel } from "./assets";
import { CharacterAnimator } from "./CharacterAnimator";
import { FIGURE_MATERIAL, type CharacterModelId, type GestureClip, type LocomotionClip, type StanceName } from "./contract";
import { castingStance, easeStance, GESTURES, leanOf, listenStance, OFFERED_AT, offerGesture, SPINE, stepsOnTheSpot, touchGesture, waveGesture, workStance, type Touch } from "./posture";
import { seatedPose, type SeatFit } from "./seat";

/**
 * How far a head can be asked to turn from where the body faces, and to tip (radians): about
 * what a neck does before the shoulders have to follow.
 */
export const HEAD_REACH = { yaw: 1.2, up: 0.45, down: 0.5 } as const;

/**
 * How a figure looks at something: how far its head turns on its shoulders, and tips up and down (radians); and how far
 * its shoulders come round after it, over hips that stay. With none of the last, the head does all of it.
 */
export interface Reach {
  readonly yaw: number;
  readonly up: number;
  readonly down: number;
  readonly shoulders?: number;
}

/** Of a look, the part the neck takes; the head takes the rest. A head alone turns like a doll's. */
const NECK_SHARE = 0.4;
/** How quickly the head gets where it is looking (1 / seconds): a glance, not a snap. */
const LOOK_RATE = 7;
/** Of a look to one side, the part the shoulders take when they have come round; and how quickly they come: after the face, always. */
const SHOULDERS = { share: 0.4, rate: 3.4 } as const;
/** How far the shoulders come round, in the end, for a look so far to one side: their part of it, or all that the neck cannot do. */
export function shouldersFor(yaw: number, { yaw: neck, shoulders = 0 }: Reach): number {
  return Math.sign(yaw) * Math.min(shoulders, Math.max(Math.abs(yaw) * SHOULDERS.share, Math.abs(yaw) - neck));
}
/** How far to either side of where an open hand is held out the whole arm is turned, to have it point at the thing itself (radians). */
const HAND_AIM = 0.5;

const LOOK_BONES = { neck: "Neck", head: "Head" } as const;

/** A bone that is turned a little further than the pose has it, and how the pose has it: it starts each frame from there. */
interface Turned {
  readonly bone: Object3D;
  readonly posed: Quaternion;
}
const TURN = new Quaternion();
const FRAME = new Quaternion();
const PARENT = new Quaternion();
const EULER = new Euler();

/** Soft round shadow, shared by every avatar: 1 at the centre, 0 at the rim. */
let blobTexture: DataTexture | null = null;
function contactShadowTexture(): DataTexture {
  if (blobTexture) return blobTexture;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const distance = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      const falloff = Math.max(0, 1 - distance);
      // three reads an alpha map from the green channel; fill them all to be safe.
      data.fill(Math.round(255 * falloff * falloff * (3 - 2 * falloff)), (y * size + x) * 4, (y * size + x) * 4 + 4);
    }
  }
  blobTexture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  blobTexture.magFilter = LinearFilter;
  blobTexture.minFilter = LinearFilter;
  blobTexture.needsUpdate = true;
  return blobTexture;
}

/**
 * One character on stage: its own copy of the model and skeleton, its own material, its
 * animator, and the soft shadow that pins it to the ground. Whoever owns it moves `root`
 * (feet at the origin) and calls `update` once per frame.
 */
/** How far forward (+z) the whole figure comes between two heights, clothes and all, near its middle line. */
export type FigureFront = (from: number, to: number) => number;

export class CharacterAvatar {
  /** Feet at the origin, unrotated. */
  readonly root = new Group();

  private readonly body = new Group();
  private readonly material: MeshStandardMaterial;
  private readonly shadow: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly animator: CharacterAnimator;
  /** The two bones a look turns; missing in a file without them. */
  private readonly neck: Turned | null;
  private readonly head: Turned | null;
  /** The bones of the spine, for a figure whose shoulders follow its look; and the arm that holds out a hand, on either side. */
  private spine: readonly (Turned & { readonly share: number })[] = [];
  private arms: { readonly left: Turned | null; readonly right: Turned | null } = { left: null, right: null };
  /** All of those, to be put back where the pose has them before the next one is worked out. */
  private readonly turnedOn: Turned[] = [];
  private readonly figureHeight: number;
  private reach: Reach = HEAD_REACH;
  /** Where the look has got to and where it is going; `shoulders` is the part of it that is theirs by now. */
  private readonly look = { yaw: 0, pitch: 0, shoulders: 0, wantedYaw: 0, wantedPitch: 0 };
  /** Where the thing is that an open hand is held out to (radians round from where the body faces), or null; and how far the arm was last turned to one. */
  private aimed: number | null = null;
  private aimedBy = 0;
  /** What it wears or holds (`wear`): freed with it. */
  private readonly worn: Object3D[] = [];
  /** The materials of what it wears: they fade with it. */
  private readonly wornMaterials: Material[] = [];
  /** The model itself and its standing clip: what a seated pose, a way of standing and a gesture are worked out from. */
  private readonly figure: Object3D;
  private readonly standing: AnimationClip | null;
  private readonly model: CharacterModelId;
  /** The ways of standing it has been taught, as clips (a gesture is worked out over the one it is made in), and those in which it leans. */
  private readonly stances = new Map<StanceName, AnimationClip>();
  private readonly leaning: StanceName[] = [];

  constructor(model: CharacterModel, definition: CharacterDefinition) {
    this.root.name = `Avatar:${definition.id}`;

    // Colour comes from the vertices (skin, cloth, hair: one draw call). Alpha hash lets the
    // body thin out for a close camera without the sorting trouble of real transparency; at
    // full opacity it discards nothing.
    this.material = new MeshStandardMaterial({
      name: FIGURE_MATERIAL,
      vertexColors: true,
      metalness: 0,
      roughness: 0.82,
      dithering: true,
      alphaHash: true,
    });

    const instance = cloneSkinned(model.scene);
    instance.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const name = (mesh.material as Material).name;
      if (name !== FIGURE_MATERIAL || !mesh.geometry.getAttribute("color")) {
        throw new Error(`Character mesh "${mesh.name}" (material "${name}") does not honour the contract.`);
      }
      mesh.material = this.material;
      // Bounds of a skinned mesh are those of its bind pose: not worth a popping limb.
      mesh.frustumCulled = false;
    });
    // The file's lowest point sits on y = 0.
    instance.position.y = -model.asset.feetY;
    this.body.add(instance);
    this.figure = instance;
    this.standing = model.clips.find((clip) => clip.name === "idle") ?? null;
    this.model = model.id;
    this.root.add(this.body);

    this.shadow = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({
        color: 0x000000,
        alphaMap: contactShadowTexture(),
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        fog: false,
      }),
    );
    this.shadow.name = "ContactShadow";
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.012;
    this.shadow.renderOrder = 1;
    this.root.add(this.shadow);

    // The file is in its own units; the roster says how tall this person stands.
    const scale = definition.height / model.asset.height;
    this.figureHeight = definition.height;
    this.body.scale.setScalar(scale);
    this.animator = new CharacterAnimator(instance, model.clips, model.asset, scale);
    const footprint = Math.max(0.9, model.asset.radius * scale * 2.6);
    this.shadow.scale.set(footprint, footprint, 1);

    this.neck = this.turnable(LOOK_BONES.neck);
    this.head = this.turnable(LOOK_BONES.head);
  }

  /** Takes note of a bone that is to be turned further than the pose has it. Null when the file has none by that name. */
  private turnable(name: string): Turned | null {
    const known = this.turnedOn.find((part) => part.bone.name === name);
    if (known) return known;
    const bone = this.figure.getObjectByName(name);
    if (!bone) return null;
    const part = { bone, posed: bone.quaternion.clone() };
    this.turnedOn.push(part);
    return part;
  }

  /** True when this character's file has a neck and a head to look with. */
  get canLook(): boolean {
    return this.neck !== null && this.head !== null;
  }

  /** Gives the figure a reach of its own to look with, instead of everybody's (HEAD_REACH). */
  setReach(reach: Reach): void {
    this.reach = reach;
    this.spine = Object.entries(SPINE).flatMap(([name, share]) => {
      const part = reach.shoulders ? this.turnable(name) : null;
      return part ? [{ ...part, share }] : [];
    });
  }

  /**
   * Asks the head to look `yaw` round from where the body faces (to the character's left is
   * positive) and `pitch` down from level (up is negative). It is kept within what a neck can
   * do, and gets there over a moment, not at once.
   */
  setLook(yaw: number, pitch: number): void {
    const { reach } = this;
    const round = reach.yaw + (reach.shoulders ?? 0);
    this.look.wantedYaw = MathUtils.clamp(yaw, -round, round);
    // The head tips on the shoulders: over a desk they lean, and take it with them.
    let lean = 0;
    for (let i = 0; i < this.leaning.length; i += 1) lean += leanOf(this.leaning[i]!) * this.animator.stanceAmount(this.leaning[i]!);
    this.look.wantedPitch = MathUtils.clamp(pitch, lean - reach.up, lean + reach.down);
  }

  /** Where the head is turned right now on the shoulders (radians), on its way to what was asked; and how far they have come round themselves. */
  get lookNow(): { yaw: number; pitch: number; shoulders: number } {
    return { yaw: this.headYaw, pitch: this.look.pitch, shoulders: this.look.shoulders };
  }

  /** What is left for the neck of a look the shoulders have come round to: never more than a neck does. */
  private get headYaw(): number {
    return MathUtils.clamp(this.look.yaw - this.look.shoulders, -this.reach.yaw, this.reach.yaw);
  }

  /**
   * Where the thing is that an open hand is being held out to (radians round from where the body faces, to its left
   * positive): the arm is turned to it, as far as an arm turns. Null when there is nothing to point at.
   */
  aimHand(yaw: number | null): void {
    this.aimed = yaw;
  }

  /** Makes a gesture once (a wave, a reach of the hand). False when the file does not carry it. */
  gesture(name: GestureClip): boolean {
    return this.animator.play(name);
  }

  /** The gesture being made, or null. */
  get gesturing(): GestureClip | null {
    return this.animator.gesture;
  }

  /** Lets go of a gesture: the body has something else to do. */
  dropGesture(): void {
    this.animator.stopGesture(false);
  }

  /**
   * Turns one bone by an angle given in the BODY's frame — round its upright, then about its
   * side-to-side axis — whatever way the bone's own axes point. The turn is a rotation of the
   * world, D = B T B⁻¹ (B the body's orientation); a bone whose parent is at P takes it as
   * P⁻¹ D P in front of its own. `round` is how far the shoulders are turned over the hips: a head
   * nods on its shoulders, about their side-to-side axis and not the hips'.
   */
  private turn(part: Turned | null, yaw: number, pitch: number, round = 0): void {
    const parent = part?.bone.parent;
    if (!part || !parent) return;
    parent.getWorldQuaternion(PARENT);
    this.body.getWorldQuaternion(FRAME);
    if (round !== 0) FRAME.multiply(TURN.setFromEuler(EULER.set(0, round, 0, "YXZ")));
    TURN.setFromEuler(EULER.set(pitch, yaw, 0, "YXZ"));
    TURN.premultiply(FRAME).multiply(FRAME.invert());
    part.bone.quaternion.premultiply(PARENT).premultiply(TURN).premultiply(PARENT.invert());
  }

  /** Puts every bone that was turned further than the pose back where the pose had it. */
  private unturn(): void {
    for (let i = 0; i < this.turnedOn.length; i += 1) this.turnedOn[i]!.bone.quaternion.copy(this.turnedOn[i]!.posed);
  }

  /** The figure as its pose alone has it, its matrices right: what a pose is worked out from. */
  private plain(): Object3D {
    this.unturn();
    this.root.updateWorldMatrix(true, true);
    return this.figure;
  }

  /**
   * Teaches the figure to sit on a seat (how high, and how far behind its feet): the pose is
   * worked out from its own skeleton, once. From then on `setSeat` moves it between standing
   * and seated.
   * @returns false when its skeleton is not one the pose can be worked out for
   */
  learnToSit(fit: SeatFit): boolean {
    if (this.animator.canSit) return true;
    if (!this.standing) return false;
    this.root.updateWorldMatrix(true, true);
    const pose = seatedPose(this.figure, this.standing, this.root.getWorldPosition(new Vector3()), fit);
    if (!pose) return false;
    this.animator.teachSeat(pose.clip);
    return true;
  }

  /**
   * Teaches the figure a way of standing (posture.ts), worked out from its own skeleton, once: from then on
   * `setStance` has it stand so. Teach it while it stands in its idle.
   * @returns false when its skeleton is not one the pose can be worked out for, or it has none of its own by that name
   */
  learnStance(name: StanceName): boolean {
    if (this.stances.has(name)) return true;
    if (!this.standing) return false;
    const [figure, idle] = [this.plain(), this.standing];
    const clip = name === "casting" ? castingStance(figure, idle, this.model) : { ease: easeStance, listen: listenStance, work: workStance }[name](figure, idle);
    if (!clip) return false;
    this.stances.set(name, clip);
    if (leanOf(name) !== 0) this.leaning.push(name);
    this.animator.teachStance(name, clip);
    return true;
  }

  /**
   * Has the figure stand some way it has been taught, or (null) as its file does. It gets there over half a second, or at
   * once; it lets go of it to walk, and takes it up again when it stops.
   */
  setStance(name: StanceName | null, immediate = false): void {
    this.animator.setStance(name, immediate);
  }

  /** The way of standing asked for, or null. */
  get stance(): StanceName | null {
    return this.animator.stance;
  }

  /** Teaches the figure the steps of turning on the spot (posture.ts); `setSteps` then says how much of them to take. */
  learnToTurn(): boolean {
    if (!this.standing) return false;
    const clip = stepsOnTheSpot(this.plain(), this.standing);
    if (clip) this.animator.teachSteps(clip);
    return clip !== null;
  }

  /** How much the feet step where they stand, 0 to 1: whoever turns the body on the spot asks for it. */
  setSteps(amount: number): void {
    this.animator.setSteps(amount);
  }

  /**
   * Teaches the figure to hold out an open hand, to its left and to its right (posture.ts): from then on
   * `gesture("indicateLeft")` and the other are its own, like those its file carries.
   * @returns false when its skeleton is not one the pose can be worked out for
   */
  learnToIndicate(): boolean {
    const base = this.stances.get("listen") ?? this.standing;
    if (!base) return false;
    const figure = this.plain();
    const [left, right] = [offerGesture(figure, base, 1), offerGesture(figure, base, -1)];
    if (!left || !right) return false;
    this.animator.teachGesture("indicateLeft", left, GESTURES.indicate.blend);
    this.animator.teachGesture("indicateRight", right, GESTURES.indicate.blend);
    this.arms = { left: this.turnable("UpperArmL"), right: this.turnable("UpperArmR") };
    return true;
  }

  /** Teaches the figure a small wave with the elbow by its body: `gesture("wave")`. */
  learnToWave(): boolean {
    const base = this.stances.get("ease") ?? this.standing;
    if (!base) return false;
    const clip = waveGesture(this.plain(), base);
    if (clip) this.animator.teachGesture("wave", clip, GESTURES.wave.blend);
    return clip !== null;
  }

  /**
   * Teaches the figure to touch a screen within its reach from where it works: `gesture("touch")`.
   * @returns how far from it the finger stays (metres), or null when it could not be taught
   */
  learnToTouch(touch: Touch): number | null {
    const base = this.stances.get("work") ?? this.standing;
    if (!base) return null;
    const made = touchGesture(this.plain(), base, this.root.getWorldPosition(new Vector3()), touch);
    if (made) this.animator.teachGesture("touch", made.clip, GESTURES.touch.blend);
    return made?.short ?? null;
  }

  /** How far down the figure is: 0 standing, 1 seated. Nothing happens for one that cannot sit. */
  setSeat(seat: number): void {
    this.animator.setSeat(seat);
  }

  /** How far over its head's bone the top of the head is, hair and all (metres): measured once, from the figure's own skin. */
  private crownOver: number | null = null;

  /** How high the top of the head is in the world, in the pose of this frame: standing or seated, tall or short. */
  crown(): number {
    const bone = this.head?.bone;
    this.root.updateWorldMatrix(true, true);
    if (!bone) return this.root.getWorldPosition(new Vector3()).y + this.figureHeight;
    const joint = bone.getWorldPosition(new Vector3()).y;
    if (this.crownOver === null) {
      let top = joint;
      const at = new Vector3();
      this.figure.traverse((object) => {
        const skinned = object as SkinnedMesh;
        if (!skinned.isSkinnedMesh) return;
        const index = skinned.skeleton.bones.indexOf(bone as (typeof skinned.skeleton.bones)[number]);
        const joints = skinned.geometry.getAttribute("skinIndex");
        const weights = skinned.geometry.getAttribute("skinWeight");
        for (let i = 0; index >= 0 && i < joints.count; i += 1) {
          let weight = 0;
          for (let k = 0; k < 4; k += 1) if (joints.getComponent(i, k) === index) weight += weights.getComponent(i, k);
          if (weight < 0.5) continue;
          skinned.getVertexPosition(i, at);
          top = Math.max(top, at.applyMatrix4(skinned.matrixWorld).y);
        }
      });
      this.crownOver = top - joint;
    }
    return joint + this.crownOver;
  }

  /** Direction the body faces: 0 is +z. */
  setHeading(heading: number): void {
    this.body.rotation.y = heading;
  }

  setState(state: LocomotionClip, immediate = false): void {
    this.animator.setState(state, immediate);
  }

  /** Where the moving cycle is, 0..1, or null while standing. */
  get stride(): number | null {
    return this.animator.stride;
  }

  /**
   * Hangs something on one of its bones (three.js's names: "Head", "WristR", "Chest"…), so that
   * it follows the bone from then on: what a guide wears or holds (game/characters/props.ts).
   * `place` builds it where it goes in the character's own space as it stands now — metres, feet
   * at the origin, y up, +z the way it faces (call it before any heading is set) — and is given
   * the box of the part of the body that bone moves most — with the bones in `also`, for a part
   * that several move (a hand: the wrist and its fingers). The pose it is placed in is the one
   * the character stands in at that moment: put it in its idle first. `figure` says how far forward
   * the whole body comes at a height, clothes and all (what a thing worn in front must clear: a
   * dress's skirt is nobody's bone's alone, so no part's box has it).
   * @returns false when the file has no such bone, or no part of the body on it
   */
  wear(boneName: string, place: (part: Box3, figure: FigureFront) => Object3D, also: readonly string[] = []): boolean {
    let mesh: SkinnedMesh | null = null;
    this.figure.traverse((object) => {
      if (!mesh && (object as SkinnedMesh).isSkinnedMesh) mesh = object as SkinnedMesh;
    });
    const skinned = mesh as SkinnedMesh | null;
    if (!skinned) return false;
    const index = skinned.skeleton.bones.findIndex((bone) => bone.name === boneName);
    const bone = skinned.skeleton.bones[index];
    if (!bone) return false;
    const moving = new Set([index, ...also.map((name) => skinned.skeleton.bones.findIndex((candidate) => candidate.name === name)).filter((at) => at >= 0)]);
    this.root.updateMatrixWorld(true);
    // The vertices that bone moves most, where they are in this pose, in the character's space.
    const geometry = skinned.geometry;
    const joints = geometry.getAttribute("skinIndex");
    const weights = geometry.getAttribute("skinWeight");
    const part = new Box3();
    const at = new Vector3();
    for (let i = 0; i < joints.count; i += 1) {
      let weight = 0;
      for (let k = 0; k < 4; k += 1) if (moving.has(joints.getComponent(i, k))) weight += weights.getComponent(i, k);
      if (weight < 0.5) continue;
      skinned.getVertexPosition(i, at);
      part.expandByPoint(at.applyMatrix4(skinned.matrixWorld));
    }
    if (part.isEmpty()) return false;
    // The front of the whole figure near its middle, by bands of 5 cm of height.
    const BAND = 0.05;
    const fronts = new Map<number, number>();
    for (let i = 0; i < joints.count; i += 1) {
      skinned.getVertexPosition(i, at);
      at.applyMatrix4(skinned.matrixWorld);
      if (Math.abs(at.x) > 0.09) continue;
      const band = Math.floor(at.y / BAND);
      fronts.set(band, Math.max(fronts.get(band) ?? -Infinity, at.z));
    }
    const figure: FigureFront = (from, to) => {
      let most = -Infinity;
      for (let band = Math.floor(Math.min(from, to) / BAND); band <= Math.floor(Math.max(from, to) / BAND); band += 1) most = Math.max(most, fronts.get(band) ?? -Infinity);
      return most;
    };
    const thing = place(part, figure);
    thing.updateMatrix();
    // Where it is, seen from the bone: it is the bone's from here on.
    thing.matrix.premultiply(new Matrix4().copy(bone.matrixWorld).invert());
    thing.matrix.decompose(thing.position, thing.quaternion, thing.scale);
    bone.add(thing);
    this.worn.push(thing);
    // What it wears fades with it, stippled the same way, when the camera is squeezed against it.
    thing.traverse((object) => {
      const material = (object as Mesh).material as Material | undefined;
      if (material && !Array.isArray(material) && !this.wornMaterials.includes(material)) {
        material.alphaHash = true;
        this.wornMaterials.push(material);
      }
    });
    return true;
  }

  /** 1 is solid, 0 is gone: a stippled fade, for when the camera is squeezed against it. */
  setOpacity(opacity: number): void {
    if (this.material.opacity === opacity) return;
    this.material.opacity = opacity;
    this.body.visible = opacity > 0.02;
    for (const material of this.wornMaterials) material.opacity = opacity;
    for (const thing of this.worn) thing.visible = opacity > 0.02;
  }

  /** How much of its shadow there is on the ground (0 to 1): none, for somebody who has stepped out of the picture. */
  setShadow(amount: number): void {
    this.shade = amount;
    this.shadow.visible = amount > 0.01;
  }
  private shade = 1;

  /**
   * @param speed ground speed in metres per second
   * @param heightAboveGround how far the feet are from the ground; fades the shadow in a fall
   * @param backward the body is stepping backwards: its cycle plays in reverse
   */
  update(delta: number, speed: number, heightAboveGround = 0, backward = false): void {
    // The look is added to the pose of the frame, never to last frame's: a bone no clip moves (or one that a
    // clip holds still, which the mixer writes once and leaves) would otherwise keep turning. So what is
    // turned starts each frame from where the pose last had it.
    this.unturn();
    this.animator.update(delta, speed, backward);
    for (let i = 0; i < this.turnedOn.length; i += 1) this.turnedOn[i]!.posed.copy(this.turnedOn[i]!.bone.quaternion);

    const { look, reach } = this;
    const closer = 1 - Math.exp(-LOOK_RATE * delta);
    look.yaw += (look.wantedYaw - look.yaw) * closer;
    look.pitch += (look.wantedPitch - look.pitch) * closer;
    if (reach.shoulders) {
      // The shoulders follow the face, and not the thing it turns to: they begin when it is already on its way.
      look.shoulders += (shouldersFor(look.yaw, reach) - look.shoulders) * (1 - Math.exp(-SHOULDERS.rate * delta));
      for (let i = 0; i < this.spine.length; i += 1) this.turn(this.spine[i]!, look.shoulders * this.spine[i]!.share, 0);
    }
    const yaw = this.headYaw;
    if (Math.abs(yaw) > 1e-4 || Math.abs(look.pitch) > 1e-4) {
      // The neck first: the head hangs on it, and is turned from where the neck has put it.
      this.turn(this.neck, yaw * NECK_SHARE, look.pitch * NECK_SHARE, look.shoulders);
      this.turn(this.head, yaw * (1 - NECK_SHARE), look.pitch * (1 - NECK_SHARE), look.shoulders);
    }
    this.pointHand();
    const lift = Math.min(1, Math.max(0, heightAboveGround) / 1.5);
    this.shadow.position.y = 0.012 - heightAboveGround;
    this.shadow.material.opacity = 0.62 * (1 - lift * 0.7) * this.shade;
  }

  /** The arm of an open hand, round to the thing itself: from where the gesture holds it out, as far as an arm turns. */
  private pointHand(): void {
    const { gesture, gestureAmount } = this.animator;
    if (gestureAmount === 0 || (gesture !== "indicateLeft" && gesture !== "indicateRight")) return;
    const side = gesture === "indicateLeft" ? 1 : -1;
    // With nothing to point at any more, the hand comes down from where it was pointing.
    if (this.aimed !== null) this.aimedBy = MathUtils.clamp(this.aimed - this.look.shoulders - side * OFFERED_AT, -HAND_AIM, HAND_AIM);
    this.turn(side > 0 ? this.arms.left : this.arms.right, this.aimedBy * gestureAmount, 0);
  }

  dispose(): void {
    this.animator.dispose();
    this.material.dispose();
    // Each copy has its own skeleton, and the GPU a texture of its bones (made on the first draw).
    this.figure.traverse((object) => {
      const skinned = object as SkinnedMesh;
      if (skinned.isSkinnedMesh) skinned.skeleton.dispose();
    });
    for (const thing of this.worn) {
      thing.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
      });
      thing.removeFromParent();
    }
    this.worn.length = 0;
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.root.removeFromParent();
  }
}
