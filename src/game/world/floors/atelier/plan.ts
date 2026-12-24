import { HQ } from "@/game/world/layout";
import { PRESENTATION, type BenchId } from "@/data/atelier";

/**
 * The sketch room as "O Ateliê do Impossível" (Rick's brief of 20 Dec 2026, "MilWeb Sede · Andar
 * 03 · Sala de Rascunho"): the room is no longer the baked box with its screens in black frames but
 * an atelier of double height built at run time — the lifts are the building's, the rest is here.
 * Everything is on the floor's plan: x from the far wall (west) to the lifts (east), z from the back
 * wall to the front wall, y over the floor. Looking out of the lifts (west), the left of the picture
 * is the front wall (+z) and its right the back wall (-z).
 *
 * The rule of the place: everything begins as a line. Out of the lifts a pencil line on the floor
 * leads to a drawing table in the middle, where a monumental macaw takes off from an open notebook —
 * a drawing on one wing, folded paper in the body, feathers on the other wing and the head. On the
 * left, along the front wall, the benches of concepts, with the coffee farm of "Império do Café"
 * open in a book; on the right, along the back wall, what one can play with: a wave of wooden balls,
 * and the folded map of "Pânico de Estado" that rises into a block of paper. At the far wall "03
 * RASCUNHO", and studies of perspective whose lines turn into real beams. Over it all a skylight.
 */

/** The room: the building's floor plate, a ceiling twice the other floors' and a skylight in it. */
export const ROOM = { west: -14.4, east: 14.4, back: -17.1, front: 0, ceiling: 8.4 } as const;

/** The lifts, as the building has them (hq-layout.json): their wall, their two cabins, how high their block is drawn. */
export const LIFTS = {
  wallX: HQ.lifts.wallX,
  cabins: HQ.lifts.centersZ,
  near: HQ.lifts.cladNearZ,
  far: HQ.lifts.cladFarZ,
  /** Where the building's block of the lifts stops being drawn on this floor (FloorRuntime, keepOnlyTheLifts). */
  top: HQ.lifts.cladTop - HQ.podium.height,
} as const;

/** Where the doors open on the visitor: a few steps out on the floor, the camera behind them with room, a little lower and looking up. */
export const ARRIVAL = { x: 8.4, pitch: -0.06 } as const;

/** A box on the plan, from the floor up. */
export interface PlanBox {
  readonly id: string;
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly height: number;
}

/**
 * The drawing table in the middle: long across the picture out of the lifts (along z), of natural
 * wood on two trestles, its top a hand thick. The notebook lies open on it, its spine across the
 * table, so that whoever comes from the lifts reads its pages; the macaw takes off from it.
 */
export const TABLE = { id: "table", x0: -2.6, x1: -0.6, z0: -10.9, z1: -5.9, height: 0.92, top: 0.07 } as const;

/** The notebook open on the table: its middle, how long its two pages are together (z) and how deep (x). */
export const NOTEBOOK = { x: -1.6, z: -8.4, length: 2.3, depth: 1.5, thick: 0.05 } as const;

/**
 * The macaw over the table: where its body is, the way it flies (a bearing on the plan, 0 is -z,
 * a quarter turn +x) and how much it climbs, how long a wing is from the shoulder to the tip, how
 * high they are lifted (the wings make a V), and how long the tail is. It flies to the right of the
 * picture out of the lifts and a little towards it: its head in profile, its wings across the room.
 */
export const MACAW = {
  x: 0.9,
  y: 4.0,
  z: -9.5,
  bearing: 1.47,
  /** It rises out of the notebook: its body points up and towards the lifts, its belly to whoever comes out of them. */
  climb: 0.72,
  /** Its head is held level again on the neck, as a bird in flight holds it. */
  nod: 0.62,
  /** How far its head turns from where it flies, to the right of the picture: it is seen in profile. */
  look: 1.0,
  wing: 6.2,
  dihedral: 0.42,
  tail: 2.4,
  /** The body's length from the root of the tail to the neck, and its girth. */
  body: { length: 2.0, girth: 0.56 },
} as const;

/**
 * The macaw built on the model "Scarlet Macaw" (SculptedMacaw.ts): where it is, the way it flies and
 * how it climbs (as MACAW), how far its head turns to the right of the picture, and how big it is —
 * the model's wings, open in the arrival's pose, are 975 of its units across: about 12.4 m here.
 */
export const SCULPT = { x: -0.4, y: 2.85, z: -9.7, bearing: 1.47, climb: 0.16, look: 0.95, scale: 0.0118 } as const;

/** Where the macaw's tail is still a line of graphite on the page: the point of the notebook its strokes come down to. */
export const TAIL_ON_PAGE = { x: NOTEBOOK.x - 0.15, z: NOTEBOOK.z + 0.45 } as const;

/**
 * The benches. Along the front wall (left out of the lifts): the coffee farm in its book nearest the
 * lifts, then the bench of concepts, where the paper city stands and Theo works from behind it —
 * both the bench of games (BENCH_SPECS) — and far in the corner the artist's own bench, out of the
 * macaw's sight line. Along the far wall, either side of its middle: the benches of stories and of
 * archives. Along the back wall (right out of the lifts): the showcases, and the wave of wooden balls.
 */
export const BENCHES = {
  coffee: { id: "bench-coffee", x0: 5.6, x1: 8.8, z0: -3.4, z1: -1.9, height: 0.9 },
  concepts: { id: "bench-concepts", x0: 0.2, x1: 4.2, z0: -2.9, z1: -1.9, height: 0.9 },
  artist: { id: "bench-artist", x0: -12.2, x1: -9.4, z0: -3.2, z1: -1.9, height: 0.96 },
  stories: { id: "bench-stories", x0: -14.3, x1: -13.35, z0: -8.3, z1: -3.85, height: 0.9 },
  archives: { id: "bench-archives", x0: -14.3, x1: -13.35, z0: -13.7, z1: -9.25, height: 0.9 },
  showcases: { id: "bench-showcases", x0: -1.6, x1: 2.8, z0: -15.6, z1: -14.4, height: 0.9 },
  wave: { id: "bench-wave", x0: 3.6, x1: 8.4, z0: -15.6, z1: -14.4, height: 0.9 },
} as const;

/** The coffee farm's book on its bench: its middle, its spine along z (pages either side of it in x), how big it is. */
export const COFFEE_BOOK = { x: 7.2, z: -2.75, width: 1.5, depth: 0.95, slug: "imperio-cafe" } as const;

/** The paper city of "Pânico de Estado", a corner of it on squared paper, on the bench of concepts: the folded map's middle and size. */
export const PAPER_CITY = { x: 2.65, z: -2.42, width: 1.9, depth: 0.82, slug: "panico-de-estado" } as const;

/**
 * The wave of wooden balls over its bench: where the row hangs (from x0 to x1 at z, the threads from
 * a rail at `rail` over the floor), how many balls, the least and greatest of them (they grow towards
 * the lifts), and how low the lowest hangs.
 */
export const WAVE = { x0: 4.0, x1: 8.1, z: -15.0, rail: 2.55, count: 13, small: 0.075, large: 0.17, low: 1.32 } as const;

/** The notebook of every sketch on its lectern by the lifts: the index of the room. */
export const INDEX = { id: "index-lectern", x: 11.2, z: -14.1, width: 0.75, depth: 0.55, height: 1.08, turn: 0.75 } as const;

/** Where the artist works: standing at the corner bench, turned to it, drawing. */
export const ARTIST = { x: -10.8, z: -3.75, faces: { x: -10.8, z: -2.2 } } as const;

/**
 * The skylight: a long opening in the ceiling over the back half of the room, its glass in panes
 * between dark beams. The sun comes through it from high over the back wall: `sun` points to it.
 */
export const SKYLIGHT = { x0: -7.2, x1: 7.6, z0: -16.4, z1: -10.6, pane: 1.2 } as const;
const SUN_RAW = { x: -0.26, y: 1, z: -0.46 } as const;
const SUN_LENGTH = Math.hypot(SUN_RAW.x, SUN_RAW.y, SUN_RAW.z);
export const SUN = { x: SUN_RAW.x / SUN_LENGTH, y: SUN_RAW.y / SUN_LENGTH, z: SUN_RAW.z / SUN_LENGTH } as const;

/** The beams of the ceiling: across the room (along z), every `every` metres from the far wall, this deep and wide. */
export const BEAMS = { every: 3.2, depth: 0.42, width: 0.26 } as const;

/**
 * The steel columns that carry the beams along the two long walls: under every other beam from the
 * far wall's first (x), their flange this far off the wall, and how far their web stands out of it.
 */
export const COLUMNS = {
  xs: Array.from({ length: Math.ceil((ROOM.east - 1 - (ROOM.west + BEAMS.every)) / (BEAMS.every * 2)) }, (_, i) => ROOM.west + BEAMS.every * (1 + 2 * i)),
  flange: 0.18,
  web: 0.34,
} as const;

/** The far wall's inscription: where its middle is (z, height) and how tall its letters are. */
export const INSCRIPTION = { z: -8.78, y: 4.9, height: 0.95 } as const;

/**
 * The pencil line on the floor, from the lifts to the table: points on the plan it passes through,
 * a little irregular, as a line drawn by hand. It starts between the two cabins.
 */
export const LINE: readonly { x: number; z: number }[] = [
  { x: 13.9, z: -8.55 },
  { x: 11.6, z: -8.2 },
  { x: 9.3, z: -7.1 },
  { x: 7.0, z: -6.6 },
  { x: 4.8, z: -7.5 },
  { x: 2.9, z: -8.6 },
  { x: 1.2, z: -8.7 },
  { x: -0.2, z: -8.35 },
];

/**
 * Where one stands to use each thing, and how near is near enough: the table (the macaw; and, by its
 * other end, the notebook of every sketch under it), the wave, the lectern of the index. Each is
 * looked at from there. The sketches' own places are their benches' (benchStand).
 */
export const STANDS = {
  macaw: { x: 0.35, z: -7.4, reach: 1.6, looks: { x: NOTEBOOK.x, z: NOTEBOOK.z } },
  notebook: { x: 0.35, z: -9.75, reach: 1.0, looks: { x: NOTEBOOK.x, z: NOTEBOOK.z - 0.4 } },
  wave: { x: 6.0, z: -13.45, reach: 1.5, looks: { x: 6.0, z: WAVE.z } },
  index: { x: 10.55, z: -13.05, reach: 1.15, looks: { x: INDEX.x, z: INDEX.z } },
} as const;

/**
 * The collection's four benches (Rick's brief of 21 Dec 2026, "Os projetos do ateliê"), seen from the
 * lifts: GAMES on the left, along the front wall over the coffee farm's bench and the bench of
 * concepts, near Theo; STORIES and ARCHIVES at the far wall, either side of its middle; SHOWCASES on
 * the right, along the back wall beside the wave. Each has a rail of dark wood on its wall with its
 * sheets clipped to it, its name over it, and its pieces' objects on the bench under them. `wall`
 * says which wall: front (z 0, facing -z), far (x west, facing +x) or back (z back, facing +z);
 * `slots` where its sheets hang along it (x on the front and back walls, z on the far wall), in the
 * order they fill; `rail` the sheets' top edge over the floor; `out` how far from the wall one
 * stands before a sheet; `objects` the pieces whose own object stands under one of its slots. No
 * slot is in front of one of the long walls' steel columns (COLUMNS).
 */
export type Wall = "front" | "far" | "back";

export interface BenchSpec {
  readonly id: BenchId;
  readonly wall: Wall;
  readonly slots: readonly number[];
  readonly rail: number;
  readonly out: number;
  readonly objects: Readonly<Record<string, number>>;
}

export const BENCH_SPECS: Readonly<Record<BenchId, BenchSpec>> = {
  games: { id: "games", wall: "front", slots: [COFFEE_BOOK.x, PAPER_CITY.x, 4.95, 0.75], rail: 3.05, out: 4.45, objects: { [COFFEE_BOOK.slug]: 0, [PAPER_CITY.slug]: 1 } },
  stories: {
    id: "stories",
    wall: "far",
    slots: [-4.4, -5.55, -6.7, -7.85],
    rail: 2.95,
    out: 1.75,
    objects: { "one-piece": 0, "age-of-dragons": 1, "spiderman-bnd": 2, "vingadores-doutor-destino": 3 },
  },
  archives: { id: "archives", wall: "far", slots: [-9.75, -10.9, -12.05, -13.2], rail: 2.95, out: 1.75, objects: { "as-copas": 0, "real-madrid-legacy": 1, "atlas-politico": 2 } },
  showcases: { id: "showcases", wall: "back", slots: [2.5, 0.85, -0.6], rail: 2.95, out: 3.6, objects: { akatsuki: 0, "nexus-geek": 1 } },
};

/** A sheet of the collection: ivory paper, portrait, a drawing on it, its name and an orange tab; how far it hangs off its wall. */
export const SHEET = { width: 0.94, height: 1.14, off: 0.06 } as const;

/** A sketch's sheet on a bench: its piece, its bench, which page of the bench it is on, its slot, and whether its own object stands under it. */
export interface PlacedSheet {
  readonly slug: string;
  readonly bench: BenchId;
  readonly page: number;
  readonly slot: number;
  readonly own: boolean;
}

/** Where every sketch is in the room: the sheets on the benches, how many pages each bench has, and the sketches only the notebook of every sketch has. */
export interface Collection {
  readonly sheets: readonly PlacedSheet[];
  readonly pages: Readonly<Record<BenchId, number>>;
  readonly loose: readonly string[];
}

/**
 * Where each sketch of `works` (the catalogue, in its order) is shown: on its bench, under its own
 * object's slot if it has one, else in the bench's next free slot; a bench that is full goes on to a
 * second page of sheets (and a third...). A sketch with no bench is in the notebook of every sketch
 * only. Nothing here needs the scene to be edited for a new sketch to be reachable.
 */
export function collection(works: readonly { readonly slug: string }[], presentation: Readonly<Record<string, { readonly bench: BenchId }>> = PRESENTATION): Collection {
  const sheets: PlacedSheet[] = [];
  const pages = { games: 0, stories: 0, archives: 0, showcases: 0 } as Record<BenchId, number>;
  const loose: string[] = [];
  for (const work of works) if (!presentation[work.slug] || !BENCH_SPECS[presentation[work.slug]!.bench]) loose.push(work.slug);
  for (const spec of Object.values(BENCH_SPECS)) {
    const here = works.filter((work) => presentation[work.slug]?.bench === spec.id);
    if (here.length === 0) continue;
    const taken = new Set<number>();
    const rest: string[] = [];
    for (const work of here) {
      const slot = spec.objects[work.slug];
      if (slot !== undefined && slot < spec.slots.length && !taken.has(slot)) {
        taken.add(slot);
        sheets.push({ slug: work.slug, bench: spec.id, page: 0, slot, own: true });
      } else rest.push(work.slug);
    }
    let page = 0;
    let free = spec.slots.map((_, slot) => slot).filter((slot) => !taken.has(slot));
    for (const slug of rest) {
      if (free.length === 0) {
        page += 1;
        free = spec.slots.map((_, slot) => slot);
      }
      sheets.push({ slug, bench: spec.id, page, slot: free.shift()!, own: false });
    }
    pages[spec.id] = page + 1;
  }
  return { sheets, pages, loose };
}

/** A point along a bench's wall: `along` it, `up` over the floor, `off` the wall into the room; and the way the wall faces. */
export function onWall(wall: Wall, along: number, up: number, off: number): { x: number; y: number; z: number; nx: number; nz: number } {
  if (wall === "front") return { x: along, y: up, z: ROOM.front - off, nx: 0, nz: -1 };
  if (wall === "back") return { x: along, y: up, z: ROOM.back + off, nx: 0, nz: 1 };
  return { x: ROOM.west + off, y: up, z: along, nx: 1, nz: 0 };
}

/**
 * Where along its wall a bench's name is painted: over the middle of its rail, or, where one of the
 * long walls' steel columns would stand in front of it, over the longest stretch of rail that is
 * clear (the showcases: a column between their sheets). `half` is half the width of the name.
 */
export function benchNameAt(bench: BenchId, half = 0.85): number {
  const { wall, slots } = BENCH_SPECS[bench];
  const lo = Math.min(...slots) - SHEET.width / 2;
  const hi = Math.max(...slots) + SHEET.width / 2;
  const middle = (lo + hi) / 2;
  const columns = wall === "far" ? [] : COLUMNS.xs.filter((x) => x > lo && x < hi);
  if (columns.every((x) => Math.abs(x - middle) > half + COLUMNS.web / 2)) return middle;
  const ends = [lo, ...columns, hi];
  let best = 0;
  for (let i = 1; i < ends.length - 1; i += 1) if (ends[i + 1]! - ends[i]! > ends[best + 1]! - ends[best]!) best = i;
  return (ends[best]! + ends[best + 1]!) / 2;
}

/** Where one stands before a bench's slot to look at its sheet: out from the wall, as far as the floor is free there. */
export function benchStand(bench: BenchId, slot: number): { x: number; z: number } {
  return wallStand(bench, BENCH_SPECS[bench].slots[slot]!);
}

/** Where a bench with more than one page of sheets has its tab to turn them: on its rail, past its last slot. */
export function pageTab(bench: BenchId): number {
  const slots = BENCH_SPECS[bench].slots;
  const lo = Math.min(...slots);
  const hi = Math.max(...slots);
  // Past the end away from the room's corner: the far wall's benches meet the front and back walls at their ends.
  return BENCH_SPECS[bench].wall === "far" ? (bench === "stories" ? lo - SHEET.width * 0.8 : hi + SHEET.width * 0.8) : hi + SHEET.width * 0.8;
}

/** Where one stands before a point along a bench's wall: out from the wall, as far as the floor is free there. */
export function wallStand(bench: BenchId, along: number): { x: number; z: number } {
  const spec = BENCH_SPECS[bench];
  for (let out = spec.out; out < spec.out + 3; out += 0.1) {
    const { x, z } = onWall(spec.wall, along, 0, out);
    if (walkable(x, z, CLEARANCE + 0.1)) return { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 };
  }
  const { x, z } = onWall(spec.wall, along, 0, spec.out + 3);
  return { x, z };
}

/** How near one stands to a sheet to have it offered: half the way to the next slot, at most a metre. */
export function benchReach(bench: BenchId): number {
  const slots = [...BENCH_SPECS[bench].slots].sort((a, b) => a - b);
  let least = Infinity;
  for (let i = 1; i < slots.length; i += 1) least = Math.min(least, slots[i]! - slots[i - 1]!);
  return Math.min(1, Number.isFinite(least) ? least * 0.55 : 1);
}

/** The stools by the benches: where they stand (things a body walks round). */
export const STOOLS: readonly { x: number; z: number }[] = [
  { x: 6.0, z: -4.0 },
  { x: 2.6, z: -3.55 },
  { x: 7.9, z: -13.75 },
];
export const STOOL = { radius: 0.2, height: 0.68 } as const;

/** A body's room round what it walks past: how far from a wall or a bench its middle stays. */
export const CLEARANCE = 0.32;

/** The boxes that stop a body: the tables and benches, the lectern, the stools. Their height over the floor. */
export function atelierBoxes(): PlanBox[] {
  const boxes: PlanBox[] = [TABLE, ...Object.values(BENCHES)].map(({ id, x0, x1, z0, z1, height }) => ({ id, x0, x1, z0, z1, height }));
  boxes.push({ id: INDEX.id, x0: INDEX.x - 0.34, x1: INDEX.x + 0.34, z0: INDEX.z - 0.34, z1: INDEX.z + 0.34, height: INDEX.height });
  STOOLS.forEach(({ x, z }, index) => boxes.push({ id: `stool-${index}`, x0: x - STOOL.radius, x1: x + STOOL.radius, z0: z - STOOL.radius, z1: z + STOOL.radius, height: STOOL.height }));
  return boxes;
}

/** Whether a body of `margin` stands clear on the plan at (x, z): in the room, off every box. */
export function walkable(x: number, z: number, margin = CLEARANCE): boolean {
  if (x < ROOM.west + margin || x > ROOM.east - margin || z < ROOM.back + margin || z > ROOM.front - margin) return false;
  return atelierBoxes().every((box) => x < box.x0 - margin || x > box.x1 + margin || z < box.z0 - margin || z > box.z1 + margin);
}

/**
 * The way the artist's pencil line takes on the floor from one place to another (to the bench she
 * sends the visitor to): round the tables and benches, never under them, as straight as it can go.
 * A search over the free floor in squares of 20 cm, its corners then cut wherever the straight way
 * is free. @returns the points from `from` to `to` (just the two when nothing is in the way)
 */
export function pencilPath(from: { x: number; z: number }, to: { x: number; z: number }, margin = 0.3): { x: number; z: number }[] {
  const CELL = 0.2;
  const columns = Math.ceil((ROOM.east - ROOM.west) / CELL);
  const rows = Math.ceil((ROOM.front - ROOM.back) / CELL);
  const boxes = atelierBoxes();
  const free = (x: number, z: number) =>
    x > ROOM.west + margin && x < ROOM.east - margin && z > ROOM.back + margin && z < ROOM.front - margin && boxes.every((box) => x < box.x0 - margin || x > box.x1 + margin || z < box.z0 - margin || z > box.z1 + margin);
  const centre = (cell: number) => ({ x: ROOM.west + ((cell % columns) + 0.5) * CELL, z: ROOM.back + (Math.floor(cell / columns) + 0.5) * CELL });
  const open = new Uint8Array(columns * rows);
  for (let cell = 0; cell < open.length; cell += 1) {
    const { x, z } = centre(cell);
    open[cell] = free(x, z) ? 1 : 0;
  }
  const cellOf = ({ x, z }: { x: number; z: number }) => {
    const column = Math.min(columns - 1, Math.max(0, Math.floor((x - ROOM.west) / CELL)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor((z - ROOM.back) / CELL)));
    // The nearest free square, if it is in one that is not.
    let best = row * columns + column;
    let bestDistance = open[best] ? 0 : Infinity;
    if (!open[best]) {
      for (let cell = 0; cell < open.length; cell += 1) {
        if (!open[cell]) continue;
        const at = centre(cell);
        const distance = Math.hypot(at.x - x, at.z - z);
        if (distance < bestDistance) {
          best = cell;
          bestDistance = distance;
        }
      }
    }
    return best;
  };
  const clear = (a: { x: number; z: number }, b: { x: number; z: number }) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08);
    for (let i = 1; i < steps; i += 1) if (!free(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)) return false;
    return true;
  };
  if (clear(from, to)) return [from, to];
  const start = cellOf(from);
  const goal = cellOf(to);
  const cost = new Float32Array(open.length).fill(Infinity);
  const came = new Int32Array(open.length).fill(-1);
  const done = new Uint8Array(open.length);
  const end = centre(goal);
  const guess = (cell: number) => {
    const at = centre(cell);
    return Math.hypot(at.x - end.x, at.z - end.z);
  };
  cost[start] = 0;
  const queue: number[] = [start];
  while (queue.length) {
    // The square nearest the goal by its best guess (a plain search: the floor has a few thousand squares).
    let pick = 0;
    for (let i = 1; i < queue.length; i += 1) if (cost[queue[i]!]! + guess(queue[i]!) < cost[queue[pick]!]! + guess(queue[pick]!)) pick = i;
    const cell = queue.splice(pick, 1)[0]!;
    if (cell === goal) break;
    if (done[cell]) continue;
    done[cell] = 1;
    const column = cell % columns;
    const row = Math.floor(cell / columns);
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dz) continue;
        const c = column + dx;
        const r = row + dz;
        if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
        const next = r * columns + c;
        // Diagonally only where both sides are free: never across the corner of a table.
        if (!open[next] || (dx && dz && (!open[row * columns + c] || !open[r * columns + column]))) continue;
        const through = cost[cell]! + (dx && dz ? Math.SQRT2 : 1) * CELL;
        if (through < cost[next]!) {
          cost[next] = through;
          came[next] = cell;
          queue.push(next);
        }
      }
    }
  }
  if (came[goal] === -1 && goal !== start) return [from, to];
  const cells: { x: number; z: number }[] = [];
  for (let cell = goal; cell !== -1; cell = came[cell]!) cells.unshift(centre(cell));
  const route = [from, ...cells.slice(1, -1), to];
  // Its corners cut: from each point, on to the farthest one in a straight free line.
  const path = [route[0]!];
  let at = 0;
  while (at < route.length - 1) {
    let next = route.length - 1;
    while (next > at + 1 && !clear(route[at]!, route[next]!)) next -= 1;
    path.push(route[next]!);
    at = next;
  }
  return path;
}

/** How long the floor's pencil line is, on the plan. */
export function lineLength(line: readonly { x: number; z: number }[] = LINE): number {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) total += Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.z - line[i - 1]!.z);
  return total;
}
