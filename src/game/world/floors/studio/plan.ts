import type { Walk } from "@/data/portfolio";
import { FILM_SECTIONS, type FilmSection } from "@/data/portfolio";
import { floorById, ROOM, type FloorStudio } from "@/game/world/places";

/**
 * The media floor as a studio (22 Dec 2026, Rick's brief "Sala de Mídia"): where things are, and what
 * stops a body. The measures are the layout's (floors.json, `studio`), which the Blender build reads
 * too; this file turns them into what the game asks: where on the strip somebody is, which moment of
 * the film that is, where one stands to use each thing.
 *
 * Facing the big screen (the west wall, -x) from the lifts, the left hand is +z — the archive, on the
 * front wall — and the right hand -z: the strip, and beyond it the set behind its glass.
 */
export const MEDIA = floorById("media");
const layout = MEDIA.studio;
if (!layout) throw new Error("The media floor has no studio in floors.json.");
export const STUDIO: FloorStudio = layout;

export interface PlanPoint {
  readonly x: number;
  readonly z: number;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The strip's two ends: A by the way in, where the excerpt starts; B at the foot of the screen, where it ends. */
export const STRIP = {
  a: { x: STUDIO.strip.x0, z: STUDIO.strip.z },
  b: { x: STUDIO.strip.x1, z: STUDIO.strip.z },
  half: STUDIO.strip.width / 2,
  /** How far past either end, and to either side, somebody still is on it. */
  lead: STUDIO.strip.lead,
  /** Exploring, how far off it they step before it is over: a shoulder's width, not a line. */
  leave: 0.35,
} as const;

/** How far along the strip a point of the floor is, 0 at its start and 1 at the screen: the point's projection on the line between its ends. */
export function progressOn(p: PlanPoint, a: PlanPoint = STRIP.a, b: PlanPoint = STRIP.b): number {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const length = dx * dx + dz * dz;
  if (length < 1e-9) return 0;
  return clamp01(((p.x - a.x) * dx + (p.z - a.z) * dz) / length);
}

/** Where on the floor a moment of the strip is: its middle, across. */
export const pointAt = (progress: number): PlanPoint => ({
  x: STRIP.a.x + (STRIP.b.x - STRIP.a.x) * clamp01(progress),
  z: STRIP.a.z + (STRIP.b.z - STRIP.a.z) * clamp01(progress),
});

/** The strip as a rectangle of the floor: what is within reach of somebody standing anywhere on it. It ends at the screen's wall: whoever walks up against it is still on it. */
export const STRIP_AREA = {
  x0: ROOM.west,
  x1: Math.max(STRIP.a.x, STRIP.b.x) + STRIP.lead,
  z0: STRIP.a.z - STRIP.half,
  z1: STRIP.a.z + STRIP.half,
} as const;

/** Whether somebody is on the strip, or within `margin` of it. */
export function onStrip({ x, z }: PlanPoint, margin = 0): boolean {
  return x >= STRIP_AREA.x0 - margin && x <= STRIP_AREA.x1 + margin && z >= STRIP_AREA.z0 - margin && z <= STRIP_AREA.z1 + margin;
}

/** The moment of its film (seconds) a place along the strip stands for: only ever inside the excerpt. */
export const timeOf = (walk: Pick<Walk, "from" | "to">, progress: number): number => walk.from + (walk.to - walk.from) * clamp01(progress);

/** The other way: how far along the excerpt a moment of the film is, held at its ends outside it. */
export const progressOf = (walk: Pick<Walk, "from" | "to">, time: number): number => (walk.to > walk.from ? clamp01((time - walk.from) / (walk.to - walk.from)) : 0);

/** Which frame of the excerpt's sheet shows that place: each frame stands for its share of it. */
export const frameOf = (walk: Pick<Walk, "frames">, progress: number): number => Math.min(walk.frames - 1, Math.floor(clamp01(progress) * walk.frames));

/** Where a frame is on its sheet, as a texture reads it (v up from the foot): its lower left corner and its size. */
export function cellOf(walk: Pick<Walk, "columns" | "rows">, frame: number): { u: number; v: number; w: number; h: number } {
  const w = 1 / walk.columns;
  const h = 1 / walk.rows;
  return { u: (frame % walk.columns) * w, v: 1 - (Math.floor(frame / walk.columns) + 1) * h, w, h };
}

/**
 * The archive on the left wall, read left to right (from +x to -x, as one faces it): the sign, five
 * categories side by side, the pictures of the one the visitor stands at — a few at a time — between
 * the two lines of light, and at its end every film of the room on one sheet, the way to all of them.
 */
const field = STUDIO.archive;
const margin = 0.3;
const sheetWide = 2.3;
export const ARCHIVE = {
  z: ROOM.front - 0.045,
  /** The stretch the categories and their pictures take, from its left end to its right. */
  left: field.x1 - margin,
  right: field.x0 + margin + sheetWide + 0.35,
  sign: { baseline: 3.3, size: 0.4 },
  tabs: { middle: 2.83, height: 0.4 },
  pictures: { middle: (field.line_top + field.line_foot) / 2, height: 1.14, gap: 0.14 },
  captions: { middle: field.line_foot - 0.2, height: 0.24 },
  sheet: { x: field.x0 + margin + sheetWide / 2, width: sheetWide, middle: (field.line_top + field.line_foot) / 2, height: 1.14 },
  /** Where one stands at it: this far out from the wall, this near the middle of a category's stretch. */
  stand: { out: 1.9, reach: 1.35 },
  /** Nearer the wall than this, the category in front of the visitor is the one whose pictures are up. */
  near: 4.2,
} as const;

/** The categories along the archive, in their order: each its middle on the wall and its width. */
export const ARCHIVE_TABS: readonly { readonly category: FilmSection; readonly x: number; readonly width: number }[] = FILM_SECTIONS.map((category, index) => {
  const width = (ARCHIVE.left - ARCHIVE.right) / FILM_SECTIONS.length;
  return { category, x: ARCHIVE.left - width * (index + 0.5), width };
});

/** The category in front of somebody at the archive, or null for somebody not at it. */
export function categoryAt({ x, z }: PlanPoint): FilmSection | null {
  if (z < ROOM.front - ARCHIVE.near) return null;
  const tab = ARCHIVE_TABS.find((item) => Math.abs(item.x - x) <= item.width / 2);
  return tab?.category ?? null;
}

/** The board of the skill the films are made with, on the right wall by the way in. */
export const SKILL_BOARD = {
  x: (STUDIO.skill.x0 + STUDIO.skill.x1) / 2,
  z: ROOM.back + 0.115,
  width: STUDIO.skill.x1 - STUDIO.skill.x0 - 0.2,
  height: STUDIO.skill.y1 - STUDIO.skill.y0 - 0.16,
  centre: (STUDIO.skill.y0 + STUDIO.skill.y1) / 2,
  stand: { out: 2.1, reach: 1.9 },
} as const;

/** The set: where one stands to go before its camera — outside its glass, between the camera and the stool, both in sight, or inside, behind the camera. */
export const SET_STANDS: readonly { readonly x: number; readonly z: number; readonly reach: number }[] = [
  { x: (STUDIO.set.camera.x + STUDIO.set.stool.x) / 2, z: STUDIO.set.z + 1.0, reach: 1.3 },
  { x: STUDIO.set.camera.x + 1.7, z: STUDIO.set.camera.z + 0.2, reach: 1.15 },
];

/** The set's door, in the glass's end towards the lifts: its opening, and where whoever keeps the set stands by it: at the glass's corner, clear of the way in, and in the picture of whoever comes out of a lift. */
export const SET_DOOR = {
  x: STUDIO.set.x1,
  z0: STUDIO.set.door[0],
  z1: STUDIO.set.door[1],
  height: STUDIO.set.height,
  keeper: { x: STUDIO.set.x1 - 0.95, z: STUDIO.set.z + 0.48 },
} as const;

/**
 * Where the doors open on the visitor: a few steps out on the floor, the camera in the room behind them — the
 * desk, the set's corner and the screen before them, and nobody in front of anybody. The camera looks straight
 * down the room, as the strip runs: whoever only holds the key to go forward stays on it.
 */
export const MEDIA_ARRIVAL = { x: 10.9 } as const;

/** The chairs at the desk: Andre's, and the empty one that says where the visitor sits. They turn with whoever is in them. */
export const CHAIRS = {
  andre: MEDIA.furniture.chairs.find((chair) => chair.id === "desk-editing-chair")!,
  visitor: MEDIA.furniture.chairs.find((chair) => chair.id === "desk-visitor-chair")!,
} as const;

export interface StudioBox {
  readonly id: string;
  readonly kind: "solid" | "glass" | "bounds";
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;
}

/** Whether somebody at one place of the floor can see another: only what is solid from the floor to the eyes hides it — not glass, not a desk. */
export function sees(from: PlanPoint, to: PlanPoint): boolean {
  return studioBoxes().every((box) => {
    if (box.kind !== "solid" || box.y0 > 1.4) return true;
    // The segment between the two, against the box, on the plan.
    let [t0, t1] = [0, 1];
    for (const [a, d, low, high] of [
      [from.x, to.x - from.x, box.x0, box.x1],
      [from.z, to.z - from.z, box.z0, box.z1],
    ] as const) {
      if (Math.abs(d) < 1e-9) {
        if (a < low || a > high) return true;
        continue;
      }
      const [near, far] = [(low - a) / d, (high - a) / d];
      t0 = Math.max(t0, Math.min(near, far));
      t1 = Math.min(t1, Math.max(near, far));
    }
    return t0 > t1;
  });
}

/**
 * What stops a body on the floor beyond the plan's own blocks and chairs (heights over its floor): the
 * mass that closes the room behind the set, the set's backdrop, its glass, and what stands in it. The
 * strip stops nothing: it is light on the floor.
 */
export function studioBoxes(): StudioBox[] {
  const { set } = STUDIO;
  const [door0] = set.door;
  const post = (id: string, x: number, z: number, half: number, height: number): StudioBox => ({ id, kind: "solid", x0: x - half, x1: x + half, y0: 0, y1: height, z0: z - half, z1: z + half });
  return [
    { id: "set-mass", kind: "solid", x0: ROOM.west, x1: set.x0, y0: 0, y1: MEDIA.ceiling, z0: ROOM.back, z1: set.fill },
    { id: "set-backdrop", kind: "solid", x0: set.x0 - 0.3, x1: set.x0 + 0.1, y0: 0, y1: MEDIA.ceiling, z0: ROOM.back, z1: set.z },
    { id: "set-glass", kind: "glass", x0: set.x0, x1: set.x1, y0: 0, y1: set.height, z0: set.z - 0.05, z1: set.z + 0.05 },
    { id: "set-glass-end", kind: "glass", x0: set.x1 - 0.05, x1: set.x1 + 0.05, y0: 0, y1: set.height, z0: ROOM.back, z1: door0 },
    { id: "set-lintel", kind: "solid", x0: set.x0, x1: set.x1, y0: set.height, y1: MEDIA.ceiling, z0: ROOM.back, z1: set.z },
    // Thin things: bodies go round them, the camera looks past them.
    { ...post("set-camera", set.camera.x + 0.05, set.camera.z, 0.34, 1.6), kind: "bounds" },
    { ...post("set-softbox", set.softbox.x + 0.2, set.softbox.z - 0.02, 0.32, 2.4), kind: "bounds" },
    { ...post("set-mic", set.mic.x, set.mic.z, 0.28, 1.8), kind: "bounds" },
    { ...post("set-stool", set.stool.x, set.stool.z, 0.2, set.stool.height), kind: "bounds" },
  ];
}
