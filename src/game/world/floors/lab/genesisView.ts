import type { SeatView } from "@/game/camera/seatView";
import { GENESIS, UPRIGHT } from "./plan";

/**
 * Where the camera stands while Project Genesis's sheet is open (the brief of 20 Dec 2026: "frame
 * the showcase without covering the figure's head, and show a compact sheet in the free area"):
 * back in the room's west end, the chamber whole — foot to lid, the figure's head well under the
 * picture's top — on the left of the middle, the plate on its left (the camera looks east: its left
 * is the room's south wall), and whoever presents it at the picture's left edge; the sheet takes the right.
 * A phone held upright has its sheet at the foot of the screen: there the chamber stands in the
 * upper part of the picture, its head over the sheet.
 */

/** Where the chamber falls across the picture, from its left (the sheet is on the right). */
export const CHAMBER_ACROSS = 0.4;

/** The lens: degrees of vertical field of view, a wide window and a phone held upright. */
const LENS = { wide: 46, upright: 64 } as const;

/** Where the camera stands (metres over the floor, in the floor's own plan). */
const STAND = { x: -1.4, y: 1.95, z: -21.0 } as const;
const STAND_UPRIGHT = { x: -1.6, y: 1.5, z: -21.75 } as const;

/** The chamber's middle, where the figure's chest is. */
const MIDDLE = { x: GENESIS.chamber.x, y: GENESIS.figure.feet + GENESIS.figure.height * 0.55, z: GENESIS.chamber.z } as const;

/** The camera's place and aim for a picture of this shape, in the world (`floorY` is the floor's height). */
export function genesisView(aspect: number, floorY: number): SeatView {
  const shape = aspect > 0 ? aspect : 16 / 9;
  if (shape < UPRIGHT) {
    // Upright: straight at the chamber and a little down, so that it stands in the upper part of the picture, its head over the sheet.
    const stand = STAND_UPRIGHT;
    const dx = MIDDLE.x - stand.x;
    const dz = MIDDLE.z - stand.z;
    const far = Math.hypot(dx, dz);
    const up = Math.tan((-7 * Math.PI) / 180) * far;
    return {
      position: [stand.x, floorY + stand.y, stand.z],
      target: [stand.x + dx, floorY + stand.y + up, stand.z + dz],
      fov: LENS.upright,
      exact: true,
    };
  }
  // Wide: turned to the right of the chamber by as much as puts it at CHAMBER_ACROSS of the picture.
  // Looking east, the picture's right is north (+z): turning right is turning towards +z.
  const tanHalf = Math.tan((LENS.wide * Math.PI) / 360) * shape;
  const off = Math.atan((0.5 - CHAMBER_ACROSS) * 2 * tanHalf);
  const bearing = Math.atan2(MIDDLE.z - STAND.z, MIDDLE.x - STAND.x) + off;
  const far = Math.hypot(MIDDLE.x - STAND.x, MIDDLE.z - STAND.z);
  return {
    position: [STAND.x, floorY + STAND.y, STAND.z],
    target: [STAND.x + Math.cos(bearing) * far, floorY + MIDDLE.y - 0.1, STAND.z + Math.sin(bearing) * far],
    fov: LENS.wide,
    exact: true,
  };
}

/**
 * Whether somebody standing at a point of the plan would be in front of the chamber in that
 * picture — between the camera and it, and over any of it as seen from the camera: the floor's
 * people are kept out of there (crew.keepClear), as they are out of the gallery's picture.
 */
export function inGenesisPicture(x: number, z: number): boolean {
  const ax = MIDDLE.x - STAND.x;
  const az = MIDDLE.z - STAND.z;
  const length = Math.hypot(ax, az);
  const px = x - STAND.x;
  const pz = z - STAND.z;
  const along = (px * ax + pz * az) / length;
  if (along < 0.3 || along > length + GENESIS.chamber.plinth) return false;
  const across = Math.abs(px * az - pz * ax) / length;
  // The chamber's half-width as seen from the camera, and a body's.
  const chamber = Math.atan(GENESIS.chamber.plinth / length);
  const body = Math.atan(0.35 / along);
  return Math.atan(across / along) < chamber + body;
}

/** Where somebody of the floor stands to present it: by the plate's west end, at the picture's left edge, turned to the chamber. */
export const GENESIS_SIDE: readonly { x: number; z: number }[] = [
  { x: 1.5, z: -22.5 },
  { x: 2.25, z: -22.55 },
];

/** What they look at and point to while they present it: the figure's head. */
export const GENESIS_GAZE = { x: GENESIS.chamber.x, y: GENESIS.figure.feet + GENESIS.figure.height * 0.93, z: GENESIS.chamber.z } as const;
