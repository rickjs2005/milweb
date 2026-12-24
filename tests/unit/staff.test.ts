import { beforeEach, describe, expect, it } from "vitest";
import { crewOf, GUIDE_FLOORS, GUIDES, SPECIALISTS, type GuideFloor } from "@/data/characters";
import { CHARACTER_MODEL_IDS } from "@/game/characters/contract";
import { interactablesAt } from "@/game/interaction/interactables";
import { MINDING } from "@/game/staff/brain";
import { Crew, forgetGreetings, meetingPlace, navigationOf } from "@/game/staff/crew";
import { approachOf, routineOf, SHARE_RANGE, sharesOf } from "@/game/staff/routines";
import { galleryView, inGalleryPicture } from "@/game/world/floors/lab/galleryView";
import { GALLERY, GALLERY_SIDE } from "@/game/world/floors/lab/plan";
import { HQ } from "@/game/world/layout";
import { cabinSpot, floorById, ROOM } from "@/game/world/places";
import { BENCHES } from "@/game/world/floors/atelier/plan";

/**
 * The people who work on the floors (16 Dec 2026): what they do when nobody needs them, how they
 * receive the visitor, and how they keep out of each other's way and the visitor's. Their minds
 * are plain state machines over the plan of the floor, so all of it can be played out here, on
 * a clock, without a picture.
 */

const STEP = 1 / 30;
type Visitor = { x: number; y: number; z: number } | null;

/** Plays a floor's people for `seconds`, the visitor where `visitor` says at each moment. */
function play(crew: Crew, seconds: number, visitor: (time: number) => Visitor = () => null, talkingWith: (time: number) => string | null = () => null, each?: (time: number) => void, busy = false) {
  for (let time = 0; time < seconds; time += STEP) {
    crew.update(STEP, visitor(time), talkingWith(time) as never, busy);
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
        // A place nobody goes to by themselves (what the visitor asks for sends them there) may be by the lifts' wall, off their doors.
        const sent = Object.keys(spot.who).length === 0;
        if (!sent) expect(spot.x, where).toBeLessThan(HQ.lifts.wallX - 3);
        else {
          expect(spot.x, where).toBeLessThan(HQ.lifts.wallX - 0.6);
          if (spot.x > HQ.lifts.wallX - 3) for (const door of HQ.lifts.centersZ) expect(Math.abs(spot.z - door), where).toBeGreaterThan(HQ.lifts.doorWidth / 2 + 0.6);
        }
        expect(spot.z, where).toBeGreaterThan(ROOM.back + 0.5);
        expect(spot.z, where).toBeLessThan(ROOM.front - 0.5);
        for (const point of [approachOf(spot), spot.meet, spot.meetAlso, ...(spot.asides ?? []), ...(spot.exits ?? [])]) {
          if (!point) continue;
          expect(navigation.standable(point), `${where} (${point.x}, ${point.z})`).toBe(true);
        }
        // Whoever stands there can see every other place, by some way.
        for (const other of routine.spots) {
          expect(navigation.route(approachOf(spot), approachOf(other)), `${where} → ${other.id}`).not.toBeNull();
          for (const side of [other.meet, other.meetAlso]) if (side) expect(navigation.route(approachOf(spot), side), `${where} → ${other.id} (meet)`).not.toBeNull();
        }
      }
      // Each person has their place and at least two others to go to.
      for (const member of crewOf(floor)) {
        const id = member.definition.id;
        expect(routine.spots.some((spot) => spot.id === routine.homes[id]), `${id}'s place`).toBe(true);
        const places = routine.spots.filter((spot) => (spot.who[id] ?? 0) > 0);
        // Whoever has a desk of their own (Andre, at the studio's) stays at it.
        expect(places.length, `${id}'s places`).toBeGreaterThanOrEqual(places.some((spot) => spot.swivel) ? 1 : 3);
      }
    }
  });

  it("keep out of where visitors stand for things, or step aside from it", () => {
    for (const floor of GUIDE_FLOORS) {
      for (const spot of routineOf(floor).spots) {
        // Sent there by what the visitor is using, they stand beside it with them (brain.ts, `asked`).
        if (Object.keys(spot.who).length === 0) continue;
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
      for (const brain of crew.brains) {
        const stays = routine.spots.some((spot) => spot.swivel && (spot.who[brain.id] ?? 0) > 0);
        expect(visited.get(brain.id)!.size, `${floor}: ${brain.id} went to ${[...visited.get(brain.id)!].join(", ")}`).toBeGreaterThanOrEqual(stays ? 1 : 3);
      }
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

  it("work at the atelier's bench of concepts from behind it, under the sheets of games, in nobody's way to a sheet", () => {
    const floor = "sketches";
    const routine = routineOf(floor);
    const home = routine.spots.find((spot) => spot.id === routine.homes[SPECIALISTS[floor].id])!;
    expect(home.id).toBe("concepts");
    // Between the bench and the wall, facing the room over it.
    expect(home.z).toBeGreaterThan(BENCHES.concepts.z1);
    expect(home.x).toBeGreaterThan(BENCHES.concepts.x0);
    expect(home.x).toBeLessThan(BENCHES.concepts.x1);
    expect(home.faces!.z).toBeLessThan(home.z);
    // Nowhere near where a visitor stands for a sheet.
    expect(sharesOf(floor, home)).toEqual([]);
    for (const sheet of interactablesAt(floor).filter((thing) => thing.kind === "draft")) {
      expect(Math.hypot(sheet.position[0] - home.x, sheet.position[2] - home.z), sheet.id).toBeGreaterThan(SHARE_RANGE);
    }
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

  it("give up a place to a visitor who comes for what it stands beside, and go back to it after", () => {
    // Leon and Iara both work by the intelligence's railing, where a visitor stands to ask about it.
    const floor = "lab";
    const y = floorById(floor).y;
    const beside = routineOf(floor).spots.find((spot) => spot.id === "core")!;
    const [stand] = sharesOf(floor, beside);
    expect(stand).toBeDefined();
    // A day on which somebody is working there: found by playing the floor, nobody about.
    let found: { crew: Crew; worker: Crew["brains"][number] } | null = null;
    for (let seed = 1; seed <= 24 && !found; seed += 1) {
      const crew = crewFor(floor, seed);
      for (let time = 0; time < 240 && !found; time += 1) {
        play(crew, 1);
        const worker = crew.brains.find((brain) => brain.spot?.id === beside.id && brain.speed === 0 && Math.hypot(brain.where.x - beside.x, brain.where.z - beside.z) < 0.3);
        if (worker) found = { crew, worker };
      }
    }
    expect(found, "nobody ever works by the railing").not.toBeNull();
    const { crew, worker } = found!;
    // Then the visitor comes and stays.
    let stepped = false;
    play(crew, 26, (time) => (time < 14 ? { x: stand!.x, y, z: stand!.z } : { x: 10, y, z: -3 }), undefined, (time) => {
      if (time > 8 && time < 14 && worker.seat === 0 && Math.hypot(worker.where.x - stand!.x, worker.where.z - stand!.z) > 1.6) stepped = true;
    });
    expect(stepped).toBe(true);
  });

  it("keep the Lab's gallery clear: whoever looks after it stands at its end, never between a visitor and the panel", () => {
    const floor = "lab";
    const crew = crewFor(floor);
    const iara = crew.specialist;
    const y = floorById(floor).y;
    expect(iara.spot?.id).toBe("gallery");
    const stands = interactablesAt(floor).filter((item) => item.kind === "showcase");
    expect(stands.length).toBeGreaterThan(0);
    for (const stand of stands) {
      const [x, , z] = stand.position;
      play(crew, 20, () => ({ x, y, z }), undefined, () => {
        for (const brain of crew.brains) {
          // Standing still between the bench and where the gallery is looked at from, in front of the panel: never.
          const inFront = brain.where.z < z + 0.6 && Math.abs(brain.where.x - GALLERY.x) < GALLERY.width / 2;
          if (brain.speed === 0) expect(inFront, `${brain.id} at ${brain.where.x.toFixed(1)}, ${brain.where.z.toFixed(1)}`).toBe(false);
        }
      });
    }
  });

  it("keep out of the picture while the Lab's gallery is looked at, and present it from its end", () => {
    const floor = "lab";
    const y = floorById(floor).y;
    const stand = interactablesAt(floor).find((item) => item.id === "showcase:lab")!;
    const visitor = { x: stand.position[0], y, z: stand.position[2] };
    const thing = { x: GALLERY.x - GALLERY.width * 0.25, y: GALLERY.bottom + GALLERY.height * 0.5, z: GALLERY.z };
    for (const aspect of [1908 / 872, 1366 / 768, 390 / 844]) {
      const view = galleryView(aspect, y);
      const eye = { x: view.position[0], z: view.position[2] };
      const clear = (x: number, z: number) => inGalleryPicture(eye, x, z);
      // Where it is presented from is out of the picture; where the visitor stands is in it.
      for (const side of GALLERY_SIDE) expect(clear(side.x, side.z)).toBe(false);
      expect(clear(visitor.x, visitor.z)).toBe(true);
      for (const seed of [3, 7, 11, 19]) {
        const crew = crewFor(floor, seed);
        // A day already going: each wherever their work has taken them.
        play(crew, 40 + seed * 9);
        crew.keepClear(clear);
        const presents = crew.present(crew.specialist.id, visitor, thing, GALLERY_SIDE);
        let inside = 0;
        let pointed = false;
        play(crew, 90, () => visitor, undefined, (time) => {
          // Whoever was in it has had the time to walk out of it; nobody goes into it after. (What is kept
          // clear is a little more than what is seen: somebody passing beside the camera is not in its picture.)
          if (time > 14) for (const brain of crew.brains) if (brain.where.z < eye.z - 0.2 && clear(brain.where.x, brain.where.z)) inside += 1;
          if (time > 30 && time < 30 + STEP) crew.indicate();
          if (crew.specialist.state === "presenting") pointed = true;
        }, true);
        expect(inside, `aspect ${aspect.toFixed(2)}, seed ${seed}`).toBe(0);
        if (presents) {
          expect(pointed, `seed ${seed}`).toBe(true);
          const at = crew.specialist.where;
          expect(GALLERY_SIDE.some((side) => Math.hypot(side.x - at.x, side.z - at.z) < 0.35), `seed ${seed}`).toBe(true);
        }
        crew.keepClear(null);
      }
    }
    // Asked while she is at her place by it, she presents: that is where she is most of her day.
    const crew = crewFor(floor);
    expect(crew.specialist.spot?.id).toBe("gallery");
    play(crew, 4);
    expect(crew.present(crew.specialist.id, visitor, thing, GALLERY_SIDE)).toBe(true);
    // Somebody else asked to as well stands at its other place, not in hers.
    expect(crew.presenter).toBe(crew.specialist);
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

describe("a colleague sent to another", () => {
  /** Plays a floor with nobody visiting, and counts the meetings that ended: all of them, and those that were held. */
  const meetings = (floor: GuideFloor, seeds: readonly number[], seconds: number) => {
    let ended = 0;
    let held = 0;
    for (const seed of seeds) {
      forgetGreetings();
      const crew = crewFor(floor, seed);
      let on = false;
      let together = false;
      play(crew, seconds, undefined, undefined, () => {
        const guest = crew.specialist.meeting ? crew.specialist : crew.director.meeting ? crew.director : null;
        if (guest?.arrived) together = true;
        if (!guest && on) {
          ended += 1;
          if (together) held += 1;
          together = false;
        }
        on = guest !== null;
      });
    }
    return { ended, held };
  };

  // Seen in the Lab (19 Dec 2026): Iara walked half the room to Leon at his station, stopped
  // 1.4 m short of him — the place to stand was on his far side, and he was "somebody in the way"
  // — looked at him for three seconds and a half, and walked back. Or he had left before she came.
  it("gets to them in the Lab, every time: nobody stops short of the one they came for and turns back", () => {
    const { ended, held } = meetings("lab", [1, 2, 3, 4, 5, 6, 7, 8], 1200);
    expect(ended).toBeGreaterThan(60);
    expect(held).toBe(ended);
  });

  it("gets to them on the other floors too", () => {
    for (const floor of GUIDE_FLOORS) {
      if (floor === "lab") continue;
      const { ended, held } = meetings(floor, [1, 2, 3, 4], 1200);
      expect(ended, floor).toBeGreaterThan(30);
      expect(held / ended, floor).toBeGreaterThan(0.95);
    }
  });

  it("stands on the side they come from, at a place with two sides: by Leon's station, from the gallery or from the lifts", () => {
    const spots = routineOf("lab").spots;
    const station = spots.find((spot) => spot.id === "station")!;
    const from = (id: string) => approachOf(spots.find((spot) => spot.id === id)!);
    expect(meetingPlace(station, from("gallery"))!.x).toBeLessThan(station.x);
    expect(meetingPlace(station, from("west"))!.x).toBeLessThan(station.x);
    expect(meetingPlace(station, from("core"))!.x).toBeGreaterThan(station.x);
    expect(meetingPlace(station, from("crystals"))!.x).toBeGreaterThan(station.x);
    // Either side is far enough from whoever is at the station to be walked up to (a specialist
    // waits for the director from 1.4 m), and a place with one side has that one.
    for (const side of [station.meet!, station.meetAlso!]) expect(Math.hypot(side.x - station.x, side.z - station.z)).toBeGreaterThan(1.45);
    const core = spots.find((spot) => spot.id === "core")!;
    expect(meetingPlace(core, from("gallery"))).toEqual(core.meet);
    expect(meetingPlace(null, from("gallery"))).toBeNull();
  });
});
