import { create } from "zustand";
import type { CategoryId } from "@/data/categories";
import { clipBySlug, walkBySlug } from "@/data/portfolio";
import { another, recommend } from "@/data/recommend";
import { interactableById, type Interactable } from "@/game/interaction/interactables";
import { filmClock } from "@/game/world/floors/film";
import { soundOffer } from "@/game/world/floors/studio/hearing";
import { walkLink } from "@/game/world/floors/studio/link";
import { useInteraction, watching } from "@/store/interaction";
import { useSettings } from "@/store/settings";

/**
 * The people of the media floor and the visitor (Rick's brief of 22 Dec 2026, "Direção dos
 * personagens"): Lara, who edits and here directs the scene, Andre at the desk, and the visitor, who
 * decides. One conversation at a time: a line somebody says in the room (`cue`), the scene being
 * directed before the set's camera (`take`), or the talk with Andre (`talk`). The film's own time and
 * place stay the player's (store/interaction.ts); what is kept here is only what to put back.
 *
 * Nothing here is a model of language: every line is the dictionary's, every choice does something.
 */
export type CrewId = "lara" | "andre";
/** The two ways the scene is framed: the whole studio, or the face. */
export type Shot = "wide" | "close";
export const SHOTS = ["wide", "close"] as const;
export const otherShot = (shot: Shot): Shot => (shot === "wide" ? "close" : "wide");

/** What somebody says in the room, with what can be answered (interface/play/CrewCue.tsx). It holds nobody: whoever walks on, walks on. */
export type Cue =
  /** Lara, once a visit, from the set's door; and the same three ways when the visitor calls them. */
  | { readonly id: "invite" | "called"; readonly who: "lara" }
  /** The set's door is lit: walked to, or its picture opened from here. */
  | { readonly id: "way"; readonly who: "lara" }
  /** Stopped on the strip for the first time. */
  | { readonly id: "strip"; readonly who: "lara" }
  /** A film was closed: another like it, or another kind. */
  | { readonly id: "ended"; readonly who: "andre"; readonly slug: string; readonly next: string | null }
  /** The scene is over: a finished film, for whoever wants one. */
  | { readonly id: "after"; readonly who: "andre"; readonly slug: string };

/** The scene being directed. */
export interface Take {
  /** Framing it; Lara asking Andre for it; it is on the big screen; the two in turn. */
  readonly stage: "frame" | "handoff" | "result" | "compare";
  /** The framing chosen, or null while nobody has chosen. */
  readonly shot: Shot | null;
  /** The visitor walked straight to the set, with no invitation taken. */
  readonly direct: boolean;
  /** The two pictures: not asked for, asked of the scene, on hand — or not to be had on this device. */
  readonly stills: "none" | "asked" | "ready" | "unavailable";
  /** Which of the two is up while they are compared (or shown), and whether the visitor holds it there. */
  readonly shown: Shot;
  readonly held: boolean;
  /** Whose line it is. */
  readonly speaking: CrewId;
}

/** Andre spoken to: what he asks. */
export type Talk =
  | { readonly step: "kinds" }
  /** Called over a film: the scene, another film, or back to it. */
  | { readonly step: "called" }
  | { readonly step: "offer"; readonly slug: string }
  | { readonly step: "made"; readonly slug: string };

/** The same few seconds of a film without its sound, and then with it. */
export interface SoundTest {
  readonly from: number;
  readonly to: number;
  /** The moment the visitor had held the film at: where it goes back to. */
  readonly back: number;
  readonly phase: "without" | "with";
}

/** A film the visitor was watching when they called somebody: what is put back when they are done. */
export interface Kept {
  readonly panel: Interactable;
  readonly film: string;
  readonly time: number;
  readonly paused: boolean;
  /** The strip's film then: another chosen since is the visitor's latest choice, and stays. */
  readonly walk: string;
}

/** What is known of how a film was made, or how the studio works in general, asked for: the board on the wall lights it. */
export interface Making {
  readonly slug: string;
  readonly what: "edition" | "process";
}

/** What somebody is doing where they are (the dictionary's `studio.crew.doing`). */
export type Doing = "door" | "set" | "light" | "desk" | "walking" | "with";

interface CrewState {
  /** The visitor would rather go about alone: nobody speaks until they are called. Kept while the page lives. */
  quiet: boolean;
  /** The invitation has been made, or is no longer due (the visitor found something to do by themselves). */
  met: boolean;
  cue: Cue | null;
  /** How many lines there have been: whoever waits on one knows when it is no longer it. */
  turn: number;
  /** Lara is leading the visitor to the set: its door is lit. */
  guiding: boolean;
  take: Take | null;
  talk: Talk;
  /** A film somebody has put forward: lit on the wall, its picture on the big screen. */
  pick: string | null;
  making: Making | null;
  kept: Kept | null;
  /** The films the difference a sound makes has been offered of; and the stretch it is being offered of now. */
  offered: readonly string[];
  hearing: { readonly slug: string; readonly from: number; readonly to: number } | null;
  test: SoundTest | null;
  /** The browser would not play the film: said, and left held. */
  blocked: boolean;
  /** Who the visitor is by, and what they were found doing. The scene says so. */
  near: { readonly who: CrewId; readonly doing: Doing } | null;

  say: (cue: Cue) => void;
  dismiss: () => void;
  /** No invitation any more: the visitor is already at something. */
  settleIn: () => void;
  stayQuiet: () => void;
  callTeam: () => void;
  /** "Direct a scene", taken: the door is lit, and there are two ways to it. */
  invited: () => void;
  walkThere: () => void;
  stopGuiding: () => void;
  /** Before the set's camera, from wherever the visitor is. */
  preview: () => void;
  frame: (shot: Shot) => void;
  send: () => void;
  /** The scene's answer: the two pictures are taken, or cannot be. */
  stillsTaken: (ok: boolean) => void;
  /** Andre has the line, then the screen. (The room's own clock says when: studio/conduct.ts.) */
  passOn: () => void;
  arrive: () => void;
  /** The two in turn; or one of them held. */
  compare: (hold?: Shot) => void;
  flip: () => void;
  repeat: () => void;
  finish: () => void;
  /** Andre, spoken to from anywhere in the room. */
  askAndre: (talk?: Talk) => void;
  choose: (category: CategoryId) => void;
  offer: (slug: string) => void;
  next: () => void;
  watchPick: () => void;
  walkPick: () => void;
  drop: () => void;
  askMade: (slug: string) => void;
  showMaking: (making: Making) => void;
  /** Its cuts, or its sound, compared at the editing desk. */
  toDesk: (slug: string) => void;
  /** A film with sound has just been held: the difference it makes is offered, once a film. */
  offerSound: (slug: string) => void;
  refuseSound: () => void;
  startTest: () => void;
  passTest: () => void;
  endTest: () => void;
  setBlocked: (blocked: boolean) => void;
  setNear: (who: CrewId | null, doing?: Doing) => void;
  /** The floor is left: nothing of it goes on, and nothing late comes back. What the visitor prefers stays. */
  leave: () => void;
}

const REST = { cue: null, guiding: false, take: null, talk: { step: "kinds" } as Talk, pick: null, making: null, kept: null, hearing: null, test: null, blocked: false, near: null } as const;

const isWatching = (panel: Interactable | null): boolean => panel?.kind === "clip" || panel?.kind === "cinema";
const isAndre = (panel: Interactable | null): boolean => panel?.kind === "guide" && panel.place === "media";

/** What is on, to be put back: only a film somebody is watching. */
function keep(): Kept | null {
  const { panel, film, paused, walk } = useInteraction.getState();
  return panel && film && isWatching(panel) ? { panel, film, time: filmClock.time, paused, walk } : null;
}

export const useCrew = create<CrewState>()((set, get) => {
  /** Another line, or none: whatever was waiting on the last one lets it go. */
  const line = (cue: Cue | null) => set({ cue, turn: get().turn + 1 });
  /** Puts a film forward: the strip takes it when it can be walked through. */
  const forward = (slug: string) => {
    const interaction = useInteraction.getState();
    if (!interaction.film && walkBySlug(slug)) interaction.chooseWalk(slug);
    set({ pick: slug, talk: { step: "offer", slug } });
  };
  return {
    quiet: false,
    met: false,
    turn: 0,
    offered: [],
    ...REST,

    say: (cue) => line(cue),
    dismiss: () => {
      if (get().cue) line(null);
    },
    settleIn: () => {
      if (!get().met) set({ met: true });
      const { cue } = get();
      if (cue?.id === "invite" || cue?.id === "called") line(null);
    },
    stayQuiet: () => {
      set({ quiet: true, met: true, guiding: false, pick: null });
      line(null);
    },
    callTeam: () => {
      set({ quiet: false, met: true });
      // Called over a film: it is held where it is, and goes on from there.
      const kept = keep();
      if (kept) {
        set({ kept, hearing: null });
        get().endTest();
        useInteraction.getState().setPaused(true);
        get().askAndre({ step: "called" });
        return;
      }
      line({ id: "called", who: "lara" });
    },
    invited: () => {
      set({ guiding: true, met: true });
      line({ id: "way", who: "lara" });
    },
    walkThere: () => line(null),
    stopGuiding: () => {
      if (!get().guiding) return;
      set({ guiding: false });
      if (get().cue?.id === "way") line(null);
    },
    preview: () => {
      const target = interactableById("set");
      if (!target) return;
      const interaction = useInteraction.getState();
      const kept = get().kept ?? keep();
      set({ kept, guiding: true });
      if (interaction.film) interaction.stopFilm();
      interaction.use(target);
    },
    frame: (shot) => {
      const { take } = get();
      if (!take || take.stage !== "frame") return;
      useInteraction.getState().setFraming(shot);
      set({ take: { ...take, shot, shown: shot } });
    },
    send: () => {
      const { take } = get();
      if (!take?.shot || take.stage !== "frame" || take.stills === "unavailable") return;
      set({ take: { ...take, stage: "handoff", stills: "asked", shown: take.shot, held: false, speaking: "lara" } });
    },
    stillsTaken: (ok) => {
      const { take } = get();
      if (!take) return;
      if (ok) set({ take: { ...take, stills: "ready" } });
      // No pictures to be had: the two are looked at through the set's own camera, and nobody promises a screen.
      else set({ take: { ...take, stills: "unavailable", stage: take.stage === "handoff" ? "frame" : take.stage, speaking: "lara" } });
    },
    passOn: () => {
      const { take } = get();
      if (take?.stage === "handoff" && take.speaking === "lara") set({ take: { ...take, speaking: "andre" } });
    },
    arrive: () => {
      const { take } = get();
      if (take?.stage === "handoff" && take.shot) set({ take: { ...take, stage: "result", shown: take.shot } });
    },
    compare: (hold) => {
      const { take } = get();
      if (!take?.shot || (take.stage === "frame" && take.stills !== "unavailable")) return;
      set({ take: { ...take, stage: "compare", shown: hold ?? otherShot(take.shown), held: hold !== undefined } });
    },
    flip: () => {
      const { take } = get();
      if (take?.stage === "compare" && !take.held) set({ take: { ...take, shown: otherShot(take.shown) } });
    },
    repeat: () => {
      const { take } = get();
      if (!take) return;
      set({ take: { ...take, stage: "frame", stills: take.stills === "unavailable" ? "unavailable" : "none", speaking: "lara", held: false } });
      if (take.shot) useInteraction.getState().setFraming(take.shot);
    },
    finish: () => {
      const { take, kept, quiet } = get();
      if (!take) return;
      const back = kept !== null;
      useInteraction.getState().close();
      // Something finished to see, if they want: said once the room is theirs again, and only then.
      if (back || quiet) return;
      const film = recommend("apresentacoes", useInteraction.getState().walk);
      if (film) line({ id: "after", who: "andre", slug: film.slug });
    },
    askAndre: (talk = { step: "kinds" }) => {
      const him = interactableById("guide:media");
      if (!him) return;
      line(null);
      set({ talk, guiding: false, met: true });
      useInteraction.getState().use(him);
    },
    choose: (category) => {
      const film = recommend(category, useInteraction.getState().walk, get().kept?.film ?? null);
      if (film) forward(film.slug);
    },
    offer: (slug) => {
      if (clipBySlug(slug)) forward(slug);
    },
    next: () => {
      const { pick } = get();
      const film = pick ? another(pick) : null;
      if (film) forward(film.slug);
    },
    watchPick: () => {
      const { pick } = get();
      if (!pick) return;
      set({ kept: null });
      walkLink.start = null;
      useInteraction.getState().use(watching(pick));
    },
    walkPick: () => {
      const { pick } = get();
      const interaction = useInteraction.getState();
      if (!pick || !walkBySlug(pick)) return;
      set({ kept: null });
      if (interaction.film) interaction.stopFilm();
      interaction.chooseWalk(pick);
      interaction.requestVisit("walk", "media");
    },
    drop: () => {
      if (get().pick) set({ pick: null });
    },
    askMade: (slug) => {
      const kept = get().kept ?? keep();
      set({ kept, hearing: null });
      get().endTest();
      if (kept) useInteraction.getState().setPaused(true);
      get().askAndre({ step: "made", slug });
    },
    showMaking: (making) => {
      const board = interactableById("skill");
      if (!board) return;
      const kept = get().kept;
      if (useInteraction.getState().film) useInteraction.getState().stopFilm();
      set({ making, kept });
      useInteraction.getState().use(board);
    },
    toDesk: (slug) => {
      const desk = interactableById("compare");
      if (!desk || !walkBySlug(slug)) return;
      const { kept } = get();
      // The desk has the film now because it was asked about: the one that was being watched still comes back after.
      if (kept) set({ kept: { ...kept, walk: slug } });
      useInteraction.getState().chooseWalk(slug);
      useInteraction.getState().use(desk);
    },
    offerSound: (slug) => {
      if (get().offered.includes(slug)) return;
      const stretch = soundOffer(slug, filmClock.time);
      if (stretch) set({ offered: [...get().offered, slug], hearing: { slug, ...stretch } });
    },
    refuseSound: () => set({ hearing: null }),
    startTest: () => {
      const { hearing } = get();
      if (!hearing || useInteraction.getState().film !== hearing.slug) return;
      set({ hearing: null, test: { from: hearing.from, to: hearing.to, back: filmClock.time, phase: "without" } });
      filmClock.mute = true;
      filmClock.seek = hearing.from;
      useInteraction.getState().setPaused(false);
    },
    passTest: () => {
      const { test } = get();
      if (test?.phase !== "without") return;
      filmClock.mute = false;
      filmClock.seek = test.from;
      set({ test: { ...test, phase: "with" } });
    },
    endTest: () => {
      const { test } = get();
      if (!test) return;
      filmClock.mute = false;
      filmClock.seek = test.back;
      set({ test: null });
      useInteraction.getState().setPaused(true);
    },
    setBlocked: (blocked) => {
      if (get().blocked !== blocked) set({ blocked });
    },
    setNear: (who, doing = "with") => {
      const { near } = get();
      if (who === null ? near !== null : near?.who !== who || near.doing !== doing) set({ near: who ? { who, doing } : null });
    },
    leave: () => {
      set({ ...REST, turn: get().turn + 1 });
    },
  };
});

/**
 * What opens and closes on screen, seen from here: a panel is the visitor's own doing and goes before
 * any line; the scene ends with the panel it is directed in, whatever closed it; and a film held for a
 * conversation comes back when that is over — unless another has been chosen since.
 */
useInteraction.subscribe((now, before) => {
  if (now.film !== before.film || (!now.paused && before.paused)) {
    useCrew.getState().setBlocked(false);
    if (useCrew.getState().hearing) useCrew.getState().refuseSound();
  }
  // Another film put on in the middle of hearing one twice: that one is over, where it is.
  if (now.film !== before.film && useCrew.getState().test) {
    filmClock.mute = false;
    useCrew.setState({ test: null });
  }
  if (now.paused && !before.paused && now.film && now.film === before.film && isWatching(now.panel)) {
    const { quiet, kept, test, blocked } = useCrew.getState();
    if (!quiet && !kept && !test && !blocked && useSettings.getState().sound) useCrew.getState().offerSound(now.film);
    // Held in the middle of it by the visitor: it is over, and the film stays where they held it.
    if (test) {
      filmClock.mute = false;
      useCrew.setState({ test: null });
    }
  }
  if (now.panel === before.panel) return;
  const crew = useCrew.getState();
  const change: Partial<CrewState> = {};
  if (now.panel && crew.cue) Object.assign(change, { cue: null, turn: crew.turn + 1 });
  if (now.panel) change.met = true;

  if (now.panel?.kind === "set" && !crew.take) {
    change.take = { stage: "frame", shot: null, direct: !crew.guiding, stills: "none", shown: "wide", held: false, speaking: "lara" };
    change.guiding = false;
  } else if (now.panel?.kind !== "set" && crew.take) change.take = null;
  if (now.panel && now.panel.kind !== "set") change.guiding = false;
  if (before.panel?.kind === "skill" && crew.making) change.making = null;
  if (crew.hearing && !isWatching(now.panel)) change.hearing = null;
  if (crew.test && !isWatching(now.panel)) {
    filmClock.mute = false;
    change.test = null;
  }

  // What was put forward stays on the wall only while it is spoken of.
  if (crew.pick && !isAndre(now.panel)) change.pick = null;
  if (isAndre(before.panel) && !isAndre(now.panel)) change.talk = { step: "kinds" };

  const { kept } = crew;
  if (kept && isWatching(now.panel)) change.kept = null;
  else if (kept && now.panel === null) {
    change.kept = null;
    useCrew.setState(change);
    // Put back as it was: the same film, the same moment, held or not. The sound's own switch was never touched.
    if (now.walk === kept.walk && !now.visit) {
      walkLink.start = now.film === kept.film ? null : kept.time;
      now.resumeFilm(kept.panel, kept.film, kept.paused);
    } else if (now.film) now.stopFilm();
    return;
  } else if (now.panel === null && now.film === null && isWatching(before.panel) && before.film && !crew.quiet && filmClock.time > 4 && !now.visit) {
    const next = another(before.film);
    Object.assign(change, { cue: { id: "ended", who: "andre", slug: before.film, next: next?.slug ?? null }, turn: crew.turn + 1 });
  } else if (kept && now.panel && now.film && !isAndre(now.panel)) {
    // Out of the talk to something else of the room: the held film does not wait behind it.
    change.kept = null;
    useCrew.setState(change);
    now.stopFilm();
    return;
  }
  if (Object.keys(change).length > 0) useCrew.setState(change);
});
