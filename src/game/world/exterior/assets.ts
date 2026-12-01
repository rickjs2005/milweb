import {
  DataTexture,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  type Group,
  type Material,
  type Mesh,
  type PixelFormat,
} from "three";
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { AssetLoadError, download } from "@/game/assets/download";
import manifest from "./manifest.json";

export type LightmapSize = "full" | "half";

export interface ExteriorAssets {
  /** The GLB's scene, untouched: materials are still the file's placeholders. */
  readonly scene: Group;
  /** Baked irradiance / pi, scene linear, sampled with the GLB's UV0. */
  readonly lightmap: DataTexture;
  dispose(): void;
}

/** Download sizes, so a caller can announce the total before anything arrives. */
export function exteriorBytes(lightmap: LightmapSize): { model: number; atlas: number } {
  return { model: manifest.model.bytes, atlas: manifest.lightmap[lightmap].bytes };
}

interface LoadOptions {
  lightmap: LightmapSize;
  /** Running byte totals of the two downloads. */
  onModelBytes: (received: number) => void;
  onAtlasBytes: (received: number) => void;
  signal: AbortSignal;
}

/** Downloads and decodes the exterior. Rejects with AssetLoadError; never resolves half-loaded. */
export function loadExterior({ lightmap, ...rest }: LoadOptions): Promise<ExteriorAssets> {
  return loadBaked({ modelUrl: manifest.model.url, atlasUrl: manifest.lightmap[lightmap].url, ...rest });
}

interface BakedOptions extends Omit<LoadOptions, "lightmap"> {
  modelUrl: string;
  atlasUrl: string;
}

/**
 * Downloads and decodes one baked piece of the building — the exterior, or a floor: a GLB whose
 * UV0 samples an EXR of baked light. Rejects with AssetLoadError; never resolves half-loaded.
 */
export async function loadBaked({ modelUrl, atlasUrl, onModelBytes, onAtlasBytes, signal }: BakedOptions): Promise<ExteriorAssets> {
  const [modelBytes, atlasBytes] = await Promise.all([
    download(modelUrl, "the building model", onModelBytes, signal),
    download(atlasUrl, "the baked lighting", onAtlasBytes, signal),
  ]);

  let scene: Group;
  try {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(modelBytes, "");
    scene = gltf.scene;
  } catch (error) {
    throw new AssetLoadError("the building model", `The GLB could not be parsed: ${String(error)}`, {
      cause: error,
    });
  }
  signal.throwIfAborted();

  let texture: DataTexture;
  try {
    const exr = new EXRLoader().setDataType(HalfFloatType).parse(atlasBytes);
    texture = new DataTexture(exr.data, exr.width, exr.height, exr.format as PixelFormat, exr.type);
    texture.colorSpace = LinearSRGBColorSpace;
    // No mipmaps: lighting is low frequency, and higher mips would bleed between islands.
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = false;
    texture.flipY = false;
    texture.needsUpdate = true;
    // Once the atlas is on the GPU the CPU copy (tens of megabytes) is dead weight. A lost
    // context remounts the canvas and downloads the atlas again, so nothing ever re-reads it.
    texture.onUpdate = () => {
      (texture.image as { data: unknown }).data = null;
      texture.onUpdate = null;
    };
  } catch (error) {
    throw new AssetLoadError("the baked lighting", `The EXR could not be decoded: ${String(error)}`, {
      cause: error,
    });
  }
  signal.throwIfAborted();

  return {
    scene,
    lightmap: texture,
    dispose() {
      texture.dispose();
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
