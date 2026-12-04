import { create } from "zustand";

/**
 * Whether the loading screen still covers the scene completely. While it does, the scene loads
 * and compiles but does not draw: nobody can see it, and the loading screen gets the whole
 * graphics card.
 */
interface IntroState {
  covering: boolean;
  set: (patch: { covering: boolean }) => void;
  reset: () => void;
}

export const useIntro = create<IntroState>()((set) => ({
  covering: true,
  set: (patch) => set(patch),
  reset: () => set({ covering: true }),
}));
