import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLIPS, isGallery, OFFICE, worksOf } from "@/data/portfolio";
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
      expect(blockedAt(0, y, ROOM.back - 0.2)).toContain(`${floor.id}-wall-back`);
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
      const pieces = isGallery(floor.id) ? worksOf(floor.id) : floor.id === "media" ? CLIPS : [];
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
        expect(spot.x - SCREEN.panelWidth / 2).toBeGreaterThanOrEqual(ROOM.west);
        expect(spot.x + SCREEN.panelWidth / 2).toBeLessThanOrEqual(ROOM.east);
        for (const other of floor.exhibits.slice(index + 1)) {
          if (other.face !== spot.face || other.z !== spot.z) continue;
          expect(Math.abs(other.x - spot.x)).toBeGreaterThanOrEqual(SCREEN.panelWidth);
        }
      });
      expect(SCREEN.centre + SCREEN.panelHeight / 2).toBeLessThan(floor.ceiling);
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
      // And both doorways look straight at them.
      for (const z of HQ.lifts.centersZ) {
        expect(z, floor.id).toBeLessThan(north);
        expect(z, floor.id).toBeGreaterThan(south);
      }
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
      expect(withinReach(item.place, x, z)?.id).toBe(item.id);
    }
  });

  it("offer a lift in every cabin of every stop, the desk, its phone and the four sentences on the ground", () => {
    for (const place of PLACES) {
      expect(interactablesAt(place).filter((item) => item.kind === "lift")).toHaveLength(CABINS);
    }
    expect(
      interactablesAt("ground")
        .map((item) => item.kind)
        .sort(),
    ).toEqual(["lift", "lift", "memorial", "memorial", "memorial", "memorial", "reception", "social"]);
    // The memorial's own, and one for each sentence on the other walls.
    expect(
      interactablesAt("ground")
        .filter((item) => item.kind === "memorial")
        .map((item) => item.slug ?? "jobs")
        .sort(),
    ).toEqual(["huang", "jobs", "ng", "turing"]);
    expect(interactablesAt("office").some((item) => item.kind === "contact")).toBe(true);
    expect(interactablesAt("media").filter((item) => item.kind === "clip")).toHaveLength(CLIPS.length);
    for (const floor of ["projects", "sketches", "lab"] as const) {
      expect(
        interactablesAt(floor)
          .filter((item) => item.kind === "exhibit")
          .map((item) => item.slug),
      ).toEqual(worksOf(floor).map((work) => work.slug));
    }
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

  it("opens a panel for everything but a film, which it plays and stops", () => {
    const interaction = useInteraction.getState;
    interaction().reset();
    const desk = interactablesAt("ground").find((item) => item.kind === "reception")!;
    interaction().use(desk);
    expect(interaction().panel).toBe(desk);
    interaction().close();
    expect(interaction().panel).toBeNull();

    const [first, second] = interactablesAt("media").filter((item) => item.kind === "clip");
    interaction().use(first!);
    expect(interaction().panel).toBeNull();
    expect(interaction().film).toBe(first!.slug);
    interaction().use(second!);
    expect(interaction().film).toBe(second!.slug);
    interaction().use(second!);
    expect(interaction().film).toBeNull();
    interaction().reset();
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
        expect(say("Samili", "")).toContain("Samili");
        expect(say("Samili", "")).not.toMatch(/undefined|,\s*[.!]|\s{2}/);
        expect(say("Samili", "Ana")).toContain("Ana");
        expect(say("Samili", "Ana")).toContain("Samili");
        // The name is an addition to the sentence, not another sentence.
        expect(say("Samili", "Ana").length).toBeGreaterThan(say("Samili", "").length);
      }
      expect(contact.message("")).toContain("Rick");
      expect(contact.message("")).not.toMatch(/undefined|\s{2}/);
      expect(contact.message("Ana")).toContain("Ana");
    }
  });
});
