import { CLIPS, FOYER, isGallery, worksOf } from "@/data/portfolio";
import { HQ, type Vec3 } from "@/game/world/layout";
import { SENTENCE_PLACES, SENTENCES } from "@/game/world/lobby/sentences";
import { cabinSpot, CABINS, categoryPanels, CATEGORY_WALL, faceVector, FLOORS, floorLevel, PLACES, SKILL_BOARD, socialAt, type PlaceId } from "@/game/world/places";

/**
 * Everything in the building a visitor can do something with, as points on its plan. The
 * visitor is offered the nearest one within reach (one at a time), and the interface says what
 * pressing the key will do there.
 *
 *   lift        inside a cabin: choose a floor
 *   reception   at the desk: who is here, what is on each floor
 *   memorial    in front of a wall with a sentence on it: read it, and where it comes from
 *               (the slab with the memorial's, and the three on the lobby's other walls)
 *   exhibit     in front of a screen: the piece of work it shows
 *   clip        in front of a poster of the media floor: sit down and watch that film on the big screen
 *   cinema      behind the seats of the media floor: sit down and watch the programme
 *   contact     at the desk of the office: talk to Rick
 *   lounge      by the armchairs of the office's lounge: sit down with Rick and ask
 *   quote       at the counter of the Projects floor: ask for a quote, and see how a project goes
 *   tech        by the core of the Lab: every technology the building's pieces were made with
 *   social      by one of the tokens over the office's table of networks, each the logo of one
 *               of Rick's: open it, in another tab
 *   category    by a panel of the Media Studio's Central Audiovisual: one category of film, its
 *               gallery and a player
 *   skill       by the Media Studio's Editing Technology station: the skill the films are made with
 */
export type InteractionKind =
  | "lift"
  | "reception"
  | "memorial"
  | "exhibit"
  | "clip"
  | "cinema"
  | "contact"
  | "lounge"
  | "quote"
  | "tech"
  | "social"
  | "category"
  | "skill";

export interface Interactable {
  readonly id: string;
  readonly place: PlaceId;
  readonly kind: InteractionKind;
  /** Where on the floor one stands to use it. */
  readonly position: Vec3;
  /** How near is near enough, in metres on the plan. */
  readonly radius: number;
  /** The cabin of a lift; the place of an exhibit or a clip in its floor's list. */
  readonly index: number;
  /** The piece an exhibit shows, the film a clip plays, which sentence a wall carries, or the network a thing leads to. */
  readonly slug?: string;
}

/** How far in front of a screen one stands to look at it. */
const VIEWING_DISTANCE = 1.6;

function build(): Interactable[] {
  const { podium, reception, memorial } = HQ;
  const H = podium.height;
  const list: Interactable[] = [];

  for (const place of PLACES) {
    for (let cabin = 0; cabin < CABINS; cabin += 1) {
      list.push({ id: `lift:${place}:${cabin}`, place, kind: "lift", position: cabinSpot(place, cabin), radius: 1.25, index: cabin });
    }
  }

  list.push({
    id: "reception",
    place: "ground",
    kind: "reception",
    position: [0, H, reception.desk.frontZ + 1.1],
    radius: 2.1,
    index: 0,
  });
  list.push({
    id: "memorial",
    place: "ground",
    kind: "memorial",
    // Out past the bench: the words are read from a few steps back.
    position: [-reception.halfWidth + memorial.thickness + 4.5, H, (memorial.nearZ + memorial.farZ) / 2],
    radius: 3.8,
    index: 0,
  });
  SENTENCES.forEach((id, index) => {
    const { stand, reach } = SENTENCE_PLACES[id];
    list.push({ id: `memorial:${id}`, place: "ground", kind: "memorial", position: stand, radius: reach, index: index + 1, slug: id });
  });

  // The things that lead out to a network, wherever the layouts put them: each is used from
  // where one stands in front of it. One that is within reach from more than one place (a token
  // over a table, from either side of the table) is listed once for each: the same thing, by
  // the same name, with a number after it.
  for (const place of PLACES) {
    socialAt(place).forEach((thing, index) => {
      [thing.stand, ...thing.also].forEach((stand, nth) => {
        list.push({
          id: nth === 0 ? `social:${thing.network}` : `social:${thing.network}:${nth + 1}`,
          place,
          kind: "social",
          position: [stand.x, floorLevel(place), stand.z],
          radius: thing.reach,
          index,
          slug: thing.network,
        });
      });
    });
  }

  for (const floor of FLOORS) {
    // The cinema's foyer hangs a poster for some of its films; the rest are chosen in the bar.
    const pieces = isGallery(floor.id) ? worksOf(floor.id) : floor.id === "media" ? FOYER : [];
    const kind: InteractionKind = floor.id === "media" ? "clip" : "exhibit";
    floor.exhibits.forEach((spot, index) => {
      const piece = pieces[index];
      if (!piece) return;
      const [nx, nz] = faceVector(spot.face);
      list.push({
        id: `${kind}:${floor.id}:${piece.slug}`,
        place: floor.id,
        kind,
        position: [spot.x + nx * VIEWING_DISTANCE, floor.y, spot.z + nz * VIEWING_DISTANCE],
        radius: 1.9,
        index,
        slug: piece.slug,
      });
    });
    if (floor.host && floor.lounge) {
      const { approach } = floor.lounge;
      list.push({
        id: `lounge:${floor.id}`,
        place: floor.id,
        kind: "lounge",
        position: [approach.x, floorLevel(floor.id), approach.z],
        radius: approach.reach,
        index: 0,
      });
    }
    // The Media Studio's south wall: a panel for each category of film, and the skill's station.
    for (const station of floor.stations) {
      const [, nz] = faceVector(station.face);
      if (station.id === "creator") {
        for (const panel of categoryPanels(station)) {
          list.push({
            id: `category:${panel.category}`,
            place: floor.id,
            kind: "category",
            position: [panel.x, floor.y, panel.z + nz * CATEGORY_WALL.stand.out],
            radius: CATEGORY_WALL.stand.reach,
            index: CATEGORY_WALL.categories.indexOf(panel.category),
            slug: panel.category,
          });
        }
      }
      if (station.id === "technology") {
        const middle = (station.x0 + station.x1) / 2;
        list.push({ id: "skill", place: floor.id, kind: "skill", position: [middle, floor.y, station.z + nz * 2.1], radius: SKILL_BOARD.reach, index: 0 });
      }
    }
    if (floor.core) {
      const { stand, reach } = floor.core;
      list.push({ id: `tech:${floor.id}`, place: floor.id, kind: "tech", position: [stand.x, floor.y, stand.z], radius: reach, index: 0 });
    }
    if (floor.cinema && CLIPS[0]) {
      // Sitting down from here starts the programme at its first film.
      const { stand, reach } = floor.cinema;
      list.push({ id: `cinema:${floor.id}`, place: floor.id, kind: "cinema", position: [stand.x, floor.y, stand.z], radius: reach, index: 0, slug: CLIPS[0].slug });
    }
    if (floor.pitch) {
      const { stand, reach } = floor.pitch;
      list.push({ id: `quote:${floor.id}`, place: floor.id, kind: "quote", position: [stand.x, floor.y, stand.z], radius: reach, index: 0 });
    }
    const desk = floor.blocks.find((block) => block.id === "desk");
    if (floor.host && desk) {
      // On the room's side of the desk: the host stands between it and the window.
      list.push({
        id: `contact:${floor.id}`,
        place: floor.id,
        kind: "contact",
        position: [floor.host.x, floorLevel(floor.id), desk.z0 - 1.1],
        radius: 2.4,
        index: 0,
      });
    }
  }
  return list;
}

export const INTERACTABLES: readonly Interactable[] = build();

const BY_PLACE = new Map<PlaceId, Interactable[]>();
for (const item of INTERACTABLES) {
  const list = BY_PLACE.get(item.place) ?? [];
  list.push(item);
  BY_PLACE.set(item.place, list);
}

export const interactablesAt = (place: PlaceId): readonly Interactable[] => BY_PLACE.get(place) ?? [];

export const interactableById = (id: string): Interactable | undefined => INTERACTABLES.find((item) => item.id === id);

/**
 * The thing within reach of a body standing at (x, z) in a place: the nearest of those whose
 * radius it is inside, or null. `holding` is what was within reach a moment ago: it is kept a
 * little past its radius, so the offer does not flicker for somebody standing on the line.
 */
export function withinReach(place: PlaceId, x: number, z: number, holding: Interactable | null = null): Interactable | null {
  let best: Interactable | null = null;
  let bestDistance = Infinity;
  for (const item of interactablesAt(place)) {
    const distance = Math.hypot(item.position[0] - x, item.position[2] - z);
    const reach = item.radius + (item === holding ? 0.25 : 0);
    if (distance <= reach && distance < bestDistance) {
      best = item;
      bestDistance = distance;
    }
  }
  return best;
}
