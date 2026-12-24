import { ShapeUtils, Vector2 } from "three";
import { HQ } from "@/game/world/layout";
import { MODEL } from "@/game/world/lobby/plan";
import { ARCH_LEFT, ARCH_OPENING, ARCH_RIGHT, DEPTH, MONOGRAM, SLAB, WING, WING_GLASS, insideOutline, type Point2 } from "@/game/world/layout/massing";
import type { FigureData } from "../genesisFigure";
import { MARKS } from "./plan";

/**
 * The shapes the Neural Core takes, each as so many points: where they are, which way they face, how
 * bright they are and which part of the shape they belong to. The brain is sampled from a real one and
 * comes in a file (brainFile.ts); the other four are worked out here — the double helix and the galaxy
 * from their own curves, the headquarters from the building's own numbers (the ones its miniature in
 * the lobby is made from), the figure from the points of the one in the Genesis chamber.
 *
 * Every one gives as many points as it is asked for, always the same for the same number (the random
 * is seeded), and in such an order that any first part of them is the whole shape, thinner: a modest
 * machine draws the first of the same points. A shape is given in its own upright frame; how it stands
 * before the visitor is plan.ts, STANCE.
 *
 * Each is made in steps (`helixSteps` and the others), a few hundred points to a step, so that a floor
 * that is on stage makes them between one frame and the next; `helix` and the others are the same, at once.
 */

export interface Cloud {
  readonly count: number;
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly light: Float32Array;
  /** Which part of the shape each point is (0 to 31): what can be lit by itself. See PART. */
  readonly part: Uint8Array;
  /** Where the lights of the six projects are in it and which way those places face; null for a shape that has none. */
  readonly marks: { readonly position: Float32Array; readonly normal: Float32Array } | null;
}

/** The parts of each shape that can be lit by themselves. */
export const PART = {
  /** The helix: a stretch of the first strand, with its rungs, for each project (0 to 5); dust; a stretch of the second for each technology. */
  dnaDust: 7,
  dnaTech: 8,
  /** The galaxy: an arm for each project (0 to 5); its middle; what lies between the arms. */
  galaxyCore: 6,
  galaxyDust: 7,
  /** The headquarters: a storey for each stop of the lifts (0 the ground); its masses; the ground it stands on. */
  houseMass: 6,
  houseGround: 7,
  /** The figure: its body, its head, what thins out. */
  figureBody: 0,
  figureHead: 1,
  figureFading: 2,
} as const;
/** How many parts a shape may have. */
export const PARTS = 32;

export type Random = () => number;

/** A shape being made: each step is a few hundred points, and the last gives it. */
export type Steps = Generator<void, Cloud, void>;
/** How many points a step makes. */
const STEP = 700;

/** A shape made to its end. */
function whole(steps: Steps): Cloud {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** The same numbers every time for the same seed (mulberry32). */
export function seeded(seed: number): Random {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** The k-th of a run of numbers spread evenly over 0 to 1, however many of them are taken. */
const spread = (k: number, step = 0.618033988749895) => (k * step) % 1;

/** A cloud being filled, a point at a time. */
class Filling {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly light: Float32Array;
  readonly part: Uint8Array;
  private at = 0;

  constructor(readonly count: number) {
    this.position = new Float32Array(count * 3);
    this.normal = new Float32Array(count * 3);
    this.light = new Float32Array(count);
    this.part = new Uint8Array(count);
  }

  add(x: number, y: number, z: number, nx: number, ny: number, nz: number, light: number, part: number): void {
    const i = this.at;
    if (i >= this.count) return;
    this.at += 1;
    this.position[i * 3] = x;
    this.position[i * 3 + 1] = y;
    this.position[i * 3 + 2] = z;
    const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    this.normal[i * 3] = nx / long;
    this.normal[i * 3 + 1] = ny / long;
    this.normal[i * 3 + 2] = nz / long;
    this.light[i] = clamp(light);
    this.part[i] = part;
  }

  done(marks: Cloud["marks"] = null): Cloud {
    if (this.at !== this.count) throw new Error(`a shape gave ${this.at} of ${this.count} points`);
    return { count: this.count, position: this.position, normal: this.normal, light: this.light, part: this.part, marks };
  }
}

const marksOf = (list: readonly { readonly at: readonly [number, number, number]; readonly faces: readonly [number, number, number] }[]): Cloud["marks"] => ({
  position: Float32Array.from(list.flatMap((mark) => mark.at)),
  normal: Float32Array.from(list.flatMap((mark) => mark.faces)),
});

/* ------------------------------------------------------------------ the helix */

/**
 * The double helix: two strands half a turn apart round the same upright axis, so many turns, with
 * rungs between them at the same height on both. The strands are strings of beads; a rung is two
 * halves that do not quite meet. The first strand has the six projects along it, the second the
 * technologies they were made with.
 */
export const HELIX = { radius: 0.285, long: 2.14, turns: 1.62, strand: 0.031, beads: 118, rungs: 25, rung: 0.0065 } as const;

/** A strand's point: `t` along it (0 its foot, 1 its top), `phase` which of the two. */
export function strandAt(t: number, phase: number): [number, number, number] {
  const turn = t * HELIX.turns * TAU + phase;
  return [Math.cos(turn) * HELIX.radius, (t - 0.5) * HELIX.long, Math.sin(turn) * HELIX.radius];
}

/** Where along the first strand a project is, and along the second a technology of so many. */
export const projectAlong = (index: number): number => (index + 0.5) / MARKS;
export const technologyAlong = (index: number, of: number): number => (index + 0.5) / Math.max(1, of);

export const helix = (count: number, technologies = 21, seed = 0x0d4a): Cloud => whole(helixSteps(count, technologies, seed));

export function* helixSteps(count: number, technologies = 21, seed = 0x0d4a): Steps {
  const random = seeded(seed);
  const fill = new Filling(count);
  const { radius, long, turns, strand, beads, rungs, rung } = HELIX;
  const slope = long / (turns * TAU);
  const shown = Math.min(technologies, PARTS - PART.dnaTech);
  for (let i = 0; i < count; i += 1) {
    if (i % STEP === STEP - 1) yield;
    const kind = spread(i, 0.7548776662466927);
    if (kind < 0.7) {
      // On a strand: round it, bead by bead.
      const first = spread(i, 0.5698402909980532) < 0.5;
      const t = spread(i) * 0.999;
      const phase = first ? 0 : Math.PI;
      const turn = t * turns * TAU + phase;
      const round = random() * TAU;
      const bead = Math.abs(Math.sin(t * beads * Math.PI));
      const r = strand * (0.56 + 0.44 * Math.sqrt(bead));
      const [cx, cy, cz] = strandAt(t, phase);
      // Across the strand: outwards from the axis, and along the axis square to the way it climbs.
      const out: [number, number, number] = [Math.cos(turn), 0, Math.sin(turn)];
      const along = Math.hypot(radius, slope);
      const up: [number, number, number] = [(Math.sin(turn) * slope) / along, radius / along, (-Math.cos(turn) * slope) / along];
      const n = [0, 1, 2].map((k) => Math.cos(round) * out[k]! + Math.sin(round) * up[k]!) as [number, number, number];
      const part = first ? Math.min(MARKS - 1, Math.floor(t * MARKS)) : PART.dnaTech + Math.min(shown - 1, Math.floor(t * shown));
      fill.add(cx + n[0] * r, cy + n[1] * r, cz + n[2] * r, ...n, 0.34 + 0.66 * bead * (0.55 + 0.45 * random()), part);
    } else if (kind < 0.94) {
      // On a rung: from one strand to the other at one height, open in the middle.
      const which = Math.floor(spread(i) * rungs);
      const t = (which + 0.5) / rungs;
      let s = random();
      s = s < 0.5 ? s * 0.94 : 0.53 + (s - 0.5) * 0.94;
      const a = strandAt(t, 0);
      const b = strandAt(t, Math.PI);
      const round = random() * TAU;
      const turn = t * turns * TAU;
      const n: [number, number, number] = [-Math.sin(turn) * Math.cos(round), Math.sin(round), Math.cos(turn) * Math.cos(round)];
      fill.add(a[0] + (b[0] - a[0]) * s + n[0] * rung, a[1] + n[1] * rung, a[2] + (b[2] - a[2]) * s + n[2] * rung, ...n, 0.24 + 0.36 * random(), Math.min(MARKS - 1, Math.floor(t * MARKS)));
    } else {
      // A little of it in the air round it.
      const turn = random() * TAU;
      const r = radius * (0.35 + 1.25 * Math.sqrt(random()));
      const y = (random() - 0.5) * long * 1.02;
      fill.add(Math.cos(turn) * r, y, Math.sin(turn) * r, Math.cos(turn), 0, Math.sin(turn), 0.05 + 0.16 * random(), PART.dnaDust);
    }
  }
  return fill.done(
    marksOf(
      Array.from({ length: MARKS }, (_, index) => {
        const t = projectAlong(index);
        const turn = t * turns * TAU;
        const [x, y, z] = strandAt(t, 0);
        const out: [number, number, number] = [Math.cos(turn), 0, Math.sin(turn)];
        return { at: [x + out[0] * strand, y, z + out[2] * strand] as const, faces: out };
      }),
    ),
  );
}

/** Where a technology's light is on the second strand. */
export function technologyAt(index: number, of: number): [number, number, number] {
  const t = technologyAlong(index, of);
  const [x, y, z] = strandAt(t, Math.PI);
  const turn = t * HELIX.turns * TAU + Math.PI;
  return [x + Math.cos(turn) * HELIX.strand, y, z + Math.sin(turn) * HELIX.strand];
}

/* ------------------------------------------------------------------ the galaxy */

/**
 * The galaxy: a disc with six arms wound the same way, one for each project, close and thick in the
 * middle and thin and fine at the tips. Its plane is upright's own floor.
 */
export const GALAXY = { arms: MARKS, wound: 3.75, star: 0.68 } as const;

export const galaxy = (count: number, seed = 0x6a1a): Cloud => whole(galaxySteps(count, seed));

export function* galaxySteps(count: number, seed = 0x6a1a): Steps {
  const random = seeded(seed);
  const bell = () => (random() + random() + random() - 1.5) * 2;
  const fill = new Filling(count);
  const { arms, wound } = GALAXY;
  for (let i = 0; i < count; i += 1) {
    if (i % STEP === STEP - 1) yield;
    const kind = spread(i, 0.7548776662466927);
    if (kind < 0.15) {
      // Its middle: a bulge that thins out from the very centre, with no edge.
      const r = Math.min(0.36, -0.095 * Math.log(1 - 0.98 * random()));
      const turn = random() * TAU;
      const h = bell() * 0.03 * Math.exp(-r * 6);
      fill.add(Math.cos(turn) * r, h, Math.sin(turn) * r, 0, 1, 0, 0.13 + 0.3 * Math.exp(-r * 9) + 0.45 * Math.pow(random(), 4), PART.galaxyCore);
      continue;
    }
    const between = kind > 0.78;
    const arm = i % arms;
    // As many to a ring near the middle as to one far out: so it is close within and open at the tips.
    const r = 0.06 + 0.94 * Math.pow(random(), between ? 1.3 : 0.92);
    // Some of an arm is close about its line, more of it goes along beside it, and some strays: so far across it.
    const which = random();
    const across = bell() * (which < 0.36 ? 0.013 + 0.012 * r : which < 0.8 ? 0.045 + 0.03 * r : 0.085 + 0.05 * r);
    const off = between ? random() * TAU : (across * Math.sqrt(1 + wound * wound * r * r)) / Math.max(r, 0.12);
    const turn = (arm * TAU) / arms + wound * r + off;
    const out = r + bell() * (between ? 0.03 : 0.006);
    const thick = 0.02 * (1 - 0.86 * r);
    // How near the arm's own line: its spine is what is bright.
    const spine = between ? 0 : Math.exp(-Math.pow(across * 26, 2));
    // Most of its stars are faint and a few are not, as in the sky.
    const star = Math.pow(random(), 7);
    const light = between ? 0.08 + 0.15 * random() + 0.55 * star : (0.13 + 0.17 * random() + 0.24 * spine + 0.75 * star) * (1.14 - 0.5 * r);
    fill.add(Math.cos(turn) * out, bell() * thick, Math.sin(turn) * out, 0, 1, 0, light, between ? PART.galaxyDust : arm);
  }
  return fill.done(
    marksOf(
      Array.from({ length: MARKS }, (_, arm) => {
        const turn = (arm * TAU) / arms + wound * GALAXY.star;
        return { at: [Math.cos(turn) * GALAXY.star, 0.012, Math.sin(turn) * GALAXY.star] as const, faces: [0, 1, 0] as const };
      }),
    ),
  );
}

/* ------------------------------------------------------------------ the headquarters */

/** The building's metres to the core's units, and what is its middle. */
export const HOUSE = { scale: 1 / 28.6, middle: { x: 0, y: 12.6, z: -1.6 }, back: -11.5 } as const;

/** A point of the building (its layout's metres) in the core's frame: its front looks at the visitor, its right is their right. */
export function houseAt(x: number, y: number, z: number): [number, number, number] {
  const { scale, middle } = HOUSE;
  return [(z - middle.z) * scale, (y - middle.y) * scale, -(x - middle.x) * scale];
}
/** A direction of the building, likewise. */
const houseTurn = (x: number, y: number, z: number): [number, number, number] => [z, y, -x];

interface Stretch {
  readonly weight: number;
  readonly put: (fill: Filling, random: Random, k: number) => void;
}

/**
 * The stop of the lifts a height of the wing belongs to: its five storeys are the five floors, 1 the
 * lowest. (The ground, 0, is the lobby behind the arch, which the wing has nothing of.)
 */
export function storeyAt(y: number): number {
  return clamp(Math.floor((y - HQ.podium.height) / HQ.wing.storey) + 1, 1, 5);
}

/**
 * The headquarters as light: the edges of its three masses drawn close, their faces in a fine even
 * grid, the wing's glass storey by storey between its fins, the lobby's between its posts, the door,
 * the six steps and the monogram. From the same outlines as the lobby's miniature.
 */
export const house = (count: number, seed = 0x5ede): Cloud => whole(houseSteps(count, seed));

export function* houseSteps(count: number, seed = 0x5ede): Steps {
  const random = seeded(seed);
  const fill = new Filling(count);
  const { podium, stairs, cheek, wing, portal, reception, doors, signWall } = HQ;
  const H = podium.height;
  const back = HOUSE.back;
  const list: Stretch[] = [];
  const put = (into: Filling, x: number, y: number, z: number, n: readonly [number, number, number], light: number, part: number) => into.add(...houseAt(x, y, z), ...houseTurn(...n), light, part);

  /** A line of the building, drawn close. */
  const line = (a: readonly [number, number, number], b: readonly [number, number, number], n: readonly [number, number, number], light: number, part: number, dense = 1) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    list.push({
      weight: long * 1.15 * dense,
      put: (into, rnd, k) => {
        const t = spread(k);
        const off = () => (rnd() - 0.5) * 0.11;
        put(into, a[0] + (b[0] - a[0]) * t + off(), a[1] + (b[1] - a[1]) * t + off(), a[2] + (b[2] - a[2]) * t + off(), n, light * (0.72 + 0.28 * rnd()), part);
      },
    });
  };
  /** The outline of a mass at its front, and its edges back into the depth. */
  const outline = (points: readonly Point2[], z: number, light: number, part: number, dense = 1) => {
    points.forEach(([x, y], index) => {
      const [nx, ny] = points[(index + 1) % points.length]!;
      line([x, y, z], [nx, ny, z], [0, 0.35, 1], light, part, dense);
    });
  };
  /** A face of a mass towards the plaza, in rows: its places on a grid, so that it reads as a wall. */
  const face = (points: readonly Point2[], z: number, light: number, part: number | ((x: number, y: number) => number), dense: number, pitch: number, skip: (x: number, y: number) => boolean = () => false) => {
    const flat = points.map(([x, y]) => new Vector2(x, y));
    const area = Math.abs(ShapeUtils.area(flat));
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    list.push({
      weight: area * dense,
      put: (into, rnd) => {
        for (let tries = 0; tries < 60; tries += 1) {
          const x = x0 + Math.round((rnd() * (x1 - x0)) / pitch) * pitch;
          const y = y0 + Math.round((rnd() * (y1 - y0)) / pitch) * pitch;
          if (!insideOutline(points, x, y) || skip(x, y)) continue;
          put(into, x, y, z, [0, 0, 1], light * (0.55 + 0.45 * rnd()), typeof part === "number" ? part : part(x, y));
          return;
        }
        const [x, y] = points[0]!;
        put(into, x, y, z, [0, 0, 1], light, typeof part === "number" ? part : part(x, y));
      },
    });
  };
  /** The side of a mass between two of its corners, back into the depth. */
  const side = (a: Point2, b: Point2, z0: number, z1: number, n: readonly [number, number, number], light: number, part: number, dense: number) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    list.push({
      weight: long * Math.abs(z1 - z0) * dense,
      put: (into, rnd) => {
        const t = Math.round(rnd() * 44) / 44;
        const s = Math.round(rnd() * 26) / 26;
        put(into, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z0 + (z1 - z0) * s, n, light * (0.5 + 0.5 * rnd()), part);
      },
    });
  };
  const mass = PART.houseMass;
  const ground = PART.houseGround;

  // The wing: its roof climbing to the apex, and its glass by storeys, brightest under each ceiling, between the fins.
  outline(WING, DEPTH.wingFront, 1, mass, 1.25);
  const [wingWest, wingEast, eastTop, wingApex, westTip] = WING as readonly [Point2, Point2, Point2, Point2, Point2];
  line([wingWest[0], wingWest[1], 0], [wing.apexX, wing.apexY - wing.roof, 0], [0, 0, 1], 0.85, mass);
  side(westTip, wingApex, back, DEPTH.wingFront, [-0.7, 0.7, 0], 0.42, mass, 0.75);
  side(wingApex, eastTop, back, DEPTH.wingFront, [0.6, 0.8, 0], 0.34, mass, 0.6);
  line([wingApex[0], wingApex[1], back], [wingApex[0], wingApex[1], DEPTH.wingFront], [0, 1, 0], 0.9, mass);
  const onGlass = (x: number, y: number) => insideOutline(WING_GLASS, x, y) && !(x > ARCH_LEFT[0]![0] && y < ARCH_LEFT[0]![1] + ((x - ARCH_LEFT[0]![0]) * (ARCH_LEFT[3]![1] - ARCH_LEFT[0]![1])) / (ARCH_LEFT[3]![0] - ARCH_LEFT[0]![0]));
  for (let floor = 0; floor < 5; floor += 1) {
    const y = H + (floor + 1) * wing.storey;
    list.push({
      weight: 58,
      put: (into, rnd, k) => {
        for (let tries = 0; tries < 40; tries += 1) {
          const x = wingWest[0] + (tries === 0 ? spread(k) : rnd()) * (wingEast[0] - wingWest[0]);
          const at = y - 0.12 - Math.pow(rnd(), 1.7) * (wing.storey - 0.4);
          if (!onGlass(x, at)) continue;
          // A room between two fins is lit or it is not, and the light comes from its ceiling.
          const room = Math.floor((x - wing.west) / (wing.finSpacing * 2));
          const lit = 0.35 + 0.65 * ((Math.sin(room * 12.9898 + floor * 78.233) * 43758.5453) % 1 + 1) % 1;
          put(into, x, at, 0.12, [0, 0, 1], (0.3 + 0.7 * lit) * Math.exp(-(y - at) * 0.42), floor + 1);
          return;
        }
        put(into, wing.apexX - 1, Math.min(y, wing.apexY - 3), 0, [0, 0, 1], 0.2, floor + 1);
      },
    });
  }
  for (let x = wing.west + wing.finSpacing; x < wing.east; x += wing.finSpacing) {
    const top = x < wing.apexX ? wingWest[1] + ((x - wingWest[0]) * (wing.apexY - wing.roof - wingWest[1])) / (wing.apexX - wingWest[0]) : eastTop[1] - wing.roof;
    const foot = x < ARCH_LEFT[0]![0] ? H : ARCH_LEFT[0]![1] + ((x - ARCH_LEFT[0]![0]) * (ARCH_LEFT[3]![1] - ARCH_LEFT[0]![1])) / (ARCH_LEFT[3]![0] - ARCH_LEFT[0]![0]);
    if (top - foot < 1) continue;
    const at = x;
    list.push({
      weight: (top - foot) * 0.62,
      put: (into, rnd, k) => {
        const y = foot + spread(k) * (top - foot);
        put(into, at + (rnd() - 0.5) * 0.08, y, 0.5, [0, 0, 1], 0.5 * (0.6 + 0.4 * rnd()), storeyAt(y));
      },
    });
  }

  // The arch: two slabs leaning on each other, lit along their inner edges.
  for (const slab of [ARCH_LEFT, ARCH_RIGHT]) {
    outline(slab, DEPTH.archFront, 0.95, mass, 1.1);
    face(slab, DEPTH.archFront, 0.4, mass, 1.5, 0.42);
  }
  const [leftIn, rightIn, apexIn] = ARCH_OPENING as readonly [Point2, Point2, Point2];
  line([...leftIn, 1.2], [...apexIn, 1.2], [0, 0, 1], 1, mass, 1.7);
  line([...rightIn, 1.2], [...apexIn, 1.2], [0, 0, 1], 1, mass, 1.7);
  side(ARCH_LEFT[0]!, ARCH_LEFT[3]!, back, DEPTH.archFront, [-0.7, 0.7, 0], 0.3, mass, 0.35);
  side(ARCH_RIGHT[1]!, ARCH_RIGHT[2]!, back, DEPTH.archFront, [0.7, 0.7, 0], 0.34, mass, 0.35);

  // The lobby behind its glass: the light of its ceiling, its posts, the porch and the two leaves of the door.
  const inside = (x: number, y: number) => y < reception.ceiling && insideOutline(ARCH_OPENING, x, y);
  list.push({
    weight: 74,
    put: (into, rnd) => {
      for (let tries = 0; tries < 40; tries += 1) {
        const x = (rnd() - 0.5) * 2 * reception.halfWidth;
        const y = reception.ceiling - Math.pow(rnd(), 1.9) * (reception.ceiling - H);
        if (!inside(x, y) || (Math.abs(x) < portal.halfWidth && y < portal.top)) continue;
        put(into, x, y, 0.1, [0, 0, 1], 0.8 * Math.exp(-(reception.ceiling - y) * 0.2), 0);
        return;
      }
      put(into, 0, portal.top + 1, -0.5, [0, 0, 1], 0.6, 0);
    },
  });
  line([-reception.halfWidth * 0.33, reception.ceiling, -0.2], [reception.halfWidth * 0.52, reception.ceiling, -0.2], [0, 0, 1], 1, 0, 1.6);
  for (let x = -reception.halfWidth + 1.8; x < reception.halfWidth - 0.9; x += 1.8) {
    const top = Math.min(reception.ceiling, x < apexIn[0] ? leftIn[1] + ((x - leftIn[0]) * (apexIn[1] - leftIn[1])) / (apexIn[0] - leftIn[0]) : rightIn[1] + ((x - rightIn[0]) * (apexIn[1] - rightIn[1])) / (apexIn[0] - rightIn[0]));
    const foot = Math.abs(x) < portal.halfWidth + 0.2 ? portal.top : H;
    if (top - foot > 1) line([x, foot, 0], [x, top, 0], [0, 0, 1], 0.55, 0, 0.75);
  }
  outline([[-portal.halfWidth, H], [portal.halfWidth, H], [portal.halfWidth, portal.top], [-portal.halfWidth, portal.top]], 0.25, 1, 0, 1.6);
  for (const x of [0, doors.leafWidth, -doors.leafWidth]) line([x, H, 0.1], [x, portal.top, 0.1], [0, 0, 1], 0.8, 0, 1.1);

  // The slab, the tallest thing: a dark wall of points, with the monogram in it.
  outline(SLAB, DEPTH.slabFront, 0.95, mass, 1.15);
  const hidden = (x: number, y: number) => insideOutline(ARCH_RIGHT, x, y) || insideOutline(ARCH_OPENING, x, y);
  face(SLAB, DEPTH.slabFront - 0.05, 0.36, mass, 1.75, 0.46, hidden);
  side(SLAB[1]!, SLAB[2]!, back, DEPTH.slabFront, [1, 0, 0], 0.3, mass, 0.7);
  side(SLAB[3]!, SLAB[4]!, back, DEPTH.slabFront, [-0.3, 0.95, 0], 0.4, mass, 0.6);
  line([...SLAB[1]!, back], [...SLAB[1]!, DEPTH.slabFront], [1, 0, 0], 0.7, mass);
  line([...SLAB[2]!, back], [...SLAB[2]!, DEPTH.slabFront], [1, 0, 0], 0.7, mass);
  MONOGRAM.slice(1).forEach(([x, y], index) => {
    const [px, py] = MONOGRAM[index]!;
    line([px, py, DEPTH.slabFront + 0.2], [x, y, DEPTH.slabFront + 0.2], [0, 0, 1], 1, mass, 3.4);
  });

  // The ground: the terrace, the six steps, the walls beside them and the one with the name.
  for (const z of [podium.frontZ]) line([-podium.halfWidth, H, z], [podium.halfWidth, H, z], [0, 1, 0.4], 0.8, ground);
  for (const x of [-podium.halfWidth, podium.halfWidth]) line([x, H, back], [x, H, podium.frontZ], [Math.sign(x), 0.6, 0], 0.6, ground);
  line([-podium.halfWidth, 0, podium.frontZ], [podium.halfWidth, 0, podium.frontZ], [0, 0, 1], 0.55, ground);
  for (let step = 0; step < stairs.risers; step += 1) {
    const z = podium.frontZ + stairs.tread * step * 1.7;
    const y = H - stairs.rise * step;
    line([-stairs.halfWidth, y, z], [stairs.halfWidth, y, z], [0, 1, 0.6], 0.62, ground, 0.8);
  }
  for (const x of [-stairs.halfWidth - cheek.width, -stairs.halfWidth, stairs.halfWidth, stairs.halfWidth + cheek.width]) line([x, cheek.height, cheek.backZ], [x, cheek.height, cheek.frontZ], [0, 1, 0], 0.6, ground);
  outline([[signWall.west, H], [signWall.east, H], [signWall.east, signWall.top], [signWall.west, signWall.top]], podium.frontZ, 0.75, ground, 0.9);
  // The plate it all stands on, edged as the miniature's is: its top, and its foot.
  for (const [y, wide, front, light] of [[0, 28.4, MODEL.apron, 0.7], [-MODEL.plate, 28.9, MODEL.apron + 0.5, 0.42]] as const) {
    line([-wide, y, front], [wide, y, front], [0, 0.5, 1], light, ground, 0.85);
    for (const x of [-wide, wide]) line([x, y, back - 1.2], [x, y, front], [Math.sign(x), 0.5, 0], light * 0.8, ground, 0.7);
  }
  list.push({
    weight: 120,
    put: (into, rnd) => {
      const x = Math.round((rnd() - 0.5) * 2 * 60) / 60;
      const z = back + Math.round(rnd() * 26) * ((podium.frontZ - back) / 26);
      put(into, x * podium.halfWidth, H, z, [0, 1, 0], 0.16 + 0.12 * rnd(), ground);
    },
  });

  // Each stretch gets its part of the points, in turn: any first part of them has some of every stretch.
  const total = list.reduce((sum, stretch) => sum + stretch.weight, 0);
  const share = list.map((stretch) => stretch.weight / total);
  const owed = new Float64Array(list.length);
  const taken = new Uint32Array(list.length);
  for (let i = 0; i < count; i += 1) {
    if (i % STEP === STEP - 1) yield;
    let most = 0;
    for (let k = 0; k < list.length; k += 1) {
      owed[k]! += share[k]!;
      if (owed[k]! > owed[most]!) most = k;
    }
    owed[most]! -= 1;
    list[most]!.put(fill, random, taken[most]!);
    taken[most]! += 1;
  }
  return fill.done();
}

/* ------------------------------------------------------------------ the figure */

/** How tall the figure is, and where its middle is over its feet (the core's units). */
export const FIGURE = { tall: 1.6, middle: 0.46 } as const;

/**
 * The figure of Project Genesis, the one that stands in its chamber (genesisFigure.ts): its own points
 * and, between those a filament joins, more along the filament; the head the brightest, the feet
 * going out. It looks at whoever looks at it.
 */
export const figure = (count: number, data: FigureData, seed = 0x6e07): Cloud => whole(figureSteps(count, data, seed));

export function* figureSteps(count: number, data: FigureData, seed = 0x6e07): Steps {
  const random = seeded(seed);
  const fill = new Filling(count);
  const own = data.points.length / 3;
  let tall = 0;
  for (let i = 0; i < own; i += 1) tall = Math.max(tall, data.points[i * 3 + 1]!);
  const k = FIGURE.tall / tall;
  const filaments = data.filaments.length / 2;
  const net = data.net.length / 3;
  const joined = data.netFilaments.length / 2;
  // The middle of the body at each height: a point faces away from it.
  const bands = 40;
  const middle = Array.from({ length: bands }, () => ({ x: 0, z: 0, n: 0 }));
  const bandOf = (y: number) => clamp(Math.floor((y / tall) * bands), 0, bands - 1);
  for (let i = 0; i < own; i += 1) {
    const band = middle[bandOf(data.points[i * 3 + 1]!)]!;
    band.z += data.points[i * 3 + 2]!;
    band.n += 1;
  }
  const put = (x: number, y: number, z: number, light: number, part: number) => {
    const band = middle[bandOf(y)]!;
    const depth = z - (band.n ? band.z / band.n : 0);
    // It faces +z in its file; the visitor is towards +x.
    fill.add(z * k, (y - tall * FIGURE.middle) * k, -x * k, depth, 0.15 * Math.sign(y / tall - 0.6), -x * 0.55, light, part);
  };
  const partOf = (y: number) => (y > tall * 0.86 ? PART.figureHead : y < tall * 0.42 ? PART.figureFading : PART.figureBody);
  const lightOf = (y: number, alpha: number) => alpha * (0.22 + 0.56 * smooth(0.12, 0.7, y / tall) + 0.2 * smooth(0.85, 0.95, y / tall));
  for (let i = 0; i < count; i += 1) {
    if (i % STEP === STEP - 1) yield;
    const kind = spread(i, 0.7548776662466927);
    if (kind < 0.42 || filaments === 0) {
      // The points themselves; past the last of them, again, a hair aside.
      const at = i % own;
      const off = i < own ? 0 : 0.011;
      const [x, y, z] = [0, 1, 2].map((axis) => data.points[at * 3 + axis]! + (random() - 0.5) * off) as [number, number, number];
      put(x, y, z, lightOf(y, data.alpha[at]!) * (i < own ? 1 : 0.62), partOf(y));
    } else if (kind < 0.76 || joined === 0) {
      const line = Math.floor(spread(i) * filaments);
      const [a, b] = [data.filaments[line * 2]!, data.filaments[line * 2 + 1]!];
      const t = random();
      const [x, y, z] = [0, 1, 2].map((axis) => data.points[a * 3 + axis]! * (1 - t) + data.points[b * 3 + axis]! * t) as [number, number, number];
      put(x, y, z, lightOf(y, Math.min(data.alpha[a]!, data.alpha[b]!)) * 0.5, partOf(y));
    } else if (kind < 0.785) {
      // The net in its head, the brightest thing in it.
      const line = Math.floor(spread(i) * joined);
      const [a, b] = [data.netFilaments[line * 2]! % net, data.netFilaments[line * 2 + 1]! % net];
      const t = random();
      const [x, y, z] = [0, 1, 2].map((axis) => data.net[a * 3 + axis]! * (1 - t) + data.net[b * 3 + axis]! * t) as [number, number, number];
      put(x, y, z, 0.8 + 0.2 * random(), PART.figureHead);
    } else if (kind < 0.86) {
      // What rises round it from the ring it stands over: thicker below, where its feet go out.
      const turn = random() * TAU;
      const h = Math.pow(random(), 2.1) * 0.95;
      const out = 0.2 + 0.2 * random();
      fill.add(Math.cos(turn) * out, h * FIGURE.tall - FIGURE.tall * FIGURE.middle, Math.sin(turn) * out, Math.cos(turn), 0, Math.sin(turn), 0.1 + 0.3 * random() * (1 - h), PART.figureFading);
    } else {
      // The ring: two circles of light on the floor of its chamber.
      const turn = spread(i) * TAU;
      const out = (i % 3 === 0 ? 0.47 : 0.4) + (random() - 0.5) * 0.008;
      fill.add(Math.cos(turn) * out, -FIGURE.tall * FIGURE.middle + (random() - 0.5) * 0.006, Math.sin(turn) * out, 0, 1, 0, 0.3 + 0.2 * random(), PART.figureFading);
    }
  }
  return fill.done();
}
