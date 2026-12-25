import { MathUtils } from "three";

/**
 * The first picture of the plaza (24 Dec 2026, Rick's brief "Fachada e térreo", 02). Play began with the camera at its usual
 * five metres, looking a little down: of the building there was the door and the feet of the masses, and a visitor who did
 * not look up walked nineteen seconds to it without having seen what it is. It begins now from further back, low and looking
 * up a little: both peaks, the wall with the name on the left, the monogram on the right and the threshold in the middle,
 * with the visitor's own head under the door.
 *
 * It is a place to begin from and not a scene: the visitor walks from the first frame, and as they go the camera comes up to
 * where it always is behind them, by as much as they have walked. Turned by hand, it is theirs from there (the distance goes
 * on closing in with the steps); the lens is the one the rest of the visit has.
 */
export interface Opening {
  /** Metres behind the visitor. */
  readonly distance: number;
  /** How far over their shoulders it looks from (radians). */
  readonly pitch: number;
  /** ... and how far over their shoulders it looks at (metres). */
  readonly lift: number;
}

/** How far the visitor walks for the camera to have come all the way (metres): from where play begins to the first steps. */
const COMES_UP = 17;
/** The first steps change nothing: the picture is still being looked at. */
const HOLDS = 0.6;

/**
 * Composed for the shape of the picture. Upright it does not stand as far as the whole building would take: the opening of
 * the arch and the door fill the width, and the masses at the sides run out of it.
 */
export function plazaOpening(aspect: number): Opening {
  if (aspect < 1) return { distance: 9.4, pitch: 0.085, lift: 1.8 };
  // Lying down, whatever its width, the picture is as tall as the building and the visitor under it: the slab's summit just
  // clear of its top edge, their shoes of its foot.
  const narrow = MathUtils.clamp((2.05 - aspect) / 0.45, 0, 1);
  return { distance: MathUtils.lerp(13.2, 12.6, narrow), pitch: 0.08, lift: MathUtils.lerp(3.02, 2.96, narrow) };
}

/** How much of the opening is left after so many metres of walk: 1 at the start, 0 once the camera has come up. */
export const openingLeft = (walked: number): number => 1 - MathUtils.smoothstep(walked, HOLDS, COMES_UP);

/** On the plaza the camera comes to rest a little lower than elsewhere: the façade stays in the picture, and so does the lobby's own mark as one comes in. */
export const PLAZA_PITCH = 0.13;
