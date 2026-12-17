import { ClampToEdgeWrapping, Color, DataTexture, LinearFilter, LinearSRGBColorSpace, NoColorSpace, RedFormat, UnsignedByteType, Vector2, Vector3, Vector4, type Texture, type WebGLRenderer } from "three";
import { CAUSTIC_CEILING, CAUSTIC_DEPTHS, CAUSTIC_TILE, CausticField, SLOPE_SCALE } from "./caustics";
import type { TankFrame } from "./frame";
import { opticsTexture } from "./noise";
import type { TopMap } from "./reef";

/**
 * How the water looks, shared by everything in the tank. Nothing here is a picture of water:
 * the room behind the glass, the rock, the fish are all drawn as they are, and each shader asks
 * these few questions of the ray it is drawing along —
 *
 *   where does the ray come into the water?   the box of the water, met from the camera
 *   where does what is under it seem to be?   nearer the glass, as water makes it (refraction:
 *                                             a point d under a face seems d cos i / (n cos t)
 *                                             under it, measured along the face's normal — a
 *                                             third shallower head on, flattened against the
 *                                             glass at a glancing look, as a real tank does)
 *   how much of its colour comes through?     red goes first, blue last (absorption, by the
 *                                             metres the ray spends in the water), and the
 *                                             water's own lit blue takes its place
 *   how is it lit?                            from above, by the light over the tank, through
 *                                             rippling water: caustics (caustics.ts), worked out
 *                                             a frame at a time from the ripples, weaker, bluer
 *                                             and softer deeper
 *
 * The values are uniforms shared by reference: setting one here sets it for every shader.
 */

/** Linear colour from the sRGB values a designer would pick. */
const linear = (r: number, g: number, b: number): Color => new Color().setRGB(r, g, b).convertSRGBToLinear();

/** What the water takes away per metre, red, green and blue: reef water is clear, but not over three metres. */
export const ABSORPTION: readonly [number, number, number] = [0.85, 0.27, 0.15];

export interface OpticsUniforms {
  uTime: { value: number };
  uBoxMin: { value: Vector3 };
  uBoxMax: { value: Vector3 };
  uAbsorb: { value: Vector3 };
  uScatter: { value: Color };
  uLight: { value: Color };
  uAmbient: { value: Color };
  uMaps: { value: DataTexture };
  uEnv: { value: Texture | null };
  uEnvLod: { value: number };
  uEnvOn: { value: number };
  uGlow: { value: number };
  uLampAt: { value: Vector2 };
  uLampHalf: { value: Vector2 };
  uHaze: { value: number };
  uBeyond: { value: number };
  uTops: { value: DataTexture | null };
  uTopsArea: { value: Vector4 };
  uTopsHeight: { value: number };
  uTopsCells: { value: Vector2 };
  uCaustics: { value: Texture };
  uCausticTile: { value: number };
  uCausticOn: { value: number };
  [name: string]: { value: unknown };
}

export class Optics {
  readonly uniforms: OpticsUniforms;
  readonly maps: DataTexture;
  /** What stands highest over each cell of the floor, for the fish to be shaded by (null until the reef is made). */
  tops: DataTexture | null = null;
  /** The light under the ripples, drawn a frame at a time (see `CausticField`). */
  readonly field = new CausticField();

  constructor(frame: TankFrame) {
    this.maps = opticsTexture();
    const { water } = frame;
    this.uniforms = {
      uTime: { value: 0 },
      uBoxMin: { value: new Vector3(water.x0, water.y0, water.z0) },
      uBoxMax: { value: new Vector3(water.x1, water.y1, water.z1) },
      uAbsorb: { value: new Vector3(...ABSORPTION) },
      // The water's own colour where it is lit from above and seen from the side: deep and clean.
      uScatter: { value: linear(0.1, 0.34, 0.62) },
      // How much light the water scatters per metre: what veils the far side of the tank, and the room beyond it.
      uHaze: { value: 0.42 },
      // How much of the room behind the tank comes through it. Less than all: the tank is lit far
      // brighter than the room, and its far glass gives back the light inside — in a real one the
      // room beyond is a dim blue, as it is to the eye.
      uBeyond: { value: 0.38 },
      // The light over the tank, at the water's surface: a reef's lamps run blue (white and royal
      // blue LEDs together) — the one light in the building that is not warm.
      uLight: { value: new Color().setRGB(1.95, 2.35, 3.25, LinearSRGBColorSpace) },
      // What the water itself throws back at everything: blue, from all round.
      uAmbient: { value: linear(0.17, 0.26, 0.38) },
      uMaps: { value: this.maps },
      uEnv: { value: null },
      uEnvLod: { value: 8 },
      uEnvOn: { value: 0 },
      // How much the corals fluoresce under the blue of the lamps.
      uGlow: { value: 1.5 },
      // Where the lamp is over the water (its middle, and half its size, on the plan): the tank is
      // brightest under it and dimmer at its ends and by the glass.
      uLampAt: { value: new Vector2(frame.light.x, frame.light.z) },
      uLampHalf: { value: frame.alongX ? new Vector2(frame.light.length / 2, frame.light.width / 2) : new Vector2(frame.light.width / 2, frame.light.length / 2) },
      uTops: { value: null },
      // Where the map's first cell is on the reef's floor (x, z), one over a cell's side, and its cells across and along.
      uTopsArea: { value: new Vector4(0, 0, 1, 1) },
      uTopsCells: { value: new Vector2(1, 1) },
      uTopsHeight: { value: 1 },
      uCaustics: { value: this.field.target.texture },
      uCausticTile: { value: 1 / CAUSTIC_TILE },
      // Even light until the field has first been drawn.
      uCausticOn: { value: 0 },
    };
  }

  /** How finely the light under the ripples is drawn (pixels to the side); even light until it is drawn again. */
  setFieldSize(size: number): void {
    if (this.field.setSize(size)) this.uniforms.uCausticOn.value = 0;
  }

  /** Draws the light under the ripples for now (the water's own time). */
  drawField(renderer: WebGLRenderer): void {
    this.field.draw(renderer, this.uniforms.uTime.value);
    this.uniforms.uCausticOn.value = 1;
  }

  /** The reef's map of what stands highest, as a texture of `ceiling` metres to 255. */
  setTops(map: TopMap, ceiling: number): void {
    this.tops?.dispose();
    const texture = new DataTexture(map.bytes(ceiling), map.across, map.along, RedFormat, UnsignedByteType);
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearFilter;
    texture.wrapS = ClampToEdgeWrapping;
    texture.wrapT = ClampToEdgeWrapping;
    texture.colorSpace = NoColorSpace;
    texture.generateMipmaps = false;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    this.tops = texture;
    this.uniforms.uTops.value = texture;
    this.uniforms.uTopsArea.value.set(-map.width / 2, -map.length / 2, 1 / map.cell, 0);
    this.uniforms.uTopsCells.value.set(map.across, map.along);
    this.uniforms.uTopsHeight.value = ceiling;
  }

  /** The room's reflection probe, as the scene holds it (a cube with mips), or null before there is one. */
  setEnvironment(texture: Texture | null): void {
    const cube = texture && "isCubeTexture" in texture && texture.isCubeTexture ? texture : null;
    if (this.uniforms.uEnv.value === cube) return;
    this.uniforms.uEnv.value = cube;
    this.uniforms.uEnvOn.value = cube ? 1 : 0;
    // A probe of 256 pixels has nine mips: 256 down to 1.
    const image = cube?.image as { width?: number } | { width?: number }[] | undefined;
    const size = (Array.isArray(image) ? image[0]?.width : image?.width) ?? 256;
    this.uniforms.uEnvLod.value = Math.max(0, Math.log2(size));
  }

  dispose(): void {
    this.maps.dispose();
    this.tops?.dispose();
    this.field.dispose();
  }
}

/** Declarations and functions every shader of the tank has (vertex and fragment alike). */
export const OPTICS = /* glsl */ `
uniform float uTime;
uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform vec3 uAbsorb;
uniform vec3 uScatter;
uniform vec3 uLight;
uniform vec3 uAmbient;
uniform float uGlow;
uniform vec2 uLampAt;
uniform vec2 uLampHalf;
uniform float uHaze;
uniform float uBeyond;
uniform sampler2D uMaps;

const float WATER_IOR = 1.333;

vec3 safeDirection( vec3 d ) {
	return vec3(
		abs( d.x ) < 1e-5 ? 1e-5 : d.x,
		abs( d.y ) < 1e-5 ? 1e-5 : d.y,
		abs( d.z ) < 1e-5 ? 1e-5 : d.z
	);
}

// Where along a ray from the camera the water begins (0 when it begins at the camera) and where
// it ends (less than where it begins: the ray misses it), and the normal of the face it comes in by.
vec2 waterSpan( vec3 origin, vec3 direction, out vec3 face ) {
	vec3 inverse = 1.0 / safeDirection( direction );
	vec3 a = ( uBoxMin - origin ) * inverse;
	vec3 b = ( uBoxMax - origin ) * inverse;
	vec3 near = min( a, b );
	vec3 far = max( a, b );
	float enter = max( max( near.x, near.y ), near.z );
	float leave = min( min( far.x, far.y ), far.z );
	face = near.x >= enter ? vec3( 1.0, 0.0, 0.0 ) : ( near.y >= enter ? vec3( 0.0, 1.0, 0.0 ) : vec3( 0.0, 0.0, 1.0 ) );
	return vec2( max( enter, 0.0 ), leave );
}

// How many metres of water lie between the camera and p.
float waterPath( vec3 p ) {
	vec3 toward = p - cameraPosition;
	float far = length( toward );
	vec3 face;
	vec2 span = waterSpan( cameraPosition, toward / max( far, 1e-4 ), face );
	return span.y > span.x ? max( min( far, span.y ) - span.x, 0.0 ) : 0.0;
}

bool inWater( vec3 p ) {
	return all( greaterThanEqual( p, uBoxMin - 0.002 ) ) && all( lessThanEqual( p, uBoxMax + 0.002 ) );
}

// Where a point under the water seems to be, for the camera: moved towards the face the camera
// looks in by, along its normal.
vec3 apparent( vec3 p ) {
	if ( ! inWater( p ) ) return p;
	vec3 toward = p - cameraPosition;
	vec3 direction = normalize( toward );
	vec3 face;
	float enter = waterSpan( cameraPosition, direction, face ).x;
	if ( enter <= 0.0 ) return p;
	vec3 hit = cameraPosition + direction * enter;
	float cosI = abs( dot( direction, face ) );
	float sinI2 = 1.0 - cosI * cosI;
	float cosT = sqrt( max( 1.0 - sinI2 / ( WATER_IOR * WATER_IOR ), 1e-4 ) );
	float depth = abs( dot( p - hit, face ) );
	float seen = depth * cosI / ( WATER_IOR * cosT );
	return p + face * sign( dot( hit - p, face ) ) * ( depth - seen );
}

// How much of the lamp reaches a point of the water's plan: all of it under the lamp, less
// towards the ends of the tank and the glass.
float lampReach( vec3 p ) {
	vec2 off = max( abs( p.xz - uLampAt ) - uLampHalf, 0.0 );
	return 1.0 - 0.5 * smoothstep( 0.0, 0.45, length( off ) );
}

// How bright the water's own light is round p: brightest under the lamp and near the surface.
float waterGlow( vec3 p ) {
	return lampReach( p ) * mix( 0.55, 1.15, smoothstep( uBoxMin.y, uBoxMax.y, p.y ) );
}

// What a colour at p keeps on its way to the camera through the water (red goes first, blue
// last, and the water's scattering veils it), and what the water adds of its own.
vec3 throughWater( vec3 colour, vec3 p ) {
	float path = waterPath( p );
	float veil = 1.0 - exp( - uHaze * path );
	return colour * exp( - uAbsorb * path ) * ( 1.0 - veil ) + uScatter * veil * waterGlow( p );
}
`;

/**
 * For fragment shaders only (after OPTICS): how the lamp's light reaches a point under the
 * rippled water, and a surface there lit by it.
 */
export const LIGHT = /* glsl */ `
uniform sampler2D uCaustics;
uniform float uCausticTile;
uniform float uCausticOn;

// How much of the lamp's light the ripples gather on a point under the water, as a share of the
// mean (1): even at the surface; deeper, nets of bright lines tightening, and deeper still
// softening (the lamp is not a point: its mips, more of a blur the deeper).
float caustic( vec3 p ) {
	if ( uCausticOn < 0.5 ) return 1.0;
	float depth = clamp( uBoxMax.y - p.y, 0.0, 1.0 );
	float blur = max( 0.0, ( depth - 0.15 ) * 4.0 );
	vec2 field = texture2D( uCaustics, p.xz * uCausticTile, blur ).rg * ${CAUSTIC_CEILING.toFixed(1)};
	float shallow = mix( 1.0, field.r, smoothstep( 0.0, ${CAUSTIC_DEPTHS[0].toFixed(3)}, depth ) );
	return mix( shallow, field.g, smoothstep( ${CAUSTIC_DEPTHS[0].toFixed(3)}, ${CAUSTIC_DEPTHS[1].toFixed(3)}, depth ) );
}

// The surface's slope at a point of its plan (the ripples the light came through).
vec2 surfaceSlope( vec2 xz ) {
	return ( texture2D( uCaustics, xz * uCausticTile ).ba - 0.5 ) / ${SLOPE_SCALE.toFixed(1)};
}

// A surface under the water, lit by the lamp over the tank and by the water itself.
// ao darkens the hollows; gloss is how wet-shiny it is; n is the world normal; lit, how much of
// the lamp gets past whatever is over it (0 in the shade of a rock, under a plate of coral).
vec3 underLight( vec3 albedo, vec3 n, vec3 p, float ao, float gloss, float lit ) {
	float depth = clamp( uBoxMax.y - p.y, 0.0, 2.0 );
	vec3 reach = exp( - uAbsorb * depth * 1.4 ) * lampReach( p );
	float up = n.y;
	float key = clamp( up * 0.62 + 0.38, 0.0, 1.0 );
	float facing = smoothstep( -0.05, 0.7, up );
	// All of the lamp's light comes down through the ripples: on what faces up and is in the
	// open, its net (a quarter of the mean between the lines, several times it along them); on
	// what faces away, or is shaded, evened out by the water.
	float net = caustic( p );
	float play = 0.88 * facing * lit * ( 1.0 - depth * 0.35 );
	vec3 direct = uLight * reach * key * lit * 0.8 * mix( 1.0, net, play );
	// The lamp's light the water has scattered: it comes from all round, from above most, and
	// less of it gets into a cave or under a ledge.
	vec3 diffuse = uLight * reach * 0.4 * ( 0.6 + 0.4 * up ) * ( 0.4 + 0.6 * lit );
	vec3 ambient = uAmbient * ( 0.45 + 0.55 * ( up * 0.5 + 0.5 ) ) * ( 0.6 + 0.4 * lit );
	vec3 colour = albedo * ( direct + diffuse + ambient ) * ao;
	vec3 view = normalize( cameraPosition - p );
	vec3 halfway = normalize( view + vec3( 0.0, 1.0, 0.0 ) );
	colour += uLight * reach * lit * pow( max( dot( n, halfway ), 0.0 ), 56.0 ) * gloss * ( 0.4 + 0.33 * net ) * ao;
	return colour;
}
`;

/** The reef's map of what stands highest over the floor, for what moves over it (the fish). */
export const TOPS = /* glsl */ `
uniform sampler2D uTops;
uniform vec4 uTopsArea;
uniform vec2 uTopsCells;
uniform float uTopsHeight;

// How much of the lamp gets to a point of the reef's frame: none under the rock or a plate of
// coral, as much as there is over open water. Straight up only: enough for something that moves.
float litFromAbove( vec3 p ) {
	vec2 cell = ( p.xz - uTopsArea.xy ) * uTopsArea.z + 0.5;
	float top = texture2D( uTops, cell / uTopsCells ).r * uTopsHeight;
	return 1.0 - smoothstep( 0.006, 0.045, top - p.y );
}
`;

/** For fragment shaders only (it reads how values change across the pixel). */
export const RELIEF = /* glsl */ `
// A surface's fine relief, from a height it is given, by how that height changes across the
// pixel (no tangents needed). After Mikkelsen, "Bump Mapping Unparametrized Surfaces on the GPU".
vec3 bumped( vec3 n, vec3 p, float height ) {
	vec3 dx = dFdx( p );
	vec3 dy = dFdy( p );
	float hx = dFdx( height );
	float hy = dFdy( height );
	vec3 r1 = cross( dy, n );
	vec3 r2 = cross( n, dx );
	float det = dot( dx, r1 );
	vec3 gradient = sign( det ) * ( hx * r1 + hy * r2 );
	return normalize( abs( det ) * n - gradient );
}
`;
