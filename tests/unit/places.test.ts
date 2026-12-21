import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLIPS, FOYER, isGallery, OFFICE, worksOf } from "@/data/portfolio";
import { INTERACTABLES, interactablesAt, withinReach } from "@/game/interaction/interactables";
import { exteriorColliders, floorColliders, liftDoorCollider, overlapsBody } from "@/game/physics/colliders";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import floorManifest from "@/game/world/floors/manifest.json";
import { HQ } from "@/game/world/layout";
import { SENTENCE_PLACES, SENTENCES, type SentenceId } from "@/game/world/lobby/sentences";
import {
  cabinAt,
  cabinSpot,
  CABINS,
  doorSpot,
  FLOOR_IDS,
  floorLevel,
  FLOORS,
  levelNumber,
  placeAt,
  PLACES,
  ROOM,
  SCREEN,
} from "@/game/world/places";
import { zoneAt } from "@/game/world/zones";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { useInteraction } from "@/store/interaction";
import { useWorld } from "@/store/world";

const { radius, height } = CHARACTER_CAPSULE;
const everything = [...exteriorColliders(), ...floorColliders()];
const blockedAt = (x: number, y: number, z: number) =>
  everything.filter((collider) => overlapsBody(collider, x, y, z, radius, height)).map((collider) => collider.id);

describe("the stops of the lifts", () => {
  it("are the lobby and five floors, numbered from the bottom, each a storey of its own", () => {
    expect(PLACES).toEqual(["ground", ...FLOOR_IDS]);
    expect(FLOORS.map((floor) => floor.level)).toEqual([1, 2, 3, 4, 5]);
    expect(levelNumber("ground")).toBe(0);
    for (let i = 1; i < FLOORS.length; i += 1) {
      // Far enough apart that nothing of one is ever inside another.
      expect(FLOORS[i]!.y - FLOORS[i - 1]!.y).toBeGreaterThan(FLOORS[i - 1]!.ceiling + 2);
    }
    // And all of them well clear of the building below.
    expect(FLOORS[0]!.y).toBeGreaterThan(HQ.facade.top + 10);
  });

  it("know which place a height belongs to", () => {
    expect(placeAt(HQ.podium.height)).toBe("ground");
    expect(placeAt(HQ.reception.ceiling)).toBe("ground");
    for (const floor of FLOORS) {
      expect(placeAt(floor.y)).toBe(floor.id);
      expect(placeAt(floor.y + 1.7)).toBe(floor.id);
      expect(floorLevel(floor.id)).toBe(floor.y);
    }
  });

  it("keep the cabins in the same place of the plan at every stop", () => {
    expect(CABINS).toBe(HQ.lifts.centersZ.length);
    for (let cabin = 0; cabin < CABINS; cabin += 1) {
      const [gx, , gz] = cabinSpot("ground", cabin);
      expect(cabinAt(gx, gz)).toBe(cabin);
      for (const place of PLACES) {
        const [x, y, z] = cabinSpot(place, cabin);
        expect([x, z]).toEqual([gx, gz]);
        expect(y).toBe(floorLevel(place));
        expect(zoneAt(x, z, y)).toBe("lift");
        // A body stands there, and can walk out of the door when it is open.
        expect(blockedAt(x, y, z)).toEqual([]);
        const [dx, , dz] = doorSpot(place, cabin);
        expect(blockedAt(dx - 1, y, dz)).toEqual([]);
      }
    }
    // The room side of the wall is not a cabin.
    expect(cabinAt(HQ.lifts.wallX - 1, HQ.lifts.centersZ[0]!)).toBe(-1);
  });

  it("name the zone of a floor after the floor", () => {
    for (const floor of FLOORS) expect(zoneAt(0, -8, floor.y)).toBe(floor.id);
    expect(zoneAt(0, -8)).toBe("reception");
    expect(zoneAt(0, -8, HQ.podium.height)).toBe("reception");
  });
});

describe("floor colliders", () => {
  it("have unique ids and positive sizes, with the exterior's", () => {
    const ids = everything.map((collider) => collider.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const collider of everything) for (const half of collider.halfExtents) expect(half).toBeGreaterThan(0);
  });

  it("make every floor a closed room one can stand in", () => {
    for (const floor of FLOORS) {
      const { y } = floor;
      const middle = (ROOM.back + ROOM.front) / 2;
      // Free in the two aisles, blocked past every wall.
      expect(blockedAt(8, y, -3), floor.id).toEqual([]);
      expect(blockedAt(8, y, -15), floor.id).toEqual([]);
      expect(blockedAt(ROOM.west - 0.2, y, middle)).toContain(`${floor.id}-wall-west`);
      // The Lab's back is the rock of the passage to Project Genesis there (floors/lab/plan.ts, GENESIS): closed all the same.
      const back = blockedAt(0, y, ROOM.back - 0.2);
      if (floor.cavern) expect(back.some((id) => id === `${floor.id}-wall-back` || id.startsWith(`${floor.id}-genesis-`)), floor.id).toBe(true);
      else expect(back).toContain(`${floor.id}-wall-back`);
      expect(blockedAt(0, y, ROOM.front + 0.2)).toContain(`${floor.id}-wall-front`);
      // Between the two doorways the lift wall is solid.
      const between = (HQ.lifts.centersZ[0]! + HQ.lifts.centersZ[1]!) / 2;
      expect(blockedAt(ROOM.east + 0.1, y, between).length).toBeGreaterThan(0);
      // Something to stand on, and a ceiling the camera stops at.
      const slab = everything.find((collider) => collider.id === `${floor.id}-slab`)!;
      expect(slab.center[1] + slab.halfExtents[1]).toBeCloseTo(y, 6);
      const ceiling = everything.find((collider) => collider.id === `${floor.id}-ceiling`)!;
      expect(ceiling.center[1] - ceiling.halfExtents[1]).toBeCloseTo(y + floor.ceiling, 6);
      for (const block of floor.blocks) {
        expect(blockedAt((block.x0 + block.x1) / 2, y, (block.z0 + block.z1) / 2)).toContain(`${floor.id}-${block.id}`);
      }
    }
  });

  it("let the camera see out of the office's window and nowhere else", () => {
    for (const floor of FLOORS) {
      const front = everything.find((collider) => collider.id === `${floor.id}-wall-front`)!;
      expect(front.kind).toBe(floor.window ? "glass" : "solid");
    }
    expect(FLOORS.filter((floor) => floor.window).map((floor) => floor.id)).toEqual(["office"]);
  });

  it("give each doorway of the lifts a door that fills it", () => {
    const { lifts } = HQ;
    for (let cabin = 0; cabin < CABINS; cabin += 1) {
      const door = liftDoorCollider(cabin);
      expect(door.center[2]).toBe(lifts.centersZ[cabin]);
      expect(door.halfExtents[2] * 2).toBeCloseTo(lifts.doorWidth, 6);
      expect(door.halfExtents[1] * 2).toBeCloseTo(lifts.doorHeight, 6);
      expect(door.center[0] - door.halfExtents[0]).toBeGreaterThan(lifts.wallX);
      expect(door.center[0] + door.halfExtents[0]).toBeLessThan(lifts.wallX + lifts.wall);
    }
  });
});

describe("what the floors show", () => {
  it("has a piece for every screen and a screen for every piece", () => {
    for (const floor of FLOORS) {
      // The cinema's foyer hangs a poster for some of its films: the rest are chosen in the bar.
      // The Lab hangs none: its experiments are shown one at a time on its gallery's long panel.
      const pieces = floor.cavern ? [] : isGallery(floor.id) ? worksOf(floor.id) : floor.id === "media" ? FOYER : [];
      expect(floor.exhibits.length, floor.id).toBe(pieces.length);
    }
  });

  it("only points at pictures and films that are in the site", () => {
    const files = [
      ...(["projects", "sketches", "lab"] as const).flatMap((floor) => worksOf(floor).map((work) => work.image)),
      ...CLIPS.flatMap((clip) => [clip.image, clip.video]),
      OFFICE.avatar,
    ];
    for (const file of files) {
      expect(file, "a piece without its picture").toBeTruthy();
      expect(existsSync(path.join("public", file!)), file!).toBe(true);
    }
  });

  it("keeps every screen on a wall of its room, clear of its neighbours", () => {
    for (const floor of FLOORS) {
      floor.exhibits.forEach((spot, index) => {
        // A screen runs along x on a wall that looks along z, and along z on one that looks along x.
        const alongX = spot.face.endsWith("z");
        const [at, lo, hi] = alongX ? [spot.x, ROOM.west, ROOM.east] : [spot.z, ROOM.back, ROOM.front];
        expect(at - floor.screen.panelWidth / 2, floor.id).toBeGreaterThanOrEqual(lo);
        expect(at + floor.screen.panelWidth / 2, floor.id).toBeLessThanOrEqual(hi);
        for (const other of floor.exhibits.slice(index + 1)) {
          if (other.face !== spot.face || (alongX ? other.z !== spot.z : other.x !== spot.x)) continue;
          expect(Math.abs((alongX ? other.x : other.z) - at)).toBeGreaterThanOrEqual(floor.screen.panelWidth);
        }
      });
      expect(floor.screen.centre + floor.screen.panelHeight / 2).toBeLessThan(floor.ceiling);
      if (floor.bigScreen) {
        // The cinema's posters are upright, as its films are: nine wide to sixteen tall.
        expect(floor.screen.width / floor.screen.height, floor.id).toBeCloseTo(9 / 16, 6);
        continue;
      }
      // A floor's own screens are the building's, smaller: the same shape, on the same line —
      // but in the Lab (a cavern), lower: its screens were terminals at eye level (it hangs none now).
      expect(floor.screen.width / floor.screen.height).toBeCloseTo(SCREEN.width / SCREEN.height, 6);
      if (floor.id === "lab") expect(floor.screen.centre).toBeLessThan(SCREEN.centre);
      else expect(floor.screen.centre).toBe(SCREEN.centre);
      expect(floor.screen.width).toBeLessThanOrEqual(SCREEN.width);
    }
  });

  it("writes each floor's name where the lifts' doorways show it, clear of what stands in the room", () => {
    for (const floor of FLOORS) {
      const mural = floor.mural;
      if (!mural) continue;
      const half = (mural.text ?? mural.width) / 2;
      // The words never spill past the wash of light baked for them.
      expect(half, floor.id).toBeLessThanOrEqual(mural.width / 2);
      const [north, south] = [mural.z + half, mural.z - half];
      // A pylon stands between the lifts and the wall: its row is not in front of the words.
      for (const pylon of floor.pylons) {
        const clear = pylon.z - pylon.thickness / 2 > north || pylon.z + pylon.thickness / 2 < south;
        expect(clear, `${floor.id} ${pylon.id}`).toBe(true);
      }
      // And both doorways look straight at them — except where something hangs on the room's
      // middle line (the Research Lab's core): there the words are beside it, clear of it, and
      // one doorway looks straight at them.
      const facing = HQ.lifts.centersZ.filter((z) => z < north && z > south);
      if (floor.core?.hung) {
        expect(facing.length, floor.id).toBeGreaterThanOrEqual(1);
        const frame = floor.core.radius * 1.16;
        expect(north < floor.core.z - frame || south > floor.core.z + frame, floor.id).toBe(true);
      } else expect(facing, floor.id).toEqual([...HQ.lifts.centersZ]);
    }
  });

  it("was baked: the manifest has a room for every floor", () => {
    expect(Object.keys(floorManifest.floors).sort()).toEqual([...FLOOR_IDS].sort());
    for (const floor of FLOORS) expect(floorManifest.floors[floor.id].level).toBe(floor.y);
  });
});

describe("things within reach", () => {
  it("have unique ids, and a spot a body can actually stand on", () => {
    const ids = INTERACTABLES.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of INTERACTABLES) {
      const [x, y, z] = item.position;
      expect(y, item.id).toBe(floorLevel(item.place));
      expect(blockedAt(x, y, z), item.id).toEqual([]);
      // Something with no reach of its own is opened from somewhere else (the Lab's technologies, from where its modules are joined).
      if (item.radius > 0) expect(withinReach(item.place, x, z)?.id).toBe(item.id);
    }
  });

  it("offer a lift in every cabin of every stop, the desk and the four sentences on the ground", () => {
    for (const place of PLACES) {
      expect(interactablesAt(place).filter((item) => item.kind === "lift")).toHaveLength(CABINS);
    }
    expect(
      interactablesAt("ground")
        .map((item) => item.kind)
        .sort(),
    ).toEqual(["lift", "lift", "memorial", "memorial", "memorial", "memorial", "reception"]);
    // The memorial's own, and one for each sentence on the other walls.
    expect(
      interactablesAt("ground")
        .filter((item) => item.kind === "memorial")
        .map((item) => item.slug ?? "jobs")
        .sort(),
    ).toEqual(["huang", "jobs", "ng", "turing"]);
    expect(interactablesAt("office").some((item) => item.kind === "contact")).toBe(true);
    expect(interactablesAt("media").filter((item) => item.kind === "clip")).toHaveLength(FOYER.length);
    for (const floor of ["projects", "sketches"] as const) {
      expect(
        interactablesAt(floor)
          .filter((item) => item.kind === "exhibit")
          .map((item) => item.slug),
      ).toEqual(worksOf(floor).map((work) => work.slug));
    }
    // The Lab's six are one thing, its gallery, stood at from anywhere along its bench.
    expect(interactablesAt("lab").filter((item) => item.kind === "exhibit")).toHaveLength(0);
    expect(interactablesAt("lab").some((item) => item.id === "showcase:lab")).toBe(true);
  });

  it("offer nothing out in the room, and hold on a little to what was within reach", () => {
    expect(withinReach("ground", 0, -5)).toBeNull();
    expect(withinReach("projects", 8, -8.5)).toBeNull();
    const first = interactablesAt("projects").find((item) => item.kind === "exhibit")!;
    const [x, , z] = first.position;
    // On the very edge: not offered to somebody arriving, kept for somebody leaving.
    expect(withinReach("projects", x + first.radius + 0.1, z)).toBeNull();
    expect(withinReach("projects", x + first.radius + 0.1, z, first)).toBe(first);
    // Another floor's things are not this floor's.
    expect(withinReach("lab", x, z)?.id).not.toBe(first.id);
  });
});

describe("the ride, as the stores tell it", () => {
  it("goes from where the visitor is to where they asked, once, and ends there or back", () => {
    const world = useWorld.getState;
    world().resetPlace();
    world().requestTravel("ground", 0);
    expect(world().travel).toBeNull();

    world().requestTravel("lab", 1);
    expect(world().travel).toMatchObject({ from: "ground", to: "lab", cabin: 1, progress: 0 });
    world().requestTravel("office", 0);
    expect(world().travel?.to).toBe("lab");
    world().reportTravel(0.5);
    expect(world().travel?.progress).toBe(0.5);
    world().endTravel(true);
    expect(world().place).toBe("lab");
    expect(world().travel).toBeNull();
    expect(world().travelFailed).toBe(false);

    world().requestTravel("office", 1);
    world().endTravel(false);
    expect(world().place).toBe("lab");
    expect(world().travelFailed).toBe(true);

    // A ride that failed after the floor it left was let go ends in the lobby instead.
    world().requestTravel("office", 1);
    world().endTravel(false, "ground");
    expect(world().place).toBe("ground");
    expect(world().travelFailed).toBe(true);
    world().requestTravel("lab", 1);
    world().endTravel(true, "ground");
    expect(world().place).toBe("lab");
    world().requestTravel("ground", 1);
    expect(world().travelFailed).toBe(false);
    world().resetPlace();
    expect(world().place).toBe("ground");
  });

  it("opens a panel for everything; in the cinema, sitting down puts a film on and getting up ends it", () => {
    const interaction = useInteraction.getState;
    interaction().reset();
    const desk = interactablesAt("ground").find((item) => item.kind === "reception")!;
    interaction().use(desk);
    expect(interaction().panel).toBe(desk);
    expect(interaction().film).toBeNull();
    interaction().close();
    expect(interaction().panel).toBeNull();

    // A poster: its own film.
    const [first, second] = interactablesAt("media").filter((item) => item.kind === "clip");
    interaction().use(second!);
    expect(interaction().panel).toBe(second);
    expect(interaction().film).toBe(second!.slug);
    // The programme goes on, and round again at its ends; held, it is let go by a change of film.
    const at = CLIPS.findIndex((clip) => clip.slug === second!.slug);
    interaction().setPaused(true);
    interaction().nextFilm(1);
    expect(interaction().film).toBe(CLIPS[at + 1]!.slug);
    expect(interaction().paused).toBe(false);
    interaction().nextFilm(-(at + 2));
    expect(interaction().film).toBe(CLIPS[CLIPS.length - 1]!.slug);
    interaction().nextFilm(1);
    expect(interaction().film).toBe(CLIPS[0]!.slug);
    // The first poster is the Content Wall's first film.
    expect(first!.slug).toBe(FOYER[0]!.slug);
    // Any film of the programme can be chosen by name; a name that is not one changes nothing.
    interaction().chooseFilm(CLIPS[CLIPS.length - 2]!.slug);
    expect(interaction().film).toBe(CLIPS[CLIPS.length - 2]!.slug);
    interaction().chooseFilm("nothing");
    expect(interaction().film).toBe(CLIPS[CLIPS.length - 2]!.slug);
    interaction().close();
    expect(interaction().panel).toBeNull();
    expect(interaction().film).toBeNull();

    // The seats: the programme from its first film.
    const seats = interactablesAt("media").find((item) => item.kind === "cinema")!;
    interaction().use(seats);
    expect(interaction().panel).toBe(seats);
    expect(interaction().film).toBe(CLIPS[0]!.slug);
    interaction().reset();
    expect(interaction().film).toBeNull();
  });
});

describe("the words of the floors", () => {
  it("exist for every floor and every kind of thing, in the three languages", () => {
    for (const locale of LOCALES) {
      const words = DICTIONARIES[locale];
      for (const floor of FLOORS) {
        expect(words.floors[floor.id].name.length).toBeGreaterThan(2);
        expect(words.floors[floor.id].line.length).toBeGreaterThan(10);
        expect(words.zones[floor.id]).toBe(words.floors[floor.id].name);
      }
      for (const item of INTERACTABLES) expect(words.interact.prompts[item.kind].length).toBeGreaterThan(3);
      expect(words.lift.level("03")).toContain("03");
      // The memorial is a real sentence with its source; only a translation carries the original.
      expect(words.memorial.author).toBe("Steve Jobs");
      expect(words.memorial.source).toContain("1995");
      expect(words.memorial.original === null).toBe(locale === "en");
    }
    expect(DICTIONARIES.pt.memorial.original).toBe(DICTIONARIES.en.memorial.quote);
    expect(DICTIONARIES.es.memorial.original).toBe(DICTIONARIES.en.memorial.quote);
  });

  it("carries three more sentences, each real: who said it, where, when, and what was actually said", () => {
    const years: Record<SentenceId, string> = { turing: "1950", ng: "2017", huang: "2025" };
    for (const locale of LOCALES) {
      const { sentences } = DICTIONARIES[locale];
      for (const id of SENTENCES) {
        const words = sentences[id];
        expect(words.quote.length, `${locale} ${id}`).toBeGreaterThan(40);
        expect(words.source, `${locale} ${id}`).toContain(years[id]);
        expect(words.note.length, `${locale} ${id}`).toBeGreaterThan(60);
        // Only a translation carries the original, and the original is the English sentence.
        expect(words.original === null, `${locale} ${id}`).toBe(locale === "en");
        if (words.original) expect(words.original).toBe(DICTIONARIES.en.sentences[id].quote);
        // A name is the same in every language.
        expect(words.author).toBe(DICTIONARIES.en.sentences[id].author);
      }
    }
    expect(SENTENCES.map((id) => DICTIONARIES.en.sentences[id].author)).toEqual(["Alan Turing", "Andrew Ng", "Jensen Huang"]);
    // As published: the closing line of Turing's paper, Stanford's text of Ng's talk, Huang at Milken.
    expect(DICTIONARIES.en.sentences.turing.quote).toBe(
      "We can only see a short distance ahead, but we can see plenty there that needs to be done.",
    );
    expect(DICTIONARIES.en.sentences.ng.quote).toMatch(/^Just as electricity transformed almost everything 100 years ago, .* in the next several years\.$/);
    expect(DICTIONARIES.en.sentences.huang.quote).toMatch(/lose your job to someone who uses AI\.$/);
  });

  it("writes them on walls of the lobby, where somebody can stand in front of them", () => {
    const { podium, reception, lobbyMark, lifts, memorial } = HQ;
    const H = podium.height;
    const lobby = exteriorColliders();
    for (const id of SENTENCES) {
      const place = SENTENCE_PLACES[id];
      const [x, y, z] = place.centre;
      // Inside the room, clear of its floor and of its ceiling.
      expect(y - place.height / 2, id).toBeGreaterThan(H + 1.9);
      expect(y + place.height / 2, id).toBeLessThan(reception.ceiling - 0.5);
      // One stands on the lobby's floor to read it, in nothing solid, and within reach of it.
      const [sx, sy, sz] = place.stand;
      expect(sy).toBe(H);
      expect(zoneAt(sx, sz, sy), id).toBe("reception");
      const { radius, height } = CHARACTER_CAPSULE;
      expect(lobby.filter((collider) => overlapsBody(collider, sx, sy, sz, radius, height)).map((collider) => collider.id), id).toEqual([]);
      expect(withinReach("ground", sx, sz)?.slug, id).toBe(id);
      if (place.turn === 0) {
        // On the back wall, beside the panel with the monogram and not behind it.
        expect(z).toBeCloseTo(reception.backZ, 1);
        expect(Math.abs(x) - place.width / 2, id).toBeGreaterThan(lobbyMark.halfWidth + 0.3);
        expect(Math.abs(x) + place.width / 2, id).toBeLessThan(reception.halfWidth - 0.3);
        expect(place.on).toBe("pale");
      } else {
        // On the band of dark stone over the lifts: above the doors and the strip over them,
        // under the band's top, and no longer than the band.
        expect(x).toBeCloseTo(lifts.wallX - 0.09, 1);
        expect(y - place.height / 2).toBeGreaterThan(H + lifts.doorHeight + 0.8);
        expect(y + place.height / 2).toBeLessThan(reception.liftCladTop - 0.1);
        expect(place.width).toBeLessThan(lifts.cladNearZ - lifts.cladFarZ - 0.6);
        expect(place.on).toBe("dark");
      }
    }
    // The two dark masses face each other, each with its sentence: the band's is at the memorial's height.
    expect(SENTENCE_PLACES.huang.centre[1] + SENTENCE_PLACES.huang.height / 2).toBeLessThan(memorial.top);
    // Standing at the desk, in a cabin's doorway or in front of the memorial, it is those that are offered.
    expect(withinReach("ground", 0, reception.desk.frontZ + 1.1)?.kind).toBe("reception");
    expect(withinReach("ground", -reception.halfWidth + 4.86, -8.55)?.id).toBe("memorial");
    for (const z of lifts.centersZ) expect(withinReach("ground", lifts.wallX - 2.2, z)).toBeNull();
  });

  it("has the receptionist say her name, and the visitor's when they gave one, in the three languages", () => {
    for (const locale of LOCALES) {
      const { reception, contact } = DICTIONARIES[locale];
      for (const say of [reception.greeting, reception.hello]) {
        expect(say("Stephany", "")).toContain("Stephany");
        expect(say("Stephany", "")).not.toMatch(/undefined|,\s*[.!]|\s{2}/);
        expect(say("Stephany", "Ana")).toContain("Ana");
        expect(say("Stephany", "Ana")).toContain("Stephany");
        // The name is an addition to the sentence, not another sentence.
        expect(say("Stephany", "Ana").length).toBeGreaterThan(say("Stephany", "").length);
      }
      expect(contact.message("")).toContain("Rick");
      // Her question and its two answers, and the headings over Rick's words for whoever is in a hurry.
      for (const words of [reception.ask, reception.tour, reception.hurry, reception.hurryLead, reception.channels, ...Object.values(reception.topics)]) {
        expect(words.trim().length).toBeGreaterThan(3);
      }
      expect(reception.hello("Stephany", "")).toContain(reception.ask);
      expect(contact.message("")).not.toMatch(/undefined|\s{2}/);
      expect(contact.message("Ana")).toContain("Ana");
    }
  });
});
