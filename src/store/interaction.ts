import { create } from "zustand";
import type { Interactable } from "@/game/interaction/interactables";

interface InteractionState {
  /** What pressing the key would use right now; null when nothing is within reach. */
  target: Interactable | null;
  /** What is open on screen: the lift's panel, a piece of work, the desk… null when nothing is. */
  panel: Interactable | null;
  /** The film the big screen of the media floor is playing (its slug), or null. */
  film: string | null;
  setTarget: (target: Interactable | null) => void;
  /** Uses a thing: opens its panel, or — for a poster of the media floor — plays or stops its film. */
  use: (target: Interactable) => void;
  close: () => void;
  stopFilm: () => void;
  /** Nothing within reach, nothing open, nothing playing (the visitor left the game). */
  reset: () => void;
}

export const useInteraction = create<InteractionState>()((set, get) => ({
  target: null,
  panel: null,
  film: null,
  setTarget: (target) => {
    if (get().target !== target) set({ target });
  },
  use: (target) => {
    if (target.kind === "clip") {
      set({ film: get().film === target.slug ? null : (target.slug ?? null) });
      return;
    }
    set({ panel: target });
  },
  close: () => {
    if (get().panel) set({ panel: null });
  },
  stopFilm: () => {
    if (get().film) set({ film: null });
  },
  reset: () => set({ target: null, panel: null, film: null }),
}));
