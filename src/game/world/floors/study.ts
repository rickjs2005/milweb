import type { SeatView } from "@/game/camera/seatView";
import { worksOf } from "@/data/portfolio";
import { FEATURED } from "./Featured";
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

/**
 * Where the camera stands while a project of the Projects floor is open (its presentation): square
 * to its screen, this far back, a little over the screen's middle. For the featured project the
 * view takes in its plate too: its middle moves that far to the left, between screen and plate.
 * The presentation covers most of the picture; what is seen through it is the station, still lit.
 */
export const PROJECT_VIEW = { distance: 4.4, rise: 0.12, fov: 46 } as const;

/** The view of the screen at `index` of the Projects floor's list, for a project that is open; null where there is none. */
export function projectView(place: FloorId, index: number): SeatView | null {
  const floor = floorById(place);
  const spot = floor.exhibits[index];
  if (!spot || place !== "projects") return null;
  const [nx, nz] = faceVector(spot.face);
  const featured = worksOf("projects")[index]?.featured === true;
  // To the left of whoever faces the screen: (-nz, nx).
  // Halfway between the screen's middle and the plate's.
  const shift = featured ? (floor.screen.panelWidth / 2 + FEATURED.plate.gap + FEATURED.plate.width / 2) / 2 : 0;
  const x = spot.x - nz * shift;
  const z = spot.z + nx * shift;
  const y = floor.y + floor.screen.centre + PROJECT_VIEW.rise;
  return { position: [x + nx * PROJECT_VIEW.distance, y, z + nz * PROJECT_VIEW.distance], target: [x, y, z], fov: PROJECT_VIEW.fov };
}

/**
 * Where the camera stands while a floor's guide is talking (its panel open, on the right of the
 * picture): in front of the guide, this far back, at chest height a little over it, looking at a
 * point this far to the guide's left — so that the guide stands in the part of the picture the
 * panel does not cover, whole from the knees up, the plate over the head in view.
 */
export const GUIDE_VIEW = { distance: 3.4, aside: 0.75, chest: 1.2, rise: 0.2, fov: 42 } as const;

/** The view of a floor's guide while it talks; null on a floor without one. */
export function guideView(place: FloorId): SeatView | null {
  const floor = floorById(place);
  const guide = floor.guide;
  if (!guide) return null;
  const [fx, fz] = [Math.sin(guide.heading), Math.cos(guide.heading)];
  // The camera faces the guide: its right, across the way it looks, is the guide's left.
  const [rx, rz] = [fz, -fx];
  const x = guide.x + rx * GUIDE_VIEW.aside;
  const z = guide.z + rz * GUIDE_VIEW.aside;
  const y = floor.y + GUIDE_VIEW.chest;
  return {
    position: [x + fx * GUIDE_VIEW.distance, y + GUIDE_VIEW.rise, z + fz * GUIDE_VIEW.distance],
    target: [x, y, z],
    fov: GUIDE_VIEW.fov,
  };
}
