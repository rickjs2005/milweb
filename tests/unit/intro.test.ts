import { describe, expect, it } from "vitest";
import { AutomaticDoor } from "@/game/world/exterior/automaticDoor";
import { buildDistrict, DISTRICT, keptClear } from "@/game/world/city/district";
import { HQ } from "@/game/world/layout";

describe("the door, after the sequence", () => {
  it("closes behind the arrival even though the candidate stands in its keep-open range", () => {
    const door = new AutomaticDoor({ openRadius: 7, closeRadius: 8.5, travelTime: 1.6 });
    const run = (distance: number | null, seconds: number) => {
      for (let t = 0; t < seconds; t += 0.1) door.update(distance, 0.1);
    };
    run(2, 2);
    expect(door.openness).toBe(1);
    // The arrival is gone; whoever is being chosen stands 7.6 m away.
    run(7.6, 3);
    expect(door.wantsOpen).toBe(true);
    door.release();
    run(7.6, 3);
    expect(door.wantsOpen).toBe(false);
    expect(door.openness).toBe(0);
    // It is still a door: walk up to it and it opens.
    run(6, 2);
    expect(door.openness).toBe(1);
  });
});

describe("the city", () => {
  const towers = buildDistrict();

  it("is the same city for everybody, and a size a laptop draws without noticing", () => {
    expect(buildDistrict()).toEqual(towers);
    expect(towers.length).toBeGreaterThan(600);
    expect(towers.length).toBeLessThan(1600);
  });

  it("leaves the headquarters its block and the boulevard its width", () => {
    const { compound, boulevard } = DISTRICT;
    for (const tower of towers) {
      const corners = [
        [tower.x - tower.width / 2, tower.z - tower.depth / 2],
        [tower.x + tower.width / 2, tower.z + tower.depth / 2],
      ] as const;
      for (const [x, z] of corners) {
        const inCompound = x > compound.west && x < compound.east && z > compound.south && z < compound.north;
        expect(inCompound, `tower at ${tower.x.toFixed(0)}, ${tower.z.toFixed(0)}`).toBe(false);
        if (z > compound.north) expect(Math.abs(x)).toBeGreaterThanOrEqual(boulevard);
      }
    }
    // The compound holds the whole of the building's own ground.
    expect(compound.east).toBeGreaterThanOrEqual(HQ.plaza.halfWidth);
    expect(compound.north).toBeGreaterThan(HQ.plaza.farZ);
    expect(compound.south).toBeLessThan(HQ.podium.backZ);
    expect(keptClear(0, 0)).toBe(true);
    expect(keptClear(0, compound.north + 200)).toBe(true);
    expect(keptClear(boulevard + 20, compound.north + 200)).toBe(false);
  });

  it("stands no tower in a street", () => {
    const { cell, street } = DISTRICT;
    const lot = cell - street;
    // Streets run on x = 30 + 60k and z = -20 + 60k (the avenue, z = 220, is one of them).
    const toStreet = (value: number, first: number) => {
      const offset = (((value - first) % cell) + cell) % cell;
      return Math.min(offset, cell - offset);
    };
    expect(toStreet(DISTRICT.avenueZ, -20)).toBe(0);
    for (const tower of towers) {
      expect(tower.width).toBeLessThanOrEqual(lot);
      expect(tower.depth).toBeLessThanOrEqual(lot);
      // Its walls stop at the kerb, on every side.
      expect(toStreet(tower.x, 30) - tower.width / 2, `x of tower at ${tower.x.toFixed(0)}`).toBeGreaterThanOrEqual(street / 2 - 1e-6);
      expect(toStreet(tower.z, -20) - tower.depth / 2, `z of tower at ${tower.z.toFixed(0)}`).toBeGreaterThanOrEqual(street / 2 - 1e-6);
    }
  });

  it("is tallest along the avenue, and all of it taller than a house", () => {
    const glass = towers.filter((tower) => tower.glass);
    const ordinary = towers.filter((tower) => !tower.glass);
    expect(glass.length).toBeGreaterThan(40);
    expect(ordinary.length).toBeGreaterThan(glass.length);
    const mean = (list: typeof towers) => list.reduce((sum, tower) => sum + tower.height, 0) / list.length;
    expect(mean(glass)).toBeGreaterThan(mean(ordinary) * 1.8);
    expect(Math.min(...towers.map((tower) => tower.height))).toBeGreaterThanOrEqual(14);
    expect(Math.max(...towers.map((tower) => tower.height))).toBeLessThan(230);
    // Much taller than the headquarters: it is the low, heavy thing among towers.
    expect(mean(glass)).toBeGreaterThan(HQ.facade.top * 2.5);
  });
});
