"use client";

import { useCallback } from "react";
import { curtain } from "@/game/camera/curtain";

/**
 * The black layer between the scene and the interface. It is always mounted; the camera and
 * the phase changes ask it to dip whenever something on stage must change unseen.
 */
export function SceneCurtain() {
  const attach = useCallback((element: HTMLDivElement | null) => curtain.attach(element), []);
  return (
    <div
      ref={attach}
      className="pointer-events-none absolute inset-0 z-10 bg-ink"
      style={{ opacity: 0 }}
      aria-hidden="true"
      data-testid="scene-curtain"
    />
  );
}
