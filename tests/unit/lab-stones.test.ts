import { type BufferGeometry, Euler, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { approachOf, routineOf } from "@/game/staff/routines";
import { HQ } from "@/game/world/layout";
import { boulderGeometry, crystalGeometry, vaultGeometry } from "@/game/world/floors/lab/Cavern";
import { CRYSTAL_CLEAR, CRYSTALS, crystalAxis, crystalReach, DECK, HEADROOM, walkable } from "@/game/world/floors/lab/plan";

/**
 * The cavern's stone and the floor that is walked on (20 Dec 2026). Rick, of the Lab: "o
 * personagem estão passando dentro das pedras". Four of the twelve crystals came up through the
 * floor's front strip and its railing — where Leon and Iara walk round the pit, and where the
 * visitor walks — and nothing stopped a body at them. They were moved out, not fenced: a stone in
 * the only way between an arm's base and the railing leaves no way at all. What is checked here
 * is what is drawn: the meshes the cavern builds, corner by corner.
 */

/** The floor that is walked on, from the underside of its slab to over a person's head. */
const inWalked = (x: number, y: number, z: number) => x >= DECK.west && x <= DECK.east && z >= DECK.back && z <= DECK.front && y >= -DECK.thickness && y <= HEADROOM;

/** Points all over a mesh's faces that are in the walked floor's volume, and the least z of what it has at a body's height. */
function survey(geometry: BufferGeometry, grain = 12): { inside: number; least: number; first: string } {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = flat.getAttribute("position");
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let inside = 0;
  let least = Infinity;
  let first = "";
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    // A face wholly under the slab or over the headroom has nothing to say.
    if (Math.max(a.y, b.y, c.y) < -DECK.thickness || Math.min(a.y, b.y, c.y) > HEADROOM) continue;
    for (let s = 0; s <= grain; s += 1) {
      for (let t = 0; t <= grain - s; t += 1) {
        const u = s / grain;
        const w = t / grain;
        const x = a.x * (1 - u - w) + b.x * u + c.x * w;
        const y = a.y * (1 - u - w) + b.y * u + c.y * w;
        const z = a.z * (1 - u - w) + b.z * u + c.z * w;
        if (y < -DECK.thickness || y > HEADROOM) continue;
        if (x >= DECK.west && x <= DECK.east) least = Math.min(least, z);
        if (inWalked(x, y, z)) {
          inside += 1;
          first ||= `${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`;
        }
      }
    }
  }
  if (flat !== geometry) flat.dispose();
  return { inside, least, first };
}

/** The two lift cabins on this floor: from in front of their doors to their back, floor to ceiling, a little more all round. */
const CABINS = HQ.lifts.centersZ.map((z) => ({
  x0: HQ.lifts.wallX - 0.3,
  x1: HQ.lifts.wallX + HQ.lifts.wall + HQ.lifts.cabinDepth + 0.1,
  y0: -0.2,
  y1: HQ.lifts.cabinHeight + 0.1,
  z0: z - HQ.lifts.cabinWidth / 2 - 0.2,
  z1: z + HQ.lifts.cabinWidth / 2 + 0.2,
}));

/** Points all over a mesh's faces that are inside one of the cabins: rock seen from in a lift, and through its doors. */
function inCabins(geometry: BufferGeometry, grain = 8): { inside: number; first: string } {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = flat.getAttribute("position");
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let inside = 0;
  let first = "";
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    if (Math.max(a.x, b.x, c.x) < CABINS[0]!.x0 || Math.min(a.y, b.y, c.y) > CABINS[0]!.y1 || Math.max(a.y, b.y, c.y) < -0.2) continue;
    for (let s = 0; s <= grain; s += 1) {
      for (let t = 0; t <= grain - s; t += 1) {
        const u = s / grain;
        const w = t / grain;
        const x = a.x * (1 - u - w) + b.x * u + c.x * w;
        const y = a.y * (1 - u - w) + b.y * u + c.y * w;
        const z = a.z * (1 - u - w) + b.z * u + c.z * w;
        const cabin = CABINS.findIndex((box) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1 && z >= box.z0 && z <= box.z1);
        if (cabin >= 0) {
          inside += 1;
          first ||= `cabin ${cabin + 1}: ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`;
        }
      }
    }
  }
  if (flat !== geometry) flat.dispose();
  return { inside, first };
}

describe("the Lab's stone and the floor that is walked on", () => {
  it("leaves the lift cabins clear: no rock inside either, nor in their doors (Rick, 20 Dec 2026: \"um dos elevadores está bugando\")", () => {
    for (const [name, geometry] of [["vault", vaultGeometry()], ["masses", boulderGeometry()], ["crystals", crystalGeometry()]] as const) {
      const found = inCabins(geometry);
      geometry.dispose();
      expect(found.inside, `the ${name} at ${found.first}`).toBe(0);
    }
  });

  it("knows which way each crystal points: the same turn its mesh is given", () => {
    const q = new Quaternion();
    for (const crystal of CRYSTALS) {
      const drawn = new Vector3(0, 1, 0).applyQuaternion(q.setFromEuler(new Euler(crystal.lean, crystal.turn, crystal.roll, "XYZ")));
      const axis = crystalAxis(crystal);
      expect(axis.x).toBeCloseTo(drawn.x, 9);
      expect(axis.y).toBeCloseTo(drawn.y, 9);
      expect(axis.z).toBeCloseTo(drawn.z, 9);
      // Every one of them leans towards the hall, and stands in the rock under the floor's level.
      expect(axis.z).toBeLessThan(0);
      expect(crystal.sink).toBeGreaterThan(2);
    }
  });

  it("keeps every crystal beyond the front railing at a body's height, and lets the tall ones lean in over the hall above it", () => {
    for (const [index, crystal] of CRYSTALS.entries()) {
      expect(crystalReach(crystal), `crystal ${index + 1} at (${crystal.x}, ${crystal.z})`).toBeGreaterThanOrEqual(CRYSTAL_CLEAR);
      // Its foot is beyond the floor's edge too.
      expect(crystal.z - crystal.radius * crystal.flare).toBeGreaterThan(DECK.front + CRYSTAL_CLEAR);
    }
    // Monumental still: over heads, at least two of them are over the floor.
    expect(CRYSTALS.filter((crystal) => crystalReach(crystal, 40) < DECK.front - 0.2).length).toBeGreaterThanOrEqual(2);
  });

  it("draws no crystal over the walked floor, nor through its slab: the mesh is where the plan says", () => {
    const crystals = crystalGeometry();
    const found = survey(crystals);
    crystals.dispose();
    expect(found.inside, `a crystal at ${found.first}`).toBe(0);
    // The plan's round column is never less than the six-sided one that is drawn.
    const planned = Math.min(...CRYSTALS.map((crystal) => crystalReach(crystal)));
    expect(found.least).toBeGreaterThanOrEqual(planned - 0.01);
    expect(found.least).toBeGreaterThanOrEqual(CRYSTAL_CLEAR);
  });

  it("draws no rock over the walked floor: neither the masses round the hall nor the vault", () => {
    const masses = boulderGeometry();
    const vault = vaultGeometry();
    const ofMasses = survey(masses);
    const ofVault = survey(vault, 8);
    masses.dispose();
    vault.dispose();
    expect(ofMasses.inside, `a mass at ${ofMasses.first}`).toBe(0);
    expect(ofVault.inside, `the vault at ${ofVault.first}`).toBe(0);
  });

  it("sends the floor's people along the front strip, where the crystals were, with a body's room and nothing in it", () => {
    const routine = routineOf("lab");
    const places = [...routine.waypoints, ...routine.spots.flatMap((spot) => [approachOf(spot), ...(spot.meet ? [spot.meet] : []), ...(spot.asides ?? [])])];
    const strip = places.filter((place) => place.z > -3.2);
    // The way round the pit goes by the front: there are places of theirs on it.
    expect(strip.length).toBeGreaterThanOrEqual(4);
    for (const place of strip) {
      expect(walkable(place.x, place.z, 0.4), `${place.x}, ${place.z}`).toBe(true);
      for (const crystal of CRYSTALS) expect(crystalReach(crystal) - place.z).toBeGreaterThan(0.9);
    }
  });
});
