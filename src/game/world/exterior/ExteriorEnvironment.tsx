"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Object3D, PerspectiveCamera } from "three";
import type { QualityProfile } from "@/game/quality/profiles";
import { useExperience } from "@/store/experience";
import { useWorld } from "@/store/world";
import type { ExteriorRuntime } from "./runtime";

interface Props {
  /** Owned by whoever loaded the exterior; this component only drives it. */
  runtime: ExteriorRuntime;
  profile: QualityProfile;
  /** What only the screen ever draws (see ExteriorRuntime.warmUp): the same list for as long as the stage is the same. */
  apart: readonly Object3D[];
  /** Fired once the scene is compiled and its reflections captured: safe to show. */
  onReady: () => void;
}

/** React host of the exterior. All behaviour lives in ExteriorRuntime. */
export function ExteriorEnvironment({ runtime, profile, apart, onReady }: Props) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;

  useEffect(() => {
    runtime.listenToEntrance((open) => useWorld.getState().setEntranceOpen(open));
    return () => {
      runtime.listenToEntrance(() => {});
      useWorld.getState().setEntranceOpen(false);
    };
  }, [runtime]);

  const mirrorScale = profile.planarReflection?.scale ?? null;
  useEffect(() => {
    runtime.setMirrorScale(mirrorScale);
  }, [runtime, mirrorScale]);

  // Only after the warm-up is the scene allowed on screen, so the first visible frame is
  // already the final picture.
  const probeSize = profile.probe.size;
  const probeBounces = profile.probe.bounces;
  // The probe is a picture of the building from the plaza: it can only be taken while the
  // building is on stage. A change of quality made on a floor waits for the ride back down.
  const onGround = useWorld((state) => state.place === "ground");
  const warmed = useRef<string | null>(null);
  useEffect(() => {
    const settings = `${probeSize}:${probeBounces}`;
    if (!onGround || warmed.current === settings) return;
    let cancelled = false;
    const experience = useExperience.getState();

    runtime
      .warmUp(gl, scene, camera, { size: probeSize, bounces: probeBounces }, () => cancelled, experience.reportProgress, apart)
      .then((ready) => {
        if (!ready) return;
        warmed.current = settings;
        onReady();
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("[hq] exterior warm-up failed:", error);
        useExperience.getState().fail({
          kind: "renderer",
          message: "The building loaded, but the graphics card could not prepare it.",
          detail: error instanceof Error ? error.message : String(error),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [runtime, gl, scene, camera, probeSize, probeBounces, apart, onReady, onGround]);

  useFrame((state, delta) => {
    runtime.update(delta, state.gl, state.scene, state.camera);
  });

  return <primitive object={runtime.root} />;
}
