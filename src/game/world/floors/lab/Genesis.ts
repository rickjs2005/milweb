import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  FrontSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
  type CanvasTexture,
  type PerspectiveCamera,
  type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { QualityTier } from "@/game/quality/profiles";
import { INK, paintedTexture, type Fonts } from "@/game/world/text";
import { bakeRock, fbm3, ROCK_FRAGMENT, ROCK_VERTEX, seeded } from "./Cavern";
import { doorSections, SECTION } from "./genesisDoor";
import { FIGURE_PART, FIGURE_POINTS, type FigureData } from "./genesisFigure";
import { at, band, Kit, rod } from "./hardware";
import { DECK, GENESIS, GENESIS_CROWN, GENESIS_NUMBER, genesisCopper, rackSpots } from "./plan";
import { FLAT_NORMAL_GLSL, LAB_COLOURS, LIGHT_GLSL, litMaterial, NOISE_GLSL, type HallUniforms } from "./shading";

/** What the passage's plate and sign say, in the visitor's language (dictionary: `genesis`). */
export interface GenesisWords {
  readonly number: string;
  readonly name: string;
  readonly status: string;
  readonly sign: string;
  /** The amber band under the sign, and the reader's word as it lets the door open. */
  readonly caution: string;
  readonly granted: string;
  /** The plan of the project, on the room's north wall: three subjects of research, nothing to pick. */
  readonly plan: { readonly title: string; readonly topics: readonly [string, string, string] };
}

/** What the reader at the door shows: nothing asked yet, somebody within reach, access granted. */
export type ReaderState = "idle" | "near" | "granted";

/** The plate, turned about its west end from the south wall towards whoever comes round the wall: its middle, on the plan. */
export function plateMiddle(): { x: number; z: number } {
  const { plaque, room, plate } = GENESIS;
  const west = plaque.x - plaque.width / 2;
  return { x: west + (plaque.width / 2) * Math.cos(plate.turn), z: room.z0 - (plaque.width / 2) * Math.sin(plate.turn) };
}

/**
 * What a surface of the passage's room is made of (the `tone` of its vertices): one material draws
 * the room and everything in it that is solid, lit by the room's own lights — the chamber's glow,
 * the lamp over the plate, the door's two lines of amber and the light along the foot of the walls.
 */
const ROOM_TONE = { concrete: 0, plates: 1, ceiling: 2, graphite: 3, copper: 4, ivory: 5, lamp: 6, rubber: 7, plate: 8, hazard: 9 } as const;

const ROOM_VERTEX = /* glsl */ `
  uniform float uFloorY;
  attribute float tone;
  attribute float ridge;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying float vTone;
  varying float vRidge;
  void main() {
    vTone = tone;
    vRidge = ridge;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    vNormalHall = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const C = GENESIS.chamber;
const ROOM_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFloorY;
  uniform float uGlow;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying float vTone;
  varying float vRidge;
  ${NOISE_GLSL}
  const vec3 GLOW_AT = vec3(${C.x.toFixed(2)}, 1.75, ${C.z.toFixed(2)});
  const vec3 LAMP_AT = vec3(${plateMiddle().x.toFixed(2)}, 4.25, ${(plateMiddle().z + 0.75).toFixed(2)});
  const vec3 LAMP_AIM = vec3(${plateMiddle().x.toFixed(2)}, 2.5, ${plateMiddle().z.toFixed(2)});
  const vec3 DOOR_A = vec3(${(GENESIS.door.x0 + 0.02).toFixed(2)}, 1.5, ${(GENESIS.z1 - 0.06).toFixed(2)});
  const vec3 DOOR_B = vec3(${(GENESIS.door.x1 - 0.02).toFixed(2)}, 1.5, ${(GENESIS.z1 - 0.06).toFixed(2)});
  const vec3 AMBER = vec3(1.0, 0.45, 0.14);
  const vec3 LAMP = vec3(1.0, 0.84, 0.64);

  // The room's light at a point: the chamber's glow, the lamp on the plate, the door's lines, the foot of the walls.
  vec3 roomLight(vec3 p, vec3 n) {
    vec3 toGlow = GLOW_AT - p;
    float dGlow = length(toGlow);
    vec3 light = AMBER * uGlow * (0.18 + 0.82 * max(dot(n, toGlow / max(dGlow, 1e-3)), 0.0)) * 2.6 / (1.0 + dGlow * dGlow * 0.42);
    vec3 toLamp = LAMP_AT - p;
    float dLamp = length(toLamp);
    vec3 l = toLamp / max(dLamp, 1e-3);
    float cone = smoothstep(0.86, 0.96, dot(-l, normalize(LAMP_AIM - LAMP_AT)));
    light += LAMP * max(dot(n, l), 0.0) * cone * 3.2 / (1.0 + dLamp * dLamp * 0.25);
    for (int i = 0; i < 2; i++) {
      vec3 toDoor = (i == 0 ? DOOR_A : DOOR_B) - p;
      toDoor.y = clamp(toDoor.y, -1.4, 1.4);
      float d = length(toDoor);
      light += AMBER * (0.25 + 0.75 * max(dot(n, toDoor / max(d, 1e-3)), 0.0)) * 0.55 / (1.0 + d * d * 2.2);
    }
    // The line of light along the foot of the walls of the way in and the room's far side: it grazes the floor.
    float foot = exp(-(p.x - ${GENESIS.entry.x0.toFixed(2)}) * 4.0) * step(${GENESIS.room.z0.toFixed(2)}, p.z)
               + exp(-(${GENESIS.entry.x1.toFixed(2)} - p.x) * 4.0) * step(${GENESIS.buttress.z0.toFixed(2)}, p.z) * step(p.x, ${GENESIS.entry.x1.toFixed(2)} + 0.01)
               + exp(-(p.z - ${GENESIS.room.z0.toFixed(2)}) * 4.0);
    light += vec3(1.0, 0.66, 0.4) * foot * 0.32 * exp(-p.y * 3.0) * (0.3 + 0.7 * max(n.y, 0.0));
    // The warm line of light along the ceiling of the way in (the reference's lit passage).
    vec3 onLine = vec3(${((GENESIS.entry.x0 + GENESIS.entry.x1) / 2).toFixed(2)}, ${(GENESIS.height - 0.1).toFixed(2)}, clamp(p.z, ${(GENESIS.room.z0 + 0.4).toFixed(2)}, ${(GENESIS.z1 - GENESIS.face - 0.4).toFixed(2)}));
    vec3 toLine = onLine - p;
    float dLine = length(toLine);
    light += vec3(1.0, 0.6, 0.28) * (0.3 + 0.7 * max(dot(n, toLine / max(dLine, 1e-3)), 0.0)) * 1.5 / (1.0 + dLine * dLine * 0.45);
    // A little of the hall's light comes in at the door.
    float hall = exp(-length(p.xz - vec2(${((GENESIS.door.x0 + GENESIS.door.x1) / 2).toFixed(2)}, ${GENESIS.z1.toFixed(2)})) * 0.7);
    return light + vec3(0.024 + hall * 0.05);
  }

  void main() {
    vec3 n = normalize(vNormalHall) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 view = normalize(cameraPosition - (vHall + vec3(0.0, uFloorY, 0.0)));
    float tone = vTone;
    vec3 base = vec3(0.1);
    float shine = 0.1;
    if (tone < 0.5) {
      // Graphite panels (Genesis 07): fine joints, a panel every 1.2 m up and 1.2 m along, brushed along.
      float along = abs(n.x) > 0.5 ? vHall.z : vHall.x;
      vec2 f = vec2(fract(along / 1.2), fract(vHall.y / 1.2));
      float joint = 1.0 - smoothstep(0.002, 0.006, min(min(f.x, 1.0 - f.x) * 1.2, min(f.y, 1.0 - f.y) * 1.2));
      float brush = labNoise(vec3(along * 1.5, vHall.y * 90.0, 3.0));
      base = vec3(0.075, 0.072, 0.07) * (0.9 + 0.18 * brush) * (1.0 - joint * 0.55);
      shine = 0.22;
    } else if (tone < 1.5) {
      // The floor's plates, as the hall's: a joint round each, each a shade of its own.
      vec2 cell = vHall.xz / ${DECK.plate.toFixed(2)};
      vec2 f = fract(cell);
      float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * ${DECK.plate.toFixed(2)};
      float joint = 1.0 - smoothstep(0.004, 0.012, edge);
      float shade = labHash(vec3(floor(cell), 2.0));
      base = vec3(0.04, 0.037, 0.034) * (0.85 + 0.3 * shade) * (1.0 - joint * 0.55);
      shine = 0.4;
    } else if (tone < 2.5) {
      base = vec3(0.022, 0.021, 0.02);
      shine = 0.0;
    } else if (tone < 3.5) {
      base = vec3(0.055, 0.055, 0.058) * (0.9 + 0.2 * step(0.5, fract(vRidge)));
      shine = 0.7;
    } else if (tone < 4.5) {
      base = vec3(0.42, 0.19, 0.08) * (0.8 + 0.4 * step(0.5, fract(vRidge)));
      shine = 0.9;
    } else if (tone < 5.5) {
      base = vec3(0.7, 0.66, 0.58);
      shine = 0.35;
    } else if (tone < 6.5) {
      gl_FragColor = vec4(vec3(1.0, 0.56, 0.2) * (1.6 + 0.25 * uGlow), 1.0);
      #include <colorspace_fragment>
      return;
    } else if (tone < 7.5) {
      base = vec3(0.018, 0.018, 0.019);
      shine = 0.3;
    } else if (tone < 8.5) {
      base = vec3(0.05, 0.049, 0.047);
      shine = 0.2;
    } else {
      // The ring of caution on the floor round the chamber: diagonals of black and amber.
      vec2 d = vHall.xz - vec2(${C.x.toFixed(2)}, ${C.z.toFixed(2)});
      float stripe = step(0.5, fract(atan(d.y, d.x) * 7.64 + length(d) * 4.0));
      base = mix(vec3(0.012, 0.012, 0.012), vec3(0.62, 0.38, 0.05), stripe);
      shine = 0.2;
    }
    vec3 light = roomLight(vHall, n);
    // A satin sheen towards the chamber's glow and the lamp: the floor shows where they are, blurred, never a mirror.
    vec3 r = reflect(-view, n);
    float towardsGlow = pow(max(dot(r, normalize(GLOW_AT - vHall)), 0.0), 14.0);
    float towardsLamp = pow(max(dot(r, normalize(LAMP_AT - vHall)), 0.0), 20.0);
    float rim = pow(1.0 - max(dot(n, view), 0.0), 4.0) * 0.25;
    vec3 colour = base * light + (AMBER * towardsGlow * uGlow * 0.5 + LAMP * towardsLamp * 0.25 + light * rim) * shine;
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The glass of the chamber: clean at the front, a thin light along its two edges, the amber caught where it turns away. */
const GLASS_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const GLASS_FRAGMENT = /* glsl */ `
  uniform float uGlow;
  varying vec3 vWorld;
  varying vec3 vNormalWorld;
  void main() {
    vec3 view = normalize(cameraPosition - vWorld);
    vec3 n = normalize(vNormalWorld);
    float facing = abs(dot(n, view));
    float edge = pow(1.0 - facing, 3.0);
    vec3 across = normalize(cross(view, vec3(0.0, 1.0, 0.0)));
    float side = abs(dot(n, across));
    float streak = smoothstep(0.82, 0.87, side) * (1.0 - smoothstep(0.9, 0.95, side));
    vec3 colour = vec3(1.0, 0.6, 0.28) * (edge * 0.55 * uGlow) + vec3(0.95, 0.9, 0.85) * streak * 0.35;
    float a = 0.025 + edge * 0.32 + streak * 0.4;
    gl_FragColor = vec4(colour, a);
    #include <colorspace_fragment>
  }
`;

/** The figure's points: soft dots of amber, the head's net and the right hand brighter; a slow breath in the chest. */
const FIGURE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uScale;
  uniform float uSize;
  uniform float uPulse;
  uniform float uBreath;
  attribute float alpha;
  attribute float part;
  attribute float seed;
  varying float vAlpha;
  varying float vPart;
  varying float vGlow;
  void main() {
    vec3 p = position;
    vAlpha = alpha;
    vPart = part;
    vGlow = 0.0;
    // The chest rises and falls, a little.
    float chest = smoothstep(0.98, 1.12, p.y) * (1.0 - smoothstep(1.36, 1.48, p.y));
    p.xz *= 1.0 + chest * uBreath * sin(uTime * 1.2);
    // A few points rise from the base, slowly, and go out at the knees.
    if (part > 2.5 && part < 3.5) {
      float k = fract(seed * 7.31 + uTime * (0.045 + 0.04 * fract(seed * 13.7)));
      p.y = -0.34 + k * 1.45;
      p.x += sin(seed * 41.0 + uTime * 0.7) * 0.03;
      p.z += cos(seed * 29.0 + uTime * 0.6) * 0.03;
      vAlpha = alpha * sin(k * 3.14159);
    }
    if (part > 3.5) vGlow = uPulse;
    // The shell of the head a little dimmer, so that the brain inside it reads.
    if (part < 0.5 && p.y > 1.46) vAlpha *= 0.62;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float size = uSize * (part > 3.5 ? 1.6 : (part > 0.5 && part < 1.5 ? 1.2 : 1.0));
    gl_PointSize = max(1.5, size * uScale / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const FIGURE_FRAGMENT = /* glsl */ `
  uniform float uStrength;
  varying float vAlpha;
  varying float vPart;
  varying float vGlow;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float soft = smoothstep(0.5, 0.08, r);
    // Amber that stays amber where many points overlap (the face does not wash to white); the brain hotter.
    float hot = vPart > 3.5 ? 0.4 + 0.4 * vGlow : (vPart > 0.5 && vPart < 1.5 ? 0.25 : 0.0);
    vec3 colour = mix(vec3(1.0, 0.44, 0.1), vec3(1.0, 0.8, 0.45), hot);
    float a = vAlpha * soft * (vPart > 3.5 ? 1.0 + 1.5 * vGlow : 0.8) * uStrength;
    gl_FragColor = vec4(colour * a, 1.0);
    #include <colorspace_fragment>
  }
`;
const FILAMENT_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uBreath;
  attribute float alpha;
  attribute float part;
  varying float vAlpha;
  varying float vNet;
  void main() {
    vec3 p = position;
    float chest = smoothstep(0.98, 1.12, p.y) * (1.0 - smoothstep(1.36, 1.48, p.y));
    p.xz *= 1.0 + chest * uBreath * sin(uTime * 1.2);
    vAlpha = alpha;
    vNet = part > 3.5 ? 1.0 + 1.6 * uPulse : 0.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const FILAMENT_FRAGMENT = /* glsl */ `
  uniform float uStrength;
  varying float vAlpha;
  varying float vNet;
  void main() {
    vec3 colour = vNet > 0.5 ? vec3(1.0, 0.72, 0.36) * 0.8 * vNet : vec3(1.0, 0.46, 0.12) * 0.34;
    gl_FragColor = vec4(colour * vAlpha * uStrength, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * The door's leaves: brushed graphite, each section with a recessed panel outlined by a groove and
 * a chamfered upper corner, and a band of black and amber diagonals near its foot. Drawn from the
 * section's own coordinates, so that the pattern goes with it as it slides. Lit by the hall.
 */
const LEAF_VERTEX = /* glsl */ `
  uniform float uFloorY;
  attribute vec2 aLeaf;
  varying vec3 vHall;
  varying vec3 vLocal;
  varying vec2 vLeaf;
  void main() {
    vLocal = position;
    vLeaf = aLeaf;
    vec4 local = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    vec4 world = modelMatrix * local;
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const LEAF_FRAGMENT = /* glsl */ `
  uniform vec2 uSize;
  uniform float uTime;
  varying vec3 vHall;
  varying vec3 vLocal;
  varying vec2 vLeaf;
  ${NOISE_GLSL}
  ${LIGHT_GLSL}
  ${FLAT_NORMAL_GLSL}
  void main() {
    vec3 n = labFlatNormal(vHall);
    vec2 p = vLocal.xy;
    vec2 hs = uSize * 0.5;
    // The two sections of a leaf carry one drawing between them, so shut the door reads as two
    // leaves: s across the whole leaf, u the same turned so the meeting edge is always +u.
    float s = p.x + vLeaf.x;
    float u = s * vLeaf.y;
    vec2 hl = vec2(hs.x * 2.0, hs.y);
    float brush = labNoise(vec3(s * 3.0, p.y * 140.0, 1.0));
    vec3 base = vec3(0.075, 0.073, 0.076) * (0.88 + 0.24 * brush);
    // The recessed panel: a groove round it, both corners of the meeting edge cut at 45 degrees and
    // the outer edge stepped in about the middle, the leaves' drawing in the reference.
    vec2 box = vec2(hl.x - 0.08, hl.y - 0.16);
    float y = p.y - 0.02;
    float notch = 0.07 * clamp((0.34 - abs(y - 0.05)) / 0.07, 0.0, 1.0);
    float d = max(max(u - box.x, -box.x + notch - u), abs(y) - box.y);
    d = max(d, (u + abs(y)) * 0.7071 - (box.x + box.y - 0.26) * 0.7071);
    float groove = 1.0 - smoothstep(0.003, 0.008, abs(d));
    base *= 1.0 - groove * 0.62;
    base *= d < 0.0 ? 0.9 : 1.0;
    // Edges chamfered: a little light along the leaf's own edges (not the seam between its sections).
    float edge = 1.0 - smoothstep(0.0, 0.012, min(hl.x - abs(u), hs.y - abs(p.y)));
    // The band of caution near the foot, inside the panel, toward the middle of the leaf.
    float low = p.y + hs.y;
    float band = step(0.2, low) * step(low, 0.42) * step(-0.42, u) * step(u, 0.22);
    float stripe = step(0.5, fract((s + low) / 0.11));
    vec3 hazard = mix(vec3(0.01), vec3(0.78, 0.5, 0.06), stripe);
    base = mix(base, hazard, band);
    vec3 light = labLight(vHall, n) + vec3(0.06, 0.035, 0.015);
    vec3 view = normalize(cameraPosition - (vHall + vec3(0.0, uFloorY, 0.0)));
    float sheen = pow(max(dot(n, normalize(view + vec3(0.0, 1.0, 0.0))), 0.0), 16.0) * 0.4;
    vec3 colour = base * light + light * (sheen + edge * 0.08) * 0.35 + vec3(0.78, 0.5, 0.06) * band * stripe * 0.05;
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Where each part of the signs' painting is (fractions of it, from its top left). */
const SIGN_REGIONS = {
  sign: { x: 0, y: 0, w: 1, h: 200 / 512 },
  band: { x: 0, y: 208 / 512, w: 1, h: 112 / 512 },
  planning: { x: 0, y: 330 / 512, w: 560 / 1024, h: 100 / 512 },
  triangle: { x: 612 / 1024, y: 326 / 512, w: 104 / 1024, h: 104 / 512 },
} as const;

/** How many points each loop of the brain's drawing has. */
const BRAIN_SEGMENTS = 28;

/**
 * The brain in the figure's head, drawn in light (Genesis 07: "a little more definition to the head
 * with a luminous drawing of a brain"): about the middle of the head's net, two hemispheres side by
 * side, each its outline seen from the side and two folds inside it. Loops of BRAIN_SEGMENTS points,
 * one after the other (x, y, z in the figure's space: across, up, forward).
 */
export function brainLines(net: Float32Array): Float32Array {
  const count = net.length / 3;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < count; i += 1) {
    cx += net[i * 3]!;
    cy += net[i * 3 + 1]!;
    cz += net[i * 3 + 2]!;
  }
  cx /= Math.max(1, count);
  cy /= Math.max(1, count);
  cz /= Math.max(1, count);
  const loops: number[] = [];
  for (const side of [-1, 1]) {
    const x = cx + side * 0.022;
    for (const [scale, wave, phase] of [[1, 0.06, 0], [0.72, 0.1, 1.3], [0.46, 0.12, 2.1]] as const) {
      for (let k = 0; k < BRAIN_SEGMENTS; k += 1) {
        const t = (k / (BRAIN_SEGMENTS - 1)) * Math.PI;
        const r = scale * (1 + wave * Math.sin(t * 7 + phase));
        // The upper outline of a hemisphere, back to front, a little flatter than a circle.
        loops.push(x + side * 0.004 * Math.sin(t * 5), cy - 0.006 + Math.sin(t) * 0.04 * r, cz - Math.cos(t) * 0.058 * r);
      }
    }
  }
  return new Float32Array(loops);
}

/** How many points rise from the chamber's base. */
const RISING = 150;

/** 0 at `a`, 1 from `b` on, smoothly. */
function smooth(x: number, a: number, b: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Project Genesis, in the Lab (Rick's brief of 20 Dec 2026): the passage beyond the back edge and
 * the room it leads to (plan.ts, GENESIS). Built with the floor; ticked with it.
 *
 * Seen from the hall, always: the face of rock the passage is cut into, the door in its frame of
 * graphite with its two lines of amber, the sign over it, the pool of light at its foot, the
 * branch of copper that leads there, and — through the door — the walls of the way in. Seen only
 * from inside (and never from the hall: the way turns behind a short wall), the chamber, the
 * figure in it, the plate and the reading stand: they are drawn only while the camera is in the
 * room, and not at all while a black hole is made at the pit.
 */
export class Genesis {
  readonly root = new Group();
  readonly textures: Texture[] = [];
  /** What is only seen from inside the room. */
  private readonly within = new Group();
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly room: ShaderMaterial;
  private readonly glass: ShaderMaterial;
  private readonly figure = { time: { value: 0 }, scale: { value: 600 }, pulse: { value: 0 }, breath: { value: 0.016 }, strength: { value: 0.95 }, size: { value: 0.0128 } };
  private dots: Points | null = null;
  private strands: LineSegments | null = null;
  /** The door's four sections, the reader's screen (one painting, three states) and where they last were. */
  private leaves: InstancedMesh | null = null;
  private readonly leafMatrix = new Matrix4();
  private readerTexture: CanvasTexture | null = null;
  private signMaterial: MeshBasicMaterial | null = null;
  private reader: ReaderState | null = null;
  private doorOpen = -1;
  private data: FigureData | null = null;
  private tier: QualityTier = "high";
  private clock = 0;
  /** Drawn once whole, behind the curtain, so that nothing is compiled when the room is first looked into. */
  private shown = false;

  constructor(
    private readonly shared: HallUniforms,
    floorY: number,
    fonts: Fonts,
    words: GenesisWords,
    private readonly calm: boolean,
  ) {
    this.root.name = "Lab:Genesis";
    this.root.position.y = floorY;
    this.within.name = "Genesis:within";
    this.root.add(this.within);

    this.room = this.keep(
      new ShaderMaterial({
        uniforms: { uFloorY: shared.uFloorY, uTime: shared.uTime, uGlow: { value: 1 } },
        vertexShader: ROOM_VERTEX,
        fragmentShader: ROOM_FRAGMENT,
      }),
    );
    this.glass = this.keep(
      new ShaderMaterial({ uniforms: { uGlow: this.room.uniforms.uGlow! }, vertexShader: GLASS_VERTEX, fragmentShader: GLASS_FRAGMENT, transparent: true, depthWrite: false, side: FrontSide }),
    );

    this.addRock();
    this.addDoor(fonts, words);
    this.addRoom();
    this.addChamber();
    this.addPlate(fonts, words);
  }

  /** The figure's points, once its file has come (genesisFigure.ts). Without them the chamber stands empty. */
  setFigure(data: FigureData | null): void {
    this.data = data;
    this.buildFigure();
  }

  /**
   * One frame. `eye` is where the camera is (world); `hushed` is true while a black hole is made at
   * the pit — the room is not drawn then, nor kept moving: the exercise has the machine to itself.
   * Returns whether the camera is in the room.
   */
  update(delta: number, eye: Vector3 | null, hushed: boolean): boolean {
    const y = this.root.position.y;
    const inside =
      eye !== null && eye.x > GENESIS.x0 - 0.2 && eye.x < GENESIS.x1 + 0.2 && eye.z < GENESIS.z1 - 0.12 && eye.z > GENESIS.z0 - 0.2 && eye.y > y - 1 && eye.y < y + GENESIS.height + 1;
    // The first frame it is all drawn, once (the curtain is still down): it is compiled then, not when it is first seen.
    this.within.visible = !this.shown || (inside && !hushed);
    this.shown = true;
    if (!this.within.visible || this.calm) {
      this.figure.pulse.value = 0;
      return inside;
    }
    this.clock += delta;
    this.figure.time.value = this.clock;
    // Now and then a pulse runs through the net in the head.
    const beat = this.clock % 7.5;
    this.figure.pulse.value = Math.exp(-((beat - 0.6) ** 2) * 18);
    this.room.uniforms.uGlow!.value = 1 + 0.05 * Math.sin(this.clock * 0.9) + this.figure.pulse.value * 0.06;
    return inside;
  }

  /** Fewer of the figure's points on a modest machine; the head, the hand and the light stay. */
  setTier(tier: QualityTier): void {
    if (tier === this.tier) return;
    this.tier = tier;
    this.buildFigure();
  }

  dispose(): void {
    this.dots?.geometry.dispose();
    this.strands?.geometry.dispose();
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

  private add(parent: Group, object: Object3D, name: string): void {
    object.name = name;
    parent.add(object);
  }

  /**
   * The face of rock the passage is cut into, and the rock over it and to its east: a box over the
   * passage's walls, broken as the cavern's rock is. Its face to the hall is pushed back into the
   * wall's thickness (never into the hall, never into the room); its top rises into a crown of rock
   * and its east side bulges out over the dark — where nobody walks — so that from the hall it is a
   * mass of the cavern, not a box. Where two of its sides meet, a point is moved along both at once:
   * no crack opens along the edge. The door is cut out of its face.
   */
  private addRock(): void {
    const { x0, x1, z0, z1, wall, face, height, roof, door } = GENESIS;
    const bottom = -0.4;
    const top = height + roof;
    // Moved vertex by vertex where the box has them (a few thousand), not corner by corner of every
    // triangle: the floor comes up behind the curtain, and this is part of what it waits for.
    const rock = new BoxGeometry(x1 - x0, top - bottom, z1 - z0, 40, 20, 24);
    rock.translate((x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2);
    const position = rock.getAttribute("position") as BufferAttribute;
    const original = Float32Array.from(position.array as Float32Array);
    const e = 1e-4;
    for (let i = 0; i < position.count; i += 1) {
      const x = original[i * 3]!;
      const y = original[i * 3 + 1]!;
      const z = original[i * 3 + 2]!;
      let px = x;
      let py = y;
      let pz = z;
      const d = 0.04 + 0.34 * fbm3(x * 0.55 + 3.1, y * 0.55, z * 0.55 - 1.3, 4);
      // Near the door the face is nearly flat: the frame sits on it.
      const nearDoor = Math.max(0, 1 - Math.max(Math.max(door.x0 - x, x - door.x1, 0), Math.max(y - door.height, 0)) / 0.5);
      const pushed = d * (1 - 0.85 * nearDoor);
      // Back into the walls: the face is `face` thick, the sides `wall`.
      if (Math.abs(z - z1) < e) pz = z - Math.min(pushed, face - 0.08);
      if (Math.abs(z - z0) < e) pz = z + Math.min(pushed, wall - 0.08);
      if (Math.abs(x - x0) < e) px = x + Math.min(pushed, wall - 0.08);
      // Out over the dark on the east, up into a crown on the top (GENESIS_CROWN at the most).
      if (Math.abs(x - x1) < e) px = x + 0.12 + 1.15 * fbm3(3.0, y * 0.42 + 0.7, z * 0.42 - 2.1, 3);
      if (Math.abs(y - top) < e) py = y + Math.min(GENESIS_CROWN - 0.1, 0.2 + 1.9 * fbm3(x * 0.28 + 1.7, 2.0, z * 0.28 - 0.4, 3) * smooth(x, x0, x0 + 1.5));
      position.setXYZ(i, px, py, pz);
    }
    bakeRock(rock);
    // The door cut out of the face, and the underside left out (under the floor, and nobody sees it).
    const index = rock.index!;
    const kept: number[] = [];
    const at = (vertex: number, axis: number) => original[vertex * 3 + axis]!;
    for (let i = 0; i < index.count; i += 3) {
      const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      const my = corners.reduce((sum, v) => sum + at(v, 1), 0) / 3;
      const mz = corners.reduce((sum, v) => sum + at(v, 2), 0) / 3;
      // Every triangle of the face that reaches into the doorway goes: the hole is a cell bigger than
      // the door all round, and the pillars and the head cover that — no teeth of rock in the opening.
      const xs = corners.map((v) => at(v, 0));
      const lowest = Math.min(...corners.map((v) => at(v, 1)));
      if (Math.abs(mz - z1) < e && Math.max(...xs) > door.x0 && Math.min(...xs) < door.x1 && lowest < door.height) continue;
      if (Math.abs(my - bottom) < e) continue;
      kept.push(...corners);
    }
    rock.setIndex(kept);
    // The cavern's own rock material, as its masses have it: the same program, nothing more to compile.
    const material = this.keep(new ShaderMaterial({ uniforms: { ...this.shared }, vertexShader: ROCK_VERTEX, fragmentShader: ROCK_FRAGMENT }));
    const mesh = new Mesh(this.geo(rock), material);
    // Drawn late, as the cavern's rock is: what stands in front of it is never shaded under it.
    mesh.renderOrder = 16;
    this.add(this.root, mesh, "Genesis:rock");
  }

  /**
   * The door, from the hall (the brief "Acesso ao Genesis 07" and its pictures 01 and 02): a pillar
   * of graphite either side with a fine line of amber, a head over the door that houses the leaves'
   * rail, a beacon on each pillar (steady, never flashing), the sign "GENESIS 07" with its band of
   * caution under it, and on the right of whoever goes in the reader at a hand's height with its
   * plate "in planning". The leaves are four sections that telescope into the wall either side
   * (genesisDoor.ts); the pool of light on the floor and the copper that leads here stay.
   */
  private addDoor(fonts: Fonts, words: GenesisWords): void {
    const { door, z1, frame: f, card } = GENESIS;
    const frame = this.keep(litMaterial(this.shared, { colour: LAB_COLOURS.graphite.clone().multiplyScalar(1.35), shine: 0.55, grain: 0.08 }));
    const bars: BufferGeometry[] = [];
    const bar = (bx0: number, bx1: number, by0: number, by1: number, bz0: number, bz1: number, place?: Matrix4) => {
      const g = new BoxGeometry(bx1 - bx0, by1 - by0, bz1 - bz0);
      g.translate((bx0 + bx1) / 2, (by0 + by1) / 2, (bz0 + bz1) / 2);
      if (place) g.applyMatrix4(place);
      bars.push(g.toNonIndexed());
      g.dispose();
    };
    const proud = z1 + f.proud;
    const top = door.height + f.head;
    // The two pillars, and a step back on each where the leaf's edge runs into it.
    bar(door.x0 - f.pillar, door.x0, 0, top, z1 - 0.02, proud);
    bar(door.x1, door.x1 + f.pillar, 0, top, z1 - 0.02, proud);
    bar(door.x0 - 0.06, door.x0, 0, door.height, z1 - 0.45, z1 - 0.02);
    bar(door.x1, door.x1 + 0.06, 0, door.height, z1 - 0.45, z1 - 0.02);
    // The head, with the rail in it; the slot it runs in is the dark line under it.
    bar(door.x0 - f.pillar, door.x1 + f.pillar, door.height, top, z1 - 0.02, proud + 0.02);
    // A cap on each pillar for its beacon.
    for (const x of [door.x0 - f.pillar / 2, door.x1 + f.pillar / 2]) bar(x - 0.11, x + 0.11, top, top + 0.07, z1 + 0.01, proud);
    // The plates behind the sign and its band, standing a little out of the rock.
    const sign = { x: (door.x0 + door.x1) / 2, width: 2.15 };
    const bandHeight = sign.width * (112 / 1024);
    const signHeight = sign.width * (200 / 1024);
    const bandY = top + 0.09 + bandHeight / 2;
    const signY = bandY + bandHeight / 2 + 0.04 + signHeight / 2;
    bar(sign.x - sign.width / 2 - 0.03, sign.x + sign.width / 2 + 0.03, bandY - bandHeight / 2 - 0.03, signY + signHeight / 2 + 0.03, z1 - 0.02, z1 + 0.05);
    // The reader: a post, and its head leaning back to whoever stands at it.
    bar(card.x - 0.1, card.x + 0.1, 0, card.height - 0.2, card.z - 0.06, card.z + 0.06);
    const head = at(card.x, card.height - 0.08, card.z, -0.45);
    bar(-0.14, 0.14, -0.17, 0.17, -0.05, 0.05, head);
    // The plate "in planning", on the rock over the reader.
    const plaque = { x: card.x + 0.42, y: 1.58, width: 0.78 };
    const plaqueHeight = plaque.width * (100 / 560);
    bar(plaque.x - plaque.width / 2 - 0.02, plaque.x + plaque.width / 2 + 0.02, plaque.y - plaqueHeight / 2 - 0.02, plaque.y + plaqueHeight / 2 + 0.02, z1 - 0.02, z1 + 0.03);
    const frameGeometry = this.geo(mergeGeometries(bars)!);
    for (const g of bars) g.dispose();
    this.add(this.root, new Mesh(frameGeometry, frame), "Genesis:frame");

    // What gives its own light: the pillars' two lines, the beacons, the reader's slit, the line along
    // the foot of the walls inside, the copper's branch.
    const lit: BufferGeometry[] = [];
    const strip = (geometry: BufferGeometry, colour: Color) => {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      if (flat !== geometry) geometry.dispose();
      const count = flat.getAttribute("position").count;
      const colours = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) colours.set([colour.r, colour.g, colour.b], i * 3);
      flat.setAttribute("color", new BufferAttribute(colours, 3));
      for (const name of Object.keys(flat.attributes)) if (name !== "position" && name !== "color") flat.deleteAttribute(name);
      lit.push(flat);
    };
    // Amber that stays amber on screen (lit past 1 only in red, so nothing washes to yellow-white).
    const amber = new Color(1.0, 0.5, 0.14).multiplyScalar(1.15);
    for (const x of [door.x0 - 0.07, door.x1 + 0.07]) {
      const g = new BoxGeometry(0.025, door.height - 0.12, 0.012);
      g.translate(x, door.height / 2, proud + 0.006);
      strip(g, amber);
    }
    // The beacons: a lamp of amber glass on each pillar's cap — a short body under a dome — lit and still.
    const beacon = new Color(1.0, 0.44, 0.07).multiplyScalar(1.25);
    for (const x of [door.x0 - f.pillar / 2, door.x1 + f.pillar / 2]) {
      const middle = (z1 + 0.01 + proud) / 2;
      const body = new CylinderGeometry(0.085, 0.085, 0.11, 14, 1, true);
      body.translate(x, top + 0.125, middle);
      strip(body, beacon);
      const dome = new SphereGeometry(0.085, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      dome.translate(x, top + 0.18, middle);
      strip(dome, beacon);
    }
    // Two lines in the hall's floor run from the jambs toward whoever comes, as in the reference.
    for (const x of [door.x0 - 0.02, door.x1 + 0.02]) {
      const from = z1 + proud + 0.04;
      const to = -15.25;
      const g = new BoxGeometry(0.035, 0.012, to - from);
      g.translate(x, 0.006, (from + to) / 2);
      strip(g, amber);
    }
    {
      const g = new BoxGeometry(0.16, 0.02, 0.012);
      g.translate(card.x, 0.1, card.z + 0.066);
      strip(g, amber);
    }
    const foot = new Color(1.0, 0.6, 0.28).multiplyScalar(1.2);
    const inside = z1 - GENESIS.face;
    for (const [x, za, zb] of [
      [GENESIS.entry.x0 + 0.03, GENESIS.room.z0 + 0.2, inside - 0.15],
      [GENESIS.entry.x1 - 0.03, GENESIS.buttress.z0 + 0.15, inside - 0.15],
    ] as const) {
      const g = new BoxGeometry(0.03, 0.025, za - zb);
      g.translate(x, 0.03, (za + zb) / 2);
      strip(g, foot);
    }
    {
      const g = new BoxGeometry(GENESIS.x1 - GENESIS.wall - GENESIS.entry.x0 - 0.4, 0.025, 0.03);
      g.translate((GENESIS.x1 - GENESIS.wall + GENESIS.entry.x0) / 2, 0.03, GENESIS.room.z0 + 0.03);
      strip(g, foot);
      const h = new BoxGeometry(GENESIS.x1 - GENESIS.wall - GENESIS.buttress.x1 - 0.2, 0.025, 0.03);
      h.translate((GENESIS.x1 - GENESIS.wall + GENESIS.buttress.x1) / 2, 0.03, GENESIS.room.z1 - 0.03);
      strip(h, foot);
    }
    // The line of light along the ceiling of the way in.
    {
      const from = GENESIS.z1 - GENESIS.face - 0.4;
      const to = GENESIS.room.z0 + 0.4;
      const g = new BoxGeometry(0.09, 0.02, from - to);
      g.translate((GENESIS.entry.x0 + GENESIS.entry.x1) / 2, GENESIS.height - 0.02, (from + to) / 2);
      strip(g, new Color(1.0, 0.62, 0.3).multiplyScalar(1.1));
    }
    // The branch of copper: thinner than the line to the command post, and with no pulse of its own.
    const copper = new Color(0.62, 0.3, 0.14);
    const path = genesisCopper();
    for (let i = 1; i < path.length; i += 1) {
      const p = path[i - 1]!;
      const q = path[i]!;
      const length = Math.hypot(q.x - p.x, q.z - p.z);
      const g = new BoxGeometry(length + 0.05, 0.012, 0.05);
      g.rotateY(Math.atan2(-(q.z - p.z), q.x - p.x));
      g.translate((p.x + q.x) / 2, 0.006, (p.z + q.z) / 2);
      strip(g, copper);
    }
    const litGeometry = this.geo(mergeGeometries(lit)!);
    for (const g of lit) g.dispose();
    this.add(this.root, new Mesh(litGeometry, this.keep(new MeshBasicMaterial({ vertexColors: true, toneMapped: false }))), "Genesis:lines");

    // The signs: one painting, its parts laid where they go (the sign, its band, the plate by the reader).
    const signs = this.signsTexture(fonts, words);
    const signMaterial = this.keep(new MeshBasicMaterial({ map: signs, transparent: true, depthWrite: false, toneMapped: false, color: new Color(1.02, 1.02, 1.02) }));
    this.signMaterial = signMaterial;
    const panes: BufferGeometry[] = [];
    panes.push(this.pane(sign.width, signHeight, SIGN_REGIONS.sign, at(sign.x, signY, z1 + 0.053)));
    panes.push(this.pane(sign.width, bandHeight, SIGN_REGIONS.band, at(sign.x, bandY, z1 + 0.053)));
    panes.push(this.pane(plaque.width, plaqueHeight, SIGN_REGIONS.planning, at(plaque.x, plaque.y, z1 + 0.033)));
    const signGeometry = this.geo(mergeGeometries(panes)!);
    for (const g of panes) g.dispose();
    const signMesh = new Mesh(signGeometry, signMaterial);
    signMesh.renderOrder = 2;
    this.add(this.root, signMesh, "Genesis:signs");

    // The reader's screen: three states in one painting, the one shown chosen by its offset.
    const reader = paintedTexture(256, 384, (ctx) => this.paintReader(ctx, fonts, words));
    reader.repeat.set(1, 1 / 3);
    this.textures.push(reader);
    this.readerTexture = reader;
    const screen = new Mesh(this.geo(new PlaneGeometry(0.22, 0.22 / 2)), this.keep(new MeshBasicMaterial({ map: reader, toneMapped: false })));
    screen.applyMatrix4(head.clone().multiply(new Matrix4().makeTranslation(0, 0.02, 0.052)));
    screen.renderOrder = 2;
    this.add(this.root, screen, "Genesis:reader");
    this.setReader("idle");

    // The leaves: four sections, one draw; where they stand is the door's (setDoor).
    const section = doorSections(0)[0]!;
    const leafGeometry = this.geo(new BoxGeometry(section.width - 0.004, door.height - SECTION.gap, SECTION.thickness));
    const leafMaterial = this.keep(
      new ShaderMaterial({
        uniforms: { ...this.shared, uSize: { value: new Vector2(section.width - 0.004, door.height - SECTION.gap) } },
        vertexShader: LEAF_VERTEX,
        fragmentShader: LEAF_FRAGMENT,
      }),
    );
    // Each section's place in its leaf (its middle from the leaf's middle) and which way the leaf faces.
    const quarter = section.width;
    leafGeometry.setAttribute(
      "aLeaf",
      new InstancedBufferAttribute(new Float32Array([-quarter / 2, 1, quarter / 2, 1, -quarter / 2, -1, quarter / 2, -1]), 2),
    );
    const leaves = new InstancedMesh(leafGeometry, leafMaterial, 4);
    leaves.frustumCulled = false;
    this.leaves = leaves;
    this.add(this.root, leaves, "Genesis:leaves");
    this.setDoor(0, "idle");

    // The pool of light at the door's foot, half in, half out: a painted gradient on the sign's own kind of material.
    const glow = paintedTexture(128, 128, (ctx, width, height) => {
      const gradient = ctx.createRadialGradient(width / 2, height * 0.42, 0, width / 2, height * 0.42, width / 2);
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.45, "rgba(255,255,255,0.35)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    });
    this.textures.push(glow);
    const poolMaterial = this.keep(
      new MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, color: new Color(1.0, 0.5, 0.17).multiplyScalar(0.2) }),
    );
    const pool = new Mesh(this.geo(new PlaneGeometry(3.6, 2.6)), poolMaterial);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set((door.x0 + door.x1) / 2, 0.014, z1 - 0.05);
    pool.renderOrder = 3;
    this.add(this.root, pool, "Genesis:pool");
  }

  /** A plane `width` × `height` showing one region of a painting (fractions, from its top left), put in place. */
  private pane(width: number, height: number, region: { x: number; y: number; w: number; h: number }, place: Matrix4): BufferGeometry {
    const g = new PlaneGeometry(width, height);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, region.x + uv.getX(i) * region.w, 1 - region.y - (1 - uv.getY(i)) * region.h);
    g.applyMatrix4(place);
    return g;
  }

  /** The painting of the signs: the name and number, the band of caution, the plate "in planning", the small triangle of the chamber's base. */
  private signsTexture(fonts: Fonts, words: GenesisWords): CanvasTexture {
    const texture = paintedTexture(1024, 512, (ctx) => {
      ctx.clearRect(0, 0, 1024, 512);
      // GENESIS 07: light letters, the number in the signal colour, on graphite.
      ctx.fillStyle = "#151413";
      ctx.fillRect(0, 0, 1024, 200);
      ctx.strokeStyle = "rgba(236, 231, 222, 0.16)";
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, 1012, 188);
      ctx.textBaseline = "middle";
      // Name and number fit the plate whatever the font measures: the size comes down until they do.
      const name = words.sign.toUpperCase().split("").join(" ");
      let size = 112;
      let gap = 0;
      let nameWidth = 0;
      let numberWidth = 0;
      for (; size > 40; size -= 4) {
        ctx.font = `600 ${size}px ${fonts.mono}`;
        gap = size * 0.5;
        nameWidth = ctx.measureText(name).width;
        numberWidth = ctx.measureText(GENESIS_NUMBER).width;
        if (nameWidth + gap + numberWidth <= 1024 - 112) break;
      }
      const start = (1024 - nameWidth - gap - numberWidth) / 2;
      ctx.fillStyle = INK.paper;
      ctx.fillText(name, start, 106);
      ctx.fillStyle = INK.signal;
      ctx.fillText(GENESIS_NUMBER, start + nameWidth + gap, 106);
      // The band of caution: black on amber, a triangle with its mark, never flashing.
      ctx.fillStyle = "#f2a516";
      ctx.fillRect(0, 208, 1024, 112);
      const caution = words.caution.toUpperCase();
      ctx.font = `700 50px ${fonts.display}`;
      const textWidth = Math.min(780, ctx.measureText(caution).width);
      const left = (1024 - (textWidth + 96)) / 2;
      this.triangle(ctx, left + 36, 264, 64, "#111111", "#f2a516");
      ctx.fillStyle = "#111111";
      ctx.fillText(caution, left + 96, 268, 780);
      // The plate by the reader: an amber dot and the status, light on graphite.
      ctx.fillStyle = "#151413";
      ctx.fillRect(0, 330, 560, 100);
      ctx.strokeStyle = "rgba(236, 231, 222, 0.18)";
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 334, 552, 92);
      ctx.fillStyle = "#ff8a3a";
      ctx.beginPath();
      ctx.arc(48, 380, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK.paper;
      ctx.font = `600 40px ${fonts.mono}`;
      ctx.fillText(words.status.toUpperCase(), 80, 383, 460);
      // The chamber base's small triangle of caution.
      this.triangle(ctx, 664, 380, 92, "#f2a516", "#111111");
    });
    this.textures.push(texture);
    return texture;
  }

  /** A triangle of caution with its mark, centred at (x, y), `size` across. */
  private triangle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string, mark: string): void {
    const h = size * 0.87;
    ctx.beginPath();
    ctx.moveTo(x, y - h / 2);
    ctx.lineTo(x + size / 2, y + h / 2);
    ctx.lineTo(x - size / 2, y + h / 2);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = Math.max(3, size * 0.07);
    ctx.lineJoin = "round";
    ctx.strokeStyle = mark;
    ctx.stroke();
    ctx.fillStyle = mark;
    ctx.fillRect(x - size * 0.045, y - h * 0.18, size * 0.09, h * 0.42);
    ctx.fillRect(x - size * 0.045, y + h * 0.3, size * 0.09, size * 0.09);
  }

  /** The reader's three states, top to bottom: waiting, somebody within reach, access granted. */
  private paintReader(ctx: CanvasRenderingContext2D, fonts: Fonts, words: GenesisWords): void {
    const rows = ["#5c3a1c", "#ff8a3a", "#ff8a3a"];
    for (let row = 0; row < 3; row += 1) {
      const y = row * 128;
      ctx.fillStyle = "#0b0a09";
      ctx.fillRect(0, y, 256, 128);
      ctx.strokeStyle = rows[row]!;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      if (row < 2) {
        // A hand and the waves of a reader: nothing biometric, nothing asked.
        const cx = 128;
        const cy = y + 70;
        for (const radius of [16, 30, 44]) {
          ctx.beginPath();
          ctx.arc(cx - 30, cy, radius, -0.7, 0.7);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx - 30, cy, 5, 0, Math.PI * 2);
        ctx.fillStyle = rows[row]!;
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(40, y + 62);
        ctx.lineTo(60, y + 84);
        ctx.lineTo(96, y + 40);
        ctx.stroke();
        ctx.fillStyle = INK.paper;
        ctx.font = `600 22px ${fonts.mono}`;
        ctx.textBaseline = "middle";
        const [first, ...rest] = words.granted.toUpperCase().split(" ");
        ctx.fillText(first ?? "", 110, y + 52, 140);
        ctx.fillText(rest.join(" "), 110, y + 80, 140);
      }
    }
  }

  /**
   * The door as it is this frame: how far open (0 to 1, eased: the four sections stand where
   * genesisDoor.ts puts them) and what the reader shows.
   */
  setDoor(open: number, reader: ReaderState): void {
    this.setReader(reader);
    const leaves = this.leaves;
    if (!leaves || Math.abs(open - this.doorOpen) < 1e-5) return;
    this.doorOpen = open;
    const y = (GENESIS.door.height - SECTION.gap) / 2;
    doorSections(open).forEach((section, index) => {
      leaves.setMatrixAt(index, this.leafMatrix.makeTranslation(section.x, y, section.z));
    });
    leaves.instanceMatrix.needsUpdate = true;
  }

  private setReader(state: ReaderState): void {
    if (state === this.reader || !this.readerTexture) return;
    this.reader = state;
    const row = state === "idle" ? 0 : state === "near" ? 1 : 2;
    // The painting's rows from its top: the texture is flipped, so its first row is at the top of v.
    this.readerTexture.offset.set(0, (2 - row) / 3);
  }

  /** The room's own surfaces, from inside: floor, ceiling, and every wall the way and the room have. One draw. */
  private addRoom(): void {
    const { x1, z1, wall, face, height, door, entry, buttress, room } = GENESIS;
    const inside = z1 - face;
    const east = x1 - wall;
    const kit = new Kit();
    const plane = (width: number, tall: number, place: ReturnType<typeof at>, tone: number) => kit.add(new PlaneGeometry(width, tall), tone, { place });
    // The floor and the ceiling, over the whole of the inside.
    const floorWidth = east - entry.x0;
    const floorDepth = z1 - room.z0;
    plane(floorWidth, floorDepth, at(entry.x0 + floorWidth / 2, 0.0, room.z0 + floorDepth / 2, -Math.PI / 2), ROOM_TONE.plates);
    plane(floorWidth, inside - room.z0, at(entry.x0 + floorWidth / 2, height, room.z0 + (inside - room.z0) / 2, Math.PI / 2), ROOM_TONE.ceiling);
    // A wall, from (ax, az) to (bx, bz) on the plan, from `y0` to `y1`, its face to the left of the way from a to b.
    const wallFrom = (ax: number, az: number, bx: number, bz: number, y0 = 0, y1: number = height, tone: number = ROOM_TONE.concrete) => {
      const length = Math.hypot(bx - ax, bz - az);
      // Turned so that the plane's x runs from a to b; its face is then (-dz, dx), into the room for every wall below.
      const turn = Math.atan2(-(bz - az), bx - ax);
      plane(length, y1 - y0, at((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2, 0, turn, 0), tone);
    };
    wallFrom(entry.x0, inside, entry.x0, room.z0);
    wallFrom(entry.x0, room.z0, east, room.z0);
    wallFrom(east, room.z0, east, room.z1);
    wallFrom(east, room.z1, buttress.x1, room.z1);
    wallFrom(buttress.x1, room.z1, buttress.x1, buttress.z0);
    wallFrom(buttress.x1, buttress.z0, buttress.x0, buttress.z0);
    wallFrom(buttress.x0, buttress.z0, entry.x1, inside);
    // The face's inside, round the door; the door's sides and its head, in graphite.
    wallFrom(entry.x1, inside, door.x1, inside);
    wallFrom(door.x0, inside, entry.x0, inside);
    wallFrom(door.x1, inside, door.x0, inside, door.height, height);
    wallFrom(door.x1, inside, door.x1, z1, 0, door.height, ROOM_TONE.graphite);
    wallFrom(door.x0, z1, door.x0, inside, 0, door.height, ROOM_TONE.graphite);
    plane(door.x1 - door.x0, face, at((door.x0 + door.x1) / 2, door.height, inside + face / 2, Math.PI / 2), ROOM_TONE.graphite);
    const mesh = new Mesh(this.geo(kit.build()), this.room);
    this.add(this.root, mesh, "Genesis:room");
  }

  /**
   * The chamber (the brief's picture 02): a foot of graphite in steps, a drum with slits of light
   * and a band of copper, ivory insulators under the glass and over it, a lid of the same with its
   * coil of copper, two conduits from the lid up to the ceiling and two hoses down to the floor;
   * between foot and lid, one tube of glass, nothing else transparent.
   */
  private addChamber(): void {
    const { x, z, glass, drum, plinth, base, lid, top } = GENESIS.chamber;
    const kit = new Kit();
    const turns = (count: number) => (_x: number, y: number) => y * count;
    kit.add(rod(plinth, 0.14, "y", 40), ROOM_TONE.graphite, { place: at(x, 0.07, z) });
    kit.add(rod(plinth - 0.1, 0.1, "y", 40), ROOM_TONE.graphite, { place: at(x, 0.19, z) });
    kit.add(rod(drum, 0.32, "y", 40), ROOM_TONE.graphite, { place: at(x, 0.4, z), ridge: turns(28) });
    kit.add(band(drum + 0.018, 0.07, 40), ROOM_TONE.copper, { place: at(x, 0.52, z), ridge: turns(80) });
    kit.add(rod(drum - 0.05, 0.06, "y", 40), ROOM_TONE.graphite, { place: at(x, base - 0.03, z) });
    // The slits of light round the drum, and a grille of rubber between two of them.
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + 0.3;
      kit.add(new BoxGeometry(0.2, 0.035, 0.02), ROOM_TONE.lamp, { place: at(x + Math.cos(angle) * (drum + 0.005), 0.36, z + Math.sin(angle) * (drum + 0.005), 0, -angle + Math.PI / 2, 0) });
    }
    // The ring of light round the foot of the glass, and the one under the lid.
    kit.add(new RingGeometry(glass - 0.24, glass - 0.15, 48), ROOM_TONE.lamp, { place: at(x, base + 0.003, z, -Math.PI / 2) });
    kit.add(new RingGeometry(glass - 0.3, glass - 0.22, 48), ROOM_TONE.lamp, { place: at(x, lid - 0.003, z, Math.PI / 2) });
    // The glass's two rings of metal, each with a fine line of light: at its foot and under the lid.
    for (const [y, out] of [[base + 0.035, 1], [lid - 0.035, -1]] as const) {
      kit.add(band(glass + 0.03, 0.06, 56), ROOM_TONE.graphite, { place: at(x, y, z) });
      kit.add(band(glass + 0.034, 0.012, 56), ROOM_TONE.lamp, { place: at(x, y + out * 0.042, z) });
    }
    // The ring of caution on the floor round the chamber, clear of the floor's own plane.
    kit.add(new RingGeometry(plinth + 0.07, plinth + 0.2, 96), ROOM_TONE.hazard, { place: at(x, 0.009, z, -Math.PI / 2) });
    // The two racks of servers in the far corners: a cabinet, its vents, a few lights.
    for (const rack of rackSpots()) {
      const { width, depth, height: tall } = GENESIS.racks;
      kit.add(new BoxGeometry(depth, tall, width), ROOM_TONE.graphite, { place: at(rack.x, tall / 2, rack.z), ridge: (_rx: number, ry: number) => ry * 8 });
      const face = rack.x - depth / 2 - 0.004;
      for (let row = 0; row < 7; row += 1) {
        kit.add(new BoxGeometry(0.006, 0.012, width - 0.12), ROOM_TONE.rubber, { place: at(face, 0.35 + row * 0.26, rack.z) });
        kit.add(new BoxGeometry(0.008, 0.014, 0.03), ROOM_TONE.lamp, { place: at(face - 0.002, 0.42 + row * 0.26, rack.z - width / 2 + 0.1) });
        if (row % 2 === 0) kit.add(new BoxGeometry(0.008, 0.014, 0.03), ROOM_TONE.lamp, { place: at(face - 0.002, 0.42 + row * 0.26, rack.z - width / 2 + 0.16) });
      }
      // Its cable to the chamber's foot, in a duct on the floor.
      const dx = rack.x - x;
      const dz = rack.z - z;
      const far = Math.hypot(dx, dz);
      const from = plinth + 0.02;
      const to = far - Math.max(depth, width) / 2 - 0.02;
      kit.add(new BoxGeometry(to - from, 0.035, 0.13), ROOM_TONE.rubber, {
        place: at(x + (dx / far) * (from + to) / 2, 0.018, z + (dz / far) * (from + to) / 2, 0, -Math.atan2(dz, dx), 0),
      });
    }
    // Pipes up the side walls to the ceiling, held by clamps of copper.
    for (const [px, pz] of [[1.55, GENESIS.room.z0 + 0.1], [6.3, GENESIS.room.z0 + 0.1], [6.3, GENESIS.room.z1 - 0.1], [0.95, GENESIS.room.z1 - 0.1]] as const) {
      kit.add(rod(0.045, GENESIS.height, "y", 10), ROOM_TONE.rubber, { place: at(px, GENESIS.height / 2, pz) });
      for (let k = 1; k < 5; k += 1) kit.add(rod(0.06, 0.04, "y", 10), ROOM_TONE.copper, { place: at(px, k * 0.9, pz) });
    }
    // The insulators: ivory, a cap of copper on each; under the glass and over it.
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = x + Math.cos(angle) * (glass + 0.08);
      const pz = z + Math.sin(angle) * (glass + 0.08);
      kit.add(rod(0.045, 0.13, "y", 10), ROOM_TONE.ivory, { place: at(px, base + 0.065, pz), ridge: turns(40) });
      kit.add(rod(0.03, 0.03, "y", 10), ROOM_TONE.copper, { place: at(px, base + 0.145, pz) });
      kit.add(rod(0.045, 0.13, "y", 10), ROOM_TONE.ivory, { place: at(px, lid - 0.065, pz), ridge: turns(40) });
    }
    // The lid: a plate, the coil, a drum, a cap.
    kit.add(rod(drum - 0.05, 0.06, "y", 40), ROOM_TONE.graphite, { place: at(x, lid + 0.03, z) });
    kit.add(rod(drum + 0.02, 0.18, "y", 40), ROOM_TONE.copper, { place: at(x, lid + 0.15, z), ridge: turns(90) });
    kit.add(rod(drum, 0.2, "y", 40), ROOM_TONE.graphite, { place: at(x, lid + 0.34, z), ridge: turns(26) });
    kit.add(rod(drum - 0.23, top - lid - 0.44, "y", 32), ROOM_TONE.graphite, { place: at(x, (lid + 0.44 + top) / 2, z) });
    // Two conduits up to the ceiling, then along it to the walls; two hoses from the drum down to the floor.
    const tube = (points: [number, number, number][], radius: number) =>
      kit.add(new TubeGeometry(new CatmullRomCurve3(points.map(([px, py, pz]) => new Vector3(px, py, pz))), 24, radius, 8, false), ROOM_TONE.rubber, { ridge: () => 0 });
    tube([[x - 0.42, top - 0.04, z], [x - 0.46, top + 0.45, z], [x - 0.95, GENESIS.height - 0.18, z], [x - 2.6, GENESIS.height - 0.12, z]], 0.07);
    tube([[x + 0.42, top - 0.04, z], [x + 0.46, top + 0.45, z], [x + 0.95, GENESIS.height - 0.18, z], [GENESIS.x1 - GENESIS.wall, GENESIS.height - 0.12, z]], 0.07);
    for (const side of [-1, 1]) {
      tube([[x + side * 0.3, 0.42, z + 0.9], [x + side * 0.45, 0.32, z + 1.02], [x + side * 0.62, 0.18, z + 1.08], [x + side * 0.72, 0.16, z + 1.06]], 0.05);
    }
    for (const side of [-1, 1]) {
      kit.add(rod(0.095, 0.1, "y", 12), ROOM_TONE.copper, { place: at(x + side * 0.42, top - 0.02, z), ridge: turns(60) });
      // A clamp where each conduit meets the ceiling.
      kit.add(new BoxGeometry(0.2, 0.05, 0.2), ROOM_TONE.copper, { place: at(x + side * 0.95, GENESIS.height - 0.12, z) });
    }
    // The plate's block of graphite, turned from the south wall about its west end towards whoever
    // comes round the wall, on two brackets; the plan's panel on the north wall, turned the same way.
    const { plaque, stand, room, plan } = GENESIS;
    const plateTurn = this.plateTurn();
    kit.add(new BoxGeometry(plaque.width, plaque.y1 - plaque.y0, 0.07), ROOM_TONE.plate, { place: plateTurn.clone().multiply(at(plaque.width / 2, (plaque.y0 + plaque.y1) / 2, 0.035)) });
    kit.add(new BoxGeometry(plaque.width + 0.04, 0.012, 0.08), ROOM_TONE.copper, { place: plateTurn.clone().multiply(at(plaque.width / 2, plaque.y0 - 0.006, 0.04)) });
    for (const along of [0.2, plaque.width - 0.25]) {
      const reach = along * Math.sin(-GENESIS.plate.turn);
      kit.add(new BoxGeometry(0.05, 0.05, reach + 0.04), ROOM_TONE.graphite, { place: at(plaque.x - plaque.width / 2 + along * Math.cos(GENESIS.plate.turn), plaque.y0 + 0.12, room.z0 + (reach + 0.04) / 2) });
    }
    const planTurn = this.planTurn();
    kit.add(new BoxGeometry(plan.width, plan.y1 - plan.y0, 0.06), ROOM_TONE.plate, { place: planTurn.clone().multiply(at(plan.width / 2, (plan.y0 + plan.y1) / 2, -0.03)) });
    {
      const reach = plan.width * Math.sin(plan.turn);
      kit.add(new BoxGeometry(0.05, 0.05, reach + 0.03), ROOM_TONE.graphite, { place: at(plan.x - plan.width / 2 + plan.width * Math.cos(plan.turn) - 0.03, (plan.y0 + plan.y1) / 2, room.z1 - (reach + 0.03) / 2) });
    }
    kit.add(new BoxGeometry(stand.width, stand.height - 0.12, stand.depth), ROOM_TONE.graphite, { place: at(stand.x, (stand.height - 0.12) / 2, stand.z) });
    kit.add(new BoxGeometry(stand.width + 0.06, 0.05, stand.depth + 0.12), ROOM_TONE.graphite, { place: at(stand.x, stand.height - 0.06, stand.z + 0.02, 0.5) });
    kit.add(new BoxGeometry(stand.width - 0.12, 0.03, 0.02), ROOM_TONE.lamp, { place: at(stand.x, 0.12, stand.z + stand.depth / 2 + 0.01) });
    // Two small lamps of amber on the plinth either side of the glass, toward whoever comes in, and a
    // lamp over the plate lighting it from above (the reference's room).
    for (const sign of [-1, 1]) {
      const angle = Math.PI - sign * 0.95;
      const px = x + Math.cos(angle) * (drum + 0.08);
      const pz = z + Math.sin(angle) * (drum + 0.08);
      kit.add(rod(0.055, 0.04, "y", 12), ROOM_TONE.copper, { place: at(px, 0.26, pz) });
      kit.add(rod(0.045, 0.12, "y", 12), ROOM_TONE.lamp, { place: at(px, 0.34, pz) });
      kit.add(rod(0.055, 0.025, "y", 12), ROOM_TONE.copper, { place: at(px, 0.4125, pz) });
    }
    kit.add(new BoxGeometry(plaque.width * 0.62, 0.07, 0.12), ROOM_TONE.graphite, { place: plateTurn.clone().multiply(at(plaque.width / 2, plaque.y1 + 0.16, 0.13)) });
    kit.add(new BoxGeometry(plaque.width * 0.58, 0.018, 0.08), ROOM_TONE.lamp, { place: plateTurn.clone().multiply(at(plaque.width / 2, plaque.y1 + 0.12, 0.15)) });
    kit.add(new BoxGeometry(0.04, 0.04, 0.16), ROOM_TONE.graphite, { place: plateTurn.clone().multiply(at(plaque.width * 0.3, plaque.y1 + 0.16, 0.06)) });
    kit.add(new BoxGeometry(0.04, 0.04, 0.16), ROOM_TONE.graphite, { place: plateTurn.clone().multiply(at(plaque.width * 0.7, plaque.y1 + 0.16, 0.06)) });
    const mesh = new Mesh(this.geo(kit.build()), this.room);
    this.add(this.within, mesh, "Genesis:chamber");

    if (this.signMaterial) {
      const triangle = new Mesh(this.geo(this.pane(0.17, 0.17, SIGN_REGIONS.triangle, at(x - drum - 0.022, 0.4, z, 0, -Math.PI / 2, 0))), this.signMaterial);
      triangle.renderOrder = 2;
      this.add(this.within, triangle, "Genesis:caution");
    }

    const glassMesh = new Mesh(this.geo(new CylinderGeometry(glass, glass, lid - base, 64, 1, true)), this.glass);
    glassMesh.position.set(x, (base + lid) / 2, z);
    // After the figure: the glass is over it.
    glassMesh.renderOrder = 6;
    this.add(this.within, glassMesh, "Genesis:glass");
  }

  /** The plate turned about its west end on the south wall (its own frame: x along it, z out of the wall). */
  private plateTurn(): Matrix4 {
    const { plaque, room, plate } = GENESIS;
    return at(plaque.x - plaque.width / 2, 0, room.z0, 0, plate.turn, 0);
  }

  /** The plan's panel turned about its west end on the north wall (its own frame: x along it, -z out of the wall). */
  private planTurn(): Matrix4 {
    const { plan, room } = GENESIS;
    return at(plan.x - plan.width / 2, 0, room.z1, 0, plan.turn, 0);
  }

  /**
   * The words of the plate and of the plan, and the stand's screen: one painting, three places on it.
   * The plan lists three subjects of research, each with an empty mark: nothing there to pick.
   */
  private addPlate(fonts: Fonts, words: GenesisWords): void {
    const { plaque, stand, plan } = GENESIS;
    const W = 1024;
    const H = 1024;
    const plateHeight = Math.round((W * (plaque.y1 - plaque.y0)) / plaque.width);
    const planTop = plateHeight + 40;
    const planWidth = 500;
    const planHeight = Math.round((planWidth * (plan.y1 - plan.y0)) / plan.width);
    const texture = paintedTexture(W, H, (ctx) => {
      ctx.clearRect(0, 0, W, H);
      // The plate: the number, the name in two lines, the status under a square of the signal colour.
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = INK.signal;
      ctx.font = `600 46px ${fonts.mono}`;
      ctx.fillText(words.number.toUpperCase().split("").join(" "), 70, 130);
      ctx.fillStyle = INK.paper;
      ctx.font = `800 150px ${fonts.display}`;
      const [first, ...rest] = words.name.toUpperCase().split(" ");
      ctx.fillText(first ?? "", 62, 300);
      ctx.fillText(rest.join(" "), 62, 448);
      ctx.fillStyle = INK.signal;
      ctx.fillRect(72, 512, 40, 40);
      ctx.fillStyle = INK.paper;
      ctx.font = `700 52px ${fonts.mono}`;
      ctx.fillText(words.status.toUpperCase().split("").join(" "), 136, 550, 860);
      // The stand's screen, under it on the left: dark glass, a brain drawn in lines of amber.
      const top = planTop;
      ctx.fillStyle = "#0c0b0a";
      ctx.fillRect(0, top, 512, 320);
      ctx.strokeStyle = "#ff8a3a";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      const cx = 256;
      const cy = top + 165;
      ctx.beginPath();
      ctx.ellipse(cx - 46, cy, 92, 108, 0, Math.PI * 0.5, Math.PI * 1.5);
      ctx.ellipse(cx + 46, cy, 92, 108, 0, Math.PI * 1.5, Math.PI * 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 104);
      ctx.lineTo(cx, cy + 104);
      for (const [ax, ay, bx, by] of [[-110, -30, -40, -30], [-40, -30, -40, 30], [-40, 30, -100, 50], [40, -60, 110, -60], [40, -60, 40, 10], [40, 10, 100, 40], [-80, -80, -30, -70], [60, 70, 20, 90]] as const) {
        ctx.moveTo(cx + ax, cy + ay);
        ctx.lineTo(cx + bx, cy + by);
      }
      ctx.stroke();
      ctx.fillStyle = "#ffd9a8";
      for (const [px, py] of [[-40, -30], [-40, 30], [40, -60], [40, 10], [-30, -70], [20, 90]] as const) {
        ctx.beginPath();
        ctx.arc(cx + px, cy + py, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      // The plan of the project, on the right: its title, a rule, three subjects with empty marks.
      const px = 1024 - planWidth;
      ctx.fillStyle = "#121110";
      ctx.fillRect(px, top, planWidth, planHeight);
      ctx.fillStyle = INK.paper;
      ctx.font = `700 38px ${fonts.mono}`;
      ctx.fillText(words.plan.title.toUpperCase(), px + 36, top + 70, planWidth - 72);
      ctx.fillStyle = "rgba(236, 231, 222, 0.28)";
      ctx.fillRect(px + 36, top + 92, planWidth - 72, 3);
      ctx.strokeStyle = INK.ash;
      ctx.lineWidth = 4;
      ctx.font = `600 34px ${fonts.mono}`;
      words.plan.topics.forEach((topic, index) => {
        const y = top + 150 + index * 62;
        ctx.beginPath();
        ctx.arc(px + 58, y - 11, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = INK.paper;
        ctx.fillText(topic.toUpperCase(), px + 92, y, planWidth - 130);
      });
    });
    this.textures.push(texture);
    const pieces: BufferGeometry[] = [];
    // The plate, on its turned block, facing whoever comes round the wall.
    pieces.push(
      this.pane(plaque.width - 0.1, plaque.y1 - plaque.y0 - 0.06, { x: 0, y: 0, w: 1, h: plateHeight / H }, this.plateTurn().multiply(at(plaque.width / 2, (plaque.y0 + plaque.y1) / 2, 0.072))),
    );
    // The stand's screen, laid on its top, which leans towards whoever reads it (north).
    pieces.push(this.pane(stand.width - 0.04, stand.depth + 0.02, { x: 0, y: planTop / H, w: 0.5, h: 320 / H }, at(stand.x, stand.height - 0.025, stand.z + 0.02, 0.5 - Math.PI / 2, 0, 0)));
    // The plan, on its panel, facing back towards the curve (its face is the wall's -z turned).
    pieces.push(
      this.pane(plan.width - 0.06, plan.y1 - plan.y0 - 0.06, { x: (1024 - planWidth) / W, y: planTop / H, w: planWidth / W, h: planHeight / H }, this.planTurn().multiply(at(plan.width / 2, (plan.y0 + plan.y1) / 2, -0.062, 0, Math.PI, 0))),
    );
    const merged = this.geo(mergeGeometries(pieces)!);
    for (const g of pieces) g.dispose();
    const mesh = new Mesh(merged, this.keep(new MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, color: new Color(0.92, 0.92, 0.92) })));
    mesh.renderOrder = 2;
    this.add(this.within, mesh, "Genesis:plate");
  }

  /** The figure: its points (and the few that rise from the base) in one draw, its filaments and the net's in another. */
  private buildFigure(): void {
    for (const object of [this.dots, this.strands]) {
      if (!object) continue;
      object.geometry.dispose();
      object.removeFromParent();
    }
    this.dots = null;
    this.strands = null;
    const data = this.data;
    if (!data) return;
    const total = data.alpha.length;
    const count = Math.min(total, FIGURE_POINTS[this.tier]);
    const netCount = data.net.length / 3;
    const all = count + netCount + RISING;
    const brain = brainLines(data.net);
    const lines = brain.length / 3;
    const position = new Float32Array((all + lines) * 3);
    const alpha = new Float32Array(all + lines);
    const part = new Float32Array(all + lines);
    const seed = new Float32Array(all + lines);
    position.set(brain, all * 3);
    alpha.fill(0.9, all, all + lines);
    part.fill(FIGURE_PART.net, all, all + lines);
    position.set(data.points.subarray(0, count * 3));
    alpha.set(data.alpha.subarray(0, count));
    part.set(data.part.subarray(0, count));
    position.set(data.net, count * 3);
    alpha.fill(1, count, count + netCount);
    part.fill(FIGURE_PART.net, count, count + netCount);
    const random = seeded(7071);
    for (let i = count + netCount; i < all; i += 1) {
      const angle = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * 0.42;
      position.set([Math.cos(angle) * r, 0, Math.sin(angle) * r], i * 3);
      alpha[i] = 0.35 + 0.5 * random();
      part[i] = FIGURE_PART.rising;
    }
    for (let i = 0; i < all; i += 1) seed[i] = random();
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("alpha", new BufferAttribute(alpha, 1));
    geometry.setAttribute("part", new BufferAttribute(part, 1));
    geometry.setAttribute("seed", new BufferAttribute(seed, 1));
    // The rising points move inside the body's own bounds: the sphere of the still ones holds them.
    geometry.computeBoundingSphere();
    // The brain's lines are lines only: the points are the body's, the net's and the rising ones.
    geometry.setDrawRange(0, all);
    const uniforms = {
      uTime: this.figure.time,
      uScale: this.figure.scale,
      uSize: this.figure.size,
      uPulse: this.figure.pulse,
      uBreath: this.figure.breath,
      uStrength: this.figure.strength,
    };
    const dots = new Points(geometry, this.keep(new ShaderMaterial({ uniforms, vertexShader: FIGURE_VERTEX, fragmentShader: FIGURE_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending })));
    const size = new Vector2();
    dots.onBeforeRender = (renderer, _scene, camera) => {
      const lens = camera as PerspectiveCamera;
      renderer.getDrawingBufferSize(size);
      this.figure.scale.value = size.y / (2 * Math.tan(((lens.fov ?? 50) * Math.PI) / 360));
    };
    // The filaments of the body whose two ends are both drawn, and the net's.
    const pairs: number[] = [];
    for (let i = 0; i < data.filaments.length; i += 2) {
      const a = data.filaments[i]!;
      const b = data.filaments[i + 1]!;
      if (a < count && b < count) pairs.push(a, b);
    }
    for (let i = 0; i < data.netFilaments.length; i += 1) pairs.push(count + data.netFilaments[i]!);
    // The brain, drawn: two hemispheres, the outline of each and two folds inside it, in the net's light.
    for (let i = 0; i < brain.length / 3; i += 1) if (i % BRAIN_SEGMENTS !== BRAIN_SEGMENTS - 1) pairs.push(all + i, all + i + 1);
    const strandGeometry = new BufferGeometry();
    strandGeometry.setAttribute("position", new BufferAttribute(position, 3));
    strandGeometry.setAttribute("alpha", new BufferAttribute(alpha, 1));
    strandGeometry.setAttribute("part", new BufferAttribute(part, 1));
    strandGeometry.setIndex(pairs);
    strandGeometry.computeBoundingSphere();
    const strands = new LineSegments(
      strandGeometry,
      this.keep(
        new ShaderMaterial({ uniforms, vertexShader: FILAMENT_VERTEX, fragmentShader: FILAMENT_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending }),
      ),
    );
    // Turned to whoever comes round the wall, feet over the base, head under the lid.
    const { x, z } = GENESIS.chamber;
    for (const object of [dots, strands]) {
      object.position.set(x, GENESIS.figure.feet, z);
      object.rotation.y = Math.atan2(GENESIS.reader.x - 1.2 - x, GENESIS.reader.z - z);
      object.renderOrder = 5;
    }
    this.add(this.within, dots, "Genesis:figure");
    this.add(this.within, strands, "Genesis:filaments");
    this.dots = dots;
    this.strands = strands;
  }
}
