import {
  ARCH_OPENING,
  INNER_LINES,
  MONOGRAM as MONOGRAM_METRES,
  SKYLINE,
  WING_GLASS as WING_GLASS_METRES,
  type Point2,
} from "@/game/world/layout/massing";

/**
 * The headquarters in elevation, as a few polylines: what the loading screen draws. It is not
 * a picture of the building, it is the building — the same numbers the Blender build and the
 * colliders read, scaled to the drawing's viewBox. Change the layout and this follows.
 */
export type Point = readonly [x: number, y: number];

export const VIEW = { width: 1000, height: 560, ground: 440 } as const;

/** Units of the viewBox per metre: the building's 54 m take most of the width. */
const SCALE = 15.2;
const place = ([x, y]: Point2): Point => [VIEW.width / 2 + x * SCALE, VIEW.ground - y * SCALE];
const placed = (points: readonly Point2[]): Point[] => points.map(place);

/** The outline against the sky, in the order the light travels it: left foot to right foot. */
export const SILHOUETTE: readonly Point[] = placed(SKYLINE);

/** The lines inside it, in the order they appear: the arch, the roofs, the vestibule. */
export const PLANES: readonly (readonly Point[])[] = INNER_LINES.map(placed);

/** The glass that lights when everything is in: the lobby's wall inside the arch, and the wing's. */
export const LOBBY: readonly Point[] = placed(ARCH_OPENING);
export const WING_GLASS: readonly Point[] = placed(WING_GLASS_METRES);

/** The monogram on the slab: the same strokes the building carries. */
export const MONOGRAM: readonly Point[] = placed(MONOGRAM_METRES);

export const pathOf = (points: readonly Point[], closed = false): string =>
  points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ") + (closed ? " Z" : "");

export function lengthOf(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
  }
  return total;
}

/** The point a fraction `t` (0..1) of the way along a polyline. */
export function pointAlong(points: readonly Point[], t: number): Point {
  if (t <= 0) return points[0]!;
  if (t >= 1) return points[points.length - 1]!;
  let left = lengthOf(points) * t;
  for (let i = 1; i < points.length; i += 1) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const segment = Math.hypot(bx - ax, by - ay);
    if (left <= segment) {
      const f = segment === 0 ? 0 : left / segment;
      return [ax + (bx - ax) * f, ay + (by - ay) * f];
    }
    left -= segment;
  }
  return points[points.length - 1]!;
}

/**
 * How much of plane `index` is drawn when the loading is at `progress`. The planes follow the
 * outline one after another, each taking a fifth of the loading to draw.
 */
export function planeProgress(index: number, progress: number): number {
  return Math.min(1, Math.max(0, (progress - (0.3 + index * 0.12)) / 0.2));
}
