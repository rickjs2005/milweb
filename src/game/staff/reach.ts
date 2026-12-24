import { GUIDES, staffById, type GuideFloor, type StaffId } from "@/data/characters";
import type { Interactable } from "@/game/interaction/interactables";
import type { Crew } from "./crew";

/**
 * The people of a floor as things the visitor can do something with (16 Dec 2026): talk to them,
 * wherever they are. One item each, kept from frame to frame (the interface compares them by
 * identity), its place moved to where the person stands; the director's keeps the id of the
 * place by the lifts (`guide:<floor>`), so a visit to it, and its panel, stay what they were.
 */

/** How near somebody is near enough to talk to (metres from their feet). */
export const STAFF_REACH = 2;
/** The same for somebody at a desk, in a chair that turns: they are come to from behind it. */
export const SEATED_REACH = 2.5;

/** Whose panel an item of the people of a floor opens: its slug, or the floor's director. */
export function staffOf(item: Pick<Interactable, "kind" | "place" | "slug">): StaffId | null {
  if (item.kind !== "guide") return null;
  if (item.slug) return staffById(item.slug)?.definition.id ?? null;
  return item.place in GUIDES ? GUIDES[item.place as GuideFloor].id : null;
}

interface Kept {
  readonly item: Interactable;
  readonly position: [number, number, number];
  readonly looks: [number, number];
}

export class StaffReach {
  private readonly kept = new Map<StaffId, Kept>();

  /** The people of the floor on stage, where they are this frame; null on a floor without them. */
  update(crew: Crew | null, floorY: number): readonly Interactable[] | null {
    if (!crew) return null;
    const items: Interactable[] = [];
    for (const brain of crew.brains) {
      let kept = this.kept.get(brain.id);
      if (!kept || kept.item.place !== crew.floor) {
        const position: [number, number, number] = [0, floorY, 0];
        const looks: [number, number] = [0, 0];
        const id = brain.rank === "director" ? `guide:${crew.floor}` : `staff:${brain.id}`;
        kept = { item: { id, place: crew.floor, kind: "guide", position, radius: brain.spot?.swivel ? SEATED_REACH : STAFF_REACH, index: 0, slug: brain.id, looks }, position, looks };
        this.kept.set(brain.id, kept);
      }
      const { x, z } = brain.where;
      kept.position[0] = x;
      kept.position[1] = floorY;
      kept.position[2] = z;
      kept.looks[0] = x;
      kept.looks[1] = z;
      items.push(kept.item);
    }
    return items;
  }
}
