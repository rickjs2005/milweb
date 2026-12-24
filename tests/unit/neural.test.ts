import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { Matrix3, PerspectiveCamera, Points, Vector3, type BufferAttribute, type ShaderMaterial } from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { BRAIN_MODEL } from "@/data/models";
import { worksOf } from "@/data/portfolio";
import { canonicalTech } from "@/data/tech";
import { interactableById, withinReach } from "@/game/interaction/interactables";
import { ATTEND, attending, reach, SIGHT_GAP } from "@/game/world/floors/lab/armPoses";
import { parseFigure } from "@/game/world/floors/lab/genesisFigure";
import { HOLE_ROLL } from "@/game/world/floors/lab/Hole";
import { parseBrain } from "@/game/world/floors/lab/neural/brainFile";
import { coreTechnologies, corePieces, madeWith, TECHNOLOGIES } from "@/game/world/floors/lab/neural/catalog";
import { Change, Fall } from "@/game/world/floors/lab/neural/change";
import { foldedBrain } from "@/game/world/floors/lab/neural/foldedBrain";
import { hand, handled, neuralLink, resetHand } from "@/game/world/floors/lab/neural/link";
import { DISC_TILT, discFrame, PASSING } from "@/game/world/floors/lab/neural/material";
import { NeuralCore, NOTHING_ASKED, standing, type CoreAsk, type SeenMark } from "@/game/world/floors/lab/neural/NeuralCore";
import { NEURAL_LENS, neuralView } from "@/game/world/floors/lab/neural/neuralView";
import { ordered, ordering } from "@/game/world/floors/lab/neural/order";
import { CHANGE, CORE, FALL, FORMS, HAND, isForm, MARKED, MARKS, POINTS, REACH, REST_SHAPE, SHAPES, SPARK, stepForm, WIDEST, type ShapeId } from "@/game/world/floors/lab/neural/plan";
import { figure, galaxy, helix, house, PART, PARTS, storeyAt, type Cloud } from "@/game/world/floors/lab/neural/shapes";
import { ARMS, CORE_ROUND, CORE_STAND, CORE_TOP, FORMING, HOLE, PIT, POST } from "@/game/world/floors/lab/plan";
import { LabWave, WAVE, wavePoints } from "@/game/world/lobby/labWave";
import { MODEL } from "@/game/world/lobby/plan";
import { HQ } from "@/game/world/layout";
import { floorById, PLACES } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { useInteraction } from "@/store/interaction";
import { useNeural } from "@/store/neural";

/**
 * The Neural Core (Rick's brief "MilWeb Neural Core", 24 Dec 2026, part 10): the clouds as data, the way
 * from one to another, the fall, what is shown of the catalogue, and what the visitor may do.
 */

const PUBLIC = join(process.cwd(), "public");
const bytes = (name: string): ArrayBuffer => {
  const file = readFileSync(join(PUBLIC, "experiments", name));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
};
const sampled = parseBrain(bytes("neural-cerebro.bin"));
const whole = parseBrain(bytes("neural-cerebro.bin"), bytes("neural-cerebro-mais.bin"));
const genesis = parseFigure(bytes("genesis-figura.bin"));
const SOURCE = { figure: genesis, technologies: TECHNOLOGIES.length } as const;

/** Each shape as so many points, the way the core makes it. */
const MADE: Readonly<Record<ShapeId, (count: number) => Cloud>> = {
  brain: (count) => (count > POINTS.medium ? whole : sampled).cloud,
  dna: (count) => helix(count, TECHNOLOGIES.length),
  galaxy: (count) => galaxy(count),
  house: (count) => house(count),
  genesis: (count) => figure(count, genesis),
};
const first = (cloud: Cloud, count: number): Cloud => ({ ...cloud, count, position: cloud.position.slice(0, count * 3), normal: cloud.normal.slice(0, count * 3), light: cloud.light.slice(0, count), part: cloud.part.slice(0, count) });
const lab = floorById("lab");
const FRAME = 1 / 60;

/** How far a cloud goes each way, without its furthest few. */
function extent(cloud: Cloud): number[] {
  return [0, 1, 2].flatMap((axis) => {
    const along = Array.from({ length: cloud.count }, (_, i) => cloud.position[i * 3 + axis]!).sort((a, b) => a - b);
    return [along[Math.floor(cloud.count * 0.004)]!, along[Math.floor(cloud.count * 0.996)]!];
  });
}

describe("the shapes, as data", () => {
  it("are the brief's six forms, the black hole among them made of a run of Python and not of points", () => {
    expect(FORMS).toEqual(["brain", "dna", "galaxy", "hole", "house", "genesis"]);
    expect(SHAPES).toEqual(["brain", "dna", "galaxy", "house", "genesis"]);
    expect(REST_SHAPE).toBe("brain");
    expect(stepForm("galaxy", 1)).toBe("hole");
    expect(stepForm("genesis", 1)).toBe("brain");
    expect(stepForm("brain", -1)).toBe("genesis");
    // A form is not a project, and neither stands for the other.
    for (const work of worksOf("lab")) expect(isForm(work.slug)).toBe(false);
    expect(POINTS).toEqual({ low: 12000, medium: 28000, high: 48000 });
  });

  for (const shape of SHAPES) {
    it(`${shape}: gives as many points as it is asked for, all of them finite, inside its bounds, facing somewhere`, () => {
      for (const count of [POINTS.low, POINTS.medium]) {
        const cloud = first(MADE[shape](count), count);
        expect(cloud.position).toHaveLength(count * 3);
        let worst = 0;
        let lengths = 0;
        for (let i = 0; i < count * 3; i += 1) worst = Math.max(worst, Number.isFinite(cloud.position[i]!) ? Math.abs(cloud.position[i]!) : Infinity);
        for (let i = 0; i < count; i += 1) lengths = Math.max(lengths, Math.abs(Math.hypot(cloud.normal[i * 3]!, cloud.normal[i * 3 + 1]!, cloud.normal[i * 3 + 2]!) - 1));
        expect(worst).toBeLessThan(REACH);
        expect(lengths).toBeLessThan(0.02);
        expect(Math.min(...cloud.light.slice(0, 4000))).toBeGreaterThanOrEqual(0);
        expect(Math.max(...cloud.light.slice(0, 4000))).toBeLessThanOrEqual(1);
        expect(cloud.part.every((part) => part < PARTS)).toBe(true);
      }
    });

    it(`${shape}: is the same every time, and a modest machine's part of it is the whole shape, thinner`, () => {
      const many = MADE[shape](POINTS.medium);
      expect(MADE[shape](POINTS.medium).position).toEqual(many.position);
      const all = extent(first(many, POINTS.medium));
      const few = extent(first(many, POINTS.low));
      all.forEach((edge, i) => expect(Math.abs(edge - few[i]!), `edge ${i}`).toBeLessThan(0.06));
      // Every part of it has its share in the first of them.
      for (let part = 0; part < PARTS; part += 1) {
        const share = (count: number) => many.part.slice(0, count).filter((one) => one === part).length / count;
        if (share(POINTS.medium) < 0.004) continue;
        expect(share(POINTS.low) / share(POINTS.medium), `part ${part}`).toBeGreaterThan(0.75);
        expect(share(POINTS.low) / share(POINTS.medium), `part ${part}`).toBeLessThan(1.3);
      }
    });

    it(`${shape}: turned any way by hand, nothing of it comes to the arms' fingers`, () => {
      const cloud = first(MADE[shape](POINTS.low), POINTS.low);
      const point = new Vector3();
      let far = 0;
      for (const pitch of [-HAND.pitch, 0, HAND.pitch]) {
        for (let turn = 0; turn < 12; turn += 1) {
          const { elements: m } = standing(shape, (turn * Math.PI) / 6, pitch);
          for (let i = 0; i < cloud.count; i += 3) {
            point.fromArray(cloud.position, i * 3);
            far = Math.max(far, Math.abs(m[2]! * point.x + m[5]! * point.y + m[8]! * point.z));
          }
        }
      }
      expect(far).toBeLessThanOrEqual(WIDEST);
      // The fingers wait on it further out than that, on both sides.
      for (const which of ["placer", "checker"] as const) {
        const { tip } = reach(ARMS[which].angle, attending(which, shape));
        const widest = shape === "genesis" ? 0.6 : WIDEST;
        expect(Math.abs(tip[2] - HOLE.z), which).toBeGreaterThan(widest * CORE.size + 0.12);
      }
    });
  }

  it("the brain is one: two hemispheres that can be told apart, a smaller cerebellum behind and under them, a short stem", () => {
    const { cloud } = sampled;
    const middle = (part: number) => {
      const at = [0, 0, 0];
      let count = 0;
      for (let i = 0; i < cloud.count; i += 1) {
        if (cloud.part[i] !== part) continue;
        count += 1;
        for (let k = 0; k < 3; k += 1) at[k]! += cloud.position[i * 3 + k]!;
      }
      return { count, at: at.map((sum) => sum / count) as [number, number, number] };
    };
    const [left, right, cerebellum, stem] = [middle(0), middle(1), middle(2), middle(3)];
    expect(left.count + right.count + cerebellum.count + stem.count).toBe(cloud.count);
    // The side the visitor sees first (+x) is its left, and has a few more of them.
    expect(left.at[0]).toBeGreaterThan(0.2);
    expect(right.at[0]).toBeLessThan(-0.2);
    expect(left.count).toBeGreaterThan(right.count);
    expect(cerebellum.count).toBeLessThan(right.count * 0.6);
    expect(cerebellum.at[1]).toBeLessThan(left.at[1] - 0.3);
    expect(cerebellum.at[2]).toBeLessThan(-0.3);
    expect(stem.at[1]).toBeLessThan(cerebellum.at[1]);
    // Crests are where it is bright, and there are more points there than down the folds.
    const bright = cloud.light.filter((light) => light > 0.45).length;
    expect(bright / cloud.count).toBeGreaterThan(0.5);
    // Its dark body, and the ways of the spark: from one project's place to another's, and one to the foot of the stem.
    expect(sampled.body!.position.length / 3).toBeLessThan(16000);
    expect(sampled.ways.filter((way) => way.to === null).length).toBeGreaterThan(0);
    for (const way of sampled.ways) {
      const from = [0, 1, 2].map((k) => cloud.marks!.position[way.from * 3 + k]! - way.nodes[k]!);
      expect(Math.hypot(...from)).toBeLessThan(0.05);
    }
  });

  it("is hung as the pictures need it: its crown under the top the cameras are composed for, its round what they were told", () => {
    const { elements: m } = standing("brain", 0, 0);
    const { position, count } = sampled.cloud;
    let top = -Infinity;
    let round = 0;
    for (let i = 0; i < count; i += 1) {
      const [x, y, z] = [position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!];
      top = Math.max(top, m[1]! * x + m[4]! * y + m[7]! * z);
      round = Math.max(round, Math.hypot(x, z));
    }
    expect(round * CORE.size).toBeCloseTo(CORE_ROUND, 1);
    const crown = HOLE.y + (top + 0.12) * CORE.size;
    expect(crown).toBeLessThanOrEqual(CORE_TOP);
    expect(crown).toBeGreaterThan(CORE_TOP - 0.35);
  });

  it("the helix has the projects along one strand and the technologies along the other; the galaxy an arm and a star for each project", () => {
    const strands = helix(POINTS.low, TECHNOLOGIES.length);
    const parts = new Set(strands.part);
    for (let project = 0; project < MARKS; project += 1) expect(parts.has(project)).toBe(true);
    for (let technology = 0; technology < TECHNOLOGIES.length; technology += 1) expect(parts.has(PART.dnaTech + technology)).toBe(true);
    expect(parts.has(PART.dnaTech + TECHNOLOGIES.length)).toBe(false);
    const disc = galaxy(POINTS.low);
    const arms = Array.from({ length: MARKS }, (_, arm) => disc.part.filter((part) => part === arm).length);
    expect(Math.max(...arms) / Math.min(...arms)).toBeLessThan(1.12);
    // Its stars are well off its middle, each on its own arm, none near another.
    const stars = Array.from({ length: MARKS }, (_, i) => new Vector3().fromArray(disc.marks!.position, i * 3));
    for (const star of stars) expect(Math.hypot(star.x, star.z)).toBeGreaterThan(0.5);
    stars.forEach((star, i) => stars.slice(i + 1).forEach((other) => expect(star.distanceTo(other)).toBeGreaterThan(0.5)));
  });

  it("the headquarters is lit by storeys, one for each stop of the lifts", () => {
    const building = house(POINTS.low);
    const storeys = new Set(building.part);
    PLACES.forEach((_, level) => expect(storeys.has(level), `storey ${level}`).toBe(true));
    // The wing's five storeys are the five floors, the lowest the first; the ground is the lobby behind the arch.
    const { podium, wing } = HQ;
    [0, 1, 2, 3, 4].forEach((storey) => expect(storeyAt(podium.height + (storey + 0.5) * wing.storey)).toBe(storey + 1));
    const heights = Array.from({ length: 6 }, (_, level) => {
      let sum = 0;
      let count = 0;
      for (let i = 0; i < building.count; i += 1) {
        if (building.part[i] !== level) continue;
        sum += building.position[i * 3 + 1]!;
        count += 1;
      }
      return sum / count;
    });
    for (let level = 2; level < 6; level += 1) expect(heights[level]!).toBeGreaterThan(heights[level - 1]! + 0.08);
    expect(building.marks).toBeNull();
    expect(figure(POINTS.low, genesis).marks).toBeNull();
  });

  it("keeps a brain when its file cannot be had: one drawn from numbers, with the six places, the ways and as many points", () => {
    for (const count of [POINTS.low, POINTS.medium]) {
      const drawn = foldedBrain(count);
      expect(drawn.cloud.count).toBe(count);
      expect(drawn.cloud.position.every(Number.isFinite)).toBe(true);
      expect(Math.max(...extent(drawn.cloud).map(Math.abs))).toBeLessThan(WIDEST);
      expect(drawn.cloud.marks!.position).toHaveLength(MARKS * 3);
      expect(drawn.ways.length).toBeGreaterThan(0);
      expect(drawn.body).toBeNull();
      expect(foldedBrain(count).cloud.position).toEqual(drawn.cloud.position);
    }
    expect(() => parseBrain(new ArrayBuffer(12))).toThrow();
    expect(() => parseBrain(bytes("genesis-figura.bin"))).toThrow();
  });

  it("weighs little, says whose surface it is, and has none of the brief's pictures in the site", () => {
    const size = (name: string) => statSync(join(PUBLIC, "experiments", name)).size;
    expect(size("neural-cerebro.bin")).toBeLessThan(520_000);
    expect(size("neural-cerebro-mais.bin")).toBeLessThan(220_000);
    const licence = readFileSync(join(PUBLIC, "experiments", "neural-cerebro.LICENSE.txt"), "utf8");
    for (const said of ["CC BY-SA 3.0", "Winkler", "brainder.org"]) expect(licence).toContain(said);
    expect(BRAIN_MODEL.licence).toContain("BY-SA 3.0");
    expect(BRAIN_MODEL.author).toContain("Winkler");
    const names = readdirSync(PUBLIC, { recursive: true }).map(String);
    for (const picture of ["01-cerebro", "02-formas", "03-colapso", "04-resultado-python", "05-terreo", "06-galaxia-mobile", "07-genesis", "previa-neural-core"]) expect(names.filter((name) => name.includes(picture))).toEqual([]);
  });
});

describe("the way from one shape to another", () => {
  it("gives every point its number by where it is: the same half of every cloud goes the same way, and neighbours stay neighbours", () => {
    const cloud = first(MADE.galaxy(POINTS.low), POINTS.low);
    const order = ordered(cloud.position);
    expect([...order].sort((a, b) => a - b).every((value, i) => value === i)).toBe(true);
    // Made a slice at a time, it is the same.
    const steps = ordering(cloud.position, 500);
    let slices = 0;
    let step = steps.next();
    while (!step.done) {
      slices += 1;
      step = steps.next();
    }
    expect(slices).toBeGreaterThan(20);
    expect(step.value).toEqual(order);
    // Points next to each other in the list are near each other in the cloud, many times nearer than any two.
    const apart = (a: number, b: number) => Math.hypot(...[0, 1, 2].map((k) => cloud.position[a * 3 + k]! - cloud.position[b * 3 + k]!));
    let next = 0;
    let any = 0;
    for (let i = 0; i + 1 < cloud.count; i += 1) {
      next += apart(order[i]!, order[i + 1]!);
      any += apart(order[i]!, order[(i * 7919) % cloud.count]!);
    }
    expect(next).toBeLessThan(any / 6);
  });

  it("is exact at both ends, whatever wave goes through it", () => {
    expect(PASSING.late + PASSING.grain + PASSING.lasts).toBeLessThanOrEqual(1 + 1e-9);
    expect(PASSING.late).toBeGreaterThan(0);
  });

  it("is one change at a time, and keeps only the last thing asked for", () => {
    const change = new Change();
    expect(change.still).toBe(true);
    change.ask("dna");
    expect(change.step(FRAME)).toBe(true);
    expect([change.from, change.to, change.progress]).toEqual(["brain", "dna", 0]);
    // Half way, three quick clicks: nothing jumps, and the first two are never gone to.
    for (let i = 0; i < 40; i += 1) change.step(FRAME);
    const at = change.progress;
    expect(at).toBeGreaterThan(0.2);
    expect(at).toBeLessThan(0.6);
    change.ask("galaxy");
    change.ask("house");
    change.ask("genesis");
    expect(change.step(FRAME)).toBe(false);
    expect([change.from, change.to]).toEqual(["brain", "dna"]);
    expect(change.progress).toBeGreaterThan(at);
    const seen: string[] = [];
    let last = change.progress;
    for (let i = 0; i < 400 && !change.still; i += 1) {
      if (change.step(FRAME)) seen.push(`${change.from}>${change.to}`);
      else expect(change.progress).toBeGreaterThanOrEqual(last);
      last = change.progress;
    }
    expect(seen).toEqual(["dna>genesis"]);
    expect([change.from, change.to, change.progress]).toEqual(["genesis", "genesis", 1]);
    // Asked back on the way to something: it is not wanted any more.
    change.ask("brain");
    change.step(FRAME);
    change.ask("dna");
    change.ask("brain");
    for (let i = 0; i < 400; i += 1) change.step(FRAME);
    expect(change.stood).toBe("brain");
  });

  it("waits for a shape that is not made yet, takes about two seconds, and hurries with another waiting", () => {
    const change = new Change();
    change.ask("house");
    expect(change.step(FRAME, () => false)).toBe(false);
    expect(change.stood).toBe("brain");
    expect(change.wanted).toBe("house");
    expect(change.step(FRAME, () => true)).toBe(true);
    let frames = 0;
    while (change.progress < 1) {
      change.step(FRAME);
      frames += 1;
    }
    expect(frames * FRAME).toBeCloseTo(CHANGE.seconds, 1);
    const calm = new Change("brain", true);
    calm.ask("dna");
    calm.step(FRAME);
    for (let i = 0; i < Math.ceil(CHANGE.calm / FRAME) + 1; i += 1) calm.step(FRAME);
    expect(calm.stood).toBe("dna");
    expect(CHANGE.calm).toBeLessThan(0.5);
  });

  it("falls by the brief's times, turns back from wherever it is, and comes out in about a second", () => {
    expect(FALL).toMatchObject({ gather: 0.3, undone: 1.2, closed: 1.85 });
    expect([FORMING.pulse, FORMING.dark, FORMING.born]).toEqual([FALL.gather, FALL.undone, FALL.closed]);
    expect(FORMING.result).toBeGreaterThanOrEqual(FALL.closed);
    expect(FORMING.result).toBeLessThan(FALL.closed + 0.1);
    const fall = new Fall();
    fall.step(5, false);
    expect(fall.time).toBe(0);
    for (let i = 0; i < 60; i += 1) fall.step(FRAME, true);
    expect(fall.time).toBeCloseTo(1, 6);
    expect(fall.gone).toBe(false);
    for (let i = 0; i < 20; i += 1) fall.step(FRAME, false);
    expect(fall.time).toBeGreaterThan(0);
    expect(fall.time).toBeLessThan(1);
    for (let i = 0; i < 200; i += 1) fall.step(FRAME, true);
    expect(fall.gone).toBe(true);
    let frames = 0;
    while (fall.time > 0) {
      fall.step(FRAME, false);
      frames += 1;
    }
    expect(frames * FRAME).toBeCloseTo(FALL.back, 1);
    // For somebody who asked for less movement there is no spiral: it is there or it is not.
    const calm = new Fall(true);
    calm.step(FRAME, true);
    expect(calm.gone).toBe(true);
    calm.step(FRAME, false);
    expect(calm.time).toBe(0);
  });

  it("ends in the plane of the hole's own disc", () => {
    const frame = discFrame(new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1), HOLE_ROLL, new Matrix3());
    const along = new Vector3(1, 0, 0).applyMatrix3(frame);
    // Its long axis lies in the picture, turned as the disc is; its three directions are square to each other.
    expect(Math.atan2(along.y, along.x)).toBeCloseTo(HOLE_ROLL, 6);
    expect(along.z).toBeCloseTo(0, 6);
    const over = new Vector3(0, 1, 0).applyMatrix3(frame);
    expect(over.dot(along)).toBeCloseTo(0, 6);
    expect(Math.asin(over.z)).toBeCloseTo(DISC_TILT, 6);
    expect(Math.abs(frame.determinant())).toBeCloseTo(1, 6);
  });
});

/* ------------------------------------------------------------------ the core itself, with no graphics card */

const ask = (more: Partial<CoreAsk> = {}): CoreAsk => ({ ...NOTHING_ASKED, near: 1, ...more });
const run = (core: NeuralCore, seconds: number, asked: CoreAsk) => {
  for (let i = 0; i < Math.round(seconds / FRAME); i += 1) core.update(FRAME, asked);
};
const cloudOf = (core: NeuralCore) => core.root.getObjectByName("Neural:cloud") as Points;
const placesOf = (core: NeuralCore, name: "position" | "aTo") => {
  const { array, count } = cloudOf(core).geometry.getAttribute(name) as BufferAttribute;
  return Array.from({ length: count }, (_, i) => [0, 1, 2].map((k) => ((array as Int16Array)[i * 4 + k]! / 32767) * REACH));
};
/** The numbers of a cloud along one axis, in order: two clouds of the same points have the same. */
const along = (list: number[][], axis: number) => list.map((point) => point[axis]!).sort((a, b) => a - b);

describe("the core", () => {
  const made = (tier: "low" | "medium" | "high" = "low", calm = false) => {
    const core = new NeuralCore(0, calm, SOURCE, tier);
    core.setBrain(tier === "high" ? whole : sampled);
    return core;
  };

  it("begins as the brain and nothing else; the other shapes are made a slice at a time, once somebody comes near", () => {
    const core = made("medium");
    expect(core.report).toEqual({ points: POINTS.medium, made: ["brain"], procedural: false });
    run(core, 0.5, { ...NOTHING_ASKED, near: 0.2 });
    expect(core.report.made).toEqual(["brain"]);
    // No frame of it is a long one.
    let worst = 0;
    for (let i = 0; i < 900 && core.report.made.length < SHAPES.length; i += 1) {
      const from = performance.now();
      core.update(FRAME, ask());
      worst = Math.max(worst, performance.now() - from);
    }
    expect(core.report.made).toEqual([...SHAPES]);
    expect(worst).toBeLessThan(40);
    core.dispose();
  });

  it("has the points of the first shape at the beginning of a change and those of the second at its end", () => {
    const core = made();
    core.finish(["brain", "dna"]);
    core.update(FRAME, ask({ shape: "dna" }));
    core.update(FRAME, ask({ shape: "dna" }));
    expect([core.change.from, core.change.to]).toEqual(["brain", "dna"]);
    const uniforms = (cloudOf(core).material as ShaderMaterial).uniforms;
    const [brain, strands] = [first(sampled.cloud, POINTS.low), helix(POINTS.low, TECHNOLOGIES.length)];
    const same = (list: number[][], cloud: Cloud) => {
      for (const axis of [0, 1, 2]) {
        const [a, b] = [along(list, axis), Array.from({ length: cloud.count }, (_, i) => cloud.position[i * 3 + axis]!).sort((x, y) => x - y)];
        expect(a.every((value, i) => Math.abs(value - b[i]!) < 1e-4)).toBe(true);
      }
    };
    expect(uniforms.uProgress!.value).toBeLessThan(0.03);
    same(placesOf(core, "position"), brain);
    same(placesOf(core, "aTo"), strands);
    run(core, CHANGE.seconds + 0.2, ask({ shape: "dna" }));
    // There: what it was going to is what it is, both ways.
    expect(uniforms.uProgress!.value).toBe(1);
    same(placesOf(core, "position"), strands);
    expect(cloudOf(core).geometry.getAttribute("position")).toBe(cloudOf(core).geometry.getAttribute("aTo"));
    core.dispose();
  });

  it("is interrupted in the middle and entered again without a third shape, and goes back to a brain", () => {
    const core = made();
    core.finish([...SHAPES]);
    run(core, 0.7, ask({ shape: "galaxy" }));
    expect(core.change.progress).toBeGreaterThan(0.2);
    expect(core.change.progress).toBeLessThan(0.8);
    // Left in the middle of it, and come back to.
    const seen = new Set<string>();
    for (let i = 0; i < 300; i += 1) {
      core.update(FRAME, ask({ shape: i < 20 ? "house" : "brain" }));
      seen.add(`${core.change.from}>${core.change.to}`);
    }
    expect([...seen]).toEqual(["brain>galaxy", "galaxy>galaxy", "galaxy>brain", "brain>brain"].filter((step) => seen.has(step)));
    expect(core.change.stood).toBe("brain");
    core.dispose();
  });

  it("falls and comes back as what it was, or as what was asked for while it was gone", () => {
    const core = made();
    core.finish([...SHAPES]);
    run(core, FALL.closed + 0.1, ask({ falling: true, hole: 0.17 }));
    expect(core.fall.gone).toBe(true);
    expect(cloudOf(core).visible).toBe(false);
    run(core, FALL.back + 0.1, ask({ shape: "galaxy" }));
    expect(core.fall.time).toBe(0);
    expect(cloudOf(core).visible).toBe(true);
    expect(core.change.stood).toBe("galaxy");
    core.dispose();
  });

  it("has as many points as the quality says, the lowest the first of the usual, and holds on to nothing when it goes", () => {
    for (const tier of ["low", "medium", "high"] as const) {
      const core = made(tier);
      expect(core.report.points).toBe(POINTS[tier]);
      expect(cloudOf(core).geometry.drawRange.count).toBe(POINTS[tier]);
      core.dispose();
      expect(core.root.children).toHaveLength(0);
    }
    const core = made("medium");
    core.setTier("low");
    expect(core.report.points).toBe(POINTS.low);
    core.dispose();
  });

  it("sends one spark to meet whoever comes up to the post, down the stem and to beside it, and between others waits four to eight seconds", () => {
    const core = made();
    run(core, 1.5, ask({ near: 0.5 }));
    expect(core.greetings).toBe(0);
    run(core, 0.1, ask({ near: SPARK.greeting.near }));
    expect(core.greetings).toBe(1);
    const { surface, flight, flare, beside } = SPARK.greeting;
    const stars = (core.root.getObjectByName("Neural:stars") as Points).geometry;
    const star = () => {
      const [at, look] = [stars.getAttribute("position"), stars.getAttribute("aStar")];
      const last = at.count - 1;
      return { x: CORE.x + at.getX(last) * CORE.size, y: CORE.y + at.getY(last) * CORE.size, z: CORE.z + at.getZ(last) * CORE.size, bright: look.getX(last) };
    };
    // On the side the visitor sees, and bright, for as long as it is on it.
    run(core, surface * 0.4, ask({ near: 0.8 }));
    expect(star().bright).toBeGreaterThan(1);
    expect(star().x).toBeGreaterThan(CORE.x);
    // Beside the post at the end of it, a little over the rail, clear of the visitor before it; and then gone.
    run(core, surface * 0.6 + flight - 0.05, ask({ atPost: true }));
    expect(Math.hypot(star().x - POST.x, star().z - (POST.z - beside))).toBeLessThan(0.25);
    expect(star().y).toBeGreaterThan(1);
    expect(star().y).toBeLessThan(1.7);
    run(core, flare + 0.1, ask({ atPost: true }));
    expect(star().bright).toBe(0);
    expect(core.greetings).toBe(1);
    run(core, 8, ask({ atPost: true }));
    expect(core.greetings).toBe(1);
    // Gone from the hall, and back.
    run(core, 0.2, { ...NOTHING_ASKED, near: 0 });
    run(core, 0.2, ask({ atPost: true }));
    expect(core.greetings).toBe(2);
    expect(SPARK.least).toBe(4);
    expect(SPARK.most).toBe(8);
    const from = core.sparks;
    run(core, 60, ask({ near: 0.5 }));
    // A minute of them: one every four to eight seconds, and the time each takes.
    expect(core.sparks - from).toBeGreaterThanOrEqual(6);
    expect(core.sparks - from).toBeLessThanOrEqual(11);
    core.dispose();
  });

  it("stands still for somebody who asked for less movement: no sway, no spark, and a short dissolve in place of a change", () => {
    const core = made("low", true);
    core.finish([...SHAPES]);
    core.update(FRAME, ask());
    const turn = () => [...((cloudOf(core).material as ShaderMaterial).uniforms.uTurnTo!.value as Matrix3).elements];
    const before = turn();
    run(core, 12, ask({ atPost: true }));
    expect(turn()).toEqual(before);
    expect(core.sparks + core.greetings).toBe(0);
    expect((cloudOf(core).material as ShaderMaterial).uniforms.uStill!.value).toBe(0);
    run(core, CHANGE.calm + 0.1, ask({ shape: "house" }));
    expect(core.change.stood).toBe("house");
    core.dispose();
  });

  it("says where the six lights are on the screen, hides those that have turned away, and knows how far to turn one round", () => {
    const core = made();
    core.finish([...SHAPES]);
    const camera = new PerspectiveCamera();
    const view = neuralView(1908 / 872, 0, { foot: 0, side: 0 });
    camera.fov = view.fov;
    camera.aspect = 1908 / 872;
    camera.position.set(...view.position);
    camera.lookAt(new Vector3(...view.target));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    let seen: SeenMark[] = [];
    core.onPicture = (marks) => {
      seen = marks.map((mark) => ({ ...mark }));
    };
    const stars = core.root.getObjectByName("Neural:stars") as Points;
    const renderer = { getDrawingBufferSize: (into: { set: (x: number, y: number) => unknown }) => into.set(1908, 872) };
    const look = () => stars.onBeforeRender(renderer as never, null as never, camera, null as never, null as never, null as never);
    run(core, 1.5, ask({ open: true }));
    look();
    expect(seen).toHaveLength(MARKS);
    for (const [i, mark] of seen.entries()) {
      expect(mark.x, `light ${i + 1}`).toBeGreaterThan(0.2);
      expect(mark.x, `light ${i + 1}`).toBeLessThan(0.8);
      expect(mark.y, `light ${i + 1}`).toBeGreaterThan(0.05);
      expect(mark.y, `light ${i + 1}`).toBeLessThan(0.8);
    }
    // As it stands, most of them face the visitor; no two are under one finger (44 pixels).
    expect(seen.filter((mark) => mark.shown > 0.5).length).toBeGreaterThanOrEqual(4);
    seen.forEach((mark, i) => seen.slice(i + 1).forEach((other) => expect(Math.hypot((mark.x - other.x) * 1908, (mark.y - other.y) * 872)).toBeGreaterThan(44)));
    // Turned right round, those of the left side are behind it, and any of them can be brought back.
    run(core, 1.5, ask({ open: true, yaw: Math.PI }));
    look();
    expect(seen.filter((mark) => mark.shown > 0.5).length).toBeLessThanOrEqual(2);
    for (let mark = 0; mark < MARKS; mark += 1) {
      run(core, 1, ask({ open: true, yaw: Math.PI }));
      const yaw = core.turnFor(mark) ?? Math.PI;
      expect(Math.abs(yaw - Math.PI)).toBeLessThanOrEqual(Math.PI);
      run(core, 1.2, ask({ open: true, yaw }));
      look();
      expect(seen[mark]!.shown, `light ${mark + 1}`).toBeGreaterThan(0.5);
    }
    // On the galaxy every star is seen from anywhere; on the building there are none.
    run(core, CHANGE.seconds + 0.5, ask({ open: true, shape: "galaxy" }));
    look();
    expect(seen.every((mark) => mark.shown === 1)).toBe(true);
    expect(core.turnFor(2)).toBeNull();
    run(core, CHANGE.seconds + 0.5, ask({ open: true, shape: "house" }));
    look();
    expect(seen.every((mark) => mark.shown === 0)).toBe(true);
    // And while a shape is becoming another there is nothing to be picked.
    run(core, 0.6, ask({ open: true, shape: "brain" }));
    look();
    expect(seen.every((mark) => mark.shown === 0)).toBe(true);
    core.dispose();
  });
});

/* ------------------------------------------------------------------ what is shown of the catalogue */

describe("what the core knows of the projects", () => {
  it("is the catalogue's six, each once, by five public fields and no others", () => {
    const ids = worksOf("lab").map((work) => work.slug);
    expect(ids).toEqual(["llm-interview-academy", "my-company-ai", "rick-clone", "buraco-negro", "vorcaro-film", "milclip"]);
    for (const locale of LOCALES) {
      const pieces = corePieces(locale, DICTIONARIES[locale].showcase);
      expect(pieces.map((piece) => piece.id)).toEqual(ids);
      expect(new Set(pieces.map((piece) => piece.id)).size).toBe(MARKS);
      for (const piece of pieces) {
        expect(Object.keys(piece).sort()).toEqual(["destination", "id", "line", "subtitle", "technologies", "title"]);
        expect(piece.title.length).toBeGreaterThan(2);
        expect(piece.line.length).toBeGreaterThan(20);
        expect(piece.destination).toEqual({ place: "lab", match: piece.id });
        // Only what the catalogue publishes it was made with.
        const work = worksOf("lab").find((one) => one.slug === piece.id)!;
        expect(piece.technologies).toEqual([...new Set(work.stack.flatMap(canonicalTech))]);
      }
    }
  });

  it("lights only the projects made with a technology", () => {
    const pieces = corePieces("pt", DICTIONARIES.pt.showcase);
    const all = coreTechnologies(pieces);
    expect(all).toEqual(TECHNOLOGIES);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeLessThanOrEqual(PARTS - PART.dnaTech);
    for (const technology of all) {
      const made = madeWith(pieces, technology);
      expect(made.length).toBeGreaterThan(0);
      pieces.forEach((piece, i) => expect(made.includes(i)).toBe(piece.technologies.includes(technology)));
    }
    expect(madeWith(pieces, "COBOL")).toEqual([]);
  });

  it("is said in the three languages, in the words of the brief, with no dash in any of them", () => {
    const said = (of: (locale: (typeof LOCALES)[number]) => string) => LOCALES.map(of);
    expect(said((locale) => DICTIONARIES[locale].interact.prompts.neural)).toEqual(["Explorar o núcleo", "Explore the core", "Explorar el núcleo"]);
    expect(said((locale) => DICTIONARIES[locale].neural.gallery)).toEqual(["Ver na galeria", "View in gallery", "Ver en la galería"]);
    expect(said((locale) => DICTIONARIES[locale].genesis.status.toLowerCase())).toEqual(["em planejamento", "in planning", "en planificación"]);
    for (const locale of LOCALES) {
      const { neural } = DICTIONARIES[locale];
      const words = JSON.stringify({ ...neural, light: neural.light("01", "x"), position: neural.position("01", "06"), madeWith: neural.madeWith("x") });
      expect(words).not.toMatch(/[–—]/);
      for (const form of FORMS) for (const word of Object.values(neural.forms[form])) expect(word.length).toBeGreaterThan(2);
    }
  });
});

/* ------------------------------------------------------------------ what the visitor may do */

describe("the core, as its visitor has it", () => {
  const state = () => useNeural.getState();
  const panel = () => useInteraction.getState().panel?.kind ?? null;
  beforeEach(() => {
    useInteraction.getState().reset();
    state().leave();
  });

  it("is what the key opens at the command post, and opens by itself for nobody", () => {
    expect(withinReach("lab", CORE_STAND.x, CORE_STAND.z)?.id).toBe("neural:lab");
    expect(interactableById("neural:lab")!.kind).toBe("neural");
    // Passing between the lifts and the gallery it is out of reach.
    expect(withinReach("lab", CORE_STAND.x + 3.2, CORE_STAND.z)).toBeNull();
    expect(panel()).toBeNull();
    state().open();
    expect(panel()).toBe("neural");
    expect([state().form, state().shape, state().picked]).toEqual(["brain", "brain", null]);
  });

  it("goes to any form in any order; the black hole's is the exercise, and choosing it makes nothing fall", () => {
    state().open();
    state().choose("galaxy");
    expect([state().form, state().shape, panel()]).toEqual(["galaxy", "galaxy", "neural"]);
    state().step(1);
    // The exercise, with the last shape behind it. No run has been asked for.
    expect([state().form, state().shape, state().behind, panel()]).toEqual(["hole", "galaxy", true, "hole"]);
    expect(useInteraction.getState().hole.runs).toBe(0);
    // On from it by the same arrows, or back to what it was.
    state().step(1);
    expect([state().form, state().shape, state().behind, panel()]).toEqual(["house", "house", false, "neural"]);
    state().choose("hole");
    state().fromHole();
    expect([state().form, state().shape, state().behind, panel()]).toEqual(["house", "house", false, "neural"]);
  });

  it("keeps a project picked from one form to another that has its light, and what else was asked about in none", () => {
    state().open();
    state().pick("my-company-ai");
    state().choose("dna");
    expect(state().picked).toBe("my-company-ai");
    state().ask(TECHNOLOGIES[0]!);
    expect([state().technology, state().picked]).toEqual([TECHNOLOGIES[0], null]);
    state().choose("galaxy");
    expect(state().technology).toBeNull();
    state().pick("milclip");
    state().choose("house");
    expect(state().picked).toBeNull();
    state().light("lab");
    expect(state().storey).toBe("lab");
    state().choose("brain");
    expect(state().storey).toBeNull();
    // Nothing that is not in the catalogue is ever picked, asked about or lit.
    state().pick("somebody-elses-project");
    state().ask("a secret");
    expect([state().picked, state().technology]).toEqual([null, null]);
    expect(MARKED).toEqual(["brain", "dna", "galaxy"]);
  });

  it("goes back one thing at a time, and only then out", () => {
    state().open();
    state().pick("rick-clone");
    state().show("forms");
    expect(state().back()).toBe(true);
    expect([state().layer, state().picked]).toEqual([null, "rick-clone"]);
    expect(state().back()).toBe(true);
    expect(state().picked).toBeNull();
    expect(state().back()).toBe(false);
    state().choose("genesis");
    state().explain(true);
    expect(state().back()).toBe(true);
    expect(state().concept).toBe(false);
    // The same button again closes what it opened.
    state().show("projects");
    state().show("projects");
    expect(state().layer).toBeNull();
  });

  it("comes back from the gallery to the same form, the same turn and the same light", () => {
    state().open();
    state().choose("galaxy");
    neuralLink.yaw = 0.8;
    neuralLink.pitch = -0.2;
    state().pick("milclip");
    state().toGallery("milclip");
    expect([state().away, panel()]).toEqual(["milclip", null]);
    expect(useInteraction.getState().visit).toMatchObject({ place: "lab", match: "milclip" });
    expect(state().fromGallery()).toBe(true);
    expect(useInteraction.getState().visit).toMatchObject({ place: "lab", match: "neural:lab" });
    state().open();
    expect([state().form, state().picked, state().away, panel()]).toEqual(["galaxy", "milclip", null, "neural"]);
    expect([neuralLink.yaw, neuralLink.pitch]).toEqual([0.8, -0.2]);
    expect(handled()).toBe(true);
    // The gallery opened from anywhere else closes to the hall.
    state().leave();
    expect(state().fromGallery()).toBe(false);
    expect(handled()).toBe(false);
  });

  it("is turned and brought nearer by hand within what the hall leaves free", () => {
    state().open();
    hand.turn(100, 0);
    expect(neuralLink.yaw).toBeCloseTo(100 * HAND.turn, 9);
    hand.turn(0, 5000);
    expect(neuralLink.pitch).toBe(HAND.pitch);
    hand.turn(0, -9000);
    expect(neuralLink.pitch).toBe(-HAND.pitch);
    hand.nearer(50);
    expect(neuralLink.zoom).toBe(HAND.near);
    hand.bring(0.01);
    expect(neuralLink.zoom).toBe(HAND.far);
    resetHand();
    expect([neuralLink.yaw, neuralLink.pitch, neuralLink.zoom, handled()]).toEqual([0, 0, 1, false]);
  });

  it("leaves nothing behind: opened again, it is a brain as it stands", () => {
    state().open();
    state().choose("dna");
    neuralLink.zoom = 1.3;
    useInteraction.getState().close();
    state().leave();
    state().open();
    expect([state().form, state().shape, neuralLink.zoom]).toEqual(["brain", "brain", 1]);
    resetHand();
  });
});

describe("the camera at the core", () => {
  const SCREENS = [
    [1908, 872],
    [1366, 768],
    [2560, 1080],
    [1024, 768],
    [390, 844],
    [844, 390],
  ] as const;

  it.each(SCREENS)("has it whole at %i × %i, over the ring, however near or far it is seen within its limits", (width, height) => {
    const aspect = width / height;
    for (const zoom of [HAND.far, 1]) {
      const view = neuralView(aspect, lab.y, { foot: 0, side: 0 }, zoom);
      expect(view.seconds).toBeCloseTo(0.45, 6);
      const camera = new PerspectiveCamera(view.fov, aspect, 0.1, 100);
      camera.position.set(...view.position);
      camera.lookAt(new Vector3(...view.target));
      camera.updateMatrixWorld();
      const at = (x: number, y: number, z: number) => new Vector3(CORE.x + x * CORE.size, lab.y + CORE.y + y * CORE.size, CORE.z + z * CORE.size).project(camera);
      expect(at(0, 0.95, 0).y).toBeLessThan(1);
      expect(at(0, -0.75, 0).y).toBeGreaterThan(-1);
      for (const side of [-1, 1]) expect(Math.abs(at(0, 0.1, side).x)).toBeLessThan(1);
      // In the hall, and off the railing's far side.
      expect(view.position[0]).toBeLessThan(13.9);
    }
    // As near as it goes the camera is still well outside of it, and of where its points go on their way.
    const near = neuralView(aspect, lab.y, { foot: 0, side: 0 }, 99);
    expect(near.position[0] - CORE.x).toBeGreaterThan(WIDEST * CORE.size + 2);
    expect(near.position[0] - CORE.x).toBeGreaterThan(NEURAL_LENS.nearest / HAND.near - 1e-6);
  });

  it("puts it over what covers the foot of a phone, and to the left of a card", () => {
    const where = (aspect: number, cover: { foot: number; side: number }) => {
      const view = neuralView(aspect, 0, cover);
      const camera = new PerspectiveCamera(view.fov, aspect, 0.1, 100);
      camera.position.set(...view.position);
      camera.lookAt(new Vector3(...view.target));
      camera.updateMatrixWorld();
      const seen = new Vector3(CORE.x, CORE.y + 0.1 * CORE.size, CORE.z).project(camera);
      return { x: seen.x * 0.5 + 0.5, y: 0.5 - seen.y * 0.5 };
    };
    const upright = where(390 / 844, { foot: 0.42, side: 0 });
    expect(upright.y).toBeLessThan((1 - 0.42) * 0.62);
    expect(upright.y).toBeLessThan(where(390 / 844, { foot: 0, side: 0 }).y);
    expect(where(844 / 390, { foot: 0, side: 0.42 }).x).toBeLessThan(0.48);
    expect(where(844 / 390, { foot: 0, side: 0.42 }).x).toBeGreaterThan(0.36);
  });

  it("leaves the fingers of both arms clear of everything the core may do", () => {
    expect(SIGHT_GAP).toBeGreaterThan(WIDEST * CORE.size);
    for (const shape of SHAPES) expect(ATTEND[shape].gap).toBeGreaterThan(2.5);
    expect(PIT.x).toBeCloseTo(CORE.x, 6);
  });
});

/* ------------------------------------------------------------------ the lobby's miniature */

describe("the wave over the lobby's miniature", () => {
  const go = (wave: LabWave, seconds: number, calm = false) => {
    for (let i = 0; i < Math.round(seconds / FRAME); i += 1) wave.update(FRAME, calm);
  };

  it("is a few points of the miniature's own two gables, from the visitor's left to their right", () => {
    const { position, along: at } = wavePoints(WAVE.points.usual);
    expect(position.every(Number.isFinite)).toBe(true);
    let [low, high, left, right] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < WAVE.points.usual; i += 1) {
      low = Math.min(low, position[i * 3 + 1]!);
      high = Math.max(high, position[i * 3 + 1]!);
      left = Math.min(left, position[i * 3 + 2]!);
      right = Math.max(right, position[i * 3 + 2]!);
      expect(at[i]!).toBeGreaterThanOrEqual(0);
      expect(at[i]!).toBeLessThanOrEqual(1);
    }
    // On the miniature: over its plaza, under its slab, no wider than its plate (the visitor's left is +z there).
    expect(low).toBeGreaterThan(MODEL.ground);
    expect(high).toBeLessThan(MODEL.ground + 30 * MODEL.unit);
    expect(right).toBeLessThan(MODEL.origin.z + 28.4 * MODEL.unit);
    expect(left).toBeGreaterThan(MODEL.origin.z - 28.4 * MODEL.unit);
    const [begins, ends] = [[], []] as [number[], number[]];
    at.forEach((value, i) => (value < 0.15 ? begins.push(position[i * 3 + 2]!) : value > 0.85 ? ends.push(position[i * 3 + 2]!) : null));
    expect(Math.min(...begins)).toBeGreaterThan(Math.max(...ends));
    expect(wavePoints(500)).toEqual(wavePoints(500));
  });

  it("goes over it once for each choice, for 1.4 s, and leaves nothing on it", () => {
    const wave = new LabWave(false);
    const points = wave.root.getObjectByName("Lobby:wave-points") as Points;
    points.onBeforeRender({ getDrawingBufferSize: (into: { set: (x: number, y: number) => unknown }) => into.set(1440, 810) } as never, null as never, new PerspectiveCamera(), null as never, null as never, null as never);
    go(wave, 1);
    expect(wave.report.waves).toBe(0);
    expect(points.visible).toBe(false);
    wave.ask(1);
    go(wave, 0.5);
    expect(wave.report).toMatchObject({ count: 1, waves: 1 });
    expect(points.visible).toBe(true);
    go(wave, WAVE.seconds);
    expect(WAVE.seconds).toBeCloseTo(1.4, 6);
    expect(points.visible).toBe(false);
    // The same choice, however long it stands: no other wave.
    go(wave, 10);
    wave.ask(1);
    go(wave, 1);
    expect(wave.report.waves).toBe(1);
    wave.dispose();
  });

  it("goes out at once when the visitor changes their mind, and begins again for the Lab chosen again", () => {
    const wave = new LabWave(true);
    wave.ask(3);
    go(wave, 0.5);
    wave.ask(null);
    go(wave, WAVE.out + 2 * FRAME);
    expect(wave.report).toMatchObject({ count: null, waves: 1 });
    wave.ask(5);
    go(wave, 0.3);
    expect(wave.report).toMatchObject({ count: 5, waves: 2 });
    // Another choice of the Lab in the middle of one: what is lit goes, and the new one is from its beginning.
    wave.ask(6);
    go(wave, WAVE.out + 4 * FRAME);
    expect(wave.report.count).toBe(6);
    expect(wave.report.along).toBeLessThan(0.1);
    wave.stop();
    expect(wave.report.count).toBeNull();
    wave.dispose();
  });

  it("does not move for somebody who asked for less movement: the points come up where they are, and go", () => {
    const wave = new LabWave(false);
    wave.ask(1);
    go(wave, 0.5, true);
    const { uniforms } = (wave.root.getObjectByName("Lobby:wave-points") as Points).material as ShaderMaterial;
    expect(uniforms.uCalm!.value).toBe(1);
    expect(uniforms.uShown!.value).toBeGreaterThan(0.9);
    go(wave, WAVE.calm, true);
    expect(uniforms.uShown!.value).toBe(0);
    wave.dispose();
  });
});
