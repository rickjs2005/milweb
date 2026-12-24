import raw from "./hq-layout.json";

/**
 * The building's three masses as outlines in elevation — x across, y up, seen from the plaza —
 * built from the same numbers the Blender build reads. Each outline is counter-clockwise.
 *
 *   arch   two slabs of pale stone leaning on each other over the entrance
 *   wing   dark stone and glass, climbing to an apex on the left
 *   slab   dark metal, the tallest thing, with the monogram
 */
export type Point2 = readonly [x: number, y: number];

const { podium, arch, wing, slab, reception, portal, monogram, lobbyMark } = raw;
const H = podium.height;

const apexOut: Point2 = [arch.apexX, arch.outerApexY];
const apexIn: Point2 = [arch.apexX, arch.innerApexY];
const leftOut: Point2 = [arch.left.outerX, H];
const leftIn: Point2 = [arch.left.innerX, H];
const rightIn: Point2 = [arch.right.innerX, H];
const rightOut: Point2 = [arch.right.outerX, H];

export const ARCH_LEFT: readonly Point2[] = [leftOut, leftIn, apexIn, apexOut];
export const ARCH_RIGHT: readonly Point2[] = [rightIn, rightOut, apexOut, apexIn];
/** The opening between the two slabs: the glass wall of the lobby fills it up to the ceiling. */
export const ARCH_OPENING: readonly Point2[] = [leftIn, rightIn, apexIn];

const wingApex: Point2 = [wing.apexX, wing.apexY];
/** The whole wing, roof included. */
export const WING: readonly Point2[] = [
  [wing.west, H],
  [wing.east, H],
  [wing.east, wing.eastY],
  wingApex,
  [wing.west, wing.tipY],
];
/** Its glass: everything under the roof. */
export const WING_GLASS: readonly Point2[] = [
  [wing.west, H],
  [wing.east, H],
  [wing.east, wing.eastY - wing.roof],
  [wing.apexX, wing.apexY - wing.roof],
];

/** How thick the steel of the porch is, round its mouth. */
const PORCH_SHELL = 0.18;
/**
 * The pane of that glass as it stands in the plane of the lobby's own: all of it but the mouth of the porch, which is
 * across its east end. Until 23 Dec 2026 it went on over the mouth, nearly two metres of it: whoever came in from that
 * side walked through the pane, and it stood between them and their own camera.
 */
export const WING_PANE: readonly Point2[] = [
  [wing.west, H],
  [-portal.halfWidth - PORCH_SHELL, H],
  [-portal.halfWidth - PORCH_SHELL, portal.top + PORCH_SHELL],
  [wing.east, portal.top + PORCH_SHELL],
  [wing.east, wing.eastY - wing.roof],
  [wing.apexX, wing.apexY - wing.roof],
];

export const SLAB: readonly Point2[] = [
  [slab.footX, H],
  [slab.east, H],
  [slab.east, slab.shoulderY],
  [slab.summitX, slab.summitY],
  [slab.tipX, slab.tipY],
];

/** True when (x, y) is inside a convex or concave outline (even-odd rule). */
export function insideOutline(outline: readonly Point2[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i, i += 1) {
    const [xi, yi] = outline[i]!;
    const [xj, yj] = outline[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Height of the line through a and b at x. */
const lineAt = (a: Point2, b: Point2, x: number) => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);

/** Underside of the left slab of the arch at x (the terrace under it is walkable where this is high). */
export const archUnderside = (x: number): number =>
  x <= arch.apexX ? lineAt(leftIn, apexIn, x) : lineAt(apexIn, rightIn, x);

/** Top of the arch at x. */
export const archTop = (x: number): number => (x <= arch.apexX ? lineAt(leftOut, apexOut, x) : lineAt(apexOut, rightOut, x));

/**
 * The building's outline against the sky, from the plaza, left foot to right foot: what the
 * loading screen draws. Where masses overlap, the one in front or the taller one wins.
 */
export const SKYLINE: readonly Point2[] = [
  [wing.west, 0],
  [wing.west, wing.tipY],
  wingApex,
  [wing.east, wing.eastY],
  [wing.east, archTop(wing.east)],
  apexOut,
  // The slab's top edge comes out from behind the arch where the two lines cross.
  slabMeetsArch(),
  [slab.summitX, slab.summitY],
  [slab.east, slab.shoulderY],
  [slab.east, 0],
];

function slabMeetsArch(): Point2 {
  // Arch, right of the apex: y = outerApexY + k1 (x - apexX). Slab top: y = tipY + k2 (x - tipX).
  const k1 = (H - arch.outerApexY) / (arch.right.outerX - arch.apexX);
  const k2 = (slab.summitY - slab.tipY) / (slab.summitX - slab.tipX);
  const x = (slab.tipY - arch.outerApexY + k1 * arch.apexX - k2 * slab.tipX) / (k1 - k2);
  return [x, arch.outerApexY + k1 * (x - arch.apexX)];
}

/** The lines drawn inside the outline on the loading screen: the arch's inner edges, the lobby. */
export const INNER_LINES: readonly (readonly Point2[])[] = [
  [leftIn, apexIn, rightIn],
  [leftOut, [wing.east, archTop(wing.east)]],
  [apexOut, rightOut],
  [
    [wing.west, H],
    [wing.apexX, wing.apexY - wing.roof],
    [wing.east, wing.eastY - wing.roof],
  ],
  [
    [-portal.halfWidth, H],
    [-portal.halfWidth, portal.top],
    [portal.halfWidth, portal.top],
    [portal.halfWidth, H],
  ],
];

/** Depths, front to back, for whoever needs the masses as solids. */
export const DEPTH = {
  archFront: arch.frontZ,
  wingFront: wing.eaveZ,
  slabFront: slab.frontZ,
  glass: 0,
  back: podium.backZ,
  lobbyBack: reception.backZ,
} as const;

/**
 * The monogram — an M whose last stroke is the W's first — as one polyline that fits a box
 * (centre, width, height), keeping its proportions. The layout carries the letter's own
 * drawing; the façade, the wall behind the desk and the loading screen only place it.
 */
export function monogramIn(centerX: number, centerY: number, width: number, height: number): Point2[] {
  const slanted = monogram.path.map(([x, y]) => [x! + monogram.slant * y!, y!] as const);
  const xs = slanted.map(([x]) => x);
  const ys = slanted.map(([, y]) => y);
  const left = Math.min(...xs);
  const bottom = Math.min(...ys);
  const drawnWidth = Math.max(...xs) - left;
  const drawnHeight = Math.max(...ys) - bottom;
  const scale = Math.min(width / drawnWidth, height / drawnHeight);
  return slanted.map(([x, y]) => [
    centerX + (x - left - drawnWidth / 2) * scale,
    centerY + (y - bottom - drawnHeight / 2) * scale,
  ]);
}

/** The monogram on the slab, in elevation. */
export const MONOGRAM: readonly Point2[] = monogramIn(monogram.centerX, monogram.centerY, monogram.width, monogram.height);
/** The same letters behind the desk, on the lobby's back wall (x across, y up). */
export const LOBBY_MONOGRAM: readonly Point2[] = monogramIn(0, lobbyMark.centerY, lobbyMark.width, lobbyMark.height);
