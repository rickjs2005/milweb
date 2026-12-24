import { beforeEach, describe, expect, it } from "vitest";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { exteriorColliders, overlapsBody } from "@/game/physics/colliders";
import { FollowCamera } from "@/game/camera/follow";
import { FloorNavigation } from "@/game/staff/navigation";
import { HQ, type Vec3 } from "@/game/world/layout";
import { insideOutline, WING_PANE } from "@/game/world/layout/massing";
import { stepsOfTheModel, strands } from "@/game/world/lobby/floorWay";
import { miniatureGeometry } from "@/game/world/lobby/Miniature";
import {
  Attention,
  BESIDE_MODEL,
  CABIN_ON_THE_LEFT,
  cabinFor,
  CALL,
  cameInside,
  DOORWAY,
  doorwayReach,
  inMiniature,
  INVITE,
  lengthOfWay,
  LINE,
  LOBBY_OBSTACLES,
  LOBBY_POINTS,
  MARK,
  miniatureView,
  MODEL,
  MODEL_STAND,
  NOTICE,
  POST,
  raisedOver,
  stepAside,
  talkingView,
  wayFrom,
} from "@/game/world/lobby/plan";
import { ReceptionBrain, THE_MODEL, type ReceptionSenses } from "@/game/world/lobby/reception";
import { REFLECTIONS } from "@/game/world/lobby/sentences";
import { FLOORS, cabinAt, cabinSpot, type FloorId } from "@/game/world/places";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { LEADS, LINES, REQUESTS, useLobby } from "@/store/lobby";
import { PerspectiveCamera, Vector3 } from "three";

const H = HQ.podium.height;
const DT = 1 / 60;
const colliders = exteriorColliders();
const blocked = (x: number, z: number) =>
  colliders.filter((collider) => overlapsBody(collider, x, H, z, CHARACTER_CAPSULE.radius, CHARACTER_CAPSULE.height)).map((collider) => collider.id);

describe("the lobby's plan", () => {
  it("stands whoever receives and the visitor on open floor, and leaves the axis free", () => {
    for (const [name, at] of Object.entries({ post: POST, mark: MARK, model: MODEL_STAND, call: CALL.stand })) expect(blocked(at.x, at.z), name).toEqual([]);
    // From the doors to the desk nothing stands within a metre of the axis, nor, once inside, within two.
    for (let z = HQ.doors.z - 0.4; z > HQ.reception.desk.frontZ + 0.5; z -= 0.3) for (const x of z > -3.4 ? [-1, 0, 1] : [-2, -1, 0, 1, 2]) expect(blocked(x, z), `${x}, ${z}`).toEqual([]);
    expect(Math.abs(POST.x)).toBeGreaterThan(1.8);
    // On the visitors' side of the desk, at its end.
    expect(POST.z).toBeGreaterThan(HQ.reception.desk.frontZ);
  });

  it("leaves room to come up to the miniature from in front and from both sides", () => {
    for (const [x, z] of [
      [MODEL.x1 + 0.6, MODEL.origin.z],
      [MODEL.origin.x, MODEL.z0 - 0.6],
      [MODEL.origin.x, MODEL.z1 + 0.6],
    ] as const) {
      expect(blocked(x, z), `${x}, ${z}`).toEqual([]);
    }
    // Somebody standing reads its strip looking down, and not over it.
    expect(MODEL.height).toBeGreaterThan(0.6);
    expect(MODEL.height).toBeLessThan(1);
  });

  it("has a way from the post to the miniature and back, that touches nothing", () => {
    const navigation = new FloorNavigation(LOBBY_OBSTACLES, LOBBY_POINTS);
    for (const [from, to] of [[POST, MARK], [MARK, POST]] as const) {
      const way = navigation.route(from, to);
      expect(way).not.toBeNull();
      let at = { x: from.x, z: from.z } as { x: number; z: number };
      for (const next of way!) {
        for (let t = 0; t <= 1; t += 0.05) expect(blocked(at.x + (next.x - at.x) * t, at.z + (next.z - at.z) * t)).toEqual([]);
        at = next;
      }
    }
    // With the visitor on it, there is a way round them.
    expect(navigation.route(POST, MARK, [{ x: -6.6, z: -11.6 }])).not.toBeNull();
  });
});

describe("the miniature", () => {
  it("is the building, by its own numbers: on the pedestal, its front to the room, its right to the lifts' far side", () => {
    const door = inMiniature([0, H, -HQ.portal.depth]);
    expect(door[0]).toBeGreaterThan(MODEL.x0);
    expect(door[2]).toBeCloseTo(MODEL.origin.z, 6);
    // What is on the right of the building, seen from the plaza, is on the right of whoever faces the miniature.
    expect(inMiniature([HQ.monogram.centerX, 18, 0])[2]).toBeLessThan(MODEL.origin.z);
    for (const x of [HQ.wing.west, HQ.slab.east]) {
      const [mx, , mz] = inMiniature([x, 0, 0]);
      expect(mz).toBeGreaterThan(MODEL.z0);
      expect(mz).toBeLessThan(MODEL.z1);
      expect(mx).toBeGreaterThan(MODEL.x0);
      expect(mx).toBeLessThan(MODEL.x1);
    }
  });

  it("is light: a few hundred triangles without its thin things, and no more than a few thousand with them", () => {
    const [whole, plain] = [miniatureGeometry(false), miniatureGeometry(true)].map((made) => made.getAttribute("position").count / 3) as [number, number];
    expect(plain).toBeLessThan(700);
    expect(whole).toBeGreaterThan(plain);
    expect(whole).toBeLessThan(2500);
  });

  it("keeps inside the plate it stands on", () => {
    const at = miniatureGeometry(false).getAttribute("position");
    const [low, high] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)];
    const p = new Vector3();
    for (let i = 0; i < at.count; i += 1) {
      p.fromBufferAttribute(at, i);
      low.min(p);
      high.max(p);
    }
    const [a, b] = [inMiniature([low.x, low.y, low.z]), inMiniature([high.x, high.y, high.z])];
    expect(a[0]).toBeGreaterThan(MODEL.x0);
    expect(b[0]).toBeLessThan(MODEL.x1);
    expect(a[1]).toBeCloseTo(MODEL.top, 3);
    expect(Math.min(a[2], b[2])).toBeGreaterThan(MODEL.z0);
    expect(Math.max(a[2], b[2])).toBeLessThan(MODEL.z1);
  });
});

describe("the way lit in the floor", () => {
  it("lies on real joints of the stone, clear of everything that stands on it", () => {
    // The lobby's slabs are 1.8 by 0.9 metres.
    expect(Math.abs((LINE.z / 0.9) % 1)).toBeCloseTo(0, 6);
    expect(Math.abs((LINE.desk.x / 1.8) % 1)).toBeCloseTo(0, 6);
    for (let x = LINE.from + 0.5; x < LINE.to - 0.4; x += 0.25) expect(blocked(x, LINE.z), `${x}`).toEqual([]);
    for (let z = LINE.desk.z; z < LINE.z; z += 0.25) expect(blocked(LINE.desk.x, z), `${z}`).toEqual([]);
  });

  it("ends at the button of the panel between the lifts, wherever it began", () => {
    for (const way of [wayFrom("model", null), wayFrom("guide", { x: -2.6, z: -10.4 }), wayFrom("guide", { x: -9.7, z: -9.4 }), wayFrom("call", { x: 13.1, z: -9 }), wayFrom("guide", { x: 6, z: -4 })]) {
      const end = way.at(-1)!.at;
      expect(end[0]).toBeCloseTo(CALL.x, 6);
      expect(end[2]).toBeCloseTo(CALL.z, 6);
      expect(end[1]).toBeLessThan(CALL.y);
      expect(end[1]).toBeGreaterThan(H + 0.8);
      // Clean turns: every stretch goes along one of the room's axes.
      way.slice(1).forEach((turn, index) => {
        const moved = turn.at.map((value, axis) => Math.abs(value - way[index]!.at[axis]!)).filter((value) => value > 1e-6);
        if (!turn.unseen) expect(moved.length).toBeLessThanOrEqual(1);
        else expect(Math.hypot(...moved)).toBeLessThan(0.15);
      });
    }
  });

  it("begins where the choice was made: nobody is sent back to the miniature", () => {
    const fromModel = lengthOfWay(wayFrom("model", null));
    const fromDesk = wayFrom("guide", { x: -2.4, z: -10.6 });
    expect(fromDesk[0]!.at[0]).toBeCloseTo(LINE.desk.x, 6);
    expect(lengthOfWay(fromDesk)).toBeLessThan(fromModel - 6);
    const fromHall = wayFrom("guide", { x: 5, z: -7 });
    expect(fromHall[0]!.at[0]).toBeCloseTo(5, 6);
    expect(fromHall[0]!.at[2]).toBeCloseTo(LINE.z, 6);
  });

  it("goes up the miniature's six steps to its door, in half a second", () => {
    const steps = stepsOfTheModel();
    expect(steps[0]!.at[1]).toBeCloseTo(MODEL.ground, 6);
    const end = steps.at(-1)!.at;
    expect(end[1]).toBeCloseTo(MODEL.ground + H * MODEL.unit, 6);
    expect(end[0]).toBeLessThan(MODEL.origin.x);
    // It only ever climbs.
    steps.slice(1).forEach((turn, index) => expect(turn.at[1]).toBeGreaterThanOrEqual(steps[index]!.at[1] - 1e-9));
    expect(LINE.steps).toBeCloseTo(0.5, 6);
  });

  it("faces up on the floor and out on the walls, and says when each point of it lights", () => {
    const made = strands([{ turns: wayFrom("model", null), width: 0.05, proud: 0.004, from: 0.5, each: 0.1 }]);
    const [at, normal, uv] = [made.getAttribute("position"), made.getAttribute("normal"), made.getAttribute("uv")];
    for (let i = 0; i < at.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(at, i + k)) as [Vector3, Vector3, Vector3];
      const face = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      expect(face.dot(new Vector3().fromBufferAttribute(normal, i))).toBeGreaterThan(0.99);
    }
    const times = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    expect(Math.min(...times)).toBeCloseTo(0.5, 3);
    expect(Math.max(...times)).toBeCloseTo(0.5 + lengthOfWay(wayFrom("model", null)) * 0.1, 1);
  });

  it("calls the nearer of the two lifts, and knows left from right as somebody facing them does", () => {
    expect(cabinFor({ x: 12, z: -6 })).toBe(0);
    expect(cabinFor({ x: 12, z: -11 })).toBe(1);
    expect(CABIN_ON_THE_LEFT).toBe(1);
  });
});

describe("the camera in the doorway", () => {
  const eye = (x: number, z: number) => ({ x, y: H + 1.45, z });
  const back = { x: 0, y: Math.sin(0.2), z: Math.cos(0.2) };
  const plane = -HQ.portal.depth;

  it("comes nearer as the visitor comes to the doors, goes through with them, and has its distance back inside", () => {
    const reach = (z: number) => doorwayReach(eye(0, z), back, 5.4);
    expect(reach(4)).toBe(5.4);
    expect(reach(plane + 0.05)).toBeCloseTo(DOORWAY.near, 0);
    expect(reach(plane - 0.05)).toBeCloseTo(DOORWAY.near, 1);
    // Well inside, nothing holds it.
    expect(reach(plane - 6.2)).toBe(5.4);
    // Never a jump on the way: a few centimetres at a time.
    for (let z = 3; z > -10; z -= 0.02) expect(Math.abs(reach(z) - reach(z - 0.02)), `${z}`).toBeLessThan(0.09);
    // It is inside the glass from three metres in: before, it was out there for more than five.
    for (let z = plane - 3.1; z > -12; z -= 0.1) expect(z + back.z * reach(z)).toBeLessThan(plane);
  });

  it("does the same on the way out, and leaves a camera that does not cross the glass alone", () => {
    const out = { x: 0, y: Math.sin(0.2), z: -Math.cos(0.2) };
    expect(doorwayReach(eye(0, plane + 0.05), out, 5.4)).toBeCloseTo(DOORWAY.near, 0);
    expect(doorwayReach(eye(0, plane + 6.2), out, 5.4)).toBe(5.4);
    expect(doorwayReach(eye(0, -9), out, 5.4)).toBe(5.4);
    expect(doorwayReach(eye(-8, -9), { x: 1, y: 0, z: 0 }, 5.4)).toBe(5.4);
    // On a floor above, there is no doorway.
    expect(doorwayReach({ x: 0, y: 70, z: plane - 0.5 }, back, 5.4)).toBe(5.4);
  });

  it("pulls further in where a jamb or a post would come between", () => {
    const slanting = new Vector3(0.75, 0.15, 0.64).normalize();
    const straight = doorwayReach(eye(0, plane - 1.6), back, 5.4);
    const aside = doorwayReach(eye(0.6, plane - 1.6), slanting, 5.4);
    expect(aside).toBeLessThan(straight + 0.1);
    expect(aside).toBeGreaterThanOrEqual(DOORWAY.edge - 1e-6);
  });

  it("comes in from either side without a jump, however far to one side the visitor looks", () => {
    // From the terrace, before the porch's side, to the opening and on into the lobby.
    const way = [[4, 3.2], [3.4, 0.2], [0.6, -2.2], [-1.2, -5], [-2.6, -9]] as const;
    for (const side of [1, -1]) {
      for (const yaw of [0.2, 0.5, 0.75, 0.95, 1.2]) {
        const direction = new Vector3(side * Math.sin(yaw) * Math.cos(0.2), Math.sin(0.2), Math.cos(yaw) * Math.cos(0.2));
        let last = NaN;
        for (const [index, [x0, z0]] of way.entries()) {
          const next = way[index + 1];
          if (!next) break;
          const long = Math.hypot(next[0] - x0, next[1] - z0);
          for (let s = 0; s < long; s += 0.02) {
            const [x, z] = [x0 + ((next[0] - x0) * s) / long, z0 + ((next[1] - z0) * s) / long];
            const reach = doorwayReach(eye(side * x, z), direction, 5.4);
            if (!Number.isNaN(last)) expect(Math.abs(reach - last), `${side} ${yaw} ${x.toFixed(2)},${z.toFixed(2)}`).toBeLessThan(0.16);
            last = reach;
          }
        }
        expect(last).toBeCloseTo(5.4, 1);
      }
    }
  });

  it("comes round the side of the porch with whoever walks in along it, before the steel is in between", () => {
    const yaw = 0.75;
    const direction = new Vector3(Math.sin(yaw) * Math.cos(0.2), Math.sin(0.2), Math.cos(yaw) * Math.cos(0.2));
    const reach = (z: number) => doorwayReach(eye(3.8, z), direction, 5.4);
    expect(reach(2)).toBe(5.4);
    // Where the wall itself stops it, it is already as near as the wall lets it be.
    expect(reach(-1)).toBeLessThan((HQ.portal.halfWidth - 3.8) / direction.x);
    for (let z = 2; z > -1.4; z -= 0.02) expect(Math.abs(reach(z) - reach(z - 0.02)), z.toFixed(2)).toBeLessThan(0.13);
    // Walking by along the front, on the terrace, it stays where it is.
    for (let x = -8; x < 8; x += 0.1) expect(doorwayReach(eye(x, 2), new Vector3(0.98, 0.2, 0), 5.4)).toBe(5.4);
  });

  it("does not go back out through the doors behind whoever goes on to the lifts, or to the miniature", () => {
    const { across, plane: glass } = { across: HQ.portal.halfWidth + 0.18, plane: -HQ.portal.depth };
    for (const side of [1, -1]) {
      for (const yaw of [0.3, 0.7, 0.95, 1.2]) {
        const direction = new Vector3(-side * Math.sin(yaw) * Math.cos(0.12), Math.sin(0.12), Math.cos(yaw) * Math.cos(0.12));
        for (let x = 0.3; x < 12; x += 0.1) {
          for (const z of [-5.9, -6.6, -8]) {
            const reach = doorwayReach(eye(side * x, z), direction, 5.4);
            const at = { x: side * x + direction.x * reach, z: z + direction.z * reach };
            // (A line that passes beside the doors' glass comes to the steel of the porch, which stops it by itself.)
            const through = side * x + (direction.x * (glass - z)) / direction.z;
            if (Math.abs(through) < across) expect(at.z, `${side} ${yaw} ${x.toFixed(1)},${z}`).toBeLessThan(glass);
          }
        }
      }
    }
  });

  it("stands a little higher close to the miniature, and never against whoever looks up", () => {
    expect(raisedOver(0.2, 3)).toBeCloseTo(0.2 + BESIDE_MODEL.raise, 5);
    expect(raisedOver(0.2, BESIDE_MODEL.to)).toBe(0.2);
    for (const own of [0, -0.1, -0.3]) expect(raisedOver(own, 3)).toBe(own);
    // Looking up always goes up: there is no place where the visitor pulls and the view does not follow.
    for (let own = -0.3; own < 0.6; own += 0.01) expect(raisedOver(own + 0.01, 3)).toBeGreaterThan(raisedOver(own, 3));
  });

  it("stays in from the west glass, which cannot be seen through from outside, and looks in through the east one", () => {
    for (const z of [-0.8, -1.5, -3]) {
      expect(z + back.z * doorwayReach(eye(-8, z), back, 5.4), `${z}`).toBeLessThan(0);
      expect(doorwayReach(eye(8, z), back, 5.4)).toBeGreaterThanOrEqual(DOORWAY.near);
    }
    // The rooms drawn on it stop at the porch, whose mouth is as wide on one side as on the other.
    const { portal, wing } = HQ;
    for (const y of [H + 0.1, H + 2, portal.top]) for (const x of [-portal.halfWidth + 0.05, wing.east - 0.05]) expect(insideOutline(WING_PANE, x, y), `${x},${y}`).toBe(false);
    for (const [x, y] of [[-portal.halfWidth - 0.3, H + 2], [-12, H + 1], [wing.east - 0.05, portal.top + 0.4], [wing.apexX, 20]] as const) expect(insideOutline(WING_PANE, x, y), `${x},${y}`).toBe(true);
  });

  it("is eased by the follow camera itself: walking in at a walk or a run, the picture never jumps", () => {
    for (const speed of [1.9, 5]) {
      const camera = new FollowCamera();
      camera.snapBehind(new Vector3(0, H, 3), Math.PI);
      const out = { position: new Vector3(), target: new Vector3() };
      let last = NaN;
      for (let z = 3; z > -11; z -= speed * DT) {
        camera.update(new Vector3(0, H, z), DT, doorwayReach, out);
        if (!Number.isNaN(last)) expect(Math.abs(camera.actualDistance - last), `${speed} ${z}`).toBeLessThan(0.12);
        last = camera.actualDistance;
      }
      expect(cameInside(out.position)).toBe(true);
    }
  });

  it("knows a camera that has come in from one still outside, or in the porch", () => {
    expect(cameInside({ x: 0, z: -3.2 })).toBe(true);
    expect(cameInside({ x: 0, z: -1.5 })).toBe(false);
    expect(cameInside({ x: 8, z: -1.5 })).toBe(true);
    expect(cameInside({ x: 0, z: 2 })).toBe(false);
  });
});

describe("being looked at", () => {
  const run = (attention: Attention, off: number | null, seconds: number, distance = 6, clear = true) => {
    for (let t = 0; t < seconds; t += DT) attention.tick(DT, off, distance, () => clear);
    return attention.noticed;
  };

  it("takes half a second of her face near the middle of the picture, with nothing in between", () => {
    const attention = new Attention();
    expect(run(attention, 0.1, NOTICE.dwell - 0.1)).toBe(false);
    expect(run(attention, 0.1, 0.2)).toBe(true);
    for (const [off, distance, clear] of [[null, 6, true], [NOTICE.enter + 0.05, 6, true], [0.1, NOTICE.near + 1, true], [0.1, 6, false]] as const) {
      expect(run(new Attention(), off, 3, distance, clear), `${off} ${distance} ${clear}`).toBe(false);
    }
  });

  it("does not flicker at the edge: what ends it is further out than what begins it, and takes a moment", () => {
    const attention = new Attention();
    run(attention, 0.1, 1);
    expect(run(attention, (NOTICE.enter + NOTICE.leave) / 2, 3)).toBe(true);
    expect(run(attention, (NOTICE.enter + NOTICE.leave) / 2, 3, (NOTICE.near + NOTICE.far) / 2)).toBe(true);
    expect(run(attention, null, NOTICE.lose - 0.1)).toBe(true);
    expect(run(attention, null, 0.3)).toBe(false);
    expect(INVITE.leave).toBeGreaterThan(INVITE.near);
  });

  it("has the camera step aside just as far as she needs to come out from behind the visitor's own head", () => {
    for (const ahead of [2, 3, 5, 8]) {
      const behind = ahead < 4 ? 3.7 : 5.4;
      const side = stepAside(behind, ahead, 0);
      expect(side, `${ahead}`).toBeGreaterThan(0.3);
      // As the picture has them: the visitor's shoulders, and hers, clear of one another.
      const apart = side / behind - side / (behind + ahead);
      expect(apart + 1e-9 >= Math.min(0.3 / behind + 0.2 / (behind + ahead), 1.35 * (1 / behind - 1 / (behind + ahead)))).toBe(true);
    }
    // To the side she is on already; and not at all when she is clear of them as it is.
    expect(stepAside(5.4, 6, -0.4)).toBeLessThan(0);
    expect(stepAside(5.4, 6, 0.4)).toBeGreaterThan(0);
    expect(Math.abs(stepAside(5.4, 6, 3))).toBe(0);
    // It keeps its side when the two are about as good: no going to and fro.
    expect(stepAside(5.4, 6, 0.05, -1)).toBeLessThan(0);
  });
});

describe("whoever receives", () => {
  const visitor = (x: number, z: number) => ({ x, y: H, z });
  const senses = (over: Partial<ReceptionSenses> = {}): ReceptionSenses => ({ visitor: visitor(0, -6), eye: null, noticed: false, talking: false, looking: false, quiet: false, ...over });
  const live = (brain: ReceptionBrain, seconds: number, over: Partial<ReceptionSenses> | ((t: number) => Partial<ReceptionSenses>) = {}) => {
    const gestures: string[] = [];
    const drops: number[] = [];
    for (let t = 0; t < seconds; t += DT) {
      brain.tick(DT, senses(typeof over === "function" ? over(t) : over));
      const gesture = brain.takeGesture();
      if (gesture) gestures.push(gesture);
      if (brain.takeDrop()) drops.push(t);
    }
    return { gestures, drops };
  };

  it("works at her post, and minds nobody who does not look at her", () => {
    const brain = new ReceptionBrain();
    const seen = new Set<string>();
    for (let t = 0; t < 60; t += DT) {
      brain.tick(DT, senses());
      expect(brain.takeGesture()).not.toBe("greet");
      seen.add(brain.duty);
    }
    expect([...seen].sort()).toEqual(["desk", "doors"]);
    expect(brain.where).toEqual({ x: POST.x, z: POST.z });
    expect(brain.waves).toBe(0);
  });

  it("answers a look with her eyes first, then her shoulders, and then a wave: once a visit", () => {
    const brain = new ReceptionBrain();
    live(brain, 1);
    const before = brain.heading;
    brain.tick(DT, senses({ noticed: true }));
    expect(brain.looking!.x).toBeCloseTo(0, 6);
    expect(brain.takeGesture()).toBeNull();
    expect(Math.abs(brain.heading - before)).toBeLessThan(0.05);
    expect(live(brain, 0.4, { noticed: true }).gestures).toEqual([]);
    expect(live(brain, 0.6, { noticed: true }).gestures).toEqual(["greet"]);
    // Away and back, out and in, over and over: never again.
    for (let round = 0; round < 4; round += 1) {
      live(brain, 2, { visitor: null });
      expect(live(brain, 3, { noticed: true }).gestures).not.toContain("greet");
    }
    expect(brain.waves).toBe(1);
  });

  it("lets the wave down when they look away, and keeps one that had not begun for another time", () => {
    const brain = new ReceptionBrain();
    live(brain, 0.3, { noticed: true });
    live(brain, 0.5);
    expect(brain.waves).toBe(0);
    live(brain, 0.8, { noticed: true });
    expect(brain.waves).toBe(1);
    expect(live(brain, 0.3).drops.length).toBeGreaterThan(0);
  });

  it("leaves somebody alone who asked for it, or who has come back from another floor", () => {
    const brain = new ReceptionBrain();
    expect(live(brain, 5, { noticed: true, quiet: true }).gestures.includes("greet")).toBe(false);
    expect(brain.waves).toBe(0);
  });

  it("walks to the miniature at the visitor's side, shows it once, and goes back when they go about something else", () => {
    const brain = new ReceptionBrain();
    const start = visitor(-2.2, -9.6);
    expect(brain.accompany(start)).toBe(true);
    // The visitor comes along, a little behind.
    let at = { ...start };
    const beside = (): typeof at => {
      const dx = MODEL_STAND.x - at.x;
      const dz = MODEL_STAND.z - at.z;
      const far = Math.hypot(dx, dz);
      if (far > 0.05) at = { ...at, x: at.x + (dx / far) * Math.min(far, 1.3 * DT), z: at.z + (dz / far) * Math.min(far, 1.3 * DT) };
      return at;
    };
    const gestures: string[] = [];
    let nearest = Infinity;
    let fastest = 0;
    let last = brain.where;
    for (let t = 0; t < 22; t += DT) {
      brain.tick(DT, senses({ visitor: beside() }));
      const gesture = brain.takeGesture();
      if (gesture) gestures.push(gesture);
      const now = brain.where;
      nearest = Math.min(nearest, Math.hypot(now.x - at.x, now.z - at.z));
      fastest = Math.max(fastest, Math.hypot(now.x - last.x, now.z - last.z) / DT);
      last = now;
      expect(blocked(now.x, now.z)).toEqual([]);
    }
    expect(brain.atModel).toBe(true);
    expect(Math.hypot(brain.where.x - MARK.x, brain.where.z - MARK.z)).toBeLessThan(0.1);
    // She shows it with an open hand, once, and pushes nobody on the way.
    expect(gestures.filter((gesture) => gesture.startsWith("indicate"))).toHaveLength(1);
    expect(nearest).toBeGreaterThan(0.6);
    expect(fastest).toBeLessThan(1.6);
    // Off to the lifts: she does not follow. She goes back to her post.
    live(brain, 26, { visitor: visitor(12.8, -8.6) });
    expect(brain.atPost).toBe(true);
    expect(Math.hypot(brain.where.x - POST.x, brain.where.z - POST.z)).toBeLessThan(0.1);
  });

  it("waits for a visitor who stops half way, and never walks through one in her way", () => {
    const brain = new ReceptionBrain();
    const start = visitor(-2.2, -9.6);
    brain.accompany(start);
    live(brain, 8, { visitor: start });
    const apart = Math.hypot(brain.where.x - start.x, brain.where.z - start.z);
    expect(apart).toBeLessThan(5.2);
    expect(brain.atModel).toBe(false);
    const stopped = brain.where;
    live(brain, 3, { visitor: start });
    expect(Math.hypot(brain.where.x - stopped.x, brain.where.z - stopped.z)).toBeLessThan(0.05);
    // They come and stand right in front of her.
    const block = visitor(brain.where.x - 0.8, brain.where.z + 0.05);
    let nearest = Infinity;
    for (let t = 0; t < 12; t += DT) {
      brain.tick(DT, senses({ visitor: block }));
      nearest = Math.min(nearest, Math.hypot(brain.where.x - block.x, brain.where.z - block.z));
    }
    expect(nearest).toBeGreaterThan(0.55);
  });

  it("stops where she is when the visitor goes up, and is at her post when anybody comes back", () => {
    const brain = new ReceptionBrain();
    brain.accompany(visitor(-6, -9));
    live(brain, 3, { visitor: visitor(-6, -9) });
    const at = brain.where;
    expect(Math.hypot(at.x - POST.x, at.z - POST.z)).toBeGreaterThan(1);
    // While the doors of the lift close she can still be seen: she does not vanish.
    live(brain, 1.5, { visitor: null });
    expect(Math.hypot(brain.where.x - at.x, brain.where.z - at.z)).toBeLessThan(0.1);
    live(brain, 1.5, { visitor: null });
    expect(brain.where).toEqual({ x: POST.x, z: POST.z });
    expect(brain.accompanying).toBe(false);
  });

  it("shows something at her side and keeps her face to whoever she shows it to", () => {
    const brain = new ReceptionBrain();
    const eye = { x: 0.4, y: H + 1.5, z: -10.6 };
    live(brain, 1, { talking: true, eye });
    brain.show(THE_MODEL, eye);
    const { gestures } = live(brain, 1.6, { talking: true, eye });
    expect(gestures).toHaveLength(1);
    expect(gestures[0]).toMatch(/^indicate/);
    const toEye = Math.atan2(eye.x - brain.where.x, eye.z - brain.where.z);
    const off = Math.abs(Math.atan2(Math.sin(toEye - brain.heading), Math.cos(toEye - brain.heading)));
    expect(off).toBeLessThan(1.1);
    // It ends, and she is with them again.
    live(brain, 4, { talking: true, eye });
    expect(brain.duty).toBe("talking");
  });
});

describe("what has been decided, and what is only looked at", () => {
  const { confirm, look, cancel, callLift, depart, greet, leaveAlone, leave, say, miss } = useLobby.getState();
  beforeEach(() => {
    leave();
    useLobby.setState({ met: false, quiet: false, lost: null, last: null, line: "open", turn: 0, chosen: { from: "model", at: null, count: 0 } });
  });

  it("keeps the preview apart from the destination, and puts the destination back when it goes", () => {
    look("lab");
    expect(useLobby.getState().destination).toBeNull();
    confirm("projects", "model", null);
    look("media");
    expect(useLobby.getState()).toMatchObject({ destination: "projects", preview: "media" });
    look(null);
    expect(useLobby.getState()).toMatchObject({ destination: "projects", preview: null });
    expect(useLobby.getState().chosen.count).toBe(1);
  });

  it("has one destination at a time: another puts the first one out, and the lift called for it", () => {
    confirm("projects", "guide", { x: 1, z: 2 });
    callLift(1);
    confirm("office", "model", null);
    expect(useLobby.getState()).toMatchObject({ destination: "office", call: null, last: "office" });
    expect(useLobby.getState().chosen).toMatchObject({ from: "model", at: null, count: 2 });
    // The same again is no new choice.
    confirm("office", "guide", { x: 0, z: 0 });
    expect(useLobby.getState().chosen.count).toBe(2);
    cancel();
    expect(useLobby.getState()).toMatchObject({ destination: null, preview: null, call: null, last: "office" });
  });

  it("ends a conversation without ending the destination, and clears both when a ride begins", () => {
    greet();
    confirm("lab", "guide", { x: 0, z: 0 });
    say("route");
    say("again");
    expect(useLobby.getState().destination).toBe("lab");
    depart();
    expect(useLobby.getState()).toMatchObject({ destination: null, preview: null, call: null, caption: null, escort: false });
  });

  it("begins once with who she is, and then asks what is needed; and tells of a floor that would not open", () => {
    greet();
    expect(useLobby.getState().line).toBe("open");
    greet();
    expect(useLobby.getState().line).toBe("again");
    miss("lab");
    greet();
    expect(useLobby.getState()).toMatchObject({ line: "unavailable", lost: "lab" });
    miss("ground");
    expect(useLobby.getState().lost).toBe("lab");
    confirm("lab", "guide", null);
    expect(useLobby.getState().lost).toBeNull();
  });

  it("leaves alone whoever asks, across floors, until they call her", () => {
    leaveAlone();
    expect(useLobby.getState()).toMatchObject({ quiet: true, caption: { id: "alone" } });
    depart();
    leave();
    expect(useLobby.getState().quiet).toBe(true);
    greet();
    expect(useLobby.getState().quiet).toBe(false);
  });

  it("numbers every turn: what an older one asked for finds another number", () => {
    greet();
    const { turn } = useLobby.getState();
    say("model");
    say("floors");
    expect(useLobby.getState().turn).toBe(turn + 2);
  });
});

describe("the reception's words", () => {
  const floorsNamed: Partial<Record<(typeof LINES)[number], FloorId>> = { ...LEADS, recommend: "projects" };

  it("are all there in the three languages: short, without a dash, and with nobody's name for a visitor", () => {
    for (const locale of LOCALES) {
      const { lobby } = DICTIONARIES[locale];
      const said = [...Object.values(lobby.lines), ...Object.values(lobby.answers), ...Object.values(lobby.requests), ...Object.values(lobby.captions), lobby.open("Stephany", ""), lobby.signs.headline, lobby.signs.read, lobby.kind];
      for (const words of said) {
        expect(words.trim().length, `${locale}: ${words}`).toBeGreaterThan(3);
        expect(words, locale).not.toMatch(/[—–]|undefined|\s{2}|Larissa/);
        expect(words.length, `${locale}: ${words}`).toBeLessThan(150);
      }
      expect(LINES.filter((line) => line !== "open").every((line) => lobby.lines[line].length > 0)).toBe(true);
      expect(REQUESTS.every((id) => lobby.requests[id].length > 0)).toBe(true);
    }
  });

  it("greets by the name the visitor gave, as they wrote it, or by none", () => {
    for (const locale of LOCALES) {
      const { open } = DICTIONARIES[locale].lobby;
      expect(open("Stephany", "")).toContain("Stephany");
      expect(open("Stephany", "")).not.toMatch(/,\s*[.!]/);
      for (const name of ["ana", "João d'Ávila-Souza", "Maria Aparecida dos Santos Lima"]) expect(open("Stephany", name)).toContain(`${name}!`);
    }
    expect(DICTIONARIES.pt.lobby.open("Stephany", "")).toBe("Oi! Sou a Stephany. Como você prefere começar?");
    expect(DICTIONARIES.pt.lobby.lines.again).toBe("Em que posso ajudar?");
    expect(DICTIONARIES.pt.lobby.lines.route).toBe("A linha no piso leva ao elevador. É só confirmar no painel.");
  });

  it("names a floor as the floor is named there, and only floors there are", () => {
    for (const locale of LOCALES) {
      const { lobby, floors } = DICTIONARIES[locale];
      for (const [line, floor] of Object.entries(floorsNamed) as [Exclude<(typeof LINES)[number], "open">, FloorId][]) {
        expect(FLOORS.some((item) => item.id === floor)).toBe(true);
        expect(lobby.lines[line].toLowerCase(), `${locale} ${line}`).toContain(floors[floor].name.toLowerCase());
      }
    }
  });

  it("asks one thing at a time", () => {
    for (const locale of LOCALES) for (const words of Object.values(DICTIONARIES[locale].lobby.lines)) expect((words.match(/\?/g) ?? []).length, words).toBeLessThanOrEqual(1);
  });

  it("quotes nobody in the slab's headline, and keeps the four sentences, each with its author and source", () => {
    for (const locale of LOCALES) {
      const { lobby, memorial, sentences } = DICTIONARIES[locale];
      expect(lobby.signs.headline).not.toMatch(/["“”]/);
      expect(lobby.signs.headline).not.toMatch(/Jobs|Turing|Huang|Ng\b/);
      const kept = REFLECTIONS.map((id) => (id === "jobs" ? memorial : sentences[id]));
      expect(kept).toHaveLength(4);
      for (const words of kept) expect(words.author.length > 3 && words.source.length > 3 && words.quote.length > 40).toBe(true);
    }
  });
});

describe("what can be used in the lobby", () => {
  it("offers the miniature, the panel of the lifts and the sentences where one stands for each, and one of them at a time", () => {
    const kinds = interactablesAt("ground").map((item) => item.kind).sort();
    expect(kinds).toEqual(["call", "lift", "lift", "memorial", "model", "reception"]);
    expect(withinReach("ground", MODEL_STAND.x, MODEL_STAND.z)?.kind).toBe("model");
    expect(withinReach("ground", CALL.stand.x, CALL.stand.z)?.kind).toBe("call");
    // Walking straight into either lift goes by nothing that asks for the key.
    HQ.lifts.centersZ.forEach((z, cabin) => {
      for (let x = 8; x < HQ.lifts.wallX; x += 0.2) expect(withinReach("ground", x, z)?.kind ?? null, `${x}, ${z}`).toBeNull();
      const [cx, , cz] = cabinSpot("ground", cabin);
      expect(withinReach("ground", cx, cz)?.kind).toBe("lift");
      expect(cabinAt(cx, cz)).toBe(cabin);
    });
  });

  it("does not offer what the visitor has their back to", () => {
    expect(withinReach("ground", MODEL_STAND.x, MODEL_STAND.z, null, [], () => false)).toBeNull();
    expect(withinReach("ground", MODEL_STAND.x, MODEL_STAND.z, null, [], (item) => item.kind === "model")?.kind).toBe("model");
  });
});

describe("the pictures one stops at", () => {
  it("have her whole beside the miniature when she has come along, and the miniature whole either way", () => {
    const camera = new PerspectiveCamera();
    const seen = (view: ReturnType<typeof miniatureView>, aspect: number, at: Vec3) => {
      camera.fov = view.fov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      camera.position.set(...view.position);
      camera.lookAt(...view.target);
      camera.updateMatrixWorld();
      return new Vector3(...at).project(camera);
    };
    const inPicture = (view: ReturnType<typeof miniatureView>, aspect: number, at: Vec3) => {
      const p = seen(view, aspect, at);
      return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1;
    };
    /** How far down the picture it is: 0 at its top edge, 1 at its foot. */
    const heightOf = (view: ReturnType<typeof miniatureView>, aspect: number, at: Vec3) => (1 - seen(view, aspect, at).y) / 2;
    for (const aspect of [1908 / 872, 1280 / 720, 1440 / 900]) {
      for (const accompanied of [false, true]) {
        const view = miniatureView(aspect, accompanied);
        for (const corner of [inMiniature([HQ.wing.west, H, 0]), inMiniature([HQ.slab.east, HQ.slab.summitY, 0]), inMiniature([HQ.arch.apexX, HQ.arch.outerApexY, 0])]) expect(inPicture(view, aspect, corner), `${aspect} ${accompanied}`).toBe(true);
      }
      // A phone held sideways: the whole of it, down to the strip with its floors, over the words in the lower half.
      if (aspect > 1.95) {
        const view = miniatureView(aspect, false, true);
        for (const corner of [inMiniature([HQ.wing.west, H, 0]), inMiniature([HQ.slab.east, HQ.slab.summitY, 0])]) expect(inPicture(view, aspect, corner)).toBe(true);
        for (const side of [-1, 1]) expect(heightOf(view, aspect, [MODEL.x1 + 0.12, MODEL.top + 0.02, MODEL.origin.z + (side * MODEL.strip.length) / 2]), `${aspect} ${side}`).toBeLessThan(0.5);
      }
      // From one shoulder to the other, and to the top of her head.
      for (const aside of [-0.28, 0.28]) expect(inPicture(miniatureView(aspect, true), aspect, [MARK.x + aside * 0.76, H + 1.66, MARK.z - aside * 0.65]), `${aspect}`).toBe(true);
    }
  });

  it("are taken from inside the room, with nothing in the way", () => {
    for (const aspect of [1908 / 872, 1440 / 900, 390 / 844, 844 / 390]) {
      for (const view of [talkingView(POST, aspect, false), talkingView(POST, aspect, true), talkingView(MARK, aspect, false), miniatureView(aspect), miniatureView(aspect, true), miniatureView(aspect, false, true)]) {
        const [x, y, z] = view.position;
        expect(cameInside({ x, z }), `${aspect}`).toBe(true);
        expect(y).toBeLessThan(H + 3);
        // Over the desk is open air; inside anything solid is not.
        expect(colliders.filter((item) => item.kind === "solid" && Math.abs(x - item.center[0]) < item.halfExtents[0] && Math.abs(y - item.center[1]) < item.halfExtents[1] && Math.abs(z - item.center[2]) < item.halfExtents[2]).map((item) => item.id)).toEqual([]);
        expect(view.fov).toBeGreaterThan(18);
        expect(view.fov).toBeLessThan(68);
      }
    }
  });
});
