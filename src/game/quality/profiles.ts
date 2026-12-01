export type QualityTier = "low" | "medium" | "high";
export type QualityPreference = "auto" | QualityTier;

export const QUALITY_TIERS: readonly QualityTier[] = ["low", "medium", "high"];
export const QUALITY_PREFERENCES: readonly QualityPreference[] = ["auto", ...QUALITY_TIERS];

export interface QualityProfile {
  readonly tier: QualityTier;
  /** Window of device pixel ratio the governor may move in. */
  readonly dpr: { readonly min: number; readonly max: number };
  /**
   * Reflection probe captured once after load (256 is the smallest three.js prefilters).
   * A second bounce lets metals and glass reflect surroundings that are themselves lit.
   */
  readonly probe: { readonly size: number; readonly bounces: 1 | 2 };
  /**
   * Mirror pass for the plaza, as a fraction of the drawing buffer. `null` falls back to
   * the probe, which costs nothing per frame.
   */
  readonly planarReflection: { readonly scale: number } | null;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  low: {
    tier: "low",
    dpr: { min: 0.6, max: 1.25 },
    probe: { size: 256, bounces: 1 },
    planarReflection: null,
  },
  medium: {
    tier: "medium",
    dpr: { min: 0.75, max: 1.75 },
    probe: { size: 256, bounces: 2 },
    planarReflection: { scale: 0.5 },
  },
  high: {
    tier: "high",
    dpr: { min: 1, max: 2 },
    probe: { size: 256, bounces: 2 },
    planarReflection: { scale: 0.75 },
  },
};

export function lowerTier(tier: QualityTier): QualityTier | null {
  const index = QUALITY_TIERS.indexOf(tier);
  return index > 0 ? (QUALITY_TIERS[index - 1] ?? null) : null;
}
