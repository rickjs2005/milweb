import { create } from "zustand";
import type { PlanPoint } from "@/game/staff/navigation";
import type { Origin } from "@/game/world/lobby/plan";
import { isFloorId, type FloorId } from "@/game/world/places";

/**
 * The reception (23 Dec 2026, Rick's brief "Recepção 01"; 24 Dec 2026, "Fachada e térreo" and "Stephany Bernardi"): where
 * the visitor has decided to go, what they are only looking at, what is being said to them, and whether they would rather
 * be left alone. Four things that never stand for one another:
 *
 *   destination   a floor confirmed, by a click, a tap or a key. The miniature, the line in the floor, the plate by
 *                 the lifts, their cabins and the words all read it from here, so there is one at a time.
 *   preview       a floor pointed at. It is shown, and it changes nothing: taken away, what was confirmed is what is
 *                 shown again.
 *   line          what whoever receives is saying, while a panel of theirs is open. Ending it ends no destination.
 *   call          the lift that was called, from the panel between the two doors or by walking up to one of them, and
 *                 whether it is there yet. One at a time: the other door says nothing.
 *
 * Nothing in here moves anybody: a ride is asked for where it always was (store/world.ts, `requestTravel`).
 *
 * Whoever guides a visitor uses this, and only this: `destination` and `preview` to know, `look` to show a floor without
 * deciding on it, `confirm` to light the way, `cancel` for the visitor who asks for it, `chosen.count` to hear of it.
 */

/** What she says. The words are the dictionary's (`lobby.lines`); what can be answered to each is the panel's. */
export const LINES = [
  // How a conversation begins: the first of all, another one, one asked for from the menu, one with a floor decided on, one
  // with the lift already there for it, one with somebody back from a floor, one with somebody whose floor would not open.
  "open", "again", "called", "marked", "ready", "returned", "unavailable",
  // Its three ways, and the rest of them.
  "works", "tour", "contacts", "more", "floors",
  // What a visitor may be after, as they would say it.
  "recommend", "sites", "videos", "ai", "artistic", "does", "process", "redo", "quote", "recruiting", "hurry", "book", "exit", "nature",
] as const;
export type LineId = (typeof LINES)[number];

/** What a visitor may be after, by what it is about: each is answered by the line of the same name. */
export const GROUPS = {
  works: ["sites", "videos", "ai", "artistic"],
  rick: ["does", "process", "redo", "quote", "recruiting", "contacts"],
  house: ["recommend", "hurry", "book", "exit", "nature"],
} as const satisfies Readonly<Record<string, readonly LineId[]>>;
export type GroupId = keyof typeof GROUPS;
export const GROUP_IDS = Object.keys(GROUPS) as readonly GroupId[];
export type RequestId = (typeof GROUPS)[GroupId][number];
/** All of them, in the order they are read. */
export const REQUESTS: readonly RequestId[] = GROUP_IDS.flatMap((group) => GROUPS[group] as readonly RequestId[]);

/** The lines a conversation begins with: there is nothing behind them to go back to. */
export const ROOTS: readonly LineId[] = ["open", "again", "called", "marked", "ready", "returned", "unavailable"];

/**
 * What is said out in the room, with nothing open: it asks nothing, and goes by itself.
 *   alone, away  goodbye to whoever would rather look around alone: from her desk, and from anywhere else
 *   come, here   going to the miniature together, and before it for the first time
 *   there        the miniature, shown from where she is: there is no going there together
 *   follow       a floor decided on beside her: the line, once
 *   door, book   what she has just pointed at
 */
export type CaptionId = "alone" | "away" | "come" | "here" | "there" | "follow" | "door" | "book";

/** The floor each request leads to, when it leads to one. */
export const LEADS: Readonly<Partial<Record<LineId, FloorId>>> = { works: "projects", sites: "projects", videos: "media", ai: "lab", artistic: "sketches" };

/** Who called a lift: the panel's button, or somebody who walked right up to a door. */
export type Caller = "panel" | "door";

interface LobbyState {
  destination: FloorId | null;
  /** Where it was last chosen from, and how many times one has been: the scene answers each. */
  chosen: { readonly from: Origin; readonly at: PlanPoint | null; readonly count: number };
  preview: FloorId | null;
  /** The last floor confirmed, whether or not it still is: a directory opens on it. */
  last: FloorId | null;
  line: LineId;
  /** The lines this conversation has been through, the last one last: what "Back" goes back to. */
  trail: readonly LineId[];
  /** How many times something new has been said: a gesture asked for by an older one finds another number. */
  turn: number;
  /** Whether they have talked: called again, she asks what is needed instead of introducing herself again. */
  met: boolean;
  /** Whether the visitor would rather be left alone: no wave and no invitation from then on, until they go with her. */
  quiet: boolean;
  /** How many times they have said so: she says goodbye to each. */
  parted: number;
  /** Whether she is on her way to the miniature with the visitor, or there with them; and which of the two. */
  escort: boolean;
  arrived: boolean;
  /** What is said once in a visit, and has been. */
  said: { readonly here: boolean; readonly follow: boolean };
  /** The floor the visitor has come back from, until she has asked about another. */
  visited: FloorId | null;
  caption: { readonly id: CaptionId; readonly turn: number } | null;
  /** A floor that would not open the last time it was asked for, and whether she has said so: the list of the floors goes on saying it. */
  lost: FloorId | null;
  owned: boolean;
  /** `ready`: the cabin is there, its door open or opening. */
  call: { readonly cabin: number; readonly by: Caller; readonly ready: boolean } | null;
  /** How many lifts have been called: each is heard once. */
  calls: number;

  /** Looks at a floor in a directory, or at none. */
  look: (floor: FloorId | null) => void;
  /** Decides on a floor. `at` is where the visitor was: the line in the floor lights from there. */
  confirm: (floor: FloorId, from: Origin, at: PlanPoint | null) => void;
  /** Gives the destination up. */
  cancel: () => void;
  /** Her panel has just opened: the visitor came to her, or called her from the menu. */
  greet: (from?: "near" | "menu") => void;
  say: (line: LineId) => void;
  /** To what was being said before this. */
  back: () => void;
  /** Would rather look around alone; `away` when she is not at her desk. */
  leaveAlone: (away?: boolean) => void;
  /** Goes to the miniature with her. */
  accompany: () => void;
  /** The two of them are at the miniature: it is the visitor's from there. */
  arrive: () => void;
  /** Whatever she was doing with the visitor is over. */
  dismiss: () => void;
  tell: (id: CaptionId) => void;
  hush: () => void;
  /** Calls the lifts: `cabin` is the one that answers. Asked again of the same one, it is the same call. */
  callLift: (cabin: number, by?: Caller) => void;
  /** The one that was called is there. */
  liftReady: () => void;
  dropCall: () => void;
  /** A ride has begun: whatever was shown for it is done. */
  depart: () => void;
  /** A ride ended on a floor: the visitor has seen it. */
  visit: (floor: FloorId) => void;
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
  trail: [],
  turn: 0,
  met: false,
  quiet: false,
  parted: 0,
  escort: false,
  arrived: false,
  said: { here: false, follow: false },
  visited: null,
  caption: null,
  lost: null,
  owned: false,
  call: null,
  calls: 0,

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
    // A lift that has answered goes on waiting: whoever steps into it is taken to the floor decided on now.
    set({
      destination: floor,
      last: floor,
      preview: null,
      caption: null,
      lost: lost === floor ? null : lost,
      chosen: { from, at: at ? { x: at.x, z: at.z } : null, count: chosen.count + 1 },
    });
  },
  cancel: () => set({ destination: null, preview: null, call: null }),
  greet: (from = "near") => {
    const { met, lost, owned, turn, destination, visited, call } = get();
    // The lifts are at the other end of the room, and a call lapses on the way to her desk: with one of them there, it is from the
    // menu that she has been called. Nobody is told about it who has not asked: its own sign says so.
    const line: LineId = lost && !owned ? "unavailable" : call?.ready ? "ready" : destination ? "marked" : visited ? "returned" : from === "menu" ? "called" : met ? "again" : "open";
    set({ line, trail: [], turn: turn + 1, met: true, owned: owned || lost !== null, visited: null, caption: null, preview: null });
  },
  say: (line) => {
    const { line: now, trail, turn } = get();
    set({ line, trail: now === line ? trail : [...trail, now], turn: turn + 1, preview: null });
  },
  back: () => {
    const { trail, turn, destination, call } = get();
    const before = trail.at(-1) ?? "again";
    // Back at the beginning, she does not introduce herself a second time, nor say again what would not open; and she does not
    // speak of a way that has been given up since, nor of a lift that has gone.
    const over = before === "open" || before === "unavailable" || (before === "marked" && !destination) || (before === "ready" && !call?.ready);
    const line: LineId = !over ? before : before === "ready" && destination ? "marked" : "again";
    set({ line, trail: trail.slice(0, -1), turn: turn + 1, preview: null });
  },
  leaveAlone: (away = false) => {
    const turn = get().turn + 1;
    set({ quiet: true, escort: false, preview: null, parted: get().parted + 1, turn, caption: { id: away ? "away" : "alone", turn } });
  },
  accompany: () => {
    const turn = get().turn + 1;
    set({ escort: true, arrived: false, quiet: false, preview: null, turn, caption: { id: "come", turn } });
  },
  arrive: () => {
    if (get().escort) set({ arrived: true });
  },
  dismiss: () => {
    if (get().escort) set({ escort: false });
  },
  tell: (id) => {
    const { said } = get();
    // Once in a visit: from there the line in the floor and the note in the corner say it.
    if ((id === "here" && said.here) || (id === "follow" && said.follow)) return;
    const turn = get().turn + 1;
    set({ caption: { id, turn }, turn, said: { here: said.here || id === "here", follow: said.follow || id === "follow" } });
  },
  hush: () => {
    if (get().caption) set({ caption: null });
  },
  callLift: (cabin, by = "panel") => {
    const { call, calls } = get();
    if (call?.cabin === cabin) return;
    // Whoever has walked up to a door has it open for them: there is nothing to wait for.
    set({ call: { cabin, by, ready: by === "door" }, calls: calls + 1 });
  },
  liftReady: () => {
    const { call } = get();
    if (call && !call.ready) set({ call: { ...call, ready: true } });
  },
  dropCall: () => {
    if (get().call) set({ call: null });
  },
  depart: () => set({ destination: null, preview: null, call: null, caption: null, escort: false, lost: null }),
  visit: (visited) => set({ visited }),
  miss: (to) => {
    if (isFloorId(to)) set({ lost: to, owned: false });
  },
  leave: () => set({ destination: null, preview: null, call: null, caption: null, escort: false }),
}));
