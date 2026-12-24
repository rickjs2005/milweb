import { Matrix4, Vector3, Vector4, type Camera } from "three";
import type { Tower } from "@/game/world/city/district";
import { treeReach, treeSpots } from "@/game/world/facade/Trees";
import { HQ } from "@/game/world/layout";
import { ARCH_LEFT, ARCH_RIGHT, DEPTH, insideOutline, SLAB, WING, WING_GLASS } from "@/game/world/layout/massing";
import { MOON, skyDirection } from "./night";
import type { MeteorKind, MeteorPath } from "./meteors";

/**
 * What of the sky can be seen from where. The picture hides the Moon behind a tower by itself
 * (the sky is drawn on the far plane); this answers the same question in numbers, for whoever has
 * to know — has the visitor got the Moon in sight, is there open sky for a star to fall through —
 * with boxes for the towers, balls for the trees and the building's own outlines. A few dozen
 * tests, a few times a second: no mesh of the scene is ever asked.
 */

const RAD = Math.PI / 180;
/** Towers further than this from the avenue's axis, seen from the grounds, never stand before what is asked about. */
const CORRIDOR = 40;

/** Points of a disc that say how much of it is seen: its middle and six round it. */
const DISC: readonly (readonly [number, number])[] = [
  [0, 0],
  ...Array.from({ length: 6 }, (_, index) => [Math.cos((index * Math.PI) / 3) * 0.75, Math.sin((index * Math.PI) / 3) * 0.75] as const),
];

export class SkySight {
  /** min x, max x, height, min z, max z of each tower that can matter. */
  private readonly boxes: Float32Array;
  private readonly crowns: readonly { x: number; y: number; z: number; r: number }[];
  private readonly toward = new Vector3();
  private readonly at = new Vector3();
  private readonly clip = new Vector4();
  private readonly view = new Matrix4();

  constructor(towers: readonly Tower[]) {
    const ahead = towers.filter((tower) => {
      const right = Math.atan2(Math.max(0, Math.abs(tower.x) - tower.width / 2), Math.max(1, tower.z + tower.depth / 2)) / RAD;
      return tower.z > 0 && right < CORRIDOR;
    });
    this.boxes = new Float32Array(ahead.length * 5);
    ahead.forEach((tower, index) => {
      const { x, z, width, depth, height } = tower;
      this.boxes.set([x - width / 2, x + width / 2, height, z - depth / 2, z + depth / 2], index * 5);
    });
    this.crowns = treeSpots()
      .filter((spot) => !spot.indoors)
      .map((spot) => {
        const { radius, top } = treeReach(spot.height);
        // The crown is the upper two thirds of the tree.
        return { x: spot.x, y: spot.y + top * 0.66, z: spot.z, r: Math.min(radius, top * 0.36) };
      });
  }

  /** Whether nothing stands between `from` and the sky in a direction (towards the avenue). */
  clear(from: Vector3, direction: Vector3, body: Vector3 | null = null): boolean {
    const { boxes } = this;
    const ix = 1 / (Math.abs(direction.x) > 1e-6 ? direction.x : 1e-6);
    const iz = 1 / (Math.abs(direction.z) > 1e-6 ? direction.z : 1e-6);
    const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): boolean => {
      const ax = (x0 - from.x) * ix;
      const bx = (x1 - from.x) * ix;
      const az = (z0 - from.z) * iz;
      const bz = (z1 - from.z) * iz;
      const near = Math.max(0, Math.min(ax, bx), Math.min(az, bz));
      const far = Math.min(Math.max(ax, bx), Math.max(az, bz));
      if (far <= near) return false;
      // Between going in and coming out, the height of the line of sight only goes one way.
      const low = from.y + direction.y * (direction.y > 0 ? near : far);
      const high = from.y + direction.y * (direction.y > 0 ? far : near);
      return low < y1 && high > y0;
    };
    for (let at = 0; at < boxes.length; at += 5) {
      if (slab(boxes[at]!, boxes[at + 1]!, 0, boxes[at + 2]!, boxes[at + 3]!, boxes[at + 4]!)) return false;
    }
    for (const { x, y, z, r } of this.crowns) {
      const t = (x - from.x) * direction.x + (y - from.y) * direction.y + (z - from.z) * direction.z;
      if (t <= 0) continue;
      if ((from.x + direction.x * t - x) ** 2 + (from.y + direction.y * t - y) ** 2 + (from.z + direction.z * t - z) ** 2 < r * r) return false;
    }
    const { signWall, podium } = HQ;
    if (slab(signWall.west, signWall.east, podium.height, signWall.top, signWall.backZ, podium.frontZ)) return false;
    // The visitor's own character, which stands in the middle of the picture.
    if (body && slab(body.x - 0.2, body.x + 0.2, body.y, body.y + 1.74, body.z - 0.2, body.z + 0.2)) return false;
    // The building the camera may still be under: its masses, met at a few depths.
    for (const z of [0.1, 0.8, 1.7]) {
      const t = (z - from.z) * iz;
      if (t > 0 && inStone(from.x + direction.x * t, from.y + direction.y * t, z)) return false;
    }
    return true;
  }

  /** How much of the Moon's disc is seen from a point: 0 to 1. */
  moonFrom(from: Vector3, body: Vector3 | null = null): number {
    let seen = 0;
    for (const [x, y] of DISC) {
      skyDirection(MOON.right + x * MOON.radius, MOON.up + y * MOON.radius, this.toward);
      if (this.clear(from, this.toward, body)) seen += 1;
    }
    return seen / DISC.length;
  }

  /** Points the finder at the picture the visitor has now. */
  look(camera: Camera): void {
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }

  /** True when a direction of the sky is inside the picture, a little in from its edges. */
  framed(from: Vector3, direction: Vector3): boolean {
    this.clip.set(from.x + direction.x * 1000, from.y + direction.y * 1000, from.z + direction.z * 1000, 1).applyMatrix4(this.view);
    const { x, y, w } = this.clip;
    return w > 0 && Math.abs(x) < w * 0.96 && Math.abs(y) < w * 0.96;
  }

  /** How much of a path can be seen, 0 to 1: in the picture and with nothing before it. */
  private shown(from: Vector3, path: MeteorPath, body: Vector3 | null): number {
    const steps = 7;
    let seen = 0;
    for (let step = 0; step < steps; step += 1) {
      this.at.lerpVectors(path.from, path.to, step / (steps - 1)).normalize();
      if (this.framed(from, this.at) && this.clear(from, this.at, body)) seen += 1;
    }
    return seen / steps;
  }

  /**
   * A path for a falling star that can be seen from where the visitor is, or null. The first
   * choice is over the Moon and to its right, coming down towards the left; with no room for it
   * there it is tried lower, then shorter, then on the other side. Never across the disc.
   */
  path(kind: MeteorKind, from: Vector3, body: Vector3 | null, random: () => number): MeteorPath | null {
    const loose = kind === "ambient";
    const shiftX = loose ? (random() - 0.5) * 5 : (random() - 0.5) * 0.8;
    const shiftY = loose ? (random() - 0.35) * 5 : (random() - 0.5) * 0.6;
    const steeper = loose ? (random() - 0.5) * 2.4 : 0;
    for (const { start, end } of loose && random() < 0.4 ? [...COURSES].reverse() : COURSES) {
      for (const [dx, dy] of [[shiftX, shiftY], [0, 0]] as const) {
        const path = {
          from: skyDirection(MOON.right + start[0] + dx, MOON.up + start[1] + dy + steeper),
          to: skyDirection(MOON.right + end[0] + dx, MOON.up + end[1] + dy),
        };
        if (clearOfMoon(path) && this.shown(from, path, body) >= SHOWN_ENOUGH) return path;
      }
    }
    return null;
  }
}

/** What of the front of the building is stone, at a depth of it: its glass is looked through. */
function inStone(x: number, y: number, z: number): boolean {
  if (z < DEPTH.archFront && (insideOutline(ARCH_LEFT, x, y) || insideOutline(ARCH_RIGHT, x, y))) return true;
  if (z < DEPTH.wingFront && insideOutline(WING, x, y) && !insideOutline(WING_GLASS, x, y)) return true;
  return z < DEPTH.slabFront && insideOutline(SLAB, x, y);
}

/** This much of a path has to be in sight for it to be worth falling. */
const SHOWN_ENOUGH = 0.85;
/** How near the middle of the Moon a star may pass, in Moon radii. */
const MOON_BERTH = 1.7;

/** Where a star may go, in degrees from the Moon (right, up), the best first. */
const COURSES: readonly { readonly start: readonly [number, number]; readonly end: readonly [number, number] }[] = [
  { start: [8.4, 9.4], end: [2.6, 4.9] },
  { start: [8.0, 7.2], end: [2.6, 3.0] },
  { start: [7.4, 5.4], end: [2.9, 2.0] },
  { start: [6.4, 8.0], end: [2.3, 4.6] },
  { start: [5.6, 4.6], end: [2.9, 2.2] },
  // The other side of the Moon.
  { start: [0.8, 9.6], end: [-4.2, 5.2] },
  { start: [-0.4, 6.4], end: [-3.6, 3.4] },
];

const between = new Vector3();
function clearOfMoon({ from, to }: MeteorPath): boolean {
  const moon = skyDirection(MOON.right, MOON.up);
  for (let step = 0; step <= 8; step += 1) {
    if (between.lerpVectors(from, to, step / 8).normalize().angleTo(moon) < MOON.radius * RAD * MOON_BERTH) return false;
  }
  return true;
}
