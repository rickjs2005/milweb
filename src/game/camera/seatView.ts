import type { Vec3 } from "@/game/world/layout";

/**
 * A place the camera sits down in while the visitor is in a conversation: where it is, what it
 * looks at, and how wide (degrees of vertical field of view at 16:9). World coordinates.
 */
export interface SeatView {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
}

/**
 * Whoever runs a conversation writes the view here, and null again when it is over; the rig
 * reads it every frame and takes the camera there from behind the character, and back, over a
 * moment — no cut, no curtain. Shared like the player's link: no React, nothing to subscribe to.
 */
export const cameraSeat = {
  view: null as SeatView | null,
};
