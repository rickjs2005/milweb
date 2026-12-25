import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from "three";
import type { Vec3 } from "@/game/world/layout";
import { INK } from "@/game/world/text";

/**
 * What the cutaway is made of, and how it is lit: plain faces, each corner with the light that comes to it worked out
 * once, as it is built. There is no lamp in the scene for it. Each storey has a line of warm light under the tray over
 * it, a dimmer one towards the back, and what comes in from the room; a few rays from every corner say how much of each
 * is hidden by what stands there. So things have a lit side and a dark one and a soft shadow, for nothing a frame.
 */

/** The two colours things are lit in here: the house's own, for what is decided on, and the ivory of its lines of light, for what is looked at. */
export const SIGNAL = new Color(INK.signal);
export const IVORY = new Color("#ffe9c6");

/** What a face is made of: its colour by white light; or, for what shines, the light it gives whatever falls on it. */
export interface Tone {
  readonly colour: Vec3;
  readonly glow: number;
}
const tone = (hex: string, glow = 0): Tone => {
  const { r, g, b } = new Color(hex);
  return { colour: [r, g, b], glow };
};
export const TONE = {
  floor: tone("#9c8a72"),
  wall: tone("#8a745c"),
  stone: tone("#4a433c"),
  ivory: tone("#f4ebda"),
  paper: tone("#fffaf0"),
  sand: tone("#c9b494"),
  bronze: tone("#8d7759"),
  graphite: tone("#2c2927"),
  ink: tone("#191715"),
  copper: tone("#d98753"),
  leaf: tone("#7c8a50"),
  /** What shines: a screen, the ends of one, and what is on them. */
  screen: tone("#ffeccf", 1.05),
  shaded: tone("#d6bb93", 0.5),
  shown: tone("#b08c5e", 0.72),
  shownDark: tone("#2b2622", 0.8),
} as const;

/** How the shader takes a face: as it was lit here; the front edge of a tray, which is lit as the floor is chosen; or of the colour of the house. */
export const KIND = { lit: 0, edge: 1, accent: 2 } as const;
export type Kind = (typeof KIND)[keyof typeof KIND];

/** Something that stands in the way of the light: a block. */
export interface Caster {
  readonly low: Vec3;
  readonly high: Vec3;
}

const AT = new Vector3();
/** A face no longer than this has the same light all over (metres): it is asked for once. */
const SMALL = 0.7;

/** Faces gathered into one part of the model. Heights are over the floor it is built on. */
export class Kit {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly tones: Tone[] = [];
  readonly kinds: Kind[] = [];
  readonly index: number[] = [];
  readonly casters: Caster[] = [];
  /** Where each stretch of corners begins that is lit as one: those of a small face together, any other by itself. */
  readonly lots: number[] = [];
  private place: Matrix4 | null = null;

  /** Everything `build` makes, turned about the vertical by `angle` and set down at a point: it is made round the origin. */
  put(x: number, y: number, z: number, angle: number, build: () => void): void {
    const outer = this.place;
    const place = new Matrix4().makeRotationY(angle).setPosition(x, y, z);
    this.place = outer ? outer.clone().multiply(place) : place;
    build();
    this.place = outer;
  }

  private moved(point: Vec3): Vec3 {
    return this.place ? (AT.set(...point).applyMatrix4(this.place).toArray() as [number, number, number]) : point;
  }

  /** A flat face by its corners, counter-clockwise as seen from where it is looked at. */
  face(corners: readonly Vec3[], of: Tone, kind: Kind = KIND.lit): void {
    const placed = corners.map((corner) => this.moved(corner));
    const [a, b, c] = placed as [Vec3, Vec3, Vec3];
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
    const long = Math.hypot(...n) || 1;
    const first = this.tones.length;
    const small = placed.every((corner) => Math.hypot(corner[0] - a[0], corner[1] - a[1], corner[2] - a[2]) < SMALL);
    for (const corner of placed) {
      if (!small || corner === a) this.lots.push(this.tones.length);
      this.position.push(...corner);
      this.normal.push(n[0] / long, n[1] / long, n[2] / long);
      this.tones.push(of);
      this.kinds.push(kind);
    }
    for (let i = 1; i + 1 < placed.length; i += 1) this.index.push(first, first + i, first + i + 1);
  }

  /** A floor as squares between lines, its corners shared: the light is worked out at every crossing. */
  grid(xs: readonly number[], zs: readonly number[], of: Tone): void {
    const first = this.tones.length;
    for (const z of zs) {
      for (const x of xs) {
        this.lots.push(this.tones.length);
        this.position.push(x, 0, z);
        this.normal.push(0, 1, 0);
        this.tones.push(of);
        this.kinds.push(KIND.lit);
      }
    }
    for (let j = 0; j + 1 < zs.length; j += 1) {
      for (let i = 0; i + 1 < xs.length; i += 1) {
        const at = first + j * xs.length + i;
        const next = at + xs.length;
        this.index.push(next, next + 1, at + 1, next, at + 1, at);
      }
    }
  }

  /** Something in the way of the light, without a face of its own. */
  cast(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    const corners = [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => this.moved([x, y, z]))));
    const along = (axis: 0 | 1 | 2) => corners.map((corner) => corner[axis]);
    this.casters.push({
      low: [Math.min(...along(0)), Math.min(...along(1)), Math.min(...along(2))],
      high: [Math.max(...along(0)), Math.max(...along(1)), Math.max(...along(2))],
    });
  }

  /**
   * A block. Nobody sees what faces the ground or the wall behind: it has no such faces. `top` is what it has on top,
   * when that is something else; `cast` whether it is big enough to throw a shadow.
   */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, of: Tone, { top = of, cast = true, kind = KIND.lit }: { readonly top?: Tone; readonly cast?: boolean; readonly kind?: Kind } = {}): void {
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], of, kind);
    this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], of, kind);
    this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], of, kind);
    this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], top, kind);
    if (cast) this.cast(x0, x1, y0, y1, z0, z1);
  }
}

/** Something flat to draw on: from its lower left corner, along its foot and up it. What is laid on it is a hair off it. */
export class Sheet {
  constructor(
    private readonly kit: Kit,
    private readonly corner: Vec3,
    private readonly right: Vec3,
    private readonly up: Vec3,
    readonly width: number,
    readonly height: number,
  ) {}

  private at(x: number, y: number, off: number): Vec3 {
    const { corner: c, right: r, up: u } = this;
    const n = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]] as const;
    return [c[0] + r[0] * x + u[0] * y + n[0] * off, c[1] + r[1] * x + u[1] * y + n[1] * off, c[2] + r[2] * x + u[2] * y + n[2] * off];
  }

  /** A rectangle of it, by its sides, in metres from the lower left corner. */
  block(x0: number, x1: number, y0: number, y1: number, of: Tone, kind: Kind = KIND.lit, off = 0.02): this {
    this.kit.face([this.at(x0, y0, off), this.at(x1, y0, off), this.at(x1, y1, off), this.at(x0, y1, off)], of, kind);
    return this;
  }

  /** Any shape of it, counter-clockwise. */
  shape(points: readonly (readonly [number, number])[], of: Tone, kind: Kind = KIND.lit, off = 0.02): this {
    this.kit.face(points.map(([x, y]) => this.at(x, y, off)), of, kind);
    return this;
  }
}

/* ------------------------------------------------------------------ the light */

/** The storey something stands in, its floor at nothing: what is over it, how far its lamps go to either end, and its open side. */
export interface Storey {
  readonly ceiling: number;
  readonly x0: number;
  readonly x1: number;
  readonly front: number;
  /** A lamp of its own, for what is under it: where it is and how strong. */
  readonly lamp?: { readonly at: Vec3; readonly strength: number };
}

/** The colour of the lamps, and of what comes off the walls and the floor: the shadows are brown, and never grey. */
const WARM: Vec3 = [1, 0.85, 0.65];
const DEEP: Vec3 = [1, 0.75, 0.52];
/** How far back from the open side the two lines of light are, and how strong. */
const LINES = [
  { back: 0.55, strength: 3 },
  { back: 5.2, strength: 0.95 },
] as const;
/** Where along a line its light is taken from, from straight over what it falls on (metres). */
const ALONG = [-2.3, -0.8, 0.8, 2.3] as const;

/** Ways out from a point, evenly round it, seven numbers to each: the way, one over it, and what comes from there when nothing is in it. */
const AROUND = Float64Array.from(
  Array.from({ length: 22 }, (_, i) => {
    const y = 1 - (2 * i + 1) / 22;
    const angle = i * Math.PI * (3 - Math.sqrt(5)) + 0.4;
    const [x, z] = [Math.cos(angle) * Math.sqrt(1 - y * y), Math.sin(angle) * Math.sqrt(1 - y * y)];
    // From the room, most; off the ceiling, some; off the floor, less; from the depth of the storey, least; and more from the left than from the right, as the lamp over the miniature is.
    return [x, y, z, 1 / x, 1 / y, 1 / z, 0.26 + 0.64 * Math.max(0, z) + 0.3 * Math.max(0, y) - 0.16 * Math.max(0, -z) - 0.24 * x];
  }).flat(),
);
/** Further off than this to either side, a thing keeps no light from a point (metres). */
const ROUND = 2.6;

/** The light of one storey, with what stands in it: asked for a point, and the way the face there looks. */
class Light {
  /** What stands there as so many numbers, six to a block: every point asks them a few dozen times. And where the blocks that are near the last one begin. */
  private readonly blocks: Float64Array;
  private readonly near: Uint16Array;
  private count = 0;
  /** What fell on the last point asked for: from everywhere about it, and from the lamps. */
  round = 0;
  lamps = 0;

  constructor(
    private readonly storey: Storey,
    casters: readonly Caster[],
  ) {
    this.blocks = Float64Array.from(casters.flatMap(({ low, high }) => [...low, ...high]));
    this.near = new Uint16Array(casters.length);
  }

  /** Whether something near is in the way from a point, before `far` times the way there; the way is given as one over it. */
  private hidden(x: number, y: number, z: number, ix: number, iy: number, iz: number, far: number): boolean {
    const { blocks, near, count } = this;
    for (let block = 0; block < count; block += 1) {
      const i = near[block]!;
      let a = (blocks[i]! - x) * ix;
      let b = (blocks[i + 3]! - x) * ix;
      let begins = a < b ? a : b;
      let ends = a < b ? b : a;
      if (begins < 0) begins = 0;
      if (ends > far) ends = far;
      if (ends <= begins) continue;
      a = (blocks[i + 2]! - z) * iz;
      b = (blocks[i + 5]! - z) * iz;
      if ((a < b ? a : b) > begins) begins = a < b ? a : b;
      if ((a < b ? b : a) < ends) ends = a < b ? b : a;
      if (ends <= begins) continue;
      a = (blocks[i + 1]! - y) * iy;
      b = (blocks[i + 4]! - y) * iy;
      if ((a < b ? a : b) > begins) begins = a < b ? a : b;
      if ((a < b ? b : a) < ends) ends = a < b ? b : a;
      if (ends > begins) return true;
    }
    return false;
  }

  private from(x: number, y: number, z: number, nx: number, ny: number, nz: number, lx: number, ly: number, lz: number, strength: number, reach: number): void {
    const dx = lx - x || 1e-6;
    const dy = ly - y || 1e-6;
    const dz = lz - z || 1e-6;
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const facing = (dx * nx + dy * ny + dz * nz) / far;
    if (facing <= 0) return;
    const comes = (strength * facing) / (1 + (far * far) / (reach * reach));
    if (comes > 0.006 && !this.hidden(x, y, z, 1 / dx, 1 / dy, 1 / dz, 1)) this.lamps += comes;
  }

  /** Works out what falls on a point. */
  at(px: number, py: number, pz: number, nx: number, ny: number, nz: number): void {
    const { storey, blocks, near } = this;
    // A little off the face, so that it is not in its own way.
    const x = px + nx * 0.03;
    const y = py + ny * 0.03;
    const z = pz + nz * 0.03;
    this.count = 0;
    for (let i = 0; i < blocks.length; i += 6) if (blocks[i]! < x + ROUND && blocks[i + 3]! > x - ROUND) near[this.count++] = i;
    let sum = 0;
    let whole = 0;
    for (let i = 0; i < AROUND.length; i += 7) {
      const facing = AROUND[i]! * nx + AROUND[i + 1]! * ny + AROUND[i + 2]! * nz;
      if (facing <= 0.02) continue;
      whole += facing;
      sum += facing * (this.hidden(x, y, z, AROUND[i + 3]!, AROUND[i + 4]!, AROUND[i + 5]!, ROUND) ? 0.07 : AROUND[i + 6]!);
    }
    this.round = sum / whole;
    this.lamps = 0;
    const top = storey.ceiling - 0.04;
    for (let line = 0; line < LINES.length; line += 1) {
      const { back, strength } = LINES[line]!;
      for (let i = 0; i < ALONG.length; i += 1) {
        const lx = Math.min(storey.x1 - 0.4, Math.max(storey.x0 + 0.4, x + ALONG[i]!));
        this.from(x, y, z, nx, ny, nz, lx, top, storey.front - back, strength / ALONG.length, 1.9);
      }
    }
    if (storey.lamp) this.from(x, y, z, nx, ny, nz, ...storey.lamp.at, storey.lamp.strength, 1.1);
  }
}

/** The most light a corner can be given: colours are kept as the root of their share of it, so that the dark ones keep their steps in eight bits. */
export const BRIGHTEST = 3;

/** The parts of the model as one geometry. In `lit`, each corner's colour with its light in it, and in its last byte which part it is of and how the shader takes it. */
export function litGeometry(parts: readonly { readonly kit: Kit; readonly part: number; readonly base: number; readonly storey: Storey; readonly casters?: readonly Caster[] }[]): BufferGeometry {
  const corners = parts.reduce((sum, { kit }) => sum + kit.tones.length, 0);
  const position = new Float32Array(corners * 3);
  const lit = new Uint8Array(corners * 4);
  const index: number[] = [];
  let first = 0;
  for (const { kit, part, base, storey, casters = kit.casters } of parts) {
    for (let i = 0; i < kit.position.length; i += 1) position[first * 3 + i] = kit.position[i]! + (i % 3 === 1 ? base : 0);
    for (const i of kit.index) index.push(first + i);
    const light = new Light(storey, casters);
    const { position: at, normal, lots } = kit;
    lots.forEach((from, lot) => {
      // The middle of a small face, or the corner itself.
      const to = lots[lot + 1] ?? kit.tones.length;
      let [x, y, z] = [0, 0, 0];
      for (let i = from; i < to; i += 1) {
        x += at[i * 3]! / (to - from);
        y += at[i * 3 + 1]! / (to - from);
        z += at[i * 3 + 2]! / (to - from);
      }
      light.at(x, y, z, normal[from * 3]!, normal[from * 3 + 1]!, normal[from * 3 + 2]!);
      for (let i = from; i < to; i += 1) {
        const { colour, glow } = kit.tones[i]!;
        for (let k = 0; k < 3; k += 1) {
          const falls = light.round * DEEP[k]! * 0.62 + light.lamps * WARM[k]!;
          // What shines keeps its light, and takes a little of what falls on it: it has a side to it all the same.
          const seen = colour[k]! * (glow > 0 ? glow + 0.2 * falls : falls);
          lit[(first + i) * 4 + k] = Math.round(255 * Math.sqrt(Math.min(1, seen / BRIGHTEST)));
        }
        lit[(first + i) * 4 + 3] = part + kit.kinds[i]! * 8;
      }
    });
    first += kit.tones.length;
  }
  const made = new BufferGeometry();
  made.setAttribute("position", new BufferAttribute(position, 3));
  made.setAttribute("lit", new BufferAttribute(lit, 4, true));
  made.setIndex(new BufferAttribute(corners > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
  return made;
}
