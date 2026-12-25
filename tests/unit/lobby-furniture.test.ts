import { Box3, BufferGeometry, Matrix4, Mesh, MeshStandardMaterial, ShaderLib, Texture, Vector3, type Camera, type Group, type Material, type Object3D, type Scene, type ShaderMaterial, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { describe, expect, it, vi } from "vitest";
import { HQ } from "@/game/world/layout";
import { LOBBY_MONOGRAM } from "@/game/world/layout/massing";
import { Furnishings, furnishings, shelfAt, type Part, type Piece } from "@/game/world/lobby/Furnishings";
import { BLADES, bladeAt, EdgeLight, edgesGeometry, LINE_OF_BLADES, Sculpture, sculptureGeometry, STROKES, TOUCH } from "@/game/world/lobby/Sculpture";
import { FLOORS } from "@/game/world/places";

const { podium, reception, lobbyMark } = HQ;
const H = podium.height;
const { desk, decor, sculpture: volume } = reception;
const { reading, table } = decor;
/** What rests on something touches it: a hair is let pass. */
const HAIR = 1e-4;

const corners = (geometry: BufferGeometry): Vector3[] => {
  const at = geometry.getAttribute("position");
  return Array.from({ length: at.count }, (_, index) => new Vector3().fromBufferAttribute(at, index));
};
const boxOf = (points: readonly Vector3[]): Box3 => new Box3().setFromPoints([...points]);

describe("the sculpture over the desk", () => {
  const blades = Array.from({ length: BLADES }, (_, index) => bladeAt(index));
  const pointsOf = (index: number) => [...blades[index]!.crease, ...blades[index]!.over, ...blades[index]!.under];
  const boxes = blades.map((_, index) => boxOf(pointsOf(index)));

  it("has a blade for each floor, each going the way its stroke of the monogram goes, all of them opened by one measure", () => {
    expect(BLADES).toBe(FLOORS.length);
    const opened = STROKES.map((stroke, index) => {
      const [a, b] = [LOBBY_MONOGRAM[stroke]!, LOBBY_MONOGRAM[stroke + 1]!];
      const [from, to] = [LINE_OF_BLADES[index]!, LINE_OF_BLADES[index + 1]!];
      return ((b[1] - a[1]) / (b[0] - a[0])) / ((to[1] - from[1]) / (to[0] - from[0]));
    });
    for (const measure of opened) expect(measure).toBeCloseTo(opened[0]!, 6);
    expect(opened[0]!).toBeGreaterThan(1);
    // Up, down, up, down, up.
    LINE_OF_BLADES.slice(1).forEach(([, y], index) => expect(Math.sign(y - LINE_OF_BLADES[index]![1])).toBe(index % 2 === 0 ? 1 : -1));
  });

  it("climbs across the room, the first floor's the lowest: five heights, in the order of the floors", () => {
    const heights = blades.map(({ crease }) => (crease[0]!.y + crease.at(-1)!.y) / 2);
    heights.slice(1).forEach((height, index) => expect(height - heights[index]!, `${index + 2}`).toBeGreaterThan(0.12));
    // Read as one line, from left to right, with air between one and the next; and no blade is over another.
    blades.slice(1).forEach(({ crease }, index) => {
      const gap = crease[0]!.distanceTo(blades[index]!.crease.at(-1)!);
      expect(gap).toBeGreaterThan(0.05);
      expect(gap).toBeLessThan(0.25);
      expect(boxes[index + 1]!.min.x).toBeGreaterThan(boxes[index]!.max.x);
    });
  });

  it("is wide in the middle and nothing at its ends, and folded: no two facets of a blade look the same way", () => {
    for (const { crease, over, under } of blades) {
      for (const line of [over, under]) for (const end of [0, -1] as const) expect(line.at(end)!.distanceTo(crease.at(end)!)).toBeLessThan(1e-9);
      const long = crease[0]!.distanceTo(crease.at(-1)!);
      for (const at of [1, 2]) {
        const wide = over[at]!.distanceTo(under[at]!);
        expect(wide).toBeGreaterThan(0.15);
        expect(wide / long).toBeLessThan(0.25);
        // The crease stands out in front of both edges: a strip bent into an open V.
        expect(crease[at]!.z).toBeGreaterThan(Math.max(over[at]!.z, under[at]!.z) + 0.02);
      }
    }
    const made = sculptureGeometry();
    const [normal, outward] = [made.getAttribute("normal"), made.getAttribute("aOut")];
    const ways: Vector3[] = [];
    for (let index = 0; index < normal.count; index += 3) {
      const way = new Vector3().fromBufferAttribute(normal, index);
      expect(way.length()).toBeCloseTo(1, 4);
      if (new Vector3().fromBufferAttribute(outward, index).length() === 0 && way.z > 0.3) ways.push(way);
    }
    const looks = new Set(ways.map((way) => way.toArray().map((value) => value.toFixed(2)).join()));
    expect(looks.size).toBeGreaterThan(BLADES * 6);
  });

  it("hangs in its own volume: over the monogram with room to spare, under the ceiling, well before the panel", () => {
    const all = boxes.reduce((sum, box) => sum.union(box), new Box3());
    expect(all.min.x).toBeGreaterThanOrEqual(volume.x0 - HAIR);
    expect(all.max.x).toBeLessThanOrEqual(volume.x1 + HAIR);
    expect(all.min.y).toBeGreaterThanOrEqual(volume.low - HAIR);
    expect(all.max.y).toBeLessThanOrEqual(volume.high + HAIR);
    expect(Math.max(all.max.z - volume.z, volume.z - all.min.z)).toBeLessThan(0.35);
    const letters = Math.max(...LOBBY_MONOGRAM.map(([, y]) => y)) + lobbyMark.stroke / 2;
    expect(all.min.y).toBeGreaterThan(letters + 0.8);
    expect(all.min.z).toBeGreaterThan(reception.backZ + lobbyMark.proud + 1.2);
    // The cables, and nothing else of it, go on up to the ceiling, and no further; and each goes straight up from its blade, past no other.
    const whole = corners(sculptureGeometry());
    expect(Math.max(...whole.map(({ y }) => y))).toBeCloseTo(reception.ceiling, 6);
    const feet = blades.flatMap(({ over }) => over.slice(1, -1));
    for (const point of whole.filter(({ y }) => y > volume.high + HAIR)) expect(feet.some((foot) => Math.hypot(foot.x - point.x, foot.z - point.z) < 0.02)).toBe(true);
  });

  it("is closed, and seen from outside on every side", () => {
    const made = sculptureGeometry();
    const [at, outward] = [corners(made), made.getAttribute("aOut")];
    let volumeOf = 0;
    const around = new Vector3();
    for (let index = 0; index < at.length; index += 3) {
      if (new Vector3().fromBufferAttribute(outward, index).length() > 0) continue;
      const [a, b, c] = [at[index]!, at[index + 1]!, at[index + 2]!];
      volumeOf += a.dot(b.clone().cross(c)) / 6;
      around.add(b.clone().sub(a).cross(c.clone().sub(a)));
    }
    // A closed skin has as much of it looking one way as the other; wound outwards, it holds something: the sheet's own thickness.
    expect(around.length()).toBeLessThan(1e-4);
    expect(volumeOf).toBeGreaterThan(0.01);
    expect(volumeOf).toBeLessThan(0.08);
  });

  it("lights on the bronze itself, corner for corner, and only under each crease", () => {
    const [lit, bronze] = [edgesGeometry(), sculptureGeometry()];
    const key = (point: Vector3) => point.toArray().map((value) => value.toFixed(5)).join();
    const metal = new Set(corners(bronze).map(key));
    for (const point of corners(lit)) expect(metal.has(key(point))).toBe(true);
    const [blade, far] = [lit.getAttribute("aBlade"), lit.getAttribute("aFar")];
    const at = corners(lit);
    for (let index = 0; index < blade.count; index += 1) {
      const { under, over } = blades[blade.getX(index)]!;
      const edge = Math.min(...under.map((point) => Math.hypot(point.x - at[index]!.x, point.y - at[index]!.y)));
      if (far.getX(index) === 0) expect(edge).toBeLessThan(1e-4);
      expect(over.slice(1, -1).some((point) => point.distanceTo(at[index]!) < 1e-3)).toBe(false);
    }
    expect(new Set(blade.array).size).toBe(BLADES);
  });
});

describe("the touch of colour", () => {
  const whole = TOUCH.rise + TOUCH.hold + TOUCH.fade;
  const run = (light: EdgeLight, seconds: number, step = 1 / 60) => {
    for (let left = seconds; left > 1e-9; left -= step) light.step(Math.min(step, left));
    return light;
  };

  it("comes in a quarter of a second, stays, goes, and is at rest", () => {
    const light = new EdgeLight();
    expect(light.resting).toBe(true);
    light.light(false);
    expect(light.shown).toBe(0);
    expect(run(light, TOUCH.rise / 2).shown).toBeCloseTo(0.5, 1);
    expect(run(light, TOUCH.rise / 2 + 0.01).shown).toBe(1);
    expect(run(light, TOUCH.hold - 0.05).shown).toBe(1);
    expect(run(light, TOUCH.fade / 2 + 0.05).shown).toBeCloseTo(0.5, 1);
    expect(run(light, TOUCH.fade / 2 + 0.02).resting).toBe(true);
    expect(light.shown).toBe(0);
  });

  it("is where it would be however long the steps are", () => {
    for (const seconds of [0.1, 0.25, 0.6, 1.15, 1.4, 1.9]) {
      const [fine, one, two] = [new EdgeLight(), new EdgeLight(), new EdgeLight()];
      for (const light of [fine, one, two]) light.light(false);
      run(fine, seconds, 1 / 240);
      one.step(seconds);
      two.step(seconds * 0.3);
      two.step(seconds * 0.7);
      expect(one.shown, `${seconds}`).toBeCloseTo(fine.shown, 4);
      expect(two.shown, `${seconds}`).toBeCloseTo(fine.shown, 4);
    }
    const late = new EdgeLight();
    late.light(false);
    late.step(60);
    expect(late.resting).toBe(true);
  });

  it("goes from where it is, and comes from where it is: never a jump", () => {
    const light = new EdgeLight();
    light.light(false);
    let last = 0;
    const step = 1 / 120;
    // Asked for, left, asked for again and left again, at whatever moment.
    for (let tick = 0; tick < 600; tick += 1) {
      if (tick === 14 || tick === 60 || tick === 200) light.leave(false);
      if (tick === 40 || tick === 130 || tick === 140) light.light(false);
      light.step(step);
      expect(Math.abs(light.shown - last)).toBeLessThan((1.5 * step) / TOUCH.rise + 1e-9);
      last = light.shown;
    }
    expect(light.resting).toBe(true);
  });

  it("with less movement asked for, is there at once, stays as long, and is gone at once", () => {
    const light = new EdgeLight();
    light.light(true);
    expect(light.shown).toBe(1);
    expect(run(light, whole - 0.05).shown).toBe(1);
    expect(run(light, 0.1).resting).toBe(true);
    light.light(true);
    light.leave(true);
    expect(light.shown).toBe(0);
  });
});

/** Which edges have colour, as the sculpture says it. */
const lit = (sculpture: Sculpture): Record<string, number> => Object.fromEntries(sculpture.report === "rest" ? [] : sculpture.report.split(" ").map((entry) => entry.split(":")).map(([floor, level]) => [floor, Number(level)]));
const named = (root: Object3D, name: string) => root.getObjectByName(name) as Mesh<BufferGeometry, ShaderMaterial>;
const draw = (mesh: Mesh) => mesh.onBeforeRender(null as unknown as WebGLRenderer, null as unknown as Scene, null as unknown as Camera, mesh.geometry, mesh.material as Material, null as unknown as Group);

describe("the sculpture in the scene", () => {
  it("lights one edge and no other, and is at rest again by itself", () => {
    const sculpture = new Sculpture();
    expect(sculpture.report).toBe("rest");
    for (let blade = 0; blade < BLADES; blade += 1) {
      sculpture.touch(blade, false);
      sculpture.update(TOUCH.rise + 0.1);
      expect(lit(sculpture)).toEqual({ [`0${blade + 1}`]: 1 });
      expect([...(named(sculpture.root, "Lobby:edges").material.uniforms.uLit!.value as Float32Array)]).toEqual(Array.from({ length: BLADES }, (_, index) => (index === blade ? 1 : 0)));
      sculpture.update(5);
      expect(sculpture.report).toBe("rest");
    }
    sculpture.dispose();
  });

  it("with a change of mind, the one that was lit goes from where it is while the new one comes", () => {
    const sculpture = new Sculpture();
    sculpture.touch(0, false);
    sculpture.update(TOUCH.rise + 0.2);
    sculpture.touch(3, false);
    sculpture.update(0.1);
    const now = lit(sculpture);
    expect(Object.keys(now)).toEqual(["01", "04"]);
    expect(now["01"]).toBeGreaterThan(0.8);
    expect(now["04"]).toBeGreaterThan(0.2);
    // In any order, and however fast: in the end only the last is lit, and then none.
    let state = 7;
    const random = () => (state = (state * 9301 + 49297) % 233280) / 233280;
    for (let round = 0; round < 60; round += 1) {
      const blade = Math.floor(random() * BLADES);
      sculpture.touch(blade, round % 7 === 0);
      sculpture.update(random() * (round % 5 === 0 ? 3 : 0.12));
      for (const level of Object.values(lit(sculpture))) expect(level >= 0 && level <= 1).toBe(true);
    }
    sculpture.touch(2, false);
    sculpture.update(TOUCH.fade + 0.01);
    expect(Object.keys(lit(sculpture))).toEqual(["03"]);
    sculpture.update(3);
    expect(sculpture.report).toBe("rest");
    // Asked for less movement: one there, the other gone.
    sculpture.touch(1, false);
    sculpture.update(0.4);
    sculpture.touch(4, true);
    expect(lit(sculpture)).toEqual({ "05": 1 });
    sculpture.dispose();
  });

  it("minds no floor there is no blade for, and no step of nothing", () => {
    const sculpture = new Sculpture();
    for (const nobody of [-1, 5, 1.5, Number.NaN]) sculpture.touch(nobody, false);
    sculpture.update(0.1);
    expect(sculpture.report).toBe("rest");
    sculpture.touch(1, false);
    sculpture.update(0);
    sculpture.update(-1);
    expect(sculpture.report).toBe("02:0.00");
    sculpture.dispose();
  });

  it("draws its edges once, unseen, to have them ready, and after that only while one is lit; at rest nothing is worked out", () => {
    const sculpture = new Sculpture();
    const edges = named(sculpture.root, "Lobby:edges");
    expect(edges.visible).toBe(true);
    draw(edges);
    expect(edges.visible).toBe(false);
    sculpture.update(1);
    expect(edges.visible).toBe(false);
    sculpture.touch(2, false);
    expect(edges.visible).toBe(true);
    draw(edges);
    expect(edges.visible).toBe(true);
    sculpture.update(9);
    expect(edges.visible).toBe(false);
    const step = vi.spyOn(EdgeLight.prototype, "step");
    for (let frame = 0; frame < 100; frame += 1) sculpture.update(1 / 60);
    expect(step).not.toHaveBeenCalled();
    step.mockRestore();
    sculpture.dispose();
  });

  it("is two meshes and under five hundred triangles, and nothing of it moves", () => {
    const sculpture = new Sculpture();
    const meshes: Mesh[] = [];
    sculpture.root.traverse((object) => {
      expect(object.matrixAutoUpdate).toBe(false);
      expect(object.matrix.equals(new Matrix4())).toBe(true);
      if ((object as Mesh).isMesh) meshes.push(object as Mesh);
    });
    expect(meshes).toHaveLength(2);
    expect(sculpture.triangles).toBeLessThan(500);
    sculpture.dispose();
  });

  it("finds in three's own shader what it changes there", () => {
    const sculpture = new Sculpture();
    const metal = named(sculpture.root, "Lobby:blades").material as unknown as MeshStandardMaterial;
    const { vertexShader, fragmentShader } = ShaderLib.standard;
    const shader = { vertexShader, fragmentShader, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
    metal.onBeforeCompile(shader, null as unknown as WebGLRenderer);
    expect(shader.vertexShader).toContain("attribute vec3 aOut;");
    expect(shader.vertexShader).toContain("transformed += aOut");
    expect(shader.fragmentShader).toContain("totalEmissiveRadiance *= vColor.rgb;");
    // What it reads there is still what three calls it.
    expect(vertexShader.indexOf("#include <common>")).toBeLessThan(vertexShader.indexOf("#include <begin_vertex>"));
    expect(fragmentShader.indexOf("vec3 totalEmissiveRadiance")).toBeLessThan(fragmentShader.indexOf("#include <emissivemap_fragment>"));
    sculpture.dispose();
  });

  it("reflects the lobby, asking for a new program only when that changes; and gives back what it made", () => {
    const sculpture = new Sculpture();
    const [blades, edges] = [named(sculpture.root, "Lobby:blades"), named(sculpture.root, "Lobby:edges")];
    const metal = blades.material as unknown as MeshStandardMaterial;
    const lobby = new Texture();
    const before = metal.version;
    sculpture.reflect(null);
    expect(metal.version).toBe(before);
    sculpture.reflect(lobby);
    sculpture.reflect(lobby);
    expect(metal.envMap).toBe(lobby);
    expect(metal.version).toBe(before + 1);
    const gone: string[] = [];
    for (const [name, thing] of Object.entries({ bladesShape: blades.geometry, edgesShape: edges.geometry, bronze: metal, touch: edges.material })) thing.addEventListener("dispose", () => gone.push(name));
    lobby.addEventListener("dispose", () => gone.push("lobby"));
    sculpture.dispose();
    expect(gone.sort()).toEqual(["bladesShape", "bronze", "edgesShape", "touch"]);
    expect(sculpture.root.children).toHaveLength(0);
  });
});

describe("the desk and the corner to read in", () => {
  const pieces = furnishings(false);
  const boxFor = (parts: readonly Part[]) => boxOf(parts.flatMap(({ geometry }) => corners(geometry)));
  const box = Object.fromEntries(Object.entries(pieces).map(([name, parts]) => [name, boxFor(parts)])) as Record<Piece, Box3>;
  const DESK_TOP = H + desk.height;
  const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));
  /** Whether two boxes are in one another, and not only side by side. */
  const into = (a: Box3, b: Box3) => {
    const shared = a.clone().intersect(b);
    return !shared.isEmpty() && Math.min(...shared.getSize(new Vector3()).toArray()) > HAIR;
  };
  const within = (inner: Box3, outer: Box3, name: string) => {
    const slack = outer.clone().expandByScalar(HAIR);
    expect(slack.containsBox(inner), `${name}: ${JSON.stringify([inner, outer])}`).toBe(true);
  };

  it("ribs the whole front of the desk, between its plinth and its top, and nothing else of it", () => {
    const { pitch, width, proud, low, high } = desk.ribs;
    within(box.ribs, block(-desk.halfWidth, desk.halfWidth, H + low, H + high, desk.frontZ, desk.frontZ + proud), "ribs");
    expect(low).toBeGreaterThan(desk.plinth);
    expect(high).toBeLessThan(desk.height);
    const middles = pieces.ribs.map(({ geometry }) => boxOf(corners(geometry)).getCenter(new Vector3()).x);
    expect(middles).toHaveLength(Math.round((desk.halfWidth * 2) / pitch));
    middles.slice(1).forEach((x, index) => expect(x - middles[index]!).toBeCloseTo(pitch, 6));
    expect(middles[0]! + middles.at(-1)!).toBeCloseTo(0, 6);
    expect(desk.halfWidth + middles[0]!).toBeLessThan(pitch);
    for (const { geometry } of pieces.ribs) expect(boxOf(corners(geometry)).getSize(new Vector3()).x).toBeCloseTo(width, 6);
  });

  it("turns the screen to whoever stands at her post, leaning as far as it is said to", () => {
    const { terminal } = desk;
    const face = pieces.terminal.find(({ stuff }) => stuff === "lit")!.geometry;
    const normal = new Vector3().fromBufferAttribute(face.getAttribute("normal"), 0);
    // Lying down it would look at the ceiling: its lean from the level is what its face is off the upright.
    expect(Math.acos(normal.y)).toBeCloseTo(terminal.tilt, 4);
    const middle = boxOf(corners(face)).getCenter(new Vector3());
    const toward = new Vector3(reception.guide.post.x - middle.x, 0, reception.guide.post.z - middle.z).normalize();
    expect(normal.clone().setY(0).normalize().dot(toward)).toBeGreaterThan(0.99);
    expect(Math.hypot(middle.x - terminal.x, middle.z - terminal.z)).toBeLessThan(0.05);
    // As wide and as tall as it is said to be, on the desk and not over its edges.
    const leaf = corners(pieces.terminal[0]!.geometry);
    const across = new Vector3(0, 1, 0).cross(normal).normalize();
    const spread = leaf.map((point) => point.dot(across));
    expect(Math.max(...spread) - Math.min(...spread)).toBeCloseTo(terminal.width, 4);
    const up = normal.clone().cross(across);
    const tall = leaf.map((point) => point.dot(up));
    expect(Math.max(...tall) - Math.min(...tall)).toBeCloseTo(terminal.height, 4);
  });

  it("keeps what is on the desk on the desk, clear of the screen and the telephone that were there", () => {
    const top = block(-desk.halfWidth, desk.halfWidth, DESK_TOP, DESK_TOP + 0.6, desk.backZ, desk.frontZ);
    for (const name of ["terminal", "deskLamp"] as const) {
      within(box[name], top, name);
      expect(box[name].min.y).toBeCloseTo(DESK_TOP, 4);
    }
    expect(into(box.terminal, box.deskLamp)).toBe(false);
    const { phone, screens } = decor;
    expect(into(box.deskLamp, block(phone.x0, phone.x1, DESK_TOP, DESK_TOP + 0.08, phone.z0 - 0.015, phone.z1 + 0.015))).toBe(false);
    for (const { x0, x1 } of screens) for (const piece of [box.deskLamp, box.terminal]) expect(into(piece, block(x0, x1, DESK_TOP, DESK_TOP + 0.34, desk.backZ + 0.24, desk.backZ + 0.27))).toBe(false);
    // The lamp is as tall and as wide as it is said to be, and stands where it is said to.
    const [size, middle] = [box.deskLamp.getSize(new Vector3()), box.deskLamp.getCenter(new Vector3())];
    expect(size.y).toBeCloseTo(desk.lamp.height, 3);
    expect(size.x).toBeLessThanOrEqual(desk.lamp.radius * 2 + HAIR);
    expect(size.x).toBeGreaterThan(desk.lamp.radius * 1.95);
    expect(Math.hypot(middle.x - desk.lamp.x, middle.z - desk.lamp.z)).toBeLessThan(0.005);
  });

  it("stands the reading lamp on its block, and leans it over the end of the sofa", () => {
    const { lamp, side } = reading;
    const foot = corners(pieces.readingLamp[0]!.geometry);
    within(boxOf(foot), block(side.x0, side.x1, H + side.height, H + side.height + 0.05, side.z0, side.z1), "foot");
    expect(box.readingLamp.min.y).toBeCloseTo(H + side.height, 4);
    expect(box.readingLamp.max.y).toBeCloseTo(H + lamp.height, 3);
    const shade = boxOf(pieces.readingLamp.filter(({ stuff }) => stuff === "lit").flatMap(({ geometry }) => corners(geometry)));
    const mouth = shade.getCenter(new Vector3());
    expect(Math.hypot(mouth.x - lamp.head.x, mouth.z - lamp.head.z)).toBeLessThan(0.005);
    // Over the seat, a good way over the cushions, and clear of the slab and the bookcase behind it.
    const seat = decor.sofas.find(({ id }) => id === "sofa-slab")!;
    expect(mouth.x > seat.x0 && mouth.x < seat.x1 && mouth.z > seat.z0 && mouth.z < seat.z1).toBe(true);
    expect(shade.min.y).toBeGreaterThan(box.cushions.max.y + 0.15);
    // The bake's own lamp is up inside the shade: it is seen by nobody.
    expect(H + lamp.height - 0.1).toBeGreaterThan(shade.max.y);
    expect(into(box.readingLamp, block(reading.shelf.x0, reading.shelf.x1, H, H + reading.shelf.height, reading.shelf.z0, reading.shelf.z1))).toBe(false);
    expect(box.readingLamp.min.x).toBeGreaterThan(-reception.halfWidth + HQ.memorial.thickness);
  });

  it("lays two cushions on the seat, against its back, and in neither of them nor in one another", () => {
    const sofa = decor.sofas.find(({ id }) => id === "sofa-slab")!;
    const seat = H + decor.sofa.seat + decor.sofa.cushion;
    const [linen, orange] = pieces.cushions.map(({ geometry }) => boxOf(corners(geometry))) as [Box3, Box3];
    expect(pieces.cushions).toHaveLength(2);
    for (const cushion of [linen, orange]) {
      within(cushion, block(sofa.x0, sofa.x1, seat, seat + 0.6, sofa.z0, sofa.z1), "cushion");
      expect(cushion.min.y - seat).toBeLessThan(0.005);
      expect(cushion.min.x - sofa.x0).toBeLessThan(0.006);
    }
    expect(into(linen, orange)).toBe(false);
    // Matt, and with no light of their own: the orange one is cloth, not a lamp.
    for (const { stuff } of pieces.cushions) expect(stuff).toBe("matte");
    // Full: every face of them looks out.
    for (const { geometry } of pieces.cushions) {
      const [at, normal] = [corners(geometry), geometry.getAttribute("normal")];
      const middle = boxOf(at).getCenter(new Vector3());
      let outwards = 0;
      for (let index = 0; index < at.length; index += 3) if (new Vector3().fromBufferAttribute(normal, index).dot(at[index]!.clone().sub(middle)) > 0) outwards += 1;
      expect(outwards / (at.length / 3)).toBeGreaterThan(0.95);
    }
  });

  it("keeps the tray on the table, a good way from the book", () => {
    const { book } = reading;
    const top = H + table.height;
    within(box.tray, block(table.x0, table.x1, top, top + 0.35, table.z0, table.z1), "tray");
    expect(box.tray.min.y).toBeCloseTo(top, 4);
    // However the book is turned, there is a hand's breadth of table between the two.
    const reach = Math.max(book.width, book.height) / 2;
    expect(box.tray.max.x).toBeLessThan(book.x - reach - 0.2);
    // The pot stands in the tray, and is of a pale clay cut in facets.
    const pot = boxOf(pieces.tray.filter(({ stuff }) => stuff === "matte").slice(0, 1).flatMap(({ geometry }) => corners(geometry)));
    const metal = boxOf(pieces.tray.filter(({ stuff }) => stuff === "graphite").flatMap(({ geometry }) => corners(geometry)));
    expect(pot.min.x > metal.min.x && pot.max.x < metal.max.x && pot.min.z > metal.min.z && pot.max.z < metal.max.z).toBe(true);
  });

  it("puts books on the shelves and a plant over the edge of the highest, through none of its boards", () => {
    const { shelf } = reading;
    const board = 0.045;
    const [low, high] = [shelf.z0 + board, shelf.z1 - board];
    const boards = Array.from({ length: shelf.shelves }, (_, row) => block(shelf.x0 + 0.02, shelf.x1 - 0.012, shelfAt(row) - board, shelfAt(row), low, high));
    boards.push(block(shelf.x0, shelf.x1, H + shelf.height - board, H + shelf.height, low, high));
    const ends = [block(shelf.x0, shelf.x1, H, H + shelf.height, shelf.z0, low), block(shelf.x0, shelf.x1, H, H + shelf.height, high, shelf.z1)];
    const back = block(shelf.x0 - 1, shelf.x0 + 0.02, H, H + shelf.height, shelf.z0, shelf.z1);
    within(box.books, block(shelf.x0 + 0.02, shelf.x1, H, H + shelf.height, low, high), "books");
    for (const { geometry } of pieces.books) {
      const book = boxOf(corners(geometry));
      for (const solid of [...boards, ...ends, back]) expect(into(book, solid)).toBe(false);
      expect(into(book, box.hanging)).toBe(false);
    }
    // Rows of them, each resting on its shelf.
    for (let row = 0; row < shelf.shelves; row += 1) expect(pieces.books.some(({ geometry }) => Math.abs(boxOf(corners(geometry)).min.y - shelfAt(row)) < HAIR), `${row}`).toBe(true);

    const pot = boxOf(corners(pieces.hanging[0]!.geometry));
    expect(pot.min.y).toBeCloseTo(shelfAt(shelf.shelves - 1), 4);
    // Every leaf is over the board it stands on, or out before the bookcase: none goes through it.
    const leaves = corners(pieces.hanging.at(-1)!.geometry);
    for (const point of leaves) for (const solid of [...boards, ...ends, back]) expect(solid.clone().expandByScalar(-HAIR).containsPoint(point), JSON.stringify(point)).toBe(false);
    expect(Math.min(...leaves.map(({ y }) => y))).toBeLessThan(shelfAt(shelf.shelves - 1) - 0.4);
    // It hangs no further out than a hand, and clear of the lamp.
    expect(box.hanging.max.x).toBeLessThan(shelf.x1 + 0.15);
    expect(into(box.hanging, box.readingLamp)).toBe(false);
  });

  it("is one mesh to each thing it is made of, and light; on a modest device lighter, with no plants and half the ribs", () => {
    const metals = { pale: new MeshStandardMaterial(), graphite: new MeshStandardMaterial() };
    const [whole, plain] = [new Furnishings(metals, false), new Furnishings(metals, true)];
    for (const furniture of [whole, plain]) {
      const meshes = furniture.root.children as Mesh[];
      expect(meshes).toHaveLength(5);
      expect(new Set(meshes.map(({ material }) => material)).size).toBe(5);
      furniture.root.traverse((object) => {
        expect(object.matrixAutoUpdate).toBe(false);
        expect(object.matrix.equals(new Matrix4())).toBe(true);
      });
      for (const { geometry } of meshes) for (const point of corners(geometry)) expect(Number.isFinite(point.lengthSq())).toBe(true);
    }
    expect(whole.triangles).toBeLessThan(5000);
    expect(plain.triangles).toBeLessThan(whole.triangles * 0.8);
    const simple = furnishings(true);
    expect(simple.ribs.length).toBe(pieces.ribs.length / 2);
    expect(simple.hanging).toHaveLength(0);
    expect(simple.tray.length).toBe(pieces.tray.length - 1);
    // Every other piece is there, whatever the device.
    for (const name of ["terminal", "deskLamp", "readingLamp", "cushions", "books"] as const) expect(simple[name].length).toBe(pieces[name].length);
    whole.dispose();
    plain.dispose();
  });

  it("gives back what it made, and leaves the metals it was lent as they were", () => {
    const metals = { pale: new MeshStandardMaterial(), graphite: new MeshStandardMaterial() };
    const furniture = new Furnishings(metals, false);
    const meshes = furniture.root.children as Mesh<BufferGeometry, Material>[];
    const gone = new Set<unknown>();
    for (const { geometry, material } of meshes) for (const thing of [geometry, material]) (thing as Material).addEventListener("dispose", () => gone.add(thing));
    const lobby = new Texture();
    lobby.addEventListener("dispose", () => gone.add(lobby));
    furniture.reflect(lobby);
    furniture.reflect(lobby);
    // Its own take the lobby's light, once; the lent ones have theirs from whoever lent them.
    for (const { material } of meshes) {
      if (material === metals.pale || material === metals.graphite) expect((material as MeshStandardMaterial).envMap).toBeNull();
      else if ((material as MeshStandardMaterial).isMeshStandardMaterial) {
        expect((material as MeshStandardMaterial).envMap).toBe(lobby);
        expect(material.version).toBe(1);
      }
    }
    furniture.dispose();
    for (const { geometry, material } of meshes) {
      expect(gone.has(geometry)).toBe(true);
      expect(gone.has(material)).toBe(material !== metals.pale && material !== metals.graphite);
    }
    expect(gone.has(lobby)).toBe(false);
    expect(furniture.root.children).toHaveLength(0);
  });
});
