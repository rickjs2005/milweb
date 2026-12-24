import type { SeatView } from "@/game/camera/seatView";
import { UPRIGHT } from "../plan";
import { CORE, HAND } from "./plan";

/**
 * Where the camera stands while the core is looked into: over the command post, on the line the copper
 * comes along, square to the machine — the core in the middle of the picture, the ring under it, an
 * arm at each side. The visitor's character steps out of the picture (it stands where the camera
 * goes over: nobody's head is ever in the way), and nothing of the hall is moved for it.
 *
 * The visitor turns the core, and not the camera; what they do to the camera is come nearer or go
 * back, within what the hall and the core leave free.
 */

/**
 * How near it stands and the furthest it goes back (metres from the core's middle); its height over the
 * floor; how much of the picture the core's round takes, across and up; the widest lens (tangent of
 * half its vertical angle); how long the camera takes to get there (seconds: the brief's 450 ms); and
 * how far under the picture's middle its aim may be put, so that the core stays over what covers the foot.
 */
export const NEURAL_LENS = { nearest: 9.6, furthest: 15.4, height: 3.05, across: 0.4, acrossUpright: 0.84, tall: 0.64, widest: 0.72, seconds: 0.45 } as const;

/** What the interface covers of the picture while the core is looked into, as fractions of it: its foot, and its right side. It says so, measured. */
export const neuralCover = { foot: 0, side: 0 };

/** How far from the picture's top the core's middle is put, with `foot` of its height covered: in the middle of what is free. */
export function coreFromTop(foot: number): number {
  return Math.min(0.46, Math.max(0.24, 0.05 + 0.46 * (1 - Math.min(0.6, Math.max(0, foot)))));
}

/** How far from the picture's left it is, with `side` of its width covered on the right: never so far that the machine goes out of it. */
export function coreFromLeft(side: number): number {
  return Math.max(0.38, 0.5 * (1 - Math.min(0.24, Math.max(0, side - 0.24))));
}

/** The view for a picture of the given shape, on a floor at `floorY`, `zoom` times as near as it is framed. */
export function neuralView(aspect: number, floorY: number, cover: { readonly foot: number; readonly side: number } = neuralCover, zoom = 1): SeatView {
  const shape = aspect > 0 ? aspect : 16 / 9;
  const upright = shape < UPRIGHT;
  const free = 1 - Math.min(0.6, Math.max(0, cover.foot));
  // Half of what the picture holds at the core, up: enough for its height in what is free, and for its round across.
  const half = Math.max((0.84 * CORE.size) / (NEURAL_LENS.tall * free), CORE.size / ((upright ? NEURAL_LENS.acrossUpright : NEURAL_LENS.across) * shape));
  // As near as it stands, the lens opened for it; further back once the lens is as wide as it goes.
  let distance: number = NEURAL_LENS.nearest;
  let tanHalf = half / distance;
  if (tanHalf > NEURAL_LENS.widest) {
    distance = Math.min(NEURAL_LENS.furthest, half / NEURAL_LENS.widest);
    tanHalf = half / distance;
  }
  // A phone's picture is taken from further back with a longer lens: the ring under the core is seen whole, and not from over it.
  if (upright) {
    distance = Math.min(NEURAL_LENS.furthest - 1.2, distance * 1.45);
    tanHalf = half / distance;
  }
  const near = Math.min(HAND.near, Math.max(HAND.far, zoom));
  const at = Math.min(NEURAL_LENS.furthest, distance / near);
  const middle = CORE.y + 0.1 * CORE.size;
  // Aimed so that the core is that far down the picture, and that far across it.
  const up = Math.atan((middle - NEURAL_LENS.height) / at) - Math.atan((1 - 2 * coreFromTop(cover.foot)) * tanHalf);
  const aside = Math.atan((1 - 2 * coreFromLeft(cover.side)) * tanHalf * shape);
  const y = floorY + NEURAL_LENS.height;
  // Looking to -x, the picture's right is -z: turned that way, the core goes to the left of it.
  return {
    position: [CORE.x + at, y, CORE.z],
    target: [CORE.x, y + Math.tan(up) * at, CORE.z - Math.tan(aside) * at],
    fov: (Math.atan(tanHalf) * 360) / Math.PI,
    exact: true,
    seconds: NEURAL_LENS.seconds,
  };
}
