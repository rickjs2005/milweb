import { describe, expect, it } from "vitest";
import { DprGovernor, type DprGovernorOptions } from "@/game/quality/dpr-governor";

// 1600 ms windows and frame times that divide them exactly, so every window closes on a
// frame boundary and no half-measured window leaks from one phase of a test into the next.
const WINDOW_MS = 1600;
const SLOW = 32; // 31 fps — below the 45 fps floor of the target
const CRAWL = 50; // 20 fps
const BAND = 20; // 50 fps — inside the hysteresis band
const FAST = 16; // 62 fps

const governorFor = (options: Omit<DprGovernorOptions, "windowMs">) =>
  new DprGovernor({ ...options, windowMs: WINDOW_MS });

/** Feeds whole measurement windows at a steady frame time and returns every ratio change. */
function feed(governor: DprGovernor, frameMs: number, windows: number): number[] {
  const changes: number[] = [];
  for (let frame = 0; frame < (WINDOW_MS / frameMs) * windows; frame += 1) {
    const next = governor.sample(frameMs);
    if (next !== null) changes.push(next);
  }
  return changes;
}

describe("DprGovernor", () => {
  it("starts at the highest ratio the device and the tier allow", () => {
    expect(governorFor({ min: 0.75, max: 1.5, deviceDpr: 2 }).dpr).toBe(1.5);
    expect(governorFor({ min: 0.75, max: 1.5, deviceDpr: 1 }).dpr).toBe(1);
    expect(governorFor({ min: 1, max: 2, deviceDpr: 0.8 }).dpr).toBe(1);
  });

  it("holds still while the frame rate is healthy and already at the ceiling", () => {
    const governor = governorFor({ min: 0.75, max: 1.5, deviceDpr: 1.5 });
    expect(feed(governor, FAST, 8)).toEqual([]);
    expect(governor.dpr).toBe(1.5);
  });

  it("lowers resolution one step per slow window, never below the floor", () => {
    const governor = governorFor({ min: 0.75, max: 1.5, deviceDpr: 1.5 });
    const changes = feed(governor, SLOW, 12);
    expect(changes.length).toBeGreaterThan(1);
    expect(changes).toEqual([...changes].sort((a, b) => b - a));
    expect(governor.dpr).toBe(0.75);
  });

  it("raises resolution again only after three good windows in a row", () => {
    const governor = governorFor({ min: 0.75, max: 1.5, deviceDpr: 1.5 });
    feed(governor, SLOW, 2);
    const lowered = governor.dpr;
    expect(lowered).toBeLessThan(1.5);

    expect(feed(governor, FAST, 2)).toEqual([]);
    const raised = feed(governor, FAST, 1);
    expect(raised).toHaveLength(1);
    expect(raised[0]).toBeGreaterThan(lowered);
    expect(raised[0]).toBeLessThanOrEqual(1.5);
  });

  it("takes back a raise that costs the rate, and does not try again for a while, longer each time", () => {
    const governor = governorFor({ min: 0.75, max: 1.5, deviceDpr: 1.5 });
    feed(governor, SLOW, 3);
    const steady = governor.dpr;
    const [raised] = feed(governor, FAST, 3);
    expect(raised).toBeCloseTo(steady + 0.1, 9);
    // One window in the band at the higher ratio is enough to know.
    expect(feed(governor, BAND, 1)).toEqual([steady]);
    expect(feed(governor, FAST, 19)).toEqual([]);
    // Tried again after a rest, and taken back again: the next rest is twice as long.
    const [again] = feed(governor, FAST, 1);
    expect(again).toBeCloseTo(steady + 0.1, 9);
    expect(feed(governor, BAND, 1)).toEqual([steady]);
    expect(feed(governor, FAST, 39)).toEqual([]);
    expect(feed(governor, FAST, 1)).toHaveLength(1);
    // Far too slow, it goes further down than where it was, as ever.
    expect(feed(governor, SLOW, 1)[0]).toBeLessThan(steady);
  });

  it("keeps a raise that costs nothing, and tries at once on another floor", () => {
    const governor = governorFor({ min: 0.75, max: 1.5, deviceDpr: 1.5 });
    feed(governor, SLOW, 3);
    const steady = governor.dpr;
    // (Held, it goes on up, three good windows at a time.)
    expect(feed(governor, FAST, 6)).toHaveLength(2);
    expect(governor.dpr).toBeCloseTo(steady + 0.2, 9);
    feed(governor, BAND, 1);
    expect(feed(governor, FAST, 10)).toEqual([]);
    governor.relax();
    expect(feed(governor, FAST, 1)).toHaveLength(1);
  });

  it("does nothing inside the hysteresis band", () => {
    const governor = governorFor({ min: 0.75, max: 1.5, deviceDpr: 1.5 });
    feed(governor, SLOW, 1);
    const settled = governor.dpr;
    expect(feed(governor, BAND, 10)).toEqual([]);
    expect(governor.dpr).toBe(settled);
  });

  it("ignores hitches such as a hidden tab", () => {
    const governor = governorFor({ min: 0.75, max: 1.5, deviceDpr: 1.5 });
    for (let i = 0; i < 20; i += 1) expect(governor.sample(4000)).toBeNull();
    expect(governor.dpr).toBe(1.5);
    expect(governor.struggling).toBe(false);
  });

  it("reports a struggling device only after staying slow at the floor", () => {
    const governor = governorFor({ min: 0.6, max: 1, deviceDpr: 1 });
    feed(governor, CRAWL, 4);
    expect(governor.dpr).toBe(0.6);
    expect(governor.struggling).toBe(false);

    feed(governor, CRAWL, 3);
    expect(governor.struggling).toBe(true);

    feed(governor, FAST, 1);
    expect(governor.struggling).toBe(false);
  });

  it("only moves on the 0.05 grid", () => {
    const governor = governorFor({ min: 0.6, max: 2, deviceDpr: 2 });
    for (const value of feed(governor, SLOW, 12)) {
      expect(Math.abs(value * 20 - Math.round(value * 20))).toBeLessThan(1e-9);
    }
  });

  it("after an automatic step down, starts where the last governor was, inside its own range", () => {
    // A high tier that gave up at its floor (1.0) becomes medium (0.75 to 1.75): not back to 1.75.
    expect(governorFor({ min: 0.75, max: 1.75, deviceDpr: 2, start: 1 }).dpr).toBe(1);
    // Never above the new ceiling, never below the new floor.
    expect(governorFor({ min: 0.6, max: 1.25, deviceDpr: 2, start: 1.6 }).dpr).toBe(1.25);
    expect(governorFor({ min: 0.75, max: 1.75, deviceDpr: 2, start: 0.5 }).dpr).toBe(0.75);
    // From there it climbs back as before when the frames allow it.
    const governor = governorFor({ min: 0.75, max: 1.75, deviceDpr: 2, start: 1 });
    expect(feed(governor, FAST, 8).at(-1) ?? 1).toBeGreaterThan(1);
  });

  it("exposes the last measured frame rate", () => {
    const governor = governorFor({ min: 0.75, max: 1.5, deviceDpr: 1 });
    expect(governor.fps).toBe(0);
    feed(governor, BAND, 1);
    expect(governor.fps).toBeCloseTo(50, 5);
  });
});
