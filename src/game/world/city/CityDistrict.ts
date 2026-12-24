import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector4,
} from "three";
import { nightUniforms } from "@/game/world/night/night";
import { buildDistrict, CITY_HAZE, CITY_HAZE_DENSITY, DISTRICT, type Tower } from "./district";

/** What distance does to the city: it sinks into the glow of its own lights. */
export const HAZE = /* glsl */ `
uniform float uHaze;
vec3 hazed( vec3 colour, float distance ) {
	float amount = 1.0 - exp( -distance * uHaze );
	// The towers of the plaza's own block stay dark and sharp; behind them the air thickens, row by row.
	amount += ( 1.0 - amount ) * 0.26 * smoothstep( 240.0, 1000.0, distance );
	// Past a mile there is nothing but the glow: the far end of the city is the sky's horizon.
	amount = mix( amount, 1.0, smoothstep( 1300.0, 2400.0, distance ) );
	return mix( colour, vec3( ${CITY_HAZE.map((value) => value.toFixed(4)).join(", ")} ), amount );
}
`;

export const HASH = /* glsl */ `
float hash( vec2 p ) {
	vec3 q = fract( vec3( p.xyx ) * 0.1031 );
	q += dot( q, q.yzx + 33.33 );
	return fract( ( q.x + q.y ) * q.z );
}
`;

const TOWER_VERTEX = /* glsl */ `
attribute vec4 aTower; // width, height, depth, seed
attribute float aGlass;
uniform float uNight;

varying vec3 vLocal;  // metres from the tower's own corner
varying vec3 vNormal;
varying vec3 vWorld;
varying vec4 vTower;
varying float vGlass;
flat varying vec3 vCrew; // the offices of this wall that keep their own hours: which three bays, which floor, how lit

${HASH}

// Once in a while somebody goes home, or comes back for something. On half of the walls of the
// city one group of three offices keeps its own hours: it goes out, or comes on, over a couple of
// seconds, once in a minute or two. Which group, and when, is written in the tower and the wall:
// turning round draws nothing anew. Worked out here, once a wall, and not for every window.
vec3 crewOf( float seed, vec3 size, float glass ) {
	float side = dot( abs( normal.xz ), vec2( 1.0, 2.0 ) ) + ( normal.x + normal.z > 0.0 ? 4.0 : 0.0 );
	vec2 key = vec2( seed * 131.7, side * 7.3 );
	if ( abs( normal.y ) > 0.5 || hash( key ) > 0.5 ) return vec3( -9.0, -9.0, 0.0 );
	float along = abs( normal.x ) > 0.5 ? size.z : size.x;
	float own = hash( key + 3.1 );
	float bays = floor( along / mix( 2.9, 1.55, glass ) / 3.0 );
	float spell = 45.0 + 60.0 * own;
	float beat = uNight / spell + own * 17.0;
	float count = floor( beat );
	float before = step( 0.5, hash( vec2( count - 1.0, own * 97.0 ) ) );
	float now = step( 0.5, hash( vec2( count, own * 97.0 ) ) );
	return vec3(
		floor( hash( key + 5.7 ) * bays ),
		2.0 + floor( hash( key + 9.2 ) * max( size.y / 3.7 - 4.0, 1.0 ) ),
		mix( before, now, smoothstep( 0.0, 2.6, fract( beat ) * spell ) )
	);
}

void main() {
	vec4 world = modelMatrix * instanceMatrix * vec4( position, 1.0 );
	vLocal = ( position + vec3( 0.5, 0.0, 0.5 ) ) * aTower.xyz;
	vNormal = normal;
	vWorld = world.xyz;
	vTower = aTower;
	vGlass = aGlass;
	vCrew = crewOf( aTower.w, aTower.xyz, aGlass );
	gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const TOWER_FRAGMENT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec4 vTower;
varying float vGlass;
flat varying vec3 vCrew;

${HASH}
${HAZE}

void main() {
	float distance = length( cameraPosition - vWorld );
	float seed = vTower.w;
	vec3 colour;

	if ( vNormal.y > 0.5 ) {
		// The roof: dark, with the parapet catching a little of the street's glow.
		vec2 edge = min( vLocal.xz, vTower.xz - vLocal.xz );
		float parapet = 1.0 - smoothstep( 0.4, 1.4, min( edge.x, edge.y ) );
		colour = vec3( 0.012, 0.012, 0.014 ) + vec3( 0.02, 0.017, 0.014 ) * parapet;
	} else {
		// A wall: floors every 3.7 m, bays as wide as the kind of building has them.
		float along = abs( vNormal.x ) > 0.5 ? vLocal.z : vLocal.x;
		float floorHeight = 3.7;
		float bay = mix( 2.9, 1.55, vGlass );
		vec2 grid = vec2( along / bay, vLocal.y / floorHeight );
		vec2 cell = floor( grid );
		vec2 inCell = fract( grid );

		// Glass towers are nearly all window; the ordinary city has masonry between them.
		vec2 margin = mix( vec2( 0.2, 0.24 ), vec2( 0.045, 0.1 ), vGlass );
		float window = step( margin.x, inCell.x ) * step( inCell.x, 1.0 - margin.x )
			* step( margin.y, inCell.y ) * step( inCell.y, 1.0 - margin.y * 0.5 );

		// Who is still at work: whole floors stay lit together, and each tower has its habits.
		float side = dot( abs( vNormal.xz ), vec2( 1.0, 2.0 ) ) + ( vNormal.x + vNormal.z > 0.0 ? 4.0 : 0.0 );
		float floorLit = hash( vec2( cell.y, seed * 91.7 + side ) );
		float busy = mix( 0.05, 0.3, hash( vec2( seed * 13.1, 7.0 ) ) ) * mix( 0.85, 1.2, vGlass );
		float chance = mix( busy * 0.45, 0.8, step( 1.0 - busy * 0.6, floorLit ) );
		float roll = hash( cell + seed * 57.0 + side * 3.1 );
		float lit = step( 1.0 - chance, roll );
		// The ground floor is a lobby, and it is lit.
		lit = max( lit, step( cell.y, 0.5 ) * 0.9 );

		// Three offices of this wall may be keeping their own hours (see crewOf).
		vec2 theirs = step( abs( vec2( floor( cell.x / 3.0 ), cell.y ) - vCrew.xy ), vec2( 0.25 ) );
		lit = mix( lit, vCrew.z, theirs.x * theirs.y );

		// Office light in several warm whites; no two windows equally bright.
		float tint = hash( vec2( cell.y * 3.3 + seed * 17.0, floor( cell.x * 0.25 ) ) );
		vec3 lamp = mix( vec3( 1.0, 0.62, 0.3 ), vec3( 1.0, 0.79, 0.54 ), smoothstep( 0.35, 0.75, tint ) );
		lamp = mix( lamp, vec3( 1.0, 0.9, 0.76 ), step( 0.93, tint ) );
		float level = 0.12 + 0.5 * pow( hash( cell * 1.7 + seed * 5.0 ), 1.6 );
		// Brighter under the ceiling, and here and there a blind half down.
		float blind = step( 0.72, hash( cell * 2.3 + seed * 3.0 ) ) * step( inCell.y, 0.55 );
		level *= ( 0.7 + 0.45 * inCell.y ) * ( 1.0 - 0.7 * blind );

		vec3 wall = mix( vec3( 0.014, 0.013, 0.013 ), vec3( 0.0094, 0.0099, 0.0112 ), vGlass );
		// The street lights the first few floors from below.
		wall += vec3( 0.05, 0.034, 0.018 ) * exp( -vLocal.y / 11.0 );
		// Unlit glass still shows the sky's own faint glow, more at a glancing angle.
		vec3 view = normalize( cameraPosition - vWorld );
		float glance = pow( 1.0 - abs( dot( vNormal, view ) ), 3.0 );
		vec3 pane = wall + vec3( 0.0315, 0.0325, 0.036 ) * ( 0.25 + glance ) * mix( 0.5, 1.0, vGlass );
		vec3 lighted = lamp * level * mix( 0.75, 1.1, vGlass );

		// Far off a window is smaller than a pixel: the wall becomes its own average.
		float fine = clamp( 1.6 - 1.6 * max( fwidth( grid.x ), fwidth( grid.y ) ), 0.0, 1.0 );
		vec3 near = mix( wall, mix( pane, lighted, lit ), window );
		float coverage = ( 1.0 - 2.0 * margin.x ) * ( 1.0 - 1.5 * margin.y );
		vec3 far = mix( wall, mix( pane, lamp * 0.3, chance * 0.9 ), coverage );
		colour = mix( far, near, fine );
	}

	gl_FragColor = vec4( hazed( colour, distance ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

const GROUND_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
	vec4 world = modelMatrix * vec4( position, 1.0 );
	vWorld = world.xyz;
	gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const GROUND_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec4 uCompound; // west, east, south, north
uniform float uCell;
uniform float uStreet;
uniform float uAvenue;
uniform float uBoulevard;

varying vec3 vWorld;

${HASH}
${HAZE}

// Headlights one way and tail lights the other, along a street whose centre is at 0.
vec3 traffic( float across, float along, float halfWidth, float streetId, float density ) {
	vec3 lights = vec3( 0.0 );
	for ( int lane = 0; lane < 2; lane ++ ) {
		float side = lane == 0 ? -1.0 : 1.0;
		float centre = side * halfWidth * 0.42;
		float speed = side * ( 9.0 + 5.0 * hash( vec2( streetId, float( lane ) ) ) );
		float slot = ( along + uTime * speed ) / 17.0;
		float car = step( 1.0 - density, hash( vec2( floor( slot ), streetId * 7.0 + float( lane ) ) ) );
		float body = smoothstep( 0.42, 0.0, abs( fract( slot ) - 0.5 ) ) * smoothstep( 1.5, 0.3, abs( across - centre ) );
		lights += ( side > 0.0 ? vec3( 1.0, 0.92, 0.8 ) : vec3( 0.9, 0.07, 0.03 ) ) * car * body;
	}
	return lights;
}

void main() {
	vec2 p = vWorld.xz;
	float distance = length( cameraPosition - vWorld );

	// Streets run on the half-cells: x = 30 + 60k, z = -20 + 60k.
	vec2 streetAt = vec2( 0.5, -1.0 / 3.0 ) * uCell;
	vec2 rel = ( p - streetAt ) / uCell;
	vec2 id = floor( rel + 0.5 );
	vec2 across = ( rel - id ) * uCell; // metres from the nearest street's centre line, each way

	// The headquarters keeps its own block; the avenue and the boulevard are wider than the rest.
	float compound = step( uCompound.x, p.x ) * step( p.x, uCompound.y ) * step( uCompound.z, p.y ) * step( p.y, uCompound.w );
	float avenue = step( abs( p.y - uAvenue ), uCell * 0.5 );
	float boulevard = step( abs( p.x ), uBoulevard ) * step( uCompound.w, p.y );
	vec2 halfWidth = vec2( uStreet * 0.5, mix( uStreet * 0.5, uStreet * 0.95, avenue ) );

	float onX = step( abs( across.x ), halfWidth.x ) * ( 1.0 - compound );
	float onZ = step( abs( across.y ), halfWidth.y ) * ( 1.0 - compound );
	float onStreet = max( max( onX, onZ ), boulevard );

	vec3 colour = vec3( 0.006, 0.006, 0.007 ); // roofs of low things, yards, the dark between
	colour = mix( colour, vec3( 0.016, 0.015, 0.015 ), onStreet );

	// Street lamps: a pool of light every 28 m along both kerbs.
	float lampX = smoothstep( 9.0, 0.0, abs( abs( across.x ) - halfWidth.x + 1.5 ) ) * smoothstep( 9.0, 0.0, abs( fract( p.y / 28.0 ) - 0.5 ) * 28.0 );
	float lampZ = smoothstep( 9.0, 0.0, abs( abs( across.y ) - halfWidth.y + 1.5 ) ) * smoothstep( 9.0, 0.0, abs( fract( p.x / 28.0 ) - 0.5 ) * 28.0 );
	float lamps = max( lampX * onX, lampZ * onZ );
	// The boulevard is lit down its two edges, all the way to the plaza.
	lamps = max( lamps, boulevard * smoothstep( 8.0, 0.0, abs( abs( p.x ) - uBoulevard + 3.0 ) ) * ( 0.55 + 0.45 * smoothstep( 9.0, 0.0, abs( fract( p.y / 22.0 ) - 0.5 ) * 22.0 ) ) );
	colour += vec3( 1.0, 0.66, 0.34 ) * lamps * lamps * 0.3;

	// Traffic: sparse in the side streets, steady on the avenue.
	vec3 cars = traffic( across.x, p.y, halfWidth.x, id.x, 0.1 ) * onX * ( 1.0 - onZ )
		+ traffic( across.y, p.x, halfWidth.y, id.y + 40.0, mix( 0.12, 0.42, avenue ) ) * onZ;
	colour += cars * 1.25 * ( 1.0 - boulevard );

	// Far away none of this is separable: the ground is a glow that follows the grid.
	float fine = clamp( 1.5 - fwidth( p.x ) * 0.16, 0.0, 1.0 );
	vec3 far = vec3( 0.006, 0.006, 0.007 ) + vec3( 1.0, 0.66, 0.34 ) * 0.03 * ( 1.0 - compound );
	colour = mix( far, colour, fine );

	gl_FragColor = vec4( hazed( colour, distance ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

const BEACON_VERTEX = /* glsl */ `
attribute float aPhase; // 0..1 for a roof's warning light; negative for a steady lamp
uniform float uTime;
uniform float uScale;
varying float vGlow;
varying float vSteady;
void main() {
	vec4 view = modelViewMatrix * vec4( position, 1.0 );
	gl_Position = projectionMatrix * view;
	vSteady = step( aPhase, -0.5 );
	gl_PointSize = clamp( 1.5 * uScale / max( -view.z, 1.0 ), mix( 3.0, 1.5, vSteady ), mix( 5.0, 9.0, vSteady ) );
	// It breathes, slowly, each tower in its own time: a point that is there, never a flash.
	float pulse = 0.62 + 0.38 * smoothstep( 0.0, 1.0, sin( uTime * 0.9 + aPhase * 6.2831 ) * 0.5 + 0.5 );
	vGlow = mix( pulse, 0.8, vSteady );
}
`;

const BEACON_FRAGMENT = /* glsl */ `
precision mediump float;
uniform vec3 uColour;
varying float vGlow;
varying float vSteady;
void main() {
	float falloff = smoothstep( 0.5, 0.0, length( gl_PointCoord - 0.5 ) );
	vec3 colour = mix( uColour, vec3( 1.0, 0.8, 0.56 ), vSteady );
	gl_FragColor = vec4( colour * falloff * vGlow, 1.0 );
}
`;

/** Scene-linear red of the towers' warning lights: not the monogram's orange, which is the building's alone. */
const WARNING = [0.9, 0.035, 0.018] as const;
/** Where people stand to look at the city: the middle of the headquarters' plaza. */
const PLAZA_Z = 30;
/** Towers this tall may carry a warning light, and this many of them do: a few points, not a constellation. */
const BEACON_HEIGHT = 88;
const BEACON_SHARE = 0.5;
/** Where the boulevard's lamps take over from the plaza's own lines of light. */
const FORECOURT_START = 60;

/**
 * Scenes 05 and 06: the city, as three draw calls. Every tower is an instance of one box and
 * all of its windows are drawn by the shader; the streets, their lamps and their traffic are
 * a pattern on one plane; the warning lights on the tall roofs are points.
 *
 * It ignores the scene's fog and lights: the fog is tuned to dissolve the plaza a hundred
 * metres out, and a city seen from the air has to carry for a kilometre. It has its own haze.
 */
export class CityDistrict {
  readonly root = new Group();
  readonly towers: readonly Tower[];

  private readonly walls: InstancedMesh<BoxGeometry, ShaderMaterial>;
  private readonly ground: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly beacons: Points<BufferGeometry, ShaderMaterial>;
  private readonly haze = { value: CITY_HAZE_DENSITY };

  constructor() {
    this.root.name = "City";
    // Nearest the plaza first. Instances are drawn in this order, and everybody who ever looks
    // at the city from the ground stands on that plaza: a tower behind another is then rejected
    // by the depth test before its windows are computed.
    this.towers = buildDistrict().sort(
      (a, b) => Math.hypot(a.x, a.z - PLAZA_Z) - Math.hypot(b.x, b.z - PLAZA_Z),
    );
    const towers = this.towers;

    // One box, a metre a side, standing on the ground.
    const box = new BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const tower = new Float32Array(towers.length * 4);
    const glass = new Float32Array(towers.length);
    this.walls = new InstancedMesh(
      box,
      new ShaderMaterial({
        name: "city-towers",
        vertexShader: TOWER_VERTEX,
        fragmentShader: TOWER_FRAGMENT,
        uniforms: { uHaze: this.haze, uNight: nightUniforms.uNight },
      }),
      towers.length,
    );
    const matrix = new Matrix4();
    towers.forEach((entry, index) => {
      matrix.makeScale(entry.width, entry.height, entry.depth).setPosition(entry.x, 0, entry.z);
      this.walls.setMatrixAt(index, matrix);
      tower.set([entry.width, entry.height, entry.depth, entry.seed], index * 4);
      glass[index] = entry.glass ? 1 : 0;
    });
    box.setAttribute("aTower", new InstancedBufferAttribute(tower, 4));
    box.setAttribute("aGlass", new InstancedBufferAttribute(glass, 1));
    this.walls.instanceMatrix.needsUpdate = true;
    this.walls.name = "CityTowers";
    // Instances are everywhere: the box's own bounds mean nothing.
    this.walls.frustumCulled = false;
    // After the building, which hides a good part of them.
    this.walls.renderOrder = 1;

    const { compound, cell, street, avenueZ, boulevard, reach } = DISTRICT;
    const span = reach * 2 + 900;
    const plane = new PlaneGeometry(span, span);
    plane.rotateX(-Math.PI / 2);
    this.ground = new Mesh(
      plane,
      new ShaderMaterial({
        name: "city-ground",
        vertexShader: GROUND_VERTEX,
        fragmentShader: GROUND_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uHaze: this.haze,
          uCompound: { value: new Vector4(compound.west, compound.east, compound.south, compound.north) },
          uCell: { value: cell },
          uStreet: { value: street },
          uAvenue: { value: avenueZ },
          uBoulevard: { value: boulevard },
        },
      }),
    );
    // Under the headquarters' own ground, which covers it inside the compound.
    this.ground.position.set(0, -0.09, 60);
    this.ground.name = "CityGround";
    this.ground.frustumCulled = false;
    // And the streets after the towers standing on them.
    this.ground.renderOrder = 2;

    // Warning lights on the tall roofs, and the lamps of the headquarters' own block: two
    // rows down the boulevard to the plaza, and a row round its edge.
    const lights: number[] = [];
    const lightPhases: number[] = [];
    for (const entry of towers) {
      if (entry.height <= BEACON_HEIGHT || entry.seed > BEACON_SHARE) continue;
      // On the corner of the roof towards the plaza, on the side of the avenue or away from it.
      const corner = entry.seed * 100 - Math.floor(entry.seed * 100) < 0.5 ? -1 : 1;
      lights.push(entry.x + corner * (entry.width / 2 - 0.5), entry.height + 0.9, entry.z - Math.sign(entry.z - PLAZA_Z) * (entry.depth / 2 - 0.5));
      lightPhases.push(entry.seed);
    }
    const lamp = (x: number, z: number) => {
      lights.push(x, 0.9, z);
      lightPhases.push(-1);
    };
    const block = DISTRICT.compound;
    for (let z = FORECOURT_START; z <= block.north; z += 7) {
      lamp(-DISTRICT.boulevard + 3, z);
      lamp(DISTRICT.boulevard - 3, z);
    }
    for (let x = block.west; x <= block.east; x += 12) {
      lamp(x, block.south + 4);
      if (Math.abs(x) > DISTRICT.boulevard) lamp(x, block.north - 4);
    }
    for (let z = block.south; z <= block.north; z += 12) {
      lamp(block.west + 4, z);
      lamp(block.east - 4, z);
    }
    const positions = new Float32Array(lights);
    const phases = new Float32Array(lightPhases);
    const beaconGeometry = new BufferGeometry();
    beaconGeometry.setAttribute("position", new BufferAttribute(positions, 3));
    beaconGeometry.setAttribute("aPhase", new BufferAttribute(phases, 1));
    this.beacons = new Points(
      beaconGeometry,
      new ShaderMaterial({
        name: "city-beacons",
        vertexShader: BEACON_VERTEX,
        fragmentShader: BEACON_FRAGMENT,
        uniforms: { uTime: { value: 0 }, uScale: { value: 400 }, uColour: { value: [...WARNING] } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.beacons.name = "CityBeacons";
    this.beacons.frustumCulled = false;

    this.root.add(this.ground, this.walls, this.beacons);
  }

  /** @param time seconds of the night (night.ts)
   *  @param viewportHeight in drawing-buffer pixels, for the size of the warning lights */
  update(time: number, viewportHeight: number): void {
    this.ground.material.uniforms.uTime!.value = time;
    this.beacons.material.uniforms.uTime!.value = time;
    this.beacons.material.uniforms.uScale!.value = viewportHeight * 0.9;
  }

  dispose(): void {
    this.walls.geometry.dispose();
    this.walls.material.dispose();
    this.walls.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.beacons.geometry.dispose();
    this.beacons.material.dispose();
    // The root stays where React put it: in development every effect is unmounted and mounted
    // again once, and an object that took itself out of the scene would not come back.
  }
}
