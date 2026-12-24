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
import { FIGURE_MATERIAL, type GestureClip, type LocomotionClip } from "./contract";
import { openHand } from "./hand";
import { seatedPose, type SeatFit } from "./seat";

/**
 * How far a head can be asked to turn from where the body faces, and to tip (radians): about
 * what a neck does before the shoulders have to follow.
 */
export const HEAD_REACH = { yaw: 1.2, up: 0.45, down: 0.5 } as const;
/** Of a look, the part the neck takes; the head takes the rest. A head alone turns like a doll's. */
const NECK_SHARE = 0.4;
/** How quickly the head gets where it is looking (1 / seconds): a glance, not a snap. */
const LOOK_RATE = 7;

const LOOK_BONES = { neck: "Neck", head: "Head" } as const;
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
  /** The two bones a look turns, with the pose each rests in; missing in a file without them. */
  private readonly neck: { bone: Object3D; rest: Quaternion } | null;
  private readonly head: { bone: Object3D; rest: Quaternion } | null;
  private readonly figureHeight: number;
  private readonly look = { yaw: 0, pitch: 0, wantedYaw: 0, wantedPitch: 0 };
  /** What it wears or holds (`wear`): freed with it. */
  private readonly worn: Object3D[] = [];
  /** The materials of what it wears: they fade with it. */
  private readonly wornMaterials: Material[] = [];
  /** The model itself and its standing clip: what a seated pose is worked out from. */
  private readonly figure: Object3D;
  private readonly standing: AnimationClip | null;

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

    const bone = (name: string) => {
      const found = instance.getObjectByName(name);
      return found ? { bone: found, rest: found.quaternion.clone() } : null;
    };
    this.neck = bone(LOOK_BONES.neck);
    this.head = bone(LOOK_BONES.head);
  }

  /** True when this character's file has a neck and a head to look with. */
  get canLook(): boolean {
    return this.neck !== null && this.head !== null;
  }

  /**
   * Asks the head to look `yaw` round from where the body faces (to the character's left is
   * positive) and `pitch` down from level (up is negative). It is kept within what a neck can
   * do, and gets there over a moment, not at once.
   */
  setLook(yaw: number, pitch: number): void {
    this.look.wantedYaw = MathUtils.clamp(yaw, -HEAD_REACH.yaw, HEAD_REACH.yaw);
    this.look.wantedPitch = MathUtils.clamp(pitch, -HEAD_REACH.up, HEAD_REACH.down);
  }

  /** Where the head is looking right now (radians), on its way to what was asked. */
  get lookNow(): { yaw: number; pitch: number } {
    return { yaw: this.look.yaw, pitch: this.look.pitch };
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
   * P⁻¹ D P in front of its own.
   */
  private turn(part: { bone: Object3D } | null, yaw: number, pitch: number): void {
    const parent = part?.bone.parent;
    if (!part || !parent) return;
    parent.getWorldQuaternion(PARENT);
    this.body.getWorldQuaternion(FRAME);
    TURN.setFromEuler(EULER.set(pitch, yaw, 0, "YXZ"));
    TURN.premultiply(FRAME).multiply(FRAME.invert());
    part.bone.quaternion.premultiply(PARENT).premultiply(TURN).premultiply(PARENT.invert());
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
   * Teaches the figure to hold out an open hand, to its left and to its right (hand.ts): from then on
   * `gesture("indicateLeft")` and the other are its own, like those its file carries.
   * @returns false when its skeleton is not one the pose can be worked out for
   */
  learnToIndicate(): boolean {
    if (!this.standing) return false;
    this.root.updateWorldMatrix(true, true);
    const [left, right] = [openHand(this.figure, this.standing, 1), openHand(this.figure, this.standing, -1)];
    if (!left || !right) return false;
    this.animator.teachGesture("indicateLeft", left);
    this.animator.teachGesture("indicateRight", right);
    return true;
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

  /**
   * @param speed ground speed in metres per second
   * @param heightAboveGround how far the feet are from the ground; fades the shadow in a fall
   * @param backward the body is stepping backwards: its cycle plays in reverse
   */
  update(delta: number, speed: number, heightAboveGround = 0, backward = false): void {
    // The look is added to the pose of the frame, never to last frame's: a bone no clip moves
    // would otherwise keep turning. So the two bones start each frame from rest.
    if (this.neck) this.neck.bone.quaternion.copy(this.neck.rest);
    if (this.head) this.head.bone.quaternion.copy(this.head.rest);
    this.animator.update(delta, speed, backward);

    const { look } = this;
    const closer = 1 - Math.exp(-LOOK_RATE * delta);
    look.yaw += (look.wantedYaw - look.yaw) * closer;
    look.pitch += (look.wantedPitch - look.pitch) * closer;
    if (Math.abs(look.yaw) > 1e-4 || Math.abs(look.pitch) > 1e-4) {
      // The neck first: the head hangs on it, and is turned from where the neck has put it.
      this.turn(this.neck, look.yaw * NECK_SHARE, look.pitch * NECK_SHARE);
      this.turn(this.head, look.yaw * (1 - NECK_SHARE), look.pitch * (1 - NECK_SHARE));
    }
    const lift = Math.min(1, Math.max(0, heightAboveGround) / 1.5);
    this.shadow.position.y = 0.012 - heightAboveGround;
    this.shadow.material.opacity = 0.62 * (1 - lift * 0.7);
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
