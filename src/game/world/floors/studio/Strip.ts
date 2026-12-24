import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type BufferGeometry, type CanvasTexture, type Texture } from "three";
import type { Walk } from "@/data/portfolio";
import { timecode } from "@/game/world/floors/Cinema";
import { INK, label, paintedTexture, track, type Fonts } from "@/game/world/text";
import { flat, frameUv, quads, traceColumns, type Corner, type Quad } from "./frames";
import { pointAt, STRIP, timeOf } from "./plan";

/**
 * The strip on the floor: a timeline to walk on, from the way in to the foot of the screen. As one
 * walks it: on the left the seconds, then the excerpt's trace — how loud the film is, or, for one
 * with no sound, how much its picture moves —, on the right its frames, the right way up for whoever
 * goes towards the screen; a pale line across it at each hard cut; and across all of it the line of
 * the one colour that says where one is. Level with the floor: nothing of it stops a body.
 */
const LAY = {
  /** Over the floor: the strip's ground, then what is written on it, then the line. */
  ground: 0.003,
  marks: 0.005,
  line: 0.009,
  /** From its left edge (metres): the seconds' marks, the trace's middle and how far it reaches, the frames. */
  ticks: { from: 0.06, short: 0.09, long: 0.2 },
  words: { from: 0.3, size: 0.11 },
  trace: { middle: 0.62, reach: 0.17 },
  frames: { from: 0.86, to: 1.84, upright: 0.62, gap: 0.12 },
} as const;

/** How bright its frames are: at rest, and with somebody going through it. */
const BRIGHT = { rest: 0.62, lit: 1 } as const;

/** Where a place of the strip is in the world: `s` metres along it, `t` across it from its left edge. */
const spot = (s: number, t: number, y: number): Corner => [STRIP.a.x - s, y, STRIP.a.z + STRIP.half - t];
const LENGTH = STRIP.a.x - STRIP.b.x;

/** A rectangle of it, the right way up for whoever walks towards the screen. */
const rect = (s0: number, s1: number, t0: number, t1: number, y: number, uv?: Quad["uv"]): Quad => ({ at: [spot(s0, t0, y), spot(s0, t1, y), spot(s1, t1, y), spot(s1, t0, y)], uv });

/** The frames that fit along it, and which of the sheet's each shows. */
export function stripFrames(walk: Pick<Walk, "frames">, wide: boolean): { s0: number; s1: number; t0: number; t1: number; frame: number }[] {
  const { from, to, upright, gap } = LAY.frames;
  const across = wide ? to - from : upright;
  const tall = wide ? (across * 9) / 16 : (across * 16) / 9;
  const count = Math.max(1, Math.floor(LENGTH / (tall + gap)));
  const pitch = LENGTH / count;
  const t0 = from + (to - from - across) / 2;
  return Array.from({ length: count }, (_, index) => {
    const middle = pitch * (index + 0.5);
    return { s0: middle - tall / 2, s1: middle + tall / 2, t0, t1: t0 + across, frame: Math.min(walk.frames - 1, Math.floor(((index + 0.5) / count) * walk.frames)) };
  });
}

export class Strip {
  readonly root = new Group();
  private readonly level: number;
  private readonly frames: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly trace: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly marks: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly cuts: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly words: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly line = new Group();
  private readonly halo: MeshBasicMaterial;
  private readonly owned: { dispose(): void }[] = [];
  private lit = 0;

  constructor(
    level: number,
    private readonly fonts: Fonts,
  ) {
    this.level = level;
    this.root.name = "Strip";
    const layer = (name: string, material: MeshBasicMaterial, order: number) => {
      const mesh = new Mesh(quads([]), material);
      mesh.name = `Strip:${name}`;
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.owned.push(material);
      return mesh;
    };
    const ground = layer("ground", flat("#070606", 0), 1);
    ground.geometry.dispose();
    ground.geometry = quads([rect(-STRIP.lead, LENGTH + 0.95, 0.02, 2 * STRIP.half - 0.02, level + LAY.ground)]);
    this.owned.push(ground.geometry);
    this.frames = layer("frames", flat("#ffffff", 1), 2);
    this.trace = layer("trace", flat(INK.signal, 1), 2);
    this.marks = layer("marks", flat("#8d877e", 1), 2);
    this.words = layer("words", flat("#ffffff", 1), 2);
    this.cuts = layer("cuts", flat(INK.paper, 2), 3);
    // The line: a bar across the strip, a handle on it, and the glow it throws on the floor.
    const glow = paintedTexture(64, 16, (ctx, w, h) => {
      const across = ctx.createLinearGradient(0, 0, w, 0);
      across.addColorStop(0, "rgba(255,79,0,0)");
      across.addColorStop(0.5, "rgba(255,79,0,0.85)");
      across.addColorStop(1, "rgba(255,79,0,0)");
      ctx.fillStyle = across;
      ctx.fillRect(0, 0, w, h);
    });
    this.halo = flat("#ffffff", 2, glow);
    this.halo.blending = AdditiveBlending;
    const bar = flat(INK.signal, 3);
    const lay = (width: number, length: number, material: MeshBasicMaterial, order: number, y: number, z = 0) => {
      const geometry = new PlaneGeometry(width, length);
      const mesh = new Mesh(geometry, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, y, z);
      mesh.renderOrder = order;
      this.line.add(mesh);
      this.owned.push(geometry);
    };
    lay(0.9, 2 * STRIP.half + 0.1, this.halo, 3, 0);
    lay(0.045, 2 * STRIP.half + 0.1, bar, 4, 0.002);
    lay(0.13, 0.26, bar, 4, 0.003, STRIP.half - LAY.trace.middle);
    this.owned.push(glow, this.halo, bar);
    this.line.name = "Strip:line";
    this.root.add(this.line);
    this.at(0);
  }

  /** Lays a film's excerpt along it. `sheet` is its frames (whoever fetched it lets it go); null leaves the frames out. */
  carry(walk: Walk, wide: boolean, sheet: Texture | null): void {
    const y = this.level + LAY.marks;
    const change = (mesh: Mesh<BufferGeometry, MeshBasicMaterial>, list: readonly Quad[]) => {
      mesh.geometry.dispose();
      mesh.geometry = quads(list);
    };
    change(this.frames, sheet ? stripFrames(walk, wide).map((frame) => rect(frame.s0, frame.s1, frame.t0, frame.t1, y, frameUv(walk, frame.frame))) : []);
    this.frames.material.map = sheet;
    this.frames.material.needsUpdate = true;
    // The trace, both ways of its line; under it a hair, so that silence is a line and not a gap.
    const step = LENGTH / walk.trace.length;
    const { middle, reach } = LAY.trace;
    change(this.trace, [
      rect(0, LENGTH, middle - 0.006, middle + 0.006, y),
      ...traceColumns(walk.trace).filter((column) => column.reach > 0.02).map(({ along, reach: level }) => rect(along * LENGTH - step * 0.36, along * LENGTH + step * 0.36, middle - level * reach, middle + level * reach, y)),
    ]);
    // The seconds: a short mark for each, a long one every five, and at those the time.
    const seconds = walk.to - walk.from;
    const marks: Quad[] = [];
    const times: number[] = [];
    for (let second = 0; second <= seconds; second += 1) {
      const five = second % 5 === 0;
      const s = (second / seconds) * LENGTH;
      marks.push(rect(s - 0.008, s + 0.008, LAY.ticks.from, LAY.ticks.from + (five ? LAY.ticks.long : LAY.ticks.short), y));
      if (five) times.push(second);
      if (second < seconds) marks.push(rect(s + LENGTH / seconds / 2 - 0.005, s + LENGTH / seconds / 2 + 0.005, LAY.ticks.from, LAY.ticks.from + 0.05, y));
    }
    change(this.marks, marks);
    this.write(walk, times, y);
    change(
      this.cuts,
      walk.cuts.map((cut) => {
        const s = ((cut - walk.from) / seconds) * LENGTH;
        return rect(s - 0.011, s + 0.011, LAY.trace.middle + LAY.trace.reach + 0.03, LAY.frames.to, y + 0.001);
      }),
    );
  }

  /** The times, painted on one picture, a row each. */
  private write(walk: Walk, times: readonly number[], y: number): void {
    const { size, from } = LAY.words;
    const high = size * 1.5;
    const wide = size * 3.1;
    const px = 400;
    const texture: CanvasTexture = paintedTexture(Math.round(wide * px), Math.round(high * px) * times.length, (ctx, w, h) => {
      const row = h / times.length;
      ctx.fillStyle = "#b0aaa0";
      ctx.font = label(Math.round(size * px), this.fonts);
      track(ctx, 1);
      times.forEach((second, index) => ctx.fillText(timecode(timeOf(walk, second / (walk.to - walk.from))), 2, row * (index + 0.76), w - 4));
    });
    this.words.material.map?.dispose();
    this.words.material.map = texture;
    this.words.material.needsUpdate = true;
    this.words.geometry.dispose();
    this.words.geometry = quads(
      times.map((second, index) => {
        // Beside its mark, on the way past it; the last one before it, clear of the strip's end.
        const s = (second / (walk.to - walk.from)) * LENGTH;
        const s0 = index === times.length - 1 ? s - high - 0.04 : s + 0.04;
        return rect(s0, s0 + high, from - 0.22, from - 0.22 + wide, y, { u: 0, v: 1 - (index + 1) / times.length, w: 1, h: 1 / times.length });
      }),
    );
  }

  /** The line stands at `progress` along it. */
  at(progress: number): void {
    const { x, z } = pointAt(progress);
    this.line.position.set(x, this.level + LAY.line, z);
  }

  /** One frame: how lit it is (somebody going through it, or the film playing), and how lit the room is. */
  update(delta: number, live: boolean, room: number, still: boolean): void {
    const wanted = live ? 1 : 0;
    this.lit = still ? wanted : this.lit + (wanted - this.lit) * Math.min(1, delta * 5);
    const bright = (BRIGHT.rest + (BRIGHT.lit - BRIGHT.rest) * this.lit) * (0.55 + 0.45 * room);
    this.frames.material.color.setScalar(bright);
    this.words.material.color.setScalar(bright);
    this.halo.opacity = 0.35 + 0.65 * this.lit;
  }

  /** What the mirror of the floor leaves out: it lies in it. */
  get unmirrored(): Group[] {
    return [this.root];
  }

  dispose(): void {
    for (const mesh of [this.frames, this.trace, this.marks, this.cuts, this.words]) mesh.geometry.dispose();
    this.words.material.map?.dispose();
    for (const thing of this.owned) thing.dispose();
    this.root.clear();
  }
}
