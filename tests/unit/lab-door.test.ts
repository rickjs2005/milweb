import { describe, expect, it } from "vitest";
import { DOOR_TIMES, doorSections, GenesisDoor, NOBODY, senseDoor, type DoorSenses } from "@/game/world/floors/lab/genesisDoor";
import { GENESIS } from "@/game/world/floors/lab/plan";

/**
 * The door of Project Genesis (the brief of 20 Dec 2026, "Acesso ao Genesis 07"): asked for once, it
 * releases, opens, stays open while anybody is by it, and closes two seconds after; whoever comes while
 * it closes has it open again from where it was; from inside it opens without asking.
 */

const run = (door: GenesisDoor, seconds: number, senses: DoorSenses = NOBODY) => {
  const events: string[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const event = door.update(1 / 60, senses);
    if (event) events.push(event);
  }
  return events;
};
const at = (senses: Partial<DoorSenses>): DoorSenses => ({ ...NOBODY, ...senses });

describe("the Genesis door", () => {
  it("is shut, and opens only for whoever asks from the hall — standing at it is not asking", () => {
    const door = new GenesisDoor();
    expect(run(door, 3, at({ outside: true, sill: true }))).toEqual([]);
    expect(door.state).toBe("closed");
    expect(door.request()).toBe(true);
    const events = run(door, DOOR_TIMES.release + DOOR_TIMES.travel + 0.2, at({ outside: true }));
    expect(events).toEqual(["granted", "opening"]);
    expect(door.state).toBe("open");
    expect(door.width).toBeCloseTo(GENESIS.door.x1 - GENESIS.door.x0, 6);
  });

  it("takes a request once: asked again while it lets the visitor in, the reader does not fire twice", () => {
    const door = new GenesisDoor();
    expect(door.request()).toBe(true);
    expect(door.request()).toBe(false);
    const events = run(door, 0.1);
    expect(door.request()).toBe(false);
    events.push(...run(door, 2, at({ outside: true })));
    expect(events.filter((event) => event === "granted")).toHaveLength(1);
    expect(door.request()).toBe(false);
  });

  it("stays open while anybody, or the camera, is by it, and closes two seconds after they have gone", () => {
    const door = new GenesisDoor();
    door.request();
    run(door, 2);
    expect(door.state).toBe("open");
    for (const someone of [{ sill: true }, { inside: true }, { outside: true }, { agent: true }, { camera: true }]) {
      run(door, 5, at(someone));
      expect(door.state, JSON.stringify(someone)).toBe("open");
    }
    run(door, DOOR_TIMES.linger - 0.2);
    expect(door.state).toBe("open");
    const events = run(door, 0.4);
    expect(events).toEqual(["closing"]);
    expect(run(door, DOOR_TIMES.travel + 0.1)).toEqual(["shut"]);
    expect(door.state).toBe("closed");
    expect(door.progress).toBe(0);
  });

  it("opens again from where it had got to when somebody comes while it closes", () => {
    const door = new GenesisDoor();
    door.request();
    run(door, 2);
    for (let frames = 0; door.state !== "closing" && frames < 1000; frames += 1) door.update(1 / 60, NOBODY);
    run(door, DOOR_TIMES.travel * 0.45);
    expect(door.state).toBe("closing");
    const halfway = door.progress;
    expect(halfway).toBeGreaterThan(0.3);
    expect(halfway).toBeLessThan(0.8);
    door.update(1 / 60, at({ sill: true }));
    expect(door.state).toBe("opening");
    // It does not start over from shut: it goes on from where it was.
    door.update(1 / 60, at({ sill: true }));
    expect(door.progress).toBeGreaterThan(halfway - 0.05);
    run(door, DOOR_TIMES.travel, at({ sill: true }));
    expect(door.state).toBe("open");
  });

  it("opens from inside as the visitor comes to it, without asking, and for the floor's people on their way through", () => {
    for (const someone of [{ inside: true }, { agent: true }]) {
      const door = new GenesisDoor();
      expect(run(door, DOOR_TIMES.travel + 0.1, at(someone))[0]).toBe("opening");
      expect(door.state).toBe("open");
    }
  });

  it("senses the camera in the leaves' sweep, or looking at the visitor through the doorway — not beside it", () => {
    const middle = (GENESIS.door.x0 + GENESIS.door.x1) / 2;
    // Down the way in, looking further in: the camera behind, out in the hall, sees them through the door.
    expect(senseDoor({ x: middle, z: GENESIS.z1 - 4.5 }, { x: middle, y: 2.4, z: GENESIS.z1 + 1.2 }, []).camera).toBe(true);
    // Turned toward the room: the camera came in with them.
    expect(senseDoor({ x: middle, z: GENESIS.z1 - 4.5 }, { x: middle - 0.8, y: 2.4, z: GENESIS.z1 - 3.0 }, []).camera).toBe(false);
    // The camera in the sweep itself.
    expect(senseDoor(null, { x: middle, y: 1.6, z: GENESIS.z1 - 0.25 }, []).camera).toBe(true);
    // Seen across the wall beside the door, not through it (the line passes the opening by): nothing.
    expect(senseDoor({ x: GENESIS.door.x1 + 1.5, z: GENESIS.z1 - 1.0 }, { x: GENESIS.door.x1 + 1.5, y: 2.4, z: GENESIS.z1 + 3.0 }, []).camera).toBe(false);
    // Over the head of the door: the line passes above the opening.
    expect(senseDoor({ x: middle, z: GENESIS.z1 + 0.6 }, { x: middle, y: 9.0, z: GENESIS.z1 - 0.9 }, []).camera).toBe(false);
  });

  it("is quicker with reduced motion, and the leaves still go the whole way", () => {
    const door = new GenesisDoor(true);
    door.request();
    run(door, DOOR_TIMES.calm.release + DOOR_TIMES.calm.travel + 0.05);
    expect(door.state).toBe("open");
    expect(door.open).toBe(1);
  });

  it("has leaves that meet in the middle shut, and stand in the walls either side open", () => {
    const { x0, x1 } = GENESIS.door;
    const shut = doorSections(0);
    const spans = shut.map((section) => [section.x - section.width / 2, section.x + section.width / 2] as const);
    expect(spans[0]![0]).toBeCloseTo(x0, 6);
    expect(spans[3]![1]).toBeCloseTo(x1, 6);
    for (let i = 1; i < 4; i += 1) expect(spans[i]![0]).toBeCloseTo(spans[i - 1]![1], 6);
    const open = doorSections(1);
    for (const section of open) {
      const [a, b] = [section.x - section.width / 2, section.x + section.width / 2];
      // Wholly out of the doorway, and inside the wall's length either side of it.
      expect(b <= x0 + 1e-6 || a >= x1 - 1e-6).toBe(true);
      expect(a).toBeGreaterThanOrEqual(GENESIS.x0 - 1e-6);
      // In the wall's thickness, between the hall and the passage.
      expect(section.z).toBeLessThan(GENESIS.z1);
      expect(section.z).toBeGreaterThan(GENESIS.z1 - GENESIS.face);
    }
  });
});
