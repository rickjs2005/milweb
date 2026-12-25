import type { Vec3 } from "@/game/world/layout";
import type { FloorId } from "@/game/world/places";
import { CUT, endsAt, type Tray } from "./plan";
import { Kit, KIND, Sheet, TONE, type Kind, type Tone } from "./solids";

/**
 * What stands on each tray: the floor in a few shapes, to be told from the others across the room. They are symbols and
 * not furniture to scale: a screen as tall as a person is, so that it is a screen from two and a half metres, on a model
 * a twenty-fourth of the building's size. They stand near the open side, where whoever looks down into it sees them whole;
 * and each has one thing, and no more, of the colour of the house.
 */
type Scene = (kit: Kit, plain: boolean) => void;

/** 01 · Projects: a bench with two screens, a site on one and a system on the other, and a page drawn out on its board. */
const projects: Scene = (kit, plain) => {
  kit.box(-8.1, 2.1, 0.46, 0.62, -2.3, -0.95, TONE.sand, { top: TONE.ivory });
  for (const x of [-7.6, 1.35]) kit.box(x, x + 0.25, 0, 0.46, -2.15, -1.1, TONE.graphite);
  const screen = (x: number, turn: number, draw: (sheet: Sheet) => void) =>
    kit.put(x, 0, -1.7, turn, () => {
      if (!plain) kit.box(-0.35, 0.35, 0.62, 0.76, -0.2, 0.2, TONE.graphite, { cast: false });
      kit.box(-2.1, 2.1, 0.72, 1.94, -0.08, 0.08, TONE.ink, { cast: false });
      for (const half of [-1.05, 1.05]) kit.cast(half - 1, half + 1, 0.76, 1.9, -0.22, -0.12);
      const sheet = new Sheet(kit, [-2, 0.81, 0.08], [1, 0, 0], [0, 1, 0], 4, 1.04);
      sheet.block(0, 4, 0, 1.04, TONE.screen, KIND.lit, 0.01);
      draw(sheet);
    });
  screen(-5.3, 0.1, (sheet) => {
    sheet.block(0.2, 1.1, 0.8, 0.92, TONE.shownDark).block(0.2, 2.2, 0.16, 0.66, TONE.shown);
    sheet.block(2.5, 3.8, 0.5, 0.62, TONE.shownDark).block(2.5, 3.3, 0.26, 0.38, TONE.shownDark);
  });
  screen(-0.7, -0.1, (sheet) => {
    sheet.block(0, 0.8, 0, 1.04, TONE.shownDark);
    [0.28, 0.5, 0.4, 0.74].forEach((tall, i) => sheet.block(1.15 + i * 0.68, 1.57 + i * 0.68, 0.14, 0.14 + tall, TONE.shown));
  });
  // The page on its board, leaning back: read from above.
  const lean = 0.95;
  const up: Vec3 = [0, Math.sin(lean), -Math.cos(lean)];
  const foot: Vec3 = [4.5, 0.2, -0.95];
  const board = new Sheet(kit, foot, [1, 0, 0], up, 5, 2.12);
  board.block(0, 5, 0, 2.12, TONE.graphite, KIND.lit, 0).block(0.1, 4.9, 0.1, 2.02, TONE.paper, KIND.lit, 0.02);
  // Its edge on the left, which is the side it is seen from.
  const head: Vec3 = [foot[0], foot[1] + up[1] * 2.12, foot[2] + up[2] * 2.12];
  const deep = (at: Vec3): Vec3 => [at[0], at[1] - 0.12 * Math.cos(lean), at[2] - 0.12 * Math.sin(lean)];
  kit.face([foot, head, deep(head), deep(foot)], TONE.graphite);
  for (const x of [4.9, 9]) kit.box(x, x + 0.14, 0, 1.6, -2.3, -2.16, TONE.graphite, { cast: false });
  for (const t of [0, 1, 2]) kit.cast(4.5, 9.5, 0.2 + t * 0.56, 0.7 + t * 0.56, -1.45 - t * 0.4, -1.08 - t * 0.4);
  board.block(0.3, 1.3, 1.7, 1.86, TONE.ink, KIND.lit, 0.04);
  board.block(0.3, 4.7, 0.88, 1.54, TONE.sand, KIND.lit, 0.04);
  board.block(0.52, 2.6, 1.26, 1.4, TONE.ink, KIND.lit, 0.06).block(0.52, 1.6, 0.98, 1.16, TONE.ivory, KIND.accent, 0.06);
  for (const i of [0, 1, 2]) board.block(0.3 + i * 1.5, 1.7 + i * 1.5, 0.24, 0.72, TONE.bronze, KIND.lit, 0.04);
  if (!plain) for (const i of [0, 1, 2]) board.block(3.2 + i * 0.54, 3.6 + i * 0.54, 1.73, 1.83, TONE.bronze, KIND.lit, 0.04);
};

/** 02 · Media: a wide screen, its two ends turned in, and before it the tracks of an edit, one above the other, the head over one of the cuts. */
const media: Scene = (kit, plain) => {
  const [low, high] = [0.58, 1.84];
  const turns = [[-5.3, -1.8], [-2.6, -2.7], [4.3, -2.7], [7, -1.8]] as const;
  turns.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = turns[i]!;
    const long = Math.hypot(x1 - x0, z1 - z0);
    const leaf = new Sheet(kit, [x0, low, z0], [(x1 - x0) / long, 0, (z1 - z0) / long], [0, 1, 0], long, high - low);
    leaf.block(0, long, 0, high - low, TONE.ink, KIND.lit, 0);
    const middle = i === 1;
    leaf.block(i === 0 ? 0.1 : 0, i === 2 ? long - 0.1 : long, 0.1, high - low - 0.1, middle ? TONE.screen : TONE.shaded, KIND.lit, 0.015);
    if (middle) leaf.shape([[long / 2 - 0.42, 0.18], [long / 2 + 0.58, 0.63], [long / 2 - 0.42, 1.08]], TONE.shownDark, KIND.lit, 0.03);
    kit.cast(Math.min(x0, x1) + 0.2, Math.max(x0, x1) - 0.2, low, high, Math.min(z0, z1) - 0.15, Math.min(z0, z1) - 0.05);
  });
  kit.box(-1.8, 3.5, 0, 0.6, -3, -2.75, TONE.graphite);
  // The tracks, in relief, each a step up from the one before it: three of them, cut where a film is.
  const tracks: readonly (readonly (readonly [from: number, to: number, of: Tone])[])[] = [
    [[-3.9, -2.3, TONE.sand], [-2.15, 2.2, TONE.bronze], [2.35, 5.3, TONE.sand]],
    [[-3.2, 0.2, TONE.leaf], [0.35, 2.6, TONE.ivory], [2.75, 4.6, TONE.leaf]],
    [[-3.9, -1.3, TONE.ivory], [-1.15, 1.6, TONE.sand], [1.75, 5.7, TONE.ivory]],
  ];
  tracks.forEach((cuts, i) => {
    const [y, z] = [0.06 + i * 0.2, -0.95 - i * 0.36];
    kit.box(-4.1, 5.9, 0, y, z - 0.36, z, TONE.graphite);
    for (const [x0, x1, of] of cuts) kit.box(x0, x1, y, y + 0.17, z - 0.3, z - 0.03, of, { cast: !plain });
  });
  kit.box(1.62, 1.73, 0, 0.98, -0.93, -0.86, TONE.ivory, { cast: false, kind: KIND.accent });
  if (!plain) kit.box(1.5, 1.85, 0.86, 1, -0.93, -0.84, TONE.ivory, { cast: false, kind: KIND.accent });
};

/** 03 · The sketch room: a sheet folded to stand; another with one fold in it, the shape of the arch over them; and a form that is not all there yet. */
const sketches: Scene = (kit) => {
  const both = (corners: readonly Vec3[], front: Tone, behind: Tone) => {
    kit.face(corners, front);
    kit.face([...corners].reverse(), behind);
  };
  const zigzag = Array.from({ length: 6 }, (_, i) => [-4.1 + i * 0.78, i % 2 === 0 ? -1.05 : -1.75] as const);
  zigzag.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = zigzag[i]!;
    both([[x0, 0, z0], [x1, 0, z1], [x1, 1.62, z1], [x0, 1.62, z0]], TONE.paper, TONE.sand);
    kit.cast(x0 + 0.1, x1 - 0.1, 0, 1.55, Math.min(z0, z1) + 0.28, Math.min(z0, z1) + 0.42);
  });
  // Turned, to show that it is hollow.
  kit.put(1.95, 0, -2.05, 0.9, () => {
    const [half, tall, long] = [0.95, 1.5, 0.85];
    for (const side of [-1, 1]) {
      const slope: readonly Vec3[] = [[side * half, 0, side * long], [side * half, 0, -side * long], [0, tall, -side * long], [0, tall, side * long]];
      both(slope, TONE.paper, TONE.sand);
      for (const t of [0.2, 0.65]) kit.cast(side * half * (1 - t) - 0.06, side * half * (1 - t) + 0.06, tall * t - 0.25, tall * t + 0.2, -0.5, 0.5);
    }
  });
  // The form: a cube of bars, two of its faces filled, and a corner still to be drawn.
  const [x0, x1, y0, y1, z0, z1, w] = [4.7, 6.6, 0, 1.86, -2.85, -0.98, 0.15];
  const bar = (ax: number, bx: number, ay: number, by: number, az: number, bz: number, accent = false) => kit.box(ax, bx, ay, by, az, bz, accent ? TONE.ivory : TONE.graphite, { cast: false, kind: accent ? KIND.accent : KIND.lit });
  kit.box(x0 + 0.03, x0 + 0.1, y0 + w, y1 - w, z0 + w, z1 - w, TONE.paper);
  kit.face([[x0 + w, y0 + 0.08, z1 - w], [x1 - w, y0 + 0.08, z1 - w], [x1 - w, y0 + 0.08, z0 + w], [x0 + w, y0 + 0.08, z0 + w]], TONE.sand);
  kit.face([[x0 + w, y0 + w, z0 + 0.08], [x1 - w, y0 + w, z0 + 0.08], [x0 + w, y1 - w, z0 + 0.08]], TONE.paper);
  // The bars there are ...
  for (const x of [x0, x1 - w]) bar(x, x + w, y0, y0 + w, z0 + w, z1 - w);
  for (const z of [z0, z1 - w]) bar(x0, x1, y0, y0 + w, z, z + w);
  bar(x0, x0 + w, y0 + w, y1 - w, z0, z0 + w);
  bar(x0, x0 + w, y0 + w, y1 - w, z1 - w, z1);
  bar(x1 - w, x1, y0 + w, y1, z0, z0 + w);
  bar(x0, x1 - w, y1 - w, y1, z0, z0 + w);
  bar(x0, x0 + w, y1 - w, y1, z0 + w, z1);
  // ... one that stops half way, and the one being drawn.
  bar(x0 + w, x0 + 1, y1 - w, y1, z1 - w, z1);
  bar(x1 - w, x1, y0 + w, y0 + 1.05, z1 - w, z1, true);
};

/** 04 · The Lab: a cut core over its base, and three lines of copper from it. */
const lab: Scene = (kit, plain) => {
  const [cx, cy, cz, r] = [2, 1.06, -1.85, 0.86];
  facets(kit, [cx, cy, cz], r, (y) => (y > 0.5 ? TONE.paper : y > -0.3 ? TONE.ivory : TONE.sand));
  // Its base, eight-sided, with a line of light under the core.
  prism(kit, cx, cz, 0.92, 0, 0.16, 8, TONE.graphite);
  prism(kit, cx, cz, 0.74, 0.16, 0.26, 8, TONE.ivory, 0.74, KIND.accent, TONE.graphite);
  kit.cast(cx - 0.75, cx + 0.75, 0, 0.16, cz - 0.75, cz + 0.75);
  // One to each side, and one higher, behind to the right: out from the core, and down into the floor.
  const w = 0.18;
  for (const [x, z, y] of [[-1.35, -1.55, 1.14], [5.25, -1.55, 1.14], [3.95, -2.7, 1.66]] as const) {
    kit.box(Math.min(x - w / 2, cx), Math.max(x + w / 2, cx), y - w, y, z - w / 2, z + w / 2, TONE.copper, { cast: !plain });
    kit.box(x - w / 2, x + w / 2, 0.26, y - w, z - w / 2, z + w / 2, TONE.copper, { cast: false });
    kit.box(x - 0.34, x + 0.34, 0, 0.26, z - 0.34, z + 0.34, TONE.graphite);
  }
};

/** Where the light of the office's lamp comes from: it is its own, over the table. */
export const LAMP: Vec3 = [2.53, 1.9, -1.68];

/** 05 · The office: a table, two chairs to talk across it, and the lamp over them. */
const office: Scene = (kit) => {
  kit.box(1.5, 3.55, 0.72, 0.88, -2.35, -1.05, TONE.sand, { top: TONE.ivory });
  for (const x of [1.62, 3.28]) kit.box(x, x + 0.15, 0, 0.72, -2.2, -1.2, TONE.graphite, { cast: false });
  for (const facing of [1, -1] as const) {
    // Their backs to the arch, each to its own side of it.
    const at = (from: number, to: number): [number, number] => (facing > 0 ? [0.58 + from, 0.58 + to] : [4.47 - to, 4.47 - from]);
    kit.box(...at(0.12, 0.86), 0.4, 0.54, -2.05, -1.35, TONE.sand);
    kit.box(...at(0, 0.14), 0.4, 1.16, -2.05, -1.35, TONE.sand);
    for (const z of [-2, -1.5]) for (const x of [0.04, 0.72]) kit.box(...at(x, x + 0.1), 0, 0.4, z, z + 0.1, TONE.graphite, { cast: false });
  }
  // The lamp: from behind the table, over the middle of it.
  kit.box(2.46, 2.6, 0, 2.5, -2.85, -2.71, TONE.graphite, { cast: false });
  kit.box(2.46, 2.6, 2.38, 2.5, -2.71, -1.65, TONE.graphite, { cast: false });
  prism(kit, LAMP[0], LAMP[2], 0.56, 1.92, 2.36, 8, TONE.screen, 0.32);
  kit.box(1.75, 2.35, 0.88, 0.98, -1.55, -1.15, TONE.ivory, { cast: false, kind: KIND.accent });
};

export const SCENES: Readonly<Record<FloorId, Scene>> = { projects, media, sketches, lab, office };

/* ------------------------------------------------------------------ what they are made with */

/** An upright prism of so many sides, narrower at the top when `top` says so, and of something else there when `cap` does. */
function prism(kit: Kit, x: number, z: number, radius: number, y0: number, y1: number, sides: number, of: Tone, top = radius, kind: Kind = KIND.lit, cap: Tone | null = null): void {
  const at = (i: number, r: number, y: number): Vec3 => {
    const angle = ((i + 0.5) / sides) * Math.PI * 2;
    return [x + Math.sin(angle) * r, y, z + Math.cos(angle) * r];
  };
  for (let i = 0; i < sides; i += 1) kit.face([at(i, radius, y0), at(i + 1, radius, y0), at(i + 1, top, y1), at(i, top, y1)], of, kind);
  kit.face(Array.from({ length: sides }, (_, i) => at(i, top, y1)), cap ?? of, cap ? KIND.lit : kind);
}

/** Twenty facets round a point: a cut stone, the crown of a tree. */
function facets(kit: Kit, at: Vec3, radius: number, of: (y: number) => Tone, turn = 0.35, uneven = 0): void {
  const golden = (1 + Math.sqrt(5)) / 2;
  const long = Math.hypot(1, golden);
  const corners = ([[-1, golden, 0], [1, golden, 0], [-1, -golden, 0], [1, -golden, 0], [0, -1, golden], [0, 1, golden], [0, -1, -golden], [0, 1, -golden], [golden, 0, -1], [golden, 0, 1], [-golden, 0, -1], [-golden, 0, 1]] as const).map(([x, y, z], i): Vec3 => {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const pull = 1 + uneven * Math.sin(i * 12.9898 + 4.1);
    return [((x * cos + z * sin) / long) * pull, (y / long) * pull, ((z * cos - x * sin) / long) * pull];
  });
  const sides = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] as const;
  for (const side of sides) {
    const face = side.map((i) => corners[i]!);
    const y = (face[0]![1] + face[1]![1] + face[2]![1]) / 3;
    kit.face(face.map(([fx, fy, fz]): Vec3 => [at[0] + fx * radius, at[1] + fy * radius, at[2] + fz * radius]), of(y));
  }
  // What it keeps from the light is a block inside it, clear of every facet: they are not to be in their own shade.
  const block = radius * 0.4;
  kit.cast(at[0] - block, at[0] + block, at[1] - block, at[1] + block, at[2] - block, at[2] + block);
}

/** How far out of a tree's middle the ends of its crown may go, for a crown so wide: they are uneven. */
const UNEVEN = 0.16;

/** A small tree in its pot: how tall it is, and how wide its crown to either side. */
function tree(kit: Kit, x: number, z: number, tall: number, crown: number): void {
  kit.box(x - 0.28, x + 0.28, 0, 0.42, z - 0.28, z + 0.28, TONE.graphite);
  kit.box(x - 0.05, x + 0.05, 0.42, tall - crown * 1.4, z - 0.05, z + 0.05, TONE.bronze, { cast: false });
  facets(kit, [x, tall - crown, z], crown, () => TONE.leaf, x, UNEVEN);
}

/** A thin rail along the open side, from one post to the next. */
function rail(kit: Kit, x0: number, x1: number, z: number): void {
  const [tall, w] = [0.92, 0.07];
  const posts = Math.max(1, Math.round((x1 - x0) / 1.5));
  for (let i = 0; i <= posts; i += 1) {
    const x = x0 + ((x1 - x0 - w) * i) / posts;
    kit.box(x, x + w, 0, tall, z - w, z, TONE.bronze, { cast: false });
  }
  kit.box(x0, x1, tall, tall + w, z - w, z, TONE.sand, { cast: false });
}

/** What a tray has besides its scene: rails at its two ends, a tree where there is room for one; the last, under the gable, has room for neither. On a small device there is none of it. */
export function dressing(kit: Kit, tray: Tray): void {
  const [left, right] = endsAt(tray, 1);
  const z = CUT.front - 0.12;
  const reach = Math.min(2.2, (tray.x1 - tray.x0) * 0.1);
  if (tray.index < 4) {
    rail(kit, left + 0.05, left + 0.05 + reach, z);
    rail(kit, right - 0.05 - reach, right - 0.05, z);
  }
  // By the arch, as near as its crown may come to it: on the right, on the left, on the right.
  const by = (side: 0 | 1, tall: number, crown: number) => tree(kit, endsAt(tray, tall)[side] + (side ? -1 : 1) * crown * (1 + UNEVEN), -2.3, tall, crown);
  if (tray.index === 0) by(1, 1.85, 0.58);
  if (tray.index === 1) by(0, 1.8, 0.56);
  if (tray.index === 2) by(1, 1.6, 0.44);
}

/** The ground floor, under them all: the desk, two seats, the lifts. It has no name here: it is where the visitor is. */
export function groundFloor(kit: Kit, plain: boolean): void {
  kit.box(-1.7, 1.7, 0, 0.95, -2.6, -1.7, TONE.stone, { top: TONE.bronze });
  for (const x of [-9.4, -6.2]) {
    kit.box(x, x + 2.5, 0, 0.45, -2.6, -1.5, TONE.ivory);
    kit.box(x, x + 2.5, 0.45, 0.95, -2.9, -2.6, TONE.sand);
  }
  for (const x of [6.6, 9.2]) {
    kit.box(x, x + 1.9, 0, 2.1, -3.4, -2.6, TONE.stone);
    new Sheet(kit, [x + 0.35, 0, -2.6], [1, 0, 0], [0, 1, 0], 1.2, 1.7).block(0, 1.2, 0, 1.7, TONE.bronze);
  }
  if (!plain) kit.box(-2.7, 2.7, 0, 1.9, -4.2, -4, TONE.graphite);
}
