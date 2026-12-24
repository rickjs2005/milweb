import {
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CITY_HAZE_DENSITY } from "@/game/world/city/district";
import { HAZE } from "@/game/world/city/CityDistrict";
import { nightUniforms } from "@/game/world/night/night";
import { HQ } from "@/game/world/layout";
import { ROOM, type FloorSpec } from "@/game/world/places";

/** Where each tree of the allée stands (the top of its planter) and where its up-light is. */
export interface TreeSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The lamp set into the planter, on the side of the approach. */
  readonly lamp: readonly [number, number, number];
  /** 0..1, different for every tree: its turn, its size, its sway. */
  readonly seed: number;
  /** How tall it stands, in metres, before its seed makes it a little more or less. */
  readonly height: number;
  /** True for a tree that stands in the lobby: the room lights it, not the night. */
  readonly indoors: boolean;
}

/**
 * Sixteen trees along the plaza, eight to a side, and the lobby's four in their planters:
 * straight from the layout the planters were built from.
 */
export function treeSpots(): TreeSpot[] {
  const { trees, podium, reception } = HQ;
  const spots: TreeSpot[] = [];
  for (const side of [-1, 1] as const) {
    trees.z.forEach((z, index) => {
      const x = side * trees.x;
      const seed = (Math.sin((index + 1) * 12.9898 + side * 78.233) * 43758.5453) % 1;
      spots.push({
        x,
        y: trees.planterHeight,
        z,
        lamp: [x - side * 0.54, trees.planterHeight, z],
        seed: Math.abs(seed),
        height: trees.height,
        indoors: false,
      });
    });
  }
  const { planter, planters } = reception.decor;
  planters.forEach((pot, index) => {
    const top = podium.height + planter.height;
    const seed = (Math.sin((index + 1) * 39.3468 + pot.x * 1.7) * 43758.5453) % 1;
    // Its lamp is set into the planter's top, on the room's side (see build_exterior.py).
    spots.push({
      x: pot.x,
      y: top,
      z: pot.z,
      lamp: [pot.x, top, pot.z - pot.size / 2 + 0.14],
      seed: Math.abs(seed),
      height: pot.tree,
      indoors: true,
    });
  });
  return spots;
}

/**
 * The trees a floor has in its planters (the office): each lit by the lamp set into its
 * planter's top, on the side of the room's middle (see build_floors.py).
 */
export function floorTreeSpots(floor: FloorSpec): TreeSpot[] {
  const { planter, planters } = floor.furniture;
  const middle = (ROOM.back + ROOM.front) / 2;
  return planters.map((pot, index) => {
    const top = floor.y + planter.height;
    const seed = (Math.sin((index + 1) * 39.3468 + pot.x * 1.7 + floor.level) * 43758.5453) % 1;
    const toward = pot.z < middle ? 1 : -1;
    return {
      x: pot.x,
      y: top,
      z: pot.z,
      lamp: [pot.x, top, pot.z + toward * (pot.size / 2 - 0.14)],
      seed: Math.abs(seed),
      height: pot.tree,
      indoors: true,
    };
  });
}

/** A repeatable 0..1 from three numbers: the same tree every time the page loads. */
const noise = (x: number, y: number, z: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return value - Math.floor(value);
};

/** The trunk is the first 2.6 m; above it the crown, as a handful of faceted lumps. */
const TRUNK_HEIGHT = 2.6;
const LUMPS: readonly (readonly [x: number, y: number, z: number, radius: number])[] = [
  [0, 4.5, 0, 1.75],
  [0.95, 3.9, 0.35, 1.2],
  [-0.85, 4.0, -0.45, 1.3],
  [0.25, 5.6, -0.2, 1.3],
  [-0.3, 4.7, 0.95, 1.15],
  [0.35, 4.2, -1.0, 1.05],
];
/** Height of the tree as modelled, before the layout's height scales it. */
const MODEL_HEIGHT = 6.9;

/**
 * How far a tree of the given height can reach from its trunk, and how high, at its largest
 * (the seed makes it up to 12 % more): what a room needs to know to stand one near a wall.
 */
export function treeReach(height: number): { readonly radius: number; readonly top: number } {
  const scale = (height / MODEL_HEIGHT) * (0.9 + 0.22);
  // A lump's points are pushed out by up to 18 % of its radius (see treeGeometry).
  const radius = Math.max(...LUMPS.map(([x, , z, r]) => Math.hypot(x, z) + r * 1.18));
  const top = Math.max(...LUMPS.map(([, y, , r]) => y + r * 1.18 * 0.84));
  return { radius: radius * scale, top: top * scale };
}

/** One tree: `aLeaf` is 0 on the trunk and 1 on the crown. Flat-shaded, a few hundred triangles. */
function treeGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const tag = (geometry: BufferGeometry, leaf: number) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.deleteAttribute("uv");
    flat.computeVertexNormals();
    const count = flat.getAttribute("position").count;
    flat.setAttribute("aLeaf", new Float32BufferAttribute(new Float32Array(count).fill(leaf), 1));
    parts.push(flat);
  };

  const trunk = new CylinderGeometry(0.07, 0.12, TRUNK_HEIGHT + 0.6, 6, 1, true);
  trunk.translate(0, (TRUNK_HEIGHT + 0.6) / 2, 0);
  tag(trunk, 0);

  for (const [x, y, z, radius] of LUMPS) {
    const lump = new IcosahedronGeometry(radius, 1);
    const position = lump.getAttribute("position");
    for (let i = 0; i < position.count; i += 1) {
      const px = position.getX(i);
      const py = position.getY(i);
      const pz = position.getZ(i);
      // The same point of the sphere moves the same way in every face that shares it.
      const push = 0.82 + 0.36 * noise(Math.round(px * 50), Math.round(py * 50), Math.round(pz * 50) + x * 7);
      position.setXYZ(i, px * push + x, py * push * 0.84 + y, pz * push + z);
    }
    tag(lump, 1);
  }

  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error("The tree could not be assembled.");
  return merged;
}

const VERTEX = /* glsl */ `
attribute float aLeaf;
attribute vec4 aLamp; // where this tree's up-light is, and the tree's seed
attribute float aRoom; // 1 for a tree that stands indoors
uniform float uTime;
uniform vec3 uLampColour;
uniform vec4 uMoon;
varying vec3 vColour;
varying vec3 vWorld;

void main() {
	vec3 local = position;
	// The crown leans with the air, the trunk stays put; every tree in its own time.
	float lift = max( local.y - ${TRUNK_HEIGHT.toFixed(1)}, 0.0 );
	float phase = uTime * 0.55 + aLamp.w * 6.2832;
	local.x += sin( phase + local.y * 0.5 ) * 0.022 * lift;
	local.z += cos( phase * 0.8 + local.x * 0.7 ) * 0.016 * lift;
	// Out of doors the ends of the branches go a little further than what holds them.
	float reachOut = aLeaf * ( 1.0 - aRoom ) * smoothstep( 0.6, 2.3, length( position.xz ) );
	local.y += sin( phase * 1.3 + position.x * 1.1 + position.z * 0.8 ) * 0.045 * reachOut;

	vec4 world = modelMatrix * instanceMatrix * vec4( local, 1.0 );
	vec3 normal = normalize( mat3( modelMatrix ) * mat3( instanceMatrix ) * normal );
	vWorld = world.xyz;

	// Night: what the tree shows is its lamp, from below, and a breath of the sky on top.
	vec3 toLamp = aLamp.xyz - world.xyz;
	float reach = dot( toLamp, toLamp );
	float lit = max( dot( normal, toLamp * inversesqrt( reach ) ), 0.0 ) / ( 1.0 + 0.16 * reach );
	// Leaves let light through: the far side of a lump is never quite black.
	lit += aLeaf * 0.16 / ( 1.0 + 0.16 * reach );
	float sky = 0.5 + 0.5 * normal.y;

	vec3 bark = vec3( 0.030, 0.024, 0.019 );
	vec3 leaf = vec3( 0.017, 0.026, 0.015 ) * ( 0.8 + 0.4 * fract( aLamp.w * 7.3 + position.y * 0.37 ) );
	vec3 albedo = mix( bark, leaf, aLeaf );
	// Indoors the room is the sky: its light comes from the ceiling and off the pale walls.
	// On the plaza the night is the city's glow and the Moon, which comes down the avenue: enough of
	// both for a crown to have a shape, and not to be a hole in the towers behind it.
	vec3 night = vec3( 0.36, 0.315, 0.255 ) * ( 0.3 + 0.7 * sky ) + vec3( 0.30, 0.28, 0.24 ) * max( dot( normal, uMoon.xyz ), 0.0 );
	vec3 around = mix( night, uLampColour * ( 0.38 + 0.55 * sky ), aRoom );
	vColour = albedo * ( uLampColour * lit * 7.0 + around );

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
 * The allée — or, given other spots, the trees of a room: one instanced mesh, one draw call, lit in the vertex shader. Like the city across
 * the street it ignores the scene's fog and lights — a tree at night is its own lamp.
 */
export class Trees {
  readonly mesh: InstancedMesh;
  private readonly time = { value: 0 };

  constructor(lampColour: readonly [number, number, number], spots: readonly TreeSpot[] = treeSpots()) {
    const geometry = treeGeometry();
    const material = new ShaderMaterial({
      name: "trees",
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uMoon: nightUniforms.uMoon, uTime: this.time, uLampColour: { value: [...lampColour] }, uHaze: { value: CITY_HAZE_DENSITY } },
    });

    this.mesh = new InstancedMesh(geometry, material, spots.length);
    this.mesh.name = "Trees";
    const lamps = new Float32Array(spots.length * 4);
    const rooms = new Float32Array(spots.length);
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const up = new Vector3(0, 1, 0);
    spots.forEach((spot, index) => {
      const scale = (spot.height / MODEL_HEIGHT) * (0.9 + 0.22 * spot.seed);
      turn.setFromAxisAngle(up, spot.seed * Math.PI * 2);
      matrix.compose(new Vector3(spot.x, spot.y, spot.z), turn, new Vector3(scale, scale, scale));
      this.mesh.setMatrixAt(index, matrix);
      lamps.set([spot.lamp[0], spot.lamp[1], spot.lamp[2], spot.seed], index * 4);
      rooms[index] = spot.indoors ? 1 : 0;
    });
    geometry.setAttribute("aLamp", new InstancedBufferAttribute(lamps, 4));
    geometry.setAttribute("aRoom", new InstancedBufferAttribute(rooms, 1));
    this.mesh.instanceMatrix.needsUpdate = true;
    // Trees along a 40 m line and in the lobby: one bounding sphere for all would be the plaza's.
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  update(seconds: number): void {
    this.time.value = seconds;
  }

  /** Frees the GPU side. The host removes the mesh from the scene (see Facade). */
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
    // The instances' own buffer (their matrices) goes with the mesh's "dispose".
    this.mesh.dispose();
  }
}
