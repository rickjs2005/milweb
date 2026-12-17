import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";

/**
 * The light under the tank's rippled surface, worked out as it is, a frame at a time.
 *
 * The surface is a dozen small ripples, four to ten centimetres from crest to crest, run over
 * one another (the pumps keep a reef tank's top in motion). Light comes down through it and is
 * bent at each point by the slope there; where the surface curves, the rays under it close up or
 * spread apart. How bright the bottom is under a point is then how much an area of the surface
 * is squeezed or stretched on its way down to that depth:
 *
 *     I = 1 / |det( I + d (1 - 1/n) H )|        H the surface's curvature, d the depth
 *
 * — none of it at the surface, the nets of bright lines tightening as the light goes deeper (after
 * Evan Wallace's WebGL Water, which measures the same squeeze from a mesh; here it comes straight
 * from the ripples' second derivatives). The field holds it for two depths, the surface's slope
 * with it (so what is seen of the surface from below moves with the light it throws), over a
 * square of water that repeats: every ripple fits the square a whole number of times.
 *
 * Into the field's four bytes: the light at the shallow depth, at the deep one (each over its
 * mean, up to CEILING), and the slope across and along. The shaders blur the deep layer more the
 * deeper they look (its mips): the lamp is not a point.
 */

/** The square of water the field covers, and repeats past (m). */
export const CAUSTIC_TILE = 0.6;
/** Pixels to the field's side: 1.2 mm each (the finest of its lines is a few millimetres); half that below the highest quality. */
export const CAUSTIC_SIZE = 512;
/** The two depths the field is worked out for, under the surface (m): where the corals stand, and the rock's foot. */
export const CAUSTIC_DEPTHS: readonly [number, number] = [0.2, 0.45];
/** The brightest a point is kept to, as a multiple of the mean (so that a byte holds it). */
export const CAUSTIC_CEILING = 8;
/** How much the surface's slope is scaled by into its byte (about 0.5 ± slope × this). */
export const SLOPE_SCALE = 3;
/** How much a ray from straight above turns per unit of the surface's slope, crossing into water. */
const BEND = 1 - 1 / 1.333;
/** The least |det| allowed for: past it a point would be infinitely bright (a ray's focus). */
const LEAST = 0.1;
/** The current over the surface, carrying the ripples towards the near end (m/s, across and along). */
const DRIFT: readonly [number, number] = [0.006, -0.022];

export interface Ripple {
  /** Wave number across and along (rad/m). */
  readonly kx: number;
  readonly kz: number;
  /** Height (m). */
  readonly amplitude: number;
  /** How fast it runs (rad/s). */
  readonly omega: number;
  readonly phase: number;
}

/**
 * The dozen ripples, the same every time: whole numbers of waves to the square (so it repeats
 * seamlessly), between 6 and 15 to it (10 and 4 cm: the light's net is seen across the room, not
 * only with a nose to the glass), turned every way by the golden angle, each as steep as the next
 * (the short ones curve the most), running as capillary waves do but slower.
 */
export function ripples(): Ripple[] {
  const list: Ripple[] = [];
  const used = new Set<string>();
  const count = 12;
  for (let i = 0; list.length < count && i < 200; i += 1) {
    const angle = i * 2.39996 + 0.31;
    const radius = 6 + 9 * ((i * 0.6180339887 + 0.17) % 1);
    const m = Math.round(Math.cos(angle) * radius);
    const n = Math.round(Math.sin(angle) * radius);
    const key = `${m}:${n}`;
    if ((m === 0 && n === 0) || used.has(key) || used.has(`${-m}:${-n}`)) continue;
    used.add(key);
    const kx = (2 * Math.PI * m) / CAUSTIC_TILE;
    const kz = (2 * Math.PI * n) / CAUSTIC_TILE;
    const k = Math.hypot(kx, kz);
    // A slope of about one degree and a quarter each: steep enough together that the light comes
    // to a focus about where the rock's foot is (deeper, the nets would fold over themselves).
    const steepness = 0.022 * (0.8 + 0.4 * ((i * 0.381966) % 1));
    const omega = 0.35 * Math.sqrt(9.81 * k + 7.3e-5 * k * k * k);
    list.push({ kx, kz, amplitude: steepness / k, omega, phase: (i * 2.1) % (Math.PI * 2) });
  }
  return list;
}

/** The surface's curvature and slope at a point of the plan, at a time (as the field's shader works them out). */
function surfaceAt(waves: readonly Ripple[], x: number, z: number, time: number) {
  let hx = 0, hz = 0, hxx = 0, hzz = 0, hxz = 0;
  const px = x - DRIFT[0] * time;
  const pz = z - DRIFT[1] * time;
  for (const w of waves) {
    const theta = w.kx * px + w.kz * pz - w.omega * time + w.phase;
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    hx += w.amplitude * w.kx * c;
    hz += w.amplitude * w.kz * c;
    hxx -= w.amplitude * w.kx * w.kx * s;
    hzz -= w.amplitude * w.kz * w.kz * s;
    hxz -= w.amplitude * w.kx * w.kz * s;
  }
  return { hx, hz, hxx, hzz, hxz };
}

/** How bright the light is `depth` under a point of the plan (before it is put over its mean). */
export function lightUnder(waves: readonly Ripple[], x: number, z: number, time: number, depth: number): number {
  const { hxx, hzz, hxz } = surfaceAt(waves, x, z, time);
  const b = BEND * depth;
  const det = (1 + b * hxx) * (1 + b * hzz) - b * b * hxz * hxz;
  return 1 / Math.max(Math.abs(det), LEAST);
}

/** The mean light at each of the two depths, over the square: what the field divides by. */
export function meanLight(waves: readonly Ripple[], steps = 64): [number, number] {
  const sums: [number, number] = [0, 0];
  for (let j = 0; j < steps; j += 1) {
    for (let i = 0; i < steps; i += 1) {
      const x = ((i + 0.5) / steps) * CAUSTIC_TILE;
      const z = ((j + 0.5) / steps) * CAUSTIC_TILE;
      sums[0] += lightUnder(waves, x, z, 0, CAUSTIC_DEPTHS[0]);
      sums[1] += lightUnder(waves, x, z, 0, CAUSTIC_DEPTHS[1]);
    }
  }
  return [sums[0] / (steps * steps), sums[1] / (steps * steps)];
}

const WAVES = 12;

const FIELD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
	vUv = uv;
	gl_Position = vec4( position.xy, 0.0, 1.0 );
}
`;

const FIELD_FRAGMENT = /* glsl */ `
#define CAUSTICS_PASS
#define WAVES ${WAVES}
uniform float uTime;
uniform float uSide;
uniform vec2 uDrift;
uniform vec4 uWave[ WAVES ];
uniform float uPhase[ WAVES ];
uniform vec2 uDepths;
uniform vec2 uMean;
varying vec2 vUv;

float squeeze( float hxx, float hzz, float hxz, float depth ) {
	float b = ${BEND.toFixed(6)} * depth;
	float det = ( 1.0 + b * hxx ) * ( 1.0 + b * hzz ) - b * b * hxz * hxz;
	return 1.0 / max( abs( det ), ${LEAST.toFixed(3)} );
}

void main() {
	vec2 p = vUv * uSide - uDrift * uTime;
	float hx = 0.0;
	float hz = 0.0;
	float hxx = 0.0;
	float hzz = 0.0;
	float hxz = 0.0;
	for ( int i = 0; i < WAVES; i ++ ) {
		vec4 w = uWave[ i ];
		float theta = w.x * p.x + w.y * p.y - w.w * uTime + uPhase[ i ];
		float s = sin( theta );
		float c = cos( theta );
		hx += w.z * w.x * c;
		hz += w.z * w.y * c;
		hxx -= w.z * w.x * w.x * s;
		hzz -= w.z * w.y * w.y * s;
		hxz -= w.z * w.x * w.y * s;
	}
	vec2 light = vec2( squeeze( hxx, hzz, hxz, uDepths.x ), squeeze( hxx, hzz, hxz, uDepths.y ) ) / uMean;
	gl_FragColor = vec4( min( light, ${CAUSTIC_CEILING.toFixed(1)} ) / ${CAUSTIC_CEILING.toFixed(1)}, clamp( vec2( hx, hz ) * ${SLOPE_SCALE.toFixed(1)} + 0.5, 0.0, 1.0 ) );
}
`;

/** The field's program, for tests that read the sources. */
export const CAUSTIC_SHADERS: Readonly<Record<string, string>> = { fieldVertex: FIELD_VERTEX, fieldFragment: FIELD_FRAGMENT };

/** The field, drawn into a texture the tank's shaders read: a pass of its own, a frame at a time. */
export class CausticField {
  readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;
  private readonly quad: Mesh;

  constructor() {
    this.target = new WebGLRenderTarget(CAUSTIC_SIZE, CAUSTIC_SIZE, {
      format: RGBAFormat,
      type: UnsignedByteType,
      wrapS: RepeatWrapping,
      wrapT: RepeatWrapping,
      magFilter: LinearFilter,
      minFilter: LinearMipmapLinearFilter,
      generateMipmaps: true,
      depthBuffer: false,
      colorSpace: NoColorSpace,
      anisotropy: 4,
    });
    this.target.texture.name = "aquarium-caustics";
    const waves = ripples();
    const mean = meanLight(waves);
    this.material = new ShaderMaterial({
      name: "aquarium-caustics",
      vertexShader: FIELD_VERTEX,
      fragmentShader: FIELD_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uSide: { value: CAUSTIC_TILE },
        uDrift: { value: new Vector2(...DRIFT) },
        uWave: { value: waves.map((w) => new Vector4(w.kx, w.kz, w.amplitude, w.omega)) },
        uPhase: { value: waves.map((w) => w.phase) },
        uDepths: { value: new Vector2(...CAUSTIC_DEPTHS) },
        uMean: { value: new Vector2(...mean) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /** How many pixels to its side the field is drawn at (a lower quality draws fewer). Whether that changed it (it is then blank until drawn). */
  setSize(size: number): boolean {
    if (this.target.width === size) return false;
    this.target.setSize(size, size);
    return true;
  }

  /** Draws the field for `time` (s). Called outside any other drawing, once a frame at most. */
  draw(renderer: WebGLRenderer, time: number): void {
    this.material.uniforms.uTime!.value = time;
    const previous = renderer.getRenderTarget();
    const xr = renderer.xr.enabled;
    renderer.xr.enabled = false;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(previous);
    renderer.xr.enabled = xr;
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
