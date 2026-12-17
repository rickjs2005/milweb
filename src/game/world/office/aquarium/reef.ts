import { BufferAttribute, BufferGeometry, Color, Vector3 } from "three";
import { drawer } from "@/game/staff/brain";
import { fbm3, noise3 } from "./noise";

/**
 * The reef: rock, sand, corals and the tank's few machines, made on the spot from numbers and
 * noise — no model is downloaded — as one mesh, drawn once a frame.
 *
 * The layout is a modern reef's: two islands of live rock with open water round them and an
 * open channel of sand between, so that the tank reads from both of its long sides. The taller
 * island carries branching Acropora on top, plates of Montipora, a brain coral, a torch coral
 * and a sea fan at its end; the lower one is an arch a fish can swim through, with a bubble-tip
 * anemone (where the clownfish live), a toadstool leather and more plates. Zoanthids at the
 * feet of both, mushrooms on a stone in the channel, a giant clam in the sand. At the far end, a
 * black overflow with its comb and the two nozzles the water comes back by; at the near end, a
 * pump on the glass. Everything is in the reef's frame (frame.ts): x across, z along, y up from
 * the water's floor, in metres.
 *
 * Every vertex carries what the shader needs to finish it: its colour (linear), the light it
 * gives off of its own under the blue of the lamps (corals fluoresce), how open it is to the
 * light (ao), how wet-shiny (gloss), and how far and at what phase it moves in the current.
 */

type V3 = readonly [number, number, number];

/** What one vertex is made of, beyond where it is and which way it faces. */
interface Finish {
  readonly colour: Color;
  readonly glow?: Color;
  readonly ao?: number;
  readonly gloss?: number;
  /** How far it moves in the current (metres), and when (radians). */
  readonly sway?: number;
  readonly phase?: number;
  /** How rough it is finer than its vertices (0 smooth, 1 rock): the shader raises a relief by it. */
  readonly relief?: number;
}

const BLACK = new Color(0, 0, 0);
/** A linear colour from sRGB values. */
const tone = (r: number, g: number, b: number): Color => new Color().setRGB(r, g, b).convertSRGBToLinear();

/** The arrays of a mesh as it is being made. */
class Builder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  private readonly glows: number[] = [];
  private readonly surfaces: number[] = [];
  private readonly reliefs: number[] = [];
  /** How much of the lamp's light gets to each vertex past everything over it (worked out last: see `light`). */
  private readonly lits: number[] = [];
  /** 1 for a vertex sunk well inside another piece of rock: a triangle of three such is never seen, and is left out. */
  private readonly buried: number[] = [];
  private readonly indices: number[] = [];

  get count(): number {
    return this.positions.length / 3;
  }

  vertex(p: V3 | Vector3, n: V3 | Vector3, finish: Finish): number {
    const [px, py, pz] = p instanceof Vector3 ? [p.x, p.y, p.z] : p;
    const [nx, ny, nz] = n instanceof Vector3 ? [n.x, n.y, n.z] : n;
    const length = Math.hypot(nx, ny, nz) || 1;
    this.positions.push(px, py, pz);
    this.normals.push(nx / length, ny / length, nz / length);
    const { colour, glow = BLACK } = finish;
    this.colours.push(colour.r, colour.g, colour.b);
    this.glows.push(glow.r, glow.g, glow.b);
    this.surfaces.push(finish.ao ?? 1, finish.gloss ?? 0.2, finish.sway ?? 0, finish.phase ?? 0);
    this.reliefs.push(finish.relief ?? 0.25);
    this.lits.push(1);
    this.buried.push(0);
    return this.count - 1;
  }

  /** Marks a vertex as sunk inside other rock (see `buried`). */
  bury(index: number): void {
    this.buried[index] = 1;
  }

  /** Lays its triangles from `firstIndex` on into the map of what stands highest over the floor. */
  raster(map: TopMap, firstIndex = 0): void {
    const { positions, indices } = this;
    for (let i = firstIndex; i < indices.length; i += 3) {
      map.triangle(positions, indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3);
    }
  }

  /**
   * How much of the lamp gets to each of its vertices: rays from the vertex to points along the
   * lamp, bent steeper where they cross the water's surface, each stopped by whatever stands in
   * its way on the map. A few thousand vertices at a time, the page let go between.
   */
  *light(map: TopMap, lamp: Lamp, points: readonly number[] = LAMP_POINTS): Generator<void, void, void> {
    const { positions, normals, lits } = this;
    for (let v = 0; v < this.count; v += 1) {
      if (v % 12_000 === 11_999) yield;
      const y = positions[v * 3 + 1]!;
      // Rock under the sand is never seen: no need to light it.
      if (y <= ROCK_FOOT + 1e-4 && normals[v * 3 + 1]! < 0) {
        lits[v] = 0.3;
        continue;
      }
      lits[v] = map.lightAt(positions[v * 3]!, y, positions[v * 3 + 2]!, normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!, lamp, points);
    }
  }

  triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  /** Smooth normals for the vertices from `first` on, from the triangles that use them. */
  smooth(first: number, firstIndex: number): void {
    const { positions, normals, indices } = this;
    for (let v = first; v < this.count; v += 1) normals.fill(0, v * 3, v * 3 + 3);
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    for (let i = firstIndex; i < indices.length; i += 3) {
      const [ia, ib, ic] = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
      a.fromArray(positions, ia * 3);
      b.fromArray(positions, ib * 3).sub(a);
      c.fromArray(positions, ic * 3).sub(a);
      const n = b.cross(c);
      for (const index of [ia, ib, ic]) {
        normals[index * 3]! += n.x;
        normals[index * 3 + 1]! += n.y;
        normals[index * 3 + 2]! += n.z;
      }
    }
    for (let v = first; v < this.count; v += 1) {
      const length = Math.hypot(normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!) || 1;
      normals[v * 3]! /= length;
      normals[v * 3 + 1]! /= length;
      normals[v * 3 + 2]! /= length;
    }
  }

  get indexCount(): number {
    return this.indices.length;
  }

  /** Reads back where a vertex is and which way it faces. */
  at(index: number): { p: Vector3; n: Vector3 } {
    return { p: new Vector3().fromArray(this.positions, index * 3), n: new Vector3().fromArray(this.normals, index * 3) };
  }

  /** Changes what a vertex is made of after the fact (rock is coloured once its normals are known). */
  refinish(index: number, finish: Finish): void {
    const { colour, glow = BLACK } = finish;
    const { colours, glows, surfaces } = this;
    colours[index * 3] = colour.r;
    colours[index * 3 + 1] = colour.g;
    colours[index * 3 + 2] = colour.b;
    glows[index * 3] = glow.r;
    glows[index * 3 + 1] = glow.g;
    glows[index * 3 + 2] = glow.b;
    surfaces[index * 4] = finish.ao ?? 1;
    surfaces[index * 4 + 1] = finish.gloss ?? 0.2;
    surfaces[index * 4 + 2] = finish.sway ?? 0;
    surfaces[index * 4 + 3] = finish.phase ?? 0;
    this.reliefs[index] = finish.relief ?? 0.25;
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute("aColour", new BufferAttribute(new Float32Array(this.colours), 3));
    geometry.setAttribute("aGlow", new BufferAttribute(new Float32Array(this.glows), 3));
    geometry.setAttribute("aSurface", new BufferAttribute(new Float32Array(this.surfaces), 4));
    geometry.setAttribute("aRelief", new BufferAttribute(new Float32Array(this.reliefs), 1));
    geometry.setAttribute("aLit", new BufferAttribute(new Float32Array(this.lits), 1));
    const count = this.count;
    // What lies wholly inside other rock is never seen; drawn, it would only be painted over (the
    // sand goes in first, each stone after the last), at a cost the fragment shader pays in full.
    const { buried, indices } = this;
    const kept: number[] = [];
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
      if (!(buried[a] && buried[b] && buried[c])) kept.push(a, b, c);
    }
    geometry.setIndex(new BufferAttribute(count > 65_535 ? new Uint32Array(kept) : new Uint16Array(kept), 1));
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return geometry;
  }
}

// -- light from above ------------------------------------------------------------------------------

/** The lamp over the tank, in the reef's frame: how high over the water's floor, and how long (it hangs over the middle, along the tank). */
export interface Lamp {
  readonly height: number;
  readonly length: number;
}

/** Where along the lamp the rays go to, as a part of its length from its middle: five for the rock and the sand, three for what grows on them (small, and most of it in the open). */
const LAMP_POINTS = [-0.42, -0.21, 0, 0.21, 0.42] as const;
const FEW_LAMP_POINTS = [-0.32, 0, 0.32] as const;
/** The side of a cell of the map, and the step a ray takes across it (metres). */
const TOP_CELL = 0.012;
const RAY_STEP = 0.016;
/** Cells to a side of a block of the coarse map: what stands highest in each, so a ray over open water need not look closer. */
const BLOCK = 6;
/** How far off the surface a ray starts, so as not to be stopped by the surface it leaves. */
const RAY_LIFT = 0.012;

/**
 * The reef seen from the lamp: for each cell of the floor (a centimetre and a bit on a side), how
 * high the highest thing over it stands. Light from above gets to a point only past what is on
 * the map along the way: the rock shades the sand at its foot, an overhang what is under it, a
 * plate of coral what grows below. The reef is lit by it once, as it is made; the fish read it as
 * they swim (a texture).
 */
export class TopMap {
  readonly across: number;
  readonly along: number;
  readonly top: Float32Array;
  private readonly x0: number;
  private readonly z0: number;
  private highest = 0;
  /** The highest over each block of cells (made when the first ray is cast: by then everything is on the map). */
  private coarse: Float32Array | null = null;
  private blocksAcross = 0;

  constructor(readonly width: number, readonly length: number, readonly cell = TOP_CELL) {
    this.across = Math.ceil(width / cell) + 1;
    this.along = Math.ceil(length / cell) + 1;
    this.x0 = -width / 2;
    this.z0 = -length / 2;
    this.top = new Float32Array(this.across * this.along);
  }

  private raise(i: number, j: number, y: number): void {
    if (i < 0 || j < 0 || i >= this.across || j >= this.along) return;
    const k = j * this.across + i;
    if (y > this.top[k]!) {
      this.top[k] = y;
      if (y > this.highest) this.highest = y;
    }
  }

  /**
   * A triangle (three points of a flat array of positions, by their offsets): its height at every
   * cell's middle it covers, and its corners at the cells they fall in — a triangle smaller than
   * a cell, the branch of a coral, still counts.
   */
  triangle(p: readonly number[], a: number, b: number, c: number): void {
    const { cell, x0, z0 } = this;
    const au = (p[a]! - x0) / cell, av = (p[a + 2]! - z0) / cell, ay = p[a + 1]!;
    const bu = (p[b]! - x0) / cell, bv = (p[b + 2]! - z0) / cell, by = p[b + 1]!;
    const cu = (p[c]! - x0) / cell, cv = (p[c + 2]! - z0) / cell, cy = p[c + 1]!;
    this.raise(Math.round(au), Math.round(av), ay);
    this.raise(Math.round(bu), Math.round(bv), by);
    this.raise(Math.round(cu), Math.round(cv), cy);
    const area = (bu - au) * (cv - av) - (bv - av) * (cu - au);
    // Seen from above, a wall is a line: its corners have done.
    if (Math.abs(area) < 1e-6) return;
    const i0 = Math.max(0, Math.ceil(Math.min(au, bu, cu)));
    const i1 = Math.min(this.across - 1, Math.floor(Math.max(au, bu, cu)));
    const j0 = Math.max(0, Math.ceil(Math.min(av, bv, cv)));
    const j1 = Math.min(this.along - 1, Math.floor(Math.max(av, bv, cv)));
    for (let j = j0; j <= j1; j += 1) {
      for (let i = i0; i <= i1; i += 1) {
        const wa = ((bu - i) * (cv - j) - (bv - j) * (cu - i)) / area;
        const wb = ((cu - i) * (av - j) - (cv - j) * (au - i)) / area;
        const wc = 1 - wa - wb;
        if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue;
        this.raise(i, j, wa * ay + wb * by + wc * cy);
      }
    }
  }

  /** How high the top of what is there stands, at a point of the floor (between cells, in between). */
  heightAt(x: number, z: number): number {
    const u = Math.max(0, Math.min(this.across - 1.001, (x - this.x0) / this.cell));
    const v = Math.max(0, Math.min(this.along - 1.001, (z - this.z0) / this.cell));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const fv = v - j;
    const k = j * this.across + i;
    const { top, across } = this;
    const near = top[k]! + (top[k + 1]! - top[k]!) * fu;
    const far = top[k + across]! + (top[k + across + 1]! - top[k + across]!) * fu;
    return near + (far - near) * fv;
  }

  /** The highest over each block, with the cells along its far edges (between cells, `heightAt` reads those too). */
  private blocks(): Float32Array {
    if (this.coarse) return this.coarse;
    const across = Math.ceil(this.across / BLOCK);
    const along = Math.ceil(this.along / BLOCK);
    const coarse = new Float32Array(across * along);
    for (let j = 0; j < this.along; j += 1) {
      for (let i = 0; i < this.across; i += 1) {
        const y = this.top[j * this.across + i]!;
        // A cell on a block's edge counts for the block before it too.
        for (const bj of new Set([Math.floor(j / BLOCK), Math.floor(Math.max(0, j - 1) / BLOCK)])) {
          for (const bi of new Set([Math.floor(i / BLOCK), Math.floor(Math.max(0, i - 1) / BLOCK)])) {
            const k = bj * across + bi;
            if (y > coarse[k]!) coarse[k] = y;
          }
        }
      }
    }
    this.blocksAcross = across;
    this.coarse = coarse;
    return coarse;
  }

  /** How much of the lamp gets to a point of a surface facing (nx, ny, nz): 0 none, 1 all. */
  lightAt(x: number, y: number, z: number, nx: number, ny: number, nz: number, lamp: Lamp, points: readonly number[] = LAMP_POINTS): number {
    const coarse = this.blocks();
    const step = 1 / (this.cell * BLOCK);
    const sx = x + nx * RAY_LIFT;
    const sy = y + ny * RAY_LIFT + 0.003;
    const sz = z + nz * RAY_LIFT;
    const half = this.width / 2;
    const end = this.length / 2;
    let total = 0;
    let weights = 0;
    for (const point of points) {
      // Under the water a ray is steeper than it is in the air: about three quarters as far aside.
      let dx = -sx * 0.75;
      let dy = lamp.height - sy;
      let dz = (point * lamp.length - sz) * 0.75;
      const reach = Math.hypot(dx, dy, dz);
      dx /= reach;
      dy /= reach;
      dz /= reach;
      // The farther along the lamp, the more aslant, and the less light that way.
      const weight = dy * dy;
      let through = 1;
      for (let t = RAY_STEP; ; t += RAY_STEP) {
        const py = sy + dy * t;
        if (py > this.highest) break;
        const px = sx + dx * t;
        const pz = sz + dz * t;
        if (Math.abs(px) > half || Math.abs(pz) > end) break;
        // Nothing in this block stands as high as the ray: on.
        if (py >= coarse[Math.floor((pz - this.z0) * step) * this.blocksAcross + Math.floor((px - this.x0) * step)]!) continue;
        const over = this.heightAt(px, pz) - py;
        if (over > 0.003) {
          through = Math.min(through, over > 0.025 ? 0 : 1 - (over - 0.003) / 0.022);
          if (through <= 0) break;
        }
      }
      total += through * weight;
      weights += weight;
    }
    return weights > 0 ? total / weights : 1;
  }

  /** The map as bytes, the height of `ceiling` metres as 255: for the fish's texture. */
  bytes(ceiling: number): Uint8Array {
    const out = new Uint8Array(this.top.length);
    for (let k = 0; k < out.length; k += 1) out[k] = Math.max(0, Math.min(255, Math.round((this.top[k]! / ceiling) * 255)));
    return out;
  }
}

// -- geometry helpers --------------------------------------------------------------------------

/** An icosahedron subdivided `detail` times, on the unit sphere: its points and its triangles. */
export function icosphere(detail: number): { points: Vector3[]; faces: [number, number, number][] } {
  const t = (1 + Math.sqrt(5)) / 2;
  const points = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map(([x, y, z]) => new Vector3(x, y, z).normalize());
  let faces: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  for (let level = 0; level < detail; level += 1) {
    const middles = new Map<string, number>();
    const middle = (a: number, b: number) => {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      let index = middles.get(key);
      if (index === undefined) {
        index = points.length;
        points.push(points[a]!.clone().add(points[b]!).normalize());
        middles.set(key, index);
      }
      return index;
    };
    faces = faces.flatMap(([a, b, c]) => {
      const ab = middle(a, b);
      const bc = middle(b, c);
      const ca = middle(c, a);
      return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]] as [number, number, number][];
    });
  }
  return { points, faces };
}

/** Any unit vector square to `n`. */
function across(n: Vector3): Vector3 {
  const helper = Math.abs(n.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  return new Vector3().crossVectors(n, helper).normalize();
}

/**
 * A tube along a path of points, `sides` round, its radius at each point given: rings joined
 * into a skin, closed with a point at the far end. `finishAt` says what each ring is made of
 * (t from 0 at the start to 1 at the end).
 */
function tube(builder: Builder, path: readonly Vector3[], radii: readonly number[], sides: number, finishAt: (t: number) => Finish, cap = true): void {
  if (path.length < 2) return;
  const rings: number[][] = [];
  let side = across(path[1]!.clone().sub(path[0]!).normalize());
  path.forEach((point, index) => {
    const next = path[Math.min(index + 1, path.length - 1)]!;
    const previous = path[Math.max(index - 1, 0)]!;
    const forward = next.clone().sub(previous).normalize();
    // Carry the side round the bend so the skin does not twist.
    side = side.sub(forward.clone().multiplyScalar(side.dot(forward))).normalize();
    const up = new Vector3().crossVectors(forward, side).normalize();
    const radius = radii[index]!;
    const finish = finishAt(index / (path.length - 1));
    const ring: number[] = [];
    for (let s = 0; s < sides; s += 1) {
      const angle = (s / sides) * Math.PI * 2;
      const n = side.clone().multiplyScalar(Math.cos(angle)).add(up.clone().multiplyScalar(Math.sin(angle)));
      ring.push(builder.vertex(point.clone().add(n.clone().multiplyScalar(radius)), n, finish));
    }
    rings.push(ring);
  });
  for (let r = 0; r < rings.length - 1; r += 1) {
    const a = rings[r]!;
    const b = rings[r + 1]!;
    for (let s = 0; s < sides; s += 1) {
      const s1 = (s + 1) % sides;
      builder.quad(a[s]!, a[s1]!, b[s1]!, b[s]!);
    }
  }
  if (cap) {
    const end = path.at(-1)!;
    const direction = end.clone().sub(path.at(-2)!).normalize();
    const tip = builder.vertex(end.clone().add(direction.clone().multiplyScalar(radii.at(-1)! * 0.8)), direction, finishAt(1));
    const last = rings.at(-1)!;
    for (let s = 0; s < sides; s += 1) builder.triangle(last[s]!, last[(s + 1) % sides]!, tip);
  }
}

/** A box with flat faces (the machines). */
function box(builder: Builder, min: V3, max: V3, finish: Finish): void {
  finish = { relief: 0, ...finish };
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const faces: [V3, V3[]][] = [
    [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]],
    [[-1, 0, 0], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]]],
    [[0, 1, 0], [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]],
    [[0, -1, 0], [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]]],
    [[0, 0, 1], [[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]]],
    [[0, 0, -1], [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]],
  ];
  for (const [n, corners] of faces) {
    const [a, b, c, d] = corners.map((corner) => builder.vertex(corner, n, finish));
    builder.quad(a!, b!, c!, d!);
  }
}

// -- rock ------------------------------------------------------------------------------------------

/** One lump of rock: a squashed sphere, turned about y, its surface pushed in and out by noise. */
export interface Lump {
  readonly c: V3;
  readonly r: V3;
  readonly yaw: number;
  readonly seed: number;
  /** Rubble on the sand is finer than the islands. */
  readonly fine?: boolean;
}

/** How far out the rock's surface is in a direction of the lump's own (unturned, unscaled) frame, as a multiple of its radii. */
export function lumpReach(lump: Lump, d: Vector3): number {
  return lumpShape(lump, d).reach;
}

/** The same, and how hollow the surface is there (0 proud, 1 deep in a pit or a crevice). */
function lumpShape(lump: Lump, d: Vector3): { reach: number; hollow: number } {
  const { seed } = lump;
  const broad = fbm3(d.x * 1.5 + seed * 3.1, d.y * 1.5, d.z * 1.5, 3, seed);
  const ridge = 1 - Math.abs(noise3(d.x * 3.3, d.y * 3.3 + seed, d.z * 3.3, seed + 3));
  const fine = fbm3(d.x * 6.2, d.y * 6.2 + seed, d.z * 6.2, 2, seed + 7);
  const pits = Math.max(0, noise3(d.x * 9, d.y * 9, d.z * 9 + seed, seed + 13) - 0.22) * 1.7;
  // Crags: the sharp little knobs and edges of reef rock, finer than the ridges.
  const crag = Math.abs(noise3(d.x * 14, d.y * 14 + seed, d.z * 14, seed + 19));
  // Reef rock grows in shelves: a ledge every few centimetres of height, wandering with the shape.
  const shelves = Math.sin(d.y * 8.5 + broad * 4 + seed) * 0.06;
  const hollow = Math.min(1, pits * 0.9 + Math.max(0, 0.45 - ridge) * 1.2 + Math.max(0, -fine) * 0.8 + Math.max(0, -shelves) * 2.5);
  return { reach: 1 + 0.4 * broad + 0.19 * (ridge - 0.55) + 0.08 * fine - 0.11 * pits + shelves + 0.05 * (crag - 0.3), hollow };
}

/** The farthest out a lump's surface can be, as a multiple of its radii: every term of `lumpShape` at its most. */
const MOST_REACH = 1 + 0.4 + 0.19 * 0.45 + 0.08 + 0.06 + 0.05 * 0.7;

/** A lump's point of the reef's frame back into the lump's own: unturned, and divided by its radii. */
function intoLump(lump: Lump, p: Vector3): Vector3 {
  const local = p.clone().sub(new Vector3(...lump.c));
  const cos = Math.cos(-lump.yaw);
  const sin = Math.sin(-lump.yaw);
  const x = local.x * cos + local.z * sin;
  const z = -local.x * sin + local.z * cos;
  return new Vector3(x / lump.r[0], local.y / lump.r[1], z / lump.r[2]);
}

/** A direction to ask a lump's shape with, kept to save making one each time (the question is asked a few hundred thousand times as the reef is made). */
const asked = new Vector3();

/** Whether a point of the reef's frame is inside a lump, with `margin` metres to spare. */
export function insideLump(lump: Lump, p: Vector3, margin = 0): boolean {
  const grown = Math.max(lump.r[0], lump.r[1], lump.r[2]);
  // Far from it: no need to ask the noise.
  const dx = p.x - lump.c[0];
  const dy = p.y - lump.c[1];
  const dz = p.z - lump.c[2];
  const outer = grown * MOST_REACH + margin;
  if (dx * dx + dy * dy + dz * dz > outer * outer) return false;
  // Into the lump's own frame (as intoLump, without making a vector).
  const cos = Math.cos(-lump.yaw);
  const sin = Math.sin(-lump.yaw);
  const sx = (dx * cos + dz * sin) / lump.r[0];
  const sy = dy / lump.r[1];
  const sz = (-dx * sin + dz * cos) / lump.r[2];
  const length = Math.hypot(sx, sy, sz);
  if (length < 1e-6) return true;
  const grownBy = 1 + margin / grown;
  // Past the farthest its surface can reach in that frame: outside, still without the noise.
  if (length > MOST_REACH * grownBy) return false;
  return length < lumpReach(lump, asked.set(sx / length, sy / length, sz / length)) * grownBy;
}

/** The way out of a lump from a point of the reef's frame (its gradient, roughly). */
export function outOfLump(lump: Lump, p: Vector3): Vector3 {
  const scaled = intoLump(lump, p);
  const cos = Math.cos(lump.yaw);
  const sin = Math.sin(lump.yaw);
  const gx = scaled.x / lump.r[0];
  const gz = scaled.z / lump.r[2];
  return new Vector3(gx * cos + gz * sin, scaled.y / lump.r[1], -gx * sin + gz * cos).normalize();
}

/**
 * How deep inside another piece of rock a vertex must lie to count as buried. Not a hair: a lump's
 * mesh is a net over its shape, and the shape's finest bumps can stand proud of the net between
 * its vertices; twelve millimetres is deeper than any of them.
 */
const BURIED = 0.012;

/** Where the sand stops the rock: nothing of it is made lower than this (it is under the sand). */
const ROCK_FOOT = 0.03;

/** The rock as it is made: the lump, and where its vertices are in the mesh (to stand corals on). */
interface MadeLump {
  readonly lump: Lump;
  readonly first: number;
  readonly count: number;
  /** How hollow the surface is at each of its vertices, as its shape was made. */
  readonly hollows: Float32Array;
}

const LIMESTONE = tone(0.66, 0.6, 0.53);
const DARK_STONE = tone(0.36, 0.32, 0.3);
/**
 * Coralline algae, the crust that covers live rock after a year in a tank: lilac, purple, pink,
 * magenta and a deep maroon, two of them to a stone, in patches that run into each other.
 */
const CORALLINE = [tone(0.76, 0.62, 0.8), tone(0.6, 0.4, 0.66), tone(0.9, 0.55, 0.66), tone(0.76, 0.38, 0.56), tone(0.52, 0.3, 0.38), tone(0.82, 0.7, 0.72)] as const;
const TURF = tone(0.4, 0.43, 0.24);
const BLEACHED = tone(0.9, 0.88, 0.84);
/** Sponges, in the shade under the rock and in its caves: orange, yellow, red. */
const SPONGES = [tone(0.95, 0.5, 0.16), tone(0.92, 0.78, 0.24), tone(0.8, 0.2, 0.14)] as const;
/** Encrusting corals over open rock (a purple Montipora, a green one, an orange), glowing under the blue. */
const ENCRUSTING = [
  { colour: tone(0.56, 0.32, 0.78), glow: tone(0.22, 0.08, 0.42) },
  { colour: tone(0.42, 0.72, 0.34), glow: tone(0.12, 0.46, 0.08) },
  { colour: tone(0.95, 0.56, 0.26), glow: tone(0.36, 0.16, 0.02) },
] as const;
/** Green star polyps: a carpet of tiny green tentacles over a patch of rock, glowing under the blue. */
const STAR_POLYP = tone(0.48, 0.7, 0.4);
const STAR_GLOW = tone(0.14, 0.48, 0.08);

function makeLump(builder: Builder, lump: Lump): MadeLump {
  // As fine a mesh as the piece is big: the relief under a few centimetres is the shader's.
  const size = Math.max(lump.r[0], lump.r[1], lump.r[2]);
  const { points, faces } = icosphere(size > 0.15 ? 4 : size > 0.1 ? 3 : size > 0.05 ? 2 : 1);
  const first = builder.count;
  const firstIndex = builder.indexCount;
  const cos = Math.cos(lump.yaw);
  const sin = Math.sin(lump.yaw);
  const hollows = new Float32Array(points.length);
  points.forEach((d, index) => {
    const { reach, hollow } = lumpShape(lump, d);
    hollows[index] = hollow;
    const x = d.x * reach * lump.r[0];
    const y = d.y * reach * lump.r[1];
    const z = d.z * reach * lump.r[2];
    const world: V3 = [lump.c[0] + x * cos + z * sin, Math.max(ROCK_FOOT, lump.c[1] + y), lump.c[2] - x * sin + z * cos];
    builder.vertex(world, [0, 1, 0], { colour: LIMESTONE, relief: 1 });
  });
  for (const [a, b, c] of faces) builder.triangle(first + a, first + b, first + c);
  builder.smooth(first, firstIndex);
  return { lump, first, count: points.length, hollows };
}

/**
 * Colours the rock once all of it is made, as a year in a tank has: most of it under coralline
 * crust (two colours to a stone, more of it where the light falls), turf and bare stone between,
 * sponges in the shade, here and there a patch of encrusting coral or star polyps glowing, dark
 * pits, and dark crevices where lumps meet. `map` says what is shaded from straight above.
 */
function* colourRock(builder: Builder, made: readonly MadeLump[], map: TopMap): Generator<void, void, void> {
  const random = drawer(4242);
  const reach = (lump: Lump) => Math.max(lump.r[0], lump.r[1], lump.r[2]) * 1.45 + 0.04;
  // The page is let go every few thousand vertices: the big stones have that many each.
  let since = 0;
  for (const { lump, first, count, hollows } of made) {
    const neighbours = made.filter(
      (other) => other.lump !== lump && Math.hypot(other.lump.c[0] - lump.c[0], other.lump.c[1] - lump.c[1], other.lump.c[2] - lump.c[2]) < reach(lump) + reach(other.lump),
    );
    // What a stone costs: its vertices, more for each stone pressing on it.
    const work = count * (2 + neighbours.length);
    if ((since += work) > 30_000) {
      since = work;
      yield;
    }
    const tint = CORALLINE[Math.floor(random() * CORALLINE.length)]!;
    const second = CORALLINE[Math.floor(random() * CORALLINE.length)]!;
    const sponge = SPONGES[Math.floor(random() * SPONGES.length)]!;
    // One stone in three carries an encrusting coral; one in five, star polyps.
    const encrusting = random() < 0.34 ? ENCRUSTING[Math.floor(random() * ENCRUSTING.length)]! : null;
    const polyps = lump.seed % 5 === 1;
    for (let v = first; v < first + count; v += 1) {
      const { p, n } = builder.at(v);
      const mottled = fbm3(p.x * 14, p.y * 14, p.z * 14, 3, lump.seed + 5) * 0.5 + 0.5;
      const colour = DARK_STONE.clone().lerp(LIMESTONE, 0.3 + 0.7 * mottled);
      // Open to the light from above: facing up, and nothing over it.
      const shaded = map.heightAt(p.x + n.x * 0.015, p.z + n.z * 0.015) > p.y + 0.02;
      const light = Math.max(0, n.y) * (shaded ? 0.3 : 1);
      // Coralline crust: nearly everywhere the light falls, in patches elsewhere, its edges ragged.
      const crust = noise3(p.x * 11, p.y * 11, p.z * 11, lump.seed + 9) + 0.35 * noise3(p.x * 37, p.y * 37, p.z * 37, lump.seed + 11);
      const algae = Math.max(0, Math.min(1, (crust - 0.05 + 0.4 * light) * 2.2));
      const which = Math.max(0, Math.min(1, noise3(p.x * 5, p.y * 5, p.z * 5, lump.seed + 23) * 1.6 + 0.5));
      colour.lerp(tint.clone().lerp(second, which), algae * 0.72);
      // Crust is never one even colour: paler and darker blotches over it.
      colour.multiplyScalar(0.82 + 0.36 * mottled);
      const turf = Math.max(0, noise3(p.x * 19, p.y * 19, p.z * 19, lump.seed + 17) - 0.4) * (1 - 0.6 * light) * 1.6;
      colour.lerp(TURF, Math.min(0.55, turf));
      // Specks of white: the tubes of worms, small shells, a bare chip.
      const bleached = Math.max(0, noise3(p.x * 61, p.y * 61, p.z * 61, lump.seed + 29) - 0.62) * 3;
      colour.lerp(BLEACHED, Math.min(0.7, bleached));
      // Sponges where it is dark: under the rock and in its caves.
      const dark = Math.max(shaded ? 0.8 : 0, Math.max(0, -n.y));
      const spongy = Math.max(0, Math.min(1, (noise3(p.x * 16, p.y * 16, p.z * 16, lump.seed + 31) - 0.25) * 4)) * dark;
      colour.lerp(sponge, spongy * 0.85);
      // Encrusting coral and star polyps where it is open: they glow.
      let glow = BLACK;
      let smooth = 0;
      if (encrusting) {
        const patch = Math.max(0, Math.min(1, (noise3(p.x * 6, p.y * 6, p.z * 6, lump.seed + 37) - 0.05) * 3.5)) * Math.min(1, light * 2);
        colour.lerp(encrusting.colour, patch);
        glow = encrusting.glow.clone().multiplyScalar(patch * 0.8);
        smooth = patch * 0.4;
      }
      if (polyps) {
        const star = Math.max(0, Math.min(1, (noise3(p.x * 7, p.y * 7, p.z * 7, lump.seed + 41) - 0.3) * 3)) * light;
        colour.lerp(STAR_POLYP, star);
        glow = glow.clone().lerp(STAR_GLOW, star * 0.7);
        smooth = Math.max(smooth, star * 0.5);
      }
      // Hollows: pits in the stone, the underside, near the sand, and where another lump presses in.
      const pit = hollows[v - first]!;
      colour.multiplyScalar(1 - 0.4 * pit);
      let ao = (1 - 0.55 * pit) * (0.5 + 0.5 * Math.min(1, Math.max(0, (n.y + 0.7) / 1.1)));
      ao *= 0.62 + 0.38 * Math.min(1, Math.max(0, (p.y - ROCK_FOOT) / 0.07));
      let buried = false;
      for (const other of neighbours) {
        if (!insideLump(other.lump, p, 0.035)) continue;
        ao *= 0.55;
        if (!buried && insideLump(other.lump, p, -BURIED)) buried = true;
      }
      if (buried) builder.bury(v);
      builder.refinish(v, { colour, glow, ao: Math.max(0.18, ao), gloss: 0.07 + 0.1 * algae, relief: 1 - smooth });
    }
  }
}

/** The point of a lump's surface nearest a direction (in the reef's frame), and the way it faces there. */
function surfaceOf(builder: Builder, made: MadeLump, direction: V3): { p: Vector3; n: Vector3 } {
  const want = new Vector3(...direction).normalize();
  const centre = new Vector3(...made.lump.c);
  let best = made.first;
  let score = -Infinity;
  for (let v = made.first; v < made.first + made.count; v += 1) {
    const { p, n } = builder.at(v);
    const out = p.clone().sub(centre).normalize();
    const value = out.dot(want) + 0.25 * n.dot(want);
    if (value > score) {
      score = value;
      best = v;
    }
  }
  return builder.at(best);
}

// -- sand ------------------------------------------------------------------------------------------

/** The sand's top at a point of the floor: a bed of five centimetres, a little uneven, banked up against the rock. */
export function sandHeight(x: number, z: number, lumps: readonly Lump[]): number {
  let bank = 0;
  for (const lump of lumps) {
    if (lump.c[1] - lump.r[1] > 0.08) continue;
    const dx = (x - lump.c[0]) / (lump.r[0] * 1.25);
    const dz = (z - lump.c[2]) / (lump.r[2] * 1.25);
    const d = Math.hypot(dx, dz);
    bank = Math.max(bank, 0.016 * Math.exp(-(Math.max(0, d - 0.75) ** 2) * 5));
  }
  const dunes = 0.008 * fbm3(x * 4.2, 0, z * 4.2, 3, 71);
  const ripples = 0.0018 * Math.sin(z * 46 + 6 * fbm3(x * 3, 1, z * 3, 2, 73));
  return 0.052 + dunes + ripples + bank;
}

const SAND = tone(0.94, 0.9, 0.82);
const SAND_DEEP = tone(0.8, 0.75, 0.66);
/** The film that settles on sand in a tank: diatoms, detritus, in soft patches. */
const DETRITUS = tone(0.68, 0.64, 0.5);

function makeSand(builder: Builder, width: number, length: number, lumps: readonly Lump[]): void {
  const sunk = new Vector3();
  const across = Math.max(8, Math.round(width / 0.03));
  const along = Math.max(24, Math.round(length / 0.03));
  const first = builder.count;
  const firstIndex = builder.indexCount;
  const x0 = -width / 2;
  const z0 = -length / 2;
  for (let j = 0; j <= along; j += 1) {
    for (let i = 0; i <= across; i += 1) {
      const x = x0 + (i / across) * width;
      const z = z0 + (j / along) * length;
      const h = sandHeight(x, z, lumps);
      const speck = fbm3(x * 30, 2, z * 30, 2, 79) * 0.5 + 0.5;
      const colour = SAND_DEEP.clone().lerp(SAND, 0.55 + 0.45 * speck);
      const film = Math.max(0, fbm3(x * 7, 3, z * 7, 2, 83) - 0.12) * 1.4;
      colour.lerp(DETRITUS, Math.min(0.4, film));
      // Sand right against a rock gets less of the water's light (the lamp's shade is the light pass's).
      let ao = 1;
      for (const lump of lumps) {
        const dx = (x - lump.c[0]) / (lump.r[0] * 1.3);
        const dz = (z - lump.c[2]) / (lump.r[2] * 1.3);
        const d = Math.hypot(dx, dz);
        if (d < 1.25 && lump.c[1] - lump.r[1] < 0.1) ao = Math.min(ao, 0.68 + 0.32 * Math.min(1, Math.max(0, (d - 0.7) / 0.55)));
      }
      const v = builder.vertex([x, h, z], [0, 1, 0], { colour, ao, gloss: 0.05, relief: 0.3 });
      // Sand under a stone.
      sunk.set(x, h, z);
      if (lumps.some((lump) => insideLump(lump, sunk, -BURIED))) builder.bury(v);
    }
  }
  const row = across + 1;
  for (let j = 0; j < along; j += 1) {
    for (let i = 0; i < across; i += 1) {
      const a = first + j * row + i;
      builder.quad(a, a + row, a + row + 1, a + 1);
    }
  }
  builder.smooth(first, firstIndex);

  // The bed's edge against the glass: the sand seen in section, darker the deeper it lies.
  const skirt = (points: [number, number][], outward: V3) => {
    let previous: [number, number] | null = null;
    for (const [x, z] of points) {
      const h = sandHeight(x, z, lumps);
      if (previous) {
        const [px, pz] = previous;
        const ph = sandHeight(px, pz, lumps);
        // Seen in section the bed is darker the deeper it lies; its grain is the shader's.
        const finish = (y: number, top: number): Finish => {
          const up = y / Math.max(top, 1e-3);
          return { colour: SAND_DEEP.clone().multiplyScalar(0.9).lerp(SAND, 0.25 + up * 0.6), ao: 0.8 + 0.2 * up, gloss: 0.03, relief: 0.8 };
        };
        const a = builder.vertex([px, 0, pz], outward, finish(0, ph));
        const b = builder.vertex([px, ph, pz], outward, finish(ph, ph));
        const c = builder.vertex([x, h, z], outward, finish(h, h));
        const d = builder.vertex([x, 0, z], outward, finish(0, h));
        builder.quad(a, b, c, d);
      }
      previous = [x, z];
    }
  };
  const line = (count: number, at: (t: number) => [number, number]) => Array.from({ length: count + 1 }, (_, k) => at(k / count));
  skirt(line(along, (t) => [width / 2, -length / 2 + t * length]), [1, 0, 0]);
  skirt(line(along, (t) => [-width / 2, length / 2 - t * length]), [-1, 0, 0]);
  skirt(line(across, (t) => [width / 2 - t * width, length / 2]), [0, 0, 1]);
  skirt(line(across, (t) => [-width / 2 + t * width, -length / 2]), [0, 0, -1]);
}

// -- corals ----------------------------------------------------------------------------------------

/** Rotates `v` so that +y becomes `n`. */
function alongNormal(v: Vector3, n: Vector3): Vector3 {
  const side = across(n);
  const front = new Vector3().crossVectors(side, n).normalize();
  return side.multiplyScalar(v.x).add(n.clone().multiplyScalar(v.y)).add(front.multiplyScalar(v.z));
}

/** Branching Acropora: a stony colony of branches forking from a base, `levels` times, paler and brighter at the tips. */
function acropora(builder: Builder, base: Vector3, up: Vector3, size: number, stem: Color, tip: Color, glow: Color, seed: number, ceiling = Infinity, levels = 3): void {
  const random = drawer(seed);
  const grow = (from: Vector3, direction: Vector3, length: number, radius: number, depth: number) => {
    const steps = 3;
    const path: Vector3[] = [];
    const radii: number[] = [];
    const bend = new Vector3(random() - 0.5, random() * 0.3, random() - 0.5).multiplyScalar(0.25);
    const heading = direction.clone();
    for (let s = 0; s <= steps; s += 1) {
      const point = from.clone().add(heading.clone().multiplyScalar((length * s) / steps));
      // A branch that would reach the surface stops short of it.
      point.y = Math.min(point.y, ceiling);
      path.push(point);
      radii.push(radius * (1 - 0.35 * (s / steps)));
      heading.add(bend).normalize();
    }
    const level = depth;
    tube(builder, path, radii, 5, (t) => {
      const ripe = Math.min(1, (levels - level + t) / (levels + 0.2));
      return { colour: stem.clone().lerp(tip, ripe ** 2), glow: glow.clone().multiplyScalar(ripe ** 3), ao: 0.55 + 0.45 * ripe, gloss: 0.14, relief: 0.5 };
    }, depth === 0);
    if (depth === 0) return;
    const end = path.at(-1)!;
    if (end.y >= ceiling - 0.005) return;
    const children = 2 + Math.floor(random() * 2);
    for (let c = 0; c < children; c += 1) {
      const spread = 0.42 + random() * 0.35;
      const turn = (c / children) * Math.PI * 2 + random();
      const side = across(heading);
      const other = new Vector3().crossVectors(heading, side);
      const next = heading.clone().multiplyScalar(Math.cos(spread)).add(side.multiplyScalar(Math.sin(spread) * Math.cos(turn))).add(other.multiplyScalar(Math.sin(spread) * Math.sin(turn)));
      // Branches of a reef reach for the light.
      next.y = Math.max(next.y, 0.25);
      grow(end, next.normalize(), length * (0.64 + random() * 0.16), radius * 0.74, depth - 1);
    }
  };
  // A colony that forks once more has shorter branches: it is as tall, and denser.
  grow(base, up.clone().lerp(new Vector3(0, 1, 0), 0.5).normalize(), size * (levels > 3 ? 0.27 : 0.34), size * 0.068, levels);
}

/** A plate of Montipora: a thin cup that opens out and up, its rim wavy and lit. */
function plate(builder: Builder, centre: Vector3, facing: Vector3, radius: number, body: Color, rim: Color, glow: Color, seed: number): void {
  const random = drawer(seed);
  const rings = 6;
  const segments = 26;
  const n = facing.clone().lerp(new Vector3(0, 1, 0), 0.55).normalize();
  const thickness = radius * 0.06;
  const wave = random() * 10;
  const point = (ring: number, segment: number, below: boolean) => {
    const t = ring / rings;
    const angle = (segment / segments) * Math.PI * 2;
    const r = radius * t * (1 + 0.12 * Math.sin(angle * 3 + wave) * t);
    const lift = radius * (0.35 * t * t + 0.05 * Math.sin(angle * 5 + wave) * t);
    const local = new Vector3(Math.cos(angle) * r, lift - (below ? thickness : 0), Math.sin(angle) * r * 0.85);
    return centre.clone().add(alongNormal(local, n));
  };
  for (const below of [false, true]) {
    const first = builder.count;
    const firstIndex = builder.indexCount;
    for (let ring = 0; ring <= rings; ring += 1) {
      for (let segment = 0; segment < segments; segment += 1) {
        const t = ring / rings;
        builder.vertex(point(ring, segment, below), n, {
          colour: body.clone().lerp(rim, t ** 3),
          glow: glow.clone().multiplyScalar(t ** 4),
          ao: below ? 0.35 : 0.65 + 0.35 * t,
          gloss: 0.1,
          sway: 0,
          relief: 0.55,
        });
      }
    }
    for (let ring = 0; ring < rings; ring += 1) {
      for (let segment = 0; segment < segments; segment += 1) {
        const a = first + ring * segments + segment;
        const b = first + ring * segments + ((segment + 1) % segments);
        if (below) builder.quad(a, a + segments, b + segments, b);
        else builder.quad(a, b, b + segments, a + segments);
      }
    }
    builder.smooth(first, firstIndex);
  }
}

/** Plates of one colony in tiers, each a little higher, further out and smaller than the last. */
function tiers(builder: Builder, rock: { p: Vector3; n: Vector3 }, count: number, radius: number, body: Color, rim: Color, glow: Color, seed: number): void {
  const out = rock.n.clone().setY(0);
  if (out.lengthSq() < 1e-4) out.set(1, 0, 0);
  out.normalize();
  for (let k = 0; k < count; k += 1) {
    const at = rock.p.clone().addScaledVector(out, radius * 0.35 * k).add(new Vector3(0, radius * 0.45 * k, 0));
    plate(builder, at, rock.n, radius * (1 - 0.18 * k), body, rim, glow, seed + k * 7);
  }
}

/** A brain coral: a low dome whose ridges wander like a maze, green on the ridges and brown in the valleys. */
function brain(builder: Builder, centre: Vector3, facing: Vector3, radius: number, seed: number): void {
  const { points, faces } = icosphere(radius > 0.045 ? 4 : 3);
  const n = facing.clone().lerp(new Vector3(0, 1, 0), 0.6).normalize();
  const first = builder.count;
  const firstIndex = builder.indexCount;
  const keep = new Map<number, number>();
  const ridge = tone(0.55, 0.75, 0.4);
  const valley = tone(0.36, 0.24, 0.14);
  const glow = tone(0.2, 0.55, 0.12);
  points.forEach((d, index) => {
    if (d.y < -0.12) return;
    const warp = fbm3(d.x * 2.5, d.y * 2.5, d.z * 2.5, 3, seed) * 7;
    const maze = Math.sin(d.x * 18 + warp) * Math.sin(d.z * 18 - warp * 0.8);
    const groove = Math.abs(maze) < 0.35 ? 1 - Math.abs(maze) / 0.35 : 0;
    const height = Math.max(0, d.y) * 0.72;
    const local = new Vector3(d.x, height, d.z).multiplyScalar(radius * (1 - 0.025 * groove));
    const world = centre.clone().add(alongNormal(local, n));
    keep.set(index, builder.vertex(world, n, {
      colour: ridge.clone().lerp(valley, groove),
      glow: glow.clone().multiplyScalar((1 - groove) * 0.5),
      ao: 0.6 + 0.4 * (1 - groove) * (0.5 + 0.5 * d.y),
      gloss: 0.35,
    }));
  });
  for (const [a, b, c] of faces) {
    const [ka, kb, kc] = [keep.get(a), keep.get(b), keep.get(c)];
    if (ka !== undefined && kb !== undefined && kc !== undefined) builder.triangle(ka, kb, kc);
  }
  builder.smooth(first, firstIndex);
}

/** A crowd of fleshy tentacles from one base (a torch coral, an anemone's ring): they bend in the current. */
function tentacles(
  builder: Builder,
  base: Vector3,
  facing: Vector3,
  options: { count: number; spread: number; length: number; radius: number; ring: number; stem: Color; tip: Color; glow: Color; sway: number; bulb: number; seed: number },
): void {
  const random = drawer(options.seed);
  const n = facing.clone().normalize();
  for (let k = 0; k < options.count; k += 1) {
    const around = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * options.ring;
    const lean = options.spread * (0.3 + 0.7 * (out / Math.max(options.ring, 1e-3))) + (random() - 0.5) * 0.25;
    const start = base.clone().add(alongNormal(new Vector3(Math.cos(around) * out, 0, Math.sin(around) * out), n));
    const direction = alongNormal(new Vector3(Math.cos(around) * Math.sin(lean), Math.cos(lean), Math.sin(around) * Math.sin(lean)), n);
    const length = options.length * (0.7 + 0.5 * random());
    const droop = new Vector3(0, -0.15, 0);
    const path: Vector3[] = [];
    const radii: number[] = [];
    const steps = 3;
    const heading = direction.clone();
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      path.push(s === 0 ? start.clone() : path.at(-1)!.clone().add(heading.clone().multiplyScalar(length / steps)));
      heading.add(droop.clone().multiplyScalar(0.35)).normalize();
      radii.push(options.radius * (t < 0.75 ? 1 - 0.25 * t : 1 + options.bulb * Math.sin(((t - 0.75) / 0.25) * Math.PI * 0.5)));
    }
    const phase = random() * Math.PI * 2;
    tube(builder, path, radii, 4, (t) => ({
      colour: options.stem.clone().lerp(options.tip, t ** 1.6),
      glow: options.glow.clone().multiplyScalar(t ** 2),
      ao: 0.55 + 0.45 * t,
      gloss: 0.45,
      sway: options.sway * t * t,
      phase,
    }));
  }
}

/** A disc on the rock: a mushroom coral, a zoanthid's face, an anemone's mouth. */
function disc(builder: Builder, centre: Vector3, facing: Vector3, radius: number, finishAt: (r: number, angle: number) => Finish, dome = 0.15, segments = 14): void {
  const n = facing.clone().normalize();
  const rings = 3;
  const first = builder.count;
  const middle = builder.vertex(centre.clone().add(n.clone().multiplyScalar(radius * dome)), n, finishAt(0, 0));
  for (let ring = 1; ring <= rings; ring += 1) {
    const t = ring / rings;
    for (let s = 0; s < segments; s += 1) {
      const angle = (s / segments) * Math.PI * 2;
      const local = new Vector3(Math.cos(angle) * radius * t, radius * dome * (1 - t * t), Math.sin(angle) * radius * t);
      builder.vertex(centre.clone().add(alongNormal(local, n)), n, finishAt(t, angle));
    }
  }
  for (let s = 0; s < segments; s += 1) builder.triangle(middle, first + 1 + ((s + 1) % segments), first + 1 + s);
  for (let ring = 1; ring < rings; ring += 1) {
    for (let s = 0; s < segments; s += 1) {
      const a = first + 1 + (ring - 1) * segments + s;
      const b = first + 1 + (ring - 1) * segments + ((s + 1) % segments);
      builder.quad(a, b, b + segments, a + segments);
    }
  }
}

/** A colony of zoanthids: little polyps packed over a patch of rock, each a short stalk and a bright face. */
function zoanthids(builder: Builder, rock: { p: Vector3; n: Vector3 }, count: number, face: Color, ring: Color, glow: Color, seed: number): Vector3[] {
  const random = drawer(seed);
  const placed: Vector3[] = [];
  for (let k = 0; k < count; k += 1) {
    const around = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * 0.055;
    const at = rock.p.clone().add(alongNormal(new Vector3(Math.cos(around) * out, -out * out * 4, Math.sin(around) * out), rock.n));
    const n = rock.n.clone().add(new Vector3(random() - 0.5, random() * 0.5, random() - 0.5).multiplyScalar(0.5)).normalize();
    const height = 0.008 + random() * 0.008;
    const top = at.clone().add(n.clone().multiplyScalar(height));
    tube(builder, [at, top], [0.0045, 0.0055], 6, () => ({ colour: tone(0.32, 0.28, 0.2), ao: 0.5, gloss: 0.2 }), false);
    disc(builder, top, n, 0.0065, (r) => ({ colour: r > 0.6 ? ring : face.clone().lerp(ring, r * 0.4), glow: glow.clone().multiplyScalar(r > 0.6 ? 1 : 0.35), ao: 1, gloss: 0.4 }), 0.1, 6);
    placed.push(top);
  }
  return placed;
}

/** A field of mushroom corals on a face of the rock: fleshy discs packed together, striped from the mouth out, paler at the rim. */
function mushrooms(builder: Builder, rock: { p: Vector3; n: Vector3 }, count: number, colour: Color, glow: Color, seed: number): void {
  const random = drawer(seed);
  for (let k = 0; k < count; k += 1) {
    const around = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * 0.045;
    const at = rock.p.clone().add(alongNormal(new Vector3(Math.cos(around) * out, -out * out * 3, Math.sin(around) * out), rock.n));
    const n = rock.n.clone().add(new Vector3(random() - 0.5, random() * 0.4, random() - 0.5).multiplyScalar(0.45)).normalize();
    const r = 0.011 + random() * 0.01;
    const stripes = 6 + Math.floor(random() * 6);
    const own = colour.clone().multiplyScalar(0.85 + random() * 0.3);
    disc(builder, at.addScaledVector(n, 0.002), n, r, (t, angle) => ({
      colour: own.clone().multiplyScalar(0.72 + 0.28 * Math.cos(angle * stripes) * t).lerp(BLEACHED, 0.12 * t * t),
      glow: glow.clone().multiplyScalar(0.25 + 0.55 * t),
      ao: 0.9,
      gloss: 0.3,
      relief: 0.45,
    }), 0.18, 14);
  }
}

/** Acanthastrea or Duncans: round fleshy polyps packed side by side, a bright ring round a darker middle, glowing. */
function acans(builder: Builder, rock: { p: Vector3; n: Vector3 }, count: number, ring: Color, middle: Color, glow: Color, seed: number): void {
  const random = drawer(seed);
  for (let k = 0; k < count; k += 1) {
    const around = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * 0.035;
    const at = rock.p.clone().add(alongNormal(new Vector3(Math.cos(around) * out, -out * out * 2, Math.sin(around) * out), rock.n));
    const n = rock.n.clone().add(new Vector3(random() - 0.5, 0.3, random() - 0.5).multiplyScalar(0.3)).normalize();
    const r = 0.009 + random() * 0.005;
    disc(builder, at.addScaledVector(n, 0.003), n, r, (t) => ({
      colour: t < 0.45 ? middle : middle.clone().lerp(ring, Math.min(1, (t - 0.45) * 3)),
      glow: glow.clone().multiplyScalar(t < 0.45 ? 0.2 : 0.9),
      ao: 0.85,
      gloss: 0.45,
      relief: 0.35,
    }), 0.42, 12);
  }
}

/** A sea fan: a gorgonian, branching in one plane square to the current, swaying with it. */
function seaFan(builder: Builder, base: Vector3, height: number, colour: Color, seed: number): void {
  const random = drawer(seed);
  const branch = (from: Vector3, angle: number, length: number, radius: number, depth: number) => {
    const steps = 3;
    const path: Vector3[] = [from.clone()];
    const radii = [radius];
    let a = angle;
    for (let s = 1; s <= steps; s += 1) {
      a += (random() - 0.5) * 0.25;
      // In the plane x-y: square to the current, which runs along z.
      path.push(path.at(-1)!.clone().add(new Vector3(Math.sin(a), Math.cos(a), 0).multiplyScalar(length / steps)));
      radii.push(radius * (1 - 0.3 * (s / steps)));
    }
    const phase = random() * 0.6;
    tube(builder, path, radii, 4, (t) => {
      const rise = (path[0]!.y - base.y + t * (path.at(-1)!.y - path[0]!.y)) / height;
      return { colour: colour.clone().multiplyScalar(0.8 + 0.2 * t), glow: colour.clone().multiplyScalar(0.12), ao: 0.7 + 0.3 * rise, gloss: 0.15, sway: 0.03 * rise * rise, phase };
    }, depth === 0);
    if (depth === 0) return;
    const end = path.at(-1)!;
    branch(end, a - 0.35 - random() * 0.25, length * 0.78, radius * 0.75, depth - 1);
    branch(end, a + 0.35 + random() * 0.25, length * 0.78, radius * 0.75, depth - 1);
  };
  branch(base, (random() - 0.5) * 0.2, height * 0.3, 0.006, 4);
}

/** A toadstool leather coral: a stalk, and a wavy cap over it. */
function toadstool(builder: Builder, base: Vector3, facing: Vector3, radius: number, seed: number): void {
  const random = drawer(seed);
  const n = facing.clone().lerp(new Vector3(0, 1, 0), 0.7).normalize();
  const cream = tone(0.86, 0.8, 0.56);
  const top = base.clone().add(n.clone().multiplyScalar(radius * 0.7));
  tube(builder, [base, base.clone().lerp(top, 0.5), top], [radius * 0.38, radius * 0.32, radius * 0.36], 8, () => ({ colour: cream.clone().multiplyScalar(0.85), ao: 0.6, gloss: 0.2 }), false);
  const wave = random() * 6;
  const phase = random() * 6;
  disc(builder, top, n, radius, (r, angle) => ({
    colour: cream.clone().lerp(tone(0.75, 0.68, 0.4), 0.3 * Math.sin(angle * 7 + wave) * r),
    glow: tone(0.25, 0.45, 0.12).multiplyScalar(0.35 * r),
    ao: 0.75 + 0.25 * (1 - r),
    gloss: 0.15,
    sway: 0.006 * r * r,
    phase,
  }), 0.22, 22);
}

/** A giant clam set in the sand: two ribbed grey valves, and between them its mantle, vivid blue and green. */
function clam(builder: Builder, centre: Vector3, yaw: number, size: number, seed: number): void {
  const random = drawer(seed);
  const shell = tone(0.72, 0.7, 0.66);
  const mantle = tone(0.1, 0.55, 0.9);
  const spots = tone(0.25, 0.9, 0.6);
  const length = size;
  const width = size * 0.5;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const turn = (x: number, y: number, z: number) => new Vector3(centre.x + x * cos + z * sin, centre.y + y, centre.z - x * sin + z * cos);
  const segments = 16;
  // The valves: each a half shell of ribs, from the sand up to the mantle's lips.
  for (const side of [-1, 1]) {
    const first = builder.count;
    const firstIndex = builder.indexCount;
    for (let s = 0; s <= segments; s += 1) {
      const t = s / segments;
      const x = (t - 0.5) * length;
      const half = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
      const rib = 0.004 * Math.sin(t * Math.PI * 12);
      for (let level = 0; level <= 3; level += 1) {
        const u = level / 3;
        const z = side * width * 0.5 * half * (1 - 0.25 * u) + side * rib;
        const y = u * size * 0.32 * half + (u === 1 ? 0.004 * Math.sin(t * Math.PI * 9) : 0);
        builder.vertex(turn(x, y, z), [0, 1, 0], { colour: shell.clone().multiplyScalar(0.75 + 0.25 * u), ao: 0.55 + 0.45 * u, gloss: 0.2 });
      }
    }
    for (let s = 0; s < segments; s += 1) {
      for (let level = 0; level < 3; level += 1) {
        const a = first + s * 4 + level;
        if (side > 0) builder.quad(a, a + 4, a + 5, a + 1);
        else builder.quad(a, a + 1, a + 5, a + 4);
      }
    }
    builder.smooth(first, firstIndex);
  }
  // The mantle: across the top, between the valves.
  const first = builder.count;
  for (let s = 0; s <= segments; s += 1) {
    const t = s / segments;
    const x = (t - 0.5) * length * 0.96;
    const half = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
    for (let k = 0; k <= 4; k += 1) {
      const u = k / 4 - 0.5;
      const z = u * width * 0.95 * half;
      const y = size * 0.32 * half + 0.006 * Math.cos(u * Math.PI) + 0.003 * Math.sin(t * 20 + u * 6);
      const dot = Math.sin(t * 31 + random()) * Math.sin(u * 17) > 0.55;
      builder.vertex(turn(x, y, z), [0, 1, 0], {
        colour: dot ? spots : mantle.clone().lerp(tone(0.05, 0.25, 0.6), Math.abs(u) * 1.2),
        glow: (dot ? spots : mantle).clone().multiplyScalar(0.45),
        ao: 1,
        gloss: 0.6,
      });
    }
  }
  for (let s = 0; s < segments; s += 1) {
    for (let k = 0; k < 4; k += 1) {
      const a = first + s * 5 + k;
      builder.quad(a, a + 1, a + 6, a + 5);
    }
  }
}

/**
 * Shells and broken bits of coral on the sand, white and cream and pink: more of them where the
 * current drops them, at the foot of the rock, and none on the rock or against the glass.
 */
function scatter(builder: Builder, width: number, length: number, lumps: readonly Lump[]): void {
  const random = drawer(9191);
  const shells = [tone(0.95, 0.9, 0.82), tone(0.9, 0.78, 0.72), tone(0.86, 0.82, 0.74), tone(0.94, 0.72, 0.7)];
  const feet = lumps.filter((lump) => lump.c[1] - lump.r[1] < 0.06);
  let placed = 0;
  for (let tries = 0; tries < 400 && placed < 90; tries += 1) {
    // Half of them at a rock's foot, the rest anywhere.
    let x: number;
    let z: number;
    if (random() < 0.55 && feet.length > 0) {
      const lump = feet[Math.floor(random() * feet.length)]!;
      const around = random() * Math.PI * 2;
      const out = 1.05 + random() * 0.45;
      x = lump.c[0] + Math.cos(around) * lump.r[0] * out;
      z = lump.c[2] + Math.sin(around) * lump.r[2] * out;
    } else {
      x = (random() - 0.5) * width;
      z = (random() - 0.5) * length;
    }
    if (Math.abs(x) > width / 2 - 0.025 || Math.abs(z) > length / 2 - 0.14) continue;
    const ground = new Vector3(x, sandHeight(x, z, lumps), z);
    if (lumps.some((lump) => insideLump(lump, ground, 0.012))) continue;
    const colour = shells[Math.floor(random() * shells.length)]!.clone().multiplyScalar(0.85 + random() * 0.15);
    const yaw = random() * Math.PI * 2;
    if (random() < 0.45) {
      // A shell, half sunk: a low ribbed dome, tipped a little.
      const r = 0.005 + random() * 0.007;
      const n = new Vector3((random() - 0.5) * 0.6, 1, (random() - 0.5) * 0.6).normalize();
      const ribs = 7 + Math.floor(random() * 6);
      disc(builder, ground.clone().addScaledVector(n, -0.001), n, r, (t, angle) => ({
        colour: colour.clone().multiplyScalar(0.8 + 0.2 * Math.cos(angle * ribs + yaw)),
        ao: 0.75 + 0.25 * (1 - t),
        gloss: 0.3,
        relief: 0.2,
      }), 0.55, 10);
    } else {
      // A piece of a branch of coral, lying where it fell.
      const half = 0.008 + random() * 0.012;
      const along = new Vector3(Math.cos(yaw), (random() - 0.5) * 0.3, Math.sin(yaw)).multiplyScalar(half);
      const radius = 0.0025 + random() * 0.002;
      const middle = ground.clone().add(new Vector3(0, radius * 0.6, 0));
      tube(builder, [middle.clone().sub(along), middle, middle.clone().add(along)], [radius, radius * 1.1, radius * 0.9], 5, () => ({ colour, ao: 0.8, gloss: 0.1, relief: 0.6 }), true);
    }
    placed += 1;
  }
}

// -- the reef --------------------------------------------------------------------------------------

/** Something a fish keeps clear of that is not rock: a coral, as a ball. */
export interface Bulk {
  readonly c: Vector3;
  readonly r: number;
}

/** Where a shrimp stands: on the rock, its back to the light. */
export interface Perch {
  readonly p: Vector3;
  readonly n: Vector3;
  /** Which way along the rock it faces (radians about its normal). */
  readonly turn: number;
}

export interface Reef {
  /** Rock, sand and the machines: closed shapes, drawn from the front. */
  readonly geometry: BufferGeometry;
  /** Corals, the anemone, the clam, the open machines: drawn from both sides. */
  readonly life: BufferGeometry;
  /** The rock, for whatever swims to keep out of. */
  readonly lumps: readonly Lump[];
  /** The corals, likewise (the anemone is not one of them: the clownfish live in it). */
  readonly bulks: readonly Bulk[];
  /** The middle of the anemone's crown: home to the clownfish. */
  readonly anemone: Vector3;
  /** Where the small fish hide when startled: under the arch, in the crevices. */
  readonly hides: readonly Vector3[];
  /** Where the royal gramma keeps (by a ledge), and the firefish (over the sand by its hole). */
  readonly ledge: Vector3;
  readonly burrow: Vector3;
  /** Where the cleaner shrimp stand. */
  readonly perches: readonly Perch[];
  /** The mouth of the nozzle the water comes back by, and the way it points: where the fine bubbles come from. */
  readonly nozzle: { readonly p: Vector3; readonly d: Vector3 };
  /** What stands highest over each cell of the floor: what the fish are shaded by as they swim. */
  readonly tops: TopMap;
}

/**
 * Lets the page go for a moment: a frame can be drawn, a key read. Where the browser can say so
 * (scheduler.yield), the work comes back first in line; elsewhere, after a timer (which a browser
 * holds back four milliseconds once timers nest).
 */
function pause(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return scheduler?.yield ? scheduler.yield() : new Promise((resolve) => setTimeout(resolve, 0));
}

/** Where the lamp is when nobody says: a hand and a half over the water, most of the tank's length. */
const lampOver = (length: number, depth: number): Lamp => ({ height: depth + 0.3, length: length * 0.8 });

/** The tank's whole reef, for water `width` across, `length` along and `depth` deep, under `lamp`. Deterministic. */
export function buildReef(width: number, length: number, depth: number, lamp = lampOver(length, depth)): Reef {
  const steps = growReef(width, length, depth, lamp);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/**
 * The same, a step at a time with the page let go between steps (a few tens of milliseconds
 * each, rather than a fifth of a second in one): it is made while the lift is on its way.
 */
export async function buildReefSoon(width: number, length: number, depth: number, lamp = lampOver(length, depth), signal?: AbortSignal): Promise<Reef> {
  const steps = growReef(width, length, depth, lamp);
  let step = steps.next();
  while (!step.done) {
    await pause();
    signal?.throwIfAborted();
    step = steps.next();
  }
  return step.value;
}

function* growReef(width: number, length: number, depth: number, lamp: Lamp): Generator<void, Reef, void> {
  const builder = new Builder();
  // The layout is drawn for a tank of 0.69 by 2.67 m and stretched to this one.
  const sx = width / 0.69;
  const sz = length / 2.67;
  const sy = Math.min(1, depth / 0.59);
  const L = (c: V3, r: V3, yaw: number, seed: number, fine = false): Lump => ({ c: [c[0] * sx, c[1] * sy, c[2] * sz], r: [r[0] * sx, r[1] * sy, r[2] * sz], yaw, seed, fine });

  // The taller island (A), towards the near end.
  const tower = [
    L([0.0, 0.11, -0.6], [0.19, 0.12, 0.27], 0.2, 1),
    L([-0.05, 0.24, -0.7], [0.13, 0.11, 0.17], 0.7, 2),
    L([0.06, 0.27, -0.5], [0.11, 0.1, 0.13], -0.4, 3),
    L([0.0, 0.38, -0.62], [0.085, 0.07, 0.11], 1.1, 4),
    L([-0.11, 0.16, -0.36], [0.08, 0.07, 0.11], 0.3, 5),
    L([0.1, 0.09, -0.88], [0.1, 0.08, 0.12], -0.8, 6),
    L([-0.08, 0.06, -0.97], [0.07, 0.05, 0.07], 0.5, 7, true),
  ];
  // The lower island (B), an arch, towards the far end.
  const arch = [
    L([-0.02, 0.1, 0.4], [0.16, 0.11, 0.17], -0.3, 11),
    L([0.03, 0.1, 0.94], [0.15, 0.1, 0.17], 0.6, 12),
    L([0.0, 0.25, 0.67], [0.1, 0.085, 0.27], 0.05, 13),
    L([0.04, 0.33, 0.76], [0.075, 0.055, 0.1], 0.9, 14),
    L([-0.07, 0.2, 0.46], [0.08, 0.07, 0.09], -0.6, 15),
    L([0.17, 0.06, 1.1], [0.06, 0.045, 0.07], 0.2, 16, true),
  ];
  // Stones in the channel between them.
  const stones = [L([0.12, 0.04, 0.05], [0.05, 0.035, 0.06], 0.4, 21, true), L([-0.13, 0.035, -0.15], [0.04, 0.03, 0.05], 1.3, 22, true)];
  // Rock is never four boulders: smaller pieces lie on and against the big ones, and rubble at
  // their feet. Placed by a seeded draw over each island's lumps, kept off the glass.
  const extras: Lump[] = [];
  {
    const random = drawer(5150);
    const margin = 0.03;
    const sprinkle = (anchors: readonly Lump[], count: number, small: number, large: number, rise: [number, number], seed: number) => {
      for (let k = 0; k < count; k += 1) {
        const anchor = anchors[Math.floor(random() * anchors.length)]!;
        const theta = random() * Math.PI * 2;
        const up = rise[0] + random() * (rise[1] - rise[0]);
        const flat = Math.sqrt(Math.max(0, 1 - up * up));
        const reach = 0.85 + random() * 0.25;
        const size = (small + random() * (large - small)) * Math.min(sx, sz);
        const r: V3 = [size * (0.8 + 0.5 * random()), size * (0.55 + 0.4 * random()), size * (0.8 + 0.6 * random())];
        const limit = width / 2 - r[0] * 1.35 - margin;
        // Clear of the glass, and of the overflow and the pump at the ends.
        const along = length / 2 - r[2] * 1.35 - 0.13;
        // Nothing of it nearer the surface than a hand: corals grow on top.
        const c: V3 = [
          Math.max(-limit, Math.min(limit, anchor.c[0] + Math.cos(theta) * flat * anchor.r[0] * reach)),
          Math.min(depth - 0.14 - r[1] * 1.3, Math.max(r[1] * 0.4, anchor.c[1] + up * anchor.r[1] * reach)),
          Math.max(-along, Math.min(along, anchor.c[2] + Math.sin(theta) * flat * anchor.r[2] * reach)),
        ];
        extras.push({ c, r, yaw: random() * Math.PI, seed: seed + k, fine: size < 0.05 });
      }
    };
    sprinkle([...tower.slice(0, 4), tower[5]!], 14, 0.045, 0.085, [0.15, 0.9], 200);
    sprinkle(arch.slice(0, 4), 11, 0.04, 0.08, [0.15, 0.9], 300);
    // Rubble at the feet of both.
    sprinkle([...tower.slice(0, 2), ...tower.slice(5, 6), ...arch.slice(0, 2)], 12, 0.025, 0.045, [-0.6, -0.3], 400);
  }
  const lumps = [...tower, ...arch, ...stones, ...extras];

  makeSand(builder, width, length, lumps);
  yield;
  const made: MadeLump[] = [];
  let since = 0;
  for (const lump of lumps) {
    const piece = makeLump(builder, lump);
    made.push(piece);
    if ((since += piece.count) > 8000) {
      since = 0;
      yield;
    }
  }
  // The rock and the sand from above, to colour the rock by where the light falls on it.
  const bare = new TopMap(width, length);
  builder.raster(bare);
  yield* colourRock(builder, made, bare);
  const [A1, A2, A3, A4, A5, A6, A7] = made.slice(0, 7) as [MadeLump, MadeLump, MadeLump, MadeLump, MadeLump, MadeLump, MadeLump];
  const [B1, B2, B3, B4, B5] = made.slice(7, 12) as [MadeLump, MadeLump, MadeLump, MadeLump, MadeLump];
  const [S1] = made.slice(13) as [MadeLump];

  // Everything alive goes in a mesh of its own: thin, open, seen from both sides.
  const life = new Builder();
  const bulks: Bulk[] = [];
  const at = (made: MadeLump, direction: V3) => surfaceOf(builder, made, direction);
  const keep = (c: Vector3, r: number) => bulks.push({ c: c.clone(), r });

  // Island A: Acropora on its crown, plates on its flanks, a brain coral low down, a torch coral,
  // zoanthids, and a sea fan at its end.
  {
    const crown = at(A4, [0, 1, 0.1]);
    acropora(life, crown.p, crown.n, 0.24, tone(0.5, 0.42, 0.55), tone(0.72, 0.84, 1.0), tone(0.25, 0.4, 0.85), 101, depth - 0.03, 4);
    keep(crown.p.clone().add(new Vector3(0, 0.07, 0)), 0.1);
    const second = at(A3, [0.5, 1, 0.4]);
    acropora(life, second.p, second.n, 0.15, tone(0.42, 0.5, 0.36), tone(0.68, 0.95, 0.55), tone(0.3, 0.7, 0.15), 102, depth - 0.03);
    keep(second.p.clone().add(new Vector3(0, 0.05, 0)), 0.07);
    const flank = at(A3, [1, 0.35, 0.1]);
    tiers(life, flank, 3, 0.085, tone(0.82, 0.34, 0.14), tone(0.98, 0.62, 0.32), tone(0.35, 0.12, 0.03), 103);
    keep(flank.p, 0.07);
    const other = at(A2, [-1, 0.3, -0.2]);
    tiers(life, other, 2, 0.075, tone(0.5, 0.28, 0.58), tone(0.88, 0.6, 0.9), tone(0.35, 0.15, 0.45), 104);
    keep(other.p, 0.06);
    const low = at(A1, [0.75, 0.45, -0.35]);
    brain(life, low.p.clone().add(low.n.clone().multiplyScalar(-0.01)), low.n, 0.055, 105);
    keep(low.p, 0.055);
    const torch = at(A2, [-0.3, 1, -0.4]);
    tentacles(life, torch.p, torch.n, { count: 32, spread: 0.55, length: 0.075, radius: 0.0042, ring: 0.035, stem: tone(0.5, 0.42, 0.3), tip: tone(0.78, 0.95, 0.42), glow: tone(0.4, 0.7, 0.1), sway: 0.016, bulb: 0.35, seed: 106 });
    keep(torch.p.clone().add(torch.n.clone().multiplyScalar(0.05)), 0.07);
    zoanthids(life, at(A6, [0.3, 1, 0.1]), 30, tone(0.95, 0.55, 0.15), tone(0.3, 0.9, 0.5), tone(0.45, 0.6, 0.1), 107);
    zoanthids(life, at(A1, [-0.7, 0.6, 0.35]), 24, tone(0.2, 0.75, 0.75), tone(0.95, 0.4, 0.2), tone(0.1, 0.5, 0.4), 108);
    const fan = at(A7, [0, 1, -0.2]);
    seaFan(life, fan.p, 0.2 * sy, tone(0.55, 0.16, 0.62), 109);
  }
  // Island B: the anemone, a toadstool on the crown, a green staghorn, plates, zoanthids.
  const anemoneRock = at(B5, [-0.35, 1, 0.1]);
  {
    const n = anemoneRock.n.clone().lerp(new Vector3(0, 1, 0), 0.5).normalize();
    const foot = anemoneRock.p.clone();
    const mouth = foot.clone().add(n.clone().multiplyScalar(0.02));
    tube(life, [foot, mouth], [0.03, 0.034], 10, () => ({ colour: tone(0.62, 0.42, 0.36), ao: 0.6, gloss: 0.3 }), false);
    disc(life, mouth, n, 0.036, (r) => ({ colour: tone(0.55, 0.62, 0.4).lerp(tone(0.85, 0.5, 0.45), r), glow: tone(0.2, 0.45, 0.15).multiplyScalar(0.4), ao: 0.8, gloss: 0.5 }), 0.1, 16);
    tentacles(life, mouth, n, { count: 110, spread: 0.85, length: 0.065, radius: 0.0055, ring: 0.036, stem: tone(0.72, 0.5, 0.42), tip: tone(0.95, 0.42, 0.52), glow: tone(0.35, 0.12, 0.2), sway: 0.02, bulb: 0.55, seed: 110 });
  }
  const crownB = at(B4, [0, 1, 0]);
  toadstool(life, crownB.p, crownB.n, 0.075, 111);
  keep(crownB.p.clone().add(new Vector3(0, 0.06, 0)), 0.085);
  const staghorn = at(B2, [0.45, 1, 0.25]);
  acropora(life, staghorn.p, staghorn.n, 0.19, tone(0.4, 0.46, 0.3), tone(0.6, 0.92, 0.4), tone(0.3, 0.75, 0.15), 112, depth - 0.03, 4);
  keep(staghorn.p.clone().add(new Vector3(0, 0.05, 0)), 0.08);
  const plateB = at(B2, [1, 0.25, -0.3]);
  tiers(life, plateB, 3, 0.07, tone(0.3, 0.5, 0.3), tone(0.62, 0.86, 0.45), tone(0.18, 0.5, 0.15), 113);
  keep(plateB.p, 0.06);
  const plateC = at(B3, [-1, 0.5, 0.2]);
  tiers(life, plateC, 2, 0.06, tone(0.85, 0.5, 0.18), tone(0.98, 0.8, 0.35), tone(0.4, 0.3, 0.05), 114);
  keep(plateC.p, 0.05);
  zoanthids(life, at(B1, [0.7, 0.55, -0.3]), 28, tone(0.9, 0.3, 0.45), tone(0.98, 0.85, 0.25), tone(0.4, 0.3, 0.05), 115);
  zoanthids(life, at(B2, [-0.6, 0.6, 0.3]), 22, tone(0.35, 0.95, 0.4), tone(0.2, 0.4, 0.9), tone(0.15, 0.6, 0.2), 116);

  yield;
  // More life over the smaller rock: a reef in a tank this size is crowded. Three rounds over the
  // pieces: their tops (stony corals, plates, Euphyllia, soft trees), then their tops again, then
  // the faces they turn to the glass (mushrooms, Acans, zoanthids: what grows lower, in less light).
  {
    const random = drawer(6060);
    const taken: Vector3[] = bulks.map((bulk) => bulk.c.clone());
    const acros: [Color, Color, Color][] = [
      [tone(0.5, 0.38, 0.55), tone(0.82, 0.72, 1.0), tone(0.35, 0.25, 0.8)],
      [tone(0.4, 0.5, 0.32), tone(0.72, 0.95, 0.5), tone(0.3, 0.75, 0.15)],
      [tone(0.35, 0.45, 0.6), tone(0.58, 0.78, 1.0), tone(0.15, 0.35, 0.9)],
      [tone(0.6, 0.55, 0.4), tone(0.96, 0.9, 0.58), tone(0.45, 0.45, 0.1)],
      [tone(0.6, 0.4, 0.45), tone(1.0, 0.66, 0.76), tone(0.55, 0.2, 0.35)],
    ];
    const faces = [tone(0.95, 0.55, 0.15), tone(0.2, 0.75, 0.75), tone(0.9, 0.3, 0.45), tone(0.35, 0.95, 0.4)];
    const shrooms: [Color, Color][] = [
      [tone(0.25, 0.42, 0.88), tone(0.1, 0.25, 0.75)],
      [tone(0.78, 0.2, 0.28), tone(0.5, 0.1, 0.14)],
      [tone(0.35, 0.8, 0.45), tone(0.12, 0.55, 0.15)],
      [tone(0.9, 0.55, 0.2), tone(0.45, 0.22, 0.03)],
    ];
    const acanColours: [Color, Color, Color][] = [
      [tone(0.95, 0.35, 0.25), tone(0.35, 0.75, 0.3), tone(0.45, 0.12, 0.06)],
      [tone(0.4, 0.95, 0.45), tone(0.55, 0.15, 0.4), tone(0.18, 0.6, 0.12)],
      [tone(0.95, 0.75, 0.25), tone(0.5, 0.2, 0.15), tone(0.42, 0.3, 0.04)],
    ];
    let added = 0;
    for (let round = 0; round < 3 && added < 44; round += 1) {
      const sideways = round === 2;
      for (const piece of made.slice(15)) {
        if (added >= 44) break;
        const small = Boolean(piece.lump.fine) || piece.lump.c[1] < 0.08;
        if (small && !sideways) continue;
        // Sideways: the face it turns to the nearer long glass.
        const toward: V3 = sideways ? [Math.sign(piece.lump.c[0]) || 1, 0.35, random() - 0.5] : [random() - 0.5, 1, random() - 0.5];
        const spot = at(piece, toward);
        if (spot.p.y > depth - 0.16 || spot.p.y < 0.07 || taken.some((c) => c.distanceTo(spot.p) < 0.065)) continue;
        const pick = random();
        const seed = 700 + added * 11;
        let reach = 0.06;
        if (sideways) {
          if (pick < 0.4) {
            const [colour, glow] = shrooms[Math.floor(random() * shrooms.length)]!;
            mushrooms(life, spot, 5 + Math.floor(random() * 5), colour, glow, seed);
          } else if (pick < 0.7) {
            const [ring, middle, glow] = acanColours[Math.floor(random() * acanColours.length)]!;
            acans(life, spot, 7 + Math.floor(random() * 6), ring, middle, glow, seed);
            reach = 0.045;
          } else {
            const face = faces[Math.floor(random() * faces.length)]!;
            zoanthids(life, spot, 18, face, tone(0.98, 0.85, 0.3), face.clone().multiplyScalar(0.45), seed);
          }
        } else if (pick < 0.34) {
          const [stem, tip, glow] = acros[Math.floor(random() * acros.length)]!;
          acropora(life, spot.p, spot.n, 0.1 + random() * 0.07, stem, tip, glow, seed, depth - 0.03);
          reach = 0.07;
        } else if (pick < 0.5) {
          const warm = random() < 0.5;
          tiers(life, spot, 2, 0.05 + random() * 0.02, warm ? tone(0.78, 0.4, 0.2) : tone(0.4, 0.3, 0.55), warm ? tone(0.98, 0.7, 0.4) : tone(0.8, 0.62, 0.92), warm ? tone(0.3, 0.12, 0.02) : tone(0.3, 0.15, 0.45), seed);
        } else if (pick < 0.64) {
          // Frogspawn or hammer: Euphyllia with fat, branching tips.
          const green = random() < 0.6;
          tentacles(life, spot.p, spot.n, { count: 26, spread: 0.6, length: 0.05, radius: 0.0045, ring: 0.03, stem: tone(0.45, 0.42, 0.32), tip: green ? tone(0.6, 0.92, 0.55) : tone(0.85, 0.65, 0.45), glow: green ? tone(0.25, 0.6, 0.2) : tone(0.3, 0.2, 0.05), sway: 0.012, bulb: 0.7, seed });
        } else if (pick < 0.76) {
          // A Kenya tree: a soft coral of thin pale stalks with fluffy tips, that leans with the current.
          tentacles(life, spot.p, spot.n, { count: 16, spread: 0.5, length: 0.075, radius: 0.0032, ring: 0.014, stem: tone(0.72, 0.66, 0.58), tip: tone(0.86, 0.7, 0.74), glow: tone(0.08, 0.05, 0.06), sway: 0.022, bulb: 1.3, seed });
        } else if (pick < 0.9) {
          const face = faces[Math.floor(random() * faces.length)]!;
          zoanthids(life, spot, 18, face, tone(0.98, 0.85, 0.3), face.clone().multiplyScalar(0.45), seed);
        } else {
          brain(life, spot.p.clone().addScaledVector(spot.n, -0.008), spot.n, 0.035 + random() * 0.015, seed);
          reach = 0.045;
        }
        taken.push(spot.p.clone());
        keep(spot.p.clone().addScaledVector(spot.n, reach * 0.5), reach);
        added += 1;
      }
    }
  }

  yield;
  // Mushrooms on the stone in the channel.
  {
    const random = drawer(117);
    for (let k = 0; k < 5; k += 1) {
      const spot = at(S1, [random() - 0.5, 1, random() - 0.5]);
      const blue = k % 2 === 0;
      const r = 0.018 + random() * 0.012;
      disc(life, spot.p.clone().add(spot.n.clone().multiplyScalar(0.003)), spot.n, r, (t, angle) => ({
        colour: (blue ? tone(0.2, 0.4, 0.85) : tone(0.75, 0.18, 0.25)).clone().multiplyScalar(0.75 + 0.25 * Math.cos(angle * 9) * t),
        glow: (blue ? tone(0.1, 0.25, 0.7) : tone(0.5, 0.1, 0.12)).clone().multiplyScalar(0.4 * t),
        ao: 0.9,
        gloss: 0.5,
      }), 0.2, 16);
    }
    keep(new Vector3(...S1.lump.c).add(new Vector3(0, 0.04, 0)), 0.07);
  }
  // What lies on the sand: shells and bits of broken coral, most of them by the rock.
  scatter(life, width, length, lumps);
  // A giant clam in the sand of the channel.
  const clamAt = new Vector3(-0.15 * sx, 0, 0.15 * sz);
  clamAt.y = sandHeight(clamAt.x, clamAt.z, lumps) - 0.008;
  clam(life, clamAt, 0.4, 0.1, 118);
  keep(clamAt.clone().add(new Vector3(0, 0.02, 0)), 0.06);

  // The silicone at the glass's inner corners: a dark bead up each of them.
  for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const x = (cx * width) / 2;
    const z = (cz * length) / 2;
    box(builder, [Math.min(x, x - cx * 0.006), 0, Math.min(z, z - cz * 0.006)], [Math.max(x, x - cx * 0.006), depth + 0.02, Math.max(z, z - cz * 0.006)], { colour: tone(0.09, 0.1, 0.1), ao: 1, gloss: 0.6 });
  }

  // The machines. At the far end: the overflow (a black box against the end glass, its top a
  // comb the water spills through) and on it the two nozzles the water comes back by.
  const black: Finish = { colour: tone(0.035, 0.035, 0.04), ao: 1, gloss: 0.55 };
  const end = length / 2;
  const top = depth + 0.012;
  box(builder, [-0.11 * sx, 0, end - 0.1], [0.11 * sx, top - 0.05, end], black);
  for (let tooth = 0; tooth <= 10; tooth += 1) {
    const x = -0.11 * sx + (tooth / 10) * 0.22 * sx;
    box(builder, [x - 0.004, top - 0.05, end - 0.1], [x + 0.004, top, end - 0.094], black);
  }
  box(builder, [-0.11 * sx, top - 0.05, end - 0.1], [-0.104 * sx, top, end], black);
  box(builder, [0.104 * sx, top - 0.05, end - 0.1], [0.11 * sx, top, end], black);
  const nozzles: { p: Vector3; d: Vector3 }[] = [];
  for (const side of [-1, 1]) {
    const start = new Vector3(side * 0.06 * sx, top - 0.02, end - 0.11);
    const bend = start.clone().add(new Vector3(side * 0.012, -0.03, -0.025));
    const mouth = bend.clone().add(new Vector3(side * 0.014, -0.012, -0.035));
    tube(life, [start, bend, mouth], [0.009, 0.0085, 0.008], 8, () => black, false);
    nozzles.push({ p: mouth, d: mouth.clone().sub(bend).normalize() });
  }
  // At the near end: a pump on the glass, round, with a grille.
  {
    const glassAt = -length / 2;
    const centre = new Vector3(0.14 * sx, depth * 0.66, glassAt + 0.005);
    const face = centre.clone().add(new Vector3(0, 0, 0.034));
    tube(life, [centre, face], [0.034, 0.032], 16, () => black, false);
    disc(life, face, new Vector3(0, 0, 1), 0.032, (r, angle) => ({ colour: tone(0.06, 0.06, 0.07).multiplyScalar(r > 0.85 ? 2.2 : Math.cos(angle * 12) > 0.4 ? 1.6 : 1), ao: 1, gloss: 0.5 }), 0.05, 24);
    keep(face, 0.05);
  }

  // Cleaner shrimp: on the open faces of the rock that look towards the long glass.
  const perch = (made: MadeLump, direction: V3, turn: number): Perch => {
    const spot = at(made, direction);
    return { p: spot.p.clone().add(spot.n.clone().multiplyScalar(0.004)), n: spot.n.clone(), turn };
  };
  const perches = [perch(A1, [0.85, 0.15, 0.25], 0.6), perch(B1, [0.9, 0.2, -0.25], -0.4)];

  // Everything is made: how much of the lamp gets to each part of it, past everything else.
  yield;
  const tops = new TopMap(width, length);
  builder.raster(tops);
  life.raster(tops);
  yield;
  yield* builder.light(tops, lamp);
  yield* life.light(tops, lamp, FEW_LAMP_POINTS);

  const nearAnemone = anemoneRock.p.clone().add(anemoneRock.n.clone().lerp(new Vector3(0, 1, 0), 0.5).normalize().multiplyScalar(0.07));
  const ledgeRock = at(A5, [-0.8, -0.1, 0.4]);
  const burrowAt = new Vector3(0.16 * sx, 0, 0.18 * sz);
  burrowAt.y = sandHeight(burrowAt.x, burrowAt.z, lumps) + 0.05;
  // A place a fish keeps to is in open water: out of any rock it ended up in, and over the sand.
  const open = (point: Vector3): Vector3 => {
    for (let round = 0; round < 60; round += 1) {
      point.y = Math.max(point.y, sandHeight(point.x, point.z, lumps) + 0.03);
      point.x = Math.max(-width / 2 + 0.04, Math.min(width / 2 - 0.04, point.x));
      const inside = lumps.find((lump) => insideLump(lump, point, 0.02));
      if (!inside) break;
      // Out of the rock — sideways, where the way out is into the sand.
      const way = outOfLump(inside, point);
      if (point.y < sandHeight(point.x, point.z, lumps) + 0.04 && way.y < 0) way.setY(0).normalize();
      point.addScaledVector(way, 0.01);
    }
    return point;
  };
  return {
    geometry: builder.geometry(),
    life: life.geometry(),
    lumps,
    bulks,
    anemone: open(nearAnemone),
    hides: [
      open(new Vector3(0, 0.12 * sy, 0.67 * sz)),
      open(ledgeRock.p.clone().add(ledgeRock.n.clone().multiplyScalar(0.04)).setY(Math.max(0.1, ledgeRock.p.y - 0.03))),
      open(at(A1, [0.6, -0.2, 0.7]).p.clone().add(new Vector3(0.04, 0.02, 0))),
    ],
    ledge: open(ledgeRock.p.clone().add(ledgeRock.n.clone().multiplyScalar(0.05))),
    burrow: open(burrowAt),
    perches,
    nozzle: nozzles[0]!,
    tops,
  };
}
