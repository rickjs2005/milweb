import type { AnimationClip, Group, Material, Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { AssetLoadError, download } from "@/game/assets/download";
import { CHARACTER_ASSETS, LOCOMOTION_CLIPS, type CharacterAsset, type CharacterModelId } from "./contract";

/** A decoded character file. Avatars are instantiated from it; it is never put on stage itself. */
export interface CharacterModel {
  readonly id: CharacterModelId;
  readonly asset: CharacterAsset;
  readonly scene: Group;
  readonly clips: readonly AnimationClip[];
  dispose(): void;
}

export const characterBytes = (id: CharacterModelId): number => CHARACTER_ASSETS[id].bytes;

/** Downloads and decodes a character model. Rejects with AssetLoadError. */
export async function loadCharacterModel(
  id: CharacterModelId,
  onBytes: (received: number) => void,
  signal: AbortSignal,
): Promise<CharacterModel> {
  const asset = CHARACTER_ASSETS[id];
  const label = "the character model";
  const bytes = await download(asset.url, label, onBytes, signal);

  let scene: Group;
  let clips: AnimationClip[];
  try {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, "");
    scene = gltf.scene;
    clips = gltf.animations;
  } catch (error) {
    throw new AssetLoadError(label, `The GLB could not be parsed: ${String(error)}`, { cause: error });
  }
  signal.throwIfAborted();

  for (const name of LOCOMOTION_CLIPS) {
    if (!clips.some((clip) => clip.name === name)) {
      throw new AssetLoadError(label, `The file has no "${name}" animation, which the contract requires.`);
    }
  }

  return {
    id,
    asset,
    scene,
    clips,
    dispose() {
      scene.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const materials: Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) material.dispose();
      });
    },
  };
}
