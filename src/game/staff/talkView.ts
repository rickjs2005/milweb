import type { SeatView } from "@/game/camera/seatView";
import { GUIDE_VIEW } from "@/game/world/floors/study";
import { HQ } from "@/game/world/layout";
import { floorById, ROOM } from "@/game/world/places";
import type { GuideFloor } from "@/data/characters";
import { obstaclesOf } from "./crew";
import { pointClear, segmentClear, type PlanPoint } from "./navigation";

/**
 * Where the camera stands while somebody of a floor talks with the visitor away from the lifts
 * (16 Dec 2026): as it does by the lifts (study.ts, guideView) — in front of them, their panel on
 * the right of the picture, they on the left — from the way they turned to the visitor. Wherever
 * they are, the camera must be inside the room and see them: nearer when a wall or a desk is in
 * the way; and when nothing works, null, and the camera stays where it follows the visitor from.
 */

/** How far from walls and things the camera keeps (metres). */
const KEEP = 0.3;

export function talkView(floor: GuideFloor, at: PlanPoint, heading: number): SeatView | null {
  const spec = floorById(floor);
  // What they are at themselves (the chair they are in) is not in the way of seeing them.
  const obstacles = obstaclesOf(floor).filter((box) => pointClear(at, box, 0.45) || box.x1 - box.x0 > 1);
  const [fx, fz] = [Math.sin(heading), Math.cos(heading)];
  const [rx, rz] = [fz, -fx];
  const inside = (p: PlanPoint) =>
    p.x > ROOM.west + KEEP && p.x < HQ.lifts.wallX - KEEP && p.z > ROOM.back + KEEP && p.z < ROOM.front - KEEP && obstacles.every((box) => pointClear(p, box, KEEP));
  // The panel covers the right of the picture: they stay on its left, nearer if need be.
  for (const distance of [GUIDE_VIEW.distance, 2.8, 2.3]) {
    const aim = { x: at.x + rx * GUIDE_VIEW.aside, z: at.z + rz * GUIDE_VIEW.aside };
    const eye = { x: aim.x + fx * distance, z: aim.z + fz * distance };
    if (!inside(eye)) continue;
    // Nothing between the camera and them: the line is drawn on the plan, so any box counts.
    if (!obstacles.every((box) => segmentClear(eye, at, box, 0.05))) continue;
    const y = spec.y + GUIDE_VIEW.chest;
    return { position: [eye.x, y + GUIDE_VIEW.rise, eye.z], target: [aim.x, y, aim.z], fov: GUIDE_VIEW.fov };
  }
  return null;
}
