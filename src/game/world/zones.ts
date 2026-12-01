import { HQ, STAIRS_BOTTOM_Z } from "./layout";
import { cabinAt, placeAt, type FloorId } from "./places";

/** Named part of the headquarters: the parts of the ground, the lifts, and each floor above. */
export type ZoneId = "grounds" | "plaza" | "stairs" | "terrace" | "portal" | "reception" | "lift" | FloorId;

/**
 * The zone a standing visitor is in. `y` is the height of their feet: left out, it is the ground.
 * The words for each zone are the dictionaries' (`zones`).
 */
export function zoneAt(x: number, z: number, y = 0): ZoneId {
  const { podium, stairs, portal, reception, plaza } = HQ;
  const ax = Math.abs(x);
  // The cabins are in the same place of the plan at every stop.
  if (cabinAt(x, z) >= 0) return "lift";

  const place = placeAt(y);
  if (place !== "ground") return place;

  // Behind the glass: the vestibule on the axis, the lobby round it and beyond it.
  if (z < 0) {
    if (ax <= portal.halfWidth && z > -portal.depth) return "portal";
    return ax <= reception.halfWidth && z >= reception.backZ ? "reception" : "grounds";
  }
  if (z <= podium.frontZ) return ax <= podium.halfWidth ? "terrace" : "grounds";
  if (z <= STAIRS_BOTTOM_Z && ax <= stairs.halfWidth) return "stairs";
  if (z <= plaza.farZ && ax <= plaza.halfWidth) return "plaza";
  return "grounds";
}
