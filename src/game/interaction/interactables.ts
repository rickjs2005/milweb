import { CLIPS, FILM_SECTIONS, isGallery, worksOf } from "@/data/portfolio";
import type { BenchId } from "@/data/atelier";
import { atelierLink } from "@/game/world/floors/atelier/link";
import { HQ, type Vec3 } from "@/game/world/layout";
import { CALL, INVITE, MODEL, POST } from "@/game/world/lobby/plan";
import { GALLERY, GENESIS } from "@/game/world/floors/lab/plan";
import { BENCH_SPECS, benchReach, benchStand, collection, onWall, pageTab, STANDS, wallStand } from "@/game/world/floors/atelier/plan";
import { ARCHIVE, ARCHIVE_TABS, SET_STANDS, SKILL_BOARD, STRIP, STRIP_AREA, STUDIO } from "@/game/world/floors/studio/plan";
import { cabinSpot, CABINS, faceVector, FLOORS, floorLevel, PLACES, ROOM, socialAt, type PlaceId } from "@/game/world/places";

/**
 * Everything in the building a visitor can do something with, as points on its plan. The
 * visitor is offered the nearest one within reach (one at a time), and the interface says what
 * pressing the key will do there.
 *
 *   lift        inside a cabin: choose a floor
 *   reception   by whoever receives in the lobby, looking at her: talk to her. She walks about: where she is now is
 *               given each frame (WorldDirector); the list here keeps her post
 *   model       at the miniature of the building, looking at it: its floors, one of them to be chosen
 *   call        at the panel between the two lifts: call one, for the floor that is chosen or for one chosen there
 *   memorial    by the slab of the waiting area: the sentences the lobby keeps, and where each comes from
 *   journal     at the reading table: the studio's notebook, open on it (how this building was drawn, and the sentences)
 *   exhibit     in front of a screen: the piece of work it shows (in the atelier, a sketch's own
 *               sheet of record, opened from its notebook: "see the study")
 *   clip        a film of the media floor chosen somewhere (the archive's gallery, the strip): sit
 *               down at the desk and watch it on the big screen (never within reach by itself)
 *   cinema      the same, for the programme: where Andre takes whoever asks to watch
 *   walk        anywhere on the media floor's strip: go through the film with one's feet (no panel:
 *               WorldDirector), and, while doing it, watch it from the moment one is at
 *   compare     by the empty chair of the media floor's desk: sit down and compare cuts on its monitor
 *   set         by the glass of the media floor's set, or behind its camera: go before it, and see how
 *               things are really made here (the making-of films)
 *   contact     at the desk of the office: talk to Rick
 *   lounge      by the armchairs of the office's lounge: sit down with Rick and ask
 *   quote       at the counter of the Projects floor: ask for a quote, and see how a project goes
 *   tech        by the core of the Lab: every technology the building's pieces were made with
 *   social      by one of the tokens over the office's table of networks, each the logo of one
 *               of Rick's: open it, in another tab
 *   category    along the media floor's archive: the category of film in front of the visitor, its
 *               gallery and a player; at the archive's end ("all"), every film of the room
 *   skill       by the board of the skill the films are made with, on the media floor
 *   projects    from the menu, anywhere: the index of every project of the Projects floor (no
 *               place in the building is this; it is never within reach)
 *   aquarium    by the long glass of the office's reef tank: look into it (the camera goes down
 *               to the water, the character steps out of the picture, the fish come to see)
 *   showcase    at the bench of the Lab's gallery of experiments: look at them on its long panel
 *               (the camera steps back to it, square on), choose among the six, open one's sheet
 *   neural      at the command post of the Lab's pit, where the copper ends, looking at it: look into
 *               the Neural Core — turn it, choose what it is, find the six projects in it, or go on
 *               to the black hole. In the cavern this is what the stand is for: the technologies
 *               are opened by somebody of the floor, and are never within reach by themselves
 *   hole        the exercise at the same post: make a black hole with one line of Python (the camera
 *               goes out over the hall, behind the post). Gone to from the core, by somebody of the
 *               floor or from the gallery; never within reach by itself
 *   genesisDoor in front of the shut door of the Lab's Genesis room, looking at it: asks for it to
 *               open (no panel: the door is let open, and the visitor walks in — lab/genesisDoor.ts)
 *   genesis     at the reading stand in the Lab's Genesis room: what the concept is (the camera
 *               steps back to the chamber, the character steps out of the picture). A concept
 *               being planned: the sheet says so, and nothing in it runs
 *   macaw       at the atelier's drawing table (the sketch room): the macaw over it is given life
 *               — a drag, a swipe or the arrows take it from the drawing to the feathers
 *   draft       before a sheet of one of the atelier's four benches (Rick's brief of 21 Dec 2026,
 *               "Os projetos do ateliê"): the sketch's notebook, opened on its bench — its drawing,
 *               its question, its real picture under a sheet of tracing paper, and what can be done
 *   book        the coffee farm's book (Império do Café) looked into from close: opened from its
 *               sketch's notebook, never within reach by itself
 *   wave        at the atelier's bench of experiments: a row of wooden balls to set going
 *   city        the paper city (Pânico de Estado), a map that rises into blocks: opened from its
 *               sketch's notebook, never within reach by itself
 *   leaf        at the end of an atelier bench's rail, only on a bench with more sketches than slots:
 *               turns its sheets to their next page (no panel: the page turns, and the visitor is free)
 *   sketchIndex at the lectern by the lifts, by the notebook under the macaw, and from the menu
 *               anywhere: every sketch by its title, a tab for each bench
 *   stage       before the stage of the Projects floor: open the work that stands on it (WorldDirector)
 *   inspect     at the bench of the Projects floor: take the stage's work apart — its screens on each device,
 *               its layers
 *   duet        the two pages of Kavita side by side on the same bench: asked for from either of them, from
 *               Sofia or from Caio (never within reach by itself)
 *   dossier     a work's whole sheet, opened over the stage (never within reach by itself)
 *   projects    the archive of every work, searched and filtered: at its board by the lifts, and from the menu
 *   guide       by one of the people of a floor nobody receives on — its director (Sofia, Andre,
 *               Leon, Maya) or its specialist (Caio, Lara, Iara, Theo): talk to them, and be taken
 *               to what their floor has. They walk about: where they are now is given each frame
 *               (game/staff/reach.ts), and the list here keeps the director's place by the lifts,
 *               where a visit to them leads.
 */
export type InteractionKind =
  | "lift"
  | "reception"
  | "model"
  | "call"
  | "memorial"
  | "journal"
  | "exhibit"
  | "clip"
  | "cinema"
  | "walk"
  | "compare"
  | "set"
  | "contact"
  | "lounge"
  | "quote"
  | "tech"
  | "social"
  | "category"
  | "skill"
  | "projects"
  | "stage"
  | "dossier"
  | "inspect"
  | "duet"
  | "aquarium"
  | "showcase"
  | "neural"
  | "hole"
  | "genesis"
  | "genesisDoor"
  | "macaw"
  | "draft"
  | "leaf"
  | "book"
  | "wave"
  | "city"
  | "sketchIndex"
  | "guide";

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
  /** Where on the plan the thing itself is (x, z): a visitor taken to it is stood facing it. */
  readonly looks?: readonly [number, number];
  /** A stretch of the floor all of which is within reach (the media floor's strip): somebody on it is this near it, whatever else is. */
  readonly area?: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly near: number };
  /** A sheet of an atelier's bench that has more than one page of them: which page it is on (it is within reach while that page is shown). */
  readonly page?: { readonly bench: BenchId; readonly page: number };
}

/** Before the end of the lobby's slab that has the sentence on it: from there it is read, and its notebook asked for. */
export const MEMORIAL_STAND = { x: -11.7, z: -6.75 } as const;
/** How far in front of a screen one stands to look at it. */
const VIEWING_DISTANCE = 1.6;
/** How far in front of a guide one stands to talk to them, and how near that is near enough. */
export const GUIDE_STAND = 1.3;
export const GUIDE_REACH = 1.5;

function build(): Interactable[] {
  const { podium, reception } = HQ;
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
    position: [POST.x, H, POST.z],
    radius: INVITE.near,
    index: 0,
  });
  list.push({
    id: "model",
    place: "ground",
    kind: "model",
    // From in front of it and from either side.
    position: [MODEL.x1 + 0.7, H, MODEL.origin.z],
    radius: 2.6,
    index: 0,
    looks: [MODEL.origin.x, MODEL.origin.z],
  });
  list.push({ id: "call", place: "ground", kind: "call", position: [CALL.stand.x, H, CALL.stand.z], radius: 1.15, index: 0, looks: [CALL.x, CALL.z] });
  // At the near end of the slab, between the miniature and the back of the sofa: out of the way of both.
  // Between the sofa under the slab and the table; and round the table, whichever side one comes to it from.
  const { table, reading: { book, stand } } = reception.decor;
  list.push({ id: "memorial", place: "ground", kind: "memorial", position: [MEMORIAL_STAND.x, H, MEMORIAL_STAND.z], radius: 1.1, index: 0 });
  list.push({ id: "journal", place: "ground", kind: "journal", position: [stand.x, H, stand.z], radius: 1, index: 0, looks: [book.x, book.z], area: { x0: table.x0 - 0.8, x1: table.x1 + 1.1, z0: table.z0 - 0.8, z1: table.z1 + 0.9, near: 0.9 } });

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
    const pieces = isGallery(floor.id) ? worksOf(floor.id) : [];
    const kind: InteractionKind = "exhibit";
    floor.exhibits.forEach((spot, index) => {
      const piece = pieces[index];
      if (!piece) return;
      const [nx, nz] = faceVector(spot.face);
      list.push({
        id: `${kind}:${floor.id}:${piece.slug}`,
        place: floor.id,
        kind,
        looks: [spot.x, spot.z],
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
    // The media floor's studio: the strip, the empty chair at its desk, the archive along the left wall
    // (a stretch for each category, and all of them at its end), the set, the skill's board.
    if (floor.studio && floor.cinema) {
      const { stand, reach } = floor.cinema;
      const desk = STUDIO.desk;
      list.push({ id: "compare", place: floor.id, kind: "compare", position: [stand.x, floor.y, stand.z], radius: reach, index: 0, looks: [desk.x0, desk.monitor.z] });
      list.push({
        id: "walk",
        place: floor.id,
        kind: "walk",
        position: [STRIP.a.x + 0.2, floor.y, STRIP.a.z],
        radius: 0,
        index: 0,
        looks: [STRIP.b.x, STRIP.b.z],
        area: { ...STRIP_AREA, near: 0.6 },
      });
      const out = ROOM.front - ARCHIVE.stand.out;
      for (const tab of ARCHIVE_TABS) {
        list.push({ id: `category:${tab.category}`, place: floor.id, kind: "category", position: [tab.x, floor.y, out], looks: [tab.x, ROOM.front], radius: ARCHIVE.stand.reach, index: FILM_SECTIONS.indexOf(tab.category), slug: tab.category });
      }
      list.push({ id: "category:all", place: floor.id, kind: "category", position: [ARCHIVE.sheet.x, floor.y, out], looks: [ARCHIVE.sheet.x, ROOM.front], radius: ARCHIVE.stand.reach, index: FILM_SECTIONS.length, slug: "all" });
      SET_STANDS.forEach((spot, nth) => {
        list.push({ id: nth === 0 ? "set" : `set:${nth + 1}`, place: floor.id, kind: "set", position: [spot.x, floor.y, spot.z], looks: [STUDIO.set.stool.x, STUDIO.set.stool.z], radius: spot.reach, index: 0 });
      });
      list.push({ id: "skill", place: floor.id, kind: "skill", position: [SKILL_BOARD.x, floor.y, ROOM.back + SKILL_BOARD.stand.out], radius: SKILL_BOARD.stand.reach, index: 0, looks: [SKILL_BOARD.x, ROOM.back] });
    }
    if (floor.aquarium) {
      const { watch, reach, stand } = floor.aquarium;
      list.push({ id: `aquarium:${floor.id}`, place: floor.id, kind: "aquarium", position: [watch.x, floor.y, watch.z], radius: reach, index: 0, looks: [(stand.x0 + stand.x1) / 2, (stand.z0 + stand.z1) / 2] });
    }
    // The Lab's gallery of experiments: one thing, stood at from anywhere along its bench.
    if (floor.cavern) {
      GALLERY.stand.spots.forEach(({ x, z }, nth) => {
        list.push({
          id: nth === 0 ? `showcase:${floor.id}` : `showcase:${floor.id}:${nth + 1}`,
          place: floor.id,
          kind: "showcase",
          position: [x, floor.y, z],
          radius: GALLERY.stand.reach,
          index: 0,
          looks: [x, GALLERY.z],
        });
      });
    }
    // Project Genesis, in the room beyond the Lab's back edge: one stand, read from in front of it;
    // and its door, asked to open from the hall (only while it is shut: WorldDirector).
    if (floor.cavern) {
      const { reader, stand, door } = GENESIS;
      list.push({ id: `genesis:${floor.id}`, place: floor.id, kind: "genesis", position: [reader.x, floor.y, reader.z], radius: reader.reach, index: 0, looks: [stand.x, stand.z] });
      const middle = (door.x0 + door.x1) / 2;
      list.push({ id: `genesis-door:${floor.id}`, place: floor.id, kind: "genesisDoor", position: [middle, floor.y, GENESIS.z1 + 1.05], radius: 1.35, index: 0, looks: [middle, GENESIS.z1] });
    }
    // The sketch room as an atelier: the macaw at its table, the wave, the notebook of every sketch (at
    // the lectern by the lifts and under the macaw), and every sketch with a bench before its sheet
    // (floors/atelier/plan.ts). A bench with more sketches than slots has pages: a sheet is within
    // reach only while its page is shown (withinReach).
    if (floor.atelier) {
      const things: { id: string; kind: InteractionKind; stand: (typeof STANDS)[keyof typeof STANDS] }[] = [
        { id: `macaw:${floor.id}`, kind: "macaw", stand: STANDS.macaw },
        { id: `wave:${floor.id}`, kind: "wave", stand: STANDS.wave },
        { id: `sketchIndex:${floor.id}`, kind: "sketchIndex", stand: STANDS.index },
        { id: `sketchIndex:${floor.id}:notebook`, kind: "sketchIndex", stand: STANDS.notebook },
      ];
      for (const { id, kind, stand } of things) {
        list.push({ id, place: floor.id, kind, position: [stand.x, floor.y, stand.z], radius: stand.reach, index: 0, looks: [stand.looks.x, stand.looks.z] });
      }
      const works = worksOf("sketches");
      const shown = collection(works);
      for (const sheet of shown.sheets) {
        const spec = BENCH_SPECS[sheet.bench];
        const stand = benchStand(sheet.bench, sheet.slot);
        const wall = onWall(spec.wall, spec.slots[sheet.slot]!, 0, 0);
        list.push({
          id: `draft:${floor.id}:${sheet.slug}`,
          place: floor.id,
          kind: "draft",
          position: [stand.x, floor.y, stand.z],
          radius: benchReach(sheet.bench),
          index: works.findIndex((work) => work.slug === sheet.slug),
          slug: sheet.slug,
          looks: [wall.x, wall.z],
          ...(shown.pages[sheet.bench] > 1 ? { page: { bench: sheet.bench, page: sheet.page } } : {}),
        });
      }
      // A bench with more than one page of sheets: the tab that turns them, at the end of its rail.
      for (const spec of Object.values(BENCH_SPECS)) {
        if (shown.pages[spec.id] <= 1) continue;
        const along = pageTab(spec.id);
        const stand = wallStand(spec.id, along);
        const wall = onWall(spec.wall, along, 0, 0);
        list.push({ id: `leaf:${floor.id}:${spec.id}`, place: floor.id, kind: "leaf", position: [stand.x, floor.y, stand.z], radius: 0.7, index: 0, slug: spec.id, looks: [wall.x, wall.z] });
      }
    }
    if (floor.core) {
      const { stand, reach } = floor.core;
      // In the cavern the stand is where the Neural Core is looked into (it is what is within reach there);
      // the black hole made with a line of Python is gone to from it, or by whoever asks for it by name, and
      // the technologies are opened by somebody of the floor.
      if (floor.cavern) {
        list.push({ id: `neural:${floor.id}`, place: floor.id, kind: "neural", position: [stand.x, floor.y, stand.z], radius: reach, index: 0, looks: [floor.core.x, floor.core.z] });
        list.push({ id: `hole:${floor.id}`, place: floor.id, kind: "hole", position: [stand.x, floor.y, stand.z], radius: 0, index: 0, looks: [floor.core.x, floor.core.z] });
      }
      list.push({ id: `tech:${floor.id}`, place: floor.id, kind: "tech", position: [stand.x, floor.y, stand.z], radius: floor.cavern ? 0 : reach, index: 0, looks: [floor.core.x, floor.core.z] });
    }
    if (floor.cinema && CLIPS[0]) {
      // Sitting down to watch starts the programme at its first film. In the studio the chair is for
      // comparing cuts (above): the programme is where Andre takes whoever asks him.
      const { stand, reach } = floor.cinema;
      list.push({ id: `cinema:${floor.id}`, place: floor.id, kind: "cinema", position: [stand.x, floor.y, stand.z], radius: floor.studio ? 0 : reach, index: 0, slug: CLIPS[0].slug });
    }
    // The exhibition: its stage, its bench, and the archive's board.
    if (floor.show) {
      const { stand, panel, bench, board, sight } = floor.show;
      // The mechanism by the fin opens its work, from beside it.
      if (sight) list.push({ id: `sight:${floor.id}`, place: floor.id, kind: "stage", position: [sight.stand.x, floor.y, sight.stand.z], radius: sight.reach, index: 0, slug: sight.slug, looks: [sight.x, sight.z] });
      list.push({ id: `stage:${floor.id}`, place: floor.id, kind: "stage", position: [stand.x, floor.y, stand.z], radius: stand.reach, index: 0, looks: [panel.x, panel.z] });
      list.push({ id: `bench:${floor.id}`, place: floor.id, kind: "inspect", position: [bench.stand.x, floor.y, bench.stand.z], radius: bench.reach, index: 0, looks: [(bench.x0 + bench.x1) / 2, bench.z0] });
      list.push({ id: `archive:${floor.id}`, place: floor.id, kind: "projects", position: [board.stand.x, floor.y, board.stand.z], radius: board.reach, index: 0, looks: [board.x, board.z] });
    }
    if (floor.pitch) {
      const { stand, reach } = floor.pitch;
      const desk = floor.blocks.find((block) => block.id === "quote-desk");
      list.push({
        id: `quote:${floor.id}`,
        place: floor.id,
        kind: "quote",
        position: [stand.x, floor.y, stand.z],
        radius: reach,
        index: 0,
        ...(desk ? { looks: [(desk.x0 + desk.x1) / 2, (desk.z0 + desk.z1) / 2] as const } : {}),
      });
    }
    if (floor.guide) {
      // In front of the guide, on the side of the lifts it faces: a step from it.
      const { x, z, heading, stand } = floor.guide;
      list.push({
        id: `guide:${floor.id}`,
        place: floor.id,
        kind: "guide",
        position: stand ? [stand.x, floor.y, stand.z] : [x + Math.sin(heading) * GUIDE_STAND, floor.y, z + Math.cos(heading) * GUIDE_STAND],
        radius: GUIDE_REACH,
        index: 0,
        looks: [x, z],
      });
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
export function withinReach(
  place: PlaceId,
  x: number,
  z: number,
  holding: Interactable | null = null,
  people: readonly Interactable[] | null = null,
  /** Asked of whatever is within reach: false for what is not offered now (it is behind the visitor, say). */
  offered: (item: Interactable) => boolean = () => true,
): Interactable | null {
  let best: Interactable | null = null;
  let bestDistance = Infinity;
  // The people of a floor, where they are now, stand in for the place by the lifts.
  const consider = (item: Interactable) => {
    // A sheet on a page of its bench that is not shown is not there to be used.
    if (item.page && (atelierLink.pages[item.page.bench] ?? 0) !== item.page.page) return;
    const { area } = item;
    const held = item === holding || (holding !== null && item.id === holding.id);
    const lobby = place === "ground";
    // Left by a step and no less, so that its edge is not a place where a thing comes and goes.
    const more = held && lobby ? 0.25 : 0;
    const distance = area
      ? x >= area.x0 - more && x <= area.x1 + more && z >= area.z0 - more && z <= area.z1 + more ? area.near : Infinity
      : Math.hypot(item.position[0] - x, item.position[2] - z);
    // In the lobby three things stand within a few steps of one another: what is offered already gives way to another only when
    // that one is well within its own reach and clearly nearer, and the two never take turns where they meet.
    const reach = (area ? area.near : item.radius) + (held ? 0.25 : lobby && holding !== null && !area ? -0.18 : 0);
    const rank = distance - (held && lobby ? 0.3 : 0);
    if (distance <= reach && rank < bestDistance && offered(item)) {
      best = item;
      bestDistance = rank;
    }
  };
  for (const item of interactablesAt(place)) if (!people || (item.kind !== "guide" && item.kind !== "reception")) consider(item);
  for (const item of people ?? []) consider(item);
  return best;
}

/**
 * Which way a visitor taken to a thing is stood (a heading: 0 is +z): facing the thing, from
 * where one stands to use it; the way they were facing, for what has no place of its own.
 */
export function facingOf(item: Interactable, otherwise: number): number {
  if (!item.looks) return otherwise;
  const [x, z] = item.looks;
  const dx = x - item.position[0];
  const dz = z - item.position[2];
  return Math.hypot(dx, dz) < 1e-3 ? otherwise : Math.atan2(dx, dz);
}
