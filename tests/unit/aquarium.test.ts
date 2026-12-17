import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { sceneFor, tankNearness } from "@/game/audio/soundscape";
import { interactablesAt } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody, type BoxCollider } from "@/game/physics/colliders";
import { CAUSTIC_DEPTHS, CAUSTIC_SHADERS, CAUSTIC_TILE, lightUnder, meanLight, ripples } from "@/game/world/office/aquarium/caustics";
import { aquariumView, tankFrame, toReef, toWorld } from "@/game/world/office/aquarium/frame";
import { OPTICS_SIZE, opticsPixels } from "@/game/world/office/aquarium/noise";
import { buildReef, insideLump, sandHeight } from "@/game/world/office/aquarium/reef";
import { School } from "@/game/world/office/aquarium/school";
import { REEF_SHADERS } from "@/game/world/office/aquarium/shaders";
import { WATER_SHADERS } from "@/game/world/office/aquarium/water";
import { fishGeometry, KINDS, shrimpGeometry, SPECIES } from "@/game/world/office/aquarium/species";
import { cabinSpot, floorById } from "@/game/world/places";

const office = floorById("office");
const spec = office.aquarium!;
const frame = tankFrame(spec, office.y, office.ceiling);
const RADIUS = 0.32;
const HEIGHT = 1.75;
const colliders = floorColliders().filter((collider) => collider.id.startsWith("office-"));
const hits = (x: number, z: number, list: readonly BoxCollider[] = colliders) =>
  list.filter((collider) => overlapsBody(collider, x, office.y, z, RADIUS, HEIGHT)).map((collider) => collider.id);
function met(from: readonly [number, number], to: readonly [number, number]): string[] {
  const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.2);
  const found = new Set<string>();
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    for (const id of hits(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t)) found.add(id);
  }
  return [...found];
}

// One reef for the whole file: it is deterministic, and making it is the slow part.
const reef = buildReef(frame.width, frame.length, frame.depth);

describe("the office's aquarium: where it stands", () => {
  it("stands on its own block, the glass on the stand, the water inside the glass", () => {
    expect(spec.stand.id).toBe("aquarium-stand");
    expect(frame.glass.y0).toBeCloseTo(office.y + spec.stand.height + spec.mat, 5);
    for (const axis of ["x", "y", "z"] as const) {
      expect(frame.water[`${axis}0`]).toBeGreaterThan(frame.glass[`${axis}0`]);
      expect(frame.water[`${axis}1`]).toBeLessThan(frame.glass[`${axis}1`]);
    }
    // A reef's depth of water, a little under the glass's edge, and the light over it, under the ceiling.
    expect(frame.depth).toBeGreaterThan(0.5);
    expect(frame.depth).toBeLessThan(0.65);
    expect(frame.light.y).toBeGreaterThan(frame.glass.y1 + 0.15);
    expect(frame.light.y).toBeLessThan(frame.ceiling);
    // Its length runs along z here: the reef is not turned.
    expect(frame.alongX).toBe(false);
  });

  it("turns points between the world and the reef's frame both ways", () => {
    const [x, , z] = toWorld(frame, 0.1, 0.2, -0.4);
    const back = toReef(frame, x, z);
    expect(back.x).toBeCloseTo(0.1, 6);
    expect(back.z).toBeCloseTo(-0.4, 6);
  });

  it("stops a body, and the camera, over its stand as well as at it", () => {
    const tank = colliders.find((collider) => collider.id === "office-aquarium")!;
    expect(tank.kind).toBe("solid");
    expect(tank.center[1] + tank.halfExtents[1]).toBeCloseTo(frame.glass.y1, 3);
    expect(hits((spec.stand.x0 + spec.stand.x1) / 2, (spec.stand.z0 + spec.stand.z1) / 2)).toContain("office-aquarium-stand");
  });

  it("keeps out of the way: from either lift to Rick's desk, and round the sofas, nothing of it is met", () => {
    const desk: [number, number] = [-7.6, -5.8];
    for (const cabin of [0, 1]) {
      const [cx, , cz] = cabinSpot("office", cabin);
      expect(met([cx - 1.6, cz], desk).filter((id) => id.includes("aquarium"))).toEqual([]);
    }
    // Between the east sofa's back and the glass there is room for a body to pass.
    const aisle = (spec.stand.x0 + -2.7) / 2;
    expect(hits(aisle, -10.8)).toEqual([]);
  });

  it("is looked into from where one can stand, facing the long glass", () => {
    expect(hits(spec.watch.x, spec.watch.z)).toEqual([]);
    const target = interactablesAt("office").find((item) => item.kind === "aquarium");
    expect(target).toBeDefined();
    expect(target!.position[0]).toBeCloseTo(spec.watch.x, 5);
    const gap = spec.watch.x - spec.stand.x1;
    expect(gap).toBeGreaterThan(RADIUS);
    expect(gap).toBeLessThan(spec.reach);
  });

  it("sends the camera down to the water, square to the glass on the visitor's side, outside it", () => {
    const view = aquariumView(spec, office.y, office.ceiling);
    const [x, y] = view.position;
    expect(x).toBeGreaterThan(frame.glass.x1 + 0.5);
    // Under the water's level: the surface is seen from below, as a mirror.
    expect(y).toBeLessThan(frame.water.y1);
    expect(y).toBeGreaterThan(frame.water.y0);
    const [tx, ty, tz] = view.target;
    expect(tx).toBeGreaterThan(frame.water.x0);
    expect(tx).toBeLessThan(frame.water.x1);
    expect(ty).toBeGreaterThan(frame.water.y0);
    expect(ty).toBeLessThan(frame.water.y1);
    expect(tz).toBeGreaterThan(frame.water.z0);
    expect(tz).toBeLessThan(frame.water.z1);
    // On a phone held upright it comes nearer, with a narrower view: the middle of the reef close up.
    const upright = aquariumView(spec, office.y, office.ceiling, true);
    expect(upright.position[0]).toBeLessThan(x);
    expect(upright.position[0]).toBeGreaterThan(frame.glass.x1 + 0.5);
    expect(upright.fov).toBeLessThan(view.fov);
  });
});

describe("the reef", () => {
  it("stays inside the water, and within its budget of triangles", () => {
    let top = -Infinity;
    for (const geometry of [reef.geometry, reef.life]) {
      const position = geometry.getAttribute("position");
      for (let index = 0; index < position.count; index += 1) {
        expect(Math.abs(position.getX(index))).toBeLessThanOrEqual(frame.width / 2 + 1e-4);
        expect(Math.abs(position.getZ(index))).toBeLessThanOrEqual(frame.length / 2 + 1e-4);
        expect(position.getY(index)).toBeGreaterThanOrEqual(-1e-4);
        top = Math.max(top, position.getY(index));
      }
    }
    // Only the overflow's comb and the silicone come up past the water, and not past the glass.
    expect(top).toBeLessThan(frame.depth + spec.freeboard);
    // A hundred thousand cost nothing measurable on an integrated GPU (60 fps at medium, the same as without the tank).
    const triangles = (reef.geometry.getIndex()!.count + reef.life.getIndex()!.count) / 3;
    expect(triangles).toBeLessThan(110_000);
  });

  it("is made the same way every time", () => {
    const again = buildReef(frame.width, frame.length, frame.depth);
    expect(again.geometry.getAttribute("position").count).toBe(reef.geometry.getAttribute("position").count);
    expect(again.anemone.distanceTo(reef.anemone)).toBe(0);
  });

  it("leaves the places fish keep to in open water", () => {
    for (const point of [reef.anemone, reef.ledge, reef.burrow, ...reef.hides]) {
      expect(reef.lumps.some((lump) => insideLump(lump, point))).toBe(false);
      expect(point.y).toBeGreaterThan(sandHeight(point.x, point.z, reef.lumps));
      expect(point.y).toBeLessThan(frame.depth);
    }
  });

  it("is lit from above: the open sand and the tops of the rock in the light, its underside and the sand at its foot in its shade", () => {
    const position = reef.geometry.getAttribute("position");
    const normal = reef.geometry.getAttribute("normal");
    const relief = reef.geometry.getAttribute("aRelief");
    const lit = reef.geometry.getAttribute("aLit");
    const sand: number[] = [];
    const channel: number[] = [];
    const rockUp: number[] = [];
    const rockDown: number[] = [];
    for (let v = 0; v < position.count; v += 1) {
      const value = lit.getX(v);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
      // The sand's top is the one surface of relief 0.3; the rock's is 0.5 or more.
      if (Math.abs(relief.getX(v) - 0.3) < 1e-6 && normal.getY(v) > 0.8) {
        sand.push(value);
        if (Math.abs(position.getX(v)) < 0.1 && Math.abs(position.getZ(v) - 0.05) < 0.12) channel.push(value);
      } else if (relief.getX(v) >= 0.5 && position.getY(v) > 0.06) {
        // The tops of the rock that nothing stands over (many more are inside the pile, under other stones).
        if (normal.getY(v) > 0.8 && reef.tops.heightAt(position.getX(v), position.getZ(v)) < position.getY(v) + 0.015) rockUp.push(value);
        if (normal.getY(v) < -0.5) rockDown.push(value);
      }
    }
    const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    // The channel between the islands is open to the lamp...
    expect(channel.length).toBeGreaterThan(10);
    expect(mean(channel)).toBeGreaterThan(0.85);
    // ...and the rock throws a shade on the sand: some of it is dark, most of it is not.
    expect(sand.filter((value) => value < 0.3).length / sand.length).toBeGreaterThan(0.03);
    expect(sand.filter((value) => value > 0.7).length / sand.length).toBeGreaterThan(0.5);
    expect(rockUp.length).toBeGreaterThan(200);
    expect(mean(rockUp)).toBeGreaterThan(0.75);
    expect(mean(rockDown)).toBeLessThan(0.25);
  });

  it("knows what stands over the floor: the arch over the fish that hide under it, nothing over the channel", () => {
    const { tops } = reef;
    expect(tops.heightAt(0, 0.05)).toBeLessThan(0.1);
    const under = reef.hides[0]!;
    expect(tops.heightAt(under.x, under.z)).toBeGreaterThan(under.y + 0.03);
    // The light map goes to the fish as bytes: the same heights, to a byte's precision.
    const bytes = tops.bytes(frame.depth + 0.05);
    const k = Math.round((under.z + frame.length / 2) / tops.cell) * tops.across + Math.round((under.x + frame.width / 2) / tops.cell);
    expect(Math.abs((bytes[k]! / 255) * (frame.depth + 0.05) - tops.top[k]!)).toBeLessThan(0.003);
  });

  it("each fish is a body, its fins and its eyes, in a few hundred triangles", () => {
    for (const kind of KINDS) {
      const geometry = fishGeometry(SPECIES[kind]);
      const triangles = geometry.getIndex()!.count / 3;
      expect(triangles).toBeGreaterThan(200);
      expect(triangles).toBeLessThan(600);
      geometry.computeBoundingBox();
      const size = geometry.boundingBox!.getSize(new Vector3());
      expect(size.x).toBeCloseTo(SPECIES[kind].length, 2);
    }
    expect(shrimpGeometry().getIndex()!.count / 3).toBeLessThan(600);
  });
});

// Minutes of a tank are simulated here: more than the default five seconds.
describe("the fish", { timeout: 40_000 }, () => {
  /** Runs a school for `seconds`, the visitor where `visitor` says, at 60 frames a second. */
  function run(school: School, seconds: number, visitor: Parameters<School["update"]>[1] = null, each?: () => void) {
    for (let frameIndex = 0; frameIndex < seconds * 60; frameIndex += 1) {
      school.update(1 / 60, visitor);
      each?.();
    }
  }

  it("never go through the glass, the sand, the surface or the rock, and every one of them moves", () => {
    const school = new School(reef, frame.width, frame.length, frame.depth);
    const start = school.fish.map((fish) => fish.position.clone());
    const travelled = school.fish.map(() => 0);
    const last = school.fish.map((fish) => fish.position.clone());
    run(school, 120, null, () => {
      school.fish.forEach((fish, index) => {
        const p = fish.position;
        expect(Math.abs(p.x)).toBeLessThan(frame.width / 2);
        expect(Math.abs(p.z)).toBeLessThan(frame.length / 2);
        expect(p.y).toBeLessThan(frame.depth);
        expect(p.y).toBeGreaterThan(sandHeight(p.x, p.z, reef.lumps));
        expect(reef.lumps.some((lump) => insideLump(lump, p))).toBe(false);
        travelled[index]! += p.distanceTo(last[index]!);
        last[index]!.copy(p);
      });
    });
    school.fish.forEach((fish, index) => {
      expect(travelled[index], fish.kind).toBeGreaterThan(0.1);
      expect(fish.position.distanceTo(start[index]!) + travelled[index]!, fish.kind).toBeGreaterThan(0);
    });
  });

  it("are not in step: no two tails beat together", () => {
    const school = new School(reef, frame.width, frame.length, frame.depth);
    run(school, 20);
    const phases = school.fish.map((fish) => fish.phase % (Math.PI * 2));
    for (let a = 0; a < phases.length; a += 1) {
      for (let b = a + 1; b < phases.length; b += 1) expect(Math.abs(phases[a]! - phases[b]!)).toBeGreaterThan(1e-3);
    }
  });

  it("the clownfish keep to their anemone, and the tang goes the length of the tank", () => {
    const school = new School(reef, frame.width, frame.length, frame.depth);
    let tangFrom = Infinity;
    let tangTo = -Infinity;
    run(school, 180, null, () => {
      for (const fish of school.fish) {
        if (fish.kind === "clown") expect(fish.position.distanceTo(reef.anemone)).toBeLessThan(0.45);
        if (fish.kind === "tang") {
          tangFrom = Math.min(tangFrom, fish.position.z);
          tangTo = Math.max(tangTo, fish.position.z);
        }
      }
    });
    expect(tangTo - tangFrom).toBeGreaterThan(frame.length * 0.4);
  });

  it("come to the glass for somebody who stands still by it, and hide from somebody who runs at it", () => {
    const school = new School(reef, frame.width, frame.length, frame.depth);
    run(school, 5);
    const visitor = { x: frame.width / 2 + 0.7, z: 0.3, speed: 0, watching: false };
    run(school, 12, visitor);
    const atGlass = school.fish.filter((fish) => fish.position.x > frame.width / 2 - 0.12 && Math.abs(fish.position.z - visitor.z) < 0.7);
    expect(atGlass.length).toBeGreaterThanOrEqual(2);
    expect(school.fish.filter((fish) => fish.mode === "glass").length).toBeGreaterThanOrEqual(3);

    // Whoever is not curious takes no notice; somebody running at the glass sends the small ones off.
    const calm = new School(reef, frame.width, frame.length, frame.depth);
    run(calm, 5);
    calm.update(1 / 60, { x: frame.width / 2 + 0.8, z: 0, speed: 3.6, watching: false });
    const fled = calm.fish.filter((fish) => fish.mode === "flee").map((fish) => fish.kind);
    expect(fled).toContain("chromis");
    expect(fled).not.toContain("tang");
  });
});

describe("the water's patterns", () => {
  it("repeat without a seam", () => {
    const size = 64;
    const pixels = opticsPixels(size);
    const at = (x: number, y: number, channel: number) => pixels[(y * size + x) * 4 + channel]!;
    const step = (a: number, b: number, channel: number) => {
      let sum = 0;
      for (let y = 0; y < size; y += 1) sum += Math.abs(at(a, y, channel) - at(b, y, channel));
      return sum;
    };
    // The last column runs into the first no harder than any column runs into the next.
    for (const channel of [0, 1, 2, 3]) {
      let steepest = 0;
      for (let x = 0; x < size - 1; x += 1) steepest = Math.max(steepest, step(x, x + 1, channel));
      expect(step(size - 1, 0, channel)).toBeLessThanOrEqual(steepest * 1.05);
    }
    expect(OPTICS_SIZE).toBeGreaterThanOrEqual(64);
  });
});

describe("the aquarium's sound", () => {
  it("is heard by its glass, and not across the room", () => {
    expect(tankNearness(spec.stand.x1 + 0.1, -10.8)).toBeGreaterThan(0.9);
    expect(tankNearness(8, -10.8)).toBe(0);
    expect(sceneFor("office", "office", tankNearness(spec.watch.x, spec.watch.z)).levels.water).toBeGreaterThan(0.6);
    expect(sceneFor("office", "office", 0).levels.water).toBe(0);
    // Nowhere else in the building is there water to hear.
    expect(sceneFor("media", "media", 1).levels.water).toBe(0);
  });
});

describe("the aquarium's shaders", () => {
  const sources = Object.entries({ ...REEF_SHADERS, ...WATER_SHADERS, ...CAUSTIC_SHADERS });

  it("declare nothing twice (a program that does, does not compile: the surface once went missing so)", () => {
    for (const [name, source] of sources) {
      const declared = [...source.matchAll(/^\s*uniform\s+\w+\s+(\w+)\s*;/gm)].map((match) => match[1]);
      const twice = declared.filter((uniform, index) => declared.indexOf(uniform) !== index);
      expect(twice, name).toEqual([]);
    }
  });

  it("ask a vertex shader nothing only a fragment shader can answer, and use no word GLSL keeps for itself", () => {
    for (const [name, source] of sources) {
      // The light under the ripples reads its field with a blur (a texture bias): fragment shaders only.
      if (/vertex/i.test(name)) expect(source, name).not.toMatch(/\bdFd[xy]\b|gl_FrontFacing|gl_PointCoord|uniform sampler2D uCaustics/);
      expect(source, name).not.toMatch(/\b(half|fixed|input|output|filter|sample)\s*[=;,)]/);
    }
  });
});

describe("the light under the ripples", () => {
  const waves = ripples();

  it("is a dozen ripples of four to ten centimetres, each fitting the square it repeats over", () => {
    expect(waves).toHaveLength(12);
    for (const wave of waves) {
      const length = (2 * Math.PI) / Math.hypot(wave.kx, wave.kz);
      expect(length).toBeGreaterThan(0.038);
      expect(length).toBeLessThan(0.101);
      for (const k of [wave.kx, wave.kz]) {
        const turns = (k * CAUSTIC_TILE) / (2 * Math.PI);
        expect(Math.abs(turns - Math.round(turns))).toBeLessThan(1e-9);
      }
    }
    // A gentle surface: even all of them together tip it by less than a few degrees.
    const steepest = waves.reduce((sum, wave) => sum + wave.amplitude * Math.hypot(wave.kx, wave.kz), 0);
    expect(steepest).toBeLessThan(0.3);
  });

  it("repeats without a seam, and is even at the surface", () => {
    for (const [x, z] of [[0.013, 0.41], [0.27, 0.05], [0.5, 0.33]] as const) {
      expect(lightUnder(waves, x + CAUSTIC_TILE, z - CAUSTIC_TILE, 1.7, 0.3)).toBeCloseTo(lightUnder(waves, x, z, 1.7, 0.3), 6);
      expect(lightUnder(waves, x, z, 0.4, 0)).toBe(1);
    }
  });

  it("gathers into bright lines deeper down, with darker water between", () => {
    const means = meanLight(waves);
    const deep: number[] = [];
    for (let j = 0; j < 80; j += 1) for (let i = 0; i < 80; i += 1) deep.push(lightUnder(waves, (i / 80) * CAUSTIC_TILE, (j / 80) * CAUSTIC_TILE, 0, CAUSTIC_DEPTHS[1]) / means[1]);
    deep.sort((a, b) => a - b);
    // A tenth of the bottom at least twice the mean; a third under three quarters of it.
    expect(deep[Math.floor(deep.length * 0.9)]!).toBeGreaterThan(2);
    expect(deep[Math.floor(deep.length / 3)]!).toBeLessThan(0.75);
    for (const mean of means) {
      expect(mean).toBeGreaterThan(0.8);
      expect(mean).toBeLessThan(2.5);
    }
  });
});

describe("the reef's mesh", () => {
  it("leaves out only what lies inside other rock", () => {
    const reef = buildReef(0.69, 2.67, 0.59);
    const position = reef.geometry.getAttribute("position");
    const index = reef.geometry.getIndex()!;
    // About a quarter of the rock and sand is under other rock (before, 49 thousand triangles).
    expect(index.count / 3).toBeLessThan(40_000);
    const used = new Uint8Array(position.count);
    for (let k = 0; k < index.count; k += 1) used[index.getX(k)] = 1;
    const p = new Vector3();
    let left = 0;
    for (let v = 0; v < position.count; v += 1) {
      if (used[v]) continue;
      left += 1;
      p.fromBufferAttribute(position, v);
      expect(reef.lumps.some((lump) => insideLump(lump, p, -0.011)), `vertex ${v}`).toBe(true);
    }
    expect(left).toBeGreaterThan(3000);
  });
});
