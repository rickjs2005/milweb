import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  FrontSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SrcColorFactor,
  Vector2,
  Vector3,
  ZeroFactor,
  type Object3D,
  type WebGLRenderer,
} from "three";
import { drawer } from "@/game/staff/brain";
import type { Span, TankFrame } from "./frame";
import { CAUSTIC_CEILING } from "./caustics";
import { LIGHT, OPTICS, TOPS, type Optics } from "./optics";
import type { Reef } from "./reef";

/**
 * Everything of the tank that is not the reef or its fish: the glass, the water as a body, its
 * surface, what floats in it, the light over it and the light it throws.
 *
 * The order things are drawn in is the order light comes to the eye in, back to front:
 *   5   the cool light on the floor round the stand
 *   10  the water, as a body: what lies behind the tank, through it, loses its red (multiplied)
 *   11  ... and takes on the water's own lit blue (added)
 *   12  the specks that drift in it and the fine bubbles from the nozzle
 *   13  shafts of light from the surface down: thin bands the ripples' light plays in, cut off
 *       under the rock
 *   14  the surface: the room and the lamp mirrored in its ripples from above; from below, the
 *       water mirrored in it beyond the angle where nothing gets out
 *   20  the glass's faces: the room mirrored in them, the more the more glancing the look
 *   21  the glass's polished edges, pale green, the top ones lit by the lamp
 * The reef and the fish, being solid, are drawn before all of these.
 */

const ENV = /* glsl */ `
uniform samplerCube uEnv;
uniform float uEnvLod;
uniform float uEnvOn;
vec3 envAt( vec3 direction, float roughness ) {
	if ( uEnvOn < 0.5 ) return uAmbient * 0.25;
	return textureLod( uEnv, direction, roughness * uEnvLod ).rgb;
}
`;

const WORLD_VERTEX = /* glsl */ `
varying vec3 vTrue;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
	vec4 world = modelMatrix * vec4( position, 1.0 );
	vTrue = world.xyz;
	vNormal = normalize( mat3( modelMatrix ) * normal );
	vUv = uv;
	gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** The faces of glass: nothing of their own but what they mirror (Fresnel, both faces of the pane). */
const GLASS_FRAGMENT = /* glsl */ `
${OPTICS}
${ENV}
varying vec3 vTrue;
varying vec3 vNormal;
void main() {
	vec3 n = normalize( vNormal );
	vec3 view = normalize( cameraPosition - vTrue );
	float cosI = clamp( dot( n, view ), 0.0, 1.0 );
	float fresnel = min( 1.0, ( 0.04 + 0.96 * pow( 1.0 - cosI, 5.0 ) ) * 1.7 );
	vec3 mirrored = envAt( reflect( - view, n ), 0.03 );
	gl_FragColor = vec4( mirrored * fresnel, fresnel * 0.9 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** A polished edge of the glass: pale green, the top ones lit by the lamp over them. */
const EDGE_FRAGMENT = /* glsl */ `
${OPTICS}
${ENV}
varying vec3 vTrue;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
	vec3 n = normalize( vNormal );
	vec3 view = normalize( cameraPosition - vTrue );
	vec3 tint = vec3( 0.55, 0.82, 0.76 );
	float lit = vUv.y;
	vec3 colour = tint * ( 0.08 + uLight * 0.16 * lit ) + envAt( reflect( - view, n ), 0.08 ) * 0.35;
	gl_FragColor = vec4( colour, 0.78 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** The water as a body, drawn on its far faces: what it lets through of what is behind (multiplied in). */
const VOLUME_KEEP = /* glsl */ `
${OPTICS}
varying vec3 vTrue;
void main() {
	float path = waterPath( vTrue );
	gl_FragColor = vec4( exp( - uAbsorb * path ) * exp( - uHaze * path ) * uBeyond, 1.0 );
	#include <colorspace_fragment>
}
`;

/** ... and the blue it adds of its own, brighter nearer the surface, where the light comes in. */
const VOLUME_GLOW = /* glsl */ `
${OPTICS}
varying vec3 vTrue;
void main() {
	float path = waterPath( vTrue );
	float veil = 1.0 - exp( - uHaze * path );
	// The far glass gives back a little of the lit water in front of it, where there is water to light it.
	float mirrored = ( 1.0 - uBeyond ) * 0.3 * smoothstep( 0.0, 0.25, path );
	gl_FragColor = vec4( uScatter * ( veil + mirrored ) * waterGlow( vTrue ), 1.0 );
	#include <colorspace_fragment>
}
`;

const SURFACE_FRAGMENT = /* glsl */ `
${OPTICS}
${LIGHT}
${ENV}
uniform float uLampY;
uniform vec3 uLampColour;
uniform float uFlowEnd;
varying vec3 vTrue;

// The surface's slope: the ripples the light comes down through (the same that throw it on the
// reef), on a slow swell of the cloud texture, and the chop the nozzles make at the far end.
vec3 ripples( vec2 xz ) {
	float e = 1.5 / 256.0;
	vec2 a = xz * 2.6 + vec2( 0.031, 0.022 ) * uTime;
	vec2 swell = vec2(
		texture2D( uMaps, a + vec2( e, 0.0 ) ).g - texture2D( uMaps, a - vec2( e, 0.0 ) ).g,
		texture2D( uMaps, a + vec2( 0.0, e ) ).g - texture2D( uMaps, a - vec2( 0.0, e ) ).g
	);
	float chop = 1.0 + 2.2 * smoothstep( 0.45, 0.0, abs( xz.y - uFlowEnd ) );
	vec2 slope = ( surfaceSlope( xz ) + 1.4 * swell ) * chop;
	slope += 0.025 * chop * vec2( sin( xz.x * 41.0 + uTime * 2.3 ), cos( xz.y * 37.0 - uTime * 1.9 ) );
	return normalize( vec3( - slope.x, 1.0, - slope.y ) );
}

// The lamp, mirrored: where a ray from the surface going up meets its lit face.
vec3 lamp( vec3 p, vec3 ray ) {
	if ( ray.y <= 0.0 ) return vec3( 0.0 );
	vec3 hit = p + ray * ( ( uLampY - p.y ) / ray.y );
	vec2 off = abs( hit.xz - uLampAt ) - uLampHalf;
	float inside = 1.0 - smoothstep( -0.004, 0.006, max( off.x, off.y ) );
	return uLampColour * inside;
}

void main() {
	vec3 n = ripples( vTrue.xz );
	vec3 view = normalize( cameraPosition - vTrue );
	if ( gl_FrontFacing ) {
		// From above: the room and the lamp in the ripples, the more the more glancing the look.
		float cosI = clamp( dot( n, view ), 0.0, 1.0 );
		float fresnel = 0.02 + 0.98 * pow( 1.0 - cosI, 5.0 );
		vec3 ray = reflect( - view, n );
		vec3 colour = ( envAt( ray, 0.02 ) + lamp( vTrue, ray ) ) * fresnel;
		gl_FragColor = vec4( colour, fresnel * 0.95 );
	} else {
		// From below, through the glass: past about 49 degrees the water mirrors itself (total
		// internal reflection), brighter where the caustics play; inside that, the lamp.
		vec3 down = vec3( n.x, - n.y, n.z );
		float cosI = abs( dot( down, view ) );
		float window = smoothstep( 0.6, 0.72, cosI );
		// The mirror shows the lit water back, and its ripples catch the lamp in streaks.
		float glint = pow( max( 0.0, 1.0 - abs( n.x * 7.0 + n.z * 5.0 ) ), 6.0 );
		vec3 mirror = uScatter * 1.4 + uLight * ( 0.025 + 0.1 * glint ) * ( 0.5 + 0.3 * caustic( vTrue ) );
		vec3 sky = uLight * 0.3;
		vec3 colour = throughWater( mix( mirror, sky, window ), vTrue );
		gl_FragColor = vec4( colour * 0.75, 0.6 );
	}
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

const SPECKS_VERTEX = /* glsl */ `
${OPTICS}
attribute vec4 aSeed;
uniform vec3 uSpan;
uniform float uBuffer;
varying vec3 vTrue;
varying vec3 vReef;
varying float vBright;
void main() {
	vec3 p = position;
	float t = uTime;
	// Carried by the current towards the near end, and wandering.
	p.z -= t * ( 0.006 + 0.012 * aSeed.x );
	p.x += sin( t * 0.21 + aSeed.y * 6.28 ) * 0.02;
	p.y += sin( t * 0.17 + aSeed.z * 6.28 ) * 0.015;
	p.x = mod( p.x + uSpan.x * 0.5, uSpan.x ) - uSpan.x * 0.5;
	p.y = 0.07 + mod( p.y - 0.07, uSpan.y - 0.09 );
	p.z = mod( p.z + uSpan.z * 0.5, uSpan.z ) - uSpan.z * 0.5;
	vReef = p;
	vec4 world = modelMatrix * vec4( p, 1.0 );
	vTrue = world.xyz;
	vec4 seen = viewMatrix * vec4( apparent( world.xyz ), 1.0 );
	gl_Position = projectionMatrix * seen;
	gl_PointSize = clamp( uBuffer * projectionMatrix[ 1 ][ 1 ] * 0.5 * ( 0.0011 + 0.0011 * aSeed.w ) / max( - seen.z, 0.05 ), 1.0, 5.0 );
	vBright = 0.3 + 0.7 * aSeed.x;
}
`;

const SPECKS_FRAGMENT = /* glsl */ `
${OPTICS}
${LIGHT}
${TOPS}
varying vec3 vTrue;
varying vec3 vReef;
varying float vBright;
void main() {
	float d = length( gl_PointCoord - 0.5 );
	float soft = smoothstep( 0.5, 0.1, d );
	float depth = clamp( uBoxMax.y - vTrue.y, 0.0, 1.0 );
	// A speck catches the light as it drifts through a streak of it, and goes dark under a ledge.
	float caught = 0.3 + 0.9 * litFromAbove( vReef ) * caustic( vTrue );
	vec3 colour = uLight * exp( - uAbsorb * depth ) * 0.07 * vBright * caught * exp( - uAbsorb * waterPath( vTrue ) );
	gl_FragColor = vec4( colour * soft, 1.0 );
	#include <colorspace_fragment>
}
`;

const BUBBLES_VERTEX = /* glsl */ `
${OPTICS}
attribute vec4 aSeed;
uniform vec3 uFrom;
uniform vec3 uFlow;
uniform float uBuffer;
uniform float uDepth;
varying vec3 vTrue;
varying float vAlive;
void main() {
	// Each bubble is born at the nozzle on its own cycle, is carried out with the water and
	// rises; they come in bursts, as air does when it gets into a return pump.
	float period = 5.0 + aSeed.x * 5.0;
	float age = mod( uTime + aSeed.y * period, period );
	float life = 2.6 + aSeed.z * 1.6;
	float burst = smoothstep( 0.55, 0.8, sin( uTime * 0.13 + aSeed.w * 0.9 ) );
	vec3 spread = vec3( aSeed.z - 0.5, aSeed.w - 0.5, aSeed.x - 0.5 ) * 0.5;
	vec3 p = uFrom + normalize( uFlow + spread ) * ( 0.22 * age ) * exp( - age * 0.35 );
	p.y += 0.018 * age * age;
	p.x += sin( age * 7.0 + aSeed.y * 9.0 ) * 0.004;
	p.y = min( p.y, uDepth - 0.004 );
	vAlive = step( age, life ) * burst * ( 1.0 - smoothstep( life * 0.7, life, age ) );
	vec4 world = modelMatrix * vec4( p, 1.0 );
	vTrue = world.xyz;
	vec4 seen = viewMatrix * vec4( apparent( world.xyz ), 1.0 );
	gl_Position = projectionMatrix * seen;
	gl_PointSize = vAlive > 0.0 ? clamp( uBuffer * projectionMatrix[ 1 ][ 1 ] * 0.5 * ( 0.0016 + 0.0016 * aSeed.w ) / max( - seen.z, 0.05 ), 1.0, 6.0 ) : 0.0;
}
`;

const BUBBLES_FRAGMENT = /* glsl */ `
${OPTICS}
varying vec3 vTrue;
varying float vAlive;
void main() {
	vec2 c = gl_PointCoord - 0.5;
	float d = length( c );
	// A bubble is a bright rim and a highlight, clear in the middle.
	float rim = smoothstep( 0.5, 0.38, d ) * smoothstep( 0.18, 0.36, d );
	float spark = smoothstep( 0.14, 0.0, length( c - vec2( -0.13, -0.13 ) ) );
	vec3 colour = ( uLight * 0.22 * rim + vec3( 1.2 ) * spark ) * vAlive * exp( - uAbsorb * waterPath( vTrue ) );
	gl_FragColor = vec4( colour, 1.0 );
	#include <colorspace_fragment>
}
`;

const SHAFT_VERTEX = /* glsl */ `
${OPTICS}
attribute vec4 aShaft;
attribute vec2 aCorner;
uniform float uDepth;
varying vec3 vTrue;
varying vec3 vReef;
varying vec2 vCorner;
varying float vSeed;
void main() {
	// A thin band of light hanging from the surface down, fanning out a little from under the
	// lamp (a bar over the middle), turned to the camera about its own axis, swaying with the
	// ripples. Worked out in the reef's frame.
	float sway = sin( uTime * 0.23 + aShaft.w * 6.0 ) * 0.02;
	vec3 top = vec3( aShaft.x + sway, uDepth, aShaft.y );
	vec3 axis = normalize( vec3( aShaft.x * 0.8 + sway, -1.0, -0.05 ) );
	vec3 eye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;
	vec3 across = normalize( cross( axis, eye - top ) );
	vec3 local = top + axis * ( aCorner.y * uDepth / -axis.y ) + across * aCorner.x * aShaft.z * ( 1.0 + 0.8 * aCorner.y );
	vReef = local;
	vec4 world = modelMatrix * vec4( local, 1.0 );
	vTrue = world.xyz;
	vCorner = aCorner;
	vSeed = aShaft.w;
	gl_Position = projectionMatrix * viewMatrix * vec4( apparent( world.xyz ), 1.0 );
}
`;

const SHAFT_FRAGMENT = /* glsl */ `
${OPTICS}
${LIGHT}
${TOPS}
uniform float uShaft;
varying vec3 vTrue;
varying vec3 vReef;
varying vec2 vCorner;
varying float vSeed;
void main() {
	float across = 1.0 - abs( vCorner.x );
	across *= across;
	// The light the ripples gather hangs in the water as streaks: where the band crosses the
	// lines of the deep net it lights up, between them it is all but gone, and they move as the
	// surface does. Under a ledge, none of it.
	float net = texture2D( uCaustics, vTrue.xz * uCausticTile, 1.5 ).g * ${CAUSTIC_CEILING.toFixed(1)};
	float streak = uCausticOn > 0.5 ? 0.15 + 0.85 * smoothstep( 0.5, 2.4, net ) : 0.4;
	float open = litFromAbove( vReef );
	// Strongest just under the surface, gone well before the sand; each band at its own strength.
	float fade = smoothstep( 0.0, 0.04, vCorner.y ) * exp( - vCorner.y * ( 1.8 + 1.8 * fract( vSeed * 7.3 ) ) ) * ( 0.4 + vSeed );
	// What it loses on its way down from the surface, and on its way out to the camera.
	vec3 kept = exp( - uAbsorb * ( clamp( uBoxMax.y - vTrue.y, 0.0, 1.0 ) + waterPath( vTrue ) ) );
	gl_FragColor = vec4( uLight * uShaft * across * fade * open * streak * kept, 1.0 );
	#include <colorspace_fragment>
}
`;

const SPILL_FRAGMENT = /* glsl */ `
${OPTICS}
${LIGHT}
uniform vec2 uCentre;
uniform vec2 uHalf;
uniform vec3 uSpill;
varying vec3 vTrue;
void main() {
	vec2 out_ = max( abs( vTrue.xz - uCentre ) - uHalf, 0.0 );
	float distance_ = length( out_ );
	// Nothing under the stand (its own shadow is in the bake), and from its edge outwards a cool
	// light that fades, moving as light through water does.
	float fall = exp( - distance_ * 2.4 ) * ( 1.0 - exp( - distance_ * 14.0 ) );
	float play = 0.7 + 0.18 * caustic( vec3( vTrue.x * 0.55, 0.0, vTrue.z * 0.55 ) );
	gl_FragColor = vec4( uSpill * fall * play, 1.0 );
	#include <colorspace_fragment>
}
`;

const LAMP_FRAGMENT = /* glsl */ `
uniform float uClusters;
varying vec2 vUv;
void main() {
	// The underside of a reef lamp: a row of clusters, each a grid of LEDs, white and royal blue.
	float x = vUv.x * uClusters;
	float cell = fract( x );
	float inCluster = step( 0.18, cell ) * step( cell, 0.82 ) * step( 0.16, vUv.y ) * step( vUv.y, 0.84 );
	vec2 grid = vec2( ( cell - 0.18 ) / 0.64 * 4.0, ( vUv.y - 0.16 ) / 0.68 * 3.0 );
	vec2 dot_ = fract( grid ) - 0.5;
	float led = smoothstep( 0.32, 0.18, length( dot_ ) ) * inCluster;
	float blue = mod( floor( grid.x ) + floor( grid.y ), 2.0 );
	vec3 colour = mix( vec3( 3.2, 3.4, 3.8 ), vec3( 0.5, 0.9, 5.5 ), blue );
	vec3 lens = vec3( 0.05, 0.07, 0.12 ) * inCluster;
	gl_FragColor = vec4( vec3( 0.012 ) + lens + colour * led, 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** Every program of this file, by name: tests read their sources (a uniform declared twice does not compile). */
export const WATER_SHADERS: Readonly<Record<string, string>> = {
  glass: WORLD_VERTEX + GLASS_FRAGMENT,
  edge: EDGE_FRAGMENT,
  keep: VOLUME_KEEP,
  glow: VOLUME_GLOW,
  surface: SURFACE_FRAGMENT,
  specksVertex: SPECKS_VERTEX,
  specksFragment: SPECKS_FRAGMENT,
  bubblesVertex: BUBBLES_VERTEX,
  bubblesFragment: BUBBLES_FRAGMENT,
  shaftVertex: SHAFT_VERTEX,
  shaftFragment: SHAFT_FRAGMENT,
  spill: SPILL_FRAGMENT,
  lamp: LAMP_FRAGMENT,
};

/** Four quads, as a mesh: the outer faces of a box of glass, its top left open. */
function panes(span: Span): BufferGeometry {
  const { x0, x1, y0, y1, z0, z1 } = span;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const face = (corners: [number, number, number][], n: [number, number, number]) => {
    const base = positions.length / 3;
    for (const corner of corners) {
      positions.push(...corner);
      normals.push(...n);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0]);
  face([[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]], [-1, 0, 0]);
  face([[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]], [0, 0, 1]);
  face([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], [0, 0, -1]);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * The polished edges of the panes, as thin strips: along the top of all four (seen from above,
 * lit by the lamp), up the four corners of the two end faces (where the long panes' edges show),
 * and along the foot of all four (the bottom pane's edge). uv.y says how much of the lamp's
 * light an edge catches.
 */
function edges(span: Span, pane: number): BufferGeometry {
  const { x0, x1, y0, y1, z0, z1 } = span;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const strip = (corners: [number, number, number][], n: [number, number, number], lit: number) => {
    const base = positions.length / 3;
    for (const corner of corners) {
      positions.push(...corner);
      normals.push(...n);
      uvs.push(0, lit);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const up = y1 + 0.0005;
  // The tops of the panes: a ring of glass edge round the open top.
  strip([[x0, up, z0], [x0, up, z1], [x0 + pane, up, z1], [x0 + pane, up, z0]], [0, 1, 0], 1);
  strip([[x1 - pane, up, z0], [x1 - pane, up, z1], [x1, up, z1], [x1, up, z0]], [0, 1, 0], 1);
  strip([[x0 + pane, up, z1 - pane], [x0 + pane, up, z1], [x1 - pane, up, z1], [x1 - pane, up, z1 - pane]], [0, 1, 0], 1);
  strip([[x0 + pane, up, z0], [x0 + pane, up, z0 + pane], [x1 - pane, up, z0 + pane], [x1 - pane, up, z0]], [0, 1, 0], 1);
  // The corners of the end faces: the long panes' edges, a hair proud of the end panes.
  for (const [z, nz] of [[z1 + 0.0005, 1], [z0 - 0.0005, -1]] as const) {
    strip([[x0, y0, z], [x0, y1, z], [x0 + pane, y1, z], [x0 + pane, y0, z]], [0, 0, nz], 0.25);
    strip([[x1 - pane, y0, z], [x1 - pane, y1, z], [x1, y1, z], [x1, y0, z]], [0, 0, nz], 0.25);
  }
  // The foot: the bottom pane's edge, all round.
  const foot = y0 + pane;
  for (const [x, nx] of [[x1 + 0.0005, 1], [x0 - 0.0005, -1]] as const) strip([[x, y0, z0], [x, foot, z0], [x, foot, z1], [x, y0, z1]], [nx, 0, 0], 0.1);
  for (const [z, nz] of [[z1 + 0.0007, 1], [z0 - 0.0007, -1]] as const) strip([[x0, y0, z], [x0, foot, z], [x1, foot, z], [x1, y0, z]], [0, 0, nz], 0.1);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

const PREMULTIPLIED = { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

/** How many specks drift in the water at the highest quality, and how many bubbles one burst has. */
export const SPECKS = 260;
const BUBBLES = 48;
/** How many shafts of light stand in the water at the highest quality (fewer below it: see `Aquarium.setTier`). */
export const SHAFTS = 18;

export class Water {
  /** Everything here that is set in the world. */
  readonly world = new Group();
  /** Everything here that is set in the reef's frame (it goes in the reef's group). */
  readonly inside = new Group();
  /** What the floor's mirror leaves out: specks, bubbles, shafts and the light on the floor are too fine (or flat) for it. */
  readonly unmirrored: Object3D[];
  readonly specks: Points<BufferGeometry, ShaderMaterial>;
  readonly bubbles: Points<BufferGeometry, ShaderMaterial>;
  readonly shafts: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly owned: { dispose(): void }[] = [];
  private readonly buffer = new Vector2();

  constructor(frame: TankFrame, optics: Optics, reef: Reef) {
    this.world.name = "AquariumWater";
    this.inside.name = "AquariumInside";
    const { glass, water } = frame;
    const shader = (fragment: string, extra: Record<string, { value: unknown }> = {}, vertex = WORLD_VERTEX) =>
      this.own(new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...optics.uniforms, ...extra }, depthWrite: false, transparent: true }));

    // The water as a body: its far faces, multiplied in, then added.
    const box = this.own(new BoxGeometry(water.x1 - water.x0, water.y1 - water.y0, water.z1 - water.z0));
    const keep = shader(VOLUME_KEEP);
    Object.assign(keep, { side: BackSide, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor, toneMapped: false });
    const glow = shader(VOLUME_GLOW);
    Object.assign(glow, { side: BackSide, blending: AdditiveBlending, toneMapped: false });
    const middle = new Vector3((water.x0 + water.x1) / 2, (water.y0 + water.y1) / 2, (water.z0 + water.z1) / 2);
    for (const [material, order, name] of [[keep, 10, "Water:keep"], [glow, 11, "Water:glow"]] as const) {
      const body = new Mesh(box, material);
      body.name = name;
      body.position.copy(middle);
      body.renderOrder = order;
      this.world.add(body);
    }

    // The surface.
    const surface = new Mesh(
      this.own(new PlaneGeometry(water.x1 - water.x0, water.z1 - water.z0).rotateX(-Math.PI / 2)),
      shader(SURFACE_FRAGMENT, {
        // The lamp's lit face (where it is on the plan, and its size, are the optics' uLampAt and uLampHalf).
        uLampY: { value: frame.light.y - frame.light.thickness / 2 },
        uLampColour: { value: new Color().setRGB(2.4, 2.8, 3.6) },
        // Where along the world's z (or x) the nozzles are: the water is rougher there.
        uFlowEnd: { value: frame.alongX ? water.x1 : water.z1 },
      }),
    );
    Object.assign(surface.material, { side: DoubleSide, ...PREMULTIPLIED });
    surface.position.set(middle.x, water.y1, middle.z);
    surface.renderOrder = 14;
    surface.name = "Water:surface";
    this.world.add(surface);

    // The glass and its edges.
    const panesMesh = new Mesh(this.own(panes(glass)), shader(GLASS_FRAGMENT));
    Object.assign(panesMesh.material, { side: FrontSide, ...PREMULTIPLIED });
    panesMesh.renderOrder = 20;
    panesMesh.name = "Glass";
    const edgeMesh = new Mesh(this.own(edges(glass, frame.pane)), shader(EDGE_FRAGMENT));
    edgeMesh.renderOrder = 21;
    edgeMesh.name = "Glass:edges";
    this.world.add(panesMesh, edgeMesh);

    // The mat the glass stands on: a black line between stone and glass.
    const mat = new Mesh(this.own(new BoxGeometry(glass.x1 - glass.x0, frame.glass.y0 - frame.standTop, glass.z1 - glass.z0)), this.own(new MeshBasicMaterial({ color: 0x050506 })));
    mat.position.set(middle.x, (frame.standTop + glass.y0) / 2, middle.z);
    mat.name = "Glass:mat";
    this.world.add(mat);

    // The lamp: a slim bar of dark metal on two cables, its underside a row of LED clusters.
    const { light } = frame;
    const [lx, lz] = frame.alongX ? [light.length, light.width] : [light.width, light.length];
    const housing = new Mesh(
      this.own(new BoxGeometry(lx, light.thickness, lz)),
      this.own(new MeshStandardMaterial({ color: 0x141518, metalness: 0.75, roughness: 0.34, envMapIntensity: 1.1 })),
    );
    housing.position.set(light.x, light.y, light.z);
    housing.name = "Lamp";
    const emitter = new Mesh(
      this.own(new PlaneGeometry(1, 1)),
      this.own(new ShaderMaterial({ vertexShader: WORLD_VERTEX, fragmentShader: LAMP_FRAGMENT, uniforms: { uClusters: { value: Math.round(light.length / 0.24) } } })),
    );
    emitter.geometry.rotateX(Math.PI / 2);
    emitter.scale.set(frame.alongX ? (light.length - 0.03) : (light.width - 0.02), 1, frame.alongX ? (light.width - 0.02) : (light.length - 0.03));
    // The plane's uv runs along its length whichever way the bar lies.
    if (!frame.alongX) {
      const uv = emitter.geometry.getAttribute("uv");
      for (let k = 0; k < uv.count; k += 1) uv.setXY(k, uv.getY(k), uv.getX(k));
    }
    emitter.position.set(light.x, light.y - light.thickness / 2 - 0.0008, light.z);
    emitter.name = "Lamp:leds";
    const cables: number[] = [];
    for (const end of [-1, 1]) {
      const along = end * (light.length / 2 - 0.12);
      const [cx, cz] = frame.alongX ? [light.x + along, light.z] : [light.x, light.z + along];
      cables.push(cx, light.y + light.thickness / 2, cz, cx, frame.ceiling - 0.002, cz);
    }
    const wires = new LineSegments(
      this.own(new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(cables), 3))),
      this.own(new LineBasicMaterial({ color: 0x6f747a, transparent: true, opacity: 0.55 })),
    );
    wires.name = "Lamp:cables";
    this.world.add(housing, emitter, wires);

    // The cool light the tank throws on the floor round its stand.
    const spillSize = new Vector2(glass.x1 - glass.x0 + 3.2, glass.z1 - glass.z0 + 3.2);
    const spill = new Mesh(
      this.own(new PlaneGeometry(spillSize.x, spillSize.y).rotateX(-Math.PI / 2)),
      shader(SPILL_FRAGMENT, {
        uCentre: { value: new Vector2(middle.x, middle.z) },
        uHalf: { value: new Vector2((glass.x1 - glass.x0) / 2, (glass.z1 - glass.z0) / 2) },
        uSpill: { value: new Color().setRGB(0.018, 0.05, 0.085) },
      }),
    );
    Object.assign(spill.material, { blending: AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    spill.position.set(middle.x, frame.floor + 0.003, middle.z);
    spill.renderOrder = 5;
    spill.name = "Aquarium:spill";
    this.world.add(spill);

    // What floats in the water, in the reef's frame.
    const random = drawer(909);
    const span = new Vector3(frame.width, frame.depth, frame.length);
    const seeds = (count: number) => {
      const values = new Float32Array(count * 4);
      for (let k = 0; k < values.length; k += 1) values[k] = random();
      return values;
    };
    const speckPositions = new Float32Array(SPECKS * 3);
    for (let k = 0; k < SPECKS; k += 1) {
      speckPositions.set([(random() - 0.5) * span.x, 0.07 + random() * (span.y - 0.09), (random() - 0.5) * span.z], k * 3);
    }
    const speckGeometry = this.own(new BufferGeometry());
    speckGeometry.setAttribute("position", new BufferAttribute(speckPositions, 3));
    speckGeometry.setAttribute("aSeed", new BufferAttribute(seeds(SPECKS), 4));
    const bufferUniform = { value: 800 };
    this.specks = new Points(speckGeometry, shader(SPECKS_FRAGMENT, { uSpan: { value: span }, uBuffer: bufferUniform }, SPECKS_VERTEX));
    Object.assign(this.specks.material, { blending: AdditiveBlending, toneMapped: false });
    this.specks.renderOrder = 12;
    this.specks.frustumCulled = false;
    this.specks.name = "Water:specks";

    const bubbleGeometry = this.own(new BufferGeometry());
    bubbleGeometry.setAttribute("position", new BufferAttribute(new Float32Array(BUBBLES * 3), 3));
    bubbleGeometry.setAttribute("aSeed", new BufferAttribute(seeds(BUBBLES), 4));
    this.bubbles = new Points(
      bubbleGeometry,
      shader(BUBBLES_FRAGMENT, { uFrom: { value: reef.nozzle.p.clone() }, uFlow: { value: reef.nozzle.d.clone() }, uBuffer: bufferUniform, uDepth: { value: frame.depth } }, BUBBLES_VERTEX),
    );
    Object.assign(this.bubbles.material, { blending: AdditiveBlending, toneMapped: false });
    this.bubbles.renderOrder = 12;
    this.bubbles.frustumCulled = false;
    this.bubbles.name = "Water:bubbles";

    // Shafts of light: thin bands standing in the open water, ordered so that any first few of
    // them are spread along the tank (a lower quality draws fewer).
    const shaftPositions: number[] = [];
    const shaftData: number[] = [];
    const corners: number[] = [];
    const shaftIndex: number[] = [];
    for (let k = 0; k < SHAFTS; k += 1) {
      const x = (random() - 0.5) * (span.x - 0.14);
      const z = (((k * 0.6180339887 + 0.21) % 1) - 0.5) * (span.z - 0.2);
      const width = 0.014 + random() * 0.04;
      const seed = random();
      const base = shaftPositions.length / 3;
      for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
        shaftPositions.push(x, span.y, z);
        shaftData.push(x, z, width, seed);
        corners.push(u, v);
      }
      shaftIndex.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const shaftGeometry = this.own(new BufferGeometry());
    shaftGeometry.setAttribute("position", new BufferAttribute(new Float32Array(shaftPositions), 3));
    shaftGeometry.setAttribute("aShaft", new BufferAttribute(new Float32Array(shaftData), 4));
    shaftGeometry.setAttribute("aCorner", new BufferAttribute(new Float32Array(corners), 2));
    shaftGeometry.setIndex(shaftIndex);
    this.shafts = new Mesh(shaftGeometry, shader(SHAFT_FRAGMENT, { uDepth: { value: frame.depth }, uShaft: { value: 0.07 } }, SHAFT_VERTEX));
    Object.assign(this.shafts.material, { blending: AdditiveBlending, toneMapped: false, side: DoubleSide });
    this.shafts.renderOrder = 13;
    this.shafts.frustumCulled = false;
    this.shafts.name = "Water:shafts";

    this.inside.add(this.specks, this.bubbles, this.shafts);
    this.unmirrored = [this.specks, this.bubbles, this.shafts, spill];
    // The points are sized in pixels of the picture they are drawn into.
    this.specks.onBeforeRender = (renderer: WebGLRenderer) => {
      renderer.getDrawingBufferSize(this.buffer);
      bufferUniform.value = this.buffer.y;
    };
  }

  private own<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  dispose(): void {
    for (const thing of this.owned) thing.dispose();
  }
}
