// The brain of the Lab's Neural Core, as points: sampled once from the surface of a real one and
// written to public/experiments/neural-cerebro.bin (and -mais.bin, the points only the high quality
// draws). Run with `npm run neural:brain`; the result is the same at every run (the random is seeded).
//
// The surface is "Brain for Blender" by Anderson M. Winkler (https://brainder.org/research/brain-for-blender/),
// under CC BY-SA 3.0: the two pial hemispheres, the cerebellum and the brain stem of one person, made
// from MRI and offered by their author for scientific and artistic use. What is kept here is adapted
// from it, so the two files written are under the same licence (public/experiments/neural-cerebro.LICENSE.txt
// says so, with what was changed), and the interface credits it. The meshes themselves are not in the
// repository: they are fetched from the author's own address into tools/neural/.cache, once.
//
// What is kept is a study of the surface and not the surface: points spaced over it — close together
// along the crests, far apart down the walls of the folds, none where nothing of it is seen from
// outside (the two medial walls, the bottoms of the sulci) —, each with the way it faces and how open
// it is to the air; the cerebellum's as the fine lines of its folia; a dark body under them, coarse
// and a little smaller, that hides the far side; six places on the crests for the six projects; and
// the ways along the surface between them, for a spark to run.
//
// The files (little-endian):
//   "NRL1", then uint32: points, body vertices, body triangles, marks, paths, nodes a path
//   points:    int16 x, y, z (32767 is 1), int8 normal x, y (octahedral), uint8 light, uint8 part
//   body:      int16 x, y, z a vertex; uint16 a, b, c a triangle
//   marks:     int16 x, y, z; int8 normal x, y
//   paths:     uint8 from, uint8 to (255: the foot of the stem); int16 x, y, z a node
// and "-mais": "NRL+", uint32 points, then points as above. The points are in the order they were
// chosen: the first twelve thousand along the crests, so that they draw the folds by themselves; then
// all over the surface. Any first n of them are the whole brain, thinner.
//
// Its frame is the hall's (floors/lab/plan.ts): y is up, z is the brain's front, and x its left side,
// which is the one the visitor sees; one unit is the radius of the round it turns in.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const cache = process.env.NEURAL_MESHES ?? join(here, ".cache");
const out = process.env.NEURAL_OUT ?? join(root, "public/experiments");

const SOURCE = "https://s3.us-east-2.amazonaws.com/brainder/software/brain4blender/smallfiles";
const FILES = [
  ["pial_Full_obj.tar.bz2", ["pial_Full_obj/lh.pial.obj", "pial_Full_obj/rh.pial.obj"]],
  ["subcortical_obj.tar.bz2", ["subcortical_obj/Left-Cerebellum-Cortex.obj", "subcortical_obj/Right-Cerebellum-Cortex.obj", "subcortical_obj/Brain-Stem.obj"]],
];
const PART = { left: 0, right: 1, cerebellum: 2, stem: 3 };
/** How many points the modest quality draws (the first of the file's), how many the first file has (the usual quality's), and how many there are with the second. */
const POINTS = { modest: 12000, usual: 28000, all: 48000 };
/** What the first of them are taken from: the ridges alone, so that so few still draw the folds. On the cortex, how far over the surface round it a place stands (millimetres); on the others, how much of a line it is on (0 to 1). */
const RIDGE = { cortex: 2.05, line: 0.86 };
const onRidge = (place) => (place.part === PART.left || place.part === PART.right ? place.rise > RIDGE.cortex && place.open > 0.55 : place.on > RIDGE.line);
const SEED = 0x4d57;

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const said = (what) => console.log(`${((Date.now() - began) / 1000).toFixed(1).padStart(5)} s  ${what}`);
const began = Date.now();

/* ---------------------------------------------------------------- the meshes */

mkdirSync(cache, { recursive: true });
for (const [archive, wanted] of FILES) {
  if (wanted.every((file) => existsSync(join(cache, file)))) continue;
  said(`fetching ${archive} from its author's address`);
  const answer = await fetch(`${SOURCE}/${archive}`);
  if (!answer.ok) throw new Error(`${archive}: ${answer.status}`);
  writeFileSync(join(cache, archive), Buffer.from(await answer.arrayBuffer()));
  const done = spawnSync("tar", ["-xjf", archive, ...wanted], { cwd: cache, stdio: "inherit" });
  if (done.status !== 0) throw new Error(`${archive} could not be opened (tar with bzip2 is needed)`);
}

/** One mesh, turned to the hall's frame: x is the brain's left, y up, z its front (millimetres still). */
function load(file) {
  const text = readFileSync(join(cache, file), "latin1");
  const position = [];
  const index = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("v ")) {
      const [, x, y, z] = line.split(/\s+/);
      position.push(-Number(x), Number(z), Number(y));
    } else if (line.startsWith("f ")) {
      const [, a, b, c] = line.split(/\s+/);
      index.push(parseInt(a, 10) - 1, parseInt(b, 10) - 1, parseInt(c, 10) - 1);
    }
  }
  return { position: Float32Array.from(position), index: Uint32Array.from(index) };
}

/** Each vertex's neighbours, one list after another. */
function neighbours({ position, index }) {
  const count = position.length / 3;
  const sets = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
    sets[a].add(b).add(c);
    sets[b].add(a).add(c);
    sets[c].add(a).add(b);
  }
  const from = new Uint32Array(count + 1);
  for (let i = 0; i < count; i += 1) from[i + 1] = from[i] + sets[i].size;
  const list = new Uint32Array(from[count]);
  sets.forEach((set, i) => {
    let at = from[i];
    for (const other of set) list[at++] = other;
  });
  return { from, list };
}

/** The surface relaxed: every vertex goes part of the way to the middle of its neighbours, so many times. */
function relaxed(position, { from, list }, times, part = 0.6) {
  let now = Float32Array.from(position);
  let next = new Float32Array(now.length);
  for (let round = 0; round < times; round += 1) {
    for (let i = 0; i < from.length - 1; i += 1) {
      let x = 0;
      let y = 0;
      let z = 0;
      const count = from[i + 1] - from[i];
      for (let j = from[i]; j < from[i + 1]; j += 1) {
        x += now[list[j] * 3];
        y += now[list[j] * 3 + 1];
        z += now[list[j] * 3 + 2];
      }
      const k = count ? part / count : 0;
      const own = count ? 1 - part : 1;
      next[i * 3] = now[i * 3] * own + x * k;
      next[i * 3 + 1] = now[i * 3 + 1] * own + y * k;
      next[i * 3 + 2] = now[i * 3 + 2] * own + z * k;
    }
    [now, next] = [next, now];
  }
  return now;
}

function vertexNormals(position, index) {
  const normal = new Float32Array(position.length);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const [ux, uy, uz] = [position[b] - position[a], position[b + 1] - position[a + 1], position[b + 2] - position[a + 2]];
    const [vx, vy, vz] = [position[c] - position[a], position[c + 1] - position[a + 1], position[c + 2] - position[a + 2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const at of [a, b, c]) for (let k = 0; k < 3; k += 1) normal[at + k] += n[k];
  }
  for (let i = 0; i < normal.length; i += 3) {
    const long = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
    normal[i] /= long;
    normal[i + 1] /= long;
    normal[i + 2] /= long;
  }
  return normal;
}

/** Whether a closed mesh is wound the way its normals should point: outwards. */
function outward(position, index) {
  let volume = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    volume +=
      position[a] * (position[b + 1] * position[c + 2] - position[b + 2] * position[c + 1]) +
      position[a + 1] * (position[b + 2] * position[c] - position[b] * position[c + 2]) +
      position[a + 2] * (position[b] * position[c + 1] - position[b + 1] * position[c]);
  }
  return volume > 0;
}

const meshes = [
  { part: PART.left, ...load(FILES[0][1][0]) },
  { part: PART.right, ...load(FILES[0][1][1]) },
  { part: PART.cerebellum, ...load(FILES[1][1][0]) },
  { part: PART.cerebellum, ...load(FILES[1][1][1]) },
  { part: PART.stem, ...load(FILES[1][1][2]) },
];
/**
 * The stem goes on down for a little, as it does in the neck: what was segmented ends level with the
 * cerebellum, and nothing of it would be seen from the side. A tube that narrows, from the same middle.
 */
const CORD = { y0: -54, y1: -82, z0: -40.5, z1: -46.5, wide: 10.6, narrow: 6.4 };
const stemAxis = (y) => (y > CORD.y0 ? CORD.z0 : CORD.z0 + ((CORD.z1 - CORD.z0) * (y - CORD.y0)) / (CORD.y1 - CORD.y0));
{
  const position = [];
  const index = [];
  const [rings, sides] = [64, 72];
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const y = CORD.y0 + (CORD.y1 - CORD.y0) * t;
    // Rounded off at its foot.
    const r = (CORD.wide + (CORD.narrow - CORD.wide) * smooth(0, 0.8, t)) * Math.sqrt(1 - smooth(0.9, 1, t) * 0.96);
    for (let j = 0; j < sides; j += 1) {
      const a = (j / sides) * Math.PI * 2;
      position.push(Math.sin(a) * r * 1.12, y, stemAxis(y) + Math.cos(a) * r);
    }
  }
  for (let i = 0; i < rings; i += 1) for (let j = 0; j < sides; j += 1) {
    const [a, b, c, d] = [i * sides + j, i * sides + ((j + 1) % sides), (i + 1) * sides + j, (i + 1) * sides + ((j + 1) % sides)];
    index.push(a, c, b, b, c, d);
  }
  const top = position.length / 3;
  position.push(0, CORD.y0, stemAxis(CORD.y0), 0, CORD.y1, stemAxis(CORD.y1));
  for (let j = 0; j < sides; j += 1) index.push(top, j, (j + 1) % sides, top + 1, rings * sides + ((j + 1) % sides), rings * sides + j);
  meshes.push({ part: PART.stem, position: Float32Array.from(position), index: Uint32Array.from(index), made: true });
}
for (const mesh of meshes) {
  if (!outward(mesh.position, mesh.index)) for (let i = 0; i < mesh.index.length; i += 3) [mesh.index[i], mesh.index[i + 1]] = [mesh.index[i + 1], mesh.index[i]];
  const near = neighbours(mesh);
  const cortex = mesh.part === PART.left || mesh.part === PART.right;
  // The cerebellum and the stem come from voxels: their steps are taken off, and their own folds are drawn below.
  if (!cortex && !mesh.made) mesh.position = relaxed(mesh.position, near, mesh.part === PART.stem ? 60 : 34);
  // How far a point stands over the surface round it: over it on a crest, under it in a fold (millimetres).
  const flat = relaxed(mesh.position, near, cortex ? 46 : 20);
  const fine = vertexNormals(relaxed(mesh.position, near, cortex ? 7 : 4), mesh.index);
  mesh.normal = fine;
  mesh.crest = new Float32Array(mesh.position.length / 3);
  for (let i = 0; i < mesh.crest.length; i += 1) {
    mesh.crest[i] = (mesh.position[i * 3] - flat[i * 3]) * fine[i * 3] + (mesh.position[i * 3 + 1] - flat[i * 3 + 1]) * fine[i * 3 + 1] + (mesh.position[i * 3 + 2] - flat[i * 3 + 2]) * fine[i * 3 + 2];
  }
}
said(`${meshes.reduce((sum, mesh) => sum + mesh.index.length / 3, 0)} triangles read`);

/* ---------------------------------------------------------------- what stands in the way of the air */

/** All the triangles in a tree of boxes: only ever asked whether anything is within so far along a line. */
class Tree {
  constructor(corners) {
    const count = corners.length / 9;
    this.corners = corners;
    this.order = new Uint32Array(count);
    const middle = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      this.order[i] = i;
      for (let k = 0; k < 3; k += 1) middle[i * 3 + k] = (corners[i * 9 + k] + corners[i * 9 + 3 + k] + corners[i * 9 + 6 + k]) / 3;
    }
    this.low = [];
    this.high = [];
    this.first = [];
    this.count = [];
    this.build(0, count, middle);
    this.low = Float32Array.from(this.low);
    this.high = Float32Array.from(this.high);
    this.stack = new Uint32Array(128);
  }

  build(from, to, middle) {
    const { corners, order } = this;
    const node = this.first.length;
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i += 1) {
      for (let k = 0; k < 9; k += 1) {
        const value = corners[order[i] * 9 + k];
        if (value < low[k % 3]) low[k % 3] = value;
        if (value > high[k % 3]) high[k % 3] = value;
      }
    }
    this.low.push(...low);
    this.high.push(...high);
    this.first.push(from);
    this.count.push(to - from);
    if (to - from <= 6) return node;
    const size = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
    const axis = size[0] > size[1] && size[0] > size[2] ? 0 : size[1] > size[2] ? 1 : 2;
    // Split at the middle one along the longest side (quickselect).
    const half = (from + to) >> 1;
    let a = from;
    let b = to - 1;
    while (a < b) {
      const pivot = middle[order[(a + b) >> 1] * 3 + axis];
      let i = a;
      let j = b;
      while (i <= j) {
        while (middle[order[i] * 3 + axis] < pivot) i += 1;
        while (middle[order[j] * 3 + axis] > pivot) j -= 1;
        if (i <= j) {
          const held = order[i];
          order[i] = order[j];
          order[j] = held;
          i += 1;
          j -= 1;
        }
      }
      if (half <= j) b = j;
      else if (half >= i) a = i;
      else break;
    }
    this.count[node] = 0;
    this.build(from, half, middle);
    this.first[node] = this.build(half, to, middle);
    return node;
  }

  /** Whether anything is met along the line before `far`. */
  blocked(ox, oy, oz, dx, dy, dz, far) {
    const { low, high, first, count, order, corners, stack } = this;
    const ix = 1 / (dx || 1e-9);
    const iy = 1 / (dy || 1e-9);
    const iz = 1 / (dz || 1e-9);
    let top = 0;
    stack[top++] = 0;
    while (top > 0) {
      const node = stack[--top];
      const at = node * 3;
      let near = 0;
      let last = far;
      let a = (low[at] - ox) * ix;
      let b = (high[at] - ox) * ix;
      near = Math.max(near, Math.min(a, b));
      last = Math.min(last, Math.max(a, b));
      a = (low[at + 1] - oy) * iy;
      b = (high[at + 1] - oy) * iy;
      near = Math.max(near, Math.min(a, b));
      last = Math.min(last, Math.max(a, b));
      a = (low[at + 2] - oz) * iz;
      b = (high[at + 2] - oz) * iz;
      near = Math.max(near, Math.min(a, b));
      last = Math.min(last, Math.max(a, b));
      if (near > last) continue;
      if (count[node] === 0) {
        stack[top++] = node + 1;
        stack[top++] = first[node];
        continue;
      }
      for (let i = first[node]; i < first[node] + count[node]; i += 1) {
        const t = order[i] * 9;
        const [ax, ay, az] = [corners[t], corners[t + 1], corners[t + 2]];
        const [ux, uy, uz] = [corners[t + 3] - ax, corners[t + 4] - ay, corners[t + 5] - az];
        const [vx, vy, vz] = [corners[t + 6] - ax, corners[t + 7] - ay, corners[t + 8] - az];
        const px = dy * vz - dz * vy;
        const py = dz * vx - dx * vz;
        const pz = dx * vy - dy * vx;
        const det = ux * px + uy * py + uz * pz;
        if (Math.abs(det) < 1e-10) continue;
        const sx = ox - ax;
        const sy = oy - ay;
        const sz = oz - az;
        const u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * uz - sz * uy;
        const qy = sz * ux - sx * uz;
        const qz = sx * uy - sy * ux;
        const v = (dx * qx + dy * qy + dz * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const along = (vx * qx + vy * qy + vz * qz) / det;
        if (along > 1e-4 && along < far) return true;
      }
    }
    return false;
  }
}

const triangles = meshes.reduce((sum, mesh) => sum + mesh.index.length / 3, 0);
const corners = new Float32Array(triangles * 9);
{
  let at = 0;
  for (const { position, index } of meshes) for (const vertex of index) for (let k = 0; k < 3; k += 1) corners[at++] = position[vertex * 3 + k];
}
const tree = new Tree(corners);
said("the tree of them built");

/* ---------------------------------------------------------------- places on it, many more than are kept */

const random = seeded(SEED);
/** How far a fold's other wall counts as near (millimetres; for the cerebellum and the stem, only their own), and how many ways the air is asked for. */
const AIR = { far: 42, own: 9, ways: 14 };

/**
 * The folia of the cerebellum: fine lines that leave each half's stalk in front, run round it and
 * close behind, as the meridians of an egg do.
 */
const EGG = { front: [9, -30, -35], back: [30, -42, -99], lines: 74 };
const folium = (() => {
  const { front, back, lines } = EGG;
  const unit = (v) => v.map((value) => value / Math.hypot(...v));
  const axis = unit(back.map((value, k) => value - front[k]));
  // Two directions across the axis: out to the side, and up.
  const across = unit([1 - axis[0] * axis[0], -axis[0] * axis[1], -axis[0] * axis[2]]);
  const over = [axis[1] * across[2] - axis[2] * across[1], axis[2] * across[0] - axis[0] * across[2], axis[0] * across[1] - axis[1] * across[0]];
  const middle = front.map((value, k) => (value + back[k]) / 2);
  return (x, y, z) => {
    const d = [Math.abs(x) - middle[0], y - middle[1], z - middle[2]];
    return Math.cos(Math.atan2(d[0] * over[0] + d[1] * over[1] + d[2] * over[2], d[0] * across[0] + d[1] * across[1] + d[2] * across[2]) * lines);
  };
})();

/** How many places are tried for each square millimetre. */
const DENSITY = { cortex: 1.7, cerebellum: 7, stem: 7 };

/**
 * Asking the air takes most of the time this takes, and its answer only changes with the numbers above:
 * it is kept beside the meshes, under those numbers.
 */
const KEPT = join(cache, "places.bin");
const NUMBERS = JSON.stringify({ SEED, AIR, CORD, DENSITY }).padEnd(256);
const places = [];
const remembered = existsSync(KEPT) ? readFileSync(KEPT) : null;
const known = remembered !== null && remembered.subarray(0, 256).toString("latin1") === NUMBERS;
if (known) {
  const numbers = new Float32Array(remembered.buffer.slice(remembered.byteOffset + 256, remembered.byteOffset + remembered.length));
  for (let i = 0; i < numbers.length; i += 9) places.push({ p: [...numbers.subarray(i, i + 3)], n: [...numbers.subarray(i + 3, i + 6)], part: numbers[i + 6], rise: numbers[i + 7], open: numbers[i + 8] });
}
const areaOf = (position, a, b, c) => {
  const [ux, uy, uz] = [position[b] - position[a], position[b + 1] - position[a + 1], position[b + 2] - position[a + 2]];
  const [vx, vy, vz] = [position[c] - position[a], position[c + 1] - position[a + 1], position[c + 2] - position[a + 2]];
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
};
for (const { part, position, index, normal, crest } of known ? [] : meshes) {
  const cortex = part === PART.left || part === PART.right;
  const density = cortex ? DENSITY.cortex : part === PART.cerebellum ? DENSITY.cerebellum : DENSITY.stem;
  let owed = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    owed += areaOf(position, a, b, c) * density;
    while (owed > random()) {
      owed -= 1;
      let u = random();
      let v = random();
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const w = 1 - u - v;
      const mix = (from, k) => from[a + k] * w + from[b + k] * u + from[c + k] * v;
      const p = [mix(position, 0), mix(position, 1), mix(position, 2)];
      let n = [mix(normal, 0), mix(normal, 1), mix(normal, 2)];
      const long = Math.hypot(...n) || 1;
      n = n.map((value) => value / long);
      // What faces another wall at once is inside a fold, and is not kept at all.
      if (tree.blocked(p[0] + n[0] * 0.25, p[1] + n[1] * 0.25, p[2] + n[2] * 0.25, n[0], n[1], n[2], cortex ? 9 : 3)) continue;
      const rise = crest[index[i]] * w + crest[index[i + 1]] * u + crest[index[i + 2]] * v;
      places.push({ p, n, part, rise });
    }
  }
}
said(`${places.length} places on the open surface`);

for (const place of known ? [] : places) {
  const { p, n } = place;
  // Two directions across the normal, and rays about it: more of them near it, as light from a sky falls.
  const across = Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [0, -n[2], n[1]];
  const long = Math.hypot(...across) || 1;
  const s = across.map((value) => value / long);
  const t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
  let open = 0;
  const far = place.part === PART.cerebellum || place.part === PART.stem ? AIR.own : AIR.far;
  const spin = random();
  for (let ray = 0; ray < AIR.ways; ray += 1) {
    const u = (ray + 0.5) / AIR.ways;
    const r = Math.sqrt(u);
    const turn = (ray * 0.61803398875 + spin) * Math.PI * 2;
    const [x, y, z] = [r * Math.cos(turn), r * Math.sin(turn), Math.sqrt(1 - u)];
    const d = [0, 1, 2].map((k) => s[k] * x + t[k] * y + n[k] * z);
    if (!tree.blocked(p[0] + n[0] * 0.25, p[1] + n[1] * 0.25, p[2] + n[2] * 0.25, d[0], d[1], d[2], far)) open += 1;
  }
  place.open = open / AIR.ways;
}
if (!known) {
  const numbers = new Float32Array(places.length * 9);
  places.forEach(({ p, n, part, rise, open }, i) => numbers.set([...p, ...n, part, rise, open], i * 9));
  writeFileSync(KEPT, Buffer.concat([Buffer.from(NUMBERS, "latin1"), Buffer.from(numbers.buffer)]));
}
said(`how open each is to the air${known ? " (as it was)" : ""}`);
/** From here on, its own random: the same whether the last part was worked out or read. */
const chance = seeded(SEED ^ 0x9e37);

/* ---------------------------------------------------------------- the ones that are kept */

/** How much of a crest a place is, 0 (the wall of a fold) to 1; and from it, how far its neighbours keep, and its light. */
for (const place of places) {
  const { part, open, rise, p } = place;
  if (part === PART.cerebellum) {
    const line = 0.5 + 0.5 * folium(...p);
    place.on = line * smooth(0.15, 0.6, open);
    place.keep = line > 0.66 && open > 0.1 ? 0.95 + 0.9 * (1 - smooth(0.66, 0.95, line)) : Infinity;
    place.light = clamp(0.32 + 0.56 * smooth(0.66, 1, line) * smooth(0.08, 0.6, open), 0, 1);
  } else if (part === PART.stem) {
    // Its fibres: lines that run down it.
    const line = 0.5 + 0.5 * Math.cos(Math.atan2(p[0], p[2] - stemAxis(p[1])) * 16);
    place.on = line * smooth(0.1, 0.5, open);
    place.keep = open > 0.16 && line > 0.4 ? 1.0 + 0.8 * (1 - line) : Infinity;
    place.light = clamp(0.32 + 0.52 * line * smooth(0.08, 0.6, open), 0, 1);
  } else {
    // The folds are left dark and wide: what goes down into them is not kept, and the last of what is grows dim.
    const crown = smooth(-0.3, 1.7, rise);
    const air = smooth(0.26, 0.84, open);
    place.on = crown * air;
    // The side the visitor sees at first has a few more of them than the other.
    place.keep = open < 0.3 || rise < -0.15 ? Infinity : (0.72 + 1.0 * (1 - air) + 0.75 * (1 - crown)) * (part === PART.left ? 1 : 1.12);
    place.light = clamp(0.06 + 0.94 * air * (0.22 + 0.78 * crown), 0, 1);
  }
}

/** Each place in a random turn, taken when no place taken before is too near: then nearer, and nearer. The first n are always spread over all of it. */
for (let i = places.length - 1; i > 0; i -= 1) {
  const j = Math.floor(chance() * (i + 1));
  [places[i], places[j]] = [places[j], places[i]];
}
const kept = [];
{
  const key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  const waiting = places.filter((place) => Number.isFinite(place.keep));
  // Along the ridges first, and then everywhere. Refused by a neighbour, a place waits until its own
  // distance has come down to that neighbour's: until then it is not looked at.
  for (const [goal, among] of [[POINTS.modest, waiting.filter(onRidge)], [POINTS.all, waiting]]) {
    for (const place of among) place.until = Infinity;
    for (let apart = 12; kept.length < goal && apart > 0.2; apart *= 0.9) {
      // The ones taken so far, in cells of this pass's size.
      const cell = apart;
      const grid = new Map();
      const put = (place) => {
        const at = key(...place.p.map((value) => Math.floor(value / cell)));
        const there = grid.get(at);
        if (there) there.push(place);
        else grid.set(at, [place]);
      };
      kept.forEach(put);
      for (const place of among) {
        if (kept.length >= goal) break;
        if (place.taken || place.until < apart) continue;
        const { p, n } = place;
        const far = apart * place.keep;
        const reach = Math.ceil(far / cell);
        const [cx, cy, cz] = p.map((value) => Math.floor(value / cell));
        let near = Infinity;
        for (let x = cx - reach; x <= cx + reach; x += 1) {
          for (let y = cy - reach; y <= cy + reach; y += 1) {
            for (let z = cz - reach; z <= cz + reach; z += 1) {
              const there = grid.get(key(x, y, z));
              if (!there) continue;
              for (const other of there) {
                // Only what faces about the same way keeps another away: the two walls of a fold do not.
                if (other.n[0] * n[0] + other.n[1] * n[1] + other.n[2] * n[2] < 0.1) continue;
                near = Math.min(near, (other.p[0] - p[0]) ** 2 + (other.p[1] - p[1]) ** 2 + (other.p[2] - p[2]) ** 2);
              }
            }
          }
        }
        if (near < far * far) {
          place.until = Math.sqrt(near) / place.keep;
          continue;
        }
        place.taken = true;
        kept.push(place);
        put(place);
      }
    }
  }
}
if (kept.length < POINTS.all) throw new Error(`only ${kept.length} points`);
{
  const share = (list) => Object.entries(PART).map(([name, part]) => `${name} ${((100 * list.filter((place) => place.part === part).length) / list.length).toFixed(1)}%`).join(", ");
  said(`the first ${POINTS.modest}: ${share(kept.slice(0, POINTS.modest))}`);
  said(`the first ${POINTS.usual}: ${share(kept.slice(0, POINTS.usual))}`);
}
said(`${kept.length} kept: ${Object.entries(PART).map(([name, part]) => `${name} ${kept.filter((place) => place.part === part).length}`).join(", ")}`);

/* ---------------------------------------------------------------- its place and its size */

const low = [Infinity, Infinity, Infinity];
const high = [-Infinity, -Infinity, -Infinity];
for (const { p } of kept) for (let k = 0; k < 3; k += 1) [low[k], high[k]] = [Math.min(low[k], p[k]), Math.max(high[k], p[k])];
/** It turns about the middle of its length and of its width, and hangs from the middle of its height. */
const pivot = [0, 1, 2].map((k) => (low[k] + high[k]) / 2);
let round = 0;
for (const { p } of kept) round = Math.max(round, Math.hypot(p[0] - pivot[0], p[2] - pivot[2]));
const unit = 1 / round;
const placed = (p) => [0, 1, 2].map((k) => (p[k] - pivot[k]) * unit);
said(`the round it turns in is ${round.toFixed(1)} mm; ${((high[1] - low[1]) * unit).toFixed(3)} tall, ${((high[2] - low[2]) * unit).toFixed(3)} long, ${((high[0] - low[0]) * unit).toFixed(3)} wide`);

/* ---------------------------------------------------------------- the dark body under the points */

/** Cells of so many millimetres; how far the inside is spread before it is cut, and where it is cut (over a half: smaller than the surface). */
const BODY = { cell: 3.3, spread: 2, cut: 0.6 };
function body() {
  const { cell } = BODY;
  const from = low.map((value) => value - cell * 4);
  const size = [0, 1, 2].map((k) => Math.ceil((high[k] - low[k]) / cell) + 9);
  const [nx, ny, nz] = size;
  const at = (x, y, z) => x + nx * (y + ny * z);
  let full = new Float32Array(nx * ny * nz);
  // Each mesh by itself: along z, inside after one wall and outside after the next.
  for (const { position, index } of meshes) {
    const walls = Array.from({ length: nx * ny }, () => []);
    for (let i = 0; i < index.length; i += 3) {
      const t = [0, 1, 2].map((k) => [position[index[i + k] * 3], position[index[i + k] * 3 + 1], position[index[i + k] * 3 + 2]]);
      const x0 = Math.ceil((Math.min(t[0][0], t[1][0], t[2][0]) - from[0]) / cell - 0.5);
      const x1 = Math.floor((Math.max(t[0][0], t[1][0], t[2][0]) - from[0]) / cell - 0.5);
      const y0 = Math.ceil((Math.min(t[0][1], t[1][1], t[2][1]) - from[1]) / cell - 0.5);
      const y1 = Math.floor((Math.max(t[0][1], t[1][1], t[2][1]) - from[1]) / cell - 0.5);
      if (x1 < x0 || y1 < y0) continue;
      const det = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]);
      if (Math.abs(det) < 1e-12) continue;
      for (let x = x0; x <= x1; x += 1) {
        for (let y = y0; y <= y1; y += 1) {
          const px = from[0] + (x + 0.5) * cell - t[0][0];
          const py = from[1] + (y + 0.5) * cell - t[0][1];
          const u = (px * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * py) / det;
          const v = ((t[1][0] - t[0][0]) * py - px * (t[1][1] - t[0][1])) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          walls[x + nx * y].push(t[0][2] + u * (t[1][2] - t[0][2]) + v * (t[2][2] - t[0][2]));
        }
      }
    }
    walls.forEach((list, column) => {
      list.sort((a, b) => a - b);
      const x = column % nx;
      const y = (column - x) / nx;
      for (let i = 0; i + 1 < list.length; i += 2) {
        const z0 = Math.max(0, Math.ceil((list[i] - from[2]) / cell - 0.5));
        const z1 = Math.min(nz - 1, Math.floor((list[i + 1] - from[2]) / cell - 0.5));
        for (let z = z0; z <= z1; z += 1) full[at(x, y, z)] = 1;
      }
    });
  }
  for (let pass = 0; pass < BODY.spread; pass += 1) {
    for (const step of [1, nx, nx * ny]) {
      const next = new Float32Array(full.length);
      for (let i = step; i < full.length - step; i += 1) next[i] = full[i - step] * 0.25 + full[i] * 0.5 + full[i + step] * 0.25;
      full = next;
    }
  }
  // Surface nets: a vertex in every cell the cut passes through, and two triangles for every edge it crosses.
  const vertex = new Int32Array(full.length).fill(-1);
  const points = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [];
  for (let a = 0; a < 8; a += 1) for (let b = a + 1; b < 8; b += 1) if (corner[a].reduce((sum, value, k) => sum + Math.abs(value - corner[b][k]), 0) === 1) edges.push([a, b]);
  for (let z = 0; z < nz - 1; z += 1) {
    for (let y = 0; y < ny - 1; y += 1) {
      for (let x = 0; x < nx - 1; x += 1) {
        const value = corner.map(([i, j, k]) => full[at(x + i, y + j, z + k)] - BODY.cut);
        const middle = [0, 0, 0];
        let crossed = 0;
        for (const [a, b] of edges) {
          if (value[a] > 0 === value[b] > 0) continue;
          const t = value[a] / (value[a] - value[b]);
          for (let k = 0; k < 3; k += 1) middle[k] += corner[a][k] + (corner[b][k] - corner[a][k]) * t;
          crossed += 1;
        }
        if (crossed === 0) continue;
        vertex[at(x, y, z)] = points.length;
        points.push([x, y, z].map((value, k) => from[k] + (value + middle[k] / crossed + 0.5) * cell));
      }
    }
  }
  const faces = [];
  const quad = (a, b, c, d, turned) => (turned ? faces.push([a, c, b], [a, d, c]) : faces.push([a, b, c], [a, c, d]));
  for (let z = 1; z < nz - 1; z += 1) {
    for (let y = 1; y < ny - 1; y += 1) {
      for (let x = 1; x < nx - 1; x += 1) {
        const here = full[at(x, y, z)] > BODY.cut;
        if (here !== full[at(x + 1, y, z)] > BODY.cut) quad(vertex[at(x, y - 1, z - 1)], vertex[at(x, y, z - 1)], vertex[at(x, y, z)], vertex[at(x, y - 1, z)], !here);
        if (here !== full[at(x, y + 1, z)] > BODY.cut) quad(vertex[at(x - 1, y, z - 1)], vertex[at(x - 1, y, z)], vertex[at(x, y, z)], vertex[at(x, y, z - 1)], !here);
        if (here !== full[at(x, y, z + 1)] > BODY.cut) quad(vertex[at(x - 1, y - 1, z)], vertex[at(x, y - 1, z)], vertex[at(x, y, z)], vertex[at(x - 1, y, z)], !here);
      }
    }
  }
  return { points, faces };
}
const dark = body();
{
  // Turned outwards, whichever way the quads were wound.
  const position = Float32Array.from(dark.points.flat());
  if (!outward(position, dark.faces.flat())) dark.faces = dark.faces.map(([a, b, c]) => [a, c, b]);
}
if (dark.points.length > 65535) throw new Error(`the body has ${dark.points.length} vertices`);
said(`the body: ${dark.points.length} vertices, ${dark.faces.length} triangles`);

/* ---------------------------------------------------------------- six places, and the ways between them */

/**
 * Where the six projects are, in the catalogue's order, as ways out from the middle (x to the visitor,
 * y up, z to the front): on the crests of the side the visitor sees, far enough apart to be picked with
 * a finger, each about where a brain does what the project is about — speech, planning, the face, space,
 * sight, hearing. It is where they are put, and nothing the interface claims.
 */
const MARKS = [
  { name: "speech (LLM Interview Academy)", way: [0.58, -0.1, 0.74] },
  { name: "planning (My Company AI)", way: [0.44, 0.44, 0.74] },
  { name: "the face (Rick Clone)", way: [0.72, 0.42, 0.06] },
  { name: "space (Buraco Negro)", way: [0.52, 0.7, -0.46] },
  { name: "sight (Vorcaro)", way: [0.72, 0.1, -0.68] },
  { name: "hearing (MilClip)", way: [0.9, -0.24, -0.08] },
];
const usual = kept.slice(0, POINTS.usual);
const marks = MARKS.map(({ name, way }) => {
  const long = Math.hypot(...way);
  const d = way.map((value) => value / long);
  let best = null;
  let most = -Infinity;
  for (const place of usual) {
    if (place.part !== PART.left) continue;
    const p = placed(place.p);
    const far = Math.hypot(...p) || 1;
    const along = (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / far;
    const worth = along * 6 + place.on * 0.35 + (place.n[0] > 0 ? place.n[0] * 0.15 : -1);
    if (worth > most) [best, most] = [place, worth];
  }
  if (!best) throw new Error(`nowhere for ${name}`);
  return best;
});

/** Each open point joined to its nearest: the ways a spark may go, dearer down a wall than along a crest. */
const NODES = 28;
const walkable = usual.filter((place) => place.part !== PART.right && place.part !== PART.cerebellum && place.open > 0.25);
const spot = new Map(walkable.map((place, i) => [place, i]));
const nearest = (() => {
  const cell = 4;
  const grid = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  walkable.forEach(({ p }, i) => {
    const at = key(...p.map((value) => Math.floor(value / cell)));
    if (!grid.has(at)) grid.set(at, []);
    grid.get(at).push(i);
  });
  return walkable.map(({ p }, i) => {
    const [cx, cy, cz] = p.map((value) => Math.floor(value / cell));
    const found = [];
    for (let x = -1; x <= 1; x += 1) for (let y = -1; y <= 1; y += 1) for (let z = -1; z <= 1; z += 1) for (const j of grid.get(key(cx + x, cy + y, cz + z)) ?? []) if (j !== i) found.push([j, Math.hypot(...walkable[j].p.map((value, k) => value - p[k]))]);
    return found.sort((a, b) => a[1] - b[1]).slice(0, 9);
  });
})();
function way(from, to) {
  const cost = new Float64Array(walkable.length).fill(Infinity);
  const before = new Int32Array(walkable.length).fill(-1);
  const heap = [[0, from]];
  cost[from] = 0;
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const [l, r] = [2 * i + 1, 2 * i + 2];
        let least = i;
        if (l < heap.length && heap[l][0] < heap[least][0]) least = l;
        if (r < heap.length && heap[r][0] < heap[least][0]) least = r;
        if (least === i) break;
        [heap[i], heap[least]] = [heap[least], heap[i]];
        i = least;
      }
    }
    return top;
  };
  while (heap.length > 0) {
    const [spent, i] = pop();
    if (i === to) break;
    if (spent > cost[i]) continue;
    for (const [j, far] of nearest[i]) {
      const next = spent + far * (1 + 5 * (1 - walkable[j].on));
      if (next >= cost[j]) continue;
      cost[j] = next;
      before[j] = i;
      heap.push([next, j]);
      for (let k = heap.length - 1; k > 0; ) {
        const up = (k - 1) >> 1;
        if (heap[up][0] <= heap[k][0]) break;
        [heap[up], heap[k]] = [heap[k], heap[up]];
        k = up;
      }
    }
  }
  if (!Number.isFinite(cost[to])) return null;
  const line = [];
  for (let i = to; i >= 0; i = before[i]) line.unshift(walkable[i].p);
  return line;
}
/** A line as so many nodes, evenly along it, its corners eased. */
function even(line, count) {
  let eased = line.map((p) => [...p]);
  for (let pass = 0; pass < 3; pass += 1) eased = eased.map((p, i) => (i === 0 || i === eased.length - 1 ? p : p.map((value, k) => value * 0.5 + (eased[i - 1][k] + eased[i + 1][k]) * 0.25)));
  const along = [0];
  for (let i = 1; i < eased.length; i += 1) along.push(along[i - 1] + Math.hypot(...eased[i].map((value, k) => value - eased[i - 1][k])));
  const total = along[along.length - 1];
  let at = 0;
  return Array.from({ length: count }, (_, n) => {
    const wanted = (total * n) / (count - 1);
    while (at < along.length - 2 && along[at + 1] < wanted) at += 1;
    const k = along[at + 1] > along[at] ? (wanted - along[at]) / (along[at + 1] - along[at]) : 0;
    return eased[at].map((value, axis) => value + (eased[Math.min(at + 1, eased.length - 1)][axis] - value) * clamp(k, 0, 1));
  });
}
const foot = walkable.reduce((best, place, i) => (place.part === PART.stem && (best < 0 || place.p[1] < walkable[best].p[1]) ? i : best), -1);
const LINKS = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 1], [2, 5], [1, 3], [5, 255], [3, 255]];
const paths = LINKS.map(([a, b]) => {
  let line = way(spot.get(marks[a]), b === 255 ? foot : spot.get(marks[b]));
  // The stem hangs free of the cortex: where no way joins them, the spark leaves the crest nearest to it.
  if (!line && b === 255) {
    const top = walkable.reduce((best, place, i) => (place.part === PART.stem && (best < 0 || place.p[1] > walkable[best].p[1]) ? i : best), -1);
    const leave = walkable.reduce((best, place, i) => (place.part === PART.left && (best < 0 || Math.hypot(...place.p.map((value, k) => value - walkable[top].p[k])) < Math.hypot(...walkable[best].p.map((value, k) => value - walkable[top].p[k]))) ? i : best), -1);
    line = [...(way(spot.get(marks[a]), leave) ?? [marks[a].p]), ...(way(top, foot) ?? [walkable[top].p, walkable[foot].p])];
  }
  if (!line) throw new Error(`no way from ${a} to ${b}`);
  return { from: a, to: b, nodes: even(line, NODES) };
});
said(`${marks.length} marks, ${paths.length} ways`);

/* ---------------------------------------------------------------- the files */

const int16 = (value) => Math.round(clamp(value, -1, 1) * 32767);
/** A direction as two numbers: the octahedron unfolded on a square. */
function folded([x, y, z]) {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let [u, v] = [x / sum, y / sum];
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
  return [u, v].map((value) => Math.round(clamp(value, -1, 1) * 127));
}
const POINT = 10;
function writePoints(view, at, list) {
  for (const { p, n, light, part } of list) {
    placed(p).forEach((value, k) => view.setInt16(at + k * 2, int16(value), true));
    const [u, v] = folded(n);
    view.setInt8(at + 6, u);
    view.setInt8(at + 7, v);
    view.setUint8(at + 8, Math.round(clamp(light, 0, 1) * 255));
    view.setUint8(at + 9, part);
    at += POINT;
  }
  return at;
}
const words = (view, text) => [...text].forEach((letter, i) => view.setUint8(i, letter.charCodeAt(0)));

mkdirSync(out, { recursive: true });
{
  const size = 28 + usual.length * POINT + dark.points.length * 6 + dark.faces.length * 6 + marks.length * 8 + paths.length * (2 + NODES * 6);
  const view = new DataView(new ArrayBuffer(size));
  words(view, "NRL1");
  [usual.length, dark.points.length, dark.faces.length, marks.length, paths.length, NODES].forEach((value, i) => view.setUint32(4 + i * 4, value, true));
  let at = writePoints(view, 28, usual);
  for (const p of dark.points) for (const value of placed(p)) {
    view.setInt16(at, int16(value), true);
    at += 2;
  }
  for (const face of dark.faces) for (const vertex of face) {
    view.setUint16(at, vertex, true);
    at += 2;
  }
  for (const { p, n } of marks) {
    placed(p).forEach((value, k) => view.setInt16(at + k * 2, int16(value), true));
    folded(n).forEach((value, k) => view.setInt8(at + 6 + k, value));
    at += 8;
  }
  for (const { from, to, nodes } of paths) {
    view.setUint8(at, from);
    view.setUint8(at + 1, to);
    at += 2;
    for (const p of nodes) for (const value of placed(p)) {
      view.setInt16(at, int16(value), true);
      at += 2;
    }
  }
  if (at !== size) throw new Error(`wrote ${at} of ${size} bytes`);
  writeFileSync(join(out, "neural-cerebro.bin"), Buffer.from(view.buffer));
  said(`neural-cerebro.bin: ${(size / 1024).toFixed(0)} KB`);
}
{
  const more = kept.slice(POINTS.usual, POINTS.all);
  const view = new DataView(new ArrayBuffer(8 + more.length * POINT));
  words(view, "NRL+");
  view.setUint32(4, more.length, true);
  writePoints(view, 8, more);
  writeFileSync(join(out, "neural-cerebro-mais.bin"), Buffer.from(view.buffer));
  said(`neural-cerebro-mais.bin: ${(view.byteLength / 1024).toFixed(0)} KB`);
}
for (const [i, { p, open }] of marks.entries()) said(`mark ${i + 1} ${MARKS[i].name}: ${placed(p).map((value) => value.toFixed(2)).join(", ")} (open ${open.toFixed(2)})`);
