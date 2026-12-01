import { create } from "zustand";
import type { Interactable } from "@/game/interaction/interactables";

interface InteractionState {
  /** What pressing the key would use right now; null when nothing is within reach. */
  target: Interactable | null;
  /**
   * A thing that leads to one of Rick's networks, pointed at from wherever the visitor stands (a
   * mouse over it, or a finger's tap on it); null when nothing is. It goes before `target`.
   */
  pointed: Interactable | null;
  /** What is open on screen: the lift's panel, a piece of work, the desk… null when nothing is. */
  panel: Interactable | null;
  /** The film the big screen of the media floor is playing (its slug), or null. */
  film: string | null;
  /** The last thing that was opened in another tab, and how many have been: the scene answers each. */
  opened: { readonly target: Interactable; readonly count: number } | null;
  setTarget: (target: Interactable | null) => void;
  setPointed: (pointed: Interactable | null) => void;
  /** Uses a thing: opens its panel, or — for a poster of the media floor — plays or stops its film. */
  use: (target: Interactable) => void;
  /** A thing that leads out of the building has just been opened (see `openSocial`). */
  markOpened: (target: Interactable) => void;
  close: () => void;
  stopFilm: () => void;
  /** Nothing within reach, nothing open, nothing playing (the visitor left the game). */
  reset: () => void;
}

export const useInteraction = create<InteractionState>()((set, get) => ({
  target: null,
  pointed: null,
  panel: null,
  film: null,
  opened: null,
  setTarget: (target) => {
    if (get().target !== target) set({ target });
  },
  setPointed: (pointed) => {
    if (get().pointed !== pointed) set({ pointed });
  },
  use: (target) => {
    // What leads out of the building opens no panel here: its address opens, in another tab,
    // straight from the visitor's key or click (a browser lets only those open a tab).
    if (target.kind === "social") return;
    if (target.kind === "clip") {
      set({ film: get().film === target.slug ? null : (target.slug ?? null) });
      return;
    }
    set({ panel: target });
  },
  markOpened: (target) => set({ opened: { target, count: (get().opened?.count ?? 0) + 1 } }),
  close: () => {
    if (get().panel) set({ panel: null });
  },
  stopFilm: () => {
    if (get().film) set({ film: null });
  },
  reset: () => set({ target: null, pointed: null, panel: null, film: null }),
}));
