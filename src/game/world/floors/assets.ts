import { ImageBitmapLoader, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture } from "three";
import { createByteProgress } from "@/game/assets/download";
import { loadBaked, type ExteriorAssets, type LightmapSize } from "@/game/world/exterior/assets";
import type { FloorId } from "@/game/world/places";
import manifest from "./manifest.json";

type FloorEntry = (typeof manifest.floors)[FloorId];

const entry = (id: FloorId): FloorEntry => manifest.floors[id];

/** The room of a floor: its GLB and its baked light. `onProgress` goes from 0 to 1 by bytes. */
export function loadFloor(
  id: FloorId,
  lightmap: LightmapSize,
  signal: AbortSignal,
  onProgress: (fraction: number) => void,
): Promise<ExteriorAssets> {
  const { model, lightmap: atlas } = entry(id);
  const bytes = createByteProgress({ model: model.bytes, atlas: atlas[lightmap].bytes }, (received, total) =>
    onProgress(received / total),
  );
  return loadBaked({
    modelUrl: model.url,
    atlasUrl: atlas[lightmap].url,
    onModelBytes: bytes.model!,
    onAtlasBytes: bytes.atlas!,
    signal,
  });
}

let loader: ImageBitmapLoader | null = null;

/**
 * A picture for a screen. Decoded off the main thread; a bitmap ignores the texture's own
 * flipY, so it is asked for upside down, the way the GPU wants it.
 */
export async function loadPicture(url: string): Promise<Texture> {
  if (!loader) {
    loader = new ImageBitmapLoader();
    loader.setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" });
  }
  const bitmap = await loader.loadAsync(url);
  const texture = new Texture(bitmap);
  // Its pixels are let go once they are on the GPU: what shape it has stays.
  texture.userData.shape = bitmap.width / bitmap.height;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  // The decoded pixels are only needed until they are on the GPU, or until the picture is let
  // go without ever getting there (closing a bitmap twice is harmless).
  texture.onUpdate = () => {
    bitmap.close();
    texture.onUpdate = null;
  };
  texture.addEventListener("dispose", () => bitmap.close());
  return texture;
}
