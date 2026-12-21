/**
 * What the Lab's six experiments do when they are tried, as rules with no screen in them
 * (20 Dec 2026): which experiment comes next, how a request crosses the office of My Company AI,
 * what a correction adds to a sentence, how a mouth is moved by what is said, and how a cut is
 * marked out of a wide film. The interface (components/interface/play/showcase) draws them; the
 * tests (tests/unit/lab-experiments.test.ts) hold them to what they say here.
 *
 * Nothing here listens, speaks, asks a server or runs what a visitor typed: every experiment in
 * the gallery works from what is written in this file and in the dictionaries.
 */

/* ------------------------------------------------------------------------------------------ */
/* Choosing.                                                                                   */
/* ------------------------------------------------------------------------------------------ */

/** The experiment a step away (1 the next, -1 the one before), round again at the ends. */
export function stepExperiment(index: number, step: number, total: number): number {
  if (total <= 0) return 0;
  return (((index + step) % total) + total) % total;
}

/**
 * The experiment a gallery opens on: the one asked for (somebody brought the visitor to it), or
 * the one the visit last chose, or the one the gallery starts with — whichever the Lab has.
 */
export function openingExperiment(slugs: readonly string[], asked: string | null, last: string | null, start: string): string {
  for (const slug of [asked, last, start]) if (slug && slugs.includes(slug)) return slug;
  return slugs[0] ?? "";
}

/**
 * Tells the last of several things begun from the ones before it: what was asked for while
 * something else was still loading (a film, a picture) is dropped when it comes.
 */
export class Latest {
  private count = 0;
  /** Begins something: the ticket to ask about later. */
  begin(): number {
    this.count += 1;
    return this.count;
  }
  /** Whether nothing has been begun since. */
  current(ticket: number): boolean {
    return ticket === this.count;
  }
  /** Everything begun so far is nobody's (the experiment was left). */
  cancel(): void {
    this.count += 1;
  }
}

/* ------------------------------------------------------------------------------------------ */
/* My Company AI: a request crossing the office.                                               */
/* ------------------------------------------------------------------------------------------ */

/** The four posts a request goes through, in order: as the catalogue names the project's roles. */
export const ROUTE = ["coordination", "research", "creation", "review"] as const;
export type RouteRole = (typeof ROUTE)[number];

/** How long the request stays at a desk, and how long it takes from one to the next (seconds). */
export const ROUTE_TIMING = { stay: 1.15, hop: 0.95 } as const;
/** From sent to handed in. */
export const ROUTE_SECONDS = ROUTE.length * ROUTE_TIMING.stay + (ROUTE.length - 1) * ROUTE_TIMING.hop;

export interface RouteMoment {
  /** The desk that is working (-1 when none is). */
  readonly lit: number;
  /** How many desks have done their part. */
  readonly done: number;
  /** Where the request is: 0 at the first desk, 3 at the last, between while it travels. */
  readonly envelope: number;
  /** Whether it has been handed in. */
  readonly delivered: boolean;
}

/** Where a request is `elapsed` seconds after it was sent. */
export function routeAt(elapsed: number): RouteMoment {
  const last = ROUTE.length - 1;
  if (!(elapsed > 0)) return { lit: 0, done: 0, envelope: 0, delivered: false };
  if (elapsed >= ROUTE_SECONDS) return { lit: -1, done: ROUTE.length, envelope: last, delivered: true };
  const leg = ROUTE_TIMING.stay + ROUTE_TIMING.hop;
  const desk = Math.min(last, Math.floor(elapsed / leg));
  const into = elapsed - desk * leg;
  if (into <= ROUTE_TIMING.stay) return { lit: desk, done: desk, envelope: desk, delivered: false };
  return { lit: -1, done: desk + 1, envelope: desk + (into - ROUTE_TIMING.stay) / ROUTE_TIMING.hop, delivered: false };
}

export type TaskPhase = "idle" | "running" | "delivered" | "revised";
export interface Task {
  readonly phase: TaskPhase;
  /** How many requests have been sent since the experiment was opened. */
  readonly sent: number;
}
export type TaskEvent = "send" | "arrive" | "revise" | "repeat" | "stop";

export const NO_TASK: Task = { phase: "idle", sent: 0 };

/**
 * What a press or the clock does to the request. One request at a time: sending while one is on
 * its way does nothing; a text is revised only once it has been handed in.
 */
export function task(now: Task, event: TaskEvent): Task {
  switch (event) {
    case "send":
      return now.phase === "idle" ? { phase: "running", sent: now.sent + 1 } : now;
    case "arrive":
      return now.phase === "running" ? { phase: "delivered", sent: now.sent } : now;
    case "revise":
      return now.phase === "delivered" ? { phase: "revised", sent: now.sent } : now;
    case "repeat":
      return now.phase === "delivered" || now.phase === "revised" ? { phase: "running", sent: now.sent + 1 } : now;
    case "stop":
      return now.phase === "idle" ? now : { phase: "idle", sent: now.sent };
  }
}

/* ------------------------------------------------------------------------------------------ */
/* LLM Interview Academy: what a correction adds.                                              */
/* ------------------------------------------------------------------------------------------ */

/** The question (it stays in English in every language: it is what the interview asks), a sample answer with a word missing, and the answer put right. */
export const INTERVIEW = {
  question: "Tell me about yourself.",
  sample: "I am developer from Brazil.",
  corrected: "I am a developer from Brazil.",
} as const;

export interface Word {
  readonly text: string;
  /** The correction put it there. */
  readonly added: boolean;
}

/**
 * The corrected sentence word by word, each marked when the sample did not have it: the longest
 * run of words the two share stays as it is, and what is left of the corrected one was added.
 */
export function correction(sample: string, corrected: string): Word[] {
  const a = sample.split(/\s+/).filter(Boolean);
  const b = corrected.split(/\s+/).filter(Boolean);
  // The longest common subsequence, from the ends.
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i]![j] = a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const words: Word[] = [];
  let i = 0;
  for (let j = 0; j < b.length; j += 1) {
    // What the sample had and the correction dropped is passed over.
    while (i < a.length && a[i] !== b[j] && table[i + 1]![j]! >= table[i]![j + 1]!) i += 1;
    if (i < a.length && a[i] === b[j]) {
      words.push({ text: b[j]!, added: false });
      i += 1;
    } else words.push({ text: b[j]!, added: true });
  }
  return words;
}

/* ------------------------------------------------------------------------------------------ */
/* Rick Clone: a mouth moved by what is said.                                                  */
/* ------------------------------------------------------------------------------------------ */

export interface Mouth {
  /** The jaw: 0 shut, 1 wide open. */
  readonly open: number;
  /** The lips: -1 rounded, 1 spread. */
  readonly wide: number;
}

const SHUT: Mouth = { open: 0, wide: 0 };
/** The shape of the mouth for each sound, by its letter: set down here, not heard anywhere. */
const SHAPES: Readonly<Record<string, Mouth>> = {
  a: { open: 0.95, wide: 0.25 },
  e: { open: 0.55, wide: 0.7 },
  i: { open: 0.28, wide: 0.95 },
  o: { open: 0.72, wide: -0.75 },
  u: { open: 0.36, wide: -0.95 },
  m: SHUT,
  b: SHUT,
  p: SHUT,
  f: { open: 0.12, wide: 0.35 },
  v: { open: 0.12, wide: 0.35 },
};
/** Any other consonant: the teeth a little apart. */
const CONSONANT: Mouth = { open: 0.22, wide: 0.3 };
/** How long a sound lasts (seconds), and a pause between words. */
export const SPEECH = { sound: 0.07, pause: 0.09 } as const;

export interface MouthKey extends Mouth {
  readonly at: number;
}

/** The mouth's shapes through a sentence, each at its moment: read from its letters, the same every time. */
export function mouthTrack(sentence: string): MouthKey[] {
  const plain = sentence.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const track: MouthKey[] = [{ at: 0, ...SHUT }];
  let at = 0;
  for (const letter of plain) {
    if (/[a-z]/.test(letter)) {
      at += SPEECH.sound;
      track.push({ at, ...(SHAPES[letter] ?? CONSONANT) });
    } else if (track[track.length - 1]!.open !== 0 || track[track.length - 1]!.wide !== 0) {
      at += SPEECH.pause;
      track.push({ at, ...SHUT });
    }
  }
  at += SPEECH.pause;
  track.push({ at, ...SHUT });
  return track;
}

/** How long a sentence takes to be said (seconds). */
export const spokenSeconds = (track: readonly MouthKey[]): number => track[track.length - 1]?.at ?? 0;

/** The mouth at a moment of a sentence: between the two shapes round it. Shut before it begins and after it ends. */
export function mouthAt(track: readonly MouthKey[], time: number): Mouth {
  if (track.length === 0 || time <= track[0]!.at) return SHUT;
  for (let i = 1; i < track.length; i += 1) {
    const b = track[i]!;
    if (time <= b.at) {
      const a = track[i - 1]!;
      const k = b.at > a.at ? (time - a.at) / (b.at - a.at) : 1;
      return { open: a.open + (b.open - a.open) * k, wide: a.wide + (b.wide - a.wide) * k };
    }
  }
  return SHUT;
}

/** How long each step of an explanation is shown at least (seconds), over the time its sentence takes. */
export const STEP_REST = 0.9;

/* ------------------------------------------------------------------------------------------ */
/* MilClip: a cut marked out of a wide film.                                                   */
/* ------------------------------------------------------------------------------------------ */

/** The film the cut is made from, and the bounds of a cut: its length, the shortest cut, and how far an arrow moves a mark (seconds). */
export const CLIP = { seconds: 14, shortest: 2, nudge: 0.5, tiles: 8 } as const;

/**
 * Its files, in the site: fourteen seconds of the project's own test film (Big Buck Bunny,
 * © Blender Foundation, CC BY 3.0), with no sound in the file, and eight of its frames side by
 * side — the strip the two marks stand on. They are under /experiments: /lab is one of the
 * earlier site's addresses, and everything under it is sent to the building's door
 * (next.config.ts, EARLIER_PAGES).
 */
export const CLIP_MEDIA = { film: "/experiments/milclip-trecho.mp4", strip: "/experiments/milclip-tira.webp" } as const;

export interface Range {
  readonly start: number;
  readonly end: number;
}

/** The cut the experiment opens with: the six seconds round the one who moves. */
export const FIRST_RANGE: Range = { start: 5, end: 11 };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Moves the mark where the cut begins: never before the film, never nearer its end than the shortest cut. */
export function moveStart(range: Range, to: number, seconds: number = CLIP.seconds, shortest: number = CLIP.shortest): Range {
  const end = clamp(range.end, shortest, seconds);
  return { start: clamp(Number.isFinite(to) ? to : range.start, 0, end - shortest), end };
}

/** Moves the mark where the cut ends: never after the film, never nearer its start than the shortest cut. */
export function moveEnd(range: Range, to: number, seconds: number = CLIP.seconds, shortest: number = CLIP.shortest): Range {
  const start = clamp(range.start, 0, seconds - shortest);
  return { start, end: clamp(Number.isFinite(to) ? to : range.end, start + shortest, seconds) };
}

/** The window a vertical cut takes of a wide picture: 9:16 of its height, `at` along what room is left (0 at its left, 1 at its right). */
export function cropWindow(width: number, height: number, at: number): { x: number; width: number } {
  const wide = Math.min(width, (height * 9) / 16);
  return { x: clamp(Number.isFinite(at) ? at : 0.5, 0, 1) * (width - wide), width: wide };
}

/** The window moved by a step, kept on the picture. */
export const moveWindow = (at: number, by: number): number => clamp((Number.isFinite(at) ? at : 0.5) + by, 0, 1);

/** Where a pointer at `x` of the picture's width (0..1) puts the window, so that the window's middle is under it. */
export function windowUnder(x: number, width: number, height: number): number {
  const wide = Math.min(width, (height * 9) / 16);
  const room = width - wide;
  if (room <= 0) return 0.5;
  return clamp((x * width - wide / 2) / room, 0, 1);
}

/**
 * The film's moment while a cut is played: inside the cut, where it is; past its end, its end —
 * and the playing is over. Before its start (a film that had not got there yet), its start.
 */
export function cutMoment(range: Range, time: number): { time: number; over: boolean } {
  if (!(time >= range.start)) return { time: range.start, over: false };
  if (time >= range.end) return { time: range.end, over: true };
  return { time, over: false };
}

/** A moment as minutes and seconds with a tenth: "0:07.5". */
export function clock(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const tenths = Math.round(safe * 10);
  return `${Math.floor(tenths / 600)}:${String(Math.floor((tenths % 600) / 10)).padStart(2, "0")}.${tenths % 10}`;
}
