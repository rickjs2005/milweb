import { create } from "zustand";
import { clipAfter, clipBySlug, worksOf } from "@/data/portfolio";
import { openingExperiment } from "@/game/world/floors/lab/experiments";
import type { Interactable } from "@/game/interaction/interactables";
import type { StaffId } from "@/data/characters";
import type { FloorId } from "@/game/world/places";

/** What a visitor says to the receptionist's question: show me the building, or I am in a hurry. */
export type DeskAnswer = "tour" | "hurry";

/**
 * The experiment the Lab's gallery shows before anybody has chosen: My Company AI, whose picture
 * says what it is from across the hall and whose action is the plainest of the six — or the
 * first, in a catalogue without it.
 */
export const FIRST_EXPERIMENT = openingExperiment(
  worksOf("lab").map((work) => work.slug),
  null,
  null,
  "my-company-ai",
);

/** Nothing made at the Lab's pit: the exercise as it is opened. */
const NO_HOLE = { mass: null, radius: null, before: null, runs: 0 } as const;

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
  /**
   * The experiment the Lab's gallery shows (its slug): one identifier for its long panel, the
   * small picture lit on its bench, the module of the intelligence that stands for it and the
   * interface's own list. It is kept while the page lives: whoever comes back finds what they left.
   */
  experiment: string;
  /**
   * Where it was last chosen from, and how many times it has been: at the gallery's bench, or
   * from the intelligence (somebody of the floor showing a connection). The scene sends a pulse
   * of light down the copper between the two, from the one to the other, each time.
   */
  chosen: { readonly from: "bench" | "core"; readonly count: number };
  /** Whether "how I built it" is open in the gallery: it takes the panel's place, and Escape closes it first. */
  sheet: boolean;
  /**
   * Whether the gallery's camera has arrived square before its panel: the interface is laid on
   * the panel from then on (play/ShowcasePanel.tsx). The scene says so.
   */
  surface: boolean;
  /** Whether the gallery's interface covers the whole screen (a narrow one): the panel behind it is not seen, and stops tracing. The interface says so. */
  covered: boolean;
  /**
   * The black hole made at the Lab's pit with a line of Python (lab/Hole.ts, HolePanel.tsx): the
   * mass last run, in Suns, and the radius of the horizon Python returned for it, in kilometres —
   * Python's own number, never one worked out here —; the run before it with another mass, to
   * compare with; and how many runs there have been since the exercise was opened. It lasts as
   * long as the exercise is open: leaving closes the hole, and whoever comes back starts again.
   */
  hole: {
    readonly mass: number | null;
    readonly radius: number | null;
    readonly before: { readonly mass: number; readonly radius: number } | null;
    readonly runs: number;
  };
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
  /** Chooses the experiment the Lab's gallery shows. Nothing happens for a slug the Lab does not have. */
  chooseExperiment: (slug: string, from?: "bench" | "core") => void;
  setSheet: (sheet: boolean) => void;
  setSurface: (surface: boolean) => void;
  setCovered: (covered: boolean) => void;
  /** Sends a pulse of light down the copper from the gallery's bench to the pit, for the experiment shown (it leads there). */
  pulseExperiment: () => void;
  /**
   * Python has returned `radius` kilometres for a mass of `mass` Suns: the scene forms the hole,
   * or changes its size. Nothing happens unless the exercise is open — an answer that comes after
   * it was left is nobody's.
   */
  formHole: (mass: number, radius: number) => void;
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
  experiment: FIRST_EXPERIMENT,
  chosen: { from: "bench", count: 0 },
  sheet: false,
  surface: false,
  covered: false,
  hole: NO_HOLE,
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
  chooseExperiment: (slug, from = "bench") => {
    if (!worksOf("lab").some((work) => work.slug === slug)) return;
    if (get().experiment === slug && from === get().chosen.from) return;
    set({ experiment: slug, chosen: { from, count: get().chosen.count + 1 } });
  },
  setSheet: (sheet) => {
    if (get().sheet !== sheet) set({ sheet });
  },
  setSurface: (surface) => {
    if (get().surface !== surface) set({ surface });
  },
  setCovered: (covered) => {
    if (get().covered !== covered) set({ covered });
  },
  pulseExperiment: () => set({ chosen: { from: "bench", count: get().chosen.count + 1 } }),
  formHole: (mass, radius) => {
    if (get().panel?.kind !== "hole" || !Number.isFinite(mass) || !Number.isFinite(radius) || radius <= 0) return;
    const now = get().hole;
    // The run to compare with is the last one with another mass: the same mass again changes nothing of it.
    const before = now.mass !== null && now.radius !== null && now.mass !== mass ? { mass: now.mass, radius: now.radius } : now.before;
    set({ hole: { mass, radius, before, runs: now.runs + 1 } });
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
      set({ panel: target, frame: null, tech: null, desk: null, sheet: false, surface: false, covered: false, hole: NO_HOLE });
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
    else set({ panel: null, frame: null, tech: null, desk: null, sheet: false, surface: false, covered: false, hole: NO_HOLE });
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
  reset: () => set({ target: null, pointed: null, panel: null, desk: null, film: null, paused: false, hosted: false, screen: 0, frame: null, tech: null, sheet: false, surface: false, covered: false, hole: NO_HOLE, core: "", station: "", visit: null, called: null }),
}));
