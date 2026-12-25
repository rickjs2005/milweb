import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from "three";
import type { QualityTier } from "@/game/quality/profiles";
import { CITY_HAZE_DENSITY, mulberry32 } from "@/game/world/city/district";
import { HAZE } from "@/game/world/city/CityDistrict";
import { HQ } from "@/game/world/layout";
import { LOBBY_LAYER } from "@/game/world/lobby/layer";
import { nightUniforms } from "@/game/world/night/night";

/**
 * The grasses of the plaza (24 Dec 2026, Rick's brief "Fachada e térreo", 02): tufts in small groups behind the benches
 * and at the foot of the walls of the stairs, lit from the ground among them. They are scenery and nothing else: no body
 * meets them, and nobody's way goes through them.
 *
 * A bed is the ground its tufts take up, with the reach of their blades in the moving air: nothing of them is outside it.
 */
export interface GrassBed {
  readonly id: string;
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly tufts: number;
}

/** The middle of the plaza is the visitor's: nothing grows nearer the axis than this (metres). */
export const FREE_HALF_WIDTH = 8.4;
/** Off a wall by this much, so that nothing grows out of the stone. */
const OFF = 0.06;

export const GRASS_BEDS: readonly GrassBed[] = ([-1, 1] as const).flatMap((side) => {
  const { benches, cheek, stairs } = HQ;
  const name = side < 0 ? "left" : "right";
  /** `near` and `far` are from the axis. */
  const bed = (id: string, near: number, far: number, z0: number, z1: number, tufts: number): GrassBed => ({ id: `${id}-${name}`, x0: Math.min(side * near, side * far), x1: Math.max(side * near, side * far), z0, z1, tufts });
  return [
    // Behind each bench and a little past its ends: between it and the pool there is still a way to walk.
    ...benches.z.map((z, index) => bed(`bench-${index + 1}`, FREE_HALF_WIDTH, FREE_HALF_WIDTH + 1.8, z - benches.length / 2 - 0.45, z + benches.length / 2 + 0.45, 10)),
    // Before the wall that closes the stairs, and on past its corner.
    bed("cheek", stairs.halfWidth, stairs.halfWidth + cheek.width + 1.8, cheek.frontZ + OFF, cheek.frontZ + 1.8, 12),
  ];
});

/** One tuft: where it stands, which way it is turned, how wide and how tall it is; how much of the lamp among them it gets, and how dry it is (0 to 1 both). */
export interface Tuft {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly wide: number;
  readonly tall: number;
  readonly lamp: number;
  readonly dry: number;
  readonly seed: number;
}

/** How far a blade reaches from the middle of its tuft and how high (metres), before the tuft's own size. */
const REACH = 0.6;
const HEIGHT = 0.95;
/** The furthest the air moves the end of a blade (metres). */
const SWAY = 0.055;
/** The three ways a tuft can be, from the heart of a group to its edge: tall and close, in between, low and open. */
const KINDS = [
  { wide: 0.82, tall: 1.06 },
  { wide: 0.94, tall: 0.86 },
  { wide: 0.9, tall: 0.64 },
] as const;
/** A bed has a group to every so many metres of it, round a lamp in the ground; and most of a group is this near its lamp (metres). */
const GROUPS_APART = 2.2;
const GROUP = 0.95;

/** Where a bed's tufts stand: in groups, the tall ones in the middle of each, and all of them inside the bed. */
export function tuftsOf(bed: GrassBed): readonly Tuft[] {
  const { x0, x1, z0, z1 } = bed;
  const random = mulberry32(Math.round(Math.abs(x0) * 977 + z0 * 131 + (x0 < 0 ? 7 : 0)));
  const edge = REACH * Math.max(...KINDS.map(({ wide }) => wide)) + SWAY;
  const long = z1 - z0 > x1 - x0;
  const groups = Math.max(1, Math.round((long ? z1 - z0 : x1 - x0) / GROUPS_APART));
  const placed: Tuft[] = [];
  for (let index = 0; index < bed.tufts; index += 1) {
    const share = ((index % groups) + 0.5) / groups;
    const [lx, lz] = long ? [(x0 + x1) / 2, z0 + share * (z1 - z0)] : [x0 + share * (x1 - x0), (z0 + z1) / 2];
    let best = { x: lx, z: lz, off: -1 };
    // Of a few places round the lamp, the one furthest from those that are taken.
    for (let tries = 0; tries < 7; tries += 1) {
      const [way, far] = [random() * Math.PI * 2, GROUP * random() ** 0.8];
      const x = Math.min(x1 - edge, Math.max(x0 + edge, lx + Math.cos(way) * far));
      const z = Math.min(z1 - edge, Math.max(z0 + edge, lz + Math.sin(way) * far));
      const off = Math.min(9, ...placed.map((other) => Math.hypot(other.x - x, other.z - z)));
      if (off > best.off) best = { x, z, off };
    }
    const { x, z } = best;
    const from = Math.hypot(x - lx, z - lz);
    const kind = KINDS[Math.min(KINDS.length - 1, Math.floor((from / GROUP) * 2.2 + random() * 0.9))]!;
    placed.push({ x, z, turn: random() * Math.PI * 2, ...kind, lamp: 1 / (1 + (from / 0.55) ** 2), dry: random(), seed: random() });
  }
  return placed;
}

/** Blades to a tuft: those in the middle stand and the short ones at its foot lean out, in two facets; those between hang over, in four. */
const STANDING = 10;
const HANGING = 8;
const SHORT = 6;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * One tuft, a metre high at the most. A blade is a long narrow kite, folded where it is widest, and once more where it
 * hangs over: flat facets, as the trees' crowns are. Under them the earth they grow from, dark at its rim, so that they do
 * not stand on the polished stone. `aBlade` is how far along the blade a point is, and how bright that blade is (0: the earth).
 */
export function tuftGeometry(): BufferGeometry {
  const random = mulberry32(0x6ca5);
  const position: number[] = [];
  const normal: number[] = [];
  const blade: number[] = [];
  const [ab, ac, face] = [new Vector3(), new Vector3(), new Vector3()];
  type Point = readonly [at: Vector3, along: number];
  const facet = (a: Point, b: Point, c: Point, shade: number) => {
    face.crossVectors(ab.subVectors(b[0], a[0]), ac.subVectors(c[0], a[0])).normalize();
    for (const [at, along] of [a, b, c]) {
      position.push(at.x, at.y, at.z);
      normal.push(face.x, face.y, face.z);
      blade.push(along, shade);
    }
  };

  for (let index = 0; index < STANDING + HANGING + SHORT; index += 1) {
    const hangs = index >= STANDING && index < STANDING + HANGING;
    const short = index >= STANDING + HANGING;
    // 0 in the middle of the tuft, 1 at its edge.
    const out = short ? 0.66 : hangs ? 0.72 + (0.28 * (index - STANDING + 0.5)) / HANGING : 0.55 * Math.sqrt((index + 0.5) / STANDING);
    const way = index * GOLDEN + (random() - 0.5) * 0.6;
    const long = HEIGHT * (0.82 + 0.18 * random()) * (short ? 0.5 : 1);
    const reach = REACH * out * (0.86 + 0.14 * random());
    const root = 0.02 + 0.15 * out;
    /** A point of the blade: so far out, of all it reaches, and so high, of its length. */
    const at = (far: number, high: number) => new Vector3(Math.cos(way) * (root + (reach - root) * far), long * high, Math.sin(way) * (root + (reach - root) * far));
    // Turned a little about itself: from any side some show their face and some their edge.
    const turn = way + Math.PI / 2 + (random() - 0.5) * 2.2;
    const half = 0.015 + 0.008 * random();
    /** The two edges of the blade at a fold of it. */
    const across = (middle: Vector3, along: number, wide: number): readonly [Point, Point] => {
      const side = new Vector3(Math.cos(turn) * half * wide, 0, Math.sin(turn) * half * wide);
      return [[middle.clone().sub(side), along], [middle.clone().add(side), along]];
    };
    const shade = 0.72 + 0.5 * random();
    const foot: Point = [at(0, 0), 0];
    if (!hangs) {
      const [left, right] = across(at(0.4, 0.6), 0.6, 1);
      facet(foot, right, left, shade);
      facet(left, right, [at(1, 1), 1], shade);
    } else {
      const droop = 0.12 + 0.16 * random();
      const [left, right] = across(at(0.24, 0.46), 0.46, 1);
      const [leftOver, rightOver] = across(at(0.62, 0.7), 0.78, 0.8);
      facet(foot, right, left, shade);
      facet(left, right, rightOver, shade);
      facet(left, rightOver, leftOver, shade);
      facet(leftOver, rightOver, [at(1, 0.7 - droop), 1], shade);
    }
  }

  const heart: Point = [new Vector3(0, 0.04, 0), 0];
  const rim = Array.from({ length: 6 }, (_, index): Point => {
    const far = 0.48 + 0.1 * random();
    return [new Vector3(Math.cos((index * Math.PI) / 3) * far, -0.01, Math.sin((index * Math.PI) / 3) * far), 1];
  });
  rim.forEach((at, index) => facet(heart, rim[(index + 1) % 6]!, at, 0));

  const made = new BufferGeometry();
  made.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  made.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  made.setAttribute("aBlade", new BufferAttribute(new Float32Array(blade), 2));
  return made;
}

/** The lamps among them: between the plaza's own white and the warm light under the lobby's desk. */
const LAMP = [1, 0.78, 0.42] as const;

const VERTEX = /* glsl */ `
attribute vec2 aBlade; // how far along the blade, how bright it is (0: the earth)
attribute vec3 aTuft; // its seed, how much of the lamp it gets, how dry it is
uniform float uNight;
uniform vec4 uMoon;
uniform vec3 uLamp;
varying vec3 vColour;
varying vec3 vWorld;

void main() {
	vec4 world = modelMatrix * instanceMatrix * vec4( position, 1.0 );
	// The air that moves the trees (Trees.ts), at their pace: it goes over the plaza, and the ends of the blades with it.
	float phase = uNight * 0.55 + dot( world.xz, vec2( 0.32, 0.21 ) ) + aTuft.x * 1.7;
	float grass = step( 0.01, aBlade.y );
	float bend = aBlade.x * aBlade.x * grass;
	world.x += ( sin( phase ) * 0.034 + sin( uNight * 1.9 + aTuft.x * 6.2832 + position.z * 5.0 ) * 0.008 ) * bend;
	world.z += cos( phase * 0.8 + position.x * 0.7 ) * 0.022 * bend;
	vWorld = world.xyz;

	vec3 facing = normalize( mat3( modelMatrix ) * mat3( instanceMatrix ) * normal );

	// The lamp is in the ground among them: it is brightest where they come out of it, and thins out on the way up.
	float up = max( world.y, 0.0 );
	float lit = ( 0.07 + aTuft.y ) / ( 1.0 + 9.0 * up * up ) * ( 0.62 + 0.38 * abs( dot( facing, normalize( vec3( 0.5, 0.35, 0.8 ) ) ) ) );
	float sky = 0.5 + 0.5 * abs( facing.y );
	// The same night the trees stand in, the Moon's part of it on both faces of a leaf.
	vec3 night = vec3( 0.36, 0.315, 0.255 ) * ( 0.3 + 0.7 * sky ) + vec3( 0.30, 0.28, 0.24 ) * abs( dot( facing, uMoon.xyz ) ) * 0.6;

	vec3 green = mix( vec3( 0.024, 0.029, 0.013 ), vec3( 0.036, 0.034, 0.018 ), aTuft.z );
	vec3 straw = vec3( 0.110, 0.084, 0.050 );
	vec3 leaf = mix( green, straw, smoothstep( 0.45, 1.0, aBlade.x ) * ( 0.45 + 0.55 * aTuft.z ) ) * aBlade.y;
	vec3 albedo = mix( vec3( 0.0095, 0.0075, 0.0055 ) * ( 1.0 - aBlade.x ), leaf, grass );
	vColour = albedo * ( uLamp * lit * 9.5 + night );

	gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${HAZE}
varying vec3 vColour;
varying vec3 vWorld;

void main() {
	gl_FragColor = vec4( hazed( vColour, length( cameraPosition - vWorld ) ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/**
 * All of them: one tuft, drawn as many times as there are, in one call and lit in the vertex shader. They are not drawn
 * again in the plaza's mirror (LOBBY_LAYER). On a small device there are half as many, and no group is left out.
 */
export class Grasses {
  readonly root = new Group();
  readonly triangles: number;
  private readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;

  constructor(tier: QualityTier) {
    this.root.name = "Grasses";
    // They are placed one group after another, round and round: the first half of a bed is all of it, thinner.
    const tufts = GRASS_BEDS.flatMap((bed) => tuftsOf(bed).slice(0, tier === "low" ? Math.ceil(bed.tufts / 2) : bed.tufts));
    const geometry = tuftGeometry();
    const material = new ShaderMaterial({
      name: "grasses",
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uNight: nightUniforms.uNight, uMoon: nightUniforms.uMoon, uLamp: { value: [...LAMP] }, uHaze: { value: CITY_HAZE_DENSITY } },
      side: DoubleSide,
    });
    this.mesh = new InstancedMesh(geometry, material, tufts.length);
    this.mesh.name = "Grasses:tufts";
    const own = new Float32Array(tufts.length * 3);
    const matrix = new Matrix4();
    const [at, turn, size] = [new Vector3(), new Quaternion(), new Vector3()];
    tufts.forEach((tuft, index) => {
      matrix.compose(at.set(tuft.x, 0, tuft.z), turn.setFromEuler(new Euler(0, tuft.turn, 0)), size.set(tuft.wide, tuft.tall, tuft.wide));
      this.mesh.setMatrixAt(index, matrix);
      own.set([tuft.seed, tuft.lamp, tuft.dry], index * 3);
    });
    geometry.setAttribute("aTuft", new InstancedBufferAttribute(own, 3));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.matrixAutoUpdate = false;
    // From inside the building, looking in, none of them is seen: the ball round all of them says so.
    this.mesh.computeBoundingSphere();
    this.mesh.layers.set(LOBBY_LAYER);
    this.root.add(this.mesh);
    this.triangles = (geometry.getAttribute("position").count / 3) * tufts.length;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    // The instances' own buffer (their matrices) goes with the mesh's "dispose".
    this.mesh.dispose();
    this.root.clear();
  }
}
