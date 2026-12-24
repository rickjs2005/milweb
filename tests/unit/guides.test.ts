import { describe, expect, it } from "vitest";
import { CHARACTERS, crewOf, GUIDE_FLOORS, GUIDES, HOST, isGuideFloor, RECEPTIONIST } from "@/data/characters";
import { worksOf } from "@/data/portfolio";
import { CHARACTER_MODEL_IDS } from "@/game/characters/contract";
import { guideWays, specialistWays } from "@/game/interaction/guideWays";
import { facingOf, GUIDE_REACH, interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody, STAFF_BODY } from "@/game/physics/colliders";
import { STAFF_BODIES } from "@/game/staff/link";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { talkView } from "@/game/staff/talkView";
import { STAFF_REACH } from "@/game/staff/reach";
import { guideView } from "@/game/world/floors/study";
import { GUIDE_NOTICING } from "@/game/world/floors/Guide";
import { HQ } from "@/game/world/layout";
import { CABINS, cabinSpot, doorSpot, faceVector, floorById, FLOORS, ROOM } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

/**
 * The guides of the departments (15 Dec 2026): Sofia, Andre, Leon and Maya, one on each floor
 * nobody receives on, where the lifts let the visitor out. Agents of AI, with names, posts and
 * looks of their own, who take the visitor to what their floor has.
 */
describe("the guides of the departments", () => {
  const kept = FLOORS.filter((floor) => floor.guide !== null);

  it("keep every floor nobody receives on, and no other", () => {
    expect(kept.map((floor) => floor.id).sort()).toEqual([...GUIDE_FLOORS].sort());
    for (const floor of FLOORS) {
      // The office has its host (Rick), the lobby its receptionist: nobody needs both.
      if (floor.host) expect(floor.guide, floor.id).toBeNull();
      expect(isGuideFloor(floor.id), floor.id).toBe(floor.guide !== null);
    }
  });

  it("are each a person of their own: a figure of their own, not a visitor's, the receptionist's or Rick's", () => {
    const models = GUIDE_FLOORS.map((floor) => GUIDES[floor].model);
    expect(new Set(models).size).toBe(models.length);
    const names = GUIDE_FLOORS.map((floor) => GUIDES[floor].name);
    expect(new Set(names).size).toBe(names.length);
    const others = new Set<string>([...CHARACTERS.map((character) => character.model), RECEPTIONIST.model, HOST.model]);
    for (const floor of GUIDE_FLOORS) {
      const guide = GUIDES[floor];
      expect(guide.floor).toBe(floor);
      expect(CHARACTER_MODEL_IDS, guide.id).toContain(guide.model);
      expect(others.has(guide.model), guide.id).toBe(false);
      expect(guide.props.length, guide.id).toBeGreaterThan(0);
      expect(guide.height).toBeGreaterThan(1.55);
      expect(guide.height).toBeLessThan(1.9);
    }
  });

  it("stand in the room, clear of everything, and nobody walks through them", () => {
    // Each has a body that follows them about (game/staff/link.ts): one for everybody of a floor.
    for (const floor of GUIDE_FLOORS) expect(crewOf(floor).length).toBeLessThanOrEqual(STAFF_BODIES);
    expect(STAFF_BODY.half * 2).toBeGreaterThan(0.4);
    const colliders = floorColliders();
    for (const floor of kept) {
      const { x, z } = floor.guide!;
      expect(x, floor.id).toBeGreaterThan(-HQ.lifts.wallX + 1);
      expect(x, floor.id).toBeLessThan(HQ.lifts.wallX - 1);
      expect(z, floor.id).toBeGreaterThan(ROOM.back + 1);
      expect(z, floor.id).toBeLessThan(ROOM.front - 1);
      const mine = colliders.filter((collider) => collider.id.startsWith(`${floor.id}-`));
      // Andre sits at the studio's desk (22 Dec 2026): what is about him is his desk and his chair; he is come to from beside it.
      const { stand } = floor.guide!;
      if (stand) {
        expect(mine.filter((collider) => overlapsBody(collider, stand.x, floor.y, stand.z, CHARACTER_CAPSULE.radius, CHARACTER_CAPSULE.height)).map((collider) => collider.id), floor.id).toEqual([]);
        expect(Math.hypot(stand.x - x, stand.z - z), floor.id).toBeLessThan(STAFF_REACH);
        continue;
      }
      const inside = mine.filter((collider) => overlapsBody(collider, x, floor.y, z, CHARACTER_CAPSULE.radius, CHARACTER_CAPSULE.height));
      expect(inside.map((collider) => collider.id), floor.id).toEqual([]);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const around = mine.filter((collider) => overlapsBody(collider, x + dx, floor.y, z + dz, CHARACTER_CAPSULE.radius, CHARACTER_CAPSULE.height));
        expect(around.map((collider) => collider.id), `${floor.id} ${dx},${dz}`).toEqual([]);
      }
    }
  });

  it("leave the way out of either lift open: they stand between the doors, not in front of one", () => {
    for (const floor of kept) {
      // The body that follows the director, where they stand when the visitor comes up.
      const { x: gx, z: gz } = floor.guide!;
      const post = [{ id: "staff", kind: "bounds" as const, center: [gx, floor.y + STAFF_BODY.height / 2, gz] as const, halfExtents: [STAFF_BODY.half, STAFF_BODY.height / 2, STAFF_BODY.half] as const }];
      for (const lane of HQ.lifts.centersZ) {
        for (let x = ROOM.east - 1; x > ROOM.east - 8; x -= 0.1) {
          expect(post.filter((collider) => overlapsBody(collider, x, floor.y, lane, 0.36, CHARACTER_CAPSULE.height)), `${floor.id} ${x.toFixed(1)}, ${lane}`).toEqual([]);
        }
      }
    }
  });

  it("greet a visitor who has stepped out of the lift, not one still in its cabin", () => {
    // The atelier's artist draws at a bench in the far corner and looks up for whoever comes to it
    // (the brief of 20 Dec 2026): nobody waits by the lifts there; the first picture is the macaw. Andre
    // says hello from his desk, his chair turned (tests/unit/studio.test.ts); Sofia, from beside her stage, in a
    // line of the exhibition's own (tests/unit/stage.test.ts).
    for (const floor of kept.filter((each) => !each.atelier && !each.studio && !each.show)) {
      const { x, z } = floor.guide!;
      for (let cabin = 0; cabin < CABINS; cabin += 1) {
        const [cx, , cz] = cabinSpot(floor.id, cabin);
        expect(Math.hypot(cx - x, cz - z), `${floor.id} cabin ${cabin}`).toBeGreaterThan(GUIDE_NOTICING.greet);
        const [dx, , dz] = doorSpot(floor.id, cabin);
        expect(Math.hypot(dx - x, dz - z), `${floor.id} door ${cabin}`).toBeLessThan(GUIDE_NOTICING.attend);
      }
    }
  });

  it("are spoken to from in front of them, and from nowhere by the lifts' doors", () => {
    for (const floor of kept) {
      const talk = interactablesAt(floor.id).find((thing) => thing.kind === "guide");
      expect(talk, floor.id).toBeDefined();
      const [x, , z] = talk!.position;
      expect(withinReach(floor.id, x, z)?.id, floor.id).toBe(talk!.id);
      for (let cabin = 0; cabin < CABINS; cabin += 1) {
        const [dx, , dz] = doorSpot(floor.id, cabin);
        expect(Math.hypot(dx - x, dz - z), `${floor.id} door ${cabin}`).toBeGreaterThan(GUIDE_REACH);
      }
      // Talking, the camera stands in the room, in front of them (in front of Andre is his desk: his chair is turned to whoever talks to him).
      if (floor.studio) {
        const at = { x: floor.guide!.x, z: floor.guide!.z };
        const seen = talkView("media", at, Math.atan2(x - at.x, z - at.z))!;
        expect(seen).not.toBeNull();
        expect(seen.position[0]).toBeLessThan(HQ.lifts.wallX - 0.3);
        expect(seen.position[0]).toBeGreaterThan(floor.guide!.x + 1.5);
        continue;
      }
      const view = guideView(floor.id)!;
      expect(view.position[0]).toBeLessThan(HQ.lifts.wallX - 0.3);
      expect(view.position[0]).toBeGreaterThan(floor.guide!.x);
    }
  });

  it("offer ways into what their floor has, each to a thing that is there", () => {
    for (const floor of GUIDE_FLOORS) {
      const ways = guideWays(floor);
      expect(ways.length, floor).toBeGreaterThanOrEqual(2);
      expect(new Set(ways.map((way) => way.id)).size).toBe(ways.length);
      const things = interactablesAt(floor);
      for (const way of ways) {
        // The index opens from where it is asked; exploring alone goes nowhere.
        if (way.kind === "index" || way.kind === "alone") continue;
        // Kavita's two pages open on the bench of the exhibition; Caio is called where he is.
        if (way.kind === "want") {
          expect(things.some((thing) => thing.kind === "inspect"), way.id).toBe(true);
          continue;
        }
        // An experiment of the Lab is shown at its gallery, chosen there: the gallery is the thing.
        const found = things.find(
          (thing) => thing.id === way.match || (thing.kind === "exhibit" && thing.slug === way.match) || (thing.kind === "showcase" && way.kind === "piece" && floor === "lab"),
        );
        expect(found, `${floor} ${way.id}`).toBeDefined();
      }
    }
    // Sofia with a client's work, and then three short ways, Caio, the archive; Andre has every category of film; Leon the core and
    // every station; Maya every concept of her room.
    const sofia = guideWays("projects");
    expect(sofia[0]).toMatchObject({ kind: "want", want: "client" });
    expect(sofia.map((way) => way.kind)).toEqual(["want", "route", "route", "route", "want", "index", "alone", "quote"]);
    expect(sofia.filter((way) => way.kind === "route").map((way) => way.match)).toContain(worksOf("projects").find((work) => work.featured)!.slug);
    expect(specialistWays("projects").map((way) => way.id)).toEqual(["page", "object", "system", "screens", "index"]);
    expect(guideWays("media").filter((way) => way.kind === "category")).toHaveLength(5);
    // The Lab as a cavern has no stations: Leon offers the core, the gallery and each experiment in it.
    const stations = floorById("lab").stations;
    expect(guideWays("lab").map((way) => way.kind)).toEqual(["hole", "core", ...(stations.length > 0 ? stations.map(() => "station") : ["gallery", ...worksOf("lab").map(() => "piece")])]);
    // Maya, the atelier's artist (the brief of 20 Dec 2026): concepts, a skill to try, or the room alone.
    expect(guideWays("sketches").map((way) => way.id)).toEqual(["concepts", "skill", "alone"]);
  });

  it("stand a visitor they take somewhere facing what they came to see", () => {
    for (const floor of GUIDE_FLOORS) {
      for (const thing of interactablesAt(floor).filter((candidate) => candidate.kind === "exhibit")) {
        // The atelier hangs no screen (its sketches are opened from their benches' sheets: kind draft).
        const spot = floorById(floor).exhibits[thing.index];
        if (!spot) expect(floorById(floor).atelier, thing.id).toBe(true);
        const [nx, nz] = spot ? faceVector(spot.face) : faceVector("-z");
        const facing = facingOf(thing, 0);
        expect(Math.abs(Math.sin(facing) + nx), thing.id).toBeLessThan(1e-6);
        expect(Math.abs(Math.cos(facing) + nz), thing.id).toBeLessThan(1e-6);
      }
    }
    const core = interactablesAt("lab").find((thing) => thing.kind === "tech")!;
    const facing = facingOf(core, 0);
    const lab = floorById("lab").core!;
    expect(Math.atan2(lab.x - core.position[0], lab.z - core.position[2])).toBeCloseTo(facing);
  });

  it("say who they are and what their floor is, in every language, and that they are agents of AI", () => {
    for (const locale of LOCALES) {
      const { guides, interact } = DICTIONARIES[locale];
      expect(guides.kind.trim().length).toBeGreaterThan(3);
      expect(interact.prompts.guide.trim().length).toBeGreaterThan(3);
      for (const floor of GUIDE_FLOORS) {
        const { name } = GUIDES[floor];
        const where = `${locale} ${floor}`;
        for (const line of [guides.roles[floor], guides.departments[floor], guides.intro[floor]]) expect(line.trim().length, where).toBeGreaterThan(3);
        expect(guides.talk[floor], where).toContain(name);
        // On the media floor the hello is a question with its answers, and nobody's name is in it (studio.crew: crew.test.ts).
        if (floor !== "media") {
          expect(guides.hello(floor, "Ana"), where).toContain("Ana");
          expect(guides.hello(floor, "Ana"), where).toContain(name);
          expect(guides.hello(floor, ""), where).not.toContain("undefined");
          expect(guides.hello(floor, "Ana"), where).not.toMatch(/[—–]/);
        }
        // Nobody is told of a person who is not there: the panel says what the guide is.
        expect(guides.note[floor].toLowerCase(), where).toContain(locale === "en" ? "ai agent" : "agente de ia");
        // No dashes in the copy (Rick's rule).
        for (const line of [guides.intro[floor], guides.note[floor], guides.roles[floor]]) expect(line, where).not.toMatch(/[—–]/);
      }
    }
  });
});
