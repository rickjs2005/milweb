import type { SeatView } from "@/game/camera/seatView";
import { ARMS, HOLE, PIT } from "./plan";

/**
 * Where the camera stands while a black hole is made at the pit (lab/Hole.ts): out over the hall
 * on the lifts' side, on the line the copper comes along, behind the command post and behind the
 * visitor who stands at it — the picture of the brief (its pictures 02, 03 and 04): the ring in
 * the pit's mouth, an arm whole at each side, and the sight a third of the way down the picture,
 * where the hole is made, with the upper middle of the picture kept for it. The visitor's
 * character stays where it stands, seen from behind at the picture's foot: nobody is taken out
 * of the hall for the picture.
 *
 * It is the same from one run to the next: twice the mass has to be seen to be twice the size.
 * Nothing of it depends on the mass. A narrow picture (a phone held upright) is taken from
 * further back, as far as the hall goes, and then with a wider lens, so that both arms are
 * still in it.
 */

/**
 * The lens (degrees of vertical field of view) on a picture at least as wide as 16:9, and the
 * widest it opens for a narrow one; how high the camera is over the floor; how near and how far
 * from the pit's middle it may stand (the lifts' wall is behind it); and how much is kept free
 * outside each arm's base, as a part of how far the base is from the copper's line — `room`
 * where the hall is deep enough for it (the reference's picture: the bases at four fifths of its
 * width, the terminal under the left one and not over it), `margin` at the least.
 */
export const HOLE_LENS = { fov: 48, widest: 100, height: 2.7, nearest: 11.2, furthest: 16.2, margin: 0.055, room: 0.2 } as const;

/** How far down the picture the sight is, from its top: a third, and less when the interface covers the picture's foot. */
export const HOLE_SIGHT = { most: 1 / 3, least: 0.2 } as const;

/** What the interface covers of the picture's foot while the exercise is open (a fraction of its height): it says so, measured. */
export const holeCover = { foot: 0 };

/**
 * How much the cover has to change (a fraction of the picture's height) for the camera to be
 * aimed again. The exercise is a line taller or shorter from one result to the next: that is not
 * to move the camera, which has to be the same for two holes to be compared. A keyboard coming up
 * or going away is several times this.
 */
export const COVER_STEP = 0.08;

/** The cover the camera is aimed for, given the one it was aimed for and the one just measured. */
export function coverFor(aimed: number, measured: number): number {
  return measured <= 0 || aimed <= 0 || Math.abs(measured - aimed) > COVER_STEP ? Math.max(0, measured) : aimed;
}

/**
 * What the scene says of the black hole, for the interface and for tests: how much of itself it
 * is, its horizon's radius as it is drawn (metres of the hall), how many runs have begun, whether
 * one is under way, whether its light is ready to be drawn, and how far the first one has come.
 * Shared like the camera's seat: no React, nothing to subscribe to.
 */
export const holeLink = { presence: 0, drawn: 0, formations: 0, forming: false, ready: false, settled: 0 };

/** How far to either side of the copper's line the picture has to reach at the arms' bases, and how far the bases are from the pit's middle towards the camera. */
export function holeSpan(margin: number = HOLE_LENS.margin): { side: number; ahead: number } {
  const angle = Math.abs(ARMS.placer.angle);
  return { side: (Math.sin(angle) * ARMS.reach + ARMS.foot) * (1 + margin), ahead: Math.cos(angle) * ARMS.reach };
}

/**
 * Whether a place on the plan is in the foreground of the exercise's picture: between its camera
 * and the pit, about the line from the camera through the command post to the sight (wider
 * towards the pit), or right by the camera. The people of the floor keep out of it while a black
 * hole is made (game/staff/brain.ts, StaffSenses.clear): nobody stands between the visitor and
 * the sight, nor by the post.
 */
export function inHolePicture(eye: { readonly x: number; readonly z: number }, x: number, z: number): boolean {
  if (x > eye.x + 0.4 || x < HOLE.x + PIT.rim - 0.2) return false;
  if (Math.hypot(x - eye.x, z - eye.z) < 1.9) return true;
  if (x > eye.x) return false;
  return Math.abs(z - eye.z) < 0.5 + 0.42 * (eye.x - x);
}

/** How far down the picture the sight is put, from its top, with `foot` of the picture covered: in the middle of what is free, and never under a third. */
export function sightFromTop(foot: number): number {
  return Math.min(HOLE_SIGHT.most, Math.max(HOLE_SIGHT.least, 0.5 * (1 - Math.min(0.62, Math.max(0, foot)))));
}

/** The view for a picture of the given shape, on a floor at `floorY`, with `foot` of its height covered. */
export function holeView(aspect: number, floorY: number, foot = holeCover.foot): SeatView {
  const { side, ahead } = holeSpan(HOLE_LENS.room);
  // Far enough back for both bases with room outside them; no further than the hall goes — there
  // the room gives first, and then the lens opens for the bases with the least of it.
  let tanHalf = Math.tan((HOLE_LENS.fov * Math.PI) / 360);
  let distance = ahead + side / (tanHalf * aspect);
  if (distance > HOLE_LENS.furthest) {
    distance = HOLE_LENS.furthest;
    tanHalf = Math.max(tanHalf, Math.min(Math.tan((HOLE_LENS.widest * Math.PI) / 360), holeSpan().side / ((distance - ahead) * aspect)));
  }
  distance = Math.max(HOLE_LENS.nearest, distance);
  // Aimed so that the sight is that far down the picture.
  const up = Math.atan((HOLE.y - HOLE_LENS.height) / distance) - Math.atan((1 - 2 * sightFromTop(foot)) * tanHalf);
  const y = floorY + HOLE_LENS.height;
  return {
    position: [HOLE.x + distance, y, HOLE.z],
    target: [HOLE.x, y + Math.tan(up) * distance, HOLE.z],
    fov: (Math.atan(tanHalf) * 360) / Math.PI,
    exact: true,
  };
}
