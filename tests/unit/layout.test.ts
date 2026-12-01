import { describe, expect, it } from "vitest";
import { ENTRANCE, groundHeight, HQ, insideBuildingMass, STAIRS_BOTTOM_Z } from "@/game/world/layout";
import { ARCH_LEFT, ARCH_RIGHT, INNER_LINES, SKYLINE, SLAB, WING, WING_GLASS, archTop, archUnderside, insideOutline } from "@/game/world/layout/massing";

const onModule = (value: number, module = HQ.module) => {
  const steps = value / module;
  return Math.abs(steps - Math.round(steps)) < 1e-6;
};

describe("headquarters layout", () => {
  it("keeps the building on the 0.9 m module, so drawn joints land on real edges", () => {
    const { facade, portal, podium, reception, arch, wing, slab, signWall } = HQ;
    for (const value of [
      facade.halfWidth,
      portal.halfWidth,
      portal.depth,
      podium.frontZ,
      reception.halfWidth,
      reception.backZ,
      arch.apexX,
      arch.left.outerX,
      arch.left.innerX,
      arch.right.innerX,
      arch.right.outerX,
      arch.frontZ,
      wing.west,
      wing.east,
      wing.apexX,
      wing.eaveZ,
      wing.roof,
      slab.footX,
      slab.east,
      slab.summitX,
      slab.tipX,
      slab.frontZ,
      signWall.west,
      signWall.east,
    ]) {
      expect(onModule(value), `${value} is off the module`).toBe(true);
    }
    // Heights count modules from the top of the podium.
    for (const height of [portal.top, reception.ceiling, arch.outerApexY, arch.innerApexY, wing.apexY, wing.eastY, slab.summitY, slab.tipY, slab.shoulderY, facade.top, signWall.top]) {
      expect(onModule(height - podium.height), `${height} is off the module`).toBe(true);
    }
  });

  it("makes the stairs climb exactly to the podium", () => {
    expect(HQ.stairs.risers * HQ.stairs.rise).toBeCloseTo(HQ.podium.height, 6);
    expect(STAIRS_BOTTOM_Z).toBeCloseTo(HQ.podium.frontZ + 5 * HQ.stairs.tread, 6);
    expect(STAIRS_BOTTOM_Z).toBeLessThan(HQ.cheek.frontZ);
  });

  it("fits the doors inside the vestibule and lets them slide clear of the opening", () => {
    const { doors, portal, podium } = HQ;
    expect(doors.leafWidth * 2).toBeLessThan(portal.halfWidth * 2);
    expect(doors.travel).toBeLessThanOrEqual(doors.leafWidth);
    // Open leaves park in front of the side lights, still inside the vestibule.
    expect(doors.leafWidth + doors.travel).toBeLessThan(portal.halfWidth);
    // As tall as the vestibule and no taller: the leaves run up to its ceiling.
    expect(podium.height + doors.height).toBeLessThanOrEqual(portal.top + 1e-9);
    expect(doors.z).toBeGreaterThan(-portal.depth);
    expect(doors.z).toBeLessThan(-portal.depth + 0.2);
    expect(ENTRANCE).toEqual([0, podium.height, doors.z]);
  });

  it("stands the arch over the entrance: its feet are the lobby's width, its head clears the vestibule", () => {
    const { arch, portal, reception, podium } = HQ;
    // The glass wall between the two slabs is the lobby's front wall.
    expect(arch.left.innerX).toBe(-reception.halfWidth);
    expect(arch.right.innerX).toBe(reception.halfWidth);
    expect(arch.left.outerX).toBeLessThan(arch.left.innerX);
    expect(arch.right.outerX).toBeGreaterThan(arch.right.innerX);
    // The left slab leans at 45 degrees, inside and out: a square on the module.
    expect(arch.apexX - arch.left.innerX).toBeCloseTo(arch.innerApexY - podium.height, 6);
    expect(arch.apexX - arch.left.outerX).toBeCloseTo(arch.outerApexY - podium.height, 6);
    // Above the vestibule the underside of the arch is well over its roof.
    for (const x of [-portal.halfWidth, 0, portal.halfWidth]) expect(archUnderside(x)).toBeGreaterThan(portal.top + 3);
    expect(archTop(arch.apexX)).toBe(arch.outerApexY);
    // The lobby's ceiling is under the arch's inner apex: the gable above it is stone.
    expect(reception.ceiling).toBeLessThan(arch.innerApexY);
    expect(reception.ceiling).toBeGreaterThan(portal.top + 4);
  });

  it("is three masses that overlap and never leave a gap in the façade", () => {
    const { arch, wing, slab, facade, podium } = HQ;
    // The wing ends behind the left slab of the arch, the slab starts behind the right one.
    expect(wing.east).toBeGreaterThan(arch.left.innerX);
    expect(wing.east).toBeLessThan(arch.apexX);
    expect(slab.footX).toBeGreaterThan(arch.right.innerX);
    expect(slab.footX).toBeLessThan(arch.right.outerX);
    // The slab's hidden edge runs inside the right slab of the arch from foot to tip.
    expect(slab.tipY).toBeGreaterThan(arch.innerApexY);
    expect(slab.tipY).toBeLessThan(arch.outerApexY);
    // Front to back: arch, then wing and slab, then the glass.
    expect(arch.frontZ).toBeGreaterThan(Math.max(wing.eaveZ, slab.frontZ));
    expect(Math.min(wing.eaveZ, slab.frontZ)).toBeGreaterThan(0);
    // The slab is the tallest thing; the wing's apex is higher than the arch's.
    expect(slab.summitY).toBe(facade.top);
    expect(wing.apexY).toBeGreaterThan(arch.outerApexY);
    expect(slab.summitY).toBeGreaterThan(wing.apexY);
    expect(wing.west).toBe(-podium.halfWidth);
    expect(slab.east).toBe(podium.halfWidth);
  });

  it("draws the skyline the loading screen traces: left foot to right foot, never doubling back", () => {
    expect(SKYLINE[0]).toEqual([HQ.wing.west, 0]);
    expect(SKYLINE.at(-1)).toEqual([HQ.slab.east, 0]);
    for (let i = 1; i < SKYLINE.length; i += 1) expect(SKYLINE[i]![0]).toBeGreaterThanOrEqual(SKYLINE[i - 1]![0] - 1e-9);
    const top = Math.max(...SKYLINE.map(([, y]) => y));
    expect(top).toBe(HQ.facade.top);
    // Every corner of it is on one of the masses' own outlines.
    for (const outline of [ARCH_LEFT, ARCH_RIGHT, WING, WING_GLASS, SLAB, ...INNER_LINES]) {
      for (const [x, y] of outline) {
        expect(Math.abs(x)).toBeLessThanOrEqual(HQ.facade.halfWidth);
        expect(y).toBeLessThanOrEqual(HQ.facade.top);
      }
    }
  });

  it("puts the name on the wall at the edge of the terrace, clear of the stairs", () => {
    const { sign, signWall, stairs, cheek, podium } = HQ;
    // Archivo Expanded ExtraBold sets "MILWEB" about 7.5 cap heights wide.
    expect(sign.left).toBeGreaterThan(signWall.west + HQ.module);
    expect(sign.left + sign.capHeight * 7.6).toBeLessThan(signWall.east - HQ.module);
    expect(sign.centerY - sign.capHeight / 2).toBeGreaterThan(podium.height + 0.5);
    expect(sign.centerY + sign.capHeight / 2).toBeLessThan(signWall.top - 0.5);
    expect(signWall.east).toBeLessThan(-(stairs.halfWidth + cheek.width));
    expect(signWall.backZ).toBeLessThan(podium.frontZ);
  });

  it("puts the monogram on the slab, whole, clear of the arch", () => {
    const { monogram, slab } = HQ;
    for (const dx of [-0.5, 0.5]) {
      for (const dy of [-0.5, 0.5]) {
        const x = monogram.centerX + dx * monogram.width;
        const y = monogram.centerY + dy * monogram.height;
        expect(insideOutline(SLAB, x, y), `corner ${x}, ${y}`).toBe(true);
        expect(y).toBeGreaterThan(archTop(x) + 1);
      }
    }
    expect(monogram.centerX + monogram.width / 2).toBeLessThan(slab.east - HQ.module);
  });
});

describe("insideBuildingMass", () => {
  it("is solid inside the three masses", () => {
    // The wing, the slab, and the stone of the arch in front of the glass.
    expect(insideBuildingMass([-20, 5, -5])).toBe(true);
    expect(insideBuildingMass([22, 10, -5])).toBe(true);
    expect(insideBuildingMass([-10, 7, 1])).toBe(true);
    expect(insideBuildingMass([22, 10, 0.5])).toBe(true);
    // Behind the lobby and above its ceiling.
    expect(insideBuildingMass([0, 5, -22])).toBe(true);
    expect(insideBuildingMass([2, 15, -5])).toBe(true);
  });

  it("is open in the vestibule, the lobby and outside", () => {
    expect(insideBuildingMass([0, 2.5, -1])).toBe(false);
    expect(insideBuildingMass([0, 2.5, -10])).toBe(false);
    expect(insideBuildingMass([10, 8, -6])).toBe(false);
    expect(insideBuildingMass([0, 1.6, 30])).toBe(false);
    // Under the arch, on the terrace: the slabs are overhead, not in the way.
    expect(insideBuildingMass([0, 5, 1])).toBe(false);
    expect(insideBuildingMass([8, 3, 1])).toBe(false);
    expect(insideBuildingMass([-30, 3, -5])).toBe(false);
    // Over the roofs.
    expect(insideBuildingMass([-20, 20, -5])).toBe(false);
    expect(insideBuildingMass([10, 27, -5])).toBe(false);
  });
});

describe("groundHeight", () => {
  it("is zero on the plaza and podium-high on the terrace", () => {
    expect(groundHeight(0, 30)).toBe(0);
    expect(groundHeight(0, 3)).toBe(HQ.podium.height);
    expect(groundHeight(20, 5)).toBe(HQ.podium.height);
  });

  it("steps down the stairs one riser per tread", () => {
    const { podium, stairs } = HQ;
    for (let step = 1; step < stairs.risers; step += 1) {
      const z = podium.frontZ + stairs.tread * (step - 0.5);
      expect(groundHeight(0, z)).toBeCloseTo(podium.height - step * stairs.rise, 6);
    }
    expect(groundHeight(0, STAIRS_BOTTOM_Z + 0.1)).toBe(0);
  });

  it("knows the cheek walls beside the stairs", () => {
    expect(groundHeight(HQ.stairs.halfWidth + 0.5, 8)).toBe(HQ.cheek.height);
    expect(groundHeight(HQ.stairs.halfWidth + HQ.cheek.width + 0.5, 8)).toBe(0);
  });
});
