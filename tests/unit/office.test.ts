import { describe, expect, it } from "vitest";
import { interactablesAt } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody, type BoxCollider } from "@/game/physics/colliders";
import { floorTreeSpots, treeReach } from "@/game/world/facade/Trees";
import { HQ } from "@/game/world/layout";
import rawFloors from "@/game/world/layout/floors.json";
import { chairFootprint, faceVector, floorById, FLOORS, ROOM, sofaFootprint } from "@/game/world/places";

const RADIUS = 0.32;
const HEIGHT = 1.75;
const office = floorById("office");
const { y } = office;
const { sofa, sofas, chair, chairs, lamp, lamps, shelving, raft, planter, planters, screens } = office.furniture;
const colliders = floorColliders().filter((collider) => collider.id.startsWith("office-"));
const byId = (id: string) => colliders.find((collider) => collider.id === `office-${id}`)!;

/** Everything a body standing at (x, z) on the office's floor would be inside of. */
const hits = (x: number, z: number, list: readonly BoxCollider[] = colliders) =>
  list.filter((collider) => overlapsBody(collider, x, y, z, RADIUS, HEIGHT)).map((collider) => collider.id);

/** What a body meets walking straight from one point of the floor to another. */
function met(from: readonly [number, number], to: readonly [number, number]): string[] {
  const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.2);
  const found = new Set<string>();
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    for (const id of hits(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t)) found.add(id);
  }
  return [...found];
}

const block = (id: string) => office.blocks.find((item) => item.id === id)!;
const contact = interactablesAt("office").find((item) => item.kind === "contact")!;

describe("the office's furniture", () => {
  it("is a room to sit and talk in: sofas, a meeting table with its chairs, shelving, trees", () => {
    expect(sofas.map((item) => item.id)).toEqual(["sofa-west", "sofa-east"]);
    expect(chairs).toHaveLength(7);
    expect(lamps).toHaveLength(2);
    expect(planters).toHaveLength(4);
    expect(shelving).not.toBeNull();
    expect(raft).not.toBeNull();
    expect(block("meeting-table")).toBeDefined();
    expect(screens.map((screen) => screen.id)).toEqual(["monitor"]);
  });

  it("is solid: sofas, chairs, lamps, planters and the shelving stop a body", () => {
    for (const item of sofas) expect(hits((item.x0 + item.x1) / 2, (item.z0 + item.z1) / 2)).toContain(`office-${item.id}`);
    for (const item of chairs) expect(hits(item.x, item.z)).toContain(`office-${item.id}`);
    for (const item of lamps) {
      expect(hits(item.x, item.z)).toContain(`office-${item.id}`);
      expect(byId(item.id).halfExtents[1] * 2).toBeCloseTo(lamp.height, 6);
    }
    for (const item of planters) expect(hits(item.x, item.z)).toContain(`office-${item.id}`);
    expect(hits((shelving!.x0 + shelving!.x1) / 2, ROOM.back + shelving!.depth / 2)).toContain("office-shelving");
    // A sofa is as wide as its seat and its back together, and as tall as the back.
    const west = byId("sofa-west");
    expect(west.center[0] - west.halfExtents[0]).toBeCloseTo(sofas[0]!.x0 - sofa.backDepth, 6);
    expect(west.center[1] + west.halfExtents[1]).toBeCloseTo(y + sofa.back, 6);
  });

  it("gives a chair the footprint of its seat and of the back behind whoever sits", () => {
    const desk = chairFootprint(chairs.find((item) => item.id === "chair-desk")!, chair);
    // It looks at the desk (-z): the back is on the window's side.
    expect(desk.x0).toBeCloseTo(-9.56, 6);
    expect(desk.x1).toBeCloseTo(-9.04, 6);
    expect(desk.z0).toBeCloseTo(-2.86, 6);
    expect(desk.z1).toBeCloseTo(-2.3, 6);
    expect(sofaFootprint(sofas[1]!, sofa.backDepth).x1).toBeCloseTo(sofas[1]!.x1 + sofa.backDepth, 6);
  });

  it("turns every chair to its table", () => {
    const desk = block("desk");
    const table = block("meeting-table");
    for (const item of chairs) {
      const target = item.id === "chair-desk" ? desk : table;
      const [, nz] = faceVector(item.facing);
      const middle = (target.z0 + target.z1) / 2;
      expect(Math.sign(middle - item.z), item.id).toBe(nz);
      expect(item.x, item.id).toBeGreaterThan(target.x0);
      expect(item.x, item.id).toBeLessThan(target.x1);
    }
  });

  it("stands inside the room, and no piece stands in another", () => {
    const pieces = [
      ...office.blocks.map((item) => ({ id: item.id, x0: item.x0, x1: item.x1, z0: item.z0, z1: item.z1 })),
      ...sofas.map((item) => ({ id: item.id, ...sofaFootprint(item, sofa.backDepth) })),
      ...chairs.map((item) => ({ id: item.id, ...chairFootprint(item, chair) })),
      ...lamps.map((item) => ({ id: item.id, x0: item.x - 0.1, x1: item.x + 0.1, z0: item.z - 0.1, z1: item.z + 0.1 })),
      ...planters.map((item) => ({ id: item.id, x0: item.x - item.size / 2, x1: item.x + item.size / 2, z0: item.z - item.size / 2, z1: item.z + item.size / 2 })),
      { id: "shelving", x0: shelving!.x0, x1: shelving!.x1, z0: ROOM.back, z1: ROOM.back + shelving!.depth },
    ];
    for (const piece of pieces) {
      expect(piece.x0, piece.id).toBeGreaterThanOrEqual(ROOM.west);
      expect(piece.x1, piece.id).toBeLessThanOrEqual(ROOM.east);
      expect(piece.z0, piece.id).toBeGreaterThanOrEqual(ROOM.back);
      expect(piece.z1, piece.id).toBeLessThanOrEqual(ROOM.front);
    }
    // A chair is drawn up to its table: its seat goes a hand under the top. Nothing else meets.
    const drawnUp = (a: string, b: string) => [a, b].some((id) => id.startsWith("chair-")) && [a, b].some((id) => id === "meeting-table" || id === "desk");
    pieces.forEach((a, index) => {
      for (const b of pieces.slice(index + 1)) {
        const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-6 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1e-6;
        if (drawnUp(a.id, b.id)) continue;
        expect(overlap, `${a.id} and ${b.id}`).toBe(false);
      }
    });
  });

  it("leaves the ways open: from each lift to the desk, between the sofas, round the meeting table", () => {
    const { lifts } = HQ;
    const stand: readonly [number, number] = [contact.position[0], contact.position[2]];
    expect(hits(...stand)).toEqual([]);
    for (const z of lifts.centersZ) {
      expect(hits(lifts.wallX - 0.6, z)).toEqual([]);
      expect(met([lifts.wallX - 2.2, z], stand), `from the lift at z = ${z}`).toEqual([]);
      expect(met([10, z], [-7.6, -5.8])).toEqual([]);
    }
    // Into the lounge from the window's side, and down it on both sides of the low table.
    const low = block("low-table");
    const [west, east] = sofas;
    const between = (west!.x1 + low.x0) / 2;
    const beside = (low.x1 + east!.x0) / 2;
    expect(met([between, west!.z1 + 1.5], [between, west!.z0])).toEqual([]);
    expect(met([beside, east!.z1 + 1.5], [beside, east!.z0])).toEqual([]);
    // Behind the sofas' backs there is still floor to walk on, and along the shelving.
    expect(met([shelving!.x0, ROOM.back + shelving!.depth + 0.6], [shelving!.x1, ROOM.back + shelving!.depth + 0.6])).toEqual([]);
    // Round the meeting table, behind its chairs, and between it and the glass.
    const table = block("meeting-table");
    const reach = chair.depth + chair.backDepth + 0.5;
    expect(met([table.x0 - 0.6, table.z0 - reach], [table.x1 + 0.6, table.z0 - reach])).toEqual([]);
    expect(met([table.x0 - 0.6, table.z1 + reach], [table.x1 + 0.6, table.z1 + reach])).toEqual([]);
    expect(met([table.x0 - 0.6, table.z0 - reach], [table.x0 - 0.6, table.z1 + reach])).toEqual([]);
    expect(met([table.x1 + 0.6, table.z0 - reach], [table.x1 + 0.6, table.z1 + reach])).toEqual([]);
    // Whoever receives stands between the desk and the window: nothing of the room is in that
    // place but the post that keeps a body from walking through him.
    expect(hits(office.host!.x, office.host!.z)).toEqual(["office-host"]);
  });

  it("hangs the raft over the sofas: above every head, in the camera's way and in nobody else's", () => {
    const slab = byId("raft");
    const under = slab.center[1] - slab.halfExtents[1];
    expect(under - y).toBeGreaterThan(HEIGHT + 1.2);
    expect(under - y).toBeLessThan(office.ceiling - 1.5);
    expect(slab.kind).toBe("solid");
    for (const item of sofas) {
      expect(item.x0).toBeGreaterThanOrEqual(raft!.x0);
      expect(item.x1).toBeLessThanOrEqual(raft!.x1);
      expect(item.z0).toBeGreaterThanOrEqual(raft!.z0);
      expect(item.z1).toBeLessThanOrEqual(raft!.z1);
    }
    expect(hits((raft!.x0 + raft!.x1) / 2, raft!.z1 - 0.3)).toEqual([]);
    // It stops short of the wall with the floor's name on it, and of what washes that wall.
    expect(raft!.x0 - ROOM.west).toBeGreaterThan(office.mural!.height);
  });

  it("stands its trees clear of the walls, the glass, the ceiling and the raft", () => {
    const spots = floorTreeSpots(office);
    expect(spots).toHaveLength(planters.length);
    planters.forEach((pot, index) => {
      const spot = spots[index]!;
      const { radius, top } = treeReach(pot.tree);
      expect(spot.indoors).toBe(true);
      expect(spot.y).toBeCloseTo(y + planter.height, 6);
      expect(pot.x - radius, pot.id).toBeGreaterThan(ROOM.west);
      expect(pot.x + radius, pot.id).toBeLessThan(ROOM.east);
      expect(pot.z - radius, pot.id).toBeGreaterThan(ROOM.back);
      expect(pot.z + radius, pot.id).toBeLessThan(ROOM.front);
      expect(planter.height + top, pot.id).toBeLessThan(office.ceiling);
      const clearOfRaft = pot.x + radius < raft!.x0 || pot.x - radius > raft!.x1 || pot.z + radius < raft!.z0 || pot.z - radius > raft!.z1;
      expect(clearOfRaft, pot.id).toBe(true);
      // Its lamp is in its planter's top, on the side of the room's middle.
      expect(Math.abs(spot.lamp[2] - pot.z)).toBeLessThan(pot.size / 2);
      expect(Math.sign(spot.lamp[2] - pot.z)).toBe(pot.z < (ROOM.back + ROOM.front) / 2 ? 1 : -1);
    });
  });

  it("says what every niche of the shelving holds, and leaves some of them empty", () => {
    const raw = (rawFloors.floors.find((floor) => floor.id === "office") as { shelving: { bays: number; tiers: number; holds: string[] } }).shelving;
    expect(raw.holds).toHaveLength(raw.tiers);
    for (const row of raw.holds) expect(row).toMatch(new RegExp(`^[BSO.]{${raw.bays}}$`));
    const all = raw.holds.join("");
    expect(all.split(".").length - 1).toBeGreaterThanOrEqual(Math.floor(all.length / 4));
    expect(all.split("B").length - 1).toBeGreaterThanOrEqual(Math.floor(all.length / 3));
    // As tall as the datum the room hangs its lights at: the raft's underside.
    expect(shelving!.height).toBeCloseTo(raft!.y, 6);
  });

  it("is the office's alone: the galleries stay rooms for looking at walls", () => {
    for (const floor of FLOORS) {
      if (floor.id === "office") continue;
      const f = floor.furniture;
      expect([f.sofas.length, f.chairs.length, f.lamps.length, f.planters.length, f.screens.length], floor.id).toEqual([0, 0, 0, 0, 0]);
      expect(f.shelving).toBeNull();
      expect(f.raft).toBeNull();
      expect(floorTreeSpots(floor)).toEqual([]);
    }
  });
});
