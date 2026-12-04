import { QUALITY_TIERS, type QualityPreference, type QualityTier } from "./profiles";

export type GpuClass =
  | "software"
  | "integrated"
  | "entry"
  | "discrete"
  | "apple"
  | "mobile"
  | "unknown";

export interface DeviceSignals {
  readonly gpu: GpuClass;
  /** Primary input is touch. */
  readonly coarsePointer: boolean;
  /** navigator.deviceMemory in GB (Chromium only). */
  readonly deviceMemory?: number;
}

const GPU_PATTERNS: readonly [GpuClass, RegExp][] = [
  ["software", /swiftshader|llvmpipe|softpipe|software|basic render/i],
  ["apple", /apple\s+m\d|apple\s+gpu|metal renderer:\s*apple/i],
  ["mobile", /adreno|mali|powervr|tegra|xclipse/i],
  ["entry", /geforce\s+mx\s?\d|geforce\s+gt\s?\d|geforce\s+\d{3}m\b/i],
  ["discrete", /\b(rtx|gtx)\s?\d|quadro|radeon\s+(rx|pro)\b|\barc(\(tm\))?\s+a\d{3}/i],
  ["integrated", /intel|iris|uhd graphics|hd graphics|radeon(\(tm\))?\s+(graphics|vega)/i],
];

/** Sorts an unmasked WebGL renderer string into a coarse performance class. */
export function classifyGpu(renderer: string): GpuClass {
  for (const [gpuClass, pattern] of GPU_PATTERNS) {
    if (pattern.test(renderer)) return gpuClass;
  }
  return "unknown";
}

/**
 * Picks the starting tier. It is only a first guess: the DPR governor keeps adjusting
 * resolution afterwards and, on "auto", drops a tier when the device still struggles.
 */
export function resolveTier(preference: QualityPreference, device: DeviceSignals): QualityTier {
  if (preference !== "auto") return preference;

  const memory = device.deviceMemory;
  switch (device.gpu) {
    case "software":
      return "low";
    case "discrete":
      return "high";
    case "apple":
      return device.coarsePointer ? "medium" : "high";
    case "entry":
      return "medium";
    case "integrated":
      return memory !== undefined && memory <= 4 ? "low" : "medium";
    case "mobile":
      return memory !== undefined && memory <= 4 ? "low" : "medium";
    case "unknown":
      return device.coarsePointer ? "low" : "medium";
  }
}

/** `?quality=low|medium|high` overrides everything for a single visit (testing, diagnosis). */
export function parseQualityParam(value: string | null | undefined): QualityTier | null {
  if (!value) return null;
  const normalized = value.toLowerCase();
  return (QUALITY_TIERS as readonly string[]).includes(normalized)
    ? (normalized as QualityTier)
    : null;
}
