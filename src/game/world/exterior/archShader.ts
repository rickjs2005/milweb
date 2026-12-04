import { ShaderChunk } from "three";
import { LOBBY_FACE_REACH } from "@/game/world/layout";
import type { SurfaceName } from "./contract";

/**
 * Shader patch for every lightmapped surface. On top of MeshStandardMaterial it
 *
 *  1. draws each material's construction pattern in world space — formwork panels and tie
 *     holes on concrete, slab joints on stone, brushing on steel — with per-panel variation,
 *     so nothing tiles and nothing is downloaded;
 *  2. takes diffuse light from the baked lightmap only: the environment map would add a
 *     second, unoccluded copy of it, and the scene's real-time lights exist for characters —
 *     on these surfaces they are compiled out, not merely ignored;
 *  3. keeps the environment for reflections, replaced on the plaza by a mirror pass;
 *  4. on the building, takes those reflections from one of two probes, fragment by fragment:
 *     what is inside the lobby reflects the lobby, everything else the plaza. Nothing is ever
 *     switched, so there is no moment at the door when the floor changes what it shows.
 *
 * The glass and the metal of its frames are not lightmapped and keep three's shader, but they
 * take the fourth point too (patchBoundaryShader): they stand in the wall between the two, and
 * each of their faces reflects the side it looks at.
 *
 * The patch is string surgery on three's own chunks. Every anchor is asserted, and
 * tests/unit/arch-shader.test.ts runs the patch against the installed three, so an upgrade
 * that moves an anchor fails in CI instead of on screen.
 */

export interface PatchableShader {
  vertexShader: string;
  fragmentShader: string;
  uniforms: Record<string, { value: unknown }>;
}

export const SURFACE_KIND: Record<SurfaceName, number> = {
  concrete: 0,
  blackstone: 1,
  paving: 2,
  terrace: 3,
  steel: 4,
  plaster: 5,
  asphalt: 6,
  water: 7,
  rug: 8,
};

const VERTEX_PARS = /* glsl */ `
varying vec3 vArchPos;
varying vec3 vArchNormal;
`;

const VERTEX_MAIN = /* glsl */ `
vArchPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
vArchNormal = normalize( mat3( modelMatrix ) * objectNormal );
`;

/**
 * The lobby as a shader knows it: its probe, its box, the porch cut out of the box, and the
 * question "is this fragment in it?", asked at the point `at` (a GLSL expression).
 */
const lobbyPars = (at: string) => /* glsl */ `
uniform samplerCube tArchLobbyEnv;
uniform float uArchLobbyMix;
uniform vec3 uArchLobbyMin;
uniform vec3 uArchLobbyMax;
uniform vec3 uArchPorchMin;
uniform vec3 uArchPorchMax;
uniform vec3 uArchLobbyProbe;

bool archInBox( vec3 p, vec3 lo, vec3 hi ) {
	return all( greaterThanEqual( p, lo ) ) && all( lessThanEqual( p, hi ) );
}

// In the lobby, and not in the porch that stands inside it, open to the plaza.
bool archInLobby() {
	vec3 at = ${at};
	return uArchLobbyMix > 0.5
		&& archInBox( at, uArchLobbyMin, uArchLobbyMax )
		&& ! archInBox( at, uArchPorchMin, uArchPorchMax );
}

// A probe is a picture taken from one point. For a room that is a box, the direction to look
// that picture up in is not the reflected ray's own: it is the direction from where the probe
// stood to where that ray meets the room's walls. With it, the floor shows the lit wall where
// the lit wall is.
vec3 archLobbyDirection( vec3 ray ) {
	vec3 safe = mix( vec3( 1e-4 ), ray, step( vec3( 1e-4 ), abs( ray ) ) );
	vec3 reach = ( mix( uArchLobbyMin, uArchLobbyMax, step( 0.0, safe ) ) - vArchPos ) / safe;
	float t = max( min( reach.x, min( reach.y, reach.z ) ), 0.0 );
	return vArchPos + safe * t - uArchLobbyProbe;
}
`;

/**
 * Glass, and the frame it sits in, stand in the wall between the lobby and the plaza: neither
 * in nor out. Each of their faces belongs to the side it looks at, so the question is asked a
 * little way in front of the face, towards whoever is looking at it. A pane then shows the
 * lobby to somebody in the lobby and the plaza to somebody on the plaza, with nothing switched.
 */
const BOUNDARY_PARS = /* glsl */ `
varying vec3 vArchPos;
varying vec3 vArchNormal;

vec3 archFront() {
	vec3 n = normalize( vArchNormal );
	return vArchPos + ( dot( n, cameraPosition - vArchPos ) < 0.0 ? - n : n ) * ${LOBBY_FACE_REACH.toFixed(3)};
}
${lobbyPars("archFront()")}
`;

const FRAGMENT_PARS = /* glsl */ `
varying vec3 vArchPos;
varying vec3 vArchNormal;
uniform float uArchAmbient;
uniform float uArchTime;
#ifdef ARCH_PLANAR
	uniform sampler2D tArchPlanar;
	uniform mat4 uArchPlanarMatrix;
	uniform float uArchPlanarMix;
#endif
// The lobby's own probe. Every lightmapped material carries this, the floors' too (their
// uArchLobbyMix stays 0): one set of programs then serves the building and its rooms.
${lobbyPars("vArchPos")}

float archHash( vec2 p ) {
	vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
	p3 += dot( p3, p3.yzx + 33.33 );
	return fract( ( p3.x + p3.y ) * p3.z );
}

float archNoise( vec2 p ) {
	vec2 i = floor( p );
	vec2 f = fract( p );
	f = f * f * ( 3.0 - 2.0 * f );
	return mix(
		mix( archHash( i ), archHash( i + vec2( 1.0, 0.0 ) ), f.x ),
		mix( archHash( i + vec2( 0.0, 1.0 ) ), archHash( i + vec2( 1.0, 1.0 ) ), f.x ),
		f.y
	);
}

// Coverage of a joint of half-width w at distance d from its centre line, box-filtered over
// the pixel footprint px: crisp up close, and the right amount of grey (not a moire) far away.
float archJoint( float d, float w, float px ) {
	px = max( px, 1e-5 );
	return min( 1.0, 2.0 * w / px ) * clamp( ( max( w, 0.5 * px ) + 0.5 * px - d ) / px, 0.0, 1.0 );
}

float archGrid( vec2 local, vec2 cell, float w, vec2 px ) {
	vec2 edge = min( local, cell - local );
	return max( archJoint( edge.x, w, px.x ), archJoint( edge.y, w, px.y ) );
}

// tone multiplies the albedo, rough is added to the material's roughness.
void archSurface( out float tone, out float rough ) {
	vec3 n = abs( vArchNormal );
	// Metres along the surface: (x, z) on floors and ceilings, (horizontal, height) on walls.
	vec2 st = n.y > 0.5 ? vArchPos.xz : ( n.x > 0.5 ? vArchPos.zy : vArchPos.xy );
	vec2 px = fwidth( st );
	float pxMax = max( px.x, px.y );

	#if ARCH_KIND == 0
		// Architectural concrete: 0.9 x 1.8 m formwork panels, six tie holes each.
		vec2 cell = vec2( 0.9, 1.8 );
		vec2 q = vec2( st.x, st.y - 0.9 ) / cell;
		vec2 id = floor( q );
		vec2 local = fract( q ) * cell;
		float joint = archGrid( local, cell, 0.004, px );
		vec2 hole = ( floor( local / vec2( 0.45, 0.6 ) ) + 0.5 ) * vec2( 0.45, 0.6 );
		float r = 0.011;
		float tie = min( 1.0, 3.0 * r * r / max( pxMax * pxMax, 1e-8 ) )
			* clamp( ( max( r, 0.5 * pxMax ) + 0.5 * pxMax - length( local - hole ) ) / max( pxMax, 1e-5 ), 0.0, 1.0 );
		float panel = archHash( id );
		float cloud = archNoise( st * 0.55 ) * 0.6 + archNoise( st * 2.3 + 17.0 ) * 0.4;
		float streak = archNoise( vec2( st.x * 3.1, st.y * 0.22 ) );
		tone = 1.0 + ( panel - 0.5 ) * 0.09 + ( cloud - 0.5 ) * 0.11 + ( streak - 0.5 ) * 0.07;
		tone *= 1.0 - 0.42 * joint - 0.46 * tie;
		rough = ( panel - 0.5 ) * 0.06 + joint * 0.1;

	#elif ARCH_KIND == 1
		// Black stone cladding: tall honed slabs, each with its own sheen. The slabs differ in
		// how they shine far more than in how dark they are: a wall of them is one stone.
		vec2 cell = vec2( 0.9, 2.7 );
		vec2 q = st / cell;
		vec2 id = floor( q );
		float joint = archGrid( fract( q ) * cell, cell, 0.002, px );
		float slab = archHash( id + 3.7 );
		float vein = archNoise( st * vec2( 0.8, 0.3 ) + slab * 40.0 );
		tone = 1.0 + ( slab - 0.5 ) * 0.14 + ( vein - 0.5 ) * 0.16;
		tone *= 1.0 - 0.5 * joint;
		rough = ( slab - 0.5 ) * 0.14 + ( vein - 0.5 ) * 0.06 + joint * 0.2;

	#elif ARCH_KIND == 2
		// Plaza pavers, long side along the approach. Damp patches make some of them mirrors.
		vec2 cell = vec2( 0.9, 1.8 );
		vec2 q = st / cell;
		vec2 id = floor( q );
		float joint = archGrid( fract( q ) * cell, cell, 0.003, px );
		float slab = archHash( id + 11.3 );
		float damp = archNoise( st * 0.11 + 5.0 ) * 0.65 + archNoise( st * 0.43 ) * 0.35;
		tone = 1.0 + ( slab - 0.5 ) * 0.10 - ( damp - 0.5 ) * 0.16;
		tone *= 1.0 - 0.55 * joint;
		rough = ( slab - 0.5 ) * 0.025 + ( damp - 0.5 ) * 0.14 + joint * 0.35;

	#elif ARCH_KIND == 3
		// Terrace, steps and every floor indoors: large honed slabs laid across the axis. Their
		// tone barely changes from one to the next (a floor that does reads as carpet tiles); the
		// fine joint and the change of sheen are what draw the paving.
		vec2 cell = vec2( 1.8, 0.9 );
		vec2 q = st / cell;
		vec2 id = floor( q );
		float joint = archGrid( fract( q ) * cell, cell, 0.0025, px );
		float slab = archHash( id + 7.9 );
		tone = 1.0 + ( slab - 0.5 ) * 0.07 + ( archNoise( st * 0.7 ) - 0.5 ) * 0.06;
		tone *= 1.0 - 0.5 * joint;
		rough = ( slab - 0.5 ) * 0.10 + joint * 0.25;

	#elif ARCH_KIND == 4
		// Steel lining of the portal: panels with a vertical brush, shadow gaps between them.
		vec2 cell = vec2( 0.9, 2.7 );
		vec2 q = vec2( st.x, st.y - 0.9 ) / cell;
		vec2 id = floor( q );
		float joint = archGrid( fract( q ) * cell, cell, 0.003, px );
		float panel = archHash( id + 23.1 );
		float brush = archNoise( vec2( st.x * 110.0, st.y * 1.7 ) );
		float brushFade = clamp( 0.006 / max( px.x, 1e-5 ), 0.0, 1.0 );
		tone = 1.0 + ( panel - 0.5 ) * 0.10 + ( brush - 0.5 ) * 0.14 * brushFade;
		tone *= 1.0 - 0.6 * joint;
		rough = ( panel - 0.5 ) * 0.08 + ( brush - 0.5 ) * 0.10 * brushFade + joint * 0.2;

	#elif ARCH_KIND == 5
		// Dark plaster ceilings.
		tone = 1.0 + ( archNoise( st * 1.3 ) - 0.5 ) * 0.06;
		rough = 0.0;

	#elif ARCH_KIND == 6
		// Asphalt beyond the plaza.
		float grain = clamp( 0.05 / max( pxMax, 1e-5 ), 0.0, 1.0 );
		tone = 1.0 + ( archNoise( st * 0.35 ) - 0.5 ) * 0.25 + ( archNoise( st * 6.0 ) - 0.5 ) * 0.10 * grain;
		rough = ( archNoise( st * 0.2 + 9.0 ) - 0.5 ) * 0.1;

	#elif ARCH_KIND == 7
		// Still water: no pattern of its own. What it shows is what it reflects.
		tone = 1.0;
		rough = 0.0;

	#elif ARCH_KIND == 8
		// A wool rug: the ribs of its weave, a finger apart and all running one way, and the
		// unevenness of a pile that has been walked on. A few metres off the ribs are finer than
		// a pixel and fade out (they would shimmer); the unevenness stays.
		float rib = 0.5 + 0.5 * sin( st.y * 523.6 );
		float ribFade = clamp( 1.5 - px.y / 0.004, 0.0, 1.0 );
		float pile = archNoise( st * 2.1 ) * 0.6 + archNoise( st * 9.0 + 4.0 ) * 0.4;
		tone = 1.0 + ( pile - 0.5 ) * 0.10 + ( rib - 0.5 ) * 0.16 * ribFade;
		rough = 0.0;

	#else
		#error ARCH_KIND names no surface
	#endif
}
`;

const FRAGMENT_SURFACE = /* glsl */ `
float archTone;
float archRough;
archSurface( archTone, archRough );
diffuseColor.rgb *= archTone;
`;

const FRAGMENT_ROUGHNESS = /* glsl */ `
roughnessFactor = clamp( roughnessFactor + archRough, 0.04, 1.0 );
`;

/**
 * three guards every direct-light loop with defined( RE_Direct ). Undefining the macros
 * right before the loops removes them at compile time; resetting the irradiance afterwards
 * drops ambient, hemisphere and probe light too. What is left is the lightmap.
 */
const FRAGMENT_NO_REALTIME_LIGHTS = /* glsl */ `
#undef RE_Direct
#undef RE_Direct_RectArea
#include <lights_fragment_begin>
#if defined( RE_IndirectDiffuse )
	irradiance = vec3( 0.0 );
#endif
`;

const ENV_DIFFUSE = "iblIrradiance += getIBLIrradiance( geometryNormal );";
const ENV_SPECULAR = "radiance += iblRadiance;";

const FRAGMENT_REFLECTION = /* glsl */ `
	#ifdef ARCH_PLANAR
		if ( vArchNormal.y > 0.5 ) {
			// The mirror pass shows, at this fragment's own projection, what the plaza reflects.
			// Rougher pavers read a blurrier mip and smear the image towards the viewer.
			vec4 archClip = uArchPlanarMatrix * vec4( vArchPos, 1.0 );
			vec2 archUv = archClip.xy / archClip.w;
			#if ARCH_KIND == 7
				// A breath of wind: two layers of slow noise push the image about by a few pixels.
				vec2 archWave = vec2(
					archNoise( vArchPos.xz * 0.8 + vec2( uArchTime * 0.21, uArchTime * 0.13 ) ),
					archNoise( vArchPos.zx * 1.3 - vec2( uArchTime * 0.17, uArchTime * 0.19 ) )
				) - 0.5;
				archUv += archWave * vec2( 0.006, 0.014 );
			#endif
			float archLod = material.roughness * 5.0;
			float archSpread = material.roughness * 0.10;
			#if ARCH_KIND == 3
				// The floor of a room. Indoors the lamps are lines far brighter than the room and
				// a few pixels thin, and the smear of one would be a ladder of nine: here each tap
				// reads a mip at least as coarse as the gap to the next.
				float archGap = archSpread * 0.25 * float( textureSize( tArchPlanar, 0 ).y );
				archLod = max( archLod, log2( max( archGap, 1.0 ) ) + 0.5 );
			#endif
			vec3 archMirror = vec3( 0.0 );
			float archTotal = 0.0;
			// Nine taps along the screen's vertical, close enough together that each one's mip
			// covers the gap to the next: a continuous smear, not a stack of ghost images.
			for ( int i = - 4; i <= 4; i ++ ) {
				float t = float( i ) / 4.0;
				float w = 1.0 - 0.75 * abs( t );
				archMirror += textureLod( tArchPlanar, archUv + vec2( 0.0, t * archSpread ), archLod + abs( t ) ).rgb * w;
				archTotal += w;
			}
			archMirror *= envMapIntensity / archTotal;
			float archKeep = uArchPlanarMix * ( 1.0 - smoothstep( 0.45, 0.75, material.roughness ) );
			iblRadiance = mix( iblRadiance, archMirror, archKeep );
		}
	#endif
	#ifdef USE_LIGHTMAP
		// A surface that receives less than open-sky ambient is enclosed: it cannot be
		// reflecting the open plaza either.
		iblRadiance *= clamp( dot( lightMapTexel.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) / uArchAmbient, 0.0, 1.0 );
	#endif
	radiance += iblRadiance;
`;

const ENV_LOOKUP = "vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );";

/** The lookup with the choice in it: the lobby's probe for a fragment of the lobby, the scene's otherwise. */
const LOBBY_OR_SCENE = /* glsl */ `
				vec4 envMapColor;
				if ( archInLobby() ) {
					envMapColor = textureLod( tArchLobbyEnv, envMapRotation * archLobbyDirection( reflectVec ), roughnessToMip( roughness ) );
				} else {
					envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
				}
`;

const FRAGMENT_LOBBY_LOOKUP = /* glsl */ `
			#if ARCH_KIND == 2 || ARCH_KIND == 6 || ARCH_KIND == 7
				// The plaza, the street and the pools are never indoors: one lookup, three's own.
				// They are also most of what is on screen outside, twice over with the mirror pass.
				vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			#else
${LOBBY_OR_SCENE}
			#endif
`;

function replaceOnce(source: string, anchor: string, replacement: string, where: string): string {
  const first = source.indexOf(anchor);
  if (first === -1) {
    throw new Error(`Arch shader patch: anchor "${anchor}" not found in ${where}. Did three.js change?`);
  }
  if (source.indexOf(anchor, first + anchor.length) !== -1) {
    throw new Error(`Arch shader patch: anchor "${anchor}" appears more than once in ${where}.`);
  }
  return source.replace(anchor, replacement);
}

/** three's indirect-light chunk with the diffuse environment removed and reflections rerouted. */
export function patchedLightsChunk(): string {
  let chunk = ShaderChunk.lights_fragment_maps;
  chunk = replaceOnce(chunk, ENV_DIFFUSE, "", "lights_fragment_maps");
  chunk = replaceOnce(chunk, ENV_SPECULAR, FRAGMENT_REFLECTION, "lights_fragment_maps");
  return chunk;
}

/**
 * three's environment functions, with the one lookup that reflections make rerouted: a
 * fragment inside the lobby reads the lobby's probe. Both probes are prefiltered to the same
 * size, so the one mip scale three compiles in (ENVMAP_MAX_LOD) is right for either.
 */
export function patchedEnvironmentChunk(): string {
  return replaceOnce(ShaderChunk.envmap_physical_pars_fragment, ENV_LOOKUP, FRAGMENT_LOBBY_LOOKUP, "envmap_physical_pars_fragment");
}

/** The same chunk for what stands in the wall between the lobby and the plaza: every fragment asks. */
export function patchedBoundaryEnvironmentChunk(): string {
  return replaceOnce(ShaderChunk.envmap_physical_pars_fragment, ENV_LOOKUP, LOBBY_OR_SCENE, "envmap_physical_pars_fragment");
}

/** The lobby as a shader knows it: its probe, a box, the porch cut out of it, where the probe stood. */
export interface LobbyUniforms {
  tArchLobbyEnv: { value: unknown };
  /** 0 while there is no lobby probe (always, on a floor): every fragment reflects the scene's. */
  uArchLobbyMix: { value: number };
  uArchLobbyMin: { value: unknown };
  uArchLobbyMax: { value: unknown };
  uArchPorchMin: { value: unknown };
  uArchPorchMax: { value: unknown };
  uArchLobbyProbe: { value: unknown };
}

export interface ArchUniforms extends LobbyUniforms {
  /** Lightmap value under open sky; below a fraction of it, reflections are occluded. */
  uArchAmbient: { value: number };
  /** Seconds, for the little that moves: the water of the pools. */
  uArchTime: { value: number };
  tArchPlanar: { value: unknown };
  uArchPlanarMatrix: { value: unknown };
  uArchPlanarMix: { value: number };
}

/**
 * Gives a material that is not lightmapped — the glass and the metal of its frames — the choice
 * between the two probes, face by face (see BOUNDARY_PARS). Everything else about the material
 * is left as three wrote it. Call from Material.onBeforeCompile, before or after any other patch
 * that leaves `<common>`, `<begin_vertex>` and the environment chunk alone.
 */
export function patchBoundaryShader(shader: PatchableShader, uniforms: LobbyUniforms): void {
  const { tArchLobbyEnv, uArchLobbyMix, uArchLobbyMin, uArchLobbyMax, uArchPorchMin, uArchPorchMax, uArchLobbyProbe } = uniforms;
  Object.assign(shader.uniforms, {
    tArchLobbyEnv,
    uArchLobbyMix,
    uArchLobbyMin,
    uArchLobbyMax,
    uArchPorchMin,
    uArchPorchMax,
    uArchLobbyProbe,
  });

  shader.vertexShader = replaceOnce(
    shader.vertexShader,
    "#include <common>",
    `#include <common>\n${VERTEX_PARS}`,
    "the vertex shader",
  );
  shader.vertexShader = replaceOnce(
    shader.vertexShader,
    "#include <begin_vertex>",
    `#include <begin_vertex>\n${VERTEX_MAIN}`,
    "the vertex shader",
  );
  shader.fragmentShader = replaceOnce(
    shader.fragmentShader,
    "#include <common>",
    `#include <common>\n${BOUNDARY_PARS}`,
    "the fragment shader",
  );
  shader.fragmentShader = replaceOnce(
    shader.fragmentShader,
    "#include <envmap_physical_pars_fragment>",
    patchedBoundaryEnvironmentChunk(),
    "the fragment shader",
  );
}

/** Applies the patch in place. Call from Material.onBeforeCompile. */
export function patchArchShader(shader: PatchableShader, uniforms: ArchUniforms): void {
  Object.assign(shader.uniforms, uniforms);

  shader.vertexShader = replaceOnce(
    shader.vertexShader,
    "#include <common>",
    `#include <common>\n${VERTEX_PARS}`,
    "the vertex shader",
  );
  shader.vertexShader = replaceOnce(
    shader.vertexShader,
    "#include <begin_vertex>",
    `#include <begin_vertex>\n${VERTEX_MAIN}`,
    "the vertex shader",
  );

  let fragment = shader.fragmentShader;
  fragment = replaceOnce(fragment, "#include <common>", `#include <common>\n${FRAGMENT_PARS}`, "the fragment shader");
  fragment = replaceOnce(
    fragment,
    "#include <map_fragment>",
    `#include <map_fragment>\n${FRAGMENT_SURFACE}`,
    "the fragment shader",
  );
  fragment = replaceOnce(
    fragment,
    "#include <roughnessmap_fragment>",
    `#include <roughnessmap_fragment>\n${FRAGMENT_ROUGHNESS}`,
    "the fragment shader",
  );
  fragment = replaceOnce(fragment, "#include <lights_fragment_begin>", FRAGMENT_NO_REALTIME_LIGHTS, "the fragment shader");
  fragment = replaceOnce(fragment, "#include <lights_fragment_maps>", patchedLightsChunk(), "the fragment shader");
  fragment = replaceOnce(
    fragment,
    "#include <envmap_physical_pars_fragment>",
    patchedEnvironmentChunk(),
    "the fragment shader",
  );
  shader.fragmentShader = fragment;
}
