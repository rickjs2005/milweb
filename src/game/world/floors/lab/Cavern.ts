import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Path,
  PlaneGeometry,
  Points,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  Shape,
  TorusGeometry,
  Vector3,
  type CanvasTexture,
  type Material,
  type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { QualityTier } from "@/game/quality/profiles";
import { HQ } from "@/game/world/layout";
import { INK, paintedTexture, type Fonts } from "@/game/world/text";
import { at, box, chamfered, Kit, rod, swept } from "./hardware";
import { CAVERN, COPPER, CRYSTAL_SHAFT, CRYSTALS, DECK, GENESIS, PIT, POST, RAIL, RING, STATION, WORKSHOP } from "./plan";
import { contactShadowMaterial, FLAT_NORMAL_GLSL, hardwareMaterial, LAB_COLOURS, LIGHT_GLSL, NOISE_GLSL, litMaterial, TONE, type HallUniforms } from "./shading";

/** A small seeded random: the cavern is the same at every visit. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise on the CPU, for shaping the rock once. */
function hash3(x: number, y: number, z: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), sx), lerp(c(0, 1, 0), c(1, 1, 0), sx), sy),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), sx), lerp(c(0, 1, 1), c(1, 1, 1), sx), sy),
    sz,
  );
}
export function fbm3(x: number, y: number, z: number, octaves = 4): number {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * noise3(x * f, y * f, z * f);
    f *= 2.07;
    amp *= 0.5;
  }
  return sum;
}

/** Behind the backs of the lift cabins, with room: where the vault is pushed to there. */
const LIFT_BACK = HQ.lifts.wallX + HQ.lifts.wall + HQ.lifts.cabinDepth + 0.45;
/** Where the lifts' block stops being drawn on this floor, over its floor (FloorRuntime, keepOnlyTheLifts). */
const LIFT_TOP = HQ.lifts.cladTop - HQ.podium.height;

/**
 * How much of a point of the vault is pushed back behind the lifts (0 to 1). The shaft and its two
 * cabins are the building's, not the cavern's: one of the vault's masses stepped into the far cabin
 * (Rick, 20 Dec 2026: "um dos elevadores está bugando"). The push is whole over the cabins' height
 * and fades out before the edges of the lifts' wall and its top, where the rock shows from the hall:
 * nothing seen from the hall changes.
 */
function liftShove(x: number, y: number, z: number): number {
  if (x < HQ.lifts.wallX - 0.6) return 0;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  const across = Math.min(clamp((z - HQ.lifts.cladFarZ) / 0.4), clamp((HQ.lifts.cladNearZ - z) / 0.4));
  const full = HQ.lifts.cabinHeight + 0.32;
  const up = Math.min(clamp((y + 1.2) / 0.7), clamp((LIFT_TOP - y) / (LIFT_TOP - full)));
  return across * up;
}

/**
 * The rock: one vault of broken stone round the hall, its inside turned to us, fractured along
 * a line in its roof over the pit. Its lower half goes down past the floor into the dark: the
 * floor of the hall is a platform in the cavern, not the cavern's bottom.
 */
export function vaultGeometry(): BufferGeometry {
  // Triangles of even size all over: broken rock, not the gores of a globe.
  const geometry = new IcosahedronGeometry(1, 26);
  const position = geometry.getAttribute("position") as BufferAttribute;
  const { centre, radius, slit } = CAVERN;
  const v = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    v.fromBufferAttribute(position, i);
    const n = fbm3(v.x * 2.3 + 4.1, v.y * 2.3, v.z * 2.3 - 1.7, 5);
    const crag = fbm3(v.x * 6.2, v.y * 6.2 + 3, v.z * 6.2, 3);
    let r = 1 + (n - 0.5) * 0.42 + (crag - 0.5) * 0.18;
    // Big masses that step in towards the hall here and there.
    r -= Math.max(0, fbm3(v.x * 1.3 - 2, v.y * 1.3, v.z * 1.3 + 5, 3) - 0.55) * 0.55;
    let x = centre.x + v.x * radius.x * r;
    let y = centre.y + v.y * radius.y * r;
    let z = centre.z + v.z * radius.z * r;
    // The roof is split open along the line over the pit: pull it up into a crevice.
    if (y > 8) {
      const across = Math.abs(x - slit.x) / (slit.width * 2.2);
      const along = z < slit.z0 + 3 && z > slit.z1 - 3 ? 1 : 0;
      y += along * Math.exp(-across * across) * 6;
    }
    // Under the floor the rock comes in closer: a chasm round the platform, not an open sphere.
    if (y < -1) {
      const pull = Math.min(1, (-1 - y) / 8) * 0.28;
      x = centre.x + (x - centre.x) * (1 - pull);
      z = centre.z + (z - centre.z) * (1 - pull);
    }
    // Out of the lifts: pushed back behind their cabins.
    const shove = liftShove(x, y, z);
    if (shove > 0) x += Math.max(0, LIFT_BACK - x) * shove;
    position.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  bakeRock(geometry);
  return geometry;
}

/** Masses of broken rock round the hall, beyond its floor: where they stand, how big. */
const MASSES: readonly [number, number, number, number, number, number][] = [
  // x, y, z, width, height, depth
  [-19, -2, -4, 6, 11, 7],
  [-20, -1, -13, 7, 13, 6],
  [-15, 2, 5.5, 6, 9, 4],
  [-8, -3, 7.5, 7, 8, 4],
  [12, -1, 4.5, 5, 7, 3.5],
  [16, 4, 2.5, 3, 6, 3],
  // Behind the back edge, either side of the passage to Project Genesis (plan.ts, GENESIS): east of
  // it, and down under its slab (they stood where its room is, 20 Dec 2026); and the rock over its roof.
  [12.6, -2, -21.2, 6, 10, 4],
  [0, -7.2, -21.5, 6, 9, 4],
  [3.6, 7.0, -21.0, 6.7, 3.6, 5.2],
  // Under the roof, either side of the fracture and not opposite each other: the pattern of the vault broken where the day comes in.
  [-7.4, 15.2, -4.6, 6.5, 5.0, 6.0],
  [2.4, 15.8, -12.6, 5.0, 4.2, 7.5],
  [-6, -6, -1.2, 9, 4, 2.4],
  [4, -6, -18.4, 9, 4, 2.4],
  // In the corners of the picture from the lifts: rock close by, on either side.
  [13.6, -1, 2.2, 4, 8.5, 3],
  [13.2, -1, -19.6, 4.5, 9.5, 3],
];
export function boulderGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  MASSES.forEach(([x, y, z, w, h, d], i) => {
    const g = new IcosahedronGeometry(1, 2);
    const position = g.getAttribute("position") as BufferAttribute;
    const v = new Vector3();
    for (let k = 0; k < position.count; k += 1) {
      v.fromBufferAttribute(position, k);
      const r = 1 + (fbm3(v.x * 1.9 + i * 3.1, v.y * 1.9, v.z * 1.9 - i, 4) - 0.5) * 0.7;
      position.setXYZ(k, x + v.x * w * 0.5 * r, y + v.y * h * 0.5 * r, z + v.z * d * 0.5 * r);
    }
    parts.push(g);
  });
  const merged = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  bakeRock(merged);
  return merged;
}

/**
 * The rock's grain and veins, worked out once for each corner of its faces rather than for every
 * pixel every frame: a modest graphics chip draws the whole vault, wall to wall.
 */
export function bakeRock(geometry: BufferGeometry): void {
  const position = geometry.getAttribute("position") as BufferAttribute;
  const grain = new Float32Array(position.count);
  const vein = new Float32Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const g = fbm3(x * 0.55, y * 0.55, z * 0.55, 4);
    grain[i] = g;
    const v = noise3(x * 0.18 + g, y * 0.9 + g, z * 0.18 + g);
    vein[i] = Math.min(1, Math.max(0, (v - 0.62) / 0.08));
  }
  geometry.setAttribute("grain", new BufferAttribute(grain, 1));
  geometry.setAttribute("vein", new BufferAttribute(vein, 1));
}

export const ROCK_VERTEX = /* glsl */ `
  uniform float uFloorY;
  attribute float grain;
  attribute float vein;
  varying vec3 vHall;
  varying float vGrain;
  varying float vVein;
  void main() {
    vGrain = grain;
    vVein = vein;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const ROCK_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec3 vHall;
  varying float vGrain;
  varying float vVein;
  ${NOISE_GLSL}
  ${LIGHT_GLSL}
  ${FLAT_NORMAL_GLSL}
  void main() {
    vec3 n = labFlatNormal(vHall);
    float grain = vGrain;
    float vein = vVein;
    float facet = labHash(floor(n * 7.0 + 0.5) + floor(vHall * 0.5));
    vec3 base = mix(vec3(0.019, 0.019, 0.02), vec3(0.092, 0.089, 0.086), grain * (0.75 + 0.5 * facet));
    base = mix(base, vec3(0.14, 0.13, 0.12), vein * 0.45);
    // The rock takes the hall's light with half its colour: the amber is the machine's, not the cavern's.
    vec3 lit = labLight(vHall, n);
    vec3 colour = base * mix(vec3(dot(lit, vec3(0.3, 0.59, 0.11))), lit, 0.5);
    // The upper walls, turned to the fracture, catch the day it lets in.
    vec3 slitMid = vec3(SLIT_A.x, SLIT_A.y, (SLIT_A.z + SLIT_B.z) * 0.5);
    vec3 toSky = slitMid - vHall;
    float high = smoothstep(1.0, 11.0, vHall.y);
    colour += uDay * base * vec3(1.0, 0.97, 0.93) * pow(max(dot(n, normalize(toSky)), 0.0), 2.0) * high * 4.0 * exp(-length(toSky) * 0.11);
    // The lips of the fracture in the roof: daylight on the rock that frames it.
    float lip = smoothstep(11.0, 17.0, vHall.y) * exp(-pow((vHall.x - ${CAVERN.slit.x.toFixed(2)}) / 3.2, 2.0));
    colour += vec3(1.0, 0.97, 0.93) * lip * 0.9 * (0.35 + 0.65 * uDay);
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * What the workshop's screens show, four side by side: the dark ground of an editor, lines of
 * something written, a trace — drawn, not read, and nothing on them says anything: they are seen
 * from across the hall, through the glass.
 */
function paintReadouts(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const each = w / 4;
  // A small generator of its own, so that the screens are the same on every visit.
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let column = 0; column < 4; column += 1) {
    const x = column * each;
    ctx.fillStyle = column % 2 === 0 ? "#0e0f11" : "#100e0c";
    ctx.fillRect(x, 0, each, h);
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
    ctx.fillRect(x, 0, each, 14);
    if (column % 2 === 0) {
      // Lines of something written: an indent, a few words of different lengths, one of them in orange.
      for (let line = 0; line < 9; line += 1) {
        let at = x + 12 + Math.floor(random() * 3) * 14;
        const y = 26 + line * 14;
        const words = 2 + Math.floor(random() * 4);
        for (let word = 0; word < words; word += 1) {
          const wide = 10 + random() * 38;
          if (at + wide > x + each - 12) break;
          ctx.fillStyle = random() > 0.84 ? "rgba(255, 106, 31, 0.85)" : `rgba(214, 206, 192, ${0.32 + random() * 0.4})`;
          ctx.fillRect(at, y, wide, 4);
          at += wide + 7;
        }
      }
    } else {
      // A trace over a faint grid, and the measure it ends at.
      ctx.strokeStyle = "rgba(214, 206, 192, 0.1)";
      ctx.lineWidth = 1;
      for (let g = 1; g < 5; g += 1) {
        ctx.beginPath();
        ctx.moveTo(x + 12, 20 + g * 24);
        ctx.lineTo(x + each - 12, 20 + g * 24);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255, 122, 48, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      let level = 100;
      for (let step = 0; step <= 30; step += 1) {
        level = Math.max(34, Math.min(128, level + (random() - 0.56) * 22));
        const px = x + 12 + (step / 30) * (each - 24);
        if (step === 0) ctx.moveTo(px, level);
        else ctx.lineTo(px, level);
      }
      ctx.stroke();
    }
  }
}

/** What the command post's screen shows: the sight, drawn — a ring, a cross, its ticks — in the one amber. */
function paintSight(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = "#0b0a09";
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.3;
  ctx.strokeStyle = "rgba(255, 138, 58, 0.22)";
  ctx.lineWidth = 2;
  ctx.strokeRect(w * 0.07, h * 0.07, w * 0.86, h * 0.86);
  ctx.strokeStyle = "rgba(255, 150, 70, 0.95)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
  ctx.stroke();
  // The cross, open in the middle; and a tick at each quarter.
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * r * 0.16, cy + dy * r * 0.16);
    ctx.lineTo(cx + dx * r * 1.32, cy + dy * r * 1.32);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255, 190, 120, 1)";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(228, 223, 212, 0.5)";
  for (let i = 0; i < 4; i += 1) ctx.fillRect(w * 0.12 + i * w * 0.05, h * 0.86, w * 0.035, h * 0.018);
}

const HALL_VERTEX = /* glsl */ `
  uniform float uFloorY;
  varying vec3 vHall;
  void main() {
    vec4 local = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    vec4 world = modelMatrix * local;
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/**
 * The crystals: hexagonal columns with a point, cut flat, lit from inside by the day they catch.
 * Where each stands, how it leans and how deep its foot is are the plan's (CRYSTALS): the plan
 * answers for none of them being over the floor that is walked on.
 */
export function crystalGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const m = new Matrix4();
  const q = new Quaternion();
  for (const crystal of CRYSTALS) {
    const column = crystal.height * CRYSTAL_SHAFT;
    const point = crystal.height - column;
    const shaft = new CylinderGeometry(crystal.radius, crystal.radius * crystal.flare, column, 6, 1);
    shaft.translate(0, column / 2, 0);
    const tip = new ConeGeometry(crystal.radius, point, 6, 1);
    tip.translate(0, column + point / 2, 0);
    // Where round the column each point is, in sixths: whole numbers are the edges between its six faces.
    const sides = (g: BufferGeometry): BufferGeometry => {
      const flat = g.toNonIndexed();
      const uv = flat.getAttribute("uv");
      const around = new Float32Array(uv.count);
      for (let i = 0; i < uv.count; i += 1) around[i] = uv.getX(i) * 6;
      flat.setAttribute("around", new BufferAttribute(around, 1));
      flat.deleteAttribute("uv");
      return flat;
    };
    const one = mergeGeometries([sides(shaft), sides(tip)])!;
    shaft.dispose();
    tip.dispose();
    // Each column turned on its own axis, then leant towards the pit (towards -z) and a little sideways.
    q.setFromEuler(new Euler(crystal.lean, crystal.turn, crystal.roll, "XYZ"));
    m.compose(new Vector3(crystal.x, -crystal.sink, crystal.z), q, new Vector3(1, 1, 1));
    one.applyMatrix4(m);
    // How far up its own column each point is: the base is smoky, the tip clear.
    const count = one.getAttribute("position").count;
    const up = new Float32Array(count);
    const pos = one.getAttribute("position");
    for (let i = 0; i < count; i += 1) up[i] = Math.min(1, Math.max(0, (pos.getY(i) + 2.5) / crystal.height));
    one.setAttribute("rise", new BufferAttribute(up, 1));
    parts.push(one);
  }
  const merged = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return merged;
}

const CRYSTAL_VERTEX = /* glsl */ `
  uniform float uFloorY;
  attribute float rise;
  attribute float around;
  varying vec3 vHall;
  varying float vRise;
  varying float vAround;
  void main() {
    vRise = rise;
    vAround = around;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const CRYSTAL_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec3 vHall;
  varying float vRise;
  varying float vAround;
  ${NOISE_GLSL}
  ${LIGHT_GLSL}
  ${FLAT_NORMAL_GLSL}
  void main() {
    vec3 n = labFlatNormal(vHall);
    vec3 view = normalize(cameraPosition - (vHall + vec3(0.0, uFloorY, 0.0)));
    float facing = abs(dot(n, view));
    float fresnel = pow(1.0 - facing, 2.5);
    // Each cut face its own: some catch the light, some are dark glass.
    float facet = labHash(floor(n * 4.0 + 0.5) + vec3(floor(vRise * 3.0)));
    float streak = labNoise(vec3(vHall.x * 2.4, vHall.y * 0.3, vHall.z * 2.4));
    // Ivory towards the tip, smoky quartz at the base, with streaks along the column.
    vec3 smoke = vec3(0.03, 0.025, 0.021);
    vec3 ivory = vec3(0.5, 0.46, 0.4);
    float clear = smoothstep(0.05, 0.85, vRise);
    vec3 body = mix(smoke, ivory, clear * (0.05 + 0.95 * facet * facet) * (0.55 + 0.45 * streak));
    vec3 light = labLight(vHall, n);
    // Light caught inside the stone, warm, more towards the clear tip and along its streaks.
    vec3 inner = vec3(1.0, 0.78, 0.5) * (0.1 + 0.6 * streak * streak) * (0.3 + clear * 1.6);
    // A hard glint where a face turns the daylight from the fracture to the eye.
    vec3 sky = normalize(vec3(${CAVERN.slit.x.toFixed(2)}, ${CAVERN.slit.y.toFixed(2)}, -8.55) - vHall);
    float glint = pow(max(dot(reflect(-view, n), sky), 0.0), 18.0);
    // The pool of daylight under the fracture would wash a face to paper: its light bends over, as glass takes it.
    float lum = dot(light, vec3(0.3, 0.59, 0.11));
    vec3 soft = light / (1.0 + 0.9 * lum);
    vec3 colour = body * soft * 0.85 + inner * (0.14 + min(lum, 2.0) * 0.1)
      + vec3(1.0, 0.95, 0.88) * (fresnel * 0.34 + glint * 1.5) * (0.3 + 0.7 * facet) * (0.2 + min(lum, 2.0) * 0.26);
    // Quartz (20 Dec 2026): an ivory line along each edge between two cut faces, and the stone darker
    // towards its foot, where it comes out of the rock — the big faces as they were.
    float side = fract(vAround);
    float ridge = 1.0 - smoothstep(0.0, 0.05, min(side, 1.0 - side));
    colour += vec3(0.95, 0.9, 0.8) * ridge * (0.05 + min(lum, 2.0) * 0.12) * (0.4 + 0.6 * clear);
    colour *= mix(0.55, 1.0, smoothstep(-0.5, 2.2, vHall.y));
    // Daylight is what they hold: with the fracture turned down for a black hole, they go with it.
    colour *= 0.4 + 0.6 * uDay;
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The floor of the hall: a slab of graphite plates with a hole for the pit, as thick as a platform is. */
function deckGeometry(): BufferGeometry {
  const shape = new Shape();
  // The shape is drawn in (x, z); turned flat about x, its depth hangs under y = 0.
  shape.moveTo(DECK.west, DECK.front);
  shape.lineTo(DECK.west, DECK.back);
  shape.lineTo(DECK.east, DECK.back);
  shape.lineTo(DECK.east, DECK.front);
  shape.lineTo(DECK.west, DECK.front);
  const hole = new Path();
  hole.absarc(PIT.x, PIT.z, PIT.edge, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geometry = new ExtrudeGeometry(shape, { depth: DECK.thickness, bevelEnabled: false, curveSegments: 72 });
  // Extruded towards +z of the shape: turn it so that it hangs under y = 0.
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

const DECK_FRAGMENT = /* glsl */ `
  uniform float uTime;
  varying vec3 vHall;
  ${NOISE_GLSL}
  ${LIGHT_GLSL}
  ${FLAT_NORMAL_GLSL}
  void main() {
    vec3 n = labFlatNormal(vHall);
    vec3 base = vec3(0.020, 0.019, 0.018);
    float sheen = 0.0;
    if (n.y > 0.5) {
      // Plates of graphite: a joint round each, a little chamfer, each plate a shade of its own.
      vec2 cell = vHall.xz / ${DECK.plate.toFixed(2)};
      vec2 f = fract(cell);
      vec2 edge = min(f, 1.0 - f) * ${DECK.plate.toFixed(2)};
      float joint = 1.0 - smoothstep(0.004, 0.012, min(edge.x, edge.y));
      float chamfer = 1.0 - smoothstep(0.012, 0.03, min(edge.x, edge.y));
      float tone = labHash(vec3(floor(cell), 2.0));
      // A smooth, fine grain (it was a hash of 11-cm cells: a stipple of pixels under the camera, 20 Dec 2026).
      float rough = labNoise(vec3(vHall.x * 7.0, 1.7, vHall.z * 7.0));
      base = vec3(0.04, 0.037, 0.034) * (0.82 + 0.36 * tone) * (0.95 + 0.1 * rough);
      base *= 1.0 - joint * 0.6;
      base += vec3(0.016, 0.015, 0.013) * chamfer * (1.0 - joint);
      sheen = 0.2 + 0.1 * rough * tone;
    }
    vec3 light = labLight(vHall, n);
    vec3 view = normalize(cameraPosition - (vHall + vec3(0.0, uFloorY, 0.0)));
    // A rough reflection of the light above: a dull pool, never a mirror.
    float spec = pow(max(dot(reflect(-view, n), vec3(0.0, 1.0, 0.0)), 0.0), 5.0) * sheen;
    vec3 colour = base * light + light * spec;
    // The chamfer of each plate catches the light that grazes the floor: the plates read as plates.
    if (n.y > 0.5) {
      vec2 f = fract(vHall.xz / ${DECK.plate.toFixed(2)});
      vec2 edge = min(f, 1.0 - f) * ${DECK.plate.toFixed(2)};
      float lip = (1.0 - smoothstep(0.012, 0.03, min(edge.x, edge.y))) * smoothstep(0.004, 0.012, min(edge.x, edge.y));
      colour += light * lip * 0.05;
    }
    // Polished graphite gives back, blurred, the light over the pit: a warm streak towards the eye.
    if (n.y > 0.5) {
      vec3 r = reflect(-view, n);
      vec3 toGlow = normalize(vec3(${PIT.x.toFixed(2)}, ${(RING.y + 0.5).toFixed(2)}, ${PIT.z.toFixed(2)}) - vHall);
      vec3 toDisc = normalize(uHole.xyz - vHall);
      vec3 toDay = normalize(vec3(${CAVERN.slit.x.toFixed(2)}, 9.0, ${PIT.z.toFixed(2)}) - vHall);
      colour += vec3(1.0, 0.5, 0.2) * pow(max(dot(r, toGlow), 0.0), 30.0) * (0.03 + 0.06 * uCore);
      colour += vec3(1.0, 0.55, 0.2) * pow(max(dot(r, toDisc), 0.0), 40.0) * 0.22 * min(uHole.w, 1.5);
      colour += vec3(1.0, 0.96, 0.9) * pow(max(dot(r, toDay), 0.0), 24.0) * 0.1 * uDay;
    }
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The line of copper in the floor, and the pulse that runs along it from the lifts to the pit. */
const COPPER_VERTEX = /* glsl */ `
  uniform float uFloorY;
  varying vec3 vHall;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const COPPER_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPulseAt;
  uniform float uFloorY;
  uniform float uCore;
  varying vec3 vHall;
  void main() {
    // The pulse leaves the threshold and runs to the rim: bright at its head, a short tail behind.
    float head = ${COPPER.x1.toFixed(2)} - (uTime - uPulseAt) * 7.5;
    float behind = vHall.x - head;
    float pulse = behind >= 0.0 ? exp(-behind * 1.6) : exp(behind * 12.0);
    pulse *= step(0.0, uTime - uPulseAt) * step(${COPPER.x0.toFixed(2)} - 1.0, head);
    vec3 copper = vec3(0.71, 0.36, 0.2);
    float idle = 0.35 + 0.08 * sin(uTime * 1.3 + vHall.x * 0.9) + uCore * 0.25;
    vec3 colour = copper * idle + vec3(1.0, 0.55, 0.25) * pulse * 3.0;
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The shafts of daylight from the fracture down to the pit: cones of light in the dust. */
const SHAFT_VERTEX = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying float vDown;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vDown = uv.y;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const SHAFT_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uStrength;
  varying vec3 vNormalW;
  varying vec3 vWorld;
  varying float vDown;
  ${NOISE_GLSL}
  void main() {
    vec3 view = normalize(cameraPosition - vWorld);
    float core = pow(abs(dot(normalize(vNormalW), view)), 3.0);
    // Brightest high up, fading as it comes down; the dust in it drifts.
    float fade = smoothstep(0.05, 0.55, vDown) * (0.3 + 0.7 * vDown);
    float dust = 0.72 + 0.28 * sin(vWorld.y * 0.9 + uTime * 0.6 + sin(vWorld.x * 1.7 + vWorld.z * 1.3));
    // A shaft is seen from a distance; walked into, it thins away instead of becoming fog.
    float away = smoothstep(2.5, 9.0, length(cameraPosition - vWorld));
    float a = core * fade * dust * uStrength * away;
    gl_FragColor = vec4(vec3(1.0, 0.96, 0.9) * a * 0.9, 1.0);
  }
`;

const DUST_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  attribute float seed;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    p.y = mod(p.y - uTime * (0.08 + seed * 0.1), 14.0) - 1.0;
    p.x += sin(uTime * 0.2 + seed * 40.0) * 0.4;
    p.z += cos(uTime * 0.17 + seed * 30.0) * 0.4;
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    vTwinkle = 0.5 + 0.5 * sin(uTime * 1.7 + seed * 60.0);
    gl_PointSize = uSize * (0.6 + seed) / -view.z;
    gl_Position = projectionMatrix * view;
  }
`;
const DUST_FRAGMENT = /* glsl */ `
  varying float vTwinkle;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.0, length(d)) * (0.3 + 0.7 * vTwinkle);
    gl_FragColor = vec4(vec3(1.0, 0.95, 0.88) * a * 0.5, 1.0);
  }
`;

/**
 * The hall in the rock, built once when the Lab's floor is: the vault, the crystals, the floor
 * and its copper, the pit and its railing, the workshop with the floor's number, the daylight
 * and the dust in it. Static but for the light: the pulse on the copper, the shafts and the dust.
 */
export class Cavern {
  readonly root = new Group();
  readonly textures: Texture[] = [];
  private readoutTexture: CanvasTexture | null = null;
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly copper: ShaderMaterial;
  private readonly shafts: ShaderMaterial;
  private shaftMesh: Mesh | null = null;
  /** How strong the light in the air is on this machine, and how far it is hushed (0 to 1). */
  private shaftStrength = 0.85;
  private hushed = 0;
  /** The camera is in the Genesis room: the hall's light in the air is not drawn (it would hang in the room). */
  private away = false;
  private tier: QualityTier = "high";
  private readonly dust: Points;
  private readonly dustMaterial: ShaderMaterial;

  constructor(
    private readonly shared: HallUniforms,
    floorY: number,
    fonts: Fonts,
    number: string,
  ) {
    this.root.name = "Lab:Cavern";
    this.root.position.y = floorY;

    // The vault of rock.
    const rockMaterial = this.keep(new ShaderMaterial({ uniforms: { ...shared }, vertexShader: ROCK_VERTEX, fragmentShader: ROCK_FRAGMENT, side: BackSide }));
    // The rock is behind everything and its shading is the costliest thing on the screen (3.4 ms of GPU a frame at
    // the railing on the Intel UHD, 20 Dec 2026). Solid things are drawn in the order their materials were made,
    // so the first of them, the vault, was shaded whole and then covered. Drawn last of what is solid, what the
    // floor, the machine, the arms and the people hide of it is never shaded. (The floor stays early: it is what
    // hides the pit's structure and the rock under it — drawn late, it cost more than it saved.)
    const late = (mesh: Mesh, order: number): Mesh => {
      mesh.renderOrder = order;
      return mesh;
    };
    this.add(late(new Mesh(this.geo(vaultGeometry()), rockMaterial), 20), "Rock:vault");
    // Great masses of rock standing in round the floor's edges: the hall's silhouette.
    const boulderMaterial = this.keep(new ShaderMaterial({ uniforms: { ...shared }, vertexShader: ROCK_VERTEX, fragmentShader: ROCK_FRAGMENT }));
    this.add(late(new Mesh(this.geo(boulderGeometry()), boulderMaterial), 16), "Rock:masses");

    // The crystals, on the left.
    const crystalMaterial = this.keep(new ShaderMaterial({ uniforms: { ...shared }, vertexShader: CRYSTAL_VERTEX, fragmentShader: CRYSTAL_FRAGMENT }));
    this.add(late(new Mesh(this.geo(crystalGeometry()), crystalMaterial), 16), "Crystals");

    // The floor, and the posts under it that carry it over the dark.
    const deckMaterial = this.keep(new ShaderMaterial({ uniforms: { ...shared }, vertexShader: HALL_VERTEX, fragmentShader: DECK_FRAGMENT, side: DoubleSide }));
    this.add(new Mesh(this.geo(deckGeometry()), deckMaterial), "Deck");
    this.addSupports();

    // The copper in the floor: a line from each lift, the two running side by side to the command post.
    this.copper = this.keep(
      new ShaderMaterial({ uniforms: { ...shared, uPulseAt: { value: -100 } }, vertexShader: COPPER_VERTEX, fragmentShader: COPPER_FRAGMENT }),
    );
    const lines: BufferGeometry[] = [];
    for (const [lift, side] of [[-6.3, 1], [-10.8, -1]] as const) {
      const z = COPPER.z + (side * COPPER.apart) / 2;
      const run: [number, number, number, number][] = [
        [COPPER.x1, lift, COPPER.joins, z],
        [COPPER.joins, z, COPPER.x0, z],
      ];
      for (const [ax, az, bx, bz] of run) {
        const length = Math.hypot(ax - bx, az - bz) + COPPER.width * 0.5;
        const line = new BoxGeometry(length, 0.012, COPPER.width);
        line.rotateY(Math.atan2(-(az - bz), ax - bx));
        line.translate((ax + bx) / 2, 0.006, (az + bz) / 2);
        lines.push(line.toNonIndexed());
        line.dispose();
      }
    }
    const copperGeometry = this.geo(mergeGeometries(lines)!);
    for (const line of lines) line.dispose();
    this.add(new Mesh(copperGeometry, this.copper), "Copper");

    this.addPit();
    this.addRailings();
    this.addPost();
    this.addStation();
    this.addWorkshop(fonts, number);

    // The day through the fracture: a few cones of light, and the dust that drifts in them.
    this.shafts = this.keep(
      new ShaderMaterial({
        uniforms: { uTime: shared.uTime, uStrength: { value: 0.85 } },
        vertexShader: SHAFT_VERTEX,
        fragmentShader: SHAFT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    const shaftParts: BufferGeometry[] = [];
    const random = seeded(77);
    // A few beams, fanning out from the fracture over the middle down towards the floor: from the
    // lifts they spread like the light through a gap in a roof does.
    const beams: [[number, number, number], [number, number, number], number, number][] = [
      // from (in the fracture), to (low in the hall), radius there, radius here
      [[-2.4, 15.5, -7.6], [-3.6, -1.5, -2.6], 0.35, 1.7],
      [[-2.4, 15.5, -8.6], [-2.2, -2.5, -8.3], 0.6, 2.9],
      [[-2.4, 15.5, -9.5], [-3.2, -1.5, -14.2], 0.3, 1.6],
      [[-2.3, 15.5, -8.1], [-0.6, -0.5, -5.6], 0.18, 0.9],
      [[-2.5, 15.5, -9.0], [-1.2, -0.5, -11.6], 0.2, 1.0],
    ];
    const upright = new Vector3(0, 1, 0);
    for (const [from, to, top, bottom] of beams) {
      const a = new Vector3(...from);
      const b = new Vector3(...to);
      const height = a.distanceTo(b);
      const cone = new CylinderGeometry(top, bottom, height, 24, 1, true);
      const turn = new Quaternion().setFromUnitVectors(upright, a.clone().sub(b).normalize());
      cone.applyQuaternion(turn);
      cone.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      shaftParts.push(cone);
      random();
    }
    const shaftGeometry = this.geo(mergeGeometries(shaftParts)!);
    for (const part of shaftParts) part.dispose();
    const shaftMesh = new Mesh(shaftGeometry, this.shafts);
    this.shaftMesh = shaftMesh;
    shaftMesh.renderOrder = 3;
    this.add(shaftMesh, "Daylight");

    // A warm haze in the depth of the hall, behind the intelligence: the day in the dust, far off.
    const haze = this.keep(
      new ShaderMaterial({
        uniforms: { uCore: shared.uCore },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uCore;
          varying vec2 vUv;
          void main() {
            vec2 d = (vUv - vec2(0.5, 0.42)) * vec2(1.3, 2.2);
            float a = exp(-dot(d, d) * 2.2) * (0.17 + 0.08 * uCore);
            gl_FragColor = vec4(vec3(1.0, 0.68, 0.4) * a, 1.0);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    const hazeGeometry = this.geo(new PlaneGeometry(40, 24));
    hazeGeometry.rotateY(Math.PI / 2);
    hazeGeometry.translate(-17.5, 5, PIT.z);
    const hazeMesh = new Mesh(hazeGeometry, haze);
    hazeMesh.renderOrder = 1;
    this.add(hazeMesh, "Haze");

    const count = 520;
    const dustPositions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      dustPositions[i * 3] = CAVERN.slit.x - 1.2 + (random() - 0.5) * 7;
      dustPositions[i * 3 + 1] = random() * 14;
      dustPositions[i * 3 + 2] = CAVERN.slit.z1 + random() * (CAVERN.slit.z0 - CAVERN.slit.z1);
      seeds[i] = random();
    }
    const dustGeometry = this.geo(new BufferGeometry());
    dustGeometry.setAttribute("position", new BufferAttribute(dustPositions, 3));
    dustGeometry.setAttribute("seed", new BufferAttribute(seeds, 1));
    this.dustMaterial = this.keep(
      new ShaderMaterial({
        uniforms: { uTime: shared.uTime, uSize: { value: 26 } },
        vertexShader: DUST_VERTEX,
        fragmentShader: DUST_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.dust = new Points(dustGeometry, this.dustMaterial);
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 4;
    this.add(this.dust, "Dust");
  }

  /** Sends the pulse along the copper, from the threshold to the rim, now. */
  pulse(): void {
    this.copper.uniforms.uPulseAt!.value = this.shared.uTime.value;
  }

  /** The finest things go first on a modest machine: the dust, then half the light in the air. */
  setTier(tier: QualityTier): void {
    this.tier = tier;
    this.dust.visible = tier !== "low" && !this.away;
    this.shaftStrength = tier === "low" ? 0.6 : 0.85;
    this.hush(this.hushed);
  }

  /**
   * The camera has gone into the Genesis room (or come out of it): the cones of daylight and the
   * dust in them are the hall's, and some of them reach down past the back edge, where the room is.
   */
  elsewhere(away: boolean): void {
    if (away === this.away) return;
    this.away = away;
    this.dust.visible = this.tier !== "low" && !away;
    this.hush(this.hushed);
  }

  /**
   * The light in the air goes down (0 to 1) while a black hole hangs in front of it: the hall is
   * dimmed behind that, and the cones are not drawn into the dark — which is what pays for the
   * dimming on a modest machine.
   */
  hush(amount: number): void {
    this.hushed = Math.min(1, Math.max(0, amount));
    const strength = this.shaftStrength * (1 - this.hushed);
    this.shafts.uniforms.uStrength!.value = strength;
    if (this.shaftMesh) this.shaftMesh.visible = strength > 0.02 && !this.away;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const texture of this.textures) texture.dispose();
    this.root.clear();
  }

  private keep<T extends Material>(material: T): T {
    this.materials.push(material);
    return material;
  }

  private geo<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  private add(object: Object3D, name: string): void {
    object.name = name;
    object.matrixAutoUpdate = false;
    object.updateMatrix();
    this.root.add(object);
  }

  /** Posts of steel under the floor's edges, down into the dark. */
  private addSupports(): void {
    const steel = this.keep(litMaterial(this.shared, { colour: LAB_COLOURS.steel.clone().multiplyScalar(0.35), shine: 0.4 }));
    const spots: [number, number][] = [];
    for (let x = DECK.west + 1.2; x < DECK.east - 1; x += 4.2) spots.push([x, DECK.front - 0.6], [x, DECK.back + 0.6]);
    for (let z = DECK.back + 2; z < DECK.front - 1; z += 4.2) spots.push([DECK.west + 0.6, z]);
    const post = this.geo(new BoxGeometry(0.42, 9, 0.42));
    post.translate(0, -4.5 - DECK.thickness, 0);
    const posts = new InstancedMesh(post, steel, spots.length);
    const m = new Matrix4();
    spots.forEach(([x, z], i) => posts.setMatrixAt(i, m.makeTranslation(x, 0, z)));
    this.add(posts, "Deck:supports");
  }

  /**
   * The pit: its machined ring at the floor, its wall going down past three recessed levels —
   * each a walkway round it, carried on brackets, with a kerb and lamps under it —, the braces
   * that cross between the floor and the first of them, niches for service with a light inside,
   * conduits down the wall, and far under all of it the emitter, lost in the dark. Nothing closes
   * the middle: it is looked down into.
   */
  private addPit(): void {
    const ringMaterial = this.keep(litMaterial(this.shared, { colour: LAB_COLOURS.steel.clone().multiplyScalar(0.7), shine: 0.9, grain: 0.1 }));
    const ring = this.geo(new RingGeometry(PIT.edge, PIT.rim, 96, 1));
    ring.rotateX(-Math.PI / 2);
    ring.translate(PIT.x, 0.004, PIT.z);
    this.add(new Mesh(ring, ringMaterial), "Pit:ring");
    // The edge's lip: a band of steel round the hole, as deep as the floor.
    const lip = this.geo(new CylinderGeometry(PIT.edge, PIT.edge, DECK.thickness + 0.02, 96, 1, true));
    lip.translate(PIT.x, -DECK.thickness / 2, PIT.z);
    this.add(new Mesh(lip, this.keep(litMaterial(this.shared, { colour: LAB_COLOURS.steel.clone().multiplyScalar(0.5), shine: 0.6, side: BackSide, flat: false }))), "Pit:lip");

    // The wall, inside: panels with their seams, a row of small working lamps under each level, darker as it goes down.
    const rows = PIT.levels.map((level) => `row = max(row, step(abs(vHall.y - ${(level - 0.3).toFixed(2)}), 0.035));`).join("\n            ");
    const wallMaterial = this.keep(
      new ShaderMaterial({
        uniforms: { ...this.shared },
        side: BackSide,
        vertexShader: HALL_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vHall;
          ${NOISE_GLSL}
          ${LIGHT_GLSL}
          ${FLAT_NORMAL_GLSL}
          void main() {
            vec3 n = labFlatNormal(vHall);
            float angle = atan(vHall.z - ${PIT.z.toFixed(2)}, vHall.x - ${PIT.x.toFixed(2)});
            float panel = fract(angle * 7.639);
            float seam = 1.0 - smoothstep(0.0, 0.03, min(panel, 1.0 - panel));
            float course = 1.0 - smoothstep(0.0, 0.02, abs(fract(vHall.y * 0.87) - 0.5));
            vec3 base = vec3(0.034, 0.032, 0.03) * (1.0 - seam * 0.6) * (1.0 - course * 0.35) * (0.8 + 0.4 * labNoise(vHall * 1.7));
            // The lamps: small and warm, in pairs, a few of them out.
            float row = 0.0;
            ${rows}
            float pair = step(abs(fract(angle * 7.639 + 0.5) - 0.5), 0.11) * step(0.035, abs(fract(angle * 7.639 + 0.5) - 0.5));
            float lamp = row * pair * step(0.3, labHash(vec3(floor(angle * 7.639 + 0.5), floor(vHall.y), 1.0)));
            // The day does not go down it: what light there is under the floor is the ring's and the lamps'.
            float deep = smoothstep(${(-PIT.depth).toFixed(2)}, -0.6, vHall.y);
            vec3 colour = base * labLight(vHall, n) * (0.35 + 1.25 * deep) + vec3(1.0, 0.45, 0.14) * lamp * (0.9 + 1.1 * deep);
            gl_FragColor = vec4(colour, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    const wall = this.geo(new CylinderGeometry(PIT.edge, PIT.edge, PIT.depth, 72, 6, true));
    wall.translate(PIT.x, -DECK.thickness - PIT.depth / 2, PIT.z);
    this.add(new Mesh(wall, wallMaterial), "Pit:wall");

    // What is built into it: one geometry, about the pit's axis.
    const kit = new Kit();
    const { edge, walk, levels } = PIT;
    const round = (a: number, r: number, y: number, tilt = 0) => at(Math.cos(a) * r, y, Math.sin(a) * r, 0, -a, tilt);
    levels.forEach((level, index) => {
      // The walkway: a slab round the wall, a kerb on its inner edge.
      const inner = edge - walk;
      kit.add(swept([[inner, level - 0.09], [edge, level - 0.09], [edge, level], [inner, level], [inner, level - 0.09]], 0, Math.PI * 2, 72), TONE.darkSteel);
      kit.add(swept([[inner, level], [inner + 0.05, level], [inner + 0.05, level + 0.11], [inner, level + 0.11], [inner, level]], 0, Math.PI * 2, 72), TONE.graphite);
      // Its brackets, and a lamp on the kerb between each two.
      const bays = 16;
      for (let i = 0; i < bays; i += 1) {
        const a = ((i + (index % 2) * 0.5) / bays) * Math.PI * 2;
        kit.add(box(walk * 1.12, 0.07, 0.07), TONE.darkSteel, { place: round(a, edge - walk * 0.5, level - 0.4, Math.atan2(0.62, -walk)) });
        if (index < 2) kit.add(box(0.03, 0.03, 0.16), TONE.amber, { place: round(a + Math.PI / bays, inner + 0.025, level + 0.125) });
      }
    });
    // Between the floor and the first level: braces crossed in every other bay, a post between bays.
    const top = -DECK.thickness - 0.12;
    const foot = levels[0] + 0.02;
    const bays = 12;
    const out = edge - 0.07;
    for (let i = 0; i < bays; i += 1) {
      const a = (i / bays) * Math.PI * 2 + Math.PI / bays;
      kit.add(box(0.1, top - foot, 0.12), TONE.darkSteel, { place: round(a, out, (top + foot) / 2) });
      if (i % 2 === 1) continue;
      const mid = a + Math.PI / bays;
      const chord = 2 * out * Math.sin(Math.PI / bays);
      const reach = out * Math.cos(Math.PI / bays) - 0.03;
      const lean = Math.atan2(top - foot, chord);
      for (const way of [-1, 1]) kit.add(box(0.07, 0.08, Math.hypot(chord, top - foot) - 0.1), TONE.steel, { place: at(Math.cos(mid) * reach, (top + foot) / 2, Math.sin(mid) * reach, way * lean, -mid, 0) });
    }
    // Niches for service, one level down: a frame, dark inside, a light over the door.
    for (const a of [0.52, 2.62, -2.62, -0.52, 1.57, -1.57]) {
      const y = (levels[0] + levels[1]) / 2 + 0.1;
      kit.add(chamfered(0.12, 1.5, 0.96, 0.02), TONE.graphite, { place: round(a, edge - 0.05, y) });
      kit.add(box(0.03, 1.28, 0.74), TONE.rubber, { place: round(a, edge - 0.115, y - 0.04) });
      kit.add(box(0.03, 0.04, 0.5), TONE.amber, { place: round(a, edge - 0.12, y + 0.66) });
    }
    // Conduits down the wall, in threes, clamped at every level.
    for (const a of [0.26, 1.83, 3.4, -1.31]) {
      for (const off of [-0.035, 0, 0.035]) {
        kit.add(rod(0.05, PIT.depth - 0.5, "y", 8), off === 0 ? TONE.steel : TONE.rubber, { place: round(a + off, edge - 0.09, -DECK.thickness - (PIT.depth - 0.5) / 2 - 0.1) });
      }
      for (const level of levels) kit.add(box(0.1, 0.08, 0.5), TONE.darkSteel, { place: round(a, edge - 0.07, level + 0.6) });
    }
    // The emitter at the bottom: a drum on a foot, ribbed, its mouth open upwards.
    const depth = -DECK.thickness - PIT.depth;
    kit.add(rod(1.5, 0.3, "y", 28, 1.25), TONE.darkSteel, { place: at(0, depth + 0.15, 0) });
    kit.add(rod(0.95, 0.7, "y", 24, 0.8), TONE.graphite, { place: at(0, depth + 0.65, 0) });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      kit.add(box(0.7, 0.5, 0.06), TONE.darkSteel, { place: round(a, 1.15, depth + 0.5) });
    }
    kit.add(rod(0.62, 0.04, "y", 24), TONE.lamp, { place: at(0, depth + 1.02, 0) });
    const built = this.geo(kit.build());
    built.translate(PIT.x, 0, PIT.z);
    this.add(new Mesh(built, this.keep(hardwareMaterial(this.shared))), "Pit:structure");

    // The bottom: dark plates, conduits towards the emitter, and what little of its light reaches them.
    const bottomMaterial = this.keep(
      new ShaderMaterial({
        uniforms: { ...this.shared },
        vertexShader: HALL_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vHall;
          ${NOISE_GLSL}
          ${LIGHT_GLSL}
          void main() {
            vec2 d = vHall.xz - vec2(${PIT.x.toFixed(2)}, ${PIT.z.toFixed(2)});
            float r = length(d);
            float angle = atan(d.y, d.x);
            float conduit = (1.0 - smoothstep(0.0, 0.06, abs(fract(angle * 0.9549) - 0.5) * r * 1.2)) * step(1.5, r);
            vec3 base = vec3(0.016, 0.015, 0.014) * (0.8 + 0.4 * labNoise(vHall * 2.0));
            // The emitter's own light on the plates round it, dim: it is lost down here.
            float pool = exp(-r * r * 0.22) * (0.3 + 0.2 * uCore + 0.05 * sin(uTime * 1.7));
            vec3 colour = base * (0.25 + pool * 5.0) + vec3(1.0, 0.4, 0.1) * pool * 0.05 + vec3(0.6, 0.3, 0.14) * conduit * 0.05;
            gl_FragColor = vec4(colour, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    // The rim of the hole, lit: a thin line of the one colour all round, just under the floor.
    const rim = this.geo(new TorusGeometry(PIT.edge - 0.04, 0.022, 6, 140));
    rim.rotateX(Math.PI / 2);
    rim.translate(PIT.x, -0.05, PIT.z);
    this.add(new Mesh(rim, this.keep(new MeshBasicMaterial({ color: new Color(1.0, 0.36, 0.08).multiplyScalar(0.8) }))), "Pit:rim");
    const bottom = this.geo(new CircleGeometry(PIT.edge, 72));
    bottom.rotateX(-Math.PI / 2);
    bottom.translate(PIT.x, depth, PIT.z);
    this.add(new Mesh(bottom, bottomMaterial), "Pit:bottom");
  }

  /**
   * The command post (plan.ts, POST): a small pedestal of graphite standing in the railing where
   * the two lines of copper arrive, its screen tilted to whoever stands at it. The exercise is
   * opened here.
   */
  private addPost(): void {
    const { width, depth, height, tilt } = POST;
    const kit = new Kit();
    kit.add(chamfered(depth + 0.16, 0.07, width + 0.16, 0.02), TONE.darkSteel, { place: at(0, 0.035, 0) });
    kit.add(chamfered(depth, height - 0.2, width, 0.03), TONE.graphite, { place: at(0, 0.07 + (height - 0.2) / 2, 0) });
    // A seam round its waist, and a slit of light down the face the visitor sees.
    kit.add(box(depth + 0.012, 0.02, width + 0.012), TONE.darkSteel, { place: at(0, height * 0.52, 0) });
    kit.add(box(0.012, height * 0.3, 0.03), TONE.amber, { place: at(depth / 2 + 0.004, height * 0.3, 0) });
    kit.add(box(0.03, 0.02, width * 0.7), TONE.amber, { place: at(depth / 2 + 0.085, 0.082, 0) });
    // Its head: a slab tilted towards the lifts, the screen let into it.
    const head = at(0.02, height - 0.06, 0, 0, 0, -tilt);
    kit.add(chamfered(depth + 0.12, 0.07, width + 0.1, 0.02), TONE.graphite, { place: head });
    kit.add(chamfered(depth + 0.02, 0.012, width, 0.004), TONE.rubber, { place: at(0.02, height - 0.06, 0, 0, 0, -tilt).multiply(new Matrix4().makeTranslation(0, 0.038, 0)) });
    const body = this.geo(kit.build());
    body.translate(POST.x, 0, POST.z);
    this.add(new Mesh(body, this.keep(hardwareMaterial(this.shared))), "Post:body");

    // The screen: the sight, drawn once.
    const texture = paintedTexture(256, 256, paintSight);
    this.textures.push(texture);
    const face = new PlaneGeometry(depth - 0.06, width - 0.08);
    face.rotateX(-Math.PI / 2);
    // Its picture's top away from whoever reads it.
    face.rotateY(Math.PI / 2);
    face.applyMatrix4(at(0.02, height - 0.06, 0, 0, 0, -tilt).multiply(new Matrix4().makeTranslation(0, 0.046, 0)));
    face.translate(POST.x, 0, POST.z);
    this.add(new Mesh(this.geo(face), this.keep(new MeshBasicMaterial({ map: texture, toneMapped: false, color: new Color(0.95, 0.95, 0.95) }))), "Post:screen");

    // What it leaves on the floor under itself.
    const dark = new CircleGeometry(0.62, 20);
    dark.rotateX(-Math.PI / 2);
    dark.translate(POST.x, 0.011, POST.z);
    const shadow = new Mesh(this.geo(dark), this.keep(contactShadowMaterial(0.5)));
    shadow.renderOrder = 1;
    this.add(shadow, "Post:shadow");
  }

  /** The railing round the pit and along the floor's edges where the rock falls away. */
  private addRailings(): void {
    const material = this.keep(litMaterial(this.shared, { colour: LAB_COLOURS.steel.clone().multiplyScalar(0.55), shine: 0.9, flat: false, grain: 0.05 }));
    const posts: [number, number][] = [];
    const rails: BufferGeometry[] = [];
    const around = Math.round((2 * Math.PI * PIT.rim) / RAIL.spacing);
    for (let i = 0; i < around; i += 1) {
      const a = (i / around) * Math.PI * 2;
      posts.push([PIT.x + Math.cos(a) * PIT.rim, PIT.z + Math.sin(a) * PIT.rim]);
    }
    for (const [height, thickness] of [[RAIL.height, 0.028], [RAIL.height * 0.62, 0.012], [RAIL.height * 0.3, 0.012]] as const) {
      const torus = new TorusGeometry(PIT.rim, thickness, 6, 120);
      torus.rotateX(Math.PI / 2);
      torus.translate(PIT.x, height, PIT.z);
      rails.push(torus);
    }
    // Along the edges: the north edge, the south edge east of the passage to Project Genesis (its
    // rock closes the edge from the workshop to there), the west edge.
    const edges: [number, number, number, number][] = [
      [DECK.west + 0.05, DECK.front - 0.06, DECK.east - 0.2, DECK.front - 0.06],
      [GENESIS.x1 + 0.1, DECK.back + 0.06, DECK.east - 0.2, DECK.back + 0.06],
      [DECK.west + 0.06, WORKSHOP.z - 0.05, DECK.west + 0.06, DECK.front - 0.06],
    ];
    for (const [x0, z0, x1, z1] of edges) {
      const length = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(1, Math.round(length / RAIL.spacing));
      for (let i = 0; i <= steps; i += 1) posts.push([x0 + ((x1 - x0) * i) / steps, z0 + ((z1 - z0) * i) / steps]);
      for (const [height, thickness] of [[RAIL.height, 0.05], [RAIL.height * 0.62, 0.022], [RAIL.height * 0.3, 0.022]] as const) {
        const bar = new BoxGeometry(Math.abs(x1 - x0) + thickness, thickness, Math.abs(z1 - z0) + thickness);
        bar.translate((x0 + x1) / 2, height, (z0 + z1) / 2);
        rails.push(bar.toNonIndexed());
        bar.dispose();
      }
    }
    const post = this.geo(new BoxGeometry(RAIL.post, RAIL.height, RAIL.post));
    post.translate(0, RAIL.height / 2, 0);
    const postMesh = new InstancedMesh(post, material, posts.length);
    const m = new Matrix4();
    posts.forEach(([x, z], i) => postMesh.setMatrixAt(i, m.makeTranslation(x, 0, z)));
    this.add(postMesh, "Railing:posts");
    // A small warm light at the foot of each post.
    const foot = this.geo(new BoxGeometry(0.07, 0.025, 0.07));
    foot.translate(0, 0.015, 0);
    const feet = new InstancedMesh(foot, this.keep(new MeshBasicMaterial({ color: new Color(1.0, 0.62, 0.3).multiplyScalar(1.6) })), posts.length);
    posts.forEach(([x, z], i) => feet.setMatrixAt(i, m.makeTranslation(x, 0, z)));
    this.add(feet, "Railing:lights");
    const indexed = rails.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry));
    const merged = this.geo(mergeGeometries(indexed)!);
    for (const geometry of [...rails, ...indexed]) if (geometry !== merged) geometry.dispose();
    this.add(new Mesh(merged, material), "Railing:rails");
  }

  /** What the screens of the hall show (the workshop's, the technical station's): painted once, shared. */
  private readouts(): CanvasTexture {
    if (!this.readoutTexture) {
      this.readoutTexture = paintedTexture(1024, 160, paintReadouts);
      this.textures.push(this.readoutTexture);
    }
    return this.readoutTexture;
  }

  /**
   * The technical station at the arm that checks the plate (plan.ts, STATION): an instrument
   * panel hung on the railing's inner side, over the machined ring, tilted to whoever stands at
   * the railing — the director of the floor works at it, on the floor, outside the railing.
   */
  private addStation(): void {
    const { angle, width, depth, low, high } = STATION;
    const tilt = Math.atan2(high - low, depth);
    const length = Math.hypot(high - low, depth);
    const middle = PIT.rim - 0.04 - depth / 2;
    // Local z out of the pit, then turned to the station's place round it.
    const place = (geometry: BufferGeometry, lift = 0) => {
      geometry.translate(0, lift, 0);
      geometry.rotateX(tilt);
      geometry.rotateY(Math.PI / 2 - angle);
      geometry.translate(PIT.x + Math.cos(angle) * middle, (low + high) / 2, PIT.z + Math.sin(angle) * middle);
      return geometry;
    };
    const parts: BufferGeometry[] = [];
    const slab = new BoxGeometry(width, 0.04, length);
    parts.push(place(slab).toNonIndexed());
    slab.dispose();
    // Two brackets down to the railing's top bar.
    for (const side of [-1, 1]) {
      const bracket = new BoxGeometry(0.035, 0.2, 0.035);
      bracket.translate(side * (width / 2 - 0.09), -0.1, length / 2 - 0.05);
      parts.push(place(bracket).toNonIndexed());
      bracket.dispose();
    }
    const body = this.geo(mergeGeometries(parts)!);
    for (const part of parts) part.dispose();
    this.add(new Mesh(body, this.keep(litMaterial(this.shared, { colour: new Color(0.06, 0.058, 0.055), shine: 0.5, grain: 0.1 }))), "Station:body");
    // Its face: a readout, dim — the lamp of the hall is the intelligence, not this.
    const face = new PlaneGeometry(width - 0.1, length - 0.08);
    face.rotateX(-Math.PI / 2);
    const uv = face.getAttribute("uv");
    for (let v = 0; v < uv.count; v += 1) uv.setX(v, (1 + uv.getX(v)) / 4);
    const screen = this.geo(place(face, 0.023));
    this.add(new Mesh(screen, this.keep(new MeshBasicMaterial({ map: this.readouts(), toneMapped: false, color: new Color(0.7, 0.7, 0.7) }))), "Station:screen");
  }

  /**
   * The workshop in the rock: two storeys of concrete and glass, lit inside, benches and screens
   * seen through the glass, a stair up to the gallery, and the floor's number in orange on the
   * concrete of its east end, which faces the lifts.
   */
  private addWorkshop(fonts: Fonts, number: string): void {
    const { x0, x1, z, depth, storey, storeys } = WORKSHOP;
    const back = z - depth;
    const top = storey * storeys;
    // Matt concrete in boards (20 Dec 2026): the "blur" on the end with the 04 was never a texture's — there is none —
    // but this material's grain, a noise in cells of 32 cm at ±35 %, which from across the hall read as pixels.
    const concrete = this.keep(litMaterial(this.shared, { colour: new Color(0.13, 0.125, 0.115), shine: 0.12, grain: 0.06, joints: true }));
    const slabs: BufferGeometry[] = [];
    const block = (bx0: number, bx1: number, by0: number, by1: number, bz0: number, bz1: number) => {
      const g = new BoxGeometry(Math.abs(bx1 - bx0), Math.abs(by1 - by0), Math.abs(bz1 - bz0));
      g.translate((bx0 + bx1) / 2, (by0 + by1) / 2, (bz0 + bz1) / 2);
      slabs.push(g.toNonIndexed());
      g.dispose();
    };
    // The east end (with the number), the floors, the roof, the columns of the front.
    block(x1 - 0.5, x1, 0, top + 0.6, back, z + 0.15);
    block(x0, x1, storey - 0.22, storey + 0.05, back, z + 0.12);
    block(x0, x1, top, top + 0.6, back, z + 0.4);
    block(x0, x1, -0.4, 0.06, back, z + 0.05);
    for (let x = x1 - 3.0; x > x0 + 0.5; x -= 3.4) block(x - 0.16, x + 0.16, 0, top, z - 0.3, z + 0.02);
    // The back, lit by the work going on: a wall of concrete behind the benches.
    block(x0, x1, 0, top, back, back + 0.3);
    const shell = this.geo(mergeGeometries(slabs)!);
    for (const g of slabs) g.dispose();
    this.add(new Mesh(shell, concrete), "Workshop:shell");

    // Inside: benches, shelving, the stair to the gallery, the gallery's rail.
    const furniture: BufferGeometry[] = [];
    const piece = (bx0: number, bx1: number, by0: number, by1: number, bz0: number, bz1: number) => {
      const g = new BoxGeometry(Math.abs(bx1 - bx0), Math.abs(by1 - by0), Math.abs(bz1 - bz0));
      g.translate((bx0 + bx1) / 2, (by0 + by1) / 2, (bz0 + bz1) / 2);
      furniture.push(g.toNonIndexed());
      g.dispose();
    };
    for (let i = 0; i < 4; i += 1) {
      const bx = x1 - 2.4 - i * 3.3;
      piece(bx - 1.2, bx + 1.2, 0, 0.92, back + 1.0, back + 1.8);
      piece(bx - 1.2, bx + 1.2, storey, storey + 0.92, back + 1.0, back + 1.8);
      piece(bx - 0.9, bx + 0.9, storey * 0 + 1.6, storey * 0 + 2.9, back + 0.32, back + 0.42);
    }
    // A stair against the east end, up to the gallery.
    for (let s = 0; s < 12; s += 1) piece(x1 - 1.6, x1 - 0.5, (s + 1) * (storey / 12) - 0.08, (s + 1) * (storey / 12), z - 1.0 - s * 0.38, z - 1.38 - s * 0.38);
    // A piece of equipment in for maintenance, on the floor by the glass.
    piece(x1 - 4.2, x1 - 3.0, 0, 1.3, z - 2.6, z - 1.4);
    const inside = this.geo(mergeGeometries(furniture)!);
    for (const g of furniture) g.dispose();
    this.add(new Mesh(inside, this.keep(litMaterial(this.shared, { colour: new Color(0.06, 0.058, 0.055), shine: 0.3 }))), "Workshop:inside");

    // Its own light: strips on the ceiling of each storey.
    const lamps: BufferGeometry[] = [];
    for (let level = 0; level < storeys; level += 1) {
      for (let x = x1 - 1.5; x > x0 + 0.6; x -= 2.2) {
        const g = new BoxGeometry(1.6, 0.04, 0.1);
        g.translate(x, (level + 1) * storey - 0.3, z - depth / 2);
        lamps.push(g.toNonIndexed());
        g.dispose();
      }
    }
    const lampGeometry = this.geo(mergeGeometries(lamps)!);
    for (const g of lamps) g.dispose();
    const lampMaterial = this.keep(new MeshBasicMaterial({ color: new Color(1.0, 0.82, 0.6).multiplyScalar(1.4) }));
    this.add(new Mesh(lampGeometry, lampMaterial), "Workshop:lamps");

    // The screens over the benches. They were eight planes of one colour brighter than white,
    // drawn with the lamps: from the hall, through the glass, eight blank white rectangles
    // (Rick's note of 19 Dec 2026). A screen somebody works at has something on it, and is
    // dimmer than the lamp over it: each shows a readout of its own, painted once.
    const readouts = this.readouts();
    const screens: BufferGeometry[] = [];
    for (let level = 0; level < storeys; level += 1) {
      for (let i = 0; i < 4; i += 1) {
        const g = new PlaneGeometry(1.5, 0.95);
        g.translate(x1 - 2.4 - i * 3.3, level * storey + 2.25, back + 0.45);
        // Each takes its own quarter of the painting.
        const uv = g.getAttribute("uv");
        const column = (i + level * 2) % 4;
        for (let v = 0; v < uv.count; v += 1) uv.setX(v, (column + uv.getX(v)) / 4);
        screens.push(g);
      }
    }
    const screenGeometry = this.geo(mergeGeometries(screens)!);
    for (const g of screens) g.dispose();
    const screenMaterial = this.keep(new MeshBasicMaterial({ map: readouts, toneMapped: false, color: new Color(0.62, 0.62, 0.62) }));
    this.add(new Mesh(screenGeometry, screenMaterial), "Workshop:screens");

    // The glass of its front: dark, a little reflecting, seen through.
    const glass = this.keep(
      new ShaderMaterial({
        uniforms: { ...this.shared },
        vertexShader: HALL_VERTEX,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vHall;
          ${NOISE_GLSL}
          ${LIGHT_GLSL}
          void main() {
            vec3 view = normalize(cameraPosition - (vHall + vec3(0.0, uFloorY, 0.0)));
            float fresnel = pow(1.0 - abs(view.z), 2.0);
            vec3 tint = vec3(0.05, 0.05, 0.048);
            float a = 0.16 + fresnel * 0.4;
            vec3 colour = tint + labLight(vHall, vec3(0.0, 0.0, 1.0)) * 0.05 * fresnel;
            gl_FragColor = vec4(colour, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    );
    const panes: BufferGeometry[] = [];
    for (let level = 0; level < storeys; level += 1) {
      const g = new PlaneGeometry(x1 - x0 - 0.5, storey - 0.4);
      g.translate((x0 + x1 - 0.5) / 2, level * storey + storey / 2 - 0.05, z + 0.01);
      panes.push(g);
    }
    const paneGeometry = this.geo(mergeGeometries(panes)!);
    for (const g of panes) g.dispose();
    const paneMesh = new Mesh(paneGeometry, glass);
    paneMesh.renderOrder = 2;
    this.add(paneMesh, "Workshop:glass");

    // The floor's number, in orange on the concrete of the east end, facing the lifts.
    const label = paintedTexture(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = INK.signal;
      ctx.font = `800 400px ${fonts.display}`;
      ctx.textAlign = "center";
      ctx.fillText(number, w / 2, h * 0.82);
    });
    this.textures.push(label);
    const numberMaterial = this.keep(new MeshBasicMaterial({ map: label, transparent: true, depthWrite: false, toneMapped: false, color: new Color(1.15, 1.15, 1.15) }));
    // As large in the picture as the reference's (a sixteenth of its width), and where it is whole in both
    // pictures on a 16:9 screen: under the top edge of the arrival at the railing, and between the right
    // arm and the right edge of the exercise's (holeView). Measured on captures, 20 Dec 2026.
    const plate = this.geo(new PlaneGeometry(1.2, 1.2));
    const numberMesh = new Mesh(plate, numberMaterial);
    // Since 20 Dec 2026 the rock of the passage to Project Genesis stands against this end from the back
    // edge on (z -17.1): the number is wholly in front of it, at the end's front corner.
    numberMesh.position.set(x1 + 0.012, top - 2.75, DECK.back + 0.62);
    numberMesh.rotation.y = Math.PI / 2;
    numberMesh.renderOrder = 2;
    this.add(numberMesh, "Workshop:number");
  }
}
