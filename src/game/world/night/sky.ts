import { HASH } from "@/game/world/city/CityDistrict";
import { MOON_MAP, MOON_MAP_PEAK } from "./moonFace";
import { MOON } from "./night";

const float = (value: number) => value.toFixed(5);
const vec3 = (rgb: readonly number[]) => `vec3( ${rgb.map(float).join(", ")} )`;

export const SKY_VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
	vec4 world = modelMatrix * vec4( position, 1.0 );
	// From whichever eye the picture is taken: the visitor's, the mirror's under the plaza, a probe's.
	vDirection = world.xyz - cameraPosition;
	gl_Position = projectionMatrix * viewMatrix * world;
	// On the far plane, behind everything: drawn after the opaque scene, it is only worked out
	// where nothing stands in front of it (the depth test throws the rest away before shading).
	// That is also what puts the Moon, its halo and a falling star behind the towers.
	gl_Position.z = gl_Position.w;
}
`;

export const SKY_FRAGMENT = /* glsl */ `
#include <common>
#include <dithering_pars_fragment>
uniform vec3 uZenith;
uniform vec3 uMiddle;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uGlowDirection;
uniform vec3 uCity;
uniform vec4 uMoon;
uniform sampler2D tMoon;
uniform float uNight;
uniform vec3 uMeteorHead;
uniform vec3 uMeteorTail;
uniform float uMeteor;
varying vec3 vDirection;

#define MOON_SIZE ${float(Math.sin((MOON.radius * Math.PI) / 180))}
#define MOON_COLOUR ${vec3(MOON.colour)}

${HASH}

float skyNoise( vec3 p ) {
	vec3 i = floor( p );
	vec3 f = fract( p );
	f = f * f * ( 3.0 - 2.0 * f );
	vec2 a = i.xy + i.z * vec2( 37.0, 17.0 );
	vec2 b = a + vec2( 37.0, 17.0 );
	vec2 e = vec2( 1.0, 0.0 );
	return mix(
		mix( mix( hash( a ), hash( a + e.xy ), f.x ), mix( hash( a + e.yx ), hash( a + e.xx ), f.x ), f.y ),
		mix( mix( hash( b ), hash( b + e.xy ), f.x ), mix( hash( b + e.yx ), hash( b + e.xx ), f.x ), f.y ),
		f.z
	);
}

// Two or three thin sheets, each at its own height, drawn out along the horizon and torn by the
// noise. No seam anywhere round the sky, and nothing to work out between one sheet and the next.
float veil( vec3 d ) {
	float y = d.y + 0.014 * sin( d.x * 9.0 + d.z * 2.0 );
	float low = ( y - 0.150 ) / 0.017;
	float mid = ( y - 0.262 ) / 0.024;
	float high = ( y - 0.475 ) / 0.040;
	float sheet = max( exp( - low * low ), max( 0.9 * exp( - mid * mid ), 0.8 * exp( - high * high ) ) );
	if ( sheet < 0.03 ) return 0.0;
	vec3 p = d * vec3( 8.0, 52.0, 8.0 ) + vec3( uNight * 0.006, 0.0, 0.0 );
	float torn = skyNoise( p ) * 0.62 + skyNoise( p * vec3( 2.7, 2.1, 2.7 ) + 11.0 ) * 0.38;
	return sheet * smoothstep( 0.42, 0.86, torn );
}

void main() {
	vec3 direction = normalize( vDirection );
	// Taken before any branch: how much sky a pixel covers.
	float pixel = max( length( fwidth( direction ) ) * 0.7, 1e-5 );
	float height = clamp( direction.y, 0.0, 1.0 );
	vec3 sky = mix( uMiddle, uZenith, smoothstep( 0.12, 0.75, height ) );
	sky = mix( sky, uHorizon, exp( - height * 9.0 ) );
	float towards = clamp( dot( normalize( vec3( direction.x, 0.0, direction.z ) + 1e-5 ), uGlowDirection ) * 0.5 + 0.5, 0.0, 1.0 );
	sky += uGlow * pow( 1.0 - height, 6.0 ) * towards * towards;
	// The city's own light in the air, low all the way round: where the district ends, it is this.
	sky = mix( sky, uCity, pow( 1.0 - height, 18.0 ) );

	float cloud = direction.y > 0.05 ? veil( direction ) : 0.0;

	// A handful of stars, high up: the city drowns the rest.
	vec3 lattice = direction * 24.0;
	vec3 cell = floor( lattice );
	float roll = hash( cell.xy + cell.z * 17.3 );
	if ( roll > 0.962 && height > 0.16 ) {
		vec3 place = cell + 0.5 + ( vec3( fract( roll * 911.7 ), fract( roll * 3571.3 ), fract( roll * 7919.1 ) ) - 0.5 ) * 0.5;
		float size = max( 0.00055, pixel * 0.75 );
		float star = smoothstep( size + pixel, size * 0.3, length( direction - normalize( place ) ) );
		sky += vec3( 0.95, 0.94, 1.0 ) * star * ( 0.05 + 0.5 * fract( roll * 151.3 ) ) * smoothstep( 0.16, 0.34, height ) * ( 1.0 - cloud );
	}

	float facing = dot( direction, uMoon.xyz );
	// Degrees do not matter here, Moon radii do: how many of them from its middle.
	float radii = facing > 0.0 ? length( cross( direction, uMoon.xyz ) ) / MOON_SIZE : 60.0;
	// Clouds are lit from under by the city, and round the Moon by the Moon.
	if ( cloud > 0.0 ) sky += cloud * ( vec3( 0.0190, 0.0160, 0.0132 ) + uMoon.w * MOON_COLOUR * 0.055 * exp( - radii * 0.34 ) );
	if ( uMoon.w > 0.0 && radii < 12.0 ) {
		// One veil over all of its light: the disc and what is round it go down together.
		float through = uMoon.w * ( 1.0 - 0.5 * cloud );
		float soft = pixel / MOON_SIZE;
		float disc = 1.0 - smoothstep( 1.0 - soft, 1.0 + soft, radii );
		float out_ = max( radii - 1.0, 0.0 );
		float halo = ${float(MOON.halo.level)} * exp( - out_ / ${float(MOON.halo.reach)} ) + ${float(MOON.halo.level * 0.16)} * exp( - out_ / ${float(MOON.halo.reach * 3.4)} );
		sky += MOON_COLOUR * halo * through * ( 1.0 - disc );
		if ( disc > 0.0 ) {
			vec3 side = normalize( cross( uMoon.xyz, vec3( 0.0, 1.0, 0.0 ) ) );
			vec3 top = cross( side, uMoon.xyz );
			vec2 m = vec2( dot( direction, side ), dot( direction, top ) ) / MOON_SIZE;
			float face = textureLod( tMoon, m * 0.5 + 0.5, max( log2( soft * ${float(MOON_MAP / 2)} ), 0.0 ) ).r * ${float(MOON_MAP_PEAK)};
			sky = mix( sky, MOON_COLOUR * face * through + sky * 0.5, disc );
		}
	}

	if ( uMeteor > 0.0 ) {
		vec3 course = uMeteorHead - uMeteorTail;
		float along = clamp( dot( direction - uMeteorTail, course ) / max( dot( course, course ), 1e-9 ), 0.0, 1.0 );
		float off = length( direction - uMeteorTail - course * along );
		// Never thinner than a pixel, only fainter: a line that is comes out as dashes.
		float wide = max( 0.0010 * along, pixel * 0.55 );
		float trail = smoothstep( wide + pixel, wide * 0.25, off ) * along * along * min( 1.0, 0.35 + 0.0010 * along / pixel );
		float point = max( 0.0011, pixel * 1.15 );
		float head = smoothstep( point + pixel, point * 0.3, length( direction - uMeteorHead ) );
		sky += vec3( 1.0, 0.95, 0.86 ) * uMeteor * ( 0.55 * trail + 1.3 * head ) * ( 1.0 - 0.4 * cloud );
	}

	gl_FragColor = vec4( sky, 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <dithering_fragment>
}
`;
