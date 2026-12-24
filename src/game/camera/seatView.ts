import type { Vec3 } from "@/game/world/layout";

/**
 * A place the camera sits down in while the visitor is in a conversation: where it is, what it
 * looks at, and how wide (degrees of vertical field of view at 16:9). World coordinates.
 */
export interface SeatView {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
  /**
   * The lens is given for this very picture (degrees of vertical field of view as they are, not
   * at 16:9): the rig does not widen it again for a narrow screen. For a view that has already
   * worked out what its picture has to hold.
   */
  readonly exact?: boolean;
  /**
   * How long the camera takes to get to it from behind the character, in seconds, and to go over to it
   * from another seat (which is otherwise at once: a cut). The rig's own unhurried time, when not given.
   */
  readonly seconds?: number;
}

/**
 * Whoever runs a conversation writes the view here, and null again when it is over; the rig
 * reads it every frame and takes the camera there from behind the character, and back, over a
 * moment — no cut, no curtain. Shared like the player's link: no React, nothing to subscribe to.
 */
export const cameraSeat = {
  view: null as SeatView | null,
};

/**
 * A view asked for in the address, for review and testing (like `?quality=` and `?shot=`): the
 * part after `#look=` is seven numbers — where the camera is, what it looks at (world
 * coordinates) and its lens in degrees. While it is there the camera of a floor sits in it
 * instead of following the visitor; taken out of the address, the camera goes back. Nothing in
 * the building writes it.
 */
export const reviewSeat = {
  view: null as SeatView | null,
};

/** Reads the review view from the address's fragment (and forgets it when there is none). */
export function readReviewSeat(hash: string): void {
  const match = /(?:^#|&)look=([-0-9.,]+)/.exec(hash);
  // A part left empty is not a nought: Number("") is 0.
  const numbers = match ? match[1]!.split(",").map((part) => (part === "" ? Number.NaN : Number(part))) : [];
  if (numbers.length !== 7 || numbers.some((value) => !Number.isFinite(value))) {
    reviewSeat.view = null;
    return;
  }
  const [x, y, z, tx, ty, tz, fov] = numbers as [number, number, number, number, number, number, number];
  reviewSeat.view = { position: [x, y, z], target: [tx, ty, tz], fov: Math.min(120, Math.max(5, fov)), exact: true };
}
