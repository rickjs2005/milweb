import { HQ, type Vec3 } from "@/game/world/layout";
import { ARCH_OPENING, type Point2 } from "@/game/world/layout/massing";
import { FLOORS, type FloorId } from "@/game/world/places";
import { STRIP } from "../fittings";
import { inMiniature, KEYS } from "../plan";

/**
 * The miniature that opens, on the plan (24 Dec 2026, Rick's brief "Fachada e térreo", part 05): the front of the arch
 * goes down into the base, and behind it the building is seen in section, five trays one over the other, a floor each.
 * It stands for the way up and not for the plans of the floors. Everything here is in the building's metres, as the
 * miniature is made (z = 0 the lobby's glass, the plaza ahead); the keys, which lie on the pedestal, are in the room's.
 */
const { podium, arch } = HQ;

export const CUT = {
  /** The first tray's floor, and from each to the next. */
  first: 3.7,
  storey: 2.5,
  /** How thick a tray is; and how tall what stands on it may be: the next one up, less its thickness, and a hand of air. */
  slab: 0.34,
  tall: 2.12,
  /** The last has the gable over it, and no other. */
  crown: 2.75,
  /** A tray's front and its back, put away; and how far one of them comes forward: a tenth of its depth. */
  front: -0.7,
  back: -9.6,
  advance: 0.95,
  /** Between a tray and the slabs of the arch, on either side. */
  gap: 0.24,
  /** What closes the section: the wall at the back, and the ground floor, a step up from the terrace. */
  wall: -9.95,
  ground: podium.height + 0.14,
} as const;

/** The front of the arch as one piece: the steel of its porch is what stands furthest out of it, and the backs of its panes furthest in. */
export const SHUTTER = {
  front: 0.05,
  back: -0.18,
  /** How far down it goes to be out of sight, its peak under the terrace: into the plate and the pedestal, which are deeper than it is tall. */
  drop: arch.innerApexY - podium.height + 0.15,
} as const;

const [leftIn, rightIn, apexIn] = ARCH_OPENING as readonly [Point2, Point2, Point2];
const across = (a: Point2, b: Point2, y: number): number => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);

/** The two sides of the arch's opening at a height: its inner edges. */
export const openingAt = (y: number): readonly [left: number, right: number] => [across(leftIn, apexIn, y), across(rightIn, apexIn, y)];

export interface Tray {
  readonly floor: FloorId;
  /** Which it is, from the first to the last; the parts of the model that move with it carry this number and one (0 is what stands still). */
  readonly index: number;
  /** As it is written: "01". */
  readonly mark: string;
  /** Its floor, and its two ends there. */
  readonly y: number;
  readonly x0: number;
  readonly x1: number;
  /** How tall what stands on it may be. */
  readonly tall: number;
}

/** The five, from the lowest to the highest, as the catalogue has the floors. */
export const TRAYS: readonly Tray[] = [...FLOORS]
  .sort((a, b) => a.level - b.level)
  .map((floor, index, { length }) => {
    const y = CUT.first + CUT.storey * index;
    const [left, right] = openingAt(y);
    return { floor: floor.id, index, mark: String(floor.level).padStart(2, "0"), y, x0: left + CUT.gap, x1: right - CUT.gap, tall: index === length - 1 ? CUT.crown : CUT.tall };
  });

/** The ends of a tray, or of what stands on it, at a height over its floor: the arch leans in over it, and it keeps its distance all the way up. */
export function endsAt(tray: Tray, over: number): readonly [left: number, right: number] {
  const [left, right] = openingAt(tray.y + over);
  return [left + CUT.gap, right - CUT.gap];
}

/** How open the front has to be for a tray to come forward through where it was: its peak under the tray, with a hand to spare. */
export const clearOf = (tray: Tray): number => (arch.innerApexY - (tray.y - CUT.slab - 0.1)) / SHUTTER.drop;

/** How far out a tray may be (0 to 1) with the front going up before it. */
export const BEHIND = (SHUTTER.back - 0.06 - CUT.front) / CUT.advance;

/**
 * The corners of a tray and of all that stands on it, `out` metres forward, in the building's metres: the four of its
 * front first (lower left, lower right, upper right, upper left, as one faces it), then the four of its back. It is as
 * the arch leaves it: narrower at the top.
 */
export function trayCorners(tray: Tray, out: number): readonly Vec3[] {
  const [low, high] = [endsAt(tray, -CUT.slab), endsAt(tray, tray.tall)];
  const [y0, y1] = [tray.y - CUT.slab, tray.y + tray.tall];
  return [CUT.front + out, CUT.back + out].flatMap((z): Vec3[] => [
    [low[0], y0, z],
    [low[1], y0, z],
    [high[1], y1, z],
    [high[0], y1, z],
  ]);
}

/** The same, where they are in the room. */
export const trayInRoom = (tray: Tray, out: number): readonly Vec3[] => trayCorners(tray, out).map(inMiniature);

/* ------------------------------------------------------------------ the keys */

/** A point of the reading strip (metres of the room): so far along it from its left end, so far up its slope, and so far off it. */
export function onStrip(along: number, up: number, off: number): Vec3 {
  const [cos, sin] = [Math.cos(STRIP.tilt), Math.sin(STRIP.tilt)];
  return [STRIP.front - cos * up + sin * off, STRIP.low + sin * up + cos * off, STRIP.z1 - along];
}

/** The socket a key is let into: how much wider than the key it is, all round. */
export const SOCKET = 0.007;

export interface KeyPlace {
  readonly along0: number;
  readonly along1: number;
  readonly up0: number;
  readonly up1: number;
}

/** Where each key is on the strip, the first floor's first: half way up it, to the right of its words. */
export function keyPlace(index: number): KeyPlace {
  const along0 = KEYS.from + index * (KEYS.width + KEYS.gap);
  const up0 = (STRIP.width - KEYS.height) / 2;
  return { along0, along1: along0 + KEYS.width, up0, up1: up0 + KEYS.height };
}

/** The face of a key in the room: lower left, lower right, upper right, upper left, as one reads it. */
export function keyFace(index: number): readonly Vec3[] {
  const { along0, along1, up0, up1 } = keyPlace(index);
  return [onStrip(along0, up0, KEYS.thick), onStrip(along1, up0, KEYS.thick), onStrip(along1, up1, KEYS.thick), onStrip(along0, up1, KEYS.thick)];
}
