import { describe, expect, it } from "vitest";
import {
  classifyGpu,
  parseQualityParam,
  resolveTier,
  type DeviceSignals,
} from "@/game/quality/detect";
import { QUALITY_PROFILES, QUALITY_TIERS, lowerTier } from "@/game/quality/profiles";

describe("classifyGpu", () => {
  const cases: [string, ReturnType<typeof classifyGpu>][] = [
    ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)", "software"],
    ["llvmpipe (LLVM 15.0.7, 256 bits)", "software"],
    ["ANGLE (Intel, Intel(R) UHD Graphics (0x00009B41) Direct3D11 vs_5_0 ps_5_0, D3D11)", "integrated"],
    ["ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "integrated"],
    ["ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "integrated"],
    ["ANGLE (NVIDIA, NVIDIA GeForce MX250 Direct3D11 vs_5_0 ps_5_0, D3D11)", "entry"],
    ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)", "discrete"],
    ["ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)", "discrete"],
    ["ANGLE (AMD, AMD Radeon RX 6600 XT Direct3D11 vs_5_0 ps_5_0, D3D11)", "discrete"],
    ["ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "discrete"],
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", "apple"],
    ["Apple GPU", "apple"],
    ["Adreno (TM) 650", "mobile"],
    ["Mali-G78 MP14", "mobile"],
    ["", "unknown"],
  ];

  it.each(cases)("%s → %s", (renderer, expected) => {
    expect(classifyGpu(renderer)).toBe(expected);
  });
});

describe("resolveTier", () => {
  const device = (patch: Partial<DeviceSignals>): DeviceSignals => ({
    gpu: "unknown",
    coarsePointer: false,
    ...patch,
  });

  it("honours an explicit preference whatever the hardware", () => {
    expect(resolveTier("high", device({ gpu: "software" }))).toBe("high");
    expect(resolveTier("low", device({ gpu: "discrete" }))).toBe("low");
  });

  it("never asks a software renderer for more than low", () => {
    expect(resolveTier("auto", device({ gpu: "software" }))).toBe("low");
  });

  it("gives discrete desktop cards the full picture", () => {
    expect(resolveTier("auto", device({ gpu: "discrete" }))).toBe("high");
  });

  it("keeps entry and integrated GPUs on medium, low when memory is tight", () => {
    expect(resolveTier("auto", device({ gpu: "entry" }))).toBe("medium");
    expect(resolveTier("auto", device({ gpu: "integrated", deviceMemory: 8 }))).toBe("medium");
    expect(resolveTier("auto", device({ gpu: "integrated", deviceMemory: 4 }))).toBe("low");
  });

  it("treats phones conservatively", () => {
    expect(resolveTier("auto", device({ gpu: "mobile", coarsePointer: true, deviceMemory: 4 }))).toBe("low");
    expect(resolveTier("auto", device({ gpu: "mobile", coarsePointer: true, deviceMemory: 8 }))).toBe("medium");
    expect(resolveTier("auto", device({ gpu: "apple", coarsePointer: true }))).toBe("medium");
    expect(resolveTier("auto", device({ gpu: "unknown", coarsePointer: true }))).toBe("low");
  });
});

describe("parseQualityParam", () => {
  it("accepts the three tiers in any case and rejects the rest", () => {
    expect(parseQualityParam("HIGH")).toBe("high");
    expect(parseQualityParam("low")).toBe("low");
    expect(parseQualityParam("auto")).toBeNull();
    expect(parseQualityParam("ultra")).toBeNull();
    expect(parseQualityParam(null)).toBeNull();
  });
});

describe("quality profiles", () => {
  it("get monotonically more demanding from low to high", () => {
    const [low, medium, high] = QUALITY_TIERS.map((tier) => QUALITY_PROFILES[tier]);
    expect(low!.dpr.max).toBeLessThanOrEqual(medium!.dpr.max);
    expect(medium!.dpr.max).toBeLessThanOrEqual(high!.dpr.max);
    expect(low!.probe.bounces).toBeLessThanOrEqual(medium!.probe.bounces);
    expect(low!.planarReflection).toBeNull();
    expect(medium!.planarReflection!.scale).toBeLessThanOrEqual(high!.planarReflection!.scale);
  });

  it("keeps every DPR window valid", () => {
    for (const tier of QUALITY_TIERS) {
      const { min, max } = QUALITY_PROFILES[tier].dpr;
      expect(min).toBeGreaterThan(0);
      expect(min).toBeLessThanOrEqual(max);
    }
  });

  it("steps down one tier at a time and stops at low", () => {
    expect(lowerTier("high")).toBe("medium");
    expect(lowerTier("medium")).toBe("low");
    expect(lowerTier("low")).toBeNull();
  });
});
