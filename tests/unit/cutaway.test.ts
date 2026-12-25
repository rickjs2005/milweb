import { Mesh, PerspectiveCamera, Texture, Vector3, type BufferAttribute, type BufferGeometry, type Material, type ShaderMaterial, type Vector4 } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { HQ, type Vec3 } from "@/game/world/layout";
import type { CutawayState } from "@/game/world/lobby/cutaway/Cutaway";
import { interiorGeometry } from "@/game/world/lobby/cutaway/interior";
import { keysGeometry, TRAVEL } from "@/game/world/lobby/cutaway/keys";
import { Eased, Mechanism, TIMING } from "@/game/world/lobby/cutaway/mechanism";
import { BEHIND, clearOf, CUT, endsAt, keyFace, keyPlace, openingAt, SHUTTER, SOCKET, trayInRoom, TRAYS } from "@/game/world/lobby/cutaway/plan";
import { KIND } from "@/game/world/lobby/cutaway/solids";
import { STRIP } from "@/game/world/lobby/fittings";
import { Miniature, miniatureGeometry } from "@/game/world/lobby/Miniature";
import { inMiniature, KEYS, miniatureView, MODEL } from "@/game/world/lobby/plan";
import { FLOORS, type FloorId } from "@/game/world/places";

/**
 * The miniature that opens (Rick's brief "Fachada e térreo", 24 Dec 2026, part 05): that shut it is what it was, that
 * its front goes away whole, that every tray fits where it goes, and that whatever is asked of it, and whenever, it is
 * taken up from where it is.
 */

const H = HQ.podium.height;
const FRAME = 1 / 60;
const SHUT: CutawayState = { open: false, preview: null, destination: null, near: false, calm: false };
const OPEN: CutawayState = { ...SHUT, open: true, near: true };

/** The same numbers every time. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

/** A canvas that takes every stroke and keeps none: what is painted on it is not what is asked here. */
const canvases: object[] = [];
beforeAll(() => {
  const paper = () =>
    new Proxy({} as Record<string, unknown>, {
      get: (kept, name: string) => kept[name] ?? (name === "measureText" ? () => ({ width: 10 }) : name === "createLinearGradient" ? () => ({ addColorStop: () => {} }) : () => {}),
    });
  vi.stubGlobal("document", {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: paper };
      canvases.push(canvas);
      return canvas;
    },
  });
});
afterAll(() => vi.unstubAllGlobals());

const fonts = { display: "sans-serif", mono: "monospace" };
const mesh = (miniature: Miniature, name: string) => miniature.root.getObjectByName(name) as Mesh<BufferGeometry, Material>;
/** The graphics card draws it for the first time. */
const draw = (miniature: Miniature) => mesh(miniature, "Lobby:section").onBeforeRender(...([] as unknown as Parameters<Mesh["onBeforeRender"]>));
const run = (thing: { update: (delta: number, state: CutawayState) => void }, seconds: number, state: CutawayState) => {
  for (let i = 0; i < Math.round(seconds / FRAME); i += 1) thing.update(FRAME, state);
};

/** The corners of a geometry; in the interior's, with the part each goes with and how the shader takes it. */
function cornersOf(geometry: BufferGeometry): { at: Vector3; part: number; kind: number }[] {
  const position = geometry.getAttribute("position");
  const lit = geometry.getAttribute("lit") as BufferAttribute | undefined;
  return Array.from({ length: position.count }, (_, i) => {
    const code = lit ? (lit.array as Uint8Array)[i * 4 + 3]! : 0;
    return { at: new Vector3().fromBufferAttribute(position, i), part: code % 8, kind: Math.floor(code / 8) };
  });
}

describe("the miniature's front", () => {
  it("shut, is what it always was: the same faces with the same picture, from wherever one stands", () => {
    interface Side {
      readonly a: Vector3;
      readonly u: Vector3;
      readonly v: Vector3;
      readonly shows: (s: number, t: number) => readonly number[];
    }
    const sides = (geometry: BufferGeometry): Side[] => {
      const [position, colour, uv] = ["position", "color", "uv"].map((name) => geometry.getAttribute(name) as BufferAttribute) as [BufferAttribute, BufferAttribute, BufferAttribute];
      return Array.from({ length: position.count / 3 }, (_, i) => {
        const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i * 3 + k)) as [Vector3, Vector3, Vector3];
        const at = (from: (index: number) => number, s: number, t: number) => from(i * 3) * (1 - s - t) + from(i * 3 + 1) * s + from(i * 3 + 2) * t;
        return { a, u: b.sub(a), v: c.sub(a), shows: (s, t) => [at((k) => uv.getX(k), s, t), at((k) => uv.getY(k), s, t), colour.getX(i * 3)] };
      });
    };
    /** What is seen along a line: how far off, and what its face shows there. Faces turned away are not seen. */
    const seen = (list: readonly Side[], eye: Vector3, way: Vector3): readonly number[] | null => {
      let nearest = Infinity;
      let shown: readonly number[] | null = null;
      const [p, q, off] = [new Vector3(), new Vector3(), new Vector3()];
      for (const { a, u, v, shows } of list) {
        const facing = u.dot(p.crossVectors(way, v));
        if (facing < 1e-9) continue;
        const s = off.subVectors(eye, a).dot(p) / facing;
        if (s < 0 || s > 1) continue;
        const t = way.dot(q.crossVectors(off, u)) / facing;
        if (t < 0 || s + t > 1) continue;
        const far = v.dot(q) / facing;
        if (far > 0 && far < nearest) {
          nearest = far;
          shown = [far, ...shows(s, t)];
        }
      }
      return shown;
    };
    for (const plain of [false, true]) {
      const before = sides(miniatureGeometry(plain));
      const now = [...sides(miniatureGeometry(plain, "shell")), ...sides(miniatureGeometry(plain, "shutter"))];
      let looked = 0;
      // In the building's metres: from the visitor's place, from either side of it, and from nearer and lower.
      for (const eye of [new Vector3(-23, 25, 98), new Vector3(30, 20, 80), new Vector3(2, 9, 60), new Vector3(-60, 14, 40)]) {
        for (let x = -26.6; x < 27; x += 2.13) {
          for (let y = 0.47; y < 27; y += 1.37) {
            const way = new Vector3(x, y, 0).sub(eye).normalize();
            const [was, is] = [seen(before, eye, way), seen(now, eye, way)];
            expect(is === null, `${x}, ${y}`).toBe(was === null);
            if (!was || !is) continue;
            looked += 1;
            was.forEach((value, i) => expect(is[i]!, `${x.toFixed(1)}, ${y.toFixed(1)}: ${i}`).toBeCloseTo(value, 4));
          }
        }
      }
      expect(looked).toBeGreaterThan(900);
    }
  });

  it("goes down whole into its base: open, all of it is under the terrace, and inside the pedestal", () => {
    const terrace = inMiniature([0, H, 0])[1];
    for (const { at } of cornersOf(miniatureGeometry(false, "shutter"))) {
      const [x, y, z] = inMiniature([at.x, at.y - SHUTTER.drop, at.z]);
      expect(y).toBeLessThan(terrace - 0.003);
      // Over the plinth it stands on, which is set back; and well within its four sides.
      expect(y).toBeGreaterThan(H + HQ.reception.model.plinth + 0.01);
      expect(x).toBeGreaterThan(MODEL.x0 + 0.1);
      expect(x).toBeLessThan(MODEL.x1 - 0.1);
      expect(z).toBeGreaterThan(MODEL.z0 + 0.1);
      expect(z).toBeLessThan(MODEL.z1 - 0.1);
      // It is as deep as the plan says: the trays go by it.
      expect(at.z).toBeGreaterThanOrEqual(SHUTTER.back - 1e-6);
      expect(at.z).toBeLessThanOrEqual(SHUTTER.front + 1e-6);
    }
  });

  it("leaves the arch open when it goes: nothing of the shell stands in front of the trays", () => {
    // Between the two slabs, from behind them to the wall at the back.
    const shell = miniatureGeometry(false, "shell").getAttribute("position");
    const [a, b, c, middle] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < shell.count; i += 3) {
      [a, b, c].forEach((corner, k) => corner.fromBufferAttribute(shell, i + k));
      for (const [s, t] of [[1 / 3, 1 / 3], [0.1, 0.1], [0.8, 0.1], [0.1, 0.8]] as const) {
        middle.copy(a).multiplyScalar(1 - s - t).addScaledVector(b, s).addScaledVector(c, t);
        if (middle.y < CUT.ground || middle.y > HQ.arch.innerApexY || middle.z < CUT.wall || middle.z > SHUTTER.front) continue;
        const [left, right] = openingAt(middle.y);
        expect(middle.x < left + 0.01 || middle.x > right - 0.01, `${middle.toArray().map((value) => value.toFixed(2))}`).toBe(true);
      }
    }
  });
});

describe("the five trays", () => {
  const interior = { usual: cornersOf(interiorGeometry(false)), plain: cornersOf(interiorGeometry(true)) };

  it("are the catalogue's floors, from the lowest to the highest", () => {
    expect(TRAYS.map(({ floor }) => floor)).toEqual([...FLOORS].sort((a, b) => a.level - b.level).map(({ id }) => id));
    expect(TRAYS.map(({ mark }) => mark)).toEqual(["01", "02", "03", "04", "05"]);
    TRAYS.forEach((tray, i) => {
      expect(tray.index).toBe(i);
      if (i > 0) expect(tray.y - TRAYS[i - 1]!.y).toBeCloseTo(CUT.storey, 6);
      // Each as wide as the arch is there: the higher the narrower.
      if (i > 0) expect(tray.x1 - tray.x0).toBeLessThan(TRAYS[i - 1]!.x1 - TRAYS[i - 1]!.x0 - 3);
    });
    expect(TRAYS[0]!.y).toBeGreaterThan(CUT.ground + 2);
  });

  it("fit the arch with air on both sides and over them, put away and forward, with all that stands on them", () => {
    for (const corners of Object.values(interior)) {
      TRAYS.forEach((tray, i) => {
        const own = corners.filter(({ part }) => part === i + 1);
        expect(own.length).toBeGreaterThan(200);
        const roof = i + 1 < TRAYS.length ? TRAYS[i + 1]!.y - CUT.slab : HQ.arch.innerApexY;
        for (const { at } of own) {
          const [left, right] = openingAt(at.y);
          const where = `${tray.floor} ${at.toArray().map((value) => value.toFixed(2))}`;
          expect(at.x - left, where).toBeGreaterThan(0.18);
          expect(right - at.x, where).toBeGreaterThan(0.18);
          expect(at.y, where).toBeGreaterThanOrEqual(tray.y - CUT.slab - 1e-5);
          expect(at.y, where).toBeLessThan(roof - 0.02);
          // Put away it is behind the front, and before the wall; forward, still between the two slabs of the arch, which are the same all the way out.
          expect(at.z, where).toBeLessThanOrEqual(CUT.front + 1e-5);
          expect(at.z, where).toBeGreaterThan(CUT.wall + 0.2);
          expect(at.z + CUT.advance, where).toBeLessThan(HQ.arch.frontZ - 1);
        }
      });
    }
    // A tenth of its depth, or about.
    expect(CUT.advance / (CUT.front - CUT.back)).toBeCloseTo(0.107, 2);
    expect(CUT.front).toBeLessThan(SHUTTER.back - 0.4);
  });

  it("each have one thing, and no more, of the colour of the house, and an edge to light", () => {
    TRAYS.forEach((tray, i) => {
      const own = interior.usual.filter(({ part }) => part === i + 1);
      const accent = own.filter(({ kind }) => kind === KIND.accent).map(({ at }) => at);
      expect(accent.length, tray.floor).toBeGreaterThan(3);
      const [low, high] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)];
      for (const at of accent) {
        low.min(at);
        high.max(at);
      }
      // Small: no bigger any way than a person is tall.
      expect(Math.max(...high.sub(low).toArray()), tray.floor).toBeLessThan(1.7);
      const edge = own.filter(({ kind }) => kind === KIND.edge).map(({ at }) => at);
      expect(Math.min(...edge.map(({ x }) => x)), tray.floor).toBeLessThan(tray.x0);
      expect(Math.max(...edge.map(({ x }) => x)), tray.floor).toBeGreaterThan(tray.x1);
      for (const at of edge) expect(at.z).toBeCloseTo(CUT.front, 5);
    });
    // What stands still has neither: it is no floor to choose.
    expect(interior.usual.filter(({ part, kind }) => part === 0 && kind !== KIND.lit)).toEqual([]);
  });

  it("are lit from in front and over them: the top of a thing is brighter than its right side, and a floor darkens under what stands on it", () => {
    const geometry = interiorGeometry(false);
    const lit = geometry.getAttribute("lit").array as Uint8Array;
    const light = Array.from({ length: lit.length / 4 }, (_, i) => lit[i * 4]!);
    // Hardly anything is left black, and nothing is burnt out.
    expect(light.filter((value) => value < 8).length / light.length).toBeLessThan(0.05);
    expect(Math.max(...light)).toBeLessThan(250);
    // The bench of the first tray: its floor, under it and beside it.
    const floor = interior.usual.map((corner, i) => ({ ...corner, light: light[i]! })).filter(({ part, at }) => part === 1 && Math.abs(at.y - TRAYS[0]!.y) < 1e-4 && at.z > -2.2 && at.z < -1);
    const under = floor.filter(({ at }) => at.x > -7 && at.x < 1);
    const beside = floor.filter(({ at }) => at.x > 2.8 && at.x < 4.2);
    const mean = (list: readonly { light: number }[]) => list.reduce((sum, item) => sum + item.light, 0) / list.length;
    expect(under.length * beside.length).toBeGreaterThan(0);
    expect(mean(under)).toBeLessThan(mean(beside) * 0.8);
  });

  it("are a few thousand triangles, and about half without their thin things", () => {
    const count = (plain: boolean) => interiorGeometry(plain).getIndex()!.count / 3;
    expect(count(false)).toBeLessThan(5200);
    expect(count(true)).toBeLessThan(count(false) * 0.6);
  });
});

describe("how it moves", () => {
  /** What a visitor may do to it, at any moment: one after another, faster than it can follow. */
  const restless = (seed: number, each: (mechanism: Mechanism, asked: CutawayState) => void) => {
    const random = seeded(seed);
    const mechanism = new Mechanism();
    const any = (): FloorId | null => TRAYS[Math.floor(random() * 6)]?.floor ?? null;
    let asked: CutawayState = OPEN;
    for (let turn = 0; turn < 160; turn += 1) {
      const what = random();
      asked = { ...asked, ...(what < 0.6 ? { preview: any() } : what < 0.75 ? { destination: any() } : { open: random() < 0.55 }) };
      for (let left = random() * (turn % 9 === 0 ? 1.4 : 0.22); left > 0; left -= FRAME) {
        mechanism.step(FRAME, asked);
        each(mechanism, asked);
      }
    }
  };
  const go = (mechanism: Mechanism, seconds: number, asked: CutawayState) => {
    for (let i = 0; i < Math.round(seconds / FRAME); i += 1) mechanism.step(FRAME, asked);
  };

  it("opens in about six tenths of a second, and a tray comes forward in under three", () => {
    const mechanism = new Mechanism();
    go(mechanism, 0.3, OPEN);
    expect(mechanism.front.value).toBeGreaterThan(0.7);
    expect(mechanism.front.value).toBeLessThan(0.95);
    go(mechanism, 0.3, OPEN);
    expect(mechanism.front.value).toBeGreaterThan(0.985);
    go(mechanism, 1, OPEN);
    expect(mechanism.front.value).toBe(1);
    expect(mechanism.still).toBe(true);
    const lab = { ...OPEN, preview: "lab" } as const;
    go(mechanism, 0.1, lab);
    expect(mechanism.out[3]!.value).toBeLessThan(0.8);
    go(mechanism, 0.2, lab);
    expect(mechanism.out[3]!.value).toBeGreaterThan(0.98);
    expect(TIMING.tray).toBeGreaterThanOrEqual(0.2);
    expect(TIMING.tray).toBeLessThanOrEqual(0.3);
  });

  it("brings forward the floor looked at or, with none, the one decided on; and none while it is shut", () => {
    const mechanism = new Mechanism();
    const forward = () => TRAYS.filter((_, i) => mechanism.out[i]!.value > 0.99).map(({ floor }) => floor);
    go(mechanism, 1, { ...OPEN, destination: "projects" });
    go(mechanism, 1, { ...OPEN, destination: "projects" });
    expect(forward()).toEqual(["projects"]);
    go(mechanism, 1, { ...OPEN, destination: "projects", preview: "media" });
    expect(forward()).toEqual(["media"]);
    // What was decided on is still marked on its own edge, and on no other.
    expect(mechanism.chosen.map(({ value }) => value)).toEqual([1, 0, 0, 0, 0]);
    expect(mechanism.looked.map(({ value }) => value)).toEqual([0, 1, 0, 0, 0]);
    go(mechanism, 1, { ...OPEN, destination: "projects" });
    expect(forward()).toEqual(["projects"]);
    go(mechanism, 2, { ...SHUT, destination: "projects", preview: "media" });
    expect(forward()).toEqual([]);
    expect(mechanism.front.value).toBe(0);
  });

  it("follows a change of mind from where it is: first, fourth, second, and no floor comes back late", () => {
    const mechanism = new Mechanism();
    go(mechanism, 1.5, OPEN);
    go(mechanism, 0.1, { ...OPEN, preview: "projects" });
    const first = mechanism.out[0]!.value;
    expect(first).toBeGreaterThan(0.3);
    go(mechanism, 0.08, { ...OPEN, preview: "lab" });
    const fourth = mechanism.out[3]!.value;
    expect(fourth).toBeGreaterThan(0.1);
    // The first goes back from where it had got to; it does not go on to its end before.
    let last = mechanism.out[0]!.value;
    for (let i = 0; i < 60; i += 1) {
      mechanism.step(FRAME, { ...OPEN, preview: "media" });
      expect(mechanism.out[0]!.value).toBeLessThanOrEqual(last + 1e-9);
      last = mechanism.out[0]!.value;
    }
    expect(mechanism.out.map(({ value }) => value)).toEqual([0, 1, 0, 0, 0]);
    // However long it is left alone.
    go(mechanism, 5, { ...OPEN, preview: "media" });
    expect(mechanism.out.map(({ value }) => value)).toEqual([0, 1, 0, 0, 0]);
  });

  it("never has two trays forward, whatever is asked and whenever", () => {
    for (const seed of [11, 402, 7331]) {
      restless(seed, ({ out }) => {
        const values = out.map(({ value }) => value);
        expect(Math.min(...values)).toBeGreaterThanOrEqual(-1e-9);
        // All they have come forward, together, is never more than one of them does.
        expect(values.reduce((sum, value) => sum + value, 0)).toBeLessThanOrEqual(1 + 2e-3);
        expect(values.filter((value) => value > 0.502).length).toBeLessThanOrEqual(1);
      });
    }
  });

  it("never lets the front and a tray through one another", () => {
    let near = 0;
    for (const seed of [5, 88, 1234]) {
      restless(seed, ({ front, out }) => {
        TRAYS.forEach((tray, i) => {
          if (CUT.front + CUT.advance * out[i]!.value <= SHUTTER.back) return;
          near += 1;
          // As far out as where the front goes: the peak of the front is under it.
          expect(HQ.arch.innerApexY - SHUTTER.drop * front.value, `${tray.floor}`).toBeLessThan(tray.y - CUT.slab);
        });
      });
    }
    expect(near).toBeGreaterThan(500);
    TRAYS.forEach((tray) => expect(clearOf(tray)).toBeLessThan(0.9));
    expect(BEHIND).toBeGreaterThan(0.4);
    expect(CUT.front + CUT.advance * BEHIND).toBeLessThan(SHUTTER.back);
  });

  it("is never cut: from one frame to the next everything goes on from where it was, no faster than it can go", () => {
    let last: number[] | null = null;
    restless(97, ({ front, out }) => {
      const now = [front.value, ...out.map(({ value }) => value)];
      // The fastest a thing on its way from rest to rest is: its rate over e.
      if (last) now.forEach((value, i) => expect(Math.abs(value - last![i]!), `${i}`).toBeLessThan(((6.64 / (i === 0 ? TIMING.front : TIMING.tray)) * FRAME * 1.05) / Math.E + 1e-3));
      last = now;
    });
    // Shut again half way: it turns round where it is, without a jolt.
    const mechanism = new Mechanism();
    go(mechanism, 0.15, OPEN);
    const before = mechanism.front.value;
    const steps: number[] = [];
    for (let i = 0, at = before; i < 80; i += 1) {
      mechanism.step(FRAME, SHUT);
      steps.push(mechanism.front.value - at);
      at = mechanism.front.value;
    }
    // Still going down for an instant, as a thing with weight does; then up, and there.
    expect(steps[0]!).toBeGreaterThan(0);
    steps.slice(1).forEach((step, i) => expect(Math.abs(step - steps[i]!)).toBeLessThan(0.05));
    expect(mechanism.front.value).toBe(0);
  });

  it("is the same on a slow device as on a fast one, and arrives after a frame that took seconds", () => {
    const after = (frame: number, seconds: number) => {
      const mechanism = new Mechanism();
      const asked = { ...OPEN, preview: "sketches" } as const;
      for (let t = 0; t < seconds - 1e-6; t += frame) mechanism.step(frame, asked);
      return [mechanism.front.value, mechanism.out[2]!.value];
    };
    const [fast, slow] = [after(1 / 120, 0.4), after(1 / 20, 0.4)];
    fast.forEach((value, i) => expect(slow[i]!).toBeCloseTo(value, 1));
    expect(after(8, 8)).toEqual([1, 1]);
    const eased = new Eased(0.6);
    eased.step(1000, 1);
    expect(eased.value).toBe(1);
  });

  it("does not travel for somebody who asked for less movement: everything is where it goes, at once", () => {
    const mechanism = new Mechanism();
    mechanism.step(FRAME, { ...OPEN, preview: "office", destination: "lab", calm: true });
    expect(mechanism.front.value).toBe(1);
    expect(mechanism.out.map(({ value }) => value)).toEqual([0, 0, 0, 0, 1]);
    expect(mechanism.chosen.map(({ value }) => value)).toEqual([0, 0, 0, 1, 0]);
    expect(mechanism.still).toBe(true);
    // From the middle of a movement too.
    go(mechanism, 0.1, SHUT);
    expect(mechanism.still).toBe(false);
    mechanism.step(FRAME, { ...SHUT, calm: true });
    expect([mechanism.front.value, ...mechanism.out.map(({ value }) => value)]).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe("the five keys", () => {
  it("lie on the chamfer, one a floor from the left: clear of one another, of its edges and of its words", () => {
    expect(KEYS.count).toBe(TRAYS.length);
    const middle = (index: number) => (keyPlace(index).along0 + keyPlace(index).along1) / 2;
    for (let i = 0; i < KEYS.count; i += 1) {
      const { along0, along1, up0, up1 } = keyPlace(i);
      expect(along0 - SOCKET).toBeGreaterThan(KEYS.words + 0.05);
      expect(along1 + SOCKET).toBeLessThan(STRIP.length - 0.05);
      expect(up0 - SOCKET).toBeGreaterThan(0.03);
      expect(up1 + SOCKET).toBeLessThan(STRIP.width - 0.03);
      if (i > 0) expect(along0 - SOCKET).toBeGreaterThan(keyPlace(i - 1).along1 + SOCKET + 0.03);
      expect(middle(i)).toBeGreaterThan(i > 0 ? middle(i - 1) : 0);
      // On the right of whoever reads it: into the room's -z.
      const face = keyFace(i);
      expect(face[0]![2]).toBeGreaterThan(face[1]![2]);
      expect(face[3]![1]).toBeGreaterThan(face[0]![1]);
    }
    // All of it is on the slope, as thick as the plan has it: nothing hangs over the front of the pedestal.
    const at = keysGeometry().getAttribute("position");
    const out = [Math.sin(STRIP.tilt), Math.cos(STRIP.tilt)] as const;
    for (let i = 0; i < at.count; i += 1) {
      const off = (at.getX(i) - STRIP.front) * out[0] + (at.getY(i) - STRIP.low) * out[1];
      expect(off).toBeLessThan(KEYS.thick + 1e-6);
      expect(off).toBeGreaterThan(-0.005);
      expect(at.getX(i)).toBeLessThan(MODEL.x1);
      expect(at.getZ(i)).toBeGreaterThan(STRIP.z0);
      expect(at.getZ(i)).toBeLessThan(STRIP.z1);
    }
  });

  it("stay over the wedge they are let into, pushed in as they may be", () => {
    // The wedge of the strip (fittings.ts) is a little bigger than the strip all round: near its foot it stands a few millimetres over it.
    const margin = 0.018;
    const slope = (STRIP.high + margin * 0.6 - STRIP.low) / (STRIP.front - STRIP.back + margin * 2);
    for (let i = 0; i < KEYS.count; i += 1) {
      for (const [x, y] of keyFace(i)) {
        const wedge = STRIP.low + (STRIP.front + margin - x) * slope;
        expect((y - wedge) * Math.cos(Math.atan(slope))).toBeGreaterThan(TRAVEL + 0.002);
      }
    }
  });
});

describe("the miniature, opened", () => {
  it("draws nothing of what is inside it while it is shut, and does nothing at all while nothing is asked", () => {
    const miniature = new Miniature(fonts, false);
    const [front, section] = [mesh(miniature, "Lobby:front"), mesh(miniature, "Lobby:section")];
    // Once, with everything else, behind its front: then never until it is opened.
    expect(section.visible).toBe(true);
    draw(miniature);
    miniature.update(FRAME, SHUT);
    expect(section.visible).toBe(false);
    expect(front.visible).toBe(true);
    expect(front.position.y).toBeCloseTo(0, 9);
    front.matrixWorldNeedsUpdate = false;
    run(miniature, 1, SHUT);
    expect(front.matrixWorldNeedsUpdate).toBe(false);
    expect(miniature.report).toBe("0.00::0.00:");

    miniature.update(FRAME, OPEN);
    expect(section.visible).toBe(true);
    run(miniature, 2, OPEN);
    expect(miniature.openness).toBe(1);
    // Out of sight, the front is not drawn either.
    expect(front.visible).toBe(false);
    front.matrixWorldNeedsUpdate = false;
    run(miniature, 1, { ...OPEN });
    expect(front.matrixWorldNeedsUpdate).toBe(false);

    run(miniature, 2, SHUT);
    expect(section.visible).toBe(false);
    expect(front.visible).toBe(true);
    expect(miniature.openness).toBe(0);
    miniature.dispose();
  });

  it("takes what is asked even from somebody who writes on the same page every frame", () => {
    const miniature = new Miniature(fonts, true);
    const page = { ...SHUT } as { -readonly [K in keyof CutawayState]: CutawayState[K] };
    draw(miniature);
    run(miniature, 0.5, page);
    page.open = true;
    page.preview = "media";
    run(miniature, 2, page);
    expect(miniature.report).toBe("1.00:media:1.00:");
    page.destination = "projects";
    page.preview = null;
    run(miniature, 1, page);
    expect(miniature.report).toBe("1.00:projects:1.00:projects");
    miniature.dispose();
  });

  it("says where a tray is, for whoever lays something over it: its corners move with it", () => {
    const miniature = new Miniature(fonts, false);
    run(miniature, 2, OPEN);
    const geometry = mesh(miniature, "Lobby:section").geometry;
    const into = Array.from({ length: 8 }, () => new Vector3());
    const check = (out: (floor: FloorId) => number) => {
      for (const tray of TRAYS) {
        const corners = miniature.corners(tray.floor, into);
        expect(corners).toBe(into);
        trayInRoom(tray, out(tray.floor)).forEach((at, i) => expect(corners[i]!.distanceTo(new Vector3(...at))).toBeLessThan(1e-9));
        // All of the tray is between them.
        const [low, high] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)];
        for (const corner of corners) {
          low.min(corner);
          high.max(corner);
        }
        for (const { at, part } of cornersOf(geometry)) {
          if (part !== tray.index + 1) continue;
          const [x, y, z] = inMiniature([at.x, at.y, at.z + out(tray.floor)]);
          expect(x).toBeGreaterThan(low.x - 1e-6);
          expect(x).toBeLessThan(high.x + 1e-6);
          expect(y).toBeGreaterThan(low.y - 1e-6);
          expect(y).toBeLessThan(high.y + 1e-6);
          expect(z).toBeGreaterThan(low.z - 1e-6);
          expect(z).toBeLessThan(high.z + 1e-6);
        }
      }
    };
    check(() => 0);
    run(miniature, 1, { ...OPEN, preview: "lab" });
    check((floor) => (floor === "lab" ? CUT.advance : 0));
    // An empty list is filled.
    expect(miniature.corners("lab", [])).toHaveLength(8);

    // In the picture one stops at: the first four are its open side, from its lower left round; and the five do not cover one another.
    run(miniature, 1, OPEN);
    const camera = new PerspectiveCamera(40, 1.6, 0.1, 100);
    const view = miniatureView(1.6);
    camera.position.set(...view.position);
    camera.lookAt(...view.target);
    camera.updateMatrixWorld();
    let under = -Infinity;
    for (const { floor } of TRAYS) {
      const [a, b, c, d] = miniature.corners(floor, into).slice(0, 4).map((corner) => corner.clone().project(camera)) as [Vector3, Vector3, Vector3, Vector3];
      expect(a.x).toBeLessThan(b.x);
      expect(d.x).toBeLessThan(c.x);
      expect(d.y).toBeGreaterThan(a.y);
      expect(c.y).toBeGreaterThan(b.y);
      expect(a.y).toBeGreaterThan(under);
      under = d.y;
    }
    miniature.dispose();
  });

  it("lights the tray that is forward and its key, and marks the floor decided on wherever one looks", () => {
    const miniature = new Miniature(fonts, false);
    run(miniature, 2, { ...OPEN, preview: "media", destination: "office" });
    const parts = (mesh(miniature, "Lobby:section").material as ShaderMaterial).uniforms.uPart!.value as Vector4[];
    expect(parts).toHaveLength(6);
    // What stands still never moves.
    expect(parts[0]!.x).toBe(0);
    expect(parts[2]!.toArray()[0]).toBeCloseTo(CUT.advance, 6);
    expect(parts[2]!.y).toBeGreaterThan(1);
    for (const i of [1, 3, 4, 5]) {
      expect(parts[i]!.x).toBe(0);
      expect(parts[i]!.y).toBeLessThan(0.8);
    }
    expect(parts.map(({ z }) => z)).toEqual([0, 0, 1, 0, 0, 0]);
    expect(parts.map(({ w }) => w)).toEqual([0, 0, 0, 0, 0, 1]);
    const keys = (mesh(miniature, "Lobby:keys").material as ShaderMaterial).uniforms;
    expect((keys.uKey!.value as Vector4[]).map((key) => key.toArray().slice(0, 3))).toEqual([[0, 0, 0], [1, 1, 0], [0, 0, 0], [0, 0, 0], [0, 0, 1]]);
    expect(keys.uNear!.value).toBe(1);
    // Whoever has it open is at it, however near they stand; away from it they go out, all but the one that says where the visitor is going.
    run(miniature, 1, { ...OPEN, near: false });
    expect(keys.uNear!.value).toBe(1);
    run(miniature, 2, { ...SHUT, destination: "office" });
    expect(keys.uNear!.value).toBe(0);
    expect((keys.uKey!.value as Vector4[])[4]!.z).toBe(1);
    miniature.dispose();
  });

  it("is a few draws and a few thousand triangles, open; and less than half of them on a small device", () => {
    for (const [plain, most] of [[false, 6000], [true, 2600]] as const) {
      const miniature = new Miniature(fonts, plain);
      const drawn = () => {
        let count = 0;
        miniature.root.traverse((object) => (count += object instanceof Mesh && object.visible ? 1 : 0));
        return count;
      };
      draw(miniature);
      run(miniature, 0.1, SHUT);
      expect(drawn()).toBe(3);
      run(miniature, 0.1, OPEN);
      expect(drawn()).toBe(4);
      run(miniature, 2, OPEN);
      expect(drawn()).toBe(3);
      expect(miniature.triangles).toBeLessThan(most);
      miniature.dispose();
    }
  });

  it("gives back everything it made", () => {
    canvases.length = 0;
    const miniature = new Miniature(fonts, false);
    const [made, freed] = [new Set<object>(), new Set<object>()];
    const keep = (thing: { addEventListener: (type: "dispose", listener: () => void) => void }) => {
      made.add(thing);
      thing.addEventListener("dispose", () => freed.add(thing));
    };
    miniature.root.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      keep(object.geometry as BufferGeometry);
      const material = object.material as Material & { emissiveMap?: Texture; uniforms?: Record<string, { value: unknown }> };
      keep(material);
      if (material.emissiveMap) keep(material.emissiveMap);
      for (const { value } of Object.values(material.uniforms ?? {})) if (value instanceof Texture) keep(value);
    });
    // Four meshes, three materials (the front is of the shell's), and as many pictures as canvases were painted.
    expect(made.size).toBe(4 + 3 + canvases.length);
    expect(canvases).toHaveLength(2);
    miniature.dispose();
    expect(freed).toEqual(made);
    expect(miniature.root.children).toHaveLength(0);
  });
});

describe("what stands on the trays", () => {
  it("keeps clear of the arch as it leans in: nothing is asked of a tray it has no room for", () => {
    for (const tray of TRAYS) {
      const [left, right] = endsAt(tray, tray.tall);
      expect(right - left, tray.floor).toBeGreaterThan(tray.index === 4 ? 1.5 : 4);
      expect(tray.y + tray.tall).toBeLessThan(tray.index === 4 ? HQ.arch.innerApexY : tray.y + CUT.storey - CUT.slab);
    }
  });

  it("is in the picture: seen from where one stops, the arch hides none of the five scenes", () => {
    // The left slab of the arch stands before what is behind it: from the visitor's side, the first metre or so of every tray.
    const view = miniatureView(1.6);
    const eye: Vec3 = [-(view.position[2] - MODEL.origin.z) / MODEL.unit, (view.position[1] - MODEL.ground) / MODEL.unit, (view.position[0] - MODEL.origin.x) / MODEL.unit];
    const corners = cornersOf(interiorGeometry(true));
    TRAYS.forEach((tray, i) => {
      // On a small device there is the scene and nothing else: all but the tray itself, which reaches both ends.
      const scene = corners.filter(({ part, at }) => part === i + 1 && at.y > tray.y + 0.3);
      const hidden = scene.filter(({ at }) => {
        const t = (HQ.arch.frontZ - at.z) / (eye[2] - at.z);
        const [x, y] = [at.x + (eye[0] - at.x) * t, at.y + (eye[1] - at.y) * t];
        return x < openingAt(y)[0];
      });
      expect(hidden.length / scene.length, tray.floor).toBeLessThan(0.12);
    });
  });
});
