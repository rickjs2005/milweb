import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, it } from "vitest";
import { RECEPTIONIST } from "@/data/characters";
import type { CharacterModel } from "@/game/characters/assets";
import { CHARACTER_ASSETS, type CharacterModelId } from "@/game/characters/contract";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { exteriorColliders, overlapsBody, STAFF_BODY } from "@/game/physics/colliders";
import { shortestAngle } from "@/game/player/motor";
import type { PlanPoint } from "@/game/staff/navigation";
import { HQ } from "@/game/world/layout";
import { Greeter } from "@/game/world/lobby/Greeter";
import { MARK, MODEL_STAND, POST } from "@/game/world/lobby/plan";
import { HER_REACH, ReceptionBrain, THE_MODEL, WORKING, type Duty, type ReceptionSenses } from "@/game/world/lobby/reception";

/*
 * Her day, lived without a scene (24 Dec 2026, Rick's brief "Stephany Bernardi", its sections 3 and 4): each state of it,
 * what begins it, what ends it, and what drops it half way. Lengths in metres, times in seconds.
 */
const H = HQ.podium.height;
const DT = 1 / 60;
const { aside } = HQ.reception.guide;
const colliders = exteriorColliders();
/** What a body of hers standing there would be inside of. */
const blocked = (p: PlanPoint) => colliders.filter((collider) => overlapsBody(collider, p.x, H, p.z, STAFF_BODY.half, CHARACTER_CAPSULE.height)).map((collider) => collider.id);
const apart = (a: PlanPoint, b: PlanPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const headingTo = (from: PlanPoint, to: PlanPoint) => Math.atan2(to.x - from.x, to.z - from.z);
/** Everything her head and her shoulders can do together, with a hair to spare. */
const ALL_ROUND = HER_REACH.yaw + HER_REACH.shoulders + 0.03;

/** She and a visitor in the lobby: whoever walks is walked here, and what she does is written down. */
class Visit {
  readonly brain = new ReceptionBrain();
  at: PlanPoint;
  time = 0;
  readonly gestures: { readonly name: string; readonly time: number }[] = [];
  readonly drops: number[] = [];
  readonly duties: { readonly duty: Duty; readonly time: number }[] = [];
  nearest = Infinity;
  fastest = 0;

  constructor(at: PlanPoint = { x: 0, z: -6 }) {
    this.at = at;
  }
  step(over: Partial<ReceptionSenses> = {}, each?: () => void): void {
    const { brain } = this;
    const before = brain.where;
    brain.tick(DT, { visitor: { x: this.at.x, y: H, z: this.at.z }, eye: null, noticed: false, talking: false, looking: false, quiet: false, ...over });
    this.time += DT;
    if (brain.takeDrop()) this.drops.push(this.time);
    const gesture = brain.takeGesture();
    if (gesture) this.gestures.push({ name: gesture, time: this.time });
    if (this.duties.at(-1)?.duty !== brain.duty) this.duties.push({ duty: brain.duty, time: this.time });
    const now = brain.where;
    if (over.visitor !== null) this.nearest = Math.min(this.nearest, apart(now, this.at));
    this.fastest = Math.max(this.fastest, apart(now, before) / DT);
    expect(blocked(now), `${brain.duty} at ${now.x.toFixed(2)}, ${now.z.toFixed(2)}`).toEqual([]);
    each?.();
  }
  wait(seconds: number, over: Partial<ReceptionSenses> = {}, each?: () => void): this {
    for (let t = 0; t < seconds - 1e-9; t += DT) this.step(over, each);
    return this;
  }
  /** The visitor walks somewhere, in a straight line. */
  walk(to: PlanPoint, pace: number, over: Partial<ReceptionSenses> = {}, each?: () => void): this {
    for (let far = apart(this.at, to); far > 0.01; far = apart(this.at, to)) {
      const go = Math.min(far, pace * DT);
      this.at = { x: this.at.x + ((to.x - this.at.x) / far) * go, z: this.at.z + ((to.z - this.at.z) / far) * go };
      this.step(over, each);
    }
    return this;
  }
  made(name: string): number {
    return this.gestures.filter((gesture) => gesture.name.startsWith(name)).length;
  }
}
const EYE = { x: 0.44, y: H + 1.52, z: -10.9 };
/** Where somebody stands who has just talked to her, and the walk to the miniature from there. */
const NEAR_HER: PlanPoint = { x: -1.9, z: -9.6 };
/** Talked to, and asked to come along. */
function together(from: PlanPoint = NEAR_HER): Visit {
  const visit = new Visit(from).wait(0.5).wait(1.2, { talking: true, eye: EYE });
  expect(visit.brain.accompany(from)).toBe(true);
  return visit;
}

describe("at her work", () => {
  it("is at the screen most of the time, touches it now and then, and stands back from it on her other leg", () => {
    const visit = new Visit();
    const spent: Partial<Record<Duty, number>> = {};
    const looks = { screen: 0, up: 0 };
    visit.wait(240, {}, () => {
      const { brain } = visit;
      spent[brain.duty] = (spent[brain.duty] ?? 0) + DT;
      expect(brain.stance).toBe(brain.duty === "desk" ? "work" : "ease");
      if (brain.duty === "desk") looks[brain.looking!.y < H + 1.3 ? "screen" : "up"] += DT;
    });
    expect(Object.keys(spent).sort()).toEqual(["desk", "doors"]);
    expect(spent.desk! / (spent.desk! + spent.doors!)).toBeGreaterThan(0.65);
    expect(looks.up).toBeGreaterThan(3);
    expect(looks.up).toBeLessThan(looks.screen * 0.3);
    expect(visit.brain.where).toEqual({ x: POST.x, z: POST.z });
    expect(visit.brain.waves).toBe(0);

    // From one touch to the next it is never the same: some come in twos, some leave the screen alone for a while.
    const touches = visit.gestures.map((gesture) => gesture.time);
    expect(visit.gestures.every((gesture) => gesture.name === "touch")).toBe(true);
    expect(touches.length).toBeGreaterThan(20);
    expect(touches.length).toBeLessThan(70);
    const between = touches.slice(1).map((time, index) => time - touches[index]!);
    expect(Math.min(...between)).toBeGreaterThan(1.8);
    expect(Math.max(...between) - Math.min(...between)).toBeGreaterThan(3);
    expect(new Set(between.map((gap) => gap.toFixed(1))).size).toBeGreaterThan(between.length * 0.5);
  });

  it("is the same day each time it is lived", () => {
    const [one, other] = [new Visit().wait(60), new Visit().wait(60)];
    expect(other.gestures).toEqual(one.gestures);
    expect(other.duties).toEqual(one.duties);
    expect(other.brain.heading).toBe(one.brain.heading);
  });

  it("touches the screen standing as her hand was fitted to it, and looks at nothing out of her reach", () => {
    const visit = new Visit();
    let count = 0;
    visit.wait(90, {}, () => {
      const { brain } = visit;
      if (visit.gestures.length > count) {
        count = visit.gestures.length;
        expect(Math.abs(shortestAngle(brain.heading, WORKING.heading))).toBeLessThan(0.13);
        expect(brain.stance).toBe("work");
      }
      if (brain.turning === 0 || Math.abs(brain.turning) < 0.02) expect(Math.abs(shortestAngle(brain.heading, headingTo(brain.where, brain.looking!)))).toBeLessThan(ALL_ROUND);
    });
    // Whoever comes in sees her side and her face, not her back.
    expect(Math.abs(shortestAngle(WORKING.heading, headingTo(POST, { x: 0, z: HQ.doors.z })))).toBeLessThan(Math.PI * 0.55);
  });
});

describe("her hello", () => {
  it("finishes what her hand is at, looks up, turns, and waves: in that order, once", () => {
    const visit = new Visit();
    // To the middle of a touch, near its end.
    while (visit.gestures.length === 0) visit.step();
    visit.wait(1.1);
    expect(visit.brain.looking!.y).toBeLessThan(H + 1.3);
    const begun = visit.time;
    const when = { eyes: 0, feet: 0, hand: 0 };
    const before = visit.brain.heading;
    visit.wait(4.5, { noticed: true }, () => {
      const { brain } = visit;
      if (!when.eyes && brain.looking!.y > H + 1.3) when.eyes = visit.time - begun;
      if (!when.feet && Math.abs(shortestAngle(before, brain.heading)) > 0.05) when.feet = visit.time - begun;
      if (!when.hand && visit.made("greet") > 0) when.hand = visit.time - begun;
    });
    // The touch had half a second to go, and was not cut short.
    expect(visit.drops).toEqual([]);
    expect(when.eyes).toBeGreaterThan(0.35);
    expect(when.eyes).toBeLessThan(0.65);
    expect(when.feet).toBeGreaterThan(when.eyes + 0.2);
    expect(when.hand).toBeGreaterThan(when.feet + 0.15);
    expect(when.hand).toBeLessThan(1.5);
    expect(visit.duties.map(({ duty }) => duty)).toEqual(["desk", "noticing", "greeting", "desk"]);
    expect(visit.brain.waves).toBe(1);
  });

  it("does not make somebody wait for a touch that has only begun: the hand comes back", () => {
    const visit = new Visit();
    while (visit.gestures.length === 0) visit.step();
    visit.wait(0.3).wait(1.2, { noticed: true });
    expect(visit.drops).toHaveLength(1);
    expect(visit.made("greet")).toBe(1);
  });

  it("turns only as far as her look needs, and takes her eyes off whoever has gone by", () => {
    const visit = new Visit({ x: 0, z: -4 }).wait(1);
    visit.walk({ x: 0, z: -7.4 }, 1.75, { noticed: true });
    const toThem = headingTo(visit.brain.where, visit.at);
    expect(Math.abs(shortestAngle(visit.brain.heading, toThem))).toBeGreaterThan(0.3);
    expect(Math.abs(shortestAngle(visit.brain.heading, toThem))).toBeLessThan(ALL_ROUND);
    expect(visit.brain.looking!.x).toBeCloseTo(visit.at.x, 6);
    // On to the lifts, their back to her: she is at her work again, and looks at the visitor no more.
    visit.walk({ x: 8, z: -8.6 }, 1.75, {}, () => {
      const { looking } = visit.brain;
      if (apart(visit.at, { x: 0, z: -7.4 }) > 0.2) expect(apart(looking!, visit.at)).toBeGreaterThan(0.3);
    });
    expect(visit.brain.duty).toBe("desk");
    expect(visit.brain.where).toEqual({ x: POST.x, z: POST.z });
  });

  it("is made once a visit to the building, however often they look away, come back, or go up and down", () => {
    const visit = new Visit().wait(1, { noticed: true });
    expect(visit.brain.waves).toBe(1);
    for (let round = 0; round < 3; round += 1) visit.wait(3, { noticed: true }).wait(1);
    visit.brain.reset();
    visit.wait(4, { noticed: true });
    expect(visit.brain.waves).toBe(1);
    expect(visit.made("greet")).toBe(1);
  });

  it("is kept for another time when they look away before it, and let down when they look away in the middle of it", () => {
    const visit = new Visit().wait(1).wait(0.4, { noticed: true }).wait(2);
    expect(visit.brain.waves).toBe(0);
    expect(visit.drops).toEqual([]);
    visit.wait(1, { noticed: true });
    expect(visit.brain.waves).toBe(1);
    visit.wait(0.1);
    expect(visit.drops).toHaveLength(1);
    expect(visit.brain.duty).toBe("desk");
  });

  it("is not owed any more to somebody who has begun to talk; and one under way gives way to them", () => {
    const quiet = new Visit().wait(1);
    quiet.brain.greeted();
    quiet.wait(4, { noticed: true });
    expect(quiet.brain.waves).toBe(0);
    expect(quiet.made("greet")).toBe(0);

    const talking = new Visit().wait(1).wait(1, { noticed: true });
    expect(talking.made("greet")).toBe(1);
    talking.wait(0.1, { noticed: true, talking: true, eye: EYE });
    expect(talking.drops).toHaveLength(1);
    expect(talking.brain.duty).toBe("talking");

    // Talked to first, with no wave before it.
    const direct = new Visit(NEAR_HER).wait(1).wait(2, { talking: true, eye: EYE }).wait(4, { noticed: true });
    expect(direct.brain.waves).toBe(0);
  });

  it("is not made to somebody who would rather be left alone, who gets a nod and no wave", () => {
    const visit = new Visit(NEAR_HER).wait(1).wait(5, { noticed: true, quiet: true });
    expect(visit.gestures.filter((gesture) => gesture.name !== "touch")).toEqual([]);
    visit.brain.farewell();
    let deepest = 0;
    visit.wait(1.5, { quiet: true }, () => (deepest = Math.max(deepest, visit.brain.nodding)));
    expect(deepest).toBeGreaterThan(0.1);
    expect(visit.made("greet")).toBe(0);
    expect(visit.brain.duty).toBe("desk");
  });
});

describe("with somebody before her", () => {
  it("turns to whoever comes up and looks at her, and goes back to work a moment after they have looked away", () => {
    const visit = new Visit().wait(1);
    visit.brain.greeted();
    visit.walk(NEAR_HER, 1.75, { noticed: true }).wait(1, { noticed: true });
    expect(visit.brain.duty).toBe("minding");
    expect(visit.brain.stance).toBe("ease");
    expect(visit.gestures.filter((gesture) => gesture.name !== "touch")).toEqual([]);
    // For a blink they look somewhere else: she is still with them.
    visit.wait(0.4);
    expect(visit.brain.duty).toBe("minding");
    visit.wait(0.8);
    expect(visit.brain.duty).toBe("desk");
    // From across the hall she is only looked at: she goes on with what she was doing.
    visit.at = { x: 2, z: -6 };
    visit.wait(3, { noticed: true });
    expect(visit.brain.duty).toBe("desk");
  });

  it("listens in three quarters, her face to whoever looks at her, and nods when it is over", () => {
    const visit = new Visit(NEAR_HER).wait(1).wait(2.5, { talking: true, eye: EYE });
    const { brain } = visit;
    expect(brain.duty).toBe("talking");
    expect(brain.stance).toBe("listen");
    const off = shortestAngle(headingTo(brain.where, EYE), brain.heading);
    // To the side of the miniature: she is in the picture with it, open to it.
    expect(Math.sign(off)).toBe(Math.sign(shortestAngle(headingTo(brain.where, EYE), headingTo(brain.where, THE_MODEL))));
    expect(Math.abs(off)).toBeGreaterThan(0.25);
    expect(Math.abs(off)).toBeLessThan(ALL_ROUND);
    expect(brain.looking).toEqual(EYE);
    let nodded = 0;
    visit.wait(1, {}, () => (nodded = Math.max(nodded, brain.nodding)));
    expect(nodded).toBeGreaterThan(0.1);
    visit.wait(1.5);
    expect(brain.duty).toBe("desk");
  });

  it("looks at what she shows before her hand goes to it, and then at them, both within her reach", () => {
    for (const thing of [THE_MODEL, { x: 14.3, y: H + 1.5, z: -9 }, { x: 0, y: H + 1.5, z: HQ.doors.z }]) {
      const visit = new Visit(NEAR_HER).wait(0.5).wait(1.5, { talking: true, eye: EYE });
      const { brain } = visit;
      const begun = visit.time;
      brain.show(thing, EYE);
      expect(brain.showing).toBe(true);
      expect(brain.pointedAt).toBe(thing);
      visit.wait(0.3, { talking: true, eye: EYE });
      expect(brain.looking).toEqual(thing);
      expect(visit.made("indicate")).toBe(0);
      visit.wait(0.9, { talking: true, eye: EYE });
      expect(visit.made("indicate")).toBe(1);
      expect(visit.gestures.at(-1)!.time - begun).toBeGreaterThan(0.38);
      // The hand on the side the thing is on; and the visitor still within her look.
      const round = shortestAngle(brain.heading, headingTo(brain.where, thing));
      expect(visit.gestures.at(-1)!.name).toBe(round > 0 ? "indicateLeft" : "indicateRight");
      expect(Math.abs(round)).toBeGreaterThan(0.75);
      expect(Math.abs(shortestAngle(brain.heading, headingTo(brain.where, EYE)))).toBeLessThan(ALL_ROUND);
      visit.wait(1.2, { talking: true, eye: EYE });
      expect(brain.looking).toEqual(EYE);
      visit.wait(2.5, { talking: true, eye: EYE });
      expect(brain.showing).toBe(false);
      expect(brain.duty).toBe("talking");
      expect(visit.made("indicate")).toBe(1);
    }
  });

  it("lets go of what she was showing when something else is asked, and does not make up for it", () => {
    const visit = new Visit(NEAR_HER).wait(0.5).wait(1, { talking: true, eye: EYE });
    visit.brain.show(THE_MODEL, EYE);
    visit.wait(0.2, { talking: true, eye: EYE });
    visit.brain.stopShowing();
    visit.wait(3, { talking: true, eye: EYE });
    expect(visit.made("indicate")).toBe(0);
    visit.brain.show(THE_MODEL, EYE);
    visit.wait(1.3, { talking: true, eye: EYE });
    visit.brain.stopShowing();
    visit.wait(0.1, { talking: true, eye: EYE });
    expect(visit.drops).toHaveLength(1);
    expect(visit.brain.duty).toBe("talking");
  });
});

describe("going to the miniature with somebody", () => {
  it("waits for their first step, and walks at their side, at their pace, a little ahead", () => {
    for (const pace of [1, 1.4, 1.75]) {
      const visit = together();
      visit.wait(0.8);
      expect(visit.brain.duty).toBe("inviting");
      expect(visit.brain.where).toEqual({ x: POST.x, z: POST.z });
      const beside: { across: number; ahead: number; speed: number }[] = [];
      const from = visit.at;
      visit.walk({ x: -7.2, z: -9.19 }, pace, {}, () => {
        const { brain, at } = visit;
        if (apart(from, at) < 3 || brain.duty !== "walking") return;
        const far = apart(at, MODEL_STAND);
        const [dx, dz] = [(MODEL_STAND.x - at.x) / far, (MODEL_STAND.z - at.z) / far];
        const [rx, rz] = [brain.where.x - at.x, brain.where.z - at.z];
        beside.push({ across: Math.abs(rx * dz - rz * dx), ahead: rx * dx + rz * dz, speed: brain.speed });
      });
      expect(beside.length, `${pace}`).toBeGreaterThan(30);
      for (const { across, ahead, speed } of beside) {
        expect(across).toBeGreaterThan(0.8);
        expect(across).toBeLessThan(1.25);
        expect(ahead).toBeGreaterThan(-0.12);
        expect(ahead).toBeLessThan(0.4);
        expect(Math.abs(speed - pace)).toBeLessThan(0.35);
      }
      expect(visit.nearest).toBeGreaterThan(0.75);
      expect(visit.fastest).toBeLessThan(2);
    }
  });

  it("goes on by herself when they do not come, as far as three metres, and waits there looking at them", () => {
    const visit = together();
    visit.wait(2.4);
    expect(visit.brain.duty).toBe("inviting");
    visit.wait(4);
    const { brain } = visit;
    expect(brain.duty).toBe("waiting");
    expect(brain.stance).toBe("ease");
    expect(brain.speed).toBe(0);
    expect(apart(brain.where, visit.at)).toBeGreaterThan(2.95);
    expect(apart(brain.where, visit.at)).toBeLessThan(3.4);
    expect(brain.where.x).toBeLessThan(POST.x - 0.4);
    expect(brain.looking!.x).toBeCloseTo(visit.at.x, 6);
    expect(Math.abs(shortestAngle(brain.heading, headingTo(brain.where, visit.at)))).toBeLessThan(ALL_ROUND);
    const stopped = brain.where;
    visit.wait(5);
    expect(apart(brain.where, stopped)).toBeLessThan(0.02);
    // They set off: so does she, before they have come all the way to her.
    visit.walk({ x: -3.4, z: -9.5 }, 1.75);
    expect(brain.duty).toBe("walking");
  });

  it("stops when they stop to look at something, in silence, and goes on when they do", () => {
    const visit = together();
    visit.wait(0.5).walk({ x: -5.4, z: -9.3 }, 1.75).wait(1.2);
    const { brain } = visit;
    expect(brain.duty).toBe("waiting");
    expect(apart(brain.where, visit.at)).toBeLessThan(1.8);
    const stopped = brain.where;
    visit.wait(6);
    expect(apart(brain.where, stopped)).toBeLessThan(0.02);
    expect(visit.gestures.filter((gesture) => gesture.name !== "touch")).toEqual([]);
    visit.walk({ x: -6.6, z: -9.2 }, 1.75);
    expect(brain.duty).toBe("walking");
    expect(apart(brain.where, visit.at)).toBeLessThan(1.6);
  });

  it("gives them up when they go about something else, and does not go after them", () => {
    const visit = together();
    visit.wait(0.4).walk({ x: -4, z: -9.4 }, 1.75);
    const { brain } = visit;
    let furthest = -Infinity;
    visit.walk({ x: 9, z: -7.6 }, 1.75, {}, () => (furthest = Math.max(furthest, brain.where.x)));
    expect(furthest).toBeLessThan(POST.x + 0.6);
    visit.wait(12);
    expect(brain.accompanying).toBe(false);
    expect(brain.atPost).toBe(true);
    expect(brain.duty).toBe("desk");
  });

  it("only comes to her place when they are there before her: the miniature is theirs already", () => {
    const visit = together();
    visit.wait(0.2).walk(MODEL_STAND, 4.4);
    const { brain } = visit;
    expect(brain.atModel).toBe(false);
    visit.wait(9, { looking: true, open: true });
    expect(brain.atModel).toBe(true);
    expect(brain.aside).toBe(true);
    expect(visit.made("indicate")).toBe(0);
    expect(apart(brain.where, aside)).toBeLessThan(0.05);
    expect(visit.fastest).toBeLessThan(2);
  });

  it("does not explain it to somebody who has stood before it for a while, whether or not they have opened it", () => {
    const visit = together();
    visit.wait(0.2).walk(MODEL_STAND, 4.4).wait(10, { looking: true });
    expect(visit.brain.aside).toBe(true);
    expect(visit.made("indicate")).toBe(0);
  });

  it("shows the way to a floor decided on as they go, from where they are, and then goes on", () => {
    const visit = together();
    const { brain } = visit;
    visit.wait(0.5).walk({ x: -5.4, z: -9.3 }, 1.75);
    const lifts = { x: 14.3, y: H + 1.5, z: -9 };
    brain.show(lifts, visit.at);
    visit.wait(1.4);
    expect(brain.duty).toBe("showing");
    expect(visit.made("indicate")).toBe(1);
    visit.wait(3);
    expect(brain.showing).toBe(false);
    expect(brain.accompanying).toBe(true);
    visit.walk({ x: -7, z: -9.2 }, 1.75);
    expect(brain.duty).toBe("walking");
  });

  it("shows it once from the end of the pedestal, steps out of the picture, and walks back when they leave it", () => {
    const visit = together();
    const { brain } = visit;
    visit.wait(0.5).walk(MODEL_STAND, 1.75);
    // They stand before it, and it is offered to them: that is not to have it open.
    while (!brain.atModel) visit.step({ looking: true });
    expect(apart(brain.where, MARK)).toBeLessThan(0.05);
    expect(brain.aside).toBe(false);
    visit.wait(1.5, { looking: true });
    expect(brain.duty).toBe("showing");
    expect(brain.pointedAt).toBe(THE_MODEL);
    expect(visit.made("indicate")).toBe(1);
    visit.wait(6, { looking: true, open: true });
    expect(visit.made("indicate")).toBe(1);
    expect(brain.duty).toBe("handing");
    expect(brain.aside).toBe(true);
    expect(apart(brain.where, aside)).toBeLessThan(0.05);
    // As long as they have it, she stays out of it: at arm's length and more, half turned to them.
    visit.wait(60, { looking: true, open: true });
    expect(brain.atModel).toBe(true);
    expect(apart(brain.where, visit.at)).toBeGreaterThan(2);
    // They go to the lifts: she goes back to her post, and is not after them.
    visit.walk({ x: 6, z: -8.8 }, 1.75).wait(12);
    expect(brain.atPost).toBe(true);
    expect(brain.where).toEqual({ x: POST.x, z: POST.z });
    expect(visit.duties.map(({ duty }) => duty).filter((duty) => duty === "returning")).toHaveLength(1);
    expect(visit.nearest).toBeGreaterThan(0.75);
  });

  it("makes room at once for somebody who opens it while she is still showing it", () => {
    const visit = together();
    const { brain } = visit;
    visit.wait(0.5).walk(MODEL_STAND, 1.75);
    while (visit.made("indicate") === 0) visit.step();
    visit.wait(0.3, { looking: true }).wait(2.6, { looking: true, open: true });
    expect(visit.drops.length).toBeGreaterThan(0);
    expect(brain.showing).toBe(false);
    expect(apart(brain.where, aside)).toBeLessThan(0.3);
  });

  it("is sent back with a word, wherever they are: a nod, a step to stop, and home; and called on the way she stops", () => {
    const visit = together();
    const { brain } = visit;
    visit.wait(0.5).walk({ x: -5.4, z: -9.3 }, 1.75);
    const at = brain.where;
    brain.stopEscort();
    expect(brain.accompanying).toBe(false);
    let nodded = 0;
    visit.wait(0.7, {}, () => (nodded = Math.max(nodded, brain.nodding)));
    expect(nodded).toBeGreaterThan(0.1);
    expect(apart(brain.where, at)).toBeLessThan(0.4);
    visit.wait(2.2);
    expect(brain.duty).toBe("returning");
    expect(apart(brain.where, POST)).toBeLessThan(apart(at, POST) - 0.5);
    visit.wait(0.3, { talking: true, eye: EYE });
    const stopped = brain.where;
    visit.wait(2, { talking: true, eye: EYE });
    expect(brain.duty).toBe("talking");
    expect(apart(brain.where, stopped)).toBeLessThan(0.05);
    // Asked again from there, she comes; let go of again, she goes home.
    expect(brain.accompany(visit.at)).toBe(true);
    visit.wait(0.5);
    brain.stopEscort();
    visit.wait(10);
    expect(brain.atPost).toBe(true);
    expect(brain.duty).toBe("desk");
  });

  it("never walks through somebody in her way: she stops short of them, and goes round if they stay", () => {
    const visit = together();
    visit.wait(0.5).walk({ x: -5.6, z: -9.4 }, 1.75);
    visit.brain.stopEscort();
    visit.at = { x: -4.4, z: -11 };
    visit.nearest = Infinity;
    visit.wait(16);
    expect(visit.nearest).toBeGreaterThan(0.7);
    expect(visit.brain.atPost).toBe(true);
    // Somebody standing where she stands: she waits for the place, and does not push them out of it.
    const taken = together();
    taken.wait(0.5).walk({ x: -6, z: -9.3 }, 1.75);
    taken.brain.stopEscort();
    taken.at = { x: POST.x, z: POST.z };
    taken.nearest = Infinity;
    taken.wait(14);
    expect(taken.nearest).toBeGreaterThan(0.7);
    expect(taken.brain.atPost).toBe(false);
    taken.at = { x: 2, z: -8 };
    taken.wait(6);
    expect(taken.brain.atPost).toBe(true);
  });

  it("keeps clear of a visitor who weaves about, and of everything that stands in the hall", () => {
    const visit = together();
    visit.wait(0.4);
    for (const to of [{ x: -4, z: -11 }, { x: -6, z: -8.4 }, { x: -7.4, z: -11 }, { x: -8.6, z: -7.4 }, MODEL_STAND]) visit.walk(to, 1.75);
    visit.wait(6);
    // (Whoever walks straight at her comes nearer than she would: a body's width is still between them.)
    expect(visit.nearest).toBeGreaterThan(0.6);
    expect(visit.brain.atModel).toBe(true);
  });

  it("comes from whichever side of them she is on, round behind them if she has to", () => {
    const visit = new Visit({ x: -4.4, z: -13.6 }).wait(0.5);
    expect(visit.brain.accompany(visit.at)).toBe(true);
    visit.wait(0.4).walk({ x: -8, z: -12.6 }, 1.5).walk(MODEL_STAND, 1.5).wait(3);
    expect(visit.nearest).toBeGreaterThan(0.7);
    expect(visit.brain.atModel).toBe(true);
  });

  it("stops where she is when a ride begins, and is at her post when anybody comes back", () => {
    const visit = together({ x: -5, z: -9.4 });
    visit.wait(0.4).walk({ x: -7, z: -9.2 }, 1.75);
    const at = visit.brain.where;
    expect(apart(at, POST)).toBeGreaterThan(1);
    visit.wait(1.5, { visitor: null });
    expect(apart(visit.brain.where, at)).toBeLessThan(0.1);
    visit.wait(1.2, { visitor: null });
    expect(visit.brain.where).toEqual({ x: POST.x, z: POST.z });
    expect(visit.brain.accompanying).toBe(false);
    expect(visit.brain.duty).toBe("desk");
  });
});

describe("a page that was hidden, or a picture that comes late", () => {
  it("is a tenth of a second of her day: no leap, no gestures one after another", () => {
    const visit = together();
    visit.wait(0.5).walk({ x: -5.4, z: -9.3 }, 1.75);
    const { brain } = visit;
    const at = brain.where;
    visit.gestures.length = 0;
    // Half an hour, in one step; and again.
    for (let k = 0; k < 3; k += 1) brain.tick(1800, { visitor: { x: -5.4, y: H, z: -9.3 }, eye: null, noticed: true, talking: false, looking: false, quiet: false });
    expect(apart(brain.where, at)).toBeLessThan(0.6);
    const idle = new Visit().wait(1);
    let made = 0;
    for (let k = 0; k < 5; k += 1) {
      idle.brain.tick(3600, { visitor: { x: 0, y: H, z: -6 }, eye: null, noticed: false, talking: false, looking: false, quiet: false });
      if (idle.brain.takeGesture()) made += 1;
    }
    expect(made).toBeLessThanOrEqual(1);
    expect(idle.brain.where).toEqual({ x: POST.x, z: POST.z });
  });

  it("turns as steadily at ten pictures a second as at sixty", () => {
    for (const dt of [1 / 60, 1 / 20, 0.1]) {
      const brain = new ReceptionBrain();
      const senses: ReceptionSenses = { visitor: { x: -1.9, y: H, z: -9.6 }, eye: EYE, noticed: false, talking: true, looking: false, quiet: false };
      let least = brain.heading;
      for (let t = 0; t < 2.5; t += dt) {
        brain.tick(dt, senses);
        // To where she is going, and not past it and back.
        expect(brain.heading, `${dt}`).toBeLessThan(least + 0.02);
        least = Math.min(least, brain.heading);
      }
      expect(Math.abs(shortestAngle(brain.heading, headingTo(POST, EYE)))).toBeCloseTo(0.42, 1);
    }
  });
});

describe("the figure that shows it", () => {
  let models: Record<CharacterModelId, CharacterModel>;
  beforeAll(async () => {
    await MeshoptDecoder.ready;
    const asset = CHARACTER_ASSETS[RECEPTIONIST.model];
    const bytes = readFileSync(resolve(process.cwd(), "public", `.${asset.url.split("?")[0]}`));
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
    models = { [RECEPTIONIST.model]: { id: RECEPTIONIST.model, asset, scene: gltf.scene, clips: gltf.animations, dispose() {} } } as unknown as Record<CharacterModelId, CharacterModel>;
  });
  const quiet = { visitor: { x: 0, y: H, z: -6 }, eye: null, noticed: false, talking: false, looking: false, quiet: false } as const;

  it("reaches the screen to within a few centimetres, and never looks further round than a neck does", () => {
    const greeter = new Greeter(models);
    expect(greeter.short).not.toBeNull();
    expect(greeter.short!).toBeLessThan(0.05);
    const made = new Set<string>();
    const live = (seconds: number, over: Partial<ReceptionSenses>, each?: () => void) => {
      for (let t = 0; t < seconds; t += DT) {
        greeter.update(DT, { ...quiet, ...over });
        if (greeter.gesturing) made.add(greeter.gesturing);
        const { yaw, pitch, shoulders } = greeter.looking;
        expect(Math.abs(yaw)).toBeLessThanOrEqual(HER_REACH.yaw + 1e-6);
        expect(Math.abs(shoulders)).toBeLessThanOrEqual(HER_REACH.shoulders + 1e-6);
        expect(pitch).toBeLessThan(HER_REACH.down + 0.2);
        expect(pitch).toBeGreaterThan(-HER_REACH.up - 1e-6);
        each?.();
      }
    };
    live(8, {});
    expect([...made]).toEqual(["touch"]);
    live(2.4, { noticed: true });
    expect(made.has("greet")).toBe(true);
    live(1, { talking: true, eye: EYE });
    greeter.brain.show(THE_MODEL, EYE);
    live(4, { talking: true, eye: EYE });
    expect(made.has("indicateRight")).toBe(true);
    // A page that was hidden: the hand and the body are where a tenth of a second takes them.
    greeter.update(600, quiet);
    expect(greeter.root.position.x).toBeCloseTo(POST.x, 6);
    greeter.dispose();
    expect(greeter.root.children).toHaveLength(0);
  });
});
