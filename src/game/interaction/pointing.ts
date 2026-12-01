import type { Vec3 } from "@/game/world/layout";
import { floorLevel, socialAt, type PlaceId, type SocialObject } from "@/game/world/places";
import { interactableById, type Interactable } from "./interactables";

/**
 * Pointing at things. The things that lead to Rick's networks can be used from a distance, by
 * pointing: a mouse that is free hovers over them, a finger taps them. (A mouse the scene holds
 * has no cursor to point with: there the thing within reach is the one a click uses.)
 *
 * What can be pointed at is a handful of boxes, known from the layouts — so a ray is tested
 * against those boxes by arithmetic, and nothing of the picture is searched.
 */

/** A social object where it stands in the world, with the way to use it. */
export interface PlacedSocial {
  readonly thing: SocialObject;
  readonly target: Interactable;
  readonly min: Vec3;
  readonly max: Vec3;
}

/** From how far (on the plan, feet to the thing's stand point) a thing can be pointed at. */
export const POINTING_RANGE = 12;

const cache = new Map<PlaceId, readonly PlacedSocial[]>();

/** The things of a place that can be pointed at. */
export function placedSocial(place: PlaceId): readonly PlacedSocial[] {
  let placed = cache.get(place);
  if (!placed) {
    const level = floorLevel(place);
    placed = socialAt(place).flatMap((thing) => {
      const target = interactableById(`social:${thing.network}`);
      if (!target) return [];
      const { box } = thing;
      return [{ thing, target, min: [box.x0, level + box.y0, box.z0], max: [box.x1, level + box.y1, box.z1] } as const];
    });
    cache.set(place, placed);
  }
  return placed;
}

/**
 * How far along a ray a box is first met, or null when the ray misses it (or starts past it).
 * The ray starts at `origin` and goes along `direction`, which need not be a unit vector: the
 * answer is in multiples of its length.
 */
export function rayBox(origin: Vec3, direction: Vec3, min: Vec3, max: Vec3): number | null {
  let near = 0;
  let far = Infinity;
  for (let axis = 0; axis < 3; axis += 1) {
    const o = origin[axis]!;
    const d = direction[axis]!;
    if (Math.abs(d) < 1e-9) {
      if (o < min[axis]! || o > max[axis]!) return null;
      continue;
    }
    let t0 = (min[axis]! - o) / d;
    let t1 = (max[axis]! - o) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
    if (near > far) return null;
  }
  return near;
}

/**
 * The thing a ray points at in a place: the first box it meets, among those near enough to the
 * visitor (`feet`) to be theirs to use. Null when it points at none of them.
 */
export function pointedAt(place: PlaceId, origin: Vec3, direction: Vec3, feet: { x: number; z: number }): PlacedSocial | null {
  let best: PlacedSocial | null = null;
  let nearest = Infinity;
  for (const placed of placedSocial(place)) {
    const { stand } = placed.thing;
    if (Math.hypot(stand.x - feet.x, stand.z - feet.z) > POINTING_RANGE) continue;
    const distance = rayBox(origin, direction, placed.min, placed.max);
    if (distance !== null && distance < nearest) {
      best = placed;
      nearest = distance;
    }
  }
  return best;
}

/**
 * Where the visitor's pointer is, for whoever casts the ray (the world's director, once a
 * frame). The bindings write here; the director reads, and writes back what is under it.
 */
export const pointing = {
  /** A free mouse over the scene, -1..1 both ways with y up; null when it is elsewhere, or held. */
  at: null as { x: number; y: number } | null,
  /** The mouse has gone from the thing onto its card: what was pointed at stays pointed at. */
  onCard: false,
  /** A finger has just tapped the scene here (same units); taken by the director. */
  tap: null as { x: number; y: number } | null,
  /** What is under the pointer itself, as of the last frame: what a click there would use. */
  hovered: null as Interactable | null,
  /** What the card on screen is showing as pointed at (it outlives the hover by a moment). */
  shown: null as Interactable | null,
  reset(): void {
    this.at = null;
    this.onCard = false;
    this.tap = null;
    this.hovered = null;
    this.shown = null;
  },
};
