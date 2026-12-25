import { describe, expect, it } from "vitest";
import { doorLeafCollider, exteriorColliders, GROUNDS, overlapsBody, type BoxCollider } from "@/game/physics/colliders";
import { HQ, STAIRS_BOTTOM_Z } from "@/game/world/layout";
import { GREETER_SPOT } from "@/game/world/lobby/Greeter";
import { zoneAt } from "@/game/world/zones";

const RADIUS = 0.32;
const HEIGHT = 1.75;
const colliders = exteriorColliders();
const byId = (id: string) => colliders.find((collider) => collider.id === id)!;

/** Everything a body standing at (x, feetY, z) would be inside of. */
const hits = (x: number, feetY: number, z: number, list: readonly BoxCollider[] = colliders) =>
  list.filter((collider) => overlapsBody(collider, x, feetY, z, RADIUS, HEIGHT)).map((collider) => collider.id);

describe("the lobby's furniture", () => {
  const H = HQ.podium.height;
  const { decor } = HQ.reception;

  it("is solid: sofas, table, bench and planters stop a body", () => {
    for (const sofa of decor.sofas) {
      expect(hits((sofa.x0 + sofa.x1) / 2, H, (sofa.z0 + sofa.z1) / 2)).toContain(sofa.id);
    }
    expect(hits((decor.table.x0 + decor.table.x1) / 2, H, (decor.table.z0 + decor.table.z1) / 2)).toContain("lounge-table");
    expect(hits((decor.bench.x0 + decor.bench.x1) / 2, H, (decor.bench.z0 + decor.bench.z1) / 2)).toContain("lobby-bench");
    for (const planter of decor.planters) expect(hits(planter.x, H, planter.z)).toContain(planter.id);
  });

  it("keeps the working side of the desk to whoever works there, and the receptionist on the visitors' side of it", () => {
    const { desk, backZ } = HQ.reception;
    const behind = desk.backZ - 0.8;
    for (const x of [-2, 0, 2]) {
      expect(hits(x, H, behind)).toContain("desk-post");
      expect(hits(x, H, (desk.backZ + backZ) / 2)).toContain("desk-post");
    }
    // Beside the desk the floor is open as far as the back wall.
    expect(hits(desk.halfWidth + 0.6, H, behind)).toEqual([]);
    expect(hits(-desk.halfWidth - 0.6, H, behind)).toEqual([]);
    // Where she stands is open floor: she has a body of her own there (staff/link.ts), that goes with her.
    expect(hits(GREETER_SPOT[0], H, GREETER_SPOT[2])).toEqual([]);
    expect(byId("desk-post").kind).toBe("bounds");
  });

  it("leaves a way round the reading table: in from the hall, from the miniature, and past either sofa", () => {
    const { table, reading, sofas } = decor;
    const [slab, window] = sofas;
    const middle = { x: (table.x0 + table.x1) / 2, z: (table.z0 + table.z1) / 2 };
    // Where one stands to read, and along each side of the table.
    expect(hits(reading.stand.x, H, reading.stand.z)).toEqual([]);
    expect(hits(middle.x, H, (table.z1 + window!.z0) / 2)).toEqual([]);
    expect(hits((slab!.x1 + table.x0) / 2, H, middle.z)).toEqual([]);
    for (let z = HQ.reception.model.z1 + 0.5; z < table.z0 - 0.4; z += 0.2) expect(hits(middle.x, H, z), `z=${z.toFixed(1)}`).toEqual([]);
    // From the hall straight to it.
    for (let x = -5; x > reading.stand.x; x -= 0.4) expect(hits(x, H, reading.stand.z), `x=${x.toFixed(1)}`).toEqual([]);
    // The bookcase and the block its lamp stands on are things, and not pictures of them.
    expect(hits((reading.side.x0 + reading.side.x1) / 2, H, (reading.side.z0 + reading.side.z1) / 2)).toContain("reading-side");
    expect(byId("reading-shelf").kind).toBe("solid");
  });

  it("stands on the lobby's floor, clear of the axis, of the lifts and of the memorial", () => {
    const { reception, lifts, memorial } = HQ;
    const solids = [...decor.sofas, decor.table, decor.bench];
    for (const item of solids) {
      // Nothing between the doors and the desk: as wide a way as the plaza's two lines mark.
      expect(Math.min(Math.abs(item.x0), Math.abs(item.x1))).toBeGreaterThan(HQ.axisLights.x + 0.9);
      // Off the side walls; but for the sofa of the slab, which has its back to it.
      if (!("along" in item) || item.along === "x") expect(Math.max(Math.abs(item.x0), Math.abs(item.x1))).toBeLessThan(reception.halfWidth - 0.9);
      else expect(item.x0 - decor.sofa.backDepth).toBeGreaterThan(-reception.halfWidth + memorial.thickness);
      expect(item.z1).toBeLessThan(-0.9);
    }
    for (const planter of decor.planters) {
      expect(Math.abs(planter.x) - planter.size / 2).toBeGreaterThan(HQ.axisLights.x + 0.3);
      // A tree's crown is about a third of its height to each side: it stays off the glass and the walls.
      const crown = planter.tree * 0.36;
      expect(planter.z + crown, planter.id).toBeLessThan(0);
      expect(Math.abs(planter.x) + crown, planter.id).toBeLessThan(reception.halfWidth);
    }
    // The way to each lift, and the place one stands at before the miniature, are open floor.
    for (const z of lifts.centersZ) {
      expect(hits(lifts.wallX - 2.2, H, z)).toEqual([]);
      expect(hits(lifts.wallX - 0.6, H, z)).toEqual([]);
    }
    expect(hits(reception.model.stand.x, H, reception.model.stand.z)).toEqual([]);
    expect(hits(0, H, reception.desk.frontZ + 1.1)).toEqual([]);
    // The miniature is walked round, and so is the bench by the back wall.
    const { model } = reception;
    expect(hits((model.x0 + model.x1) / 2, H, (model.z0 + model.z1) / 2)).toContain("model");
    expect(hits((memorial.bench.x0 + memorial.bench.x1) / 2, H, (memorial.bench.z0 + memorial.bench.z1) / 2)).toContain("memorial-bench");
  });
});

describe("exterior colliders", () => {
  it("have unique ids and positive sizes", () => {
    expect(new Set(colliders.map((collider) => collider.id)).size).toBe(colliders.length);
    for (const collider of colliders) {
      for (const half of collider.halfExtents) expect(half, collider.id).toBeGreaterThan(0);
    }
  });

  it("leave the whole approach free: plaza, terrace, portal, reception", () => {
    const H = HQ.podium.height;
    for (let z = 44; z > STAIRS_BOTTOM_Z + 0.5; z -= 0.5) expect(hits(0, 0, z), `plaza z=${z}`).toEqual([]);
    for (let z = HQ.podium.frontZ - 0.5; z > HQ.doors.z + 0.5; z -= 0.25) expect(hits(0, H, z), `terrace z=${z}`).toEqual([]);
    // Past the door line (the leaves themselves are animated, not in this list).
    expect(hits(0, H, HQ.doors.z)).toEqual([]);
    for (let z = -3.5; z > HQ.reception.desk.frontZ + 0.6; z -= 0.5) expect(hits(0, H, z), `reception z=${z}`).toEqual([]);
    expect(hits(6, H, -10)).toEqual([]);
    expect(hits(-6, H, -15)).toEqual([]);
    // The lobby runs the width of the arch, beside the vestibule too.
    expect(hits(9, H, -1.4)).toEqual([]);
    expect(hits(-13, H, -8)).toEqual([]);
    // Under the arch the terrace is open: the slabs are overhead.
    expect(hits(8, H, 3)).toEqual([]);
    expect(hits(-11, H, 3)).toEqual([]);
    expect(hits(15, H, 4)).toEqual([]);
  });

  it("put the top of the ramp on the terrace edge and its foot on the plaza", () => {
    const ramp = byId("stairs");
    const [, cy, cz] = ramp.center;
    const [, thickness, halfLength] = ramp.halfExtents;
    const pitch = ramp.pitch!;
    const surface = (along: number): [number, number] => [
      cy + Math.cos(pitch) * thickness + Math.sin(pitch) * -along,
      cz + Math.sin(pitch) * thickness + Math.cos(pitch) * along,
    ];
    const [topY, topZ] = surface(-halfLength);
    const [footY, footZ] = surface(halfLength);
    expect(topY).toBeCloseTo(HQ.podium.height, 3);
    expect(topZ).toBeCloseTo(HQ.podium.frontZ, 3);
    expect(footY).toBeCloseTo(0, 3);
    expect(footZ).toBeCloseTo(STAIRS_BOTTOM_Z, 3);
    // Gentle enough to walk up.
    expect(pitch).toBeLessThan((30 * Math.PI) / 180);
  });

  it("make the podium a wall where there are no stairs", () => {
    expect(hits(15, 0, HQ.podium.frontZ - 0.1)).toContain("podium");
    expect(hits(15, HQ.podium.height, HQ.podium.frontZ - 0.6)).toEqual([]);
  });

  it("block the concrete, the glazing, the desk and the benches", () => {
    const H = HQ.podium.height;
    expect(hits(-20, H, -0.2)).toContain("mass-left");
    expect(hits(20, H, -10)).toContain("mass-right");
    expect(hits(0, H, -18)).toContain("mass-back");
    // The glass wall of the lobby either side of the vestibule, and the vestibule's own steel.
    expect(hits(8, H, 0)).toContain("atrium-right");
    expect(hits(-8, H, 0)).toContain("atrium-left");
    expect(hits(4.6, H, -1.3)).toContain("vestibule-right");
    expect(hits(-4.6, H, -1.3)).toContain("vestibule-left");
    // What stands in front of the glass: the feet of the arch, the wing, the slab, the wall with the name.
    expect(hits(-16, H, 1)).toContain("arch-foot-left");
    expect(hits(16, H, 1)).toContain("arch-foot-right");
    expect(hits(-23, H, 0.5)).toContain("wing");
    expect(hits(22, H, 0.5)).toContain("slab");
    expect(hits(-20, H, 5.8)).toContain("sign-wall");
    expect(hits(3, H, -HQ.portal.depth)).toContain("sidelight-right");
    expect(hits(-3, H, -HQ.portal.depth)).toContain("sidelight-left");
    expect(hits(0, H, -13)).toContain("desk");
    expect(hits(HQ.benches.x, 0, HQ.benches.z[0]!)).toContain("bench-right-1");
    expect(hits(-HQ.stairs.halfWidth - 0.9, 0, 8)).toContain("cheek-left");
  });

  it("let the camera see through glass but not through concrete", () => {
    const kinds = Object.fromEntries(colliders.map((collider) => [collider.id, collider.kind]));
    expect(kinds["sidelight-left"]).toBe("glass");
    expect(kinds["atrium-left"]).toBe("glass");
    expect(kinds["atrium-right"]).toBe("glass");
    expect(kinds["slab"]).toBe("solid");
    expect(kinds["arch-foot-left"]).toBe("solid");
    expect(kinds["mass-left"]).toBe("solid");
    expect(kinds["desk"]).toBe("solid");
    expect(kinds["bounds-front"]).toBe("bounds");
  });

  it("fence the grounds on all four sides, well clear of the plaza", () => {
    for (const side of ["left", "right", "front", "back"]) expect(byId(`bounds-${side}`).kind).toBe("bounds");
    expect(GROUNDS.halfWidth).toBeGreaterThan(HQ.plaza.halfWidth + 5);
    expect(GROUNDS.farZ).toBeGreaterThan(HQ.plaza.farZ + 5);
    expect(hits(GROUNDS.halfWidth + 0.2, 0, 20)).toContain("bounds-right");
    expect(hits(0, 0, GROUNDS.farZ + 0.2)).toContain("bounds-front");
  });
});

describe("door leaves", () => {
  it("close the opening completely when shut", () => {
    const leaves = [doorLeafCollider(-1), doorLeafCollider(1)];
    const H = HQ.podium.height;
    for (let x = -HQ.doors.leafWidth + 0.05; x < HQ.doors.leafWidth; x += 0.1) {
      expect(hits(x, H, HQ.doors.z, leaves).length, `x=${x}`).toBeGreaterThan(0);
    }
    expect(leaves[0]!.kind).toBe("glass");
  });

  it("clear the opening once slid by their travel", () => {
    const slid = ([-1, 1] as const).map((side) => {
      const leaf = doorLeafCollider(side);
      return { ...leaf, center: [leaf.center[0] + side * HQ.doors.travel, leaf.center[1], leaf.center[2]] as const };
    });
    const clearHalfWidth = HQ.doors.travel - RADIUS - 0.05;
    expect(clearHalfWidth).toBeGreaterThan(0.8);
    for (let x = -clearHalfWidth; x <= clearHalfWidth; x += 0.1) {
      expect(hits(x, HQ.podium.height, HQ.doors.z, slid), `x=${x}`).toEqual([]);
    }
  });
});

describe("zoneAt", () => {
  it("names where a visitor is standing", () => {
    expect(zoneAt(0, 30)).toBe("plaza");
    expect(zoneAt(0, 7.5)).toBe("stairs");
    expect(zoneAt(0, 3)).toBe("terrace");
    expect(zoneAt(15, 3)).toBe("terrace");
    expect(zoneAt(0, -1)).toBe("portal");
    expect(zoneAt(0, -10)).toBe("reception");
    // Beside the vestibule one is already in the lobby; beyond its walls, in the building's mass.
    expect(zoneAt(9, -1)).toBe("reception");
    expect(zoneAt(-13, -1)).toBe("reception");
    expect(zoneAt(20, -1)).toBe("grounds");
    expect(zoneAt(40, 30)).toBe("grounds");
    expect(zoneAt(0, 58)).toBe("grounds");
    expect(zoneAt(15, 7.5)).toBe("plaza");
  });
});
