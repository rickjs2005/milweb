"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import type { PerspectiveCamera } from "three";
import { useCamera } from "@/store/camera";
import { useExperience } from "@/store/experience";
import { CameraRigController } from "./rig";
import { CASTING_SHOT, SHOTS, shotIndex } from "./shots";

/** After physics and the player (their positions are this frame's), before the world. */
export const CAMERA_PRIORITY = -2;

/** React host of the camera rig: tells it which phase the experience is in. */
export function CameraRig() {
  const phase = useExperience((state) => state.phase);
  const shot = useCamera((state) => state.shot);
  const [rig] = useState(() => new CameraRigController(CASTING_SHOT));

  useEffect(() => () => rig.dispose(), [rig]);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (phase === "select") {
      rig.enterCinematic(CASTING_SHOT, { reducedMotion, cameraIsPresence: false });
    } else if (phase === "tour") {
      rig.enterCinematic(SHOTS[shotIndex(useCamera.getState().shot)]!, {
        reducedMotion,
        cameraIsPresence: true,
        onShotEnd: () => useCamera.getState().cycle(1),
      });
    } else if (phase === "playing") {
      rig.enterFollow(reducedMotion);
    } else {
      rig.rest(CASTING_SHOT);
    }
  }, [phase, rig]);

  useEffect(() => {
    if (useExperience.getState().phase === "tour") rig.showShot(SHOTS[shotIndex(shot)]!);
  }, [shot, rig]);

  useFrame((state, delta) => {
    rig.update(state.camera as PerspectiveCamera, state.pointer, state.size.width / state.size.height, delta);
  }, CAMERA_PRIORITY);

  return null;
}
