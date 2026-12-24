import type { BenchId } from "@/data/atelier";
import type { Interactable } from "@/game/interaction/interactables";

/**
 * What the atelier's panels and its scene tell each other, written by one and read by the other
 * every frame (the pattern of player/link.ts and lab/genesisDoor.ts): the panels say what the
 * visitor's hand is doing — the macaw's stage, the pointer over the scene, a push for the wave —
 * and the scene says where things are on the screen (the coffee book's "open project") and what
 * they are doing, for the panels and for tests.
 */

/** Where the pointer is over the scene, -1..1 both ways (y up), whether it is pressed, and whether a panel listens for it at all. */
export interface ScenePointer {
  x: number;
  y: number;
  down: boolean;
  active: boolean;
}

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The tabs of the notebook of every sketch: all of them, or one bench's. */
export type IndexTab = "all" | BenchId;

export const atelierLink = {
  /** The macaw's stage as the visitor's hand asks it (0 the drawing, 1 the feathers), or null: it goes back to rest. */
  stage: null as number | null,
  pointer: { x: 0, y: 0, down: false, active: false } as ScenePointer,
  /** How many pushes the wave has been given from its panel (the scene answers each once). */
  pushes: 0,
  /** Where the coffee book's "open project" is on the screen (CSS pixels from the canvas's top left), or null. */
  marker: null as ScreenRect | null,
  /**
   * What a panel of the atelier was opened from, to go back to it when it closes: the panels before
   * it, the last on top (the notebook of every sketch, a sketch's notebook, the coffee farm's book...).
   */
  trail: [] as Interactable[],
  /** Which page of its sheets each bench shows (a bench with more sketches than slots has more than one). */
  pages: {} as Partial<Record<BenchId, number>>,
  /** The tab the notebook of every sketch was on, and the sketch last opened from it, to open it there again. */
  indexTab: "all" as IndexTab,
  indexFocus: null as string | null,
  /**
   * What the scene says it is doing: the macaw's stage, the wave's energy, how far the paper city has
   * risen, whether the book is looked into, and how many sheets of the collection hang.
   */
  report: { stage: 0.5, wave: 0, city: 0, book: 0, hung: 0 },
};

/** Back to nothing asked, as the floor is left. */
export function resetAtelierLink(): void {
  atelierLink.stage = null;
  atelierLink.pointer = { x: 0, y: 0, down: false, active: false };
  atelierLink.marker = null;
  atelierLink.trail = [];
  atelierLink.pages = {};
  atelierLink.report = { stage: 0.5, wave: 0, city: 0, book: 0, hung: 0 };
}
