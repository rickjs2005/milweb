// The figure in the Lab's Genesis chamber, as points: sampled once from a human model the
// building already ships (Quaternius's casual man, CC0 1.0 — see README, "Characters"), in the
// pose it stands at rest in, and written to public/experiments/genesis-figura.bin. Run with
// `npm run genesis:figure`; the result is the same at every run (the random is seeded).
//
// What is kept is a study, not the model: points spaced over the surface, dense on the head, the
// shoulders, the chest and the right hand, thinning out down the legs and along the left forearm
// until they are gone; a few hundred filaments between near points of the upper body; and, in
// the head, a small net of brighter points. The head is bowed a little. Nothing of the model's
// colours, clothes or face is kept: only where its surface is.
//
// The file (little-endian):
//   "GNS1", then five uint32: points, filaments, net points, net filaments, and the scale (µm per unit)
//   points:          int16 x, y, z, uint8 alpha, uint8 part   (part: 0 body, 1 hand, 2 thinning)
//   filaments:       uint16 a, b                              (indices into the points)
//   net points:      int16 x, y, z
//   net filaments:   uint16 a, b                              (indices into the net points)
// Positions are in metres times 1e6 / scale, with the feet at y 0, the body's middle at x = z = 0,
// facing +z, and 1.7 m tall.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MeshoptDecoder } from "meshoptimizer";
import { AnimationMixer, Box3, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const source = join(root, "public/models/characters/casual-man.glb");
const out = join(root, "public/experiments/genesis-figura.bin");

const HEIGHT = 1.7;
const POINTS = 5200;
const SEED = 0x6e5e51;
/** µm per unit of the stored positions: ±32767 units is ±2.1 m. */
const SCALE = 64;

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
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

await MeshoptDecoder.ready;
const bytes = readFileSync(source);
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
const scene = gltf.scene;
const idle = gltf.animations.find((clip) => clip.name === "idle");
if (!idle) throw new Error("The model has no idle clip.");
// At rest: the first instant of its standing clip, the arms down by its sides.
const mixer = new AnimationMixer(scene);
mixer.clipAction(idle).play();
mixer.update(0);
scene.updateMatrixWorld(true);

// Every triangle of the posed surface, in the scene's space.
const triangles = [];
const v = new Vector3();
scene.traverse((object) => {
  if (!object.isSkinnedMesh && !object.isMesh) return;
  const geometry = object.geometry;
  const position = geometry.getAttribute("position");
  const posed = [];
  for (let i = 0; i < position.count; i += 1) {
    if (object.isSkinnedMesh) object.getVertexPosition(i, v);
    else v.fromBufferAttribute(position, i);
    v.applyMatrix4(object.matrixWorld);
    posed.push(v.clone());
  }
  const index = geometry.index;
  const count = index ? index.count : position.count;
  for (let i = 0; i < count; i += 3) {
    const a = posed[index ? index.getX(i) : i];
    const b = posed[index ? index.getX(i + 1) : i + 1];
    const c = posed[index ? index.getX(i + 2) : i + 2];
    const area = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).length() / 2;
    if (area > 0) triangles.push({ a, b, c, area });
  }
});
if (triangles.length === 0) throw new Error("No surface in the model.");

// Feet at 0, middle at x = z = 0, 1.7 m tall.
const box = new Box3();
for (const { a, b, c } of triangles) box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
const tall = box.max.y - box.min.y;
const k = HEIGHT / tall;
const mid = new Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
const place = (p) => new Vector3((p.x - mid.x) * k, (p.y - mid.y) * k, (p.z - mid.z) * k);

// The head bowed a little, from the base of the neck: forward, towards +z.
const NECK = HEIGHT * 0.835;
const BOW = 0.24;
const bow = (p) => {
  const w = smooth(NECK - 0.04, NECK + 0.06, p.y);
  if (w <= 0) return p;
  const angle = BOW * w;
  const dy = p.y - NECK;
  return new Vector3(p.x, NECK + dy * Math.cos(angle) - p.z * Math.sin(angle), dy * Math.sin(angle) + p.z * Math.cos(angle));
};

/**
 * How much of the body is kept at a point (0 to 1), and which part it is. The figure faces +z: its
 * right side is -x. The right hand is whole and the left forearm thins out; the legs thin out to
 * nothing at the feet.
 */
function part(p) {
  const h = p.y / HEIGHT;
  const side = Math.abs(p.x) / HEIGHT;
  // The hands hang at about the hips; the forearms from there to the elbows.
  const arm = side > 0.11 && h > 0.36 && h < 0.66;
  if (arm && p.x < 0 && h < 0.5) return { keep: 1, alpha: 1, part: 1 };
  if (arm && p.x > 0) {
    const gone = smooth(0.62, 0.42, h);
    return { keep: 0.55 - 0.5 * gone, alpha: 0.85 - 0.7 * gone, part: 2 };
  }
  if (h < 0.5) {
    const legs = smooth(0.04, 0.5, h);
    return { keep: 0.04 + 0.5 * legs, alpha: 0.12 + 0.68 * legs, part: 2 };
  }
  // Head and chest the brightest; the belly a little less.
  return { keep: 0.7 + 0.3 * smooth(0.5, 0.75, h), alpha: 0.78 + 0.22 * smooth(0.55, 0.85, h), part: 0 };
}

const random = seeded(SEED);
const total = triangles.reduce((sum, t) => sum + t.area, 0);
const cumulative = [];
let run = 0;
for (const t of triangles) {
  run += t.area / total;
  cumulative.push(run);
}
const pick = (u) => {
  let lo = 0;
  let hi = cumulative.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (cumulative[m] < u) lo = m + 1;
    else hi = m;
  }
  return triangles[lo];
};

// Spaced: a new point is not let in nearer than this to one already kept (a grid of cells to look in).
const SPACING = 0.0125;
const cells = new Map();
const cellOf = (p) => `${Math.floor(p.x / 0.05)},${Math.floor(p.y / 0.05)},${Math.floor(p.z / 0.05)}`;
const near = (p, limit) => {
  const cx = Math.floor(p.x / 0.05), cy = Math.floor(p.y / 0.05), cz = Math.floor(p.z / 0.05);
  for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) for (let dz = -1; dz <= 1; dz += 1) {
    for (const q of cells.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) if (q.p.distanceTo(p) < limit) return true;
  }
  return false;
};

const kept = [];
for (let tries = 0; kept.length < POINTS && tries < POINTS * 60; tries += 1) {
  const t = pick(random());
  let u = random();
  let w = random();
  if (u + w > 1) {
    u = 1 - u;
    w = 1 - w;
  }
  const raw = new Vector3().copy(t.a).multiplyScalar(1 - u - w).addScaledVector(t.b, u).addScaledVector(t.c, w);
  const p = bow(place(raw));
  // The tail of hair the model wears at the back of its head is not part of the study: a body, not a person.
  if (p.z < -0.11 && p.y > HEIGHT * 0.8 && p.y < HEIGHT * 0.96) continue;
  const { keep, alpha, part: which } = part(p);
  if (random() > keep) continue;
  if (near(p, SPACING * (which === 1 ? 0.6 : 1))) continue;
  const item = { p, alpha, part: which };
  kept.push(item);
  const key = cellOf(p);
  if (!cells.has(key)) cells.set(key, []);
  cells.get(key).push(item);
}

// Shuffled, so that any first n of them are spread over the whole figure (a modest machine draws fewer).
for (let i = kept.length - 1; i > 0; i -= 1) {
  const j = Math.floor(random() * (i + 1));
  [kept[i], kept[j]] = [kept[j], kept[i]];
}
const indexOf = new Map(kept.map((item, i) => [item, i]));

// Filaments: from points of the upper body and the right hand to one or two near ones.
const filaments = [];
const seen = new Set();
for (const item of kept) {
  const h = item.p.y / HEIGHT;
  if (item.part === 2 || (h < 0.55 && item.part !== 1)) continue;
  if (random() > (item.part === 1 ? 0.7 : 0.42)) continue;
  const around = [];
  const cx = Math.floor(item.p.x / 0.05), cy = Math.floor(item.p.y / 0.05), cz = Math.floor(item.p.z / 0.05);
  for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) for (let dz = -1; dz <= 1; dz += 1) {
    for (const q of cells.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
      const d = q.p.distanceTo(item.p);
      if (q !== item && q.part !== 2 && d > 0.02 && d < 0.055) around.push({ q, d });
    }
  }
  around.sort((a, b) => a.d - b.d);
  for (const { q } of around.slice(0, random() < 0.35 ? 2 : 1)) {
    const a = indexOf.get(item);
    const b = indexOf.get(q);
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(key)) continue;
    seen.add(key);
    filaments.push([a, b]);
  }
}

// The net in the head: points in a small ellipsoid where the brain would be, each joined to its nearest.
const head = kept.filter((item) => item.p.y > HEIGHT * 0.9);
const centre = head.reduce((sum, item) => sum.add(item.p), new Vector3()).multiplyScalar(1 / Math.max(1, head.length));
const net = [];
while (net.length < 64) {
  const q = new Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
  if (q.lengthSq() > 1) continue;
  net.push(new Vector3(centre.x + q.x * 0.055, centre.y + 0.012 + q.y * 0.042, centre.z + q.z * 0.06));
}
const netFilaments = [];
const netSeen = new Set();
net.forEach((p, i) => {
  const order = net.map((q, j) => ({ j, d: q.distanceTo(p) })).filter(({ j }) => j !== i).sort((a, b) => a.d - b.d);
  for (const { j } of order.slice(0, 2)) {
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    if (netSeen.has(key)) continue;
    netSeen.add(key);
    netFilaments.push([i, j]);
  }
});

const unit = (m) => {
  const value = Math.round((m * 1e6) / SCALE);
  if (value < -32768 || value > 32767) throw new Error(`A coordinate out of range: ${m}`);
  return value;
};
const size = 4 + 5 * 4 + kept.length * 8 + filaments.length * 4 + net.length * 6 + netFilaments.length * 4;
const buffer = Buffer.alloc(size);
let at = 0;
buffer.write("GNS1", at, "ascii");
at += 4;
for (const value of [kept.length, filaments.length, net.length, netFilaments.length, SCALE]) {
  buffer.writeUInt32LE(value, at);
  at += 4;
}
for (const item of kept) {
  buffer.writeInt16LE(unit(item.p.x), at);
  buffer.writeInt16LE(unit(item.p.y), at + 2);
  buffer.writeInt16LE(unit(item.p.z), at + 4);
  buffer.writeUInt8(Math.round(item.alpha * 255), at + 6);
  buffer.writeUInt8(item.part, at + 7);
  at += 8;
}
for (const [a, b] of filaments) {
  buffer.writeUInt16LE(a, at);
  buffer.writeUInt16LE(b, at + 2);
  at += 4;
}
for (const p of net) {
  buffer.writeInt16LE(unit(p.x), at);
  buffer.writeInt16LE(unit(p.y), at + 2);
  buffer.writeInt16LE(unit(p.z), at + 4);
  at += 6;
}
for (const [a, b] of netFilaments) {
  buffer.writeUInt16LE(a, at);
  buffer.writeUInt16LE(b, at + 2);
  at += 4;
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, buffer);
const parts = [0, 1, 2].map((which) => kept.filter((item) => item.part === which).length);
console.log(JSON.stringify({ out, bytes: size, points: kept.length, parts, filaments: filaments.length, net: net.length, netFilaments: netFilaments.length, tall: Number(tall.toFixed(4)) }));
