import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Euler, ExtrudeGeometry, Matrix4, Quaternion, Shape, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * How the machine's hardware is put together (the arms, the coils, the pit's structure, the
 * command post): many small pieces — chamfered blocks, rods, plates — merged into one geometry
 * for each thing that moves as one, every vertex saying what it is made of (`tone`, shading.ts
 * TONE), which rigid part it belongs to (`part`) and where fine ridges run across it (`ridge`).
 * One geometry is one draw: the detail costs triangles, never draw calls.
 */

const ONE = new Vector3(1, 1, 1);

/** A place for a piece: moved to (x, y, z) after being turned (rx, ry, rz), in that order of axes. */
export function at(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Matrix4 {
  return new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, "XYZ")), ONE);
}

/** A plain block, its edges sharp. */
export function box(width: number, height: number, depth: number): BufferGeometry {
  return new BoxGeometry(width, height, depth);
}

/** A block with every edge chamfered by `cut`: its faces catch the light one by one. */
export function chamfered(width: number, height: number, depth: number, cut: number): BufferGeometry {
  const w = width / 2;
  const h = height / 2;
  const c = Math.min(cut, w * 0.49, h * 0.49, depth * 0.245);
  const shape = new Shape();
  shape.moveTo(-w + c, -h);
  shape.lineTo(w - c, -h);
  shape.lineTo(w, -h + c);
  shape.lineTo(w, h - c);
  shape.lineTo(w - c, h);
  shape.lineTo(-w + c, h);
  shape.lineTo(-w, h - c);
  shape.lineTo(-w, -h + c);
  shape.closePath();
  const body = depth - 2 * c;
  const geometry = new ExtrudeGeometry(shape, { depth: body, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: 1, curveSegments: 1 });
  geometry.translate(0, 0, -body / 2);
  return geometry;
}

/** A rod along an axis, centred: a cylinder, or a cone's frustum when the far end has another radius. */
export function rod(radius: number, length: number, axis: "x" | "y" | "z" = "y", sides = 16, far = radius): BufferGeometry {
  const geometry = new CylinderGeometry(far, radius, length, sides, 1, false);
  if (axis === "x") geometry.rotateZ(-Math.PI / 2);
  if (axis === "z") geometry.rotateX(Math.PI / 2);
  return geometry;
}

/** An open band round an axis (no caps): a slit of light, a collar. `turn` is where its arc begins and `sweep` how far round it goes. */
export function band(radius: number, height: number, sides: number, turn = 0, sweep = Math.PI * 2, far = radius): BufferGeometry {
  return new CylinderGeometry(far, radius, height, sides, 1, true, turn, sweep);
}

/**
 * A link of an arm: a slab between two round ends, from a joint at the origin (radius `near`) to
 * one `length` along +x (radius `far`), `thickness` across z, its edges chamfered. Seen from the
 * side it is the fairing of the pictures: wide at the joint it turns on, tapering to the next.
 */
export function link(near: number, far: number, length: number, thickness: number, cut: number): BufferGeometry {
  const lean = Math.acos(Math.min(1, Math.max(-1, (near - far) / length)));
  const shape = new Shape();
  shape.absarc(0, 0, near, lean, Math.PI * 2 - lean, false);
  shape.absarc(length, 0, far, -lean, lean, false);
  shape.closePath();
  const body = thickness - 2 * cut;
  const geometry = new ExtrudeGeometry(shape, { depth: body, bevelEnabled: true, bevelThickness: cut, bevelSize: cut, bevelOffset: -cut, bevelSegments: 1, curveSegments: 26 });
  geometry.translate(0, 0, -body / 2);
  return geometry;
}

/**
 * A profile swept round the vertical axis: `profile` is a line of points (how far out from the
 * axis, how high), swept from `from` to `to` (radians round the axis, 0 along +x towards +z) in
 * `steps`. The profile goes anticlockwise round what it encloses (out, then up, then in): its
 * outside is on the right of the way it goes. `round` gives it the normals of a tube about a
 * centre — a winding, a rail; otherwise each strip is flat across and curved only round the axis.
 */
export function swept(
  profile: readonly (readonly [number, number])[],
  from: number,
  to: number,
  steps: number,
  round?: { out: number; up: number },
): BufferGeometry {
  const strips = profile.length - 1;
  const positions = new Float32Array(strips * steps * 18);
  const normals = new Float32Array(strips * steps * 18);
  let o = 0;
  const put = (out: number, up: number, angle: number, nOut: number, nUp: number) => {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    positions[o] = out * cos;
    positions[o + 1] = up;
    positions[o + 2] = out * sin;
    normals[o] = nOut * cos;
    normals[o + 1] = nUp;
    normals[o + 2] = nOut * sin;
    o += 3;
  };
  for (let s = 0; s < strips; s += 1) {
    const [o0, u0] = profile[s]!;
    const [o1, u1] = profile[s + 1]!;
    // Across the strip, the normal is at a right angle to it, on the side the profile's order puts outside.
    let n0: [number, number];
    let n1: [number, number];
    if (round) {
      const l0 = Math.hypot(o0 - round.out, u0 - round.up) || 1;
      const l1 = Math.hypot(o1 - round.out, u1 - round.up) || 1;
      n0 = [(o0 - round.out) / l0, (u0 - round.up) / l0];
      n1 = [(o1 - round.out) / l1, (u1 - round.up) / l1];
    } else {
      const length = Math.hypot(o1 - o0, u1 - u0) || 1;
      n0 = n1 = [(u1 - u0) / length, -(o1 - o0) / length];
    }
    for (let i = 0; i < steps; i += 1) {
      const a = from + ((to - from) * i) / steps;
      const b = from + ((to - from) * (i + 1)) / steps;
      // Two triangles, wound so that the normal above is their front.
      put(o0, u0, a, n0[0], n0[1]);
      put(o1, u1, b, n1[0], n1[1]);
      put(o0, u0, b, n0[0], n0[1]);
      put(o0, u0, a, n0[0], n0[1]);
      put(o1, u1, a, n1[0], n1[1]);
      put(o1, u1, b, n1[0], n1[1]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  return geometry;
}

/** The points of a circle of `radius` about (`out`, `up`), from `from` to `to` (radians, 0 outwards, a quarter turn up), for a swept tube. */
export function circle(out: number, up: number, radius: number, sides: number, from = 0, to = Math.PI * 2): [number, number][] {
  const points: [number, number][] = [];
  for (let i = 0; i <= sides; i += 1) {
    const a = from + ((to - from) * i) / sides;
    points.push([out + Math.cos(a) * radius, up + Math.sin(a) * radius]);
  }
  return points;
}

/** Pieces gathered into one geometry. Each piece is used up (disposed) as it is added. */
export class Kit {
  private readonly pieces: BufferGeometry[] = [];
  private total = 0;

  /**
   * Adds a piece of a `tone`, put in place by `place` in its part's own frame. `part` is the
   * rigid part it moves with; `ridge` where fine ridges run across it (a number for each vertex,
   * one ridge for each whole number).
   */
  add(geometry: BufferGeometry, tone: number, options: { part?: number; place?: Matrix4; ridge?: (x: number, y: number, z: number) => number } = {}): this {
    const piece = geometry.index ? geometry.toNonIndexed() : geometry;
    if (piece !== geometry) geometry.dispose();
    if (!piece.getAttribute("normal")) piece.computeVertexNormals();
    for (const name of Object.keys(piece.attributes)) if (name !== "position" && name !== "normal") piece.deleteAttribute(name);
    const position = piece.getAttribute("position");
    const count = position.count;
    const ridge = new Float32Array(count);
    // Ridges are told in the piece's own frame, before it is put in place.
    if (options.ridge) for (let i = 0; i < count; i += 1) ridge[i] = options.ridge(position.getX(i), position.getY(i), position.getZ(i));
    if (options.place) piece.applyMatrix4(options.place);
    piece.setAttribute("tone", new BufferAttribute(new Float32Array(count).fill(tone), 1));
    piece.setAttribute("part", new BufferAttribute(new Float32Array(count).fill(options.part ?? 0), 1));
    piece.setAttribute("ridge", new BufferAttribute(ridge, 1));
    this.pieces.push(piece);
    this.total += count;
    return this;
  }

  /** How many vertices have been added: what is added after a mark can be left undrawn on a modest machine. */
  get size(): number {
    return this.total;
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.pieces);
    for (const piece of this.pieces) piece.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error("hardware: nothing to build");
    return merged;
  }
}

/** One end of something strung between two parts: the part, and a point in that part's own frame. */
export interface End {
  readonly part: number;
  readonly at: readonly [number, number, number];
}

/**
 * What hangs between two parts of an arm — hoses with their slack, pistons with their rods —
 * as one geometry the vertex shader draws from the parts' matrices (shading.ts, HW_STRUNG): a
 * vertex is how far along it is, the angle round it and its radius, with the two ends it is
 * strung between. Nothing is rebuilt as the arm moves.
 */
export class Strung {
  private readonly position: number[] = [];
  private readonly fromA: number[] = [];
  private readonly toB: number[] = [];
  private readonly outA: number[] = [];
  private readonly outB: number[] = [];
  private readonly mode: number[] = [];
  private readonly tone: number[] = [];

  /**
   * A hose from `a` to `b`: it leaves `a` along `leave` and arrives at `b` from `arrive` (both in
   * their part's frame; their lengths are its slack), sagging `sag` metres in the middle.
   */
  hose(a: End, leave: readonly [number, number, number], b: End, arrive: readonly [number, number, number], radius: number, tone: number, sag = 0, segments = 14, sides = 7): this {
    for (let i = 0; i < segments; i += 1) {
      for (let j = 0; j < sides; j += 1) {
        const t0 = i / segments;
        const t1 = (i + 1) / segments;
        const a0 = (j / sides) * Math.PI * 2;
        const a1 = ((j + 1) / sides) * Math.PI * 2;
        for (const [t, angle] of [[t0, a0], [t1, a1], [t1, a0], [t0, a0], [t0, a1], [t1, a1]] as const) this.vertex(t, angle, radius, a, b, leave, arrive, sag, 0, tone);
      }
    }
    return this;
  }

  /**
   * A length of rod on the straight line between `a` and `b`: from `start` to `end` metres,
   * measured from `a` (a piston's barrel) or, `fromFar`, back from `b` (its rod). Closed at both ends.
   */
  rod(a: End, b: End, start: number, end: number, radius: number, tone: number, fromFar = false, sides = 10): this {
    const mode = fromFar ? 2 : 1;
    const none = [0, 0, 0] as const;
    for (let j = 0; j < sides; j += 1) {
      const a0 = (j / sides) * Math.PI * 2;
      const a1 = ((j + 1) / sides) * Math.PI * 2;
      // Seen from outside the winding turns the other way when it is measured back from the far end.
      const wall = fromFar
        ? ([[start, a0, radius], [end, a0, radius], [end, a1, radius], [start, a0, radius], [end, a1, radius], [start, a1, radius]] as const)
        : ([[start, a0, radius], [end, a1, radius], [end, a0, radius], [start, a0, radius], [start, a1, radius], [end, a1, radius]] as const);
      for (const [s, angle, r] of wall) this.vertex(s, angle, r, a, b, none, none, 0, mode, tone);
      const caps = fromFar
        ? ([[end, a1, radius], [end, a0, radius], [end, a0, 0], [start, a0, radius], [start, a1, radius], [start, a0, 0]] as const)
        : ([[end, a0, radius], [end, a1, radius], [end, a0, 0], [start, a1, radius], [start, a0, radius], [start, a0, 0]] as const);
      for (const [s, angle, r] of caps) this.vertex(s, angle, r, a, b, none, none, 0, mode, tone);
    }
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.position), 3));
    geometry.setAttribute("fromA", new BufferAttribute(new Float32Array(this.fromA), 4));
    geometry.setAttribute("toB", new BufferAttribute(new Float32Array(this.toB), 4));
    geometry.setAttribute("outA", new BufferAttribute(new Float32Array(this.outA), 4));
    geometry.setAttribute("outB", new BufferAttribute(new Float32Array(this.outB), 3));
    geometry.setAttribute("mode", new BufferAttribute(new Float32Array(this.mode), 1));
    geometry.setAttribute("tone", new BufferAttribute(new Float32Array(this.tone), 1));
    return geometry;
  }

  private vertex(
    along: number,
    angle: number,
    radius: number,
    a: End,
    b: End,
    leave: readonly [number, number, number],
    arrive: readonly [number, number, number],
    sag: number,
    mode: number,
    tone: number,
  ): void {
    this.position.push(along, angle, radius);
    this.fromA.push(a.at[0], a.at[1], a.at[2], a.part);
    this.toB.push(b.at[0], b.at[1], b.at[2], b.part);
    this.outA.push(leave[0], leave[1], leave[2], sag);
    this.outB.push(arrive[0], arrive[1], arrive[2]);
    this.mode.push(mode);
    this.tone.push(tone);
  }
}

/**
 * The flat end of a swept tube: a washer between two radii about (`out`, `up`), on the upright
 * plane at `angle` round the axis, facing the way the angle grows (`facing` 1) or back (-1).
 */
export function washer(out: number, up: number, inner: number, outer: number, sides: number, angle: number, facing: 1 | -1): BufferGeometry {
  const positions = new Float32Array(sides * 18);
  const normals = new Float32Array(sides * 18);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let o = 0;
  const put = (radius: number, turn: number) => {
    const r = out + Math.cos(turn) * radius;
    positions[o] = r * cos;
    positions[o + 1] = up + Math.sin(turn) * radius;
    positions[o + 2] = r * sin;
    normals[o] = -sin * facing;
    normals[o + 1] = 0;
    normals[o + 2] = cos * facing;
    o += 3;
  };
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * Math.PI * 2;
    const b = ((i + 1) / sides) * Math.PI * 2;
    const quad: [number, number][] = facing === 1 ? [[inner, a], [outer, a], [outer, b], [inner, a], [outer, b], [inner, b]] : [[inner, a], [outer, b], [outer, a], [inner, a], [inner, b], [outer, b]];
    for (const [radius, turn] of quad) put(radius, turn);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  return geometry;
}

/** The same piece with every face flat: a frustum of ten sides read as ten chamfers. */
export function faceted(geometry: BufferGeometry): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.deleteAttribute("normal");
  flat.computeVertexNormals();
  return flat;
}
