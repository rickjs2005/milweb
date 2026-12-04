import { create } from "zustand";
import { neighbourShot, SHOTS, type ShotId } from "@/game/camera/shots";

interface CameraState {
  /** The shot that should be on screen. The interface and the attract sequence both write it. */
  shot: ShotId;
  setShot: (shot: ShotId) => void;
  /** Steps through the shots, wrapping around. */
  cycle: (delta: number) => void;
}

export const useCamera = create<CameraState>()((set, get) => ({
  shot: SHOTS[0].id,
  setShot: (shot) => set({ shot }),
  cycle: (delta) => set({ shot: neighbourShot(get().shot, delta) }),
}));
