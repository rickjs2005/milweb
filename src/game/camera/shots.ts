import { EYE_HEIGHT, HQ, type Vec3 } from "@/game/world/layout";

export interface CameraPose {
  readonly position: Vec3;
  readonly target: Vec3;
}

export interface Shot {
  /**
   * Also the key of what the interface says about the shot: its title and the line under it
   * live in the dictionaries (`shots`), one per language.
   */
  readonly id: string;
  /** Vertical field of view in degrees, composed for 16:9 (see framing.ts for other shapes). */
  readonly fov: number;
  /** The camera drifts from `from` to `to` over `duration` seconds. */
  readonly from: CameraPose;
  readonly to: CameraPose;
  readonly duration: number;
  /**
   * Recomposition for upright screens, where the lens sees far less width: without it a
   * phone would crop the lettering mid-word. Used when the viewport is narrower than
   * PORTRAIT_ASPECT.
   */
  readonly portrait?: { readonly from: CameraPose; readonly to: CameraPose };
}

/** Below this width / height ratio a shot's portrait recomposition is used. */
export const PORTRAIT_ASPECT = 0.8;

/** The move a shot performs for a viewport of the given aspect ratio. */
export function shotMove(shot: Shot, aspect: number): { from: CameraPose; to: CameraPose } {
  return aspect < PORTRAIT_ASPECT && shot.portrait ? shot.portrait : shot;
}

const plazaEye = EYE_HEIGHT;
const terraceEye = HQ.podium.height + EYE_HEIGHT;

/**
 * Where a character stands while the visitor chooses: the top of the stairs, a step and a half to the left of the axis, with
 * the portal behind. It is the best-lit spot of the exterior and just outside the reach of the door sensor. On the axis
 * itself (until 24 Dec 2026) a post of the glass stood behind the face, and another across the monogram.
 */
export const CASTING_SPOT: Vec3 = [-1.5, HQ.podium.height, 5];
/** Facing the plaza (and the camera). */
export const CASTING_HEADING = 0;

/** Where play begins: on the axis of the plaza, looking at the building, far enough from it to have it whole (arrival.ts). */
export const SPAWN: Vec3 = [0, 0, 32];
export const SPAWN_HEADING = Math.PI;

/**
 * The view of the character selection: from the stairs, a little over the terrace, looking past whoever stands there into the
 * lobby (24 Dec 2026, Rick's brief "Fachada e térreo", 01). The left third is the choices'; the figure is whole, from the
 * head to the shoes, right of the middle; beside it, through the doors, the monogram whole over its desk and whoever
 * receives, small, at work. Found by going through the places the camera can be: from here the glass has no post
 * behind the face nor across the monogram (tests/unit/camera.test.ts holds it to that, for each shape of screen).
 */
export const CASTING_SHOT: Shot = {
  id: "casting",
  fov: 30,
  from: { position: [0.02, 2.12, 10.25], target: [-1.66, 1.99, 5] },
  to: { position: [-0.2, 2.06, 9.65], target: [-1.6, 1.97, 5] },
  duration: 10,
  // On an upright screen the choices fill the lower half, over the scene. The camera aims low, which lifts the figure into
  // the upper half, to the left, and leaves the monogram the right of it: nothing is written across either.
  portrait: {
    from: { position: [0.62, 1.42, 12.5], target: [-0.93, 0.6, 5] },
    to: { position: [0.56, 1.36, 11.9], target: [-0.9, 0.6, 5] },
  },
};

/**
 * The exterior's composed views, in the order the tour plays them. The same data format
 * drives the room-entry transitions later.
 */
export const SHOTS = [
  {
    id: "approach",
    fov: 40,
    // From the far end of the plaza the three masses fit the picture, the slab's summit included.
    from: { position: [-3.2, plazaEye, 53], target: [0, 12.4, 0] },
    to: { position: [-1.4, plazaEye, 44], target: [0, 11.6, 0] },
    duration: 28,
    // An upright screen holds the arch and lets the wing and the slab run off its sides.
    portrait: {
      from: { position: [1.8, plazaEye, 52], target: [1.8, 11.8, 0] },
      to: { position: [1.8, plazaEye, 45], target: [1.8, 11.0, 0] },
    },
  },
  {
    id: "threshold",
    fov: 36,
    from: { position: [2.4, plazaEye, 16], target: [0, 4.6, -2.7] },
    to: { position: [0.5, terraceEye, 3.4], target: [0, 3.6, -8] },
    duration: 24,
  },
  {
    id: "terrace",
    fov: 46,
    // Along the terrace, under the arch: the left slab overhead, the glass wall beside.
    from: { position: [-11.2, terraceEye, 4.4], target: [9, 6.2, 0.6] },
    to: { position: [-9.4, terraceEye, 4.6], target: [9, 6.2, 0.9] },
    duration: 22,
  },
  {
    id: "signage",
    fov: 30,
    // The wall with the name, on the edge of the terrace, and the wing climbing behind it.
    from: { position: [-15.5, plazaEye, 19], target: [-21.8, 3.0, 6.3] },
    to: { position: [-18.5, plazaEye, 17.5], target: [-21.8, 2.8, 6.3] },
    duration: 22,
    // Frontal and further back, so the whole word fits.
    portrait: {
      from: { position: [-21.8, plazaEye, 27], target: [-21.8, 3.4, 6.3] },
      to: { position: [-21.8, plazaEye, 24], target: [-21.8, 3.0, 6.3] },
    },
  },
  {
    id: "monolith",
    fov: 36,
    // From the corner of the plaza: the wing's apex in front, the arch and the slab behind it.
    // Inside the allée, so no crown is in the way; the pool at its feet doubles the wing.
    from: { position: [-24.5, 1.9, 48], target: [-1, 11.5, 0] },
    to: { position: [-22, 3.4, 42], target: [-1, 11.5, 0] },
    duration: 28,
    portrait: {
      // Aimed past the wall with the name: on an upright screen it would be cut mid-word.
      from: { position: [-22, 1.9, 50], target: [8, 11.5, 0] },
      to: { position: [-20, 3.4, 45], target: [8, 11.5, 0] },
    },
  },
] as const satisfies readonly Shot[];

export type ShotId = (typeof SHOTS)[number]["id"];

export const shotIndex = (id: ShotId): number => SHOTS.findIndex((shot) => shot.id === id);

/** The shot `delta` steps away, wrapping around. */
export function neighbourShot(id: ShotId, delta: number): ShotId {
  const count = SHOTS.length;
  const next = (((shotIndex(id) + delta) % count) + count) % count;
  return SHOTS[next]!.id;
}
