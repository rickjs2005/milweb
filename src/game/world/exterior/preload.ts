import { preload } from "@/game/assets/download";
import type { QualityTier } from "@/game/quality/profiles";
import manifest from "./manifest.json";

/** Which baked atlas a tier is given: the small one where memory and bandwidth are short. */
export const lightmapFor = (tier: QualityTier): "full" | "half" => (tier === "low" ? "half" : "full");

/**
 * Asks for the building's two files as soon as the device is known to be able to show them —
 * before the scene's own script has arrived. This module is deliberately tiny: it is the one
 * part of the world that the page's first script carries (no three.js here).
 */
export function preloadExterior(tier: QualityTier): void {
  preload(manifest.model.url);
  preload(manifest.lightmap[lightmapFor(tier)].url);
}
