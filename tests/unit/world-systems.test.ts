import { afterEach, describe, expect, it } from "vitest";
import { AutomaticDoor } from "@/game/world/exterior/automaticDoor";
import { clearPresence, nearestPresenceDistance, setPresence } from "@/game/world/presence";

const config = { openRadius: 7, closeRadius: 8.5, travelTime: 1.6 };

/** Runs the door for `seconds` with someone at a fixed distance; returns how often the sensor flipped. */
function run(door: AutomaticDoor, distance: number | null, seconds: number): number {
  let flips = 0;
  for (let t = 0; t < seconds; t += 1 / 60) if (door.update(distance, 1 / 60)) flips += 1;
  return flips;
}

describe("AutomaticDoor", () => {
  it("stays shut while nobody is near", () => {
    const door = new AutomaticDoor(config);
    expect(run(door, null, 3)).toBe(0);
    expect(run(door, 20, 3)).toBe(0);
    expect(door.openness).toBe(0);
    expect(door.wantsOpen).toBe(false);
  });

  it("opens fully in its travel time when someone approaches, and reports the change once", () => {
    const door = new AutomaticDoor(config);
    expect(run(door, 5, 0.8)).toBe(1);
    expect(door.wantsOpen).toBe(true);
    expect(door.openness).toBeGreaterThan(0.2);
    expect(door.openness).toBeLessThan(0.8);
    run(door, 5, 1);
    expect(door.openness).toBe(1);
  });

  it("does not flutter for someone standing between the two radii", () => {
    const door = new AutomaticDoor(config);
    expect(run(door, 7.8, 3)).toBe(0);
    expect(door.openness).toBe(0);

    run(door, 5, 3);
    expect(run(door, 7.8, 3)).toBe(0);
    expect(door.openness).toBe(1);
  });

  it("closes again once everyone has left, and reverses mid-travel without jumping", () => {
    const door = new AutomaticDoor(config);
    run(door, 5, 3);
    expect(run(door, 12, 0.5)).toBe(1);
    const closing = door.openness;
    expect(closing).toBeLessThan(1);
    expect(closing).toBeGreaterThan(0);

    door.update(5, 1 / 60);
    expect(Math.abs(door.openness - closing)).toBeLessThan(0.05);
    run(door, null, 4);
    expect(door.openness).toBe(0);
  });

  it("eases both ends of the travel", () => {
    const door = new AutomaticDoor(config);
    door.update(5, 0.16);
    const early = door.openness;
    door.update(5, 0.64);
    const middle = door.openness;
    expect(early).toBeLessThan(0.05);
    expect(middle).toBeCloseTo(0.5, 5);
  });

  it("ignores negative time steps and rejects a nonsensical configuration", () => {
    const door = new AutomaticDoor(config);
    door.update(5, -3);
    expect(door.openness).toBe(0);
    expect(() => new AutomaticDoor({ openRadius: 9, closeRadius: 8, travelTime: 1 })).toThrow();
  });
});

describe("presence registry", () => {
  afterEach(() => {
    clearPresence("a");
    clearPresence("b");
  });

  it("reports nobody when empty", () => {
    expect(nearestPresenceDistance(0, 0)).toBeNull();
  });

  it("measures horizontal distance to the nearest presence, ignoring height", () => {
    setPresence("a", 3, 50, 4);
    setPresence("b", 0, 0, 20);
    expect(nearestPresenceDistance(0, 0)).toBeCloseTo(5, 6);
  });

  it("follows updates and removals", () => {
    setPresence("a", 10, 0, 0);
    setPresence("a", 1, 0, 0);
    expect(nearestPresenceDistance(0, 0)).toBeCloseTo(1, 6);
    clearPresence("a");
    expect(nearestPresenceDistance(0, 0)).toBeNull();
  });
});
