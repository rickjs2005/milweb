import { WALKS } from "@/data/portfolio";

/**
 * Where the media floor's studio is in its film, shared between the room, the strip, the desk and the
 * interface: written many times a second, so it is no store and drives no React. The room writes
 * `progress`, `time` and `source`; the interface's bar writes `hand`, which the room takes.
 */
export type WalkSource =
  /** Nobody has touched it: the screen rests on its still. */
  | "rest"
  /** The visitor walks along the strip. */
  | "feet"
  /** The bar of the interface (a mouse, a finger, the arrows). */
  | "bar"
  /** The film is playing: the strip and the desk follow it. */
  | "player";

export const walkLink = {
  /** The film the strip carries. */
  slug: WALKS[0]?.slug ?? "",
  /** How far along the excerpt (0 to 1), and the moment of the film that is (seconds). */
  progress: 0,
  time: WALKS[0]?.from ?? 0,
  source: "rest" as WalkSource,
  /** A place along the excerpt the bar asks for, or null. Taken by the room. */
  hand: null as number | null,
  /** Where the next film put on starts (seconds into it), or null for its start. Taken by whoever puts it on. */
  start: null as number | null,
  /** The film's own frame is up at the moment the visitor stopped at (not the sheet's). */
  settled: false,
  /** The category the archive shows: tests and tools read it. */
  archive: "" as string,
};

/**
 * Whoever is speaking on the media floor, on the visitor's screen: a point over their head, in pixels of the
 * picture, and whether it is in it. And how many photographs of the set are held (tests and tools). Written
 * by the room each frame, as above.
 */
export const speakerLink = { x: 0, y: 0, on: false, stills: 0 };

/** The interface asks for a place along the excerpt (0 to 1): the room takes it on its next frame. */
export function askFor(progress: number): void {
  walkLink.hand = Math.min(1, Math.max(0, progress));
}
