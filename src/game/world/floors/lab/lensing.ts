/**
 * How a black hole that does not turn bends the light of a thin disc round it, worked out once
 * and kept as a table — for the hole a visitor makes at the Lab's pit (lab/Hole.ts).
 *
 * The gallery's picture of the same thing (lab/blackHole.ts) follows every ray of every pixel
 * round the hole, a hundred and fifty steps each: it can, small and a strip at a time. Over the
 * pit the hole is as big as the hall's picture, every frame, on a laptop's graphics. But seen from
 * far off — and the eye here is tens of its radii away — the rays arrive side by side, and where a
 * ray goes depends only on where it crosses the plane in front of the eye. So each ray is
 * followed once, here, with the gallery's own step (the same pull, the same pace), and what is
 * kept for it is where it crosses the disc's plane, the first time and the second: the disc seen
 * straight, and the disc seen again round the back of the hole, the arc over and under its
 * shadow. Drawing the hole is then two readings of the table for a pixel, and the disc's light
 * at those two places.
 *
 * Everything is in Schwarzschild radii (the horizon is at 1). The eye looks from `tilt` degrees
 * over the disc's plane; the picture's right is the plane's x, and the table holds the right half
 * only: the left is its mirror (x and the orbit's lean change sign).
 */
export const LENS = {
  /** Degrees the eye is over the disc's plane. */
  tilt: 9,
  /** How far the table reaches across (from the middle) and up and down, in radii. */
  across: 16,
  up: 9,
  /** Its size: columns from the middle to the right edge, rows from the foot to the top. */
  columns: 192,
  rows: 216,
  /**
   * Where the rays start from, and how far out one is given up as gone. They start far enough for
   * every ray of the table to start over the disc's plane, the lowest row too (from × sin tilt is
   * more than up × cos tilt): a ray that started under it would have its crossings counted one
   * short, and the table would break along that row — a line of stray light under the disc.
   */
  from: 64,
  gone: 22,
} as const;

/** Inside this distance from the middle of the picture (radii) nothing comes back: the edge of the shadow, 3√3/2. */
export const SHADOW_EDGE = (3 * Math.sqrt(3)) / 2;

/** A crossing of the disc's plane that never happens: far outside any disc. */
const NOWHERE = 64;

/** What a ray does: where it crosses the disc's plane (x, z) and how much of the orbit's direction there points back along it, twice; and whether the hole takes it. */
export interface RayPath {
  readonly first: readonly [number, number, number];
  readonly second: readonly [number, number, number];
  readonly captured: boolean;
}

/**
 * Follows the ray that reaches the eye at (`bx`, `by`) of its picture — radii to the right of the
 * hole's middle and over it — back into the scene. The step is the gallery's: the pull is
 * -1.5 h² r / r⁵ (h the ray's angular momentum), the pace 0.045 of the distance.
 */
export function traceRay(bx: number, by: number): RayPath {
  const tilt = (LENS.tilt * Math.PI) / 180;
  const s = Math.sin(tilt);
  const c = Math.cos(tilt);
  // The eye is over the plane on the +z side; the picture's right is +x, its up (0, c, -s).
  let px = bx;
  let py = s * LENS.from + by * c;
  let pz = c * LENS.from - by * s;
  let vx = 0;
  let vy = -s;
  let vz = -c;
  const cx = py * vz - pz * vy;
  const cy = pz * vx - px * vz;
  const cz = px * vy - py * vx;
  const h2 = cx * cx + cy * cy + cz * cz;
  const hits: [number, number, number][] = [];
  let captured = false;
  for (let i = 0; i < 900; i += 1) {
    const r2 = px * px + py * py + pz * pz;
    const r = Math.sqrt(r2);
    const dt = Math.min(1.2, Math.max(0.015, 0.045 * r));
    const pull = (-1.5 * h2 * dt) / (r2 * r2 * r);
    const ox = px;
    const oy = py;
    const oz = pz;
    vx += pull * px;
    vy += pull * py;
    vz += pull * pz;
    px += vx * dt;
    py += vy * dt;
    pz += vz * dt;
    if (oy * py < 0) {
      const k = oy / (oy - py);
      const hx = ox + (px - ox) * k;
      const hz = oz + (pz - oz) * k;
      const rh = Math.hypot(hx, hz);
      const speed = Math.hypot(vx, vy, vz);
      // The orbit's direction there is (-z, 0, x); the ray comes to the eye against its own travel here.
      const toward = rh > 1e-6 && speed > 1e-6 ? -(-hz * vx + hx * vz) / (rh * speed) : 0;
      hits.push([hx, hz, toward]);
      if (hits.length === 2) break;
    }
    if (r < 1) {
      captured = true;
      break;
    }
    if (r > LENS.gone && px * vx + py * vy + pz * vz > 0) break;
  }
  const none: [number, number, number] = captured ? [0, 0, 0] : [NOWHERE, 0, 0];
  return { first: hits[0] ?? none, second: hits[1] ?? none, captured };
}

/** The picture's place (radii) of a column and a row of the table: the first column is the middle, the first row the foot. */
export function lensAt(column: number, row: number): { bx: number; by: number } {
  return { bx: (column / (LENS.columns - 1)) * LENS.across, by: -LENS.up + (row / (LENS.rows - 1)) * 2 * LENS.up };
}

/**
 * The table being made, a little at a time: four numbers a ray (x, z, lean, nothing), the first
 * crossings in one array and the second in another. Made once for the page, however many times
 * the floor is built.
 */
export interface LensTable {
  readonly first: Float32Array;
  readonly second: Float32Array;
  /** How many rows are done. */
  rows: number;
}

let table: LensTable | null = null;

/** The table, as far as it has got (made empty the first time it is asked for). */
export function lensTable(): LensTable {
  if (!table) {
    const cells = LENS.columns * LENS.rows * 4;
    table = { first: new Float32Array(cells), second: new Float32Array(cells), rows: 0 };
  }
  return table;
}

/**
 * Does more of the table: whole rows, until it is whole or `budget` milliseconds have gone (no
 * budget: all of it). @returns true once it is whole
 */
export function buildLens(budget = Infinity, now: () => number = () => performance.now()): boolean {
  const lens = lensTable();
  const until = now() + budget;
  while (lens.rows < LENS.rows) {
    const row = lens.rows;
    for (let column = 0; column < LENS.columns; column += 1) {
      const { bx, by } = lensAt(column, row);
      const path = traceRay(bx, by);
      const at = (row * LENS.columns + column) * 4;
      lens.first.set(path.first, at);
      lens.second.set(path.second, at);
    }
    lens.rows += 1;
    if (now() >= until) break;
  }
  return lens.rows >= LENS.rows;
}
