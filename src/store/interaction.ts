import { create } from "zustand";
import { clipAfter, clipBySlug } from "@/data/portfolio";
import type { Interactable } from "@/game/interaction/interactables";
import type { StaffId } from "@/data/characters";
import type { FloorId } from "@/game/world/places";

/** What a visitor says to the receptionist's question: show me the building, or I am in a hurry. */
export type DeskAnswer = "tour" | "hurry";

/** What, used, sits the visitor down in the cinema of the media floor: a poster, or the seats themselves. */
const watches = (target: Interactable | null): boolean => target?.kind === "clip" || target?.kind === "cinema";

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
  /**
   * What the visitor answered the receptionist, when they did from her hello (does she show them
   * the building, or is it quick?); null when they came to the desk and she asks there.
   */
  desk: DeskAnswer | null;
  /**
   * The film the big screen of the media floor is playing (its slug), or null. It is on while
   * the visitor sits in the cinema: from a poster, that film; from the seats, the programme.
   */
  film: string | null;
  /** Whether the film is held where it is. */
  paused: boolean;
  /**
   * Whether the host of the lounge has sat down with the visitor: the scene says so, and the
   * conversation's panel waits for it before it asks anything.
   */
  hosted: boolean;
  /**
   * Which picture of its piece the screen the visitor stands at is showing: 0 its own, then the
   * piece's other screens in order. The scene says so.
   */
  screen: number;
  /**
   * The picture of an open piece that its panel has picked for the wall's screen to show (0 its
   * own, then the others), or null while nobody has picked: the screen then goes through them.
   */
  frame: number | null;
  /** A technology asked for in the Lab (its panel, or a piece's sheet), or null. */
  tech: string | null;
  /** What the Lab's core is lighting because somebody asked ("piece:<slug>", "tech:<name>", or ""). The scene says so. */
  core: string;
  /** The station of the Research Lab the visitor is at, or "". The scene says so. */
  station: string;
  /** The cinema's lights (the media floor): up, down while a film plays, or on their way. The scene says so. */
  lights: "up" | "down" | "going";
  /** The poster of the cinema's foyer that is playing its film for whoever stands at it, or null. The scene says so. */
  trailer: string | null;
  /** The last thing that was opened in another tab, and how many have been: the scene answers each. */
  opened: { readonly target: Interactable; readonly count: number } | null;
  /**
   * Somewhere the visitor asked to be taken, or null: a project chosen in the index, or what a
   * floor's guide offers (a piece, a category of film, the core, the counter). `match` is the
   * thing's id, or an exhibit's slug. The scene takes the visitor there — up in the lift if they
   * are elsewhere —, stands them facing it and opens it.
   */
  visit: { readonly place: FloorId; readonly match: string; readonly escort?: StaffId } | null;
  /**
   * Somebody of the floor the visitor asked to come over (a specialist calling the director): the
   * scene sends them, and clears it.
   */
  called: StaffId | null;
  setTarget: (target: Interactable | null) => void;
  setPointed: (pointed: Interactable | null) => void;
  setHosted: (hosted: boolean) => void;
  setScreen: (screen: number) => void;
  setFrame: (frame: number | null) => void;
  setTech: (tech: string | null) => void;
  setCore: (core: string) => void;
  setStation: (station: string) => void;
  setCinema: (lights: "up" | "down" | "going", trailer: string | null) => void;
  /** Opens the desk with the visitor's answer to the receptionist's question already given. */
  askDesk: (answer: DeskAnswer, desk: Interactable) => void;
  /** Uses a thing: opens its panel — and, in the cinema of the media floor, puts a film on. */
  use: (target: Interactable) => void;
  /** A thing that leads out of the building has just been opened (see `openSocial`). */
  markOpened: (target: Interactable) => void;
  close: () => void;
  stopFilm: () => void;
  /** The next film of the programme (or, with -1, the one before), round again at the ends. */
  nextFilm: (step: number) => void;
  /** Puts a film of the programme on, chosen by name (the bar's programme). */
  chooseFilm: (slug: string) => void;
  setPaused: (paused: boolean) => void;
  /** Asks the scene to take the visitor to a thing and open it: a project of the index (its slug), or what a guide offers. */
  requestVisit: (match: string, place?: FloorId, escort?: StaffId) => void;
  /** Asks somebody of the floor to come over to the visitor. */
  call: (id: StaffId) => void;
  /** The scene has sent them. */
  clearCall: () => void;
  /** The scene has taken the visitor there, or given up. */
  clearVisit: () => void;
  /** Nothing within reach, nothing open, nothing playing (the visitor left the game). */
  reset: () => void;
}

export const useInteraction = create<InteractionState>()((set, get) => ({
  target: null,
  pointed: null,
  panel: null,
  desk: null,
  film: null,
  paused: false,
  opened: null,
  visit: null,
  called: null,
  hosted: false,
  screen: 0,
  frame: null,
  tech: null,
  core: "",
  station: "",
  lights: "up",
  trailer: null,
  setHosted: (hosted) => {
    if (get().hosted !== hosted) set({ hosted });
  },
  setScreen: (screen) => {
    if (get().screen !== screen) set({ screen });
  },
  setFrame: (frame) => {
    if (get().frame !== frame) set({ frame });
  },
  setTech: (tech) => {
    if (get().tech !== tech) set({ tech });
  },
  setCore: (core) => {
    if (get().core !== core) set({ core });
  },
  setStation: (station) => {
    if (get().station !== station) set({ station });
  },
  setCinema: (lights, trailer) => {
    if (get().lights !== lights || get().trailer !== trailer) set({ lights, trailer });
  },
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
    // A panel that opens has picked nothing yet.
    if (!watches(target)) {
      set({ panel: target, frame: null, tech: null, desk: null });
      return;
    }
    // A poster puts its own film on; the seats, whatever is on — or the programme from its start.
    const film = target.kind === "clip" ? (target.slug ?? null) : (get().film ?? target.slug ?? null);
    set({ panel: target, frame: null, tech: null, film, paused: false });
  },
  markOpened: (target) => set({ opened: { target, count: (get().opened?.count ?? 0) + 1 } }),
  close: () => {
    const { panel } = get();
    if (!panel) return;
    // Getting up from the cinema ends the film.
    if (watches(panel)) set({ panel: null, frame: null, tech: null, film: null, paused: false });
    else set({ panel: null, frame: null, tech: null, desk: null });
  },
  askDesk: (answer, desk) => set({ panel: desk, frame: null, tech: null, desk: answer }),
  stopFilm: () => {
    if (get().film) set({ film: null, paused: false });
  },
  nextFilm: (step) => {
    const next = clipAfter(get().film, step);
    if (next) set({ film: next.slug, paused: false });
  },
  chooseFilm: (slug) => {
    if (clipBySlug(slug)) set({ film: slug, paused: false });
  },
  setPaused: (paused) => {
    if (get().paused !== paused) set({ paused });
  },
  requestVisit: (match, place = "projects", escort) => set({ visit: escort ? { place, match, escort } : { place, match } }),
  call: (id) => set({ called: id }),
  clearCall: () => {
    if (get().called !== null) set({ called: null });
  },
  clearVisit: () => {
    if (get().visit !== null) set({ visit: null });
  },
  reset: () => set({ target: null, pointed: null, panel: null, desk: null, film: null, paused: false, hosted: false, screen: 0, frame: null, tech: null, core: "", station: "", visit: null, called: null }),
}));
