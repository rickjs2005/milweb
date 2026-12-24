import { create } from "zustand";
import type { PlanPoint } from "@/game/staff/navigation";
import type { Origin } from "@/game/world/lobby/plan";
import { isFloorId, type FloorId } from "@/game/world/places";

/**
 * The reception (23 Dec 2026, Rick's brief "Recepção 01"): where the visitor has decided to go, what they are
 * only looking at, what is being said to them, and whether they would rather be left alone. Four things that
 * never stand for one another:
 *
 *   destination   a floor confirmed, by a click, a tap or a key. The miniature's strip, the line in the floor,
 *                 the plate by the lifts and the words all read it from here, so there is one at a time.
 *   preview       a floor pointed at in a directory. It is shown, and it changes nothing: taken away, what was
 *                 confirmed is what is shown again.
 *   line          what whoever receives is saying, while a panel of theirs is open. Ending it ends no destination.
 *   call          the lift called from the panel between the two doors, and the one of them that answered.
 *
 * Nothing in here moves anybody: a ride is asked for where it always was (store/world.ts, `requestTravel`).
 */

/** What she says. The words are the dictionary's (`lobby.lines`); what can be answered to each is the panel's. */
export const LINES = [
  "open", "again", "requests", "model", "floors", "route", "hurry", "recommend", "sites", "videos", "ai", "artistic", "recruiting", "contacts", "quote", "exit", "nature", "unavailable",
] as const;
export type LineId = (typeof LINES)[number];

/** What a visitor may be after, as they would say it: each is answered by the line of the same name. */
export const REQUESTS = ["recommend", "sites", "videos", "ai", "artistic", "recruiting", "contacts", "quote", "hurry", "exit", "nature"] as const satisfies readonly LineId[];
export type RequestId = (typeof REQUESTS)[number];

/** What is said out in the room, with nothing open: it asks nothing, and goes by itself. */
export type CaptionId = "alone" | "come" | "here";

/** The floor each request leads to, when it leads to one. */
export const LEADS: Readonly<Partial<Record<LineId, FloorId>>> = { sites: "projects", videos: "media", ai: "lab", artistic: "sketches" };

interface LobbyState {
  destination: FloorId | null;
  /** Where it was last chosen from, and how many times one has been: the scene answers each. */
  chosen: { readonly from: Origin; readonly at: PlanPoint | null; readonly count: number };
  preview: FloorId | null;
  /** The last floor confirmed, whether or not it still is: a directory opens on it. */
  last: FloorId | null;
  line: LineId;
  /** How many times something new has been said: a gesture asked for by an older one finds another number. */
  turn: number;
  /** Whether they have talked: called again, she asks what is needed instead of beginning again. */
  met: boolean;
  /** Whether the visitor would rather be left alone: no wave, no invitation, until they call. */
  quiet: boolean;
  /** Whether she is on her way to the miniature with the visitor, or there with them. */
  escort: boolean;
  caption: { readonly id: CaptionId; readonly turn: number } | null;
  /** A floor that would not open the last time it was asked for. */
  lost: FloorId | null;
  call: { readonly cabin: number; readonly count: number } | null;

  /** Looks at a floor in a directory, or at none. */
  look: (floor: FloorId | null) => void;
  /** Decides on a floor. `at` is where the visitor was: the line in the floor lights from there. */
  confirm: (floor: FloorId, from: Origin, at: PlanPoint | null) => void;
  /** Gives the destination up. */
  cancel: () => void;
  /** Her panel has just opened: the visitor came to her, or called her. */
  greet: () => void;
  say: (line: LineId) => void;
  /** Would rather look around alone. */
  leaveAlone: () => void;
  /** Goes to the miniature with her. */
  accompany: () => void;
  /** Whatever she was doing with the visitor is over. */
  dismiss: () => void;
  tell: (id: CaptionId) => void;
  hush: () => void;
  /** Calls the lifts: `cabin` is the one that answers. */
  callLift: (cabin: number) => void;
  dropCall: () => void;
  /** A ride has begun: whatever was shown for it is done. */
  depart: () => void;
  /** A ride to `to` ended, and where it was going did not open. */
  miss: (to: string) => void;
  /** Off the ground floor, or out of the game: nothing of this goes on, nor comes back late. */
  leave: () => void;
}

const NOWHERE = { from: "model", at: null, count: 0 } as const;

export const useLobby = create<LobbyState>()((set, get) => ({
  destination: null,
  chosen: NOWHERE,
  preview: null,
  last: null,
  line: "open",
  turn: 0,
  met: false,
  quiet: false,
  escort: false,
  caption: null,
  lost: null,
  call: null,

  look: (preview) => {
    if (get().preview !== preview) set({ preview });
  },
  confirm: (floor, from, at) => {
    const { chosen, lost, destination } = get();
    // The same again is no new choice: nothing goes out and comes on for it.
    if (destination === floor) {
      set({ preview: null, last: floor });
      return;
    }
    set({ destination: floor, last: floor, preview: null, call: null, caption: null, lost: lost === floor ? null : lost, chosen: { from, at: at ? { x: at.x, z: at.z } : null, count: chosen.count + 1 } });
  },
  cancel: () => set({ destination: null, preview: null, call: null }),
  greet: () => {
    const { met, lost, turn } = get();
    // Called, she is back to receiving: whoever asked to be left alone has come to her.
    set({ line: lost ? "unavailable" : met ? "again" : "open", turn: turn + 1, met: true, quiet: false, caption: null, preview: null });
  },
  say: (line) => set({ line, turn: get().turn + 1, preview: null, ...(line === "floors" ? { lost: null } : {}) }),
  leaveAlone: () => set({ quiet: true, escort: false, preview: null, turn: get().turn + 1, caption: { id: "alone", turn: get().turn + 1 } }),
  accompany: () => set({ escort: true, preview: null, turn: get().turn + 1, caption: { id: "come", turn: get().turn + 1 } }),
  dismiss: () => {
    if (get().escort) set({ escort: false });
  },
  tell: (id) => set({ caption: { id, turn: get().turn + 1 }, turn: get().turn + 1 }),
  hush: () => {
    if (get().caption) set({ caption: null });
  },
  callLift: (cabin) => set({ call: { cabin, count: (get().call?.count ?? 0) + 1 } }),
  dropCall: () => {
    if (get().call) set({ call: null });
  },
  depart: () => set({ destination: null, preview: null, call: null, caption: null, escort: false, lost: null }),
  miss: (to) => {
    if (isFloorId(to)) set({ lost: to });
  },
  leave: () => set({ destination: null, preview: null, call: null, caption: null, escort: false }),
}));
