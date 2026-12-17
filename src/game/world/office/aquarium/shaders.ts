import { DoubleSide, FrontSide, ShaderMaterial } from "three";
import { LIGHT, OPTICS, RELIEF, TOPS, type Optics } from "./optics";

/**
 * The two materials of what is under the water: the reef (rock, sand, corals, the machines —
 * one mesh), and the fish (and the shrimp, which the same program draws). Both are opaque, both
 * are drawn where the water makes them seem to be (apparent), lit from above (underLight) and
 * seen through the water (throughWater). Both are drawn from both sides: a fin, a plate of coral
 * or a clam's valve is seen from behind as often as from in front.
 */

const REEF_VERTEX = /* glsl */ `
${OPTICS}
attribute vec3 aColour;
attribute vec3 aGlow;
attribute vec4 aSurface;
attribute float aRelief;
attribute float aLit;
varying vec3 vTrue;
varying vec3 vNormal;
varying vec3 vColour;
varying vec3 vGlow;
varying vec2 vSurface;
varying float vRelief;
varying float vLit;

void main() {
	vec3 p = position;
	float sway = aSurface.z;
	if ( sway > 0.0 ) {
		// The current runs from the nozzles at the far end towards the near one (-z): soft
		// things lean with it, and swing back and forth across it.
		float phase = aSurface.w;
		p += vec3(
			sin( uTime * 1.05 + phase + p.z * 3.0 ) * 0.6,
			sin( uTime * 0.8 + phase * 1.7 ) * 0.25,
			-0.55 - 0.45 * sin( uTime * 0.9 + phase + p.x * 4.0 )
		) * sway;
	}
	vec4 world = modelMatrix * vec4( p, 1.0 );
	vTrue = world.xyz;
	vNormal = normalize( mat3( modelMatrix ) * normal );
	vColour = aColour;
	vGlow = aGlow;
	vSurface = aSurface.xy;
	vRelief = aRelief;
	vLit = aLit;
	gl_Position = projectionMatrix * viewMatrix * vec4( apparent( world.xyz ), 1.0 );
}
`;

const REEF_FRAGMENT = /* glsl */ `
${OPTICS}
${LIGHT}
${RELIEF}
varying vec3 vTrue;
varying vec3 vNormal;
varying vec3 vColour;
varying vec3 vGlow;
varying vec2 vSurface;
varying float vRelief;
varying float vLit;

// The texture laid on from the three sides at once, each side as much as the surface faces
// it: no seams, no stretching, on rock that faces every way. Its cloud (g) and its grain (b),
// which is some fifteen times finer, from the same three readings.
vec2 detail( vec3 p, vec3 weights ) {
	p *= 6.5;
	return texture2D( uMaps, p.yz ).gb * weights.x + texture2D( uMaps, p.xz ).gb * weights.y + texture2D( uMaps, p.xy ).gb * weights.z;
}

void main() {
	vec3 n = normalize( vNormal ) * ( gl_FrontFacing ? 1.0 : -1.0 );
	// What is finer than the vertices: lumps of a few centimetres, and the pores and grain in them.
	vec3 weights = pow( abs( n ), vec3( 4.0 ) );
	weights /= weights.x + weights.y + weights.z;
	vec2 fine = detail( vTrue, weights );
	float cloud = fine.x;
	float grain = fine.y;
	float relief = vRelief;
	vec3 surfaceNormal = relief > 0.01 ? bumped( n, vTrue, ( cloud * 0.009 + grain * 0.0035 ) * relief ) : n;
	float pore = smoothstep( 0.45, 0.15, grain ) * relief;
	vec3 albedo = vColour * ( 0.8 + 0.36 * cloud ) * ( 1.0 - 0.42 * pore );
	float ao = vSurface.x * ( 1.0 - 0.3 * pore );
	vec3 colour = underLight( albedo, surfaceNormal, vTrue, ao, vSurface.y, vLit ) + vGlow * uGlow;
	gl_FragColor = vec4( throughWater( colour, vTrue ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** The reef's material: `open` for what is thin and seen from both sides (the living part), closed for rock and sand. */
export function reefMaterial(optics: Optics, open: boolean): ShaderMaterial {
  return new ShaderMaterial({
    // Two names for one program: what a GPU profile charges to each is told apart.
    name: open ? "aquarium-life" : "aquarium-reef",
    vertexShader: REEF_VERTEX,
    fragmentShader: REEF_FRAGMENT,
    uniforms: optics.uniforms,
    side: open ? DoubleSide : FrontSide,
  });
}

const FISH_VERTEX = /* glsl */ `
${OPTICS}
attribute vec4 aFish;
/** The tail's beat, how wide it swings, how the body bends into a turn, how hard the pectorals scull. */
attribute vec4 aState;
attribute vec3 aTint;
uniform float uKind;
uniform float uLength;
varying vec3 vTrue;
varying vec3 vNormal;
varying vec4 vFish;
varying vec3 vTint;
varying vec3 vReef;

void main() {
	vec3 p = position;
	float along = aFish.x;
	float part = aFish.z;
	if ( uKind < 5.5 ) {
		// A fish swims with its tail: a wave runs down the body, stronger towards the tail.
		float tail = smoothstep( 0.18, 1.0, along );
		float wave = sin( aState.x - along * 6.0 );
		p.z += aState.y * uLength * ( 0.12 + tail * tail * 1.1 ) * wave;
		p.z += aState.z * uLength * ( along - 0.35 ) * ( along - 0.35 ) * 1.4;
		// Its fins ripple; the pectorals scull, which is how a fish holds still.
		if ( part > 0.5 && part < 3.5 ) p.z += aFish.w * uLength * 0.025 * sin( aState.x * 1.3 - along * 9.0 );
		if ( abs( part - 4.0 ) < 0.5 ) {
			float stroke = sin( aState.x * 0.55 + sign( position.z ) * 0.4 );
			p.z += sign( position.z ) * aFish.w * uLength * 0.07 * stroke * aState.w;
			p.x += aFish.w * uLength * 0.03 * stroke * aState.w;
		}
	} else if ( part > 6.5 ) {
		// A shrimp's feelers wave, each at its own pace; its legs twitch.
		float w = aFish.w;
		p.y += w * w * 0.006 * sin( uTime * ( 2.0 + aFish.x * 3.0 ) + aState.x + aFish.x * 5.0 );
		p.z += w * w * 0.005 * sin( uTime * 1.7 + aState.x * 1.3 + aFish.x * 3.0 );
	}
	vec4 reef = instanceMatrix * vec4( p, 1.0 );
	vReef = reef.xyz;
	vec4 world = modelMatrix * reef;
	vTrue = world.xyz;
	vNormal = normalize( mat3( modelMatrix ) * mat3( instanceMatrix ) * normal );
	vFish = aFish;
	vTint = aTint;
	gl_Position = projectionMatrix * viewMatrix * vec4( apparent( world.xyz ), 1.0 );
}
`;

const FISH_FRAGMENT = /* glsl */ `
${OPTICS}
${LIGHT}
${TOPS}
uniform float uKind;
varying vec3 vTrue;
varying vec3 vNormal;
varying vec4 vFish;
varying vec3 vTint;
varying vec3 vReef;

vec3 linear( vec3 c ) { return pow( c, vec3( 2.2 ) ); }
float band( float x, float centre, float width ) { return 1.0 - smoothstep( width, width + 0.006, abs( x - centre ) ); }

// The colours of each kind, by where on the fish: s along it (0 snout, 1 tail tip), v up it,
// which part, and how far out on a fin.
vec3 markings( float s, float v, float part, float out_, out float gloss ) {
	int kind = int( uKind + 0.5 );
	bool fin = part > 0.5 && part < 4.5;
	gloss = 0.5;
	vec3 colour = vec3( 0.9 );
	if ( kind == 0 ) {
		// Ocellaris clownfish: orange, three white bands edged in black, black-edged fins.
		vec3 orange = linear( vec3( 1.0, 0.43, 0.05 ) );
		vec3 white = vec3( 0.88 );
		vec3 black = vec3( 0.012 );
		if ( fin ) {
			colour = out_ > 0.8 ? black : ( out_ > 0.72 && part != 4.0 ? white : orange );
		} else {
			float middle = 0.425 - 0.035 * ( 1.0 - abs( v ) );
			float white_ = max( max( band( s, 0.2, 0.032 ), band( s, middle, 0.04 ) ), band( s, 0.76, 0.024 ) );
			float edge = max( max( band( s, 0.2, 0.046 ), band( s, middle, 0.054 ) ), band( s, 0.76, 0.036 ) );
			colour = mix( mix( orange, black, edge ), white, white_ );
		}
	} else if ( kind == 1 ) {
		// Blue tang: royal blue, its black palette, a yellow tail.
		vec3 blue = linear( vec3( 0.07, 0.3, 0.95 ) );
		vec3 black = vec3( 0.01, 0.012, 0.02 );
		vec3 yellow = linear( vec3( 1.0, 0.82, 0.05 ) );
		gloss = 0.6;
		if ( part == 3.0 ) {
			colour = abs( v ) / ( 1.0 + out_ ) > 0.78 ? black : yellow;
		} else if ( part == 4.0 ) {
			colour = out_ > 0.55 ? yellow : blue;
		} else if ( fin ) {
			colour = out_ > 0.7 ? black : blue;
		} else {
			float path = 0.58 - 0.42 * smoothstep( 0.12, 0.8, s );
			float stripe = ( 1.0 - smoothstep( 0.13, 0.17, abs( v - path ) ) ) * step( 0.1, s ) * ( 1.0 - step( 0.82, s ) );
			vec2 loopAt = vec2( ( s - 0.5 ) / 0.17, ( v - 0.05 ) / 0.36 );
			float loop_ = ( 1.0 - smoothstep( 0.2, 0.3, abs( length( loopAt ) - 1.0 ) ) ) * step( loopAt.x, 0.6 );
			colour = mix( mix( blue, black, max( stripe, loop_ ) ), linear( vec3( 0.55, 0.78, 0.95 ) ), smoothstep( -0.55, -0.85, v ) );
		}
	} else if ( kind == 2 ) {
		// Yellow tang: yellow all over, the white of its spine by the tail.
		vec3 yellow = linear( vec3( 1.0, 0.84, 0.02 ) );
		float spine = band( s, 0.765, 0.018 ) * ( 1.0 - smoothstep( 0.1, 0.16, abs( v ) ) );
		colour = fin ? yellow * ( 0.88 + 0.12 * out_ ) : mix( yellow, vec3( 0.95 ), spine );
	} else if ( kind == 3 ) {
		// Green chromis: blue-green, paler below, and it glints.
		gloss = 1.1;
		vec3 top = linear( vec3( 0.42, 0.9, 0.82 ) );
		vec3 belly = linear( vec3( 0.78, 0.95, 0.9 ) );
		colour = fin ? mix( top, vec3( 0.85 ), 0.35 ) * 0.85 : mix( belly, top, smoothstep( -0.5, 0.3, v ) );
	} else if ( kind == 4 ) {
		// Royal gramma: purple at the front, yellow behind, a black spot on the dorsal fin.
		vec3 purple = linear( vec3( 0.6, 0.12, 0.78 ) );
		vec3 yellow = linear( vec3( 1.0, 0.78, 0.05 ) );
		colour = mix( purple, yellow, smoothstep( 0.42, 0.56, s ) );
		if ( part == 1.0 && s < 0.32 && out_ > 0.35 ) colour = vec3( 0.02 );
		if ( ! fin && s < 0.13 && abs( v - 0.28 ) < 0.08 ) colour = vec3( 0.03 );
	} else if ( kind == 5 ) {
		// Firefish: a pale head, a white body that turns red towards the tail.
		vec3 head = linear( vec3( 1.0, 0.9, 0.66 ) );
		vec3 white = linear( vec3( 0.95, 0.92, 0.9 ) );
		vec3 red = linear( vec3( 0.95, 0.22, 0.08 ) );
		colour = mix( mix( head, white, smoothstep( 0.1, 0.3, s ) ), red, smoothstep( 0.55, 0.78, s ) );
		if ( fin ) colour *= 0.9;
		if ( part == 1.0 && s < 0.25 ) colour = out_ > 0.82 ? red : white;
	} else {
		// A cleaner shrimp: red, a white stripe down its back, white feelers.
		vec3 red = linear( vec3( 0.85, 0.1, 0.06 ) );
		colour = part > 6.5 ? vec3( 0.9 ) : ( v > 0.72 ? vec3( 0.92 ) : ( v > 0.55 ? red * 0.6 : red ) );
	}
	return colour;
}

void main() {
	vec3 n = normalize( vNormal ) * ( gl_FrontFacing ? 1.0 : -1.0 );
	// Which part, as a whole number (it is the same at every vertex of a part, but interpolation is not exact).
	float part = floor( vFish.z + 0.5 );
	float gloss;
	vec3 albedo;
	if ( part == 5.0 ) {
		// The eye: a black pupil in a dark ring, wet.
		albedo = vFish.w < 0.55 ? vec3( 0.006 ) : vec3( 0.08, 0.06, 0.03 );
		gloss = 2.0;
	} else {
		albedo = markings( vFish.x, vFish.y, part, vFish.w, gloss ) * vTint;
	}
	// Under the arch or a ledge a fish is in the shade, and comes out of it into the light.
	float lit = litFromAbove( vReef );
	vec3 colour = underLight( albedo, n, vTrue, 1.0, gloss, lit );
	// Scales throw back the water's light at the edges, and thin fins let the light through.
	vec3 view = normalize( cameraPosition - vTrue );
	float rim = pow( 1.0 - abs( dot( n, view ) ), 3.0 );
	colour += uAmbient * albedo * rim * 0.9;
	if ( part > 0.5 && part < 4.5 ) colour += albedo * uLight * 0.12;
	gl_FragColor = vec4( throughWater( colour, vTrue ), 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** The material of one species (`kind`: its number in the shader) of fish `length` metres long. Every species shares the same program. */
export function fishMaterial(optics: Optics, kind: number, length: number): ShaderMaterial {
  return new ShaderMaterial({
    name: "aquarium-fish",
    vertexShader: FISH_VERTEX,
    fragmentShader: FISH_FRAGMENT,
    uniforms: { ...optics.uniforms, uKind: { value: kind }, uLength: { value: length } },
    side: DoubleSide,
  });
}

/** Every program of this file, by stage: tests read their sources. */
export const REEF_SHADERS: Readonly<Record<string, string>> = {
  reefVertex: REEF_VERTEX,
  reefFragment: REEF_FRAGMENT,
  fishVertex: FISH_VERTEX,
  fishFragment: FISH_FRAGMENT,
};
