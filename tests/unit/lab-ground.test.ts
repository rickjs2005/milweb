import { describe, expect, it } from "vitest";
import { navigationOf } from "@/game/staff/crew";
import { distanceToSegment, BODY_CLEARANCE, type PlanPoint } from "@/game/staff/navigation";
import { approachOf, routineOf } from "@/game/staff/routines";
import { PIT, walkable } from "@/game/world/floors/lab/plan";

/**
 * The ground the Lab's people walk (19 Dec 2026). Rick saw Iara cross the pit in the air: the
 * pit stops bodies as an edge of the grounds (a "bounds" collider, so that the camera may lean
 * over the railing), and the people's map of the floor left every such edge out — to them the
 * pit was open floor, and the straight line across it the shortest way.
 */

const routine = routineOf("lab");
const navigation = navigationOf("lab");
const middle = { x: PIT.x, z: PIT.z };
/** Everywhere the routine sends somebody, and by where. */
const places: { name: string; at: PlanPoint }[] = [
  ...routine.waypoints.map((at, index) => ({ name: `waypoint ${index}`, at })),
  ...routine.spots.flatMap((spot) => [
    { name: `${spot.id}`, at: approachOf(spot) },
    ...(spot.meet ? [{ name: `${spot.id} meet`, at: spot.meet }] : []),
    ...(spot.meetAlso ? [{ name: `${spot.id} meet (other side)`, at: spot.meetAlso }] : []),
    ...(spot.asides ?? []).map((at, index) => ({ name: `${spot.id} aside ${index}`, at })),
  ]),
];
/** How near the pit's middle a walked line comes. */
const nearest = (from: PlanPoint, way: readonly PlanPoint[]) => {
  let least = Infinity;
  let at = from;
  for (const next of way) {
    least = Math.min(least, distanceToSegment(middle, at, next));
    at = next;
  }
  return least;
};

describe("the ground the Lab's people walk", () => {
  it("has every place they are sent to on the floor, a body's width from the railing and the walls", () => {
    for (const place of places) {
      expect(walkable(place.at.x, place.at.z, BODY_CLEARANCE), place.name).toBe(true);
      expect(navigation.standable(place.at), place.name).toBe(true);
    }
  });

  it("goes round the pit from one side of it to the other, never across", () => {
    const east = { x: PIT.x + PIT.rim + 2, z: PIT.z };
    const west = { x: PIT.x - PIT.rim - 2, z: PIT.z };
    const north = { x: PIT.x, z: PIT.z + PIT.rim + 1.2 };
    const south = { x: PIT.x, z: PIT.z - PIT.rim - 1.2 };
    for (const [from, to] of [
      [east, west],
      [west, east],
      [north, south],
      [south, north],
    ] as const) {
      const way = navigation.route(from, to);
      expect(way, "there is a way round").not.toBeNull();
      expect(way!.length, "and it is not the straight line").toBeGreaterThan(1);
      expect(nearest(from, way!)).toBeGreaterThanOrEqual(PIT.rim + BODY_CLEARANCE);
    }
  });

  it("keeps every way between two of their places outside the railing, a body's width from it", () => {
    for (const from of places) {
      for (const to of places) {
        if (from === to) continue;
        const way = navigation.route(from.at, to.at);
        expect(way, `${from.name} → ${to.name}`).not.toBeNull();
        expect(nearest(from.at, way!), `${from.name} → ${to.name}`).toBeGreaterThanOrEqual(PIT.rim + BODY_CLEARANCE);
      }
    }
  });

  it("has no way from inside the pit or into it: nobody is sent there, nobody starts there", () => {
    const outside = { x: PIT.x + PIT.rim + 2, z: PIT.z };
    expect(navigation.standable(middle)).toBe(false);
    expect(navigation.route(middle, outside)).toBeNull();
    expect(navigation.route(outside, middle)).toBeNull();
    // A step inside the railing is as bad as the middle.
    const inside = { x: PIT.x + PIT.rim - 0.3, z: PIT.z };
    expect(navigation.standable(inside)).toBe(false);
  });

  it("has nobody look up further than a neck does at ease, wherever they stand", () => {
    for (const spot of routine.spots) {
      if (!spot.looks) continue;
      const across = Math.hypot(spot.looks.x - spot.x, spot.looks.z - spot.z);
      const up = Math.atan2(spot.looks.y - 1.55, Math.max(across, 0.4));
      expect(up, spot.id).toBeLessThanOrEqual(0.3);
    }
  });
});
