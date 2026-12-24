import { create } from "zustand";
import { inDuet, sideAt, type DuetDevice, type Side } from "@/data/duet";
import { clipBySlug, worksOf } from "@/data/portfolio";
import { NO_FILTER, routeWorks, stageOf, type ArchiveFilter, type RouteId } from "@/data/stage";
import { interactablesAt, interactableById, type Interactable } from "@/game/interaction/interactables";
import { useCrew } from "@/store/crew";
import { playerLink } from "@/game/player/link";
import { hasLayers } from "@/game/world/floors/projects/layers";
import { hasHappened, marksOf, type Moment } from "@/game/world/floors/projects/tries";
import { atStage } from "@/game/world/floors/projects/views";
import { useInteraction } from "@/store/interaction";
import { useWorld } from "@/store/world";

/**
 * The exhibition of the Projects floor (22 Dec 2026, "Projetos v2"; 23 Dec, "Projetos 03"): which work has the
 * stage, what the visitor does to it, who of the floor has the word, and the way back. One work at a time, and one
 * voice; the last one chosen by hand is the one that stays. What is tried here is only ever this page's: nothing
 * is sent, saved or asked of anybody.
 *
 * Who has the word (`turn`) is decided here and nowhere else. A turn has a number: whatever was asked for in an
 * older one — a colleague on their way, a remark about to be made — finds another number when it comes, and is
 * nobody's. A remark is made only once what it speaks of has come to rest (`confirm`), and once.
 */

/** A small simulation: which side of it is looked at, how many, and whether the one thing in it has been moved. */
export interface Sim {
  readonly view: number;
  readonly count: number;
  readonly moved: boolean;
}
const SIMS: Readonly<Record<string, Sim>> = {
  "rjs-laticinios": { view: 0, count: 1, moved: false },
  "loja-iphone": { view: 0, count: 1, moved: false },
};
export const simOf = (slug: string): Sim => SIMS[slug] ?? { view: 0, count: 0, moved: false };

export type BenchView = "screens" | "layers";
export type Device = "desktop" | "tablet" | "phone";

export type Voice = "sofia" | "caio";
/** Free, somebody has offered something, somebody shows the way, something is being tried, and the way back. */
export type Phase = "free" | "offer" | "guide" | "demo" | "back";
/** What is being said: the words are the scripts' (data/scripts.ts, data/duet.ts) and the dictionary's (`stage.lines`). */
export type LineId = "opens" | "coming" | "tries" | "shows" | "again" | "screens" | "layers" | "phone" | "noticed" | "ask" | "chosen" | "offer" | "test" | "both";

export interface Turn {
  readonly id: number;
  readonly phase: Phase;
  readonly voice: Voice | null;
  readonly line: LineId | null;
  /** The work the line is about. */
  readonly about: string;
  /** Asked over by the visitor, and not there yet: only they may take the word next. */
  readonly passage: Voice | null;
}
const SILENT = { phase: "free", voice: null, line: null, passage: null } as const;

/** What is said out in the room (interface/play/ShowPanels.tsx, ShowCue): it holds nobody. */
export type ShowCue = { readonly id: "welcome" | "called" | "way"; readonly who: Voice };

/** The places the line on the floor leads to (floors/projects/FloorLine.ts), and what waits at its end. */
export type LeadTo = "stage" | "bench" | "board";
export interface Lead {
  readonly to: LeadTo;
  readonly wants: "work" | "duet" | "bench" | "archive";
}

/** Two paints of the car: the first touched, the second, and whether they are side by side. */
export interface Paints {
  readonly a: number | null;
  readonly b: number | null;
  readonly on: boolean;
}
const NO_PAINTS: Paints = { a: null, b: null, on: false };

export interface DuetState {
  /** Where the brass piece is on its rail: 0 at the product, 1 at the company. */
  readonly at: number;
  readonly device: DuetDevice;
  /** Caio's help on a phone's page was offered, and declined: it is not offered again. */
  readonly refused: boolean;
  /** Which of the two have been looked at, this time. */
  readonly seen: readonly Side[];
  /** Pages that did not come, as "side:device". */
  readonly lost: readonly string[];
}
/** With one page missing there is nothing to compare; without the phone's, the comparison is the computer's. */
export const cannotCompare = (duet: DuetState): boolean => duet.lost.some((page) => page.endsWith(":desktop"));
export const noPhones = (duet: DuetState): boolean => duet.lost.some((page) => page.endsWith(":phone"));
const DUET_REST: DuetState = { at: 0.5, device: "desktop", refused: false, seen: [], lost: [] };

interface ShowState {
  /** The work on the stage. Kept while the page lives. */
  slug: string;
  /** The one before it: where whoever ends their visit may go back to. */
  before: string | null;
  /** The place of it that is up, or -1 for the work as it rests. */
  step: number;
  /** One control from an end of it to the other (0 to 1): of a dial, or of the line between two states. */
  progress: number;
  sim: Sim;
  /** The plan laid over the model (ATELIER VERTEX). */
  plan: boolean;
  /** A part of it held apart from the rest (AUREX TIMEPIECES), or null. */
  part: number | null;
  paints: Paints;
  /** What the panel really shows (Exhibition.report): a choice is done when its picture is up, and not before. */
  applied: string;
  /** A picture that was chosen and did not come: the choice went back to the one before it. */
  trouble: boolean;
  bench: BenchView;
  device: Device;
  /** How far the layers on the bench stand from one another (0 to 1). */
  spread: number;
  duet: DuetState;
  route: RouteId | null;
  /** What to go back to, in order: a sheet or the bench opened from the stage gives the stage back. */
  trail: readonly Interactable[];
  /** Which control of the stage's sheet opened what was over it: the focus goes back there. */
  origin: string | null;
  /** How many times the work has changed: an answer to an older one is nobody's. */
  version: number;
  turn: Turn;
  /** What has been seen of the work on the stage, where it came to rest (tries.ts). */
  seen: readonly string[];
  cue: ShowCue | null;
  lead: Lead | null;
  /** Pointed at, by Sofia's hand or by what the visitor is about to choose: the line is lit that way, and nothing more. */
  hint: LeadTo | null;
  /** Walked to along the line: what the bench opens when the visitor uses it, in place of the stage's own work. */
  awaits: Lead["wants"] | null;
  /** The welcome has been said, or is no longer due. */
  met: boolean;
  /** Something of the floor has been opened by now: the way in no longer has to be offered. */
  begun: boolean;
  /** The visitor is by the lifts, and not at the stage or past it. */
  hall: boolean;
  /** The archive as it was left: what was asked of it, and how far down its list. */
  archive: { readonly filter: ArchiveFilter; readonly scroll: number };

  /** Puts a work on the stage and opens it; `by`, with whoever has just been asked for. */
  open: (slug: string, by?: Voice) => void;
  /** Puts it there, and no more (a card of the archive looked at). */
  put: (slug: string) => void;
  go: (step: number) => void;
  drag: (progress: number) => void;
  simulate: (sim: Partial<Sim>) => void;
  /** Everything of this work as it was before it was touched. */
  reset: () => void;
  togglePlan: () => void;
  hold: (part: number | null) => void;
  /** The two paints chosen, side by side, or one of them again. */
  compare: (on: boolean) => void;
  /** A hand is on a control, or has left it. */
  grab: (on: boolean) => void;
  /** What the controls came to rest at. Told by a clock (REST); tests tell it themselves. */
  confirm: () => void;
  /** The scene says what is up, and which picture did not come. */
  report: (showing: string, failed: string | null) => void;

  /** Caio is asked over, by name or by a yes: no second question. */
  callCaio: () => void;
  /** He is there, and what he needs is up. `turn` is the one he was asked in. */
  arrive: (turn: number) => void;
  /** He goes back to what he was at. */
  dismiss: () => void;
  /** Whoever speaks stops, now; and nobody begins again unasked. */
  hush: () => void;

  toBench: (bench?: BenchView) => void;
  setBench: (bench: BenchView) => void;
  setDevice: (device: Device) => void;
  setSpread: (spread: number) => void;
  toDuet: (by?: Voice | null) => void;
  slide: (at: number) => void;
  face: (side: Side) => void;
  setDuetDevice: (device: DuetDevice) => void;
  /** The scene says which of its pages did not come. */
  reportDuet: (lost: readonly string[]) => void;
  /** "How does it fit a phone?": Sofia offers Caio's help; and the answer to it. */
  askPhone: () => void;
  answerPhone: (yes: boolean) => void;

  toDossier: () => void;
  /** Another work's whole sheet, from one to the next: what it goes back to is that work's own. */
  turnTo: (slug: string) => void;
  toQuote: () => void;
  toArchive: () => void;
  keepArchive: (archive: Partial<{ filter: ArchiveFilter; scroll: number }>) => void;
  startRoute: (route: RouteId) => void;
  /** The next of the route, or out of it at its end. */
  onRoute: () => void;
  leaveRoute: () => void;
  /** Lights the floor's line to a place, and says so: walked to, or opened from here. */
  leadTo: (lead: Lead) => void;
  openLead: () => void;
  /** They are there: the light goes out, and what they came for opens when they use the place. */
  reachLead: () => void;
  dropLead: () => void;
  say: (cue: ShowCue | null) => void;
  settleIn: () => void;
  /** The floor is left: nothing late comes back to it. The work on the stage stays. */
  leave: () => void;
}

const FIRST = worksOf("projects").find((work) => work.featured)?.slug ?? worksOf("projects")[0]?.slug ?? "";
const TOUCHED = { step: -1, progress: 0, plan: false, part: null, paints: NO_PAINTS, trouble: false, spread: 0.6, device: "desktop" as Device, bench: "screens" as BenchView } as const;
/** How long a control is left alone before it has come to rest (milliseconds). */
export const REST = 450;
/** The work that is compared in quiet: the portfolio's own two versions. Nobody speaks of it unasked. */
export const isQuietWork = (slug: string): boolean => stageOf(slug)?.prop === "divider";

/** The work's own thing on the floor: where its screen hangs. */
export const stationOf = (slug: string): Interactable | undefined => interactablesAt("projects").find((item) => item.kind === "exhibit" && item.slug === slug);
/** Something opened over the stage, that is no place of the floor. */
const over = (kind: "dossier" | "inspect" | "duet", slug: string): Interactable => ({ id: `${kind}:${slug}`, place: "projects", kind, position: [0, 0, 0], radius: 0, index: stationOf(slug)?.index ?? 0, slug });
/** Whether the visitor would rather go about alone: one preference for the whole building (store/crew.ts). */
export const isQuiet = (): boolean => useCrew.getState().quiet;

/** What has just been closed over something else that comes back. */
let closing: Interactable | null = null;
/** The work Caio was asked about before it was open: he comes with it. */
let bringing: string | null = null;

export const useShow = create<ShowState>()((set, get) => {
  let clock: ReturnType<typeof setTimeout> | null = null;
  let held = false;
  /** The last place confirmed, and what has been remarked on: of this work, in this turn. */
  let last = "";
  let told = new Set<string>();
  /** The last sample whose picture was really up. */
  let good = -1;

  const word = (turn: Partial<Omit<Turn, "id">>, same = false) => {
    const now = get().turn;
    set({ turn: { ...now, ...turn, id: same ? now.id : now.id + 1 } });
  };
  /** Nobody has the word; and whatever was on its way to being said is not. */
  const silence = (phase: Phase = "free") => word({ ...SILENT, phase, about: get().slug });
  const stop = () => {
    if (clock) clearTimeout(clock);
    clock = null;
  };
  /** A control was moved: it has come to rest when it is left alone for a while, and no hand is on it. */
  const touch = () => {
    stop();
    if (!held) clock = setTimeout(() => get().confirm(), REST);
  };
  const forget = () => {
    stop();
    held = false;
    last = "";
    told = new Set();
    good = -1;
  };

  const change = (slug: string) => {
    if (get().slug === slug) return;
    forget();
    set({ slug, before: get().slug, ...TOUCHED, applied: "", seen: [], sim: simOf(slug), version: get().version + 1 });
    silence();
  };
  const moment = (): Moment => {
    const { slug, step, progress, sim, plan, part, paints } = get();
    return { slug, step, progress, sim, plan, part, compared: paints.on };
  };
  /** From the stage to something over it, and the stage to come back to. */
  const step = (target: Interactable | undefined) => {
    if (!target) return;
    const { panel } = useInteraction.getState();
    if (panel?.kind === "exhibit" && typeof document !== "undefined") set({ origin: document.activeElement?.getAttribute("data-testid") ?? null });
    if (panel?.place === "projects" && (panel.kind === "exhibit" || panel.kind === "inspect" || panel.kind === "dossier" || panel.kind === "duet") && panel.id !== target.id) set({ trail: [...get().trail, panel] });
    useInteraction.getState().use(target);
  };

  /** The bench's two pages, once the brass piece or the choice of device has come to rest. */
  const confirmDuet = () => {
    const { duet, turn } = get();
    const side = sideAt(duet.at);
    const key = `${side}:${duet.device}`;
    if (key === last) return;
    last = key;
    if (!side) return;
    const seen = [...new Set([...duet.seen, side])];
    set({ duet: { ...duet, seen } });
    if (isQuiet() || turn.passage) return;
    const slug = side === "product" ? "kavita-drones" : "kavita-institucional";
    if (turn.voice === "sofia" && turn.phase === "guide") word({ line: "chosen", about: slug }, true);
    else if (turn.voice === "caio" && turn.phase === "demo") {
      const both = hasHappened({ ...moment(), slug: "kavita-institucional" }, new Set(seen.map((each) => `duet:${each}`)));
      if (duet.device === "phone") word({ line: "phone", about: slug }, true);
      else if (both && !told.has("both")) {
        told.add("both");
        word({ line: "both", about: slug }, true);
      }
    }
  };

  return {
    slug: FIRST,
    before: null,
    ...TOUCHED,
    applied: "",
    sim: simOf(FIRST),
    duet: DUET_REST,
    route: null,
    trail: [],
    origin: null,
    version: 0,
    turn: { id: 0, ...SILENT, about: FIRST },
    seen: [],
    cue: null,
    lead: null,
    hint: null,
    awaits: null,
    met: false,
    begun: false,
    hall: true,
    archive: { filter: NO_FILTER, scroll: 0 },

    open: (slug, by) => {
      const station = stationOf(slug);
      if (!station || !stageOf(slug)) return;
      bringing = by === "caio" ? slug : null;
      set({ trail: [], lead: null });
      // Chosen by hand, off the route: the route is over.
      const { route } = get();
      if (route && !routeWorks(route).includes(slug)) set({ route: null });
      const interaction = useInteraction.getState();
      // Before the stage already, or with a work open on it: this one comes up as they stand. From anywhere else, behind a dip.
      const here = useWorld.getState().place === "projects" && (interaction.panel?.kind === "exhibit" || atStage(playerLink.position.x, playerLink.position.z));
      if (here) {
        change(slug);
        interaction.use(station);
      } else interaction.requestVisit(slug, "projects");
    },
    put: (slug) => {
      if (stageOf(slug)) change(slug);
    },
    go: (index) => {
      const work = stageOf(get().slug);
      if (!work) return;
      const end = work.steps.length - 1;
      const at = Math.max(-1, Math.min(end, index));
      set({ step: at, part: null, trouble: false, ...(work.control === "dial" || work.control === "pair" ? { progress: at <= 0 ? 0 : at / Math.max(1, end) } : {}) });
      if (work.prop === "paint" && at >= 0) {
        // The first touched is A; another is B, and takes the place of the B before it.
        const { a, b, on } = get().paints;
        set({ paints: a === null ? { a: at, b: null, on: false } : at === a ? { a, b, on: false } : { a, b: at, on } });
      }
      touch();
    },
    drag: (progress) => {
      const work = stageOf(get().slug);
      if (!work || !Number.isFinite(progress)) return;
      const at = Math.min(1, Math.max(0, progress));
      // Two paints side by side: what is dragged is the line between them, and the choice stays.
      if (work.prop === "paint") set({ progress: at });
      else set({ progress: at, step: Math.round(at * (work.steps.length - 1)), ...(at < 0.35 ? { part: null } : {}) });
      touch();
    },
    simulate: (sim) => {
      set({ sim: { ...get().sim, ...sim } });
      touch();
    },
    reset: () => {
      const said = told.has("shows");
      const { turn } = get();
      stop();
      last = "";
      good = -1;
      set({ ...TOUCHED, bench: get().bench, device: get().device, sim: simOf(get().slug), seen: [] });
      if (said && turn.voice === "caio" && turn.phase === "demo" && !isQuiet()) word({ line: "again" }, true);
    },
    togglePlan: () => {
      set({ plan: !get().plan });
      touch();
    },
    hold: (part) => {
      set({ part: get().part === part ? null : part, ...(part !== null && get().progress < 0.6 ? { progress: 1, step: (stageOf(get().slug)?.steps.length ?? 1) - 1 } : {}) });
      touch();
    },
    compare: (on) => {
      const { paints } = get();
      if (on && (paints.a === null || paints.b === null)) return;
      set({ paints: { ...paints, on }, progress: on ? 0.5 : 0 });
      touch();
    },
    grab: (on) => {
      held = on;
      if (on) stop();
      else touch();
    },
    confirm: () => {
      stop();
      if (useInteraction.getState().panel?.kind === "duet") {
        confirmDuet();
        return;
      }
      const now = moment();
      const key = JSON.stringify([now, get().seen]);
      if (key === last) return;
      last = key;
      const seen = [...new Set([...get().seen, ...marksOf(now)])];
      set({ seen });
      const { turn } = get();
      // Asked in silence, Caio answers what he was asked, and no more.
      if (turn.voice !== "caio" || turn.phase !== "demo" || turn.passage || told.has("shows") || isQuiet()) return;
      if (!hasHappened(now, new Set(seen))) return;
      told.add("shows");
      word({ line: "shows" }, true);
    },
    report: (showing, failed) => {
      const { step: at, applied, slug, paints } = get();
      if (showing !== applied) {
        set({ applied: showing });
        const up = /^step:(\d+)$/.exec(showing);
        if (up) good = Number(up[1]);
      }
      if (failed !== `step:${at}` || stageOf(slug)?.prop !== "paint") return;
      // The sample stays the one that is really up: the choice that brought nothing is taken back.
      const a = paints.a === at ? (good >= 0 ? good : null) : paints.a;
      set({ step: good, trouble: true, paints: { a, b: null, on: false } });
    },

    callCaio: () => {
      const { slug } = get();
      const kind = useInteraction.getState().panel?.kind;
      // The two pages of Kavita are his on the bench, wherever he is asked about them.
      if (kind !== "duet" && slug === "kavita-institucional") {
        get().toDuet("caio");
        return;
      }
      stop();
      word({ phase: "demo", voice: "caio", line: "coming", about: slug, passage: "caio" });
      if (kind !== "duet") last = "";
    },
    arrive: (id) => {
      const { turn, slug } = get();
      // Asked in another turn, or no longer awaited: the word is not his.
      if (turn.id !== id || turn.passage !== "caio") return;
      if (useInteraction.getState().panel?.kind === "duet") {
        word({ line: "test", passage: null }, true);
        return;
      }
      // Whoever has already done it is not told how to.
      const done = !isQuiet() && hasHappened(moment(), new Set([...get().seen, ...marksOf(moment())]));
      if (done) told.add("shows");
      word({ line: done ? "shows" : "tries", about: slug, passage: null }, true);
    },
    dismiss: () => silence("back"),
    hush: () => {
      useCrew.getState().stayQuiet();
      silence();
      set({ cue: null });
    },

    toBench: (bench = "screens") => {
      set({ bench: bench === "layers" && !hasLayers(get().slug) ? "screens" : bench });
      step(over("inspect", get().slug));
    },
    setBench: (bench) => {
      set({ bench });
      if (get().turn.voice === "caio" && !isQuiet()) word({ line: bench === "layers" ? "layers" : "screens", about: get().slug }, true);
    },
    setDevice: (device) => {
      set({ device, bench: "screens" });
      if (get().turn.voice === "caio" && !isQuiet()) word({ line: device === "phone" ? "phone" : device === "tablet" ? "noticed" : "screens", about: get().slug }, true);
    },
    setSpread: (spread) => set({ spread: Math.min(1, Math.max(0, spread)) }),
    toDuet: (by = "sofia") => {
      const { slug, duet } = get();
      stop();
      last = "";
      // The page one comes from is the one that is lit; from anywhere else, neither is.
      const at = useInteraction.getState().panel?.kind === "exhibit" && inDuet(slug) ? (slug === "kavita-drones" ? 0 : 1) : 0.5;
      set({ duet: { ...DUET_REST, at, refused: duet.refused }, lead: null, cue: null });
      told.delete("both");
      step(over("duet", "kavita"));
      if (by === "caio") word({ phase: "demo", voice: "caio", line: "coming", about: get().slug, passage: "caio" });
      else if (by && !isQuiet()) word({ phase: "guide", voice: "sofia", line: "ask", about: get().slug, passage: null });
      else silence("demo");
    },
    slide: (at) => {
      if (!Number.isFinite(at)) return;
      set({ duet: { ...get().duet, at: Math.min(1, Math.max(0, at)) } });
      touch();
    },
    face: (side) => {
      set({ duet: { ...get().duet, at: side === "product" ? 0 : 1 } });
      touch();
    },
    setDuetDevice: (device) => {
      set({ duet: { ...get().duet, device } });
      touch();
    },
    reportDuet: (lost) => {
      const { duet, turn } = get();
      const now = { ...duet, lost };
      // Without a phone's page, it is the computer's that stays up; without a computer's, nobody pretends to compare.
      set({ duet: noPhones(now) ? { ...now, device: "desktop" } : now });
      if (cannotCompare(now)) silence("demo");
      else if (noPhones(now) && turn.voice) word({ phase: "demo", voice: "caio", line: "noticed", passage: null });
    },
    askPhone: () => {
      if (get().duet.refused || noPhones(get().duet)) return;
      word({ phase: "offer", voice: "sofia", line: "offer", passage: null });
    },
    answerPhone: (yes) => {
      if (yes) {
        get().callCaio();
        return;
      }
      // Declined: said once, and not asked again. Sofia goes back to the page that is looked at.
      set({ duet: { ...get().duet, refused: true } });
      const side = sideAt(get().duet.at);
      word({ phase: "guide", voice: "sofia", line: side ? "chosen" : "ask", about: side === "company" ? "kavita-institucional" : "kavita-drones", passage: null });
    },

    toDossier: () => step(over("dossier", get().slug)),
    turnTo: (slug) => {
      if (!stageOf(slug)) return;
      change(slug);
      const station = stationOf(slug);
      set({ trail: get().trail.map((from) => (from.kind === "exhibit" && station ? station : from)), route: null });
      useInteraction.getState().use(over("dossier", slug));
    },
    toQuote: () => step(interactableById("quote:projects")),
    toArchive: () => step(interactableById("archive:projects")),
    keepArchive: (archive) => set({ archive: { ...get().archive, ...archive } }),
    startRoute: (route) => {
      const [first] = routeWorks(route);
      if (!first) return;
      set({ route });
      get().open(first);
      set({ route });
    },
    onRoute: () => {
      const { route, slug } = get();
      if (!route) return;
      const works = routeWorks(route);
      const next = works[works.indexOf(slug) + 1];
      if (!next) {
        set({ route: null });
        return;
      }
      get().open(next);
      set({ route });
    },
    leaveRoute: () => set({ route: null }),
    leadTo: (lead) => {
      useInteraction.getState().close();
      set({ lead, awaits: null, cue: { id: "way", who: "sofia" }, met: true });
    },
    openLead: () => {
      const { lead, slug } = get();
      if (!lead) return;
      set({ lead: null, cue: null });
      if (lead.wants === "duet") get().toDuet();
      else if (lead.wants === "bench") get().toBench();
      else if (lead.wants === "archive") get().toArchive();
      else get().open(slug);
    },
    reachLead: () => {
      const { lead } = get();
      get().dropLead();
      if (lead) set({ awaits: lead.wants });
    },
    dropLead: () => {
      const { lead, cue } = get();
      if (lead || cue?.id === "way") set({ lead: null, cue: cue?.id === "way" ? null : cue });
    },
    say: (cue) => set({ cue, ...(cue?.id === "way" ? {} : { lead: null }) }),
    settleIn: () => {
      if (!get().met || get().cue) set({ met: true, cue: null });
    },
    leave: () => {
      forget();
      set({ ...TOUCHED, applied: "", seen: [], sim: simOf(get().slug), duet: { ...DUET_REST, refused: get().duet.refused }, trail: [], route: null, cue: null, lead: null, hint: null, awaits: null, hall: true });
      silence();
    },
  };
});

/** The work after this one on the visitor's route, or null at its end (or with none). */
export function nextOnRoute(route: RouteId | null, slug: string): string | null {
  if (!route) return null;
  const works = routeWorks(route);
  const at = works.indexOf(slug);
  return at < 0 ? null : (works[at + 1] ?? null);
}

/** The film of a work's site, where the catalogue has one. */
export const filmOf = (slug: string) => worksOf("projects").find((work) => work.slug === slug)?.films.flatMap((name) => clipBySlug(name) ?? [])[0] ?? null;


/** Who speaks first of what has just been opened: Sofia of a work, Caio at his bench, nobody to whoever would rather be alone. */
function opened(now: Interactable, before: Interactable | null): void {
  const { turn, slug, bench } = useShow.getState();
  const word = (next: Partial<Omit<Turn, "id">>) => useShow.setState({ turn: { ...turn, ...SILENT, about: slug, ...next, id: turn.id + 1 } });
  if (now.kind === "exhibit") {
    // Back from its public sheet, with Caio still in it: that was what he asked for.
    if (before?.kind === "dossier" && before.slug === slug && turn.phase === "demo") {
      useShow.setState({ seen: [...new Set([...useShow.getState().seen, "dossier"])] });
      useShow.getState().simulate({});
      return;
    }
    // Back from anything else opened over it: as it was left, and nobody asks again.
    const back = closing !== null || (before !== null && ["inspect", "duet", "dossier"].includes(before.kind));
    if (bringing === slug) {
      bringing = null;
      word({});
      useShow.getState().callCaio();
    } else if (back) word({ phase: "back" });
    else if (isQuiet() || isQuietWork(slug)) word({});
    else word({ phase: "guide", voice: "sofia", line: "opens" });
  } else if (now.kind === "inspect") {
    if (isQuiet()) word({ phase: "demo" });
    else word({ phase: "demo", voice: "caio", line: bench === "layers" ? "layers" : "screens" });
  }
}

/**
 * What opens and closes, seen from here: a panel is the visitor's own doing and goes before any line; a
 * work opened at its screen on the wall takes the stage; and what was opened over the stage gives it back.
 */
useInteraction.subscribe((now, before) => {
  if (now.panel === before.panel) return;
  const show = useShow.getState();
  if (now.panel) {
    if (show.cue || show.lead || show.hint || show.awaits || !show.met) useShow.setState({ cue: null, lead: null, hint: null, awaits: null, met: true });
    if (now.panel.place !== "projects") return;
    if (!["guide", "lift"].includes(now.panel.kind) && !show.begun) useShow.setState({ begun: true });
    if (now.panel.kind === "exhibit" && now.panel.slug && now.panel.slug !== show.slug) {
      show.put(now.panel.slug);
      if (show.route && !routeWorks(show.route).includes(now.panel.slug)) useShow.setState({ route: null });
    }
    opened(now.panel, before.panel ?? closing);
    closing = null;
    return;
  }
  const { trail } = useShow.getState();
  if (before.panel?.place === "projects" && trail.length > 0 && !now.visit) {
    useShow.setState({ trail: trail.slice(0, -1) });
    closing = before.panel;
    now.use(trail[trail.length - 1]!);
    return;
  }
  if (trail.length > 0) useShow.setState({ trail: [] });
  // Everything closed: whoever was speaking has stopped, and Caio goes back to his bench.
  if (before.panel?.place === "projects" && (show.turn.voice || show.turn.phase !== "free")) show.dismiss();
});
