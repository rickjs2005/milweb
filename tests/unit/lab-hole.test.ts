import { beforeEach, describe, expect, it } from "vitest";
import { LinearFilter, RepeatWrapping, type BufferGeometry, type Data3DTexture, type Mesh, type Points, type ShaderMaterial } from "three";

import { guideWays, specialistWays } from "@/game/interaction/guideWays";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { KM_PER_SUN, MASS } from "@/game/python/mass";
import { BLACK_HOLE_FRAGMENT, BLACK_HOLE_NOISE } from "@/game/world/floors/lab/blackHole";
import { Hole, holeSize, type HoleState } from "@/game/world/floors/lab/Hole";
import { COVER_STEP, coverFor, HOLE_LENS, HOLE_SIGHT, holeSpan, holeView, sightFromTop } from "@/game/world/floors/lab/holeView";
import { buildLens, LENS, lensAt, lensTable, SHADOW_EDGE, traceRay } from "@/game/world/floors/lab/lensing";
import { ARMS, armBase, CORE_STAND, FORMING, HOLE, HOLE_CHANNEL, HOLE_LARGEST, PIT, POST, RAIL, RING, SIGHT } from "@/game/world/floors/lab/plan";
import { worksOf } from "@/data/portfolio";
import { floorById, ROOM } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { useInteraction } from "@/store/interaction";

const lab = floorById("lab");

/** The pictures it is made in: Rick's wide screen, a laptop, and a phone held upright, where the exercise is the foot of the screen. */
const SCREENS: readonly (readonly [string, number, number, number])[] = [
  ["1908 × 872", 1908, 872, 0],
  ["1440 × 810", 1440, 810, 0],
  ["390 × 844", 390, 844, 0.38],
  ["390 × 844 with the keyboard up", 390, 844, 0.62],
];

const FRAME = 1 / 60;
const idle: HoleState = { active: false, radius: null, runs: 0 };
const run = (mass: number, runs: number): HoleState => ({ active: true, radius: KM_PER_SUN * mass, runs });

/** Steps a hole through `seconds` of the same state; says whether a run began in them. */
const step = (hole: Hole, state: HoleState, seconds: number): boolean => {
  let began = false;
  for (let i = 0; i < Math.round(seconds / FRAME); i += 1) began = hole.update(FRAME, state) || began;
  return began;
};

/** The exercise's panel open, as the key at the railing opens it. */
const open = () => {
  const thing = interactablesAt("lab").find((item) => item.kind === "hole")!;
  useInteraction.getState().use(thing);
};

describe("the black hole made at the Lab's pit with one line of Python", () => {
  beforeEach(() => {
    useInteraction.getState().close();
  });

  it("hangs on the sight: over the pit's middle, over the ring and every head, between the two arms", () => {
    // The one point of the machine: what the arms aim at, where the points converge, where the hole is.
    expect(HOLE).toBe(SIGHT);
    expect(HOLE.x).toBeCloseTo(PIT.x, 9);
    expect(HOLE.z).toBeCloseTo(PIT.z, 9);
    // On the line the copper comes along from the lifts, through the command post.
    expect(HOLE.z).toBeCloseTo(CORE_STAND.z, 9);
    expect(HOLE.z).toBeCloseTo(POST.z, 9);
    // Over every head, and over the railing: its shadow at its largest clears both…
    expect(HOLE.y - SHADOW_EDGE * HOLE_LARGEST).toBeGreaterThan(Math.max(RAIL.height, 1.85));
    // …and the light bent round under it at its largest stays over the coils, with air between.
    expect(HOLE.y - 3.2 * HOLE_LARGEST).toBeGreaterThan(RING.y + RING.band + 0.5);
    // One arm to each side of it, their bases nearer the exercise's camera than it is.
    const placer = armBase(ARMS.placer.angle);
    const checker = armBase(ARMS.checker.angle);
    expect(Math.sign(placer.z - HOLE.z)).toBe(-Math.sign(checker.z - HOLE.z));
    expect(Math.min(placer.x, checker.x)).toBeGreaterThan(HOLE.x);
    // The channel that lights while one is made is the black hole's own experiment.
    expect(worksOf("lab")[HOLE_CHANNEL]!.slug).toBe("buraco-negro");
  });

  it("is as big as the radius Python returned says: twice the mass is twice the size, whatever the mass", () => {
    expect(holeSize(0)).toBe(0);
    expect(holeSize(-3)).toBe(0);
    for (let mass = MASS.least; mass * 2 <= MASS.most; mass += 1) expect(holeSize(KM_PER_SUN * mass * 2) / holeSize(KM_PER_SUN * mass), String(mass)).toBeCloseTo(2, 12);
    // The heaviest is the largest the camera has to show.
    expect(holeSize(KM_PER_SUN * MASS.most)).toBeCloseTo(HOLE_LARGEST, 12);
    expect(holeSize(KM_PER_SUN * MASS.suggested)).toBeCloseTo(HOLE_LARGEST / 3, 12);
  });

  it.each(SCREENS)("is seen with both arms whole and the sight a third of the way down, from a camera that stands in the hall, at %s", (_name, width, height, foot) => {
    const aspect = width / height;
    const view = holeView(aspect, lab.y, foot);
    const distance = view.position[0] - HOLE.x;
    // In the hall, on the lifts' side, on the copper's line, over every head.
    expect(distance).toBeGreaterThanOrEqual(HOLE_LENS.nearest - 1e-9);
    expect(distance).toBeLessThanOrEqual(HOLE_LENS.furthest + 1e-9);
    expect(view.position[0]).toBeLessThan(ROOM.east - 0.6);
    expect(view.position[2]).toBeCloseTo(HOLE.z, 9);
    expect(view.target[2]).toBeCloseTo(HOLE.z, 9);
    expect(view.position[1]).toBeCloseTo(lab.y + HOLE_LENS.height, 9);
    // The lens is given for this very picture: the brief's on a wide one, wider only where the hall is not deep enough.
    expect(view.exact).toBe(true);
    expect(view.fov).toBeGreaterThanOrEqual(HOLE_LENS.fov - 1e-9);
    expect(view.fov).toBeLessThanOrEqual(HOLE_LENS.widest + 1e-9);
    if (aspect >= 16 / 9) expect(view.fov).toBeCloseTo(HOLE_LENS.fov, 9);
    if (view.fov > HOLE_LENS.fov + 1e-6) expect(distance).toBeCloseTo(HOLE_LENS.furthest, 9);
    const tanHalf = Math.tan((view.fov * Math.PI) / 360);
    // Both arms' bases, flange and all, with room outside each.
    const { side, ahead } = holeSpan();
    expect(tanHalf * aspect * (distance - ahead)).toBeGreaterThanOrEqual(side - 1e-9);
    // On a wide picture, the reference's room: the bases' outer edges no further out than five sixths of it.
    if (aspect >= 16 / 9) expect(holeSpan(0).side / (tanHalf * aspect * (distance - ahead))).toBeLessThanOrEqual(1 / (1 + HOLE_LENS.room) + 1e-9);
    // The disc of the heaviest hole fits across the picture.
    expect(tanHalf * aspect * distance).toBeGreaterThan(11 * HOLE_LARGEST);
    // Where a point over the pit's middle is down the picture, from its top.
    const pitch = Math.atan2(view.target[1] - view.position[1], view.position[0] - view.target[0]);
    const down = (y: number) => 0.5 - Math.tan(Math.atan2(lab.y + y - view.position[1], distance) - pitch) / (2 * tanHalf);
    // The sight: a third of the way down, and less when the exercise covers the picture's foot — always in what is free.
    const sight = down(HOLE.y);
    expect(sight).toBeCloseTo(sightFromTop(foot), 6);
    expect(sight).toBeLessThanOrEqual(HOLE_SIGHT.most + 1e-9);
    expect(sight).toBeGreaterThanOrEqual(HOLE_SIGHT.least - 1e-9);
    expect(sight).toBeLessThan(1 - foot);
    if (foot === 0) expect(sight).toBeCloseTo(1 / 3, 6);
    // The heaviest hole's arcs are in the picture over it, and the ring under it is in what is free.
    expect(down(HOLE.y + 3.6 * HOLE_LARGEST)).toBeGreaterThan(0.03);
    expect(down(HOLE.y + 3.6 * HOLE_LARGEST)).toBeLessThan(sight);
    expect(down(RING.y)).toBeGreaterThan(sight);
  });

  it("is seen from the same place from one run to the next", () => {
    const aspect = 1440 / 810;
    // Nothing of the view depends on the mass, or on how far a hole has come: the picture's shape, the floor, what is covered.
    expect(holeView.length).toBeLessThanOrEqual(3);
    expect(holeView(aspect, lab.y, 0)).toEqual(holeView(aspect, lab.y, 0));
    // A phone held upright is taken from as far back as the hall goes, with a wider lens.
    const upright = holeView(390 / 844, lab.y, 0.3);
    expect(upright.position[0] - HOLE.x).toBeCloseTo(HOLE_LENS.furthest, 9);
    expect(upright.fov).toBeGreaterThan(HOLE_LENS.fov);
  });
});

describe("the camera on a phone, where the exercise covers the foot of the picture", () => {
  it("is not aimed again for a line of text more or less: two holes are compared from the same place", () => {
    // Measured on a 390 × 844 screen: the terminal, the first result (two lines), the second (one line).
    const terminal = 249 / 844;
    const first = 234 / 844;
    const second = 196 / 844;
    let aimed = coverFor(0, terminal);
    expect(aimed).toBe(terminal);
    aimed = coverFor(aimed, first);
    expect(aimed).toBe(terminal);
    aimed = coverFor(aimed, second);
    expect(aimed).toBe(terminal);
    const at = holeView(390 / 844, 96, aimed);
    expect(holeView(390 / 844, 96, coverFor(aimed, first))).toEqual(at);
    expect(Math.abs(second - terminal)).toBeLessThan(COVER_STEP);
  });

  it("is aimed again for a keyboard coming up and going away, and for the exercise being left", () => {
    const terminal = 249 / 844;
    const typing = (249 + 300) / 844;
    let aimed = coverFor(0, terminal);
    aimed = coverFor(aimed, typing);
    expect(aimed).toBe(typing);
    expect(holeView(390 / 844, 96, aimed).target[1]).toBeLessThan(holeView(390 / 844, 96, terminal).target[1]);
    aimed = coverFor(aimed, terminal);
    expect(aimed).toBe(terminal);
    // On a wide screen nothing is covered, whatever was before.
    expect(coverFor(aimed, 0)).toBe(0);
  });
});

describe("where the light of the disc comes from: the table the hole is drawn with", () => {
  it("lets nothing back from inside the shadow's edge, and bends the rest", () => {
    expect(SHADOW_EDGE).toBeCloseTo(2.598, 3);
    // Inside the edge a ray ends in the hole; outside it does not, all the way round. (Under the
    // middle, where the near side of the disc is in front of the shadow, a ray that is taken has
    // crossed the disc's plane on its way in: it is followed as far as its second crossing, and
    // that one is inside the disc's inner edge, where nothing shines.)
    for (const angle of [0, 0.7, 1.57, 2.4, 3.14, 4.2, 5.5]) {
      const inside = traceRay(Math.cos(angle) * (SHADOW_EDGE - 0.25), Math.sin(angle) * (SHADOW_EDGE - 0.25));
      const outside = traceRay(Math.cos(angle) * (SHADOW_EDGE + 0.25), Math.sin(angle) * (SHADOW_EDGE + 0.25));
      expect(inside.captured || Math.hypot(inside.second[0], inside.second[1]) < 1.5, `inside at ${angle}`).toBe(true);
      if (Math.sin(angle) >= 0) expect(inside.captured, `inside at ${angle}`).toBe(true);
      expect(outside.captured, `outside at ${angle}`).toBe(false);
    }
    // Far from it a ray is hardly bent, and crosses the disc's plane once, far away or never.
    expect(traceRay(14, 0.2).captured).toBe(false);
  });

  it("lifts the far side of the disc over the shadow, and brings it round under it", () => {
    // Just over the shadow the eye sees the far side of the disc (behind the hole: z < 0), bent up.
    const over = traceRay(0, SHADOW_EDGE + 0.9).first;
    expect(over[1]).toBeLessThan(0);
    expect(Math.hypot(over[0], over[1])).toBeGreaterThan(3);
    expect(Math.hypot(over[0], over[1])).toBeLessThan(11);
    // Under it, light of the far side that went round under the hole: a second crossing, behind the hole and inside the disc.
    const under = traceRay(0, -(SHADOW_EDGE + 1));
    expect(under.second[1]).toBeLessThan(0);
    expect(under.captured).toBe(false);
    expect(Math.hypot(under.second[0], under.second[1])).toBeGreaterThan(3);
    expect(Math.hypot(under.second[0], under.second[1])).toBeLessThan(11);
  });

  it("has no break in it under the disc: every ray starts over the disc's plane, and a row follows the row under it", () => {
    const tilt = (LENS.tilt * Math.PI) / 180;
    // The lowest row's ray starts over the plane too: started under it, its crossings would be counted one short.
    expect(LENS.from * Math.sin(tilt)).toBeGreaterThan(LENS.up * Math.cos(tilt));
    // Under the hole the disc's plane is met in front of it, farther out the lower the ray: from one
    // row to the next the place moves by one row's worth, never by a jump (a jump is a line of stray
    // light across the picture, where the table is read between the two).
    const step = (2 * LENS.up) / (LENS.rows - 1) / Math.sin(tilt);
    for (const column of [0, 24, 72, 144, LENS.columns - 1]) {
      let last: readonly [number, number, number] | null = null;
      for (let row = 0; lensAt(column, row).by <= -(SHADOW_EDGE + 0.5); row += 1) {
        const { bx, by } = lensAt(column, row);
        const { first, captured } = traceRay(bx, by);
        expect(captured, `${bx}, ${by}`).toBe(false);
        // In front of the hole (towards the eye), and outside any disc at the foot of the table.
        expect(first[1], `${bx}, ${by}`).toBeGreaterThan(0);
        if (last) expect(Math.hypot(first[0] - last[0], first[1] - last[1]), `${bx}, ${by}`).toBeLessThan(step * 2.5);
        last = first;
      }
      expect(last).not.toBeNull();
    }
  });

  it("is the same on the left as on the right, turned over: half of it is kept", () => {
    for (const [bx, by] of [
      [3.2, 0.4],
      [5, -1.2],
      [1.1, 3.4],
      [8, 2],
    ] as const) {
      const right = traceRay(bx, by);
      const left = traceRay(-bx, by);
      expect(left.captured).toBe(right.captured);
      expect(left.first[0]).toBeCloseTo(-right.first[0], 6);
      expect(left.first[1]).toBeCloseTo(right.first[1], 6);
      expect(left.first[2]).toBeCloseTo(-right.first[2], 6);
    }
    // The table's first column is the middle of the picture itself, so the two halves meet.
    expect(lensAt(0, 10).bx).toBe(0);
    expect(lensAt(LENS.columns - 1, 0).bx).toBeCloseTo(LENS.across, 9);
    expect(lensAt(0, 0).by).toBeCloseTo(-LENS.up, 9);
    expect(lensAt(0, LENS.rows - 1).by).toBeCloseTo(LENS.up, 9);
  });

  it("is made a little at a time, and whole once", () => {
    // A clock of the test's own: every reading of it is a millisecond later.
    let clock = 0;
    const now = () => (clock += 1);
    let slices = 0;
    while (!buildLens(3, now)) {
      slices += 1;
      if (slices > 5000) throw new Error("the table is never whole");
    }
    const table = lensTable();
    expect(table.rows).toBe(LENS.rows);
    expect(table.first).toHaveLength(LENS.columns * LENS.rows * 4);
    expect(table.second).toHaveLength(LENS.columns * LENS.rows * 4);
    expect(table.first.every(Number.isFinite)).toBe(true);
    expect(table.second.every(Number.isFinite)).toBe(true);
    // Whole, it is not made again.
    expect(buildLens(0, now)).toBe(true);
    // The middle of the picture is the hole: nothing crosses the disc there.
    const middle = (Math.floor(LENS.rows / 2) * LENS.columns + 0) * 4;
    expect(Math.hypot(table.first[middle]!, table.first[middle + 1]!)).toBeLessThan(1);
  });
});

describe("the gas of the disc, as big as the hall", () => {
  it("reads its noise from a cube of random numbers that repeats, where the gallery's small picture works it out", () => {
    const hole = new Hole(lab.y, false);
    const disc = hole.root.getObjectByName("Hole:disc") as Mesh<BufferGeometry, ShaderMaterial>;
    const source = disc.material.fragmentShader;
    expect(source).toMatch(/#define BH_LATTICE 64\.0/);
    // The switch comes before the noise it chooses.
    expect(source.indexOf("#define BH_LATTICE")).toBeLessThan(source.indexOf("#ifdef BH_LATTICE"));
    expect(source).toContain("uniform highp sampler3D uLattice;");
    // Read at its one level by name: in a loop, after an early return, a level taken from the neighbours is undefined (and the compiler says so).
    expect(source).toMatch(/textureLod\(uLattice, [^;]+, 0\.0\)\.r;/);
    expect(source).not.toMatch(/texture\(uLattice/);
    const lattice = disc.material.uniforms.uLattice!.value as Data3DTexture;
    expect([lattice.image.width, lattice.image.height, lattice.image.depth]).toEqual([64, 64, 64]);
    expect([lattice.wrapS, lattice.wrapT, lattice.wrapR]).toEqual([RepeatWrapping, RepeatWrapping, RepeatWrapping]);
    expect([lattice.minFilter, lattice.magFilter]).toEqual([LinearFilter, LinearFilter]);
    // Random numbers over the whole range, evenly: what the other noise's hash gives.
    const cells = lattice.image.data as Uint8Array;
    expect(cells).toHaveLength(64 ** 3);
    let sum = 0;
    const seen = new Set<number>();
    for (const value of cells) {
      sum += value;
      seen.add(value);
    }
    expect(seen.size).toBe(256);
    expect(sum / cells.length / 255).toBeCloseTo(0.5, 2);
    // The gallery's picture is the arithmetic it always was: it does not ask for the cube.
    expect(BLACK_HOLE_FRAGMENT).not.toMatch(/#define BH_LATTICE/);
    expect(BLACK_HOLE_NOISE).toMatch(/#else\s+float noise\(vec3 p\) \{[^}]*hash13\(i\)/);
    // A quality with fewer octaves keeps the cube.
    hole.setTier("low");
    const low = hole.root.getObjectByName("Hole:disc") as Mesh<BufferGeometry, ShaderMaterial>;
    expect(low.material.fragmentShader).toMatch(/#define BH_OCTAVES 2\s+#define BH_LATTICE 64\.0/);
    expect(low.material.uniforms.uLattice!.value).toBe(lattice);
    hole.dispose();
  });

  it("is drawn as the ellipse the picture fills, inside the table of light, and holds the whole disc", () => {
    const hole = new Hole(lab.y, false);
    const disc = hole.root.getObjectByName("Hole:disc") as Mesh<BufferGeometry, ShaderMaterial>;
    const at = disc.geometry.getAttribute("position");
    let across = 0;
    let up = 0;
    let furthest = 0;
    for (let i = 0; i < at.count; i += 1) {
      across = Math.max(across, Math.abs(at.getX(i)));
      up = Math.max(up, Math.abs(at.getY(i)));
      furthest = Math.max(furthest, Math.hypot(at.getX(i) / 13.5, at.getY(i) / 7));
      expect(at.getZ(i)).toBe(0);
    }
    // In radii of the horizon: what the mesh's scale turns into metres.
    expect(across).toBeCloseTo(13.5, 6);
    expect(up).toBeCloseTo(7, 6);
    expect(furthest).toBeLessThanOrEqual(1 + 1e-6);
    // Inside the table: there is light to read for every point of it.
    expect(across).toBeLessThan(LENS.across);
    expect(up).toBeLessThan(LENS.up);
    // The disc's light, where the rays meet it, is all inside where the picture starts to fade (three quarters of the way out).
    buildLens(Infinity);
    const table = lensTable();
    let widest = 0;
    let highest = 0;
    for (let row = 0; row < LENS.rows; row += 1) {
      for (let column = 0; column < LENS.columns; column += 1) {
        const i = (row * LENS.columns + column) * 4;
        const lit = [table.first, table.second].some((rays) => {
          const r = Math.hypot(rays[i]!, rays[i + 1]!);
          return r > 2.7 && r < 10.5;
        });
        if (!lit) continue;
        const { bx, by } = lensAt(column, row);
        widest = Math.max(widest, bx);
        highest = Math.max(highest, Math.abs(by));
        expect(Math.hypot(bx / 13.5, by / 7), `${bx}, ${by}`).toBeLessThan(0.9);
      }
    }
    expect(widest).toBeGreaterThan(9);
    expect(highest).toBeGreaterThan(3);
    expect(disc.material.fragmentShader).toMatch(/const vec2 SEEN = vec2\(13\.5, 7\.0\);/);
    hole.dispose();
  });
});

describe("a run of the exercise, in the scene", () => {
  it("is nothing until Python has returned a radius", () => {
    const hole = new Hole(lab.y, false);
    expect(step(hole, idle, 0.5)).toBe(false);
    expect(hole.presence).toBe(0);
    expect(hole.drawn).toBe(0);
    expect(hole.root.visible).toBe(false);
    // The exercise open and nothing run yet: the hall is hushed a little for it, and the middle stays free.
    expect(step(hole, { active: true, radius: null, runs: 0 }, 1)).toBe(false);
    expect(hole.hush).toBeCloseTo(0.4, 6);
    expect(hole.presence).toBe(0);
    expect(hole.light).toBe(0);
    expect(hole.root.visible).toBe(false);
    hole.dispose();
  });

  it("forms in the order of the brief: the pulse, the spiral, the light closing on the sight, the dark, the disc with its light on the hall", () => {
    const hole = new Hole(lab.y, false);
    step(hole, { active: true, radius: null, runs: 0 }, 1);
    const ten = run(10, 1);
    // The frame the run begins is said, once: the ring is charged and the arms draw back on it.
    expect(hole.update(FRAME, ten)).toBe(true);
    expect(hole.update(FRAME, ten)).toBe(false);
    expect(hole.forming).toBe(true);
    expect(hole.formations).toBe(1);
    const matter = hole.root.getObjectByName("Hole:matter") as Points;
    const disc = hole.root.getObjectByName("Hole:disc")!;
    const points = (matter.material as ShaderMaterial).uniforms;
    // The pulse, from the post to the ring: nothing has left the ring yet, and the middle is still free.
    step(hole, ten, FORMING.pulse - 0.1);
    expect(matter.visible).toBe(true);
    expect(points.uPulse!.value).toBeGreaterThan(0);
    expect(points.uPulse!.value).toBeLessThan(1);
    expect(points.uGather!.value).toBeLessThan(0);
    expect(hole.presence).toBe(0);
    // The spiral: the points are on their way from the ring to the sight, and still no disc.
    step(hole, ten, FORMING.converge - FORMING.pulse);
    expect(points.uGather!.value).toBeGreaterThan(0.5);
    expect(points.uGather!.value).toBeLessThan(1);
    expect(hole.presence).toBe(0);
    expect(disc.visible).toBe(false);
    // They close on the sight, and the light with them: at its most just before the dark (the brief of the
    // Neural Core has the orbits close as the middle goes dark: there is no wait between the two).
    step(hole, ten, FORMING.dark - FORMING.converge + 0.05);
    expect(points.uFlash!.value).toBeGreaterThan(0.7);
    expect(hole.presence).toBe(0);
    // The dark, and the disc out of it; its copper is on the hall only after.
    step(hole, ten, 0.25);
    expect(hole.presence).toBeGreaterThan(0);
    expect(hole.presence).toBeLessThan(0.5);
    expect(hole.light).toBeLessThan(0.05);
    expect(disc.visible).toBe(true);
    // Born, at the size of the radius it was given, its light on the railing and the arms.
    step(hole, ten, FORMING.born - FORMING.dark - 0.2);
    expect(hole.presence).toBeCloseTo(1, 6);
    expect(hole.ready).toBe(true);
    expect(hole.drawn).toBeCloseTo(holeSize(29.5), 9);
    expect(hole.drawn / HOLE.metresPerKm).toBeCloseTo(29.5, 9);
    expect(hole.forming).toBe(false);
    expect(hole.light).toBeCloseTo(0.45 + 0.55 / 3, 6);
    expect(hole.settled).toBeCloseTo(1, 6);
    expect(hole.hush).toBeCloseTo(1, 6);
    // The clean picture, before the result is shown: nothing more is worked out for the points.
    expect(matter.visible).toBe(false);
    expect(disc.visible).toBe(true);
    expect(FORMING.pulse).toBeLessThan(FORMING.converge);
    expect(FORMING.converge).toBeLessThanOrEqual(FORMING.dark);
    expect(FORMING.dark).toBeLessThan(FORMING.born);
    expect(FORMING.born).toBeLessThan(FORMING.result);
    hole.dispose();
  });

  it("grows to twice the size for twice the mass, without closing and without the camera moving", () => {
    const hole = new Hole(lab.y, false);
    step(hole, run(10, 1), FORMING.born + 0.2);
    const ten = hole.drawn;
    expect(hole.update(FRAME, run(20, 2))).toBe(true);
    let last = ten;
    for (let i = 0; i < 2.4 / FRAME; i += 1) {
      hole.update(FRAME, run(20, 2));
      // It is there all the while, and only ever larger.
      expect(hole.presence).toBeCloseTo(1, 6);
      expect(hole.drawn).toBeGreaterThanOrEqual(last - 1e-12);
      expect(hole.settled).toBeCloseTo(1, 6);
      last = hole.drawn;
    }
    expect(hole.forming).toBe(false);
    expect(hole.drawn / ten).toBeCloseTo(2, 9);
    expect(hole.drawn / HOLE.metresPerKm).toBeCloseTo(59, 9);
    expect(hole.formations).toBe(2);
    // And back down to ten Suns: smaller again.
    hole.update(FRAME, run(10, 3));
    step(hole, run(10, 3), 2.4);
    expect(hole.drawn).toBeCloseTo(ten, 9);
    hole.dispose();
  });

  it("forms again for the same mass run again", () => {
    const hole = new Hole(lab.y, false);
    step(hole, run(10, 1), FORMING.born + 0.2);
    expect(hole.update(FRAME, run(10, 2))).toBe(true);
    step(hole, run(10, 2), FORMING.pulse + 0.1);
    // It closed as the pulse went out…
    expect(hole.presence).toBe(0);
    step(hole, run(10, 2), FORMING.born);
    // …and is there again, the same size, the camera where it was.
    expect(hole.presence).toBeCloseTo(1, 6);
    expect(hole.drawn).toBeCloseTo(holeSize(29.5), 9);
    expect(hole.settled).toBeCloseTo(1, 6);
    hole.dispose();
  });

  it("is simply there for somebody who asked for less movement: no pulse, no spiral, no flash", () => {
    const hole = new Hole(lab.y, true);
    hole.update(FRAME, { active: true, radius: null, runs: 0 });
    expect(hole.settled).toBe(1);
    expect(hole.update(FRAME, run(10, 1))).toBe(true);
    expect(hole.forming).toBe(false);
    expect(hole.presence).toBe(1);
    expect(hole.drawn).toBeCloseTo(holeSize(29.5), 12);
    expect(hole.root.getObjectByName("Hole:matter")!.visible).toBe(false);
    expect(hole.root.getObjectByName("Hole:disc")!.visible).toBe(true);
    // Another mass: the other size, at once.
    hole.update(FRAME, run(20, 2));
    expect(hole.drawn).toBeCloseTo(holeSize(59), 12);
    expect(hole.root.getObjectByName("Hole:matter")!.visible).toBe(false);
    // Left: gone, at once.
    hole.update(FRAME, idle);
    expect(hole.presence).toBe(0);
    expect(hole.hush).toBe(0);
    expect(hole.root.visible).toBe(false);
    hole.dispose();
  });

  it.each([0.2, 0.9, 1.6, 2.5, 4])("closes when it is left %s s into a run, and does not come back by itself", (seconds) => {
    const hole = new Hole(lab.y, false);
    step(hole, { active: true, radius: null, runs: 0 }, 0.3);
    hole.update(FRAME, run(10, 1));
    step(hole, run(10, 1), seconds);
    // Escape: the store has nothing made any more, and nobody is at the exercise.
    step(hole, idle, 1);
    expect(hole.forming).toBe(false);
    expect(hole.presence).toBe(0);
    expect(hole.light).toBe(0);
    expect(hole.hush).toBe(0);
    expect(hole.settled).toBe(0);
    expect(hole.root.visible).toBe(false);
    // However long the hall is left alone after that.
    step(hole, idle, 5);
    expect(hole.presence).toBe(0);
    expect(hole.root.visible).toBe(false);
    // Opened again: an empty line, and the middle free.
    expect(step(hole, { active: true, radius: null, runs: 0 }, 1)).toBe(false);
    expect(hole.presence).toBe(0);
    hole.dispose();
  });

  it("is run and left thirty times over and ends as it began", () => {
    const hole = new Hole(lab.y, false);
    for (let visit = 0; visit < 30; visit += 1) {
      step(hole, { active: true, radius: null, runs: 0 }, 0.2);
      expect(hole.update(FRAME, run(5 + (visit % 26), 1)), `visit ${visit}`).toBe(true);
      // Left somewhere in the reveal: a different moment of it each time.
      step(hole, run(5 + (visit % 26), 1), 0.1 + (visit % 10) * 0.31);
      step(hole, idle, 0.9);
      expect(hole.presence, `visit ${visit}`).toBe(0);
      expect(hole.forming, `visit ${visit}`).toBe(false);
    }
    expect(hole.formations).toBe(30);
    expect(hole.hush).toBe(0);
    expect(hole.root.visible).toBe(false);
    // It is still three things in the scene, as it was made (the hall bent, the disc, the points): nothing was added along the way.
    expect(hole.root.children).toHaveLength(3);
    hole.dispose();
    expect(hole.root.children).toHaveLength(0);
  });

  it("does not stand still: the gas is seen to turn, points keep falling in from the ring, and the hall behind is bent", () => {
    const hole = new Hole(lab.y, false);
    const disc = hole.root.getObjectByName("Hole:disc") as Mesh<BufferGeometry, ShaderMaterial>;
    const lens = hole.root.getObjectByName("Hole:lens") as Mesh<BufferGeometry, ShaderMaterial>;
    const matter = hole.root.getObjectByName("Hole:matter") as Points<BufferGeometry, ShaderMaterial>;
    // The gas goes round faster than the gallery's picture of it, with arms and knots to see it by.
    expect(disc.material.fragmentShader).toMatch(/uTime \* SPIN/);
    expect(disc.material.fragmentShader).toMatch(/const float SPIN = 4\.0;/);
    expect(disc.material.fragmentShader.match(/lit \+= 2\.4 \* knot\(/g)).toHaveLength(4);
    // The gallery's own is as it was.
    expect(BLACK_HOLE_FRAGMENT).not.toMatch(/SPIN|knot\(/);
    // The hall is bent before the disc is drawn over it, on the same clock, and not at all until there is a picture of the hall to bend.
    expect(lens.renderOrder).toBeLessThan(disc.renderOrder);
    expect(lens.material.uniforms.uTime).toBe(disc.material.uniforms.uTime);
    expect(lens.material.uniforms.uBend!.value).toBe(0);
    expect(lens.material.uniforms.uBehind!.value).toBeNull();
    expect(lens.visible).toBe(false);
    // Its circle reaches further up and down than the disc's ellipse, and stays inside the hall's picture of it.
    const at = lens.geometry.getAttribute("position");
    let reach = 0;
    for (let i = 0; i < at.count; i += 1) reach = Math.max(reach, Math.hypot(at.getX(i), at.getY(i)));
    expect(reach).toBeCloseTo(10.5, 6);

    step(hole, { active: true, radius: null, runs: 0 }, 0.2);
    expect(matter.visible).toBe(false);
    hole.update(FRAME, run(10, 1));
    // While it is formed the stream is not there: the points are the run's.
    step(hole, run(10, 1), FORMING.dark);
    expect(matter.material.uniforms.uFeed!.value).toBe(0);
    step(hole, run(10, 1), FORMING.born - FORMING.dark + 1.5);
    expect(hole.forming).toBe(false);
    expect(lens.visible).toBe(true);
    expect(lens.scale.x).toBeCloseTo(hole.drawn, 9);
    // After the run the points are still there, and go on.
    expect(matter.visible).toBe(true);
    expect(matter.material.uniforms.uFeed!.value).toBeCloseTo(1, 6);
    expect(matter.material.uniforms.uSize!.value).toBeCloseTo(hole.drawn, 9);
    const stream = matter.material.uniforms.uStream!.value as number;
    const time = disc.material.uniforms.uTime!.value as number;
    step(hole, run(10, 1), 1);
    expect(matter.material.uniforms.uStream!.value).toBeCloseTo(stream + 1, 6);
    expect(disc.material.uniforms.uTime!.value).toBeCloseTo(time + 1, 6);
    // Another mass: they go on while it grows.
    hole.update(FRAME, run(20, 2));
    step(hole, run(20, 2), 0.5);
    expect(matter.material.uniforms.uFeed!.value).toBeCloseTo(1, 6);
    // Left: they go with the hole.
    step(hole, idle, 1);
    expect(matter.visible).toBe(false);
    expect(lens.visible).toBe(false);
    expect(hole.root.visible).toBe(false);
    hole.dispose();

    // For somebody who asked for less movement the hall is bent, and nothing goes round or falls in.
    const calm = new Hole(lab.y, true);
    const still = calm.root.getObjectByName("Hole:matter") as Points<BufferGeometry, ShaderMaterial>;
    const picture = calm.root.getObjectByName("Hole:disc") as Mesh<BufferGeometry, ShaderMaterial>;
    const clock = picture.material.uniforms.uTime!.value as number;
    calm.update(FRAME, run(10, 1));
    step(calm, run(10, 1), 3);
    expect(calm.presence).toBe(1);
    expect(calm.root.getObjectByName("Hole:lens")!.visible).toBe(true);
    expect(still.visible).toBe(false);
    expect(still.material.uniforms.uFeed!.value).toBe(0);
    expect(still.material.uniforms.uStream!.value).toBe(0);
    expect(picture.material.uniforms.uTime!.value).toBe(clock);
    calm.dispose();
  });
});

describe("the exercise, in the building", () => {
  beforeEach(() => {
    useInteraction.getState().close();
  });

  it("is asked for at the railing of the pit, where the copper ends — of the core, which is what the key opens there", () => {
    const things = interactablesAt("lab");
    const thing = things.find((item) => item.kind === "hole")!;
    expect(thing.id).toBe("hole:lab");
    expect(thing.position).toEqual([CORE_STAND.x, lab.y, CORE_STAND.z]);
    // The exercise has no reach of its own since the Neural Core hangs over the pit: it is one of the core's six forms
    // (tests/unit/neural.test.ts), and still what the floor's people and the gallery take a visitor to at once.
    expect(thing.radius).toBe(0);
    expect(withinReach("lab", CORE_STAND.x, CORE_STAND.z)?.id).toBe("neural:lab");
    // Nothing of what it replaced is left within reach.
    expect(things.some((item) => (item.kind as string) === "fusion")).toBe(false);
    // The technologies are still a panel of the floor, opened by its people and never within reach here.
    const tech = things.find((item) => item.kind === "tech")!;
    expect(tech.radius).toBe(0);
  });

  it("is the first thing Leon offers, and Iara too; the technologies and the six experiments stay", () => {
    const leon = guideWays("lab");
    expect(leon[0]).toEqual({ id: "hole", kind: "hole", match: "hole:lab" });
    expect(leon.map((way) => way.kind)).toEqual(["hole", "core", "gallery", ...worksOf("lab").map(() => "piece")]);
    expect(specialistWays("lab").map((way) => way.kind)).toEqual(["hole", "core", "gallery", ...worksOf("lab").map(() => "piece")]);
    expect(worksOf("lab")).toHaveLength(6);
  });

  it("keeps Python's number, the run before it to compare with, and nothing once it is left", () => {
    const { formHole } = useInteraction.getState();
    // No exercise open: an answer is nobody's.
    formHole(10, 29.5);
    expect(useInteraction.getState().hole).toEqual({ mass: null, radius: null, before: null, runs: 0 });
    open();
    expect(useInteraction.getState().panel?.kind).toBe("hole");
    formHole(10, 29.5);
    expect(useInteraction.getState().hole).toEqual({ mass: 10, radius: 29.5, before: null, runs: 1 });
    // Twice the mass: the first run is what it is compared with.
    formHole(20, 59);
    expect(useInteraction.getState().hole).toEqual({ mass: 20, radius: 59, before: { mass: 10, radius: 29.5 }, runs: 2 });
    // The same mass again is another run, compared with the same one.
    formHole(20, 59);
    expect(useInteraction.getState().hole).toEqual({ mass: 20, radius: 59, before: { mass: 10, radius: 29.5 }, runs: 3 });
    // What is not a radius is not kept.
    formHole(10, Number.NaN);
    formHole(10, 0);
    formHole(Number.NaN, 29.5);
    expect(useInteraction.getState().hole.runs).toBe(3);
    // Left: nothing made. An answer that comes late changes nothing.
    useInteraction.getState().close();
    expect(useInteraction.getState().hole).toEqual({ mass: null, radius: null, before: null, runs: 0 });
    formHole(30, 88.5);
    expect(useInteraction.getState().hole.runs).toBe(0);
    // Opened again: an empty line.
    open();
    expect(useInteraction.getState().hole).toEqual({ mass: null, radius: null, before: null, runs: 0 });
  });

  it("is not kept by another panel opened over it", () => {
    open();
    useInteraction.getState().formHole(10, 29.5);
    const gallery = interactablesAt("lab").find((item) => item.kind === "showcase")!;
    useInteraction.getState().use(gallery);
    expect(useInteraction.getState().hole.runs).toBe(0);
    useInteraction.getState().formHole(20, 59);
    expect(useInteraction.getState().hole.runs).toBe(0);
  });

  it("says what the brief says, in Portuguese", () => {
    const pt = DICTIONARIES.pt;
    expect(pt.interact.prompts.hole).toBe("Criar um buraco negro");
    expect(pt.guides.hello("lab", "")).toContain("Quer criar um buraco negro com Python? Vem até o painel na grade.");
    expect(pt.hole.invite).toBe("Digite 10 e aperte Enter.");
    expect(pt.hole.inviteTouch).toBe("Digite 10 e toque em Executar.");
    expect(pt.hole.run).toBe("Executar ↵");
    expect(pt.hole.empty).toBe("Digite uma massa. Experimente 10.");
    expect(pt.hole.invalid).toBe("Use um número inteiro de 5 a 30.");
    expect(pt.hole.assign).toBe("O sinal = guarda o valor em massa.");
    expect(pt.hole.multiply).toBe("O asterisco multiplica a massa por 2,95.");
    expect(pt.hole.preparing).toBe("Preparando Python…");
    expect(pt.hole.suns("10")).toBe("10 massas solares");
    expect(pt.hole.radius("29,5")).toBe("Raio do horizonte ≈ 29,5 km");
    expect(pt.hole.sunsCompared("10", "20")).toBe("10 → 20 massas solares");
    expect(pt.hole.radiusCompared("29,5", "59")).toBe("29,5 → 59 km");
    expect(pt.hole.note).toBe("Visualização artística");
    expect(pt.hole.double).toBe("E se você dobrar a massa?");
    expect(pt.hole.change).toBe("Alterar massa");
    expect(pt.hole.back).toBe("Voltar");
    expect(pt.hole.failed).toBe("Não foi possível iniciar Python");
    expect(pt.hole.retry).toBe("Tentar novamente");
  });

  it.each(LOCALES)("has every word of it in %s, and none of what it replaced", (locale) => {
    const words = DICTIONARIES[locale];
    for (const [key, value] of Object.entries(words.hole)) {
      const said = typeof value === "function" ? (value as (...parts: string[]) => string)("10", "20", "29.5", "59") : value;
      expect(said.trim().length, `${locale} hole.${key}`).toBeGreaterThan(3);
    }
    expect(words.hole.suns("10")).toContain("10");
    expect(words.hole.radius("29.5")).toContain("≈ 29.5 km");
    expect(words.hole.sunsCompared("10", "20")).toMatch(/^10 → 20 /);
    expect(words.hole.radiusCompared("29.5", "59")).toBe("29.5 → 59 km");
    // The multiplier is written the way the language writes a decimal; the code keeps its point.
    expect(words.hole.multiply).toContain(locale === "en" ? "2.95" : "2,95");
    expect(words.interact.prompts.hole.length).toBeGreaterThan(5);
    expect(words.guides.options.hole).toContain("Python");
    expect(words.guides.hello("lab", "")).toContain("Python");
    expect(words.guides.intro.lab).toContain("Python");
    // The gallery's experiment is still what it was made with: the exercise is a new way in to it.
    expect(JSON.stringify(words)).not.toMatch(/fusion|Conectar dois módulos|Connect two modules|Conectar dos módulos|duas inteligências|two intelligences|dos inteligencias/);
  });
});
