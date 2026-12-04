import type { SeatView } from "@/game/camera/seatView";
import { faceVector, floorById, type FloorId } from "@/game/world/places";

/**
 * Where the camera stands while a piece of the sketch room is open: square to its screen, this
 * far from the wall, this much of that distance to the screen's right — so that the screen and
 * the marks round it sit in the part of the picture the sheet does not cover — and this much
 * above the screen's middle, so that the marks over it stay clear of the corner's words.
 */
export const STUDY = { distance: 6.6, aside: 0.2, rise: 0.5, fov: 42 } as const;

/** The view of the screen at `index` of a floor's list, for a piece that is open; null where there is none. */
export function studyView(place: FloorId, index: number): SeatView | null {
  const floor = floorById(place);
  const spot = floor.exhibits[index];
  if (!spot) return null;
  const [nx, nz] = faceVector(spot.face);
  const aside = STUDY.distance * STUDY.aside;
  // To the right of whoever faces the screen: across its normal.
  const x = spot.x + nz * aside;
  const z = spot.z - nx * aside;
  const y = floor.y + floor.screen.centre + STUDY.rise;
  return { position: [x + nx * STUDY.distance, y, z + nz * STUDY.distance], target: [x, y, z], fov: STUDY.fov };
}

/**
 * Where the camera stands while the Lab's core is being asked about: on the side of it one asks
 * from, far enough back for the whole sphere and its plinth, a little to the right of it — so
 * that it sits in the part of the picture the panel does not cover.
 */
export const CORE_VIEW = { distance: 6.2, aside: 0.24, rise: -0.25, fov: 46 } as const;

/** The view of a floor's core, from the side one asks about it from; null on a floor without one. */
export function coreView(place: FloorId): SeatView | null {
  const floor = floorById(place);
  const core = floor.core;
  if (!core) return null;
  const dx = core.stand.x - core.x;
  const dz = core.stand.z - core.z;
  const length = Math.hypot(dx, dz) || 1;
  const [nx, nz] = [dx / length, dz / length];
  const aside = CORE_VIEW.distance * CORE_VIEW.aside;
  const x = core.x + nz * aside;
  const z = core.z - nx * aside;
  const y = floor.y + core.centre + CORE_VIEW.rise;
  return { position: [x + nx * CORE_VIEW.distance, y, z + nz * CORE_VIEW.distance], target: [x, y, z], fov: CORE_VIEW.fov };
}
