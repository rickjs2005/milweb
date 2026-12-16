import { beforeEach, describe, expect, it } from "vitest";
import { crewOf, GUIDE_FLOORS, GUIDES, SPECIALISTS, type GuideFloor } from "@/data/characters";
import { CHARACTER_MODEL_IDS } from "@/game/characters/contract";
import { interactablesAt } from "@/game/interaction/interactables";
import { MINDING } from "@/game/staff/brain";
import { Crew, forgetGreetings, navigationOf } from "@/game/staff/crew";
import { approachOf, routineOf, sharesOf } from "@/game/staff/routines";
import { HQ } from "@/game/world/layout";
import { cabinSpot, floorById, ROOM } from "@/game/world/places";

/**
 * The people who work on the floors (16 Dec 2026): what they do when nobody needs them, how they
 * receive the visitor, and how they keep out of each other's way and the visitor's. Their minds
 * are plain state machines over the plan of the floor, so all of it can be played out here, on
 * a clock, without a picture.
 */

const STEP = 1 / 30;
type Visitor = { x: number; y: number; z: number } | null;

/** Plays a floor's people for `seconds`, the visitor where `visitor` says at each moment. */
function play(crew: Crew, seconds: number, visitor: (time: number) => Visitor = () => null, talkingWith: (time: number) => string | null = () => null, each?: (time: number) => void) {
  for (let time = 0; time < seconds; time += STEP) {
    crew.update(STEP, visitor(time), talkingWith(time) as never, false);
    each?.(time);
  }
}

const crewFor = (floor: GuideFloor, seed = 7) => new Crew(floor, { canSit: () => true, seed });

beforeEach(() => forgetGreetings());

describe("the people of the departments", () => {
  it("are a director and a specialist on each guide floor, each a figure of their own", () => {
    const models = new Set<string>();
    for (const floor of GUIDE_FLOORS) {
      const [director, specialist] = crewOf(floor);
      expect(director.rank).toBe("director");
      expect(specialist.rank).toBe("specialist");
      expect(director.definition).toBe(GUIDES[floor]);
      expect(specialist.definition).toBe(SPECIALISTS[floor]);
      for (const member of [director, specialist]) {
        expect(CHARACTER_MODEL_IDS).toContain(member.definition.model);
        models.add(member.definition.model);
      }
    }
    expect(models.size).toBe(GUIDE_FLOORS.length * 2);
  });

  it("have places that are clear, inside the room, out of the lifts' lane, and joined to each other", () => {
    for (const floor of GUIDE_FLOORS) {
      const routine = routineOf(floor);
      const navigation = navigationOf(floor);
      const ids = new Set(crewOf(floor).map((member) => member.definition.id));
      for (const spot of routine.spots) {
        const where = `${floor}/${spot.id}`;
        for (const id of Object.keys(spot.who)) expect(ids.has(id as never), where).toBe(true);
        expect(spot.x, where).toBeGreaterThan(ROOM.west + 0.5);
        expect(spot.x, where).toBeLessThan(HQ.lifts.wallX - 3);
        expect(spot.z, where).toBeGreaterThan(ROOM.back + 0.5);
        expect(spot.z, where).toBeLessThan(ROOM.front - 0.5);
        for (const point of [approachOf(spot), spot.meet, ...(spot.asides ?? []), ...(spot.exits ?? [])]) {
          if (!point) continue;
          expect(navigation.standable(point), `${where} (${point.x}, ${point.z})`).toBe(true);
        }
        // Whoever stands there can see every other place, by some way.
        for (const other of routine.spots) {
          expect(navigation.route(approachOf(spot), approachOf(other)), `${where} → ${other.id}`).not.toBeNull();
          if (other.meet) expect(navigation.route(approachOf(spot), other.meet), `${where} → ${other.id} (meet)`).not.toBeNull();
        }
      }
      // Each person has their place and at least two others to go to.
      for (const member of crewOf(floor)) {
        const id = member.definition.id;
        expect(routine.spots.some((spot) => spot.id === routine.homes[id]), `${id}'s place`).toBe(true);
        expect(routine.spots.filter((spot) => (spot.who[id] ?? 0) > 0).length, `${id}'s places`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("keep out of where visitors stand for things, or step aside from it", () => {
    for (const floor of GUIDE_FLOORS) {
      for (const spot of routineOf(floor).spots) {
        const shares = sharesOf(floor, spot);
        // A place beside what visitors come for is given up to them: it needs somewhere to step to.
        if (shares.length > 0) expect(spot.asides?.length ?? 0, `${floor}/${spot.id}`).toBeGreaterThanOrEqual(2);
        // Nowhere to step to is where visitors stand for things.
        for (const aside of spot.asides ?? []) for (const stand of shares) expect(Math.hypot(aside.x - stand.x, aside.z - stand.z), `${floor}/${spot.id}`).toBeGreaterThan(1.5);
        for (const item of interactablesAt(floor)) {
          if (item.kind === "lift" || item.kind === "guide") continue;
          const near = Math.hypot(item.position[0] - spot.x, item.position[2] - spot.z);
          if (shares.length === 0) expect(near, `${floor}/${spot.id} by ${item.id}`).toBeGreaterThan(1.9);
        }
      }
    }
  });

  it("work through their routine with nobody about: several places, never through anything, never two at one place", () => {
    for (const floor of GUIDE_FLOORS) {
      const crew = crewFor(floor);
      const navigation = navigationOf(floor);
      const routine = routineOf(floor);
      const visited = new Map<string, Set<string>>(crew.brains.map((brain) => [brain.id, new Set<string>()]));
      let met = 0;
      let wasTogether = false;
      play(crew, 420, undefined, undefined, () => {
        const together = crew.together !== null;
        if (together && !wasTogether) met += 1;
        wasTogether = together;
        for (const brain of crew.brains) {
          const spot = brain.spot;
          if (spot && brain.state !== "walking" && brain.state !== "returning") visited.get(brain.id)!.add(spot.id);
          // Off a place, the feet are always where a body can stand.
          const at = brain.where;
          const onAPlace = routine.spots.some((place) => Math.hypot(place.x - at.x, place.z - at.z) < 1.4);
          if (!onAPlace) expect(navigation.standable(at), `${floor}: ${brain.id} at (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`).toBe(true);
        }
        const [a, b] = crew.brains;
        if (a!.spot && a!.spot === b!.spot) expect.fail(`${floor}: both at ${a!.spot.id}`);
      });
      for (const brain of crew.brains) expect(visited.get(brain.id)!.size, `${floor}: ${brain.id} went to ${[...visited.get(brain.id)!].join(", ")}`).toBeGreaterThanOrEqual(3);
      // Colleagues get together: a report or a look over the work, a few times in seven minutes.
      expect(met, `${floor}: meetings`).toBeGreaterThanOrEqual(2);
    }
  });

  it("receive the visitor: the director waits by the lifts, greets once a step out, and goes to work once they have gone in", () => {
    const floor = "projects";
    const crew = crewFor(floor);
    const director = crew.director;
    const greetings: string[] = [];
    crew.listen((id) => greetings.push(id));
    const y = floorById(floor).y;
    const [cx, , cz] = cabinSpot(floor, 1);
    // Out of the lift, then along the gallery to its far end.
    const visitor = (time: number): Visitor => {
      if (time < 1) return { x: cx, y, z: cz };
      const t = Math.min(1, (time - 1) / 14);
      return { x: cx + (-9 - cx) * t, y, z: cz + (-8.55 - cz) * t };
    };
    let leftAt = -1;
    play(crew, 40, visitor, undefined, (time) => {
      if (leftAt < 0 && !director.atPost && !director.receivingVisitor) leftAt = time;
      if (time < 3) expect(director.atPost, `at ${time.toFixed(1)}s`).toBe(true);
    });
    expect(greetings).toEqual(["sofia"]);
    expect(leftAt).toBeGreaterThan(8);
    // Back on the floor later, nobody waves again.
    const again = crewFor(floor, 11);
    const twice: string[] = [];
    again.listen((id) => twice.push(id));
    play(again, 10, visitor);
    expect(twice).toEqual([]);
  });

  it("stop what they do for a visitor who stops by them, turn to them, and go back to it once they leave", () => {
    const floor = "sketches";
    const crew = crewFor(floor);
    const theo = crew.specialist;
    const y = floorById(floor).y;
    const home = theo.where;
    const by = { x: home.x + 1.5, y, z: home.z - 0.4 };
    let attended = false;
    play(crew, 30, (time) => (time < 12 ? null : time < 20 ? by : { x: 10, y, z: -4 }), undefined, (time) => {
      if (time > 13 && time < 20) {
        expect(theo.state, `at ${time.toFixed(1)}s`).toBe(theo.state === "greeting" ? "greeting" : "assisting");
        attended = true;
        expect(theo.speed).toBe(0);
      }
    });
    expect(attended).toBe(true);
    expect(["working", "observing", "walking", "talking", "presenting", "idle", "returning"]).toContain(theo.state);
  });

  it("do not stop for a visitor walking past", () => {
    const floor = "sketches";
    const crew = crewFor(floor);
    const theo = crew.specialist;
    const y = floorById(floor).y;
    const home = theo.where;
    play(crew, 12, (time) => ({ x: home.x - 6 + time * 1.4, y, z: home.z - 2.2 }), undefined, () => {
      expect(theo.engaged).toBe(false);
    });
  });

  it("talk with the visitor face to face, whatever they were doing, seated or not", () => {
    for (const floor of ["lab", "media"] as const) {
      const crew = crewFor(floor);
      const specialist = crew.specialist;
      const y = floorById(floor).y;
      // Give the routine a moment, then the visitor comes up to the specialist and talks.
      play(crew, 6);
      const at = specialist.where;
      const visitor = { x: at.x + 1.3, y, z: at.z - 1.3 };
      play(
        crew,
        5,
        () => visitor,
        () => specialist.id,
      );
      expect(specialist.state).toBe("talking");
      expect(specialist.seat).toBe(0);
      const toward = Math.atan2(visitor.x - specialist.where.x, visitor.z - specialist.where.z);
      expect(Math.abs(Math.atan2(Math.sin(specialist.heading - toward), Math.cos(specialist.heading - toward)))).toBeLessThan(0.2);
    }
  });

  it("never walk into the visitor: a walker waits for whoever is in the way", () => {
    for (const floor of GUIDE_FLOORS) {
      const crew = crewFor(floor, 3);
      const y = floorById(floor).y;
      // The visitor stands in the middle of the floor; everybody goes about their work round them.
      const visitor = { x: 1.2, y, z: -8.55 };
      play(crew, 240, () => visitor, undefined, () => {
        for (const brain of crew.brains) {
          if (brain.speed > 0) expect(Math.hypot(brain.where.x - visitor.x, brain.where.z - visitor.z), `${floor}: ${brain.id}`).toBeGreaterThan(MINDING.yieldAround - 0.05);
        }
      });
    }
  });

  it("give up a desk to a visitor who comes for what it stands beside, and go back to it after", () => {
    const floor = "lab";
    const crew = crewFor(floor);
    const iara = crew.specialist;
    const y = floorById(floor).y;
    const station = interactablesAt(floor).find((item) => item.id === "exhibit:lab:my-company-ai")!;
    expect(iara.spot?.id).toBe("desk-intelligence");
    expect(iara.seat).toBe(1);
    let stepped = false;
    play(crew, 26, (time) => (time < 14 ? { x: station.position[0], y, z: station.position[2] } : { x: 10, y, z: -10 }), undefined, (time) => {
      if (time > 8 && time < 14 && iara.seat === 0 && Math.hypot(iara.where.x - station.position[0], iara.where.z - station.position[2]) > 1.6) stepped = true;
    });
    expect(stepped).toBe(true);
  });

  it("call the director over: the director comes and waits by the visitor", () => {
    const floor = "media";
    const crew = crewFor(floor);
    const y = floorById(floor).y;
    const visitor = { x: -2.6, y, z: -3.4 };
    play(crew, 20, () => visitor);
    expect(crew.summon(crew.director.id, visitor)).toBe(true);
    play(crew, 40, () => visitor);
    const director = crew.director;
    expect(director.state).toBe("assisting");
    const far = Math.hypot(director.where.x - visitor.x, director.where.z - visitor.z);
    expect(far).toBeLessThan(1.8);
    expect(far).toBeGreaterThan(1);
  });
});
