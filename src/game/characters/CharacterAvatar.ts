import {
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RGBAFormat,
  UnsignedByteType,
  type Material,
} from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { CharacterDefinition } from "@/data/characters";
import type { CharacterModel } from "./assets";
import { CharacterAnimator } from "./CharacterAnimator";
import { FIGURE_MATERIAL, type LocomotionClip } from "./contract";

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
export class CharacterAvatar {
  /** Feet at the origin, unrotated. */
  readonly root = new Group();

  private readonly body = new Group();
  private readonly material: MeshStandardMaterial;
  private readonly shadow: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly animator: CharacterAnimator;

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
    this.body.scale.setScalar(scale);
    this.animator = new CharacterAnimator(instance, model.clips, model.asset, scale);
    const footprint = Math.max(0.9, model.asset.radius * scale * 2.6);
    this.shadow.scale.set(footprint, footprint, 1);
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

  /** 1 is solid, 0 is gone: a stippled fade, for when the camera is squeezed against it. */
  setOpacity(opacity: number): void {
    if (this.material.opacity === opacity) return;
    this.material.opacity = opacity;
    this.body.visible = opacity > 0.02;
  }

  /**
   * @param speed ground speed in metres per second
   * @param heightAboveGround how far the feet are from the ground; fades the shadow in a fall
   * @param backward the body is stepping backwards: its cycle plays in reverse
   */
  update(delta: number, speed: number, heightAboveGround = 0, backward = false): void {
    this.animator.update(delta, speed, backward);
    const lift = Math.min(1, Math.max(0, heightAboveGround) / 1.5);
    this.shadow.position.y = 0.012 - heightAboveGround;
    this.shadow.material.opacity = 0.62 * (1 - lift * 0.7);
  }

  dispose(): void {
    this.animator.dispose();
    this.material.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.root.removeFromParent();
  }
}
