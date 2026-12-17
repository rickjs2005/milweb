import { BufferAttribute, BufferGeometry, Vector3 } from "three";

/**
 * Who lives in the tank, and the shape of each: a body lofted from its outline, and its fins.
 * The fish's own frame has its head towards +x, its back towards +y and its side towards z; its
 * length is the whole fish, tail included, in metres.
 *
 * Every vertex says where it is on the fish for the shader that colours and moves it (aFish):
 *   x  how far back from the snout, 0 to 1 at the tip of the tail
 *   y  how high on the body, -1 (belly) to 1 (back) — a fin goes on past 1 or -1
 *   z  which part: 0 body, 1 dorsal fin, 2 anal fin, 3 tail fin, 4 pectoral fin, 5 eye,
 *      6 a shrimp's shell, 7 a shrimp's feelers and legs
 *   w  for a fin, how far out from its root (0..1); for an eye, from its middle; for a body,
 *      how much to the side (1 at the flank)
 */

export const PART = { body: 0, dorsal: 1, anal: 2, caudal: 3, pectoral: 4, eye: 5, shell: 6, whip: 7 } as const;

export const KINDS = ["clown", "tang", "yellow", "chromis", "gramma", "firefish"] as const;
export type FishKind = (typeof KINDS)[number];

/** A point of an outline: how far along the body (0 snout, 1 the root of the tail), and a size there as a fraction of the body's length. */
type Station = readonly [at: number, size: number];

export interface Species {
  readonly kind: FishKind;
  /** What the shader calls it (uKind). */
  readonly index: number;
  /** Whole length, tail fin included (metres), and how much of it the tail fin is. */
  readonly length: number;
  readonly tail: number;
  /** Half the body's height, half its width, and how far its middle is above the fish's axis, along the body. */
  readonly height: readonly Station[];
  readonly width: readonly Station[];
  /** The fins along the back and the belly, as heights over the body's edge. */
  readonly dorsal: readonly Station[];
  readonly anal: readonly Station[];
  readonly caudal: { readonly shape: "round" | "fork" | "lunate"; readonly span: number };
  readonly pectoral: { readonly at: number; readonly length: number; readonly width: number };
  readonly eye: { readonly at: number; readonly rise: number; readonly radius: number };
  /** How fast it swims as a rule (m/s), and its tail beats a second at that speed. */
  readonly cruise: number;
  readonly beat: number;
}

export const SPECIES: Readonly<Record<FishKind, Species>> = {
  // Ocellaris clownfish: a stout orange body, three white bands, round fins edged in black.
  clown: {
    kind: "clown",
    index: 0,
    length: 0.072,
    tail: 0.2,
    height: [[0, 0.02], [0.06, 0.12], [0.22, 0.2], [0.45, 0.21], [0.72, 0.15], [0.92, 0.09], [1, 0.085]],
    width: [[0, 0.02], [0.08, 0.08], [0.3, 0.12], [0.6, 0.1], [0.9, 0.04], [1, 0.03]],
    dorsal: [[0.26, 0], [0.32, 0.09], [0.44, 0.075], [0.52, 0.045], [0.6, 0.11], [0.8, 0.11], [0.93, 0]],
    anal: [[0.58, 0], [0.66, 0.1], [0.84, 0.09], [0.93, 0]],
    caudal: { shape: "round", span: 0.26 },
    pectoral: { at: 0.3, length: 0.17, width: 0.1 },
    eye: { at: 0.12, rise: 0.06, radius: 0.045 },
    cruise: 0.045,
    beat: 3.2,
  },
  // Blue tang: deep, thin, royal blue with its black palette, the tail fin yellow.
  tang: {
    kind: "tang",
    index: 1,
    length: 0.15,
    tail: 0.18,
    height: [[0, 0.025], [0.07, 0.15], [0.25, 0.27], [0.5, 0.28], [0.75, 0.19], [0.92, 0.07], [1, 0.06]],
    width: [[0, 0.02], [0.1, 0.06], [0.35, 0.075], [0.7, 0.05], [1, 0.02]],
    dorsal: [[0.2, 0], [0.28, 0.06], [0.5, 0.08], [0.8, 0.08], [0.93, 0]],
    anal: [[0.45, 0], [0.52, 0.06], [0.8, 0.075], [0.93, 0]],
    caudal: { shape: "lunate", span: 0.42 },
    pectoral: { at: 0.28, length: 0.16, width: 0.08 },
    eye: { at: 0.13, rise: 0.08, radius: 0.04 },
    cruise: 0.1,
    beat: 2.4,
  },
  // Yellow tang: a disc of yellow with a long snout, tall fins all round.
  yellow: {
    kind: "yellow",
    index: 2,
    length: 0.12,
    tail: 0.17,
    height: [[0, 0.02], [0.12, 0.1], [0.3, 0.27], [0.55, 0.3], [0.8, 0.18], [0.94, 0.07], [1, 0.06]],
    width: [[0, 0.015], [0.15, 0.05], [0.4, 0.07], [0.75, 0.05], [1, 0.02]],
    dorsal: [[0.25, 0], [0.33, 0.16], [0.55, 0.18], [0.8, 0.11], [0.95, 0]],
    anal: [[0.4, 0], [0.5, 0.15], [0.75, 0.12], [0.94, 0]],
    caudal: { shape: "fork", span: 0.3 },
    pectoral: { at: 0.32, length: 0.13, width: 0.07 },
    eye: { at: 0.2, rise: 0.1, radius: 0.04 },
    cruise: 0.075,
    beat: 2.6,
  },
  // Green chromis: small, slender, blue-green and glinting, its tail deeply forked.
  chromis: {
    kind: "chromis",
    index: 3,
    length: 0.055,
    tail: 0.24,
    height: [[0, 0.02], [0.08, 0.12], [0.3, 0.19], [0.55, 0.18], [0.85, 0.1], [1, 0.07]],
    width: [[0, 0.02], [0.1, 0.07], [0.35, 0.09], [0.75, 0.06], [1, 0.03]],
    dorsal: [[0.3, 0], [0.36, 0.1], [0.6, 0.09], [0.85, 0.08], [0.93, 0]],
    anal: [[0.6, 0], [0.66, 0.08], [0.88, 0.06], [0.94, 0]],
    caudal: { shape: "fork", span: 0.34 },
    pectoral: { at: 0.3, length: 0.15, width: 0.08 },
    eye: { at: 0.12, rise: 0.05, radius: 0.055 },
    cruise: 0.06,
    beat: 4,
  },
  // Royal gramma: purple in front, yellow behind, a black spot on its dorsal fin.
  gramma: {
    kind: "gramma",
    index: 4,
    length: 0.065,
    tail: 0.2,
    height: [[0, 0.02], [0.08, 0.1], [0.3, 0.15], [0.6, 0.14], [0.88, 0.08], [1, 0.07]],
    width: [[0, 0.02], [0.1, 0.06], [0.4, 0.08], [0.8, 0.05], [1, 0.03]],
    dorsal: [[0.25, 0], [0.3, 0.08], [0.6, 0.09], [0.85, 0.1], [0.94, 0]],
    anal: [[0.55, 0], [0.62, 0.08], [0.88, 0.07], [0.94, 0]],
    caudal: { shape: "round", span: 0.22 },
    pectoral: { at: 0.28, length: 0.15, width: 0.07 },
    eye: { at: 0.11, rise: 0.05, radius: 0.05 },
    cruise: 0.03,
    beat: 3.4,
  },
  // Firefish: a slender white dart with a red tail, its first dorsal spine a tall filament.
  firefish: {
    kind: "firefish",
    index: 5,
    length: 0.065,
    tail: 0.17,
    height: [[0, 0.02], [0.08, 0.075], [0.3, 0.1], [0.65, 0.09], [0.9, 0.06], [1, 0.05]],
    width: [[0, 0.02], [0.1, 0.05], [0.4, 0.06], [0.8, 0.04], [1, 0.025]],
    dorsal: [[0.18, 0], [0.2, 0.42], [0.23, 0.05], [0.45, 0.07], [0.88, 0.09], [0.95, 0]],
    anal: [[0.5, 0], [0.56, 0.07], [0.88, 0.07], [0.95, 0]],
    caudal: { shape: "round", span: 0.2 },
    pectoral: { at: 0.26, length: 0.14, width: 0.06 },
    eye: { at: 0.1, rise: 0.04, radius: 0.06 },
    cruise: 0.02,
    beat: 4.2,
  },
};

/** A shrimp is drawn by the fish's shader too: its number there. */
export const SHRIMP_INDEX = 6;

/** The value of an outline at `at`, eased between its stations. */
function outline(stations: readonly Station[], at: number): number {
  if (at <= stations[0]![0]) return stations[0]![1];
  for (let k = 1; k < stations.length; k += 1) {
    const [a0, v0] = stations[k - 1]!;
    const [a1, v1] = stations[k]!;
    if (at <= a1) {
      const t = (at - a0) / Math.max(a1 - a0, 1e-6);
      const eased = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * eased;
    }
  }
  return stations.at(-1)![1];
}

/** The arrays of one fish as it is made. */
class Mesh {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly parts: number[] = [];
  readonly indices: number[] = [];

  vertex(x: number, y: number, z: number, n: Vector3, along: number, height: number, part: number, out: number): number {
    this.positions.push(x, y, z);
    this.normals.push(n.x, n.y, n.z);
    this.parts.push(along, height, part, out);
    return this.positions.length / 3 - 1;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute("aFish", new BufferAttribute(new Float32Array(this.parts), 4));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

const SIDE = new Vector3(0, 0, 1);

/** One species' fish: body, fins, eyes. About three hundred and fifty triangles. */
export function fishGeometry(species: Species): BufferGeometry {
  const mesh = new Mesh();
  const total = species.length;
  const body = total * (1 - species.tail);
  const snout = total / 2;
  /** x of a point `at` along the body (0 snout, 1 the root of the tail). */
  const xAt = (at: number) => snout - at * body;
  const along = (x: number) => (snout - x) / total;
  const halfHeight = (at: number) => outline(species.height, at) * body;
  const halfWidth = (at: number) => outline(species.width, at) * body;

  // The body: rings round it, from the snout to the root of the tail.
  const rings = 16;
  const around = 10;
  const ringAt = (ring: number) => {
    const t = ring / rings;
    // Closer together at the snout, where the shape turns fastest.
    return t * t * 0.35 + t * 0.65;
  };
  const tip = mesh.vertex(snout + body * 0.004, 0, 0, new Vector3(1, 0, 0), 0, 0, PART.body, 0);
  const ringIndex: number[][] = [];
  for (let ring = 1; ring <= rings; ring += 1) {
    const at = ringAt(ring);
    const x = xAt(at);
    const hh = halfHeight(at);
    const hw = halfWidth(at);
    const slopeH = (halfHeight(Math.min(1, at + 0.02)) - halfHeight(Math.max(0, at - 0.02))) / (0.04 * body);
    const row: number[] = [];
    for (let k = 0; k < around; k += 1) {
      const angle = (k / around) * Math.PI * 2;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const n = new Vector3(-slopeH * 0.6, s / Math.max(hh, 1e-4), c / Math.max(hw, 1e-4)).normalize();
      row.push(mesh.vertex(x, s * hh, c * hw, n, along(x), s, PART.body, Math.abs(c)));
    }
    ringIndex.push(row);
  }
  for (let k = 0; k < around; k += 1) mesh.indices.push(tip, ringIndex[0]![k]!, ringIndex[0]![(k + 1) % around]!);
  for (let ring = 0; ring < rings - 1; ring += 1) {
    const a = ringIndex[ring]!;
    const b = ringIndex[ring + 1]!;
    for (let k = 0; k < around; k += 1) {
      const k1 = (k + 1) % around;
      mesh.quad(a[k]!, b[k]!, b[k1]!, a[k1]!);
    }
  }

  // A fin along the back or the belly: a ribbon from the body's edge out to the fin's edge,
  // its rays raked back.
  const ribbon = (stations: readonly Station[], sign: 1 | -1, part: number) => {
    const from = stations[0]![0];
    const to = stations.at(-1)![0];
    const steps = 10;
    let previous: [number, number] | null = null;
    for (let k = 0; k <= steps; k += 1) {
      const at = from + ((to - from) * k) / steps;
      const x = xAt(at);
      const edge = sign * halfHeight(at) * 0.92;
      const height = outline(stations, at) * body;
      const root = mesh.vertex(x, edge, 0, SIDE, along(x), sign * 0.92, part, 0);
      const outer = mesh.vertex(x - height * 0.35, edge + sign * height, 0, SIDE, along(x - height * 0.35), sign * (1 + height / Math.max(halfHeight(at), 1e-4)), part, 1);
      if (previous) mesh.quad(previous[0], root, outer, previous[1]);
      previous = [root, outer];
    }
  };
  ribbon(species.dorsal, 1, PART.dorsal);
  ribbon(species.anal, -1, PART.anal);

  // The tail fin: from the root of the tail to its trailing edge, which is round, forked or a crescent.
  {
    const rootX = xAt(1);
    const rootHalf = halfHeight(1);
    const span = species.caudal.span * body;
    const end = -total / 2;
    const columns = 4;
    const rows = 8;
    const grid: number[][] = [];
    for (let c = 0; c <= columns; c += 1) {
      const u = c / columns;
      const line: number[] = [];
      for (let r = 0; r <= rows; r += 1) {
        const v = (r / rows) * 2 - 1;
        let trailing = end;
        if (species.caudal.shape === "round") trailing = end + (1 - Math.sqrt(Math.max(0, 1 - v * v))) * (rootX - end) * 0.45;
        else if (species.caudal.shape === "fork") trailing = end + (1 - Math.abs(v)) * (rootX - end) * 0.55;
        else trailing = end + (1 - Math.abs(v) ** 0.6) * (rootX - end) * 0.4;
        const x = rootX + (trailing - rootX) * u;
        const half = rootHalf + (span / 2 - rootHalf) * u ** 0.8;
        line.push(mesh.vertex(x, v * half, 0, SIDE, along(x), v * (1 + u), PART.caudal, u));
      }
      grid.push(line);
    }
    for (let c = 0; c < columns; c += 1) {
      for (let r = 0; r < rows; r += 1) mesh.quad(grid[c]![r]!, grid[c + 1]![r]!, grid[c + 1]![r + 1]!, grid[c]![r + 1]!);
    }
  }

  // The pectoral fins: a paddle on each side behind the head, swept back and out.
  for (const side of [-1, 1]) {
    const { at, length, width } = species.pectoral;
    const x = xAt(at);
    const y = -halfHeight(at) * 0.15;
    const z = side * halfWidth(at) * 0.95;
    const reach = length * body;
    const tall = width * body;
    const n = new Vector3(0, 0, side);
    const a = mesh.vertex(x, y + tall / 2, z, n, along(x), 0, PART.pectoral, 0);
    const b = mesh.vertex(x, y - tall / 2, z, n, along(x), 0, PART.pectoral, 0);
    const c = mesh.vertex(x - reach, y - tall * 0.15, z + side * reach * 0.45, n, along(x - reach), 0, PART.pectoral, 1);
    const d = mesh.vertex(x - reach * 0.85, y + tall * 0.45, z + side * reach * 0.38, n, along(x - reach), 0, PART.pectoral, 1);
    mesh.quad(a, b, c, d);
  }

  // The eyes: a disc on each side, a little proud of the head.
  for (const side of [-1, 1]) {
    const { at, rise, radius } = species.eye;
    const x = xAt(at);
    const r = radius * body;
    const y = rise * body;
    const z = side * (halfWidth(at) * Math.sqrt(Math.max(0, 1 - (y / Math.max(halfHeight(at), 1e-4)) ** 2)) + r * 0.25);
    const n = new Vector3(0.15, 0.1, side).normalize();
    const middle = mesh.vertex(x, y, z + side * r * 0.15, n, along(x), 0.3, PART.eye, 0);
    const segments = 10;
    const rim: number[] = [];
    for (let k = 0; k < segments; k += 1) {
      const angle = (k / segments) * Math.PI * 2;
      rim.push(mesh.vertex(x + Math.cos(angle) * r, y + Math.sin(angle) * r, z, n, along(x), 0.3, PART.eye, 1));
    }
    for (let k = 0; k < segments; k += 1) mesh.indices.push(middle, rim[k]!, rim[(k + 1) % segments]!);
  }
  return mesh.geometry();
}

/**
 * A cleaner shrimp: a curved shell, a fan at its tail, three pairs of long white feelers and
 * thin legs, in its frame (head towards +x, back towards +y). About five centimetres long.
 */
export function shrimpGeometry(): BufferGeometry {
  const mesh = new Mesh();
  const length = 0.055;
  // The shell: rings along a spine that bends down at the tail.
  const rings = 12;
  const around = 8;
  const spine = (t: number) => new Vector3(length * (0.45 - t), 0.008 * Math.sin(t * Math.PI) - 0.012 * t * t, 0);
  const radius = (t: number) => (t < 0.35 ? 0.0055 + 0.002 * Math.sin((t / 0.35) * Math.PI * 0.5) : 0.0075 * (1 - (t - 0.35) * 1.05));
  const rows: number[][] = [];
  for (let ring = 0; ring <= rings; ring += 1) {
    const t = ring / rings;
    const at = spine(t);
    const r = Math.max(0.0012, radius(t));
    const row: number[] = [];
    for (let k = 0; k < around; k += 1) {
      const angle = (k / around) * Math.PI * 2;
      const n = new Vector3(0, Math.sin(angle), Math.cos(angle));
      row.push(mesh.vertex(at.x, at.y + Math.sin(angle) * r * 1.15, Math.cos(angle) * r * 0.85, n, t, Math.sin(angle), PART.shell, Math.abs(Math.cos(angle))));
    }
    rows.push(row);
  }
  for (let ring = 0; ring < rings; ring += 1) {
    for (let k = 0; k < around; k += 1) {
      const k1 = (k + 1) % around;
      mesh.quad(rows[ring]![k]!, rows[ring + 1]![k]!, rows[ring + 1]![k1]!, rows[ring]![k1]!);
    }
  }
  // The tail fan.
  {
    const end = spine(1);
    const n = new Vector3(0, 1, 0);
    const a = mesh.vertex(end.x, end.y, -0.002, n, 1, 0, PART.shell, 0);
    const b = mesh.vertex(end.x, end.y, 0.002, n, 1, 0, PART.shell, 0);
    const c = mesh.vertex(end.x - 0.009, end.y - 0.004, 0.007, n, 1, 0, PART.shell, 1);
    const d = mesh.vertex(end.x - 0.009, end.y - 0.004, -0.007, n, 1, 0, PART.shell, 1);
    mesh.quad(a, b, c, d);
  }
  // Feelers and legs: thin strips, white; `out` runs from the root to the tip (it waves there).
  const strip = (from: Vector3, through: Vector3, to: Vector3, width: number, kind: number) => {
    const steps = 6;
    let previous: [number, number] | null = null;
    for (let k = 0; k <= steps; k += 1) {
      const t = k / steps;
      const p = from.clone().multiplyScalar((1 - t) ** 2).add(through.clone().multiplyScalar(2 * t * (1 - t))).add(to.clone().multiplyScalar(t * t));
      const w = width * (1 - 0.7 * t);
      const a = mesh.vertex(p.x, p.y + w, p.z, SIDE, kind, 1, PART.whip, t);
      const b = mesh.vertex(p.x, p.y - w, p.z, SIDE, kind, 1, PART.whip, t);
      if (previous) mesh.quad(previous[0], previous[1], b, a);
      previous = [a, b];
    }
  };
  const head = spine(0);
  for (const side of [-1, 1]) {
    strip(head, head.clone().add(new Vector3(0.03, 0.03, side * 0.012)), head.clone().add(new Vector3(0.06, 0.012, side * 0.03)), 0.0006, 0);
    strip(head, head.clone().add(new Vector3(0.025, 0.02, side * 0.02)), head.clone().add(new Vector3(0.045, -0.01, side * 0.04)), 0.0005, 0.3);
    strip(head, head.clone().add(new Vector3(0.012, 0.004, side * 0.006)), head.clone().add(new Vector3(0.02, -0.004, side * 0.01)), 0.0007, 0.6);
    for (let leg = 0; leg < 4; leg += 1) {
      const root = spine(0.12 + leg * 0.09);
      root.z = side * 0.003;
      strip(root, root.clone().add(new Vector3(0.002, -0.006, side * 0.006)), root.clone().add(new Vector3(0.004, -0.012, side * 0.008)), 0.0004, 0.9);
    }
  }
  return mesh.geometry();
}
