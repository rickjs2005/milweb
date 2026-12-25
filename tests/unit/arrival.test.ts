import { InstancedMesh, Matrix4, Vector3, type BufferGeometry, type Mesh, type ShaderMaterial } from "three";
import { describe, expect, it } from "vitest";
import { exteriorColliders, overlapsBody } from "@/game/physics/colliders";
import { CityDistrict } from "@/game/world/city/CityDistrict";
import { buildDistrict, habitsOf, WALLS, windowLight, WINDOWS, type Tower } from "@/game/world/city/district";
import { aheadAt, ARRIVAL_LIGHT, ARRIVAL_SECONDS, arrivalEdges, arrivalGeometry, ArrivalLight, setsOutFrom } from "@/game/world/exterior/ArrivalLight";
import { FREE_HALF_WIDTH, GRASS_BEDS, Grasses, tuftsOf } from "@/game/world/exterior/Grasses";
import { groundHeight, HQ, STAIRS_BOTTOM_Z } from "@/game/world/layout";
import { LOBBY_LAYER } from "@/game/world/lobby/layer";
import { nightUniforms } from "@/game/world/night/night";

const FRAME = 1 / 60;
const drawnBy = (light: ArrivalLight) => light.root.children[0] as Mesh<BufferGeometry, ShaderMaterial>;
const uniform = (light: ArrivalLight, name: string) => drawnBy(light).material.uniforms[name]!.value as number;
/** Hears whether something gave its memory back. */
const givenBack = (things: readonly { addEventListener(type: "dispose", listener: () => void): void }[]): (() => number) => {
  let count = 0;
  for (const thing of things) thing.addEventListener("dispose", () => (count += 1));
  return () => count;
};

describe("the light of arrival", () => {
  it("takes a second and a half from anywhere on the plaza, and runs to the stairs all the way", () => {
    expect(ARRIVAL_SECONDS).toBeCloseTo(1.5, 6);
    for (let z = 54; z >= 7; z -= 1) {
      const light = new ArrivalLight();
      light.begin(z, false);
      let [seconds, last] = [0, Infinity];
      while (light.report !== "done" && seconds < 5) {
        const ahead = uniform(light, "uAhead");
        expect(ahead, `from ${z} m, at ${seconds.toFixed(2)} s`).toBeLessThan(last);
        last = ahead;
        light.update(FRAME);
        seconds += FRAME;
      }
      expect(seconds, `from ${z} m`).toBeGreaterThan(1.2);
      expect(seconds, `from ${z} m`).toBeLessThan(1.8);
      light.dispose();
    }
  });

  it("sets out from the visitor's feet, or from as near them as the lines and its own length allow", () => {
    for (const z of [50, 30, 14]) expect(STAIRS_BOTTOM_Z + aheadAt(setsOutFrom(z), 0)).toBeCloseTo(z, 6);
    expect(STAIRS_BOTTOM_Z + setsOutFrom(54)).toBeCloseTo(HQ.axisLights.farZ, 6);
    for (const z of [11, 8, 7]) expect(setsOutFrom(z)).toBe(ARRIVAL_LIGHT.trail);
    // It is at the first step when the first edge begins, and by the time the last one goes out nothing of it is left behind.
    for (const z of [54, 30, 7]) {
      expect(aheadAt(setsOutFrom(z), ARRIVAL_LIGHT.run)).toBeCloseTo(0, 6);
      expect(aheadAt(setsOutFrom(z), ARRIVAL_SECONDS)).toBeLessThan(-ARRIVAL_LIGHT.trail);
    }
  });

  it("goes up the first three edges of the stairs, the lowest first, in from the two lines to the middle", () => {
    const { rise } = HQ.stairs;
    const edges = arrivalEdges();
    expect(edges.map(({ y }) => y)).toEqual([1, 2, 3].map((step) => expect.closeTo(step * rise, 6)));
    // Each is where somebody who climbs them has that step under their feet.
    for (const { y, z } of edges) expect(groundHeight(0, z - 0.2)).toBeCloseTo(y, 6);

    const geometry = arrivalGeometry();
    const [at, way] = [geometry.getAttribute("position"), geometry.getAttribute("aWay")];
    const comes = (index: number, x: number) => {
      const { y, z } = edges[index]!;
      const times: number[] = [];
      for (let i = 0; i < at.count; i += 1) {
        // The corners on the nosing itself: on the stairs, and at no distance from the edge.
        if (way.getX(i) === -1 && way.getZ(i) === 0 && Math.abs(Math.abs(at.getX(i)) - x) < 1e-6 && Math.abs(at.getY(i) - y) < 0.01 && Math.abs(at.getZ(i) - z) < 0.01) times.push(way.getY(i));
      }
      expect(times.length, `edge ${index + 1} at ${x} m`).toBeGreaterThan(1);
      expect(Math.max(...times) - Math.min(...times)).toBeLessThan(1e-6);
      return times[0]!;
    };
    let before = -1;
    for (let index = 0; index < 3; index += 1) {
      const [line, middle] = [comes(index, HQ.axisLights.x), comes(index, 0)];
      expect(line).toBeGreaterThan(before);
      expect(middle).toBeCloseTo(line + ARRIVAL_LIGHT.edge, 6);
      before = line;
    }
    expect(ARRIVAL_LIGHT.run + comes(2, 0) + ARRIVAL_LIGHT.out).toBeCloseTo(ARRIVAL_SECONDS, 6);
    geometry.dispose();
  });

  it("is light laid on what is there: over the two lines, just clear of the stone, and seen by whoever comes", () => {
    const geometry = arrivalGeometry();
    const [at, way] = [geometry.getAttribute("position"), geometry.getAttribute("aWay")];
    expect(at.count / 3).toBeLessThan(120);
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < at.count; i += 3) {
      [a, b, c].forEach((corner, k) => corner.fromBufferAttribute(at, i + k));
      const facing = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      // It looks up, or at the plaza.
      expect(Math.max(facing.y, facing.z)).toBeGreaterThan(0.999);
    }
    for (let i = 0; i < at.count; i += 1) {
      const [x, y, z] = [Math.abs(at.getX(i)), at.getY(i), at.getZ(i)];
      expect(x).toBeLessThan(HQ.stairs.halfWidth);
      if (way.getX(i) < 0) continue;
      // On the plaza: a hair over the lines, which are 6 mm over the paving, and no wider than its glow.
      expect(y).toBeGreaterThan(0.006);
      expect(y).toBeLessThan(0.012);
      expect(Math.abs(x - HQ.axisLights.x)).toBeLessThanOrEqual(0.5 + 1e-6);
      expect(z - STAIRS_BOTTOM_Z).toBeCloseTo(way.getX(i), 2);
      expect(z).toBeLessThanOrEqual(HQ.axisLights.farZ + 1e-4);
    }
    geometry.dispose();
  });

  it("happens once, and again only to whoever comes in again", () => {
    const light = new ArrivalLight();
    light.begin(30, false);
    for (let step = 0; step < 30; step += 1) light.update(FRAME);
    const halfWay = light.report;
    expect(Number(halfWay)).toBeCloseTo(0.5 / ARRIVAL_SECONDS, 1);
    // Another first step does not send it back to the beginning, nor to somewhere else.
    light.begin(12, true);
    expect(light.report).toBe(halfWay);
    expect(uniform(light, "uFrom")).toBeCloseTo(30 - STAIRS_BOTTOM_Z, 6);
    for (let step = 0; step < 90; step += 1) light.update(FRAME);
    expect(light.report).toBe("done");
    light.begin(30, false);
    light.update(FRAME);
    expect(light.report).toBe("done");
    light.reset();
    expect(light.report).toBe("idle");
    light.begin(30, false);
    expect(light.report).toBe("0.00");
    // Put out in the middle of it, it is as if it had never been.
    light.reset();
    expect(light.report).toBe("idle");
    expect(drawnBy(light).visible).toBe(false);
    light.dispose();
  });

  it("is seen to its end however long the frames are, and never goes past it", () => {
    for (const delta of [0.25, 1, 60]) {
      const light = new ArrivalLight();
      light.begin(30, false);
      let [onTheStairs, last, frames] = [0, -1, 0];
      while (light.report !== "done" && frames < 100) {
        const along = Number(light.report);
        expect(along).toBeGreaterThan(last);
        expect(along).toBeLessThanOrEqual(1);
        last = along;
        if (uniform(light, "uSince") > 0) onTheStairs += 1;
        light.update(delta);
        frames += 1;
      }
      expect(light.report).toBe("done");
      expect(onTheStairs, `frames of ${delta} s`).toBeGreaterThanOrEqual(6);
      light.update(delta);
      expect(light.report).toBe("done");
      light.dispose();
    }
  });

  it("is lit all at once, and still, for whoever asked for less movement", () => {
    const light = new ArrivalLight();
    light.begin(30, true);
    let [seconds, brightest] = [0, 0];
    while (light.report !== "done" && seconds < 5) {
      expect(uniform(light, "uStill")).toBe(1);
      brightest = Math.max(brightest, uniform(light, "uShown"));
      light.update(FRAME);
      seconds += FRAME;
    }
    expect(brightest).toBe(1);
    expect(seconds).toBeCloseTo(ARRIVAL_LIGHT.still, 1);
    // What says where the light has got to is not listened to then.
    const { vertexShader, fragmentShader } = drawnBy(light).material;
    expect(vertexShader).toContain("mix( behind, 0.3, uStill )");
    expect(fragmentShader).toContain("there = mix( there, 0.95, uStill );");
    // And whoever did not ask has it running again.
    light.reset();
    light.begin(30, false);
    expect(uniform(light, "uStill")).toBe(0);
    light.dispose();
  });

  it("is not drawn before it nor after it, and has nothing to do then", () => {
    const light = new ArrivalLight();
    const mesh = drawnBy(light);
    const before = uniform(light, "uAhead");
    light.update(FRAME);
    expect([light.report, mesh.visible, uniform(light, "uAhead")]).toEqual(["idle", false, before]);
    light.begin(30, false);
    expect(mesh.visible).toBe(true);
    for (let step = 0; step < 120; step += 1) light.update(FRAME);
    expect([light.report, mesh.visible]).toEqual(["done", false]);
    // One mesh, one material, and no lamp.
    let objects = 0;
    light.root.traverse((object) => {
      objects += 1;
      expect((object as { isLight?: boolean }).isLight).toBeFalsy();
    });
    expect(objects).toBe(2);
    light.dispose();
  });

  it("gives back all it made", () => {
    const light = new ArrivalLight();
    const { geometry, material } = drawnBy(light);
    const count = givenBack([geometry, material]);
    light.dispose();
    expect(count()).toBe(2);
    expect(light.root.children).toHaveLength(0);
  });
});

describe("the grasses of the plaza", () => {
  const colliders = exteriorColliders();
  const tufts = (grasses: Grasses) => grasses.root.children[0] as InstancedMesh<BufferGeometry, ShaderMaterial>;
  /** Where every corner of every blade is, bed by bed, in the still air. */
  const corners = (() => {
    const grasses = new Grasses("high");
    const mesh = tufts(grasses);
    const at = mesh.geometry.getAttribute("position");
    const matrix = new Matrix4();
    const list: Vector3[] = [];
    for (let index = 0; index < mesh.count; index += 1) {
      mesh.getMatrixAt(index, matrix);
      for (let i = 0; i < at.count; i += 1) list.push(new Vector3().fromBufferAttribute(at, i).applyMatrix4(matrix));
    }
    grasses.dispose();
    return list;
  })();
  const top = Math.max(...corners.map(({ y }) => y).filter((y) => y > 0.9), 0.9);

  it("leave the middle of the plaza to the visitor", () => {
    for (const { id, x0, x1, z0, z1 } of GRASS_BEDS) {
      expect(x0 * x1, id).toBeGreaterThan(0);
      expect(Math.min(Math.abs(x0), Math.abs(x1)), id).toBeGreaterThanOrEqual(FREE_HALF_WIDTH);
      expect(z0, id).toBeGreaterThan(6);
      expect(z1, id).toBeLessThan(54);
      expect(x1 - x0, id).toBeGreaterThan(0);
      expect(z1 - z0, id).toBeGreaterThan(0);
    }
    expect(FREE_HALF_WIDTH).toBe(8.4);
    expect(new Set(GRASS_BEDS.map(({ id }) => id)).size).toBe(GRASS_BEDS.length);
  });

  it("grow on nothing but the paving: no water, no bench, no tree, no stair and no wall under them", () => {
    for (const bed of GRASS_BEDS) {
      const under = colliders.filter(({ id, kind, center: [x, y, z], halfExtents: [w, h, d] }) => {
        if (id === "ground" || kind === "bounds") return false;
        return y + h > 0.01 && y - h < top && x - w < bed.x1 - 1e-6 && x + w > bed.x0 + 1e-6 && z - d < bed.z1 - 1e-6 && z + d > bed.z0 + 1e-6;
      });
      expect(under.map(({ id }) => id), bed.id).toEqual([]);
      expect(Math.max(Math.abs(bed.x0), Math.abs(bed.x1)), bed.id).toBeLessThan(HQ.pools.innerX);
    }
  });

  it("keep every blade over its own bed, with the air at its most", () => {
    // The furthest the shader takes the end of a blade: across, and along.
    const [aside, along] = [0.034 + 0.008, 0.022];
    let index = 0;
    const each = corners.length / GRASS_BEDS.reduce((sum, bed) => sum + bed.tufts, 0);
    for (const bed of GRASS_BEDS) {
      for (let i = 0; i < bed.tufts * each; i += 1, index += 1) {
        const { x, y, z } = corners[index]!;
        const inside = x - aside >= bed.x0 && x + aside <= bed.x1 && z - along >= bed.z0 && z + along <= bed.z1 && y < 1.05;
        if (!inside) expect.fail(`${bed.id}: a blade at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
    expect(index).toBe(corners.length);
  });

  it("add nothing a body meets, and leave a way between them and the pools, and round to the stairs", () => {
    const free = (x: number, z: number) => {
      const blocked = colliders.some((collider) => overlapsBody(collider, x, 0, z, 0.32, 1.75));
      return !blocked && !GRASS_BEDS.some((bed) => x + 0.32 > bed.x0 && x - 0.32 < bed.x1 && z + 0.32 > bed.z0 && z - 0.32 < bed.z1);
    };
    for (const side of [-1, 1]) {
      for (let z = 40; z >= 12.2; z -= 0.2) expect(free(side * 11.85, z), `beside the pool, z ${z.toFixed(1)}`).toBe(true);
      for (let x = 11.85; x >= 0; x -= 0.2) expect(free(side * x, 12.2), `to the stairs, x ${x.toFixed(1)}`).toBe(true);
    }
  });

  it("do not stand before the name on the wall for whoever comes up the middle", () => {
    const { sign, signWall, podium } = HQ;
    // The word is five times as long as it is high; the wall is longer still.
    const [left, right] = [sign.left, Math.min(signWall.east, sign.left + sign.capHeight * 6)];
    let nearest = Infinity;
    for (let z = 54; z >= 10; z -= 1) {
      for (const x of [left, (left + right) / 2, right]) {
        for (const y of [sign.centerY - sign.capHeight / 2, sign.centerY + sign.capHeight / 2]) {
          const from = new Vector3(0, 1.6, z);
          const to = new Vector3(x, y, podium.frontZ);
          for (let t = 0; t <= 1; t += 0.004) {
            const at = from.clone().lerp(to, t);
            const bed = GRASS_BEDS.find(({ x0, x1, z0, z1 }) => at.x > x0 && at.x < x1 && at.z > z0 && at.z < z1);
            if (bed) nearest = Math.min(nearest, at.y - top);
          }
        }
      }
    }
    // Over the beds the line of sight passes, and over the tallest blade by more than a hand.
    expect(nearest).toBeLessThan(2);
    expect(nearest).toBeGreaterThan(0.3);
  });

  it("are one call and at the most six thousand triangles, half of them on a small device, with no group left out", () => {
    const count = (tier: "low" | "medium" | "high") => {
      const grasses = new Grasses(tier);
      const mesh = tufts(grasses);
      expect(grasses.root.children).toHaveLength(1);
      expect(mesh).toBeInstanceOf(InstancedMesh);
      expect(grasses.triangles).toBe((mesh.geometry.getAttribute("position").count / 3) * mesh.count);
      grasses.dispose();
      return grasses.triangles;
    };
    const [low, medium, high] = [count("low"), count("medium"), count("high")];
    expect(high).toBeLessThanOrEqual(6000);
    expect(medium).toBe(high);
    expect(low).toBe(high / 2);
    for (const bed of GRASS_BEDS) {
      const half = tuftsOf(bed).slice(0, bed.tufts / 2);
      const long = bed.z1 - bed.z0 > bed.x1 - bed.x0;
      const near = half.filter(({ x, z }) => (long ? z < (bed.z0 + bed.z1) / 2 : x < (bed.x0 + bed.x1) / 2)).length;
      expect(Math.min(near, half.length - near), bed.id).toBeGreaterThanOrEqual(2);
    }
  });

  it("are the same for everybody, stand in the trees' air, and are not drawn again in the plaza's mirror", () => {
    expect(GRASS_BEDS.map(tuftsOf)).toEqual(GRASS_BEDS.map(tuftsOf));
    const grasses = new Grasses("medium");
    const mesh = tufts(grasses);
    // The night's own clock, which stands still for whoever asked for less movement.
    expect(mesh.material.uniforms.uNight).toBe(nightUniforms.uNight);
    expect(mesh.material.uniforms.uMoon).toBe(nightUniforms.uMoon);
    expect(mesh.layers.mask).toBe(1 << LOBBY_LAYER);
    grasses.dispose();
  });

  it("give back all they made, the instances' own buffer too", () => {
    const grasses = new Grasses("high");
    const mesh = tufts(grasses);
    const count = givenBack([mesh.geometry, mesh.material, mesh as unknown as { addEventListener(type: "dispose", listener: () => void): void }]);
    grasses.dispose();
    expect(count()).toBe(3);
    expect(grasses.root.children).toHaveLength(0);
  });
});

describe("the windows of the city", () => {
  /** What is seen from the plaza: the towers within three hundred metres of it. */
  const towers = buildDistrict().filter(({ x, z }) => Math.hypot(x, z - 30) < 300);
  /** Every storey over the ground floor, window by window. */
  const storeys = function* (): Generator<{ readonly tower: Tower; readonly lights: readonly number[] }> {
    for (const tower of towers) {
      const bay = tower.glass ? WINDOWS.bay.glass : WINDOWS.bay.plain;
      for (const wall of Object.values(WALLS)) {
        const bays = Math.floor((wall === WALLS.west || wall === WALLS.east ? tower.depth : tower.width) / bay);
        for (let storey = 1; storey < Math.floor(tower.height / WINDOWS.storey); storey += 1) yield { tower, lights: Array.from({ length: bays }, (_, index) => windowLight(tower, wall, storey, index)) };
      }
    }
  };
  /** The same windows as they were drawn until 24 Dec 2026, each by itself: how many were lit, and the light of one window with another. */
  const BEFORE = { lit: 0.18, light: 0.0519 };

  it("are lit in twos to fives by four lights in all, on less than half of the floors, and give the light they gave", () => {
    const { height, light: behind } = WINDOWS.sill;
    // Down a pane, from the ceiling to the sill: as the light before was measured.
    const heights = [0.15, 0.25, 0.35, 0.45, 0.5, 0.6, 0.7, 0.8, 0.9];
    const pane = heights.reduce((sum, at) => sum + (0.7 + 0.45 * at) * (at < height ? behind : 1), 0) / heights.length;
    const seen = new Set<number>();
    const runs = new Map<number, number>();
    let [windows, lit, light, floors, dark] = [0, 0, 0, 0, 0];
    for (const { tower, lights } of storeys()) {
      floors += 1;
      windows += lights.length;
      let run = 0;
      let any = false;
      lights.forEach((value, index) => {
        if (value > 0) {
          any = true;
          lit += 1;
          light += value * pane * (tower.glass ? 1.1 : 0.75);
          seen.add(Number(value.toFixed(4)));
          run += 1;
        } else {
          // One that begins or ends with the wall is cut by it.
          if (run > 0 && index - run > 0) runs.set(run, (runs.get(run) ?? 0) + 1);
          run = 0;
        }
      });
      if (!any) dark += 1;
    }
    expect([...seen].sort((a, b) => b - a)).toEqual([WINDOWS.lamp, WINDOWS.lamp / 2, WINDOWS.lamp / 4, WINDOWS.lamp / 8].map((value) => Number(value.toFixed(4))));
    expect([...runs.keys()].sort()).toEqual([2, 3, 4, 5]);
    for (const count of runs.values()) expect(count).toBeGreaterThan(200);
    expect(dark / floors).toBeGreaterThan(0.5);
    expect(Math.abs(lit / windows / BEFORE.lit - 1)).toBeLessThan(0.05);
    expect(Math.abs(light / windows / BEFORE.light - 1)).toBeLessThan(0.05);
  });

  it("are not alike from one tower to the next: some have hardly anybody, some are at work", () => {
    const habits = towers.map(habitsOf);
    expect(new Set(habits.map(({ office }) => office))).toEqual(new Set([4, 5, 6]));
    for (const { dark, work, open } of habits) {
      expect(dark).toBeGreaterThan(0.25);
      expect(dark).toBeLessThan(work);
      expect(open).toBeLessThan(WINDOWS.work.lit);
    }
    const shares = habits.map(({ dark }) => dark);
    expect(Math.max(...shares) - Math.min(...shares)).toBeGreaterThan(0.2);
  });

  it("are drawn with the numbers they are counted with, and three of a wall still keep their own hours", () => {
    const city = new CityDistrict();
    const walls = city.root.getObjectByName("CityTowers") as InstancedMesh<BufferGeometry, ShaderMaterial>;
    const { vertexShader, fragmentShader, uniforms } = walls.material;
    for (const value of [WINDOWS.lamp, WINDOWS.half, WINDOWS.quarter, WINDOWS.odd, WINDOWS.sill.height, WINDOWS.sill.light]) expect(fragmentShader).toContain(String(value));
    for (const value of [WINDOWS.busy.least, WINDOWS.busy.most, WINDOWS.dark.most, WINDOWS.dark.less, WINDOWS.work.share, WINDOWS.open.least, WINDOWS.open.more]) expect(vertexShader).toContain(String(value));
    // What a tower or a wall has for its own is worked out once, in the vertex shader; a window asks for two draws and no more.
    expect(fragmentShader.match(/= draws\(/g)).toHaveLength(2);
    expect(fragmentShader).not.toContain("hash(");
    // Somebody goes home, or comes back for something: by the night's clock.
    expect(uniforms.uNight).toBe(nightUniforms.uNight);
    expect(vertexShader).toContain("vCrew = crewOf( aTower.w, aTower.xyz, aGlass );");
    expect(fragmentShader).toContain("lit = mix( lit, vCrew.z, theirs.x * theirs.y );");
    city.dispose();
  });
});
