"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DprGovernor } from "@/game/quality/dpr-governor";
import { resolveTier, type DeviceSignals } from "@/game/quality/detect";
import {
  QUALITY_PROFILES,
  lowerTier,
  type QualityPreference,
  type QualityProfile,
} from "@/game/quality/profiles";
import { renderTelemetry } from "@/game/quality/telemetry";
import { WorldRoot } from "@/game/world/WorldRoot";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useExperience } from "@/store/experience";
import { useIntro } from "@/store/intro";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";
import { SceneErrorBoundary } from "./SceneErrorBoundary";

const UNKNOWN_DEVICE: DeviceSignals = { gpu: "unknown", coarsePointer: false };

const startingDpr = (profile: QualityProfile) =>
  Math.max(profile.dpr.min, Math.min(profile.dpr.max, window.devicePixelRatio || 1));

interface GovernorProps {
  profile: QualityProfile;
  /** The profile is an automatic step down: the new governor begins at the ratio the last one reached. */
  demoted: boolean;
  onDprChange: (dpr: number) => void;
  onStruggle: () => void;
}

/** Runs the adaptive pixel ratio from inside the render loop. */
function QualityGovernor({ profile, demoted, onDprChange, onStruggle }: GovernorProps) {
  const governor = useMemo(
    () =>
      new DprGovernor({
        ...profile.dpr,
        deviceDpr: window.devicePixelRatio || 1,
        start: demoted && renderTelemetry.dpr > 0 ? renderTelemetry.dpr : undefined,
      }),
    [profile, demoted],
  );
  const reported = useRef(false);
  // Another floor is another picture: what the last one could not hold is worth trying again.
  const place = useWorld((state) => state.place);
  useEffect(() => governor.relax(), [governor, place]);

  useEffect(() => {
    reported.current = false;
    renderTelemetry.dpr = governor.dpr;
    onDprChange(governor.dpr);
  }, [governor, onDprChange]);

  useFrame((_, delta) => {
    const next = governor.sample(delta * 1000);
    renderTelemetry.fps = governor.fps;
    if (next !== null) {
      renderTelemetry.dpr = next;
      onDprChange(next);
    }
    if (governor.struggling && !reported.current) {
      reported.current = true;
      onStruggle();
    }
  });

  return null;
}

/** A lost WebGL context becomes a visible, retryable error instead of a frozen frame. */
function ContextGuard() {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const canvas = gl.domElement;
    const onLost = (event: Event) => {
      event.preventDefault();
      // A code, not a sentence: the error screen says it in the visitor's language.
      useExperience.getState().fail({ kind: "context-lost", code: "memory" });
    };
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [gl]);

  return null;
}

export default function ExperienceCanvas() {
  const device = useExperience((state) => state.device);
  const quality = useSettings((state) => state.quality);
  const override = useSettings((state) => state.tierOverride);
  // While the opening sequence hides this scene completely, it loads and compiles but does
  // not draw: the planet gets the whole graphics card.
  const covered = useIntro((state) => state.covering);
  const label = useDictionary().scene.label;
  const locale = useLocale();

  // Automatic step-downs, remembered per preference: changing the setting starts fresh.
  const [demotion, setDemotion] = useState<{ quality: QualityPreference; steps: number }>({
    quality,
    steps: 0,
  });

  const tier = useMemo(() => {
    if (override) return override;
    let resolved = resolveTier(quality, device ?? UNKNOWN_DEVICE);
    if (quality === "auto" && demotion.quality === "auto") {
      for (let step = 0; step < demotion.steps; step += 1) {
        resolved = lowerTier(resolved) ?? resolved;
      }
    }
    return resolved;
  }, [device, quality, override, demotion]);

  const profile = QUALITY_PROFILES[tier];
  const [dpr, setDpr] = useState(() => startingDpr(profile));

  useEffect(() => {
    useSettings.getState().setActiveTier(tier);
  }, [tier]);

  const handleStruggle = useCallback(() => {
    if (quality !== "auto" || override) return;
    setDemotion((current) => ({
      quality,
      steps: (current.quality === quality ? current.steps : 0) + 1,
    }));
  }, [quality, override]);

  return (
    <SceneErrorBoundary>
      <Canvas
        role="img"
        aria-label={label}
        dpr={dpr}
        frameloop={covered ? "never" : "always"}
        gl={{ antialias: true, alpha: false, stencil: false, powerPreference: "high-performance" }}
        camera={{ fov: 38, near: 0.1, far: 600, position: [0, 1.7, 40] }}
      >
        <ContextGuard />
        <QualityGovernor
          profile={profile}
          demoted={!override && quality === "auto" && demotion.quality === "auto" && demotion.steps > 0}
          onDprChange={setDpr}
          onStruggle={handleStruggle}
        />
        <WorldRoot profile={profile} locale={locale} />
      </Canvas>
    </SceneErrorBoundary>
  );
}
