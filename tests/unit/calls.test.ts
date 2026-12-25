import { beforeEach, describe, expect, it } from "vitest";
import { HQ } from "@/game/world/layout";
import { LiftCalls } from "@/game/world/lobby/calls";
import { cabinFor, CALL, doorBefore, intoCabin, LIFT_CALL, LINE, LINE_AT_REST, sideOf, steppedInto } from "@/game/world/lobby/plan";
import { cabinSpot, doorSpot } from "@/game/world/places";
import { useLobby } from "@/store/lobby";
import { useWorld } from "@/store/world";

const DT = 1 / 60;
const PANEL = { x: CALL.stand.x, z: CALL.stand.z };
const before = (cabin: number, metres: number) => ({ x: doorSpot("ground", cabin)[0] - metres, z: doorSpot("ground", cabin)[2] });
const inside = (cabin: number) => ({ x: cabinSpot("ground", cabin)[0], z: cabinSpot("ground", cabin)[2] });

let calls: LiftCalls;
const stay = (at: { x: number; z: number }, seconds: number, calm = false) => {
  for (let t = 0; t < seconds; t += DT) calls.tick(DT, at, calm);
};
const call = () => useLobby.getState().call;
const travel = () => useWorld.getState().travel;

beforeEach(() => {
  calls = new LiftCalls();
  useLobby.setState({ destination: null, call: null, calls: 0, preview: null, chosen: { from: "model", at: null, count: 0 } });
  useWorld.setState({ place: "ground", travel: null, travelFailed: false });
});

describe("a lift called in the lobby", () => {
  it("is waited for a moment, and then it is there: one of the two, and the side said is the side it is on", () => {
    useLobby.getState().confirm("projects", "model", null);
    useLobby.getState().callLift(cabinFor(PANEL));
    expect(call()).toMatchObject({ ready: false, by: "panel" });
    stay(PANEL, LIFT_CALL.wait - 0.1);
    expect(call()!.ready).toBe(false);
    stay(PANEL, 0.2);
    expect(call()!.ready).toBe(true);
    // Facing the doors (+x), left is towards the back of the room (-z).
    expect(sideOf(0)).toBe(HQ.lifts.centersZ[0]! < HQ.lifts.centersZ[1]! ? "left" : "right");
    expect(sideOf(0)).not.toBe(sideOf(1));
  });

  it("is one call however many times it is asked for", () => {
    const { callLift } = useLobby.getState();
    callLift(1);
    stay(PANEL, 0.6);
    callLift(1);
    stay(PANEL, 0.7);
    expect(call()).toMatchObject({ cabin: 1, ready: true });
    callLift(1);
    expect(call()!.ready).toBe(true);
    expect(useLobby.getState().calls).toBe(1);
  });

  it("goes with the door the visitor walks up to: the other one stops answering", () => {
    useLobby.getState().confirm("lab", "guide", null);
    useLobby.getState().callLift(0);
    stay(PANEL, 2);
    stay(before(1, 1.2), 0.1);
    expect(call()).toMatchObject({ cabin: 1, ready: true, by: "door" });
  });

  it("is not needed by whoever goes straight to a door: it is open, and says so", () => {
    stay(before(0, 1.4), 0.1);
    expect(call()).toMatchObject({ cabin: 0, ready: true, by: "door" });
    // A few steps back it lapses; the panel's own would hold.
    stay(before(0, 3), 0.1);
    expect(call()).toBeNull();
    useLobby.getState().callLift(0);
    stay(before(0, 6), 2);
    expect(call()).toMatchObject({ cabin: 0, ready: true });
    stay({ x: CALL.x - LIFT_CALL.holds - 1, z: CALL.z }, 0.1);
    expect(call()).toBeNull();
  });

  it("asks for one ride, once the visitor is quite in, and not in the doorway", () => {
    useLobby.getState().confirm("media", "model", null);
    stay(before(1, 1), 0.2);
    // In the doorway, for as long as they like.
    stay({ x: HQ.lifts.wallX + 0.15, z: HQ.lifts.centersZ[1]! }, 4);
    expect(travel()).toBeNull();
    stay(inside(1), LIFT_CALL.stepped - 0.1);
    expect(travel()).toBeNull();
    stay(inside(1), 0.3);
    expect(travel()).toMatchObject({ to: "media", cabin: 1, dark: false });
    const asked = travel();
    stay(inside(1), 1);
    expect(travel()).toBe(asked);
  });

  it("takes whoever changes their mind on the way to the floor they have decided on last, and nobody who has given it up", () => {
    const { confirm, cancel } = useLobby.getState();
    confirm("media", "model", null);
    useLobby.getState().callLift(0);
    stay(PANEL, 2);
    confirm("office", "call", null);
    // The lift that had come is still there for the other floor.
    expect(call()).toMatchObject({ cabin: 0, ready: true });
    cancel();
    expect(call()).toBeNull();
    stay(before(0, 1), 0.2);
    stay(inside(0), 3);
    expect(travel()).toBeNull();
  });

  it("lets somebody in with no floor in mind walk out again, and calls nothing behind them", () => {
    stay(before(0, 1), 0.2);
    stay(inside(0), 2);
    expect(travel()).toBeNull();
    // Out through the same door: no "step in" is said to their back.
    stay(before(0, 1), 0.3);
    expect(call()?.cabin ?? 0).toBe(0);
    stay(before(0, 2.6), 0.1);
    expect(call()).toBeNull();
    // Come down from a floor: the same.
    calls.reset();
    stay(inside(1), 0.5);
    stay(before(1, 1), 0.3);
    expect(call()).toBeNull();
  });

  it("is quicker for somebody who asked for less movement", () => {
    useLobby.getState().callLift(0);
    stay(PANEL, LIFT_CALL.calm + 0.1, true);
    expect(call()!.ready).toBe(true);
  });
});

describe("the way to the lifts, at its end", () => {
  it("turns to the door that answered and goes in, clear of the wall between the two", () => {
    HQ.lifts.centersZ.forEach((z, cabin) => {
      const way = intoCabin(cabin);
      expect(way[0]!.at[2]).toBe(LINE.z);
      expect(way.at(-1)!.at).toEqual([HQ.lifts.wallX + LINE.into, HQ.podium.height, z]);
      // Forty-five degrees to the door's own line, and straight in from before the wall.
      const [a, b] = [way[0]!.at, way[1]!.at];
      expect(Math.abs(b[0] - a[0])).toBeCloseTo(Math.abs(b[2] - a[2]), 6);
      expect(b[2]).toBe(z);
      expect(b[0]).toBeLessThan(CALL.x - 0.3);
    });
    // The bar that lies in the floor goes to both doors, and over neither sill.
    for (const stretch of LINE_AT_REST) for (const { at } of stretch) expect(at[0]).toBeLessThanOrEqual(CALL.x + 1e-6);
  });

  it("knows who is before a door, who is in one and who is at neither", () => {
    expect(doorBefore(PANEL, 1.6)).toBe(-1);
    expect(doorBefore(before(0, 1.5), 1.6)).toBe(0);
    expect(doorBefore(inside(1), 1.6)).toBe(1);
    expect(steppedInto(before(0, 0.5))).toBe(-1);
    expect(steppedInto({ x: HQ.lifts.wallX + 0.2, z: HQ.lifts.centersZ[0]! })).toBe(-1);
    expect(steppedInto(inside(0))).toBe(0);
  });
});
