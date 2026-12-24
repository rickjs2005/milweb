import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  ClampToEdgeWrapping,
  CustomBlending,
  Data3DTexture,
  DataTexture,
  DataUtils,
  FramebufferTexture,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  Quaternion,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  type Camera,
  type PerspectiveCamera,
  type WebGLRenderer,
} from "three";
import type { QualityTier } from "@/game/quality/profiles";
import { BLACK_HOLE_DISC, BLACK_HOLE_FILM, BLACK_HOLE_NOISE } from "./blackHole";
import { seeded } from "./Cavern";
import { buildLens, LENS, lensTable, SHADOW_EDGE } from "./lensing";
import { FORMING, HOLE, HOLE_LARGEST, POST, RING } from "./plan";

/**
 * The black hole a visitor makes at the command post of the pit with one line of Python (20 Dec
 * 2026). They type a mass, Python multiplies it into the radius of the horizon
 * (interface/play/HolePanel.tsx, game/python), and that radius — the number Python returned,
 * nothing worked out here — is how big the hole is: so many metres of the hall for each
 * kilometre, the same for every mass, so that twice the mass is seen to be twice the size from a
 * camera that does not move. It is a picture of one, not a measure: the hall says so.
 *
 * It is the gallery's black hole (lab/blackHole.ts): the same disc with the same light, seen
 * from nearly its own plane, its far side bent up over the shadow and round under it. Here it is
 * one upright ellipse that faces the eye, in the hall, among the hall's things, exactly on the
 * sight the two arms hold over the ring (lab/plan.ts, SIGHT) — the railing and whatever else is
 * nearer than it are in front of it, the rock behind. Nothing is traced each frame: where light
 * crosses the disc is read from a table made once (lab/lensing.ts), a little a frame while the
 * visitor is still coming to the railing.
 *
 * What a run looks like, in seconds from it (FORMING): a pulse of light goes from the post to
 * the ring, whose four coils light in turn, and the arms open their fingers; points of light
 * leave the track at the four gaps and climb in a spiral that tightens; they close on the sight,
 * and the light with them; the middle goes dark and the disc is born from its inner edge
 * outwards, with its arcs, its copper reaching the railing and the arms; and it stands, clean.
 * Another mass while it is there, and it grows or shrinks to it, fed by the same points. The
 * same mass again, and it closes and is formed again. For somebody who asked for less movement
 * none of that happens: it is there, at its size, lit.
 *
 * Standing, it is not a picture that stands still (Rick, 20 Dec 2026: "it was meant to be bending
 * space, or moving; it is just there"). The gas is seen to go round — two arms of it wound
 * round the hole and a few hot knots with their tails, the inner ones overtaking the outer
 * (SPIN, ARMS, KNOTS); points of light keep leaving the ring and winding up into the disc
 * (STREAM_SHARE); and the hall behind is seen through bent space: what has been drawn of it is
 * copied, where the hole is, into a texture, and drawn again out of place — pushed away from
 * the hole, drawn out into a ring, upside down inside it — with a slow wave going out through
 * it (BENT, `Hole:lens`). With reduced motion the hall is bent and nothing of it moves.
 *
 * It is there only while somebody is at the exercise: leaving closes it, wherever it had got to.
 */

/** How long it takes from one size to another, and to close when it is left (seconds). */
const GROWING = FORMING.grow;
const LEAVING = 0.45;
/** How many points fall into it, by the machine's quality (and how bright each is, to weigh the same). */
const POINTS: Record<QualityTier, number> = { low: 2400, medium: 4000, high: 6000 };
const GAIN: Record<QualityTier, number> = { low: 1.35, medium: 1.05, high: 0.9 };
/** How many octaves of noise the disc's gas has, by quality: the gallery's small picture has five. */
const OCTAVES: Record<QualityTier, number> = { low: 2, medium: 3, high: 4 };
/**
 * The noise of the gas is read from a cube of random numbers, this many a side, that repeats
 * (lab/blackHole.ts, BH_LATTICE): a disc as big as the hall, worked out corner by corner at every
 * point, cost a frame in six on the notebook's Intel UHD at thirty Suns.
 */
const LATTICE = 64;
/**
 * How much of the table of light the picture fills, in radii from the middle: the disc ends at
 * eleven, and the light bent over the shadow stays under five. What is drawn is this ellipse and
 * not the table's whole rectangle — half the points to work out at thirty Suns, when it is most
 * of the screen — and everything of it is gone by the ellipse's edge.
 */
const SEEN = { across: 13.5, up: 7 } as const;
/** Of every fifty points, how many are the pulse from the post to the ring: the rest leave the ring for the sight. */
const PULSE_SHARE = 6;
/** The disc: its inner edge (the last stable orbit), where it ends, and its temperature — in radii of the horizon. */
const DISC = { inner: 3, outer: 11, kelvin: 10500 } as const;
/** How the eye sees it: turned this much round the line of sight (degrees) — its right-hand end the higher, as in the brief's picture. */
const ROLL = 12;
/** The same in radians: what falls into it ends in its plane (neural/material.ts). */
export const HOLE_ROLL = (ROLL * Math.PI) / 180;
/**
 * How much of the gas's speed towards the eye is taken into its light (1 is all of it, as in the
 * gallery's picture, where the side going away is nearly dark). In the hall the whole disc has
 * to be read against what stands behind it, so the far side keeps more of its light.
 */
const LEAN = 0.42;
/**
 * How the gas is seen to go round. The gallery's small picture turns at the piece's own pace; at
 * the pit, where the gas's stripes are rings round the hole, that read as a picture standing
 * still. Here it goes round `SPIN` times as fast; two arms of denser gas, wound `wound` round the
 * hole, turn together (`turn` radians a second); and knots of hot gas go round, each at its own
 * radius (in radii of the horizon) and so at its own pace, leaving a tail behind.
 */
const SPIN = 4;
const ARMS = { turn: 0.5, wound: 3.2 } as const;
const KNOTS = [3.5, 5.05, 6.6, 8.15] as const;
/**
 * Space bent round it, as the hall behind shows: how far from the middle the hall is drawn out
 * of place (radii), the radius of the ring a thing straight behind the hole is drawn out into,
 * and how much of the bending comes and goes with the wave that runs out through it. The hall
 * is copied from the screen, which on the notebook's Intel UHD is a millisecond of every frame
 * whatever the size of the copy (the whole picture is brought down from its antialiasing
 * first): so it is copied when the view has changed — the camera, the hole's size, the
 * picture's — and otherwise one frame in `every`, which for a hall that stands still, seen from
 * a camera that stands still, is the same picture. The wave is worked out every frame.
 */
const BENT = { reach: 10.5, ring: 4, wave: 0.08, every: 6 } as const;
/** Of every fifty points, how many keep falling in from the ring while the hole stands. */
const STREAM_SHARE = 6;
const DISC_VERTEX = /* glsl */ `
  varying vec2 vAt;
  void main() {
    // The rectangle is in radii of the horizon: the mesh's scale makes them metres.
    vAt = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const discFragment = (octaves: number): string => /* glsl */ `
  uniform sampler2D uFirst;
  uniform sampler2D uSecond;
  uniform float uTime;
  uniform float uBorn;
  uniform float uGain;
  varying vec2 vAt;

  const float R_IN = ${DISC.inner.toFixed(1)};
  const float R_OUT = ${DISC.outer.toFixed(1)};
  const float T_DISK = ${DISC.kelvin.toFixed(1)};
  const float EDGE = ${SHADOW_EDGE.toFixed(5)};
  const vec2 REACH = vec2(${LENS.across.toFixed(1)}, ${LENS.up.toFixed(1)});
  const vec2 CELLS = vec2(${LENS.columns.toFixed(1)}, ${LENS.rows.toFixed(1)});
  const vec2 SEEN = vec2(${SEEN.across.toFixed(1)}, ${SEEN.up.toFixed(1)});
  const float LEAN = ${LEAN.toFixed(2)};
  #define BH_OCTAVES ${octaves}
  #define BH_LATTICE ${LATTICE.toFixed(1)}
  ${BLACK_HOLE_NOISE}
  ${BLACK_HOLE_DISC}
  ${BLACK_HOLE_FILM}

  const float SPIN = ${SPIN.toFixed(1)};
  const float PI = 3.14159265359;
  // A knot of hot gas on its orbit: bright at its head, with the tail it leaves behind it.
  float knot(float rh, float ang, float time, float at, float pace, float lead) {
    float a = mod(ang - time * pace - lead + PI, 2.0 * PI) - PI;
    return (a < 0.0 ? exp(a * 1.1) : exp(-a * 7.0)) * exp(-pow((rh - at) / 0.5, 2.0));
  }
  // What is seen to turn: two arms of denser gas wound round the hole, and the knots.
  float turning(float rh, float ang, float time) {
    float arms = 0.5 + 0.5 * cos(2.0 * (ang - time * ${ARMS.turn.toFixed(2)}) + ${ARMS.wound.toFixed(2)} * log(max(rh, 1.0)));
    float lit = 0.35 + 1.25 * arms * arms;
${KNOTS.map((at, i) => `    lit += 2.4 * knot(rh, ang, time, ${at.toFixed(2)}, ${((SPIN * 2.2) / Math.pow(at, 1.5)).toFixed(4)}, ${(1.9 * i).toFixed(2)});`).join("\n")}
    return lit;
  }

  void main() {
    vec2 b = vAt;
    float bl = length(b);
    // The table holds the right half of the picture: the left is its mirror.
    float side = b.x < 0.0 ? -1.0 : 1.0;
    vec2 cell = vec2(abs(b.x) / REACH.x, (b.y + REACH.y) / (2.0 * REACH.y)) * (CELLS - 1.0);
    vec2 uv = (cell + 0.5) / CELLS;
    vec4 first = texture2D(uFirst, uv);
    vec4 second = texture2D(uSecond, uv);

    // Being born, the disc comes out from its inner edge, and flares as it does.
    float reach = mix(R_IN * 0.9, R_OUT + 1.5, smoothstep(0.12, 1.0, uBorn));
    float lit = smoothstep(0.05, 0.8, uBorn) * (1.0 + 0.55 * sin(3.14159 * uBorn));

    vec3 col = vec3(0.0);
    float trans = 1.0;
    // The disc as the ray meets it first, then as it meets it again behind the hole.
    float r1 = length(first.xy);
    float a1 = atan(first.y, first.x * side);
    vec4 direct = discLight(r1, a1, first.z * side * LEAN, uTime * SPIN) * (1.0 - smoothstep(reach - 1.5, reach, r1));
    if (direct.a > 0.0) direct.rgb *= turning(r1, a1, uTime);
    col += trans * direct.rgb;
    trans *= 1.0 - direct.a;
    float r2 = length(second.xy);
    float a2 = atan(second.y, second.x * side);
    vec4 around = discLight(r2, a2, second.z * side * LEAN, uTime * SPIN) * (1.0 - smoothstep(reach - 1.5, reach, r2));
    if (around.a > 0.0) around.rgb *= turning(r2, a2, uTime);
    col += trans * around.rgb;
    trans *= 1.0 - around.a;

    // Nothing comes back from inside the edge: the shadow. It opens from the middle as the hole is born.
    float soft = max(fwidth(bl), 0.004);
    float edge = EDGE * smoothstep(0.0, 0.5, uBorn);
    float shadow = (1.0 - smoothstep(edge - soft, edge + soft, bl)) * step(0.001, uBorn);
    // Light that went round the hole once more before leaving: a thin ring at the shadow's edge, brighter where the gas comes towards the eye.
    float ring = exp(-pow((bl - EDGE * 1.012) / (0.045 + soft), 2.0)) * smoothstep(0.5, 1.0, uBorn);
    col += trans * (1.0 - shadow) * vec3(1.0, 0.78, 0.5) * ring * (0.75 + 0.45 * b.x / max(bl, 0.001));
    // The light of the disc in the air round it: there is no bloom here.
    float haze = 0.03 * exp(-(b.x * b.x / (R_OUT * R_OUT * 0.42) + b.y * b.y / 5.5)) + 0.05 * exp(-bl * bl / 14.0);
    col += trans * (1.0 - shadow) * vec3(1.0, 0.5, 0.2) * haze;

    // The hall behind goes darker round it, so that it is read against the dark.
    float veil = 0.62 * exp(-(b.x * b.x / 150.0 + b.y * b.y / 42.0)) * smoothstep(0.0, 0.6, uBorn);
    // Nothing of it at the edge of what is drawn.
    float whole = 1.0 - smoothstep(0.75, 1.0, length(b / SEEN));

    vec3 light = bhFinish(col * lit * uGain) * whole;
    float cover = (1.0 - (1.0 - shadow) * trans * (1.0 - veil)) * whole;
    gl_FragColor = vec4(light, cover);
  }
`;

const LENS_VERTEX = /* glsl */ `
  varying vec2 vAt;
  varying vec2 vMid;
  varying vec4 vAxes;
  void main() {
    vAt = position.xy;
    // It faces the eye, so where a point of it is on the screen is its middle plus so much for each radius across and up.
    mat4 m = projectionMatrix * modelViewMatrix;
    vec4 mid = m * vec4(0.0, 0.0, 0.0, 1.0);
    vec4 across = m * vec4(1.0, 0.0, 0.0, 1.0);
    vec4 up = m * vec4(0.0, 1.0, 0.0, 1.0);
    vMid = mid.xy / mid.w * 0.5 + 0.5;
    vAxes = vec4(across.xy / across.w * 0.5 + 0.5 - vMid, up.xy / up.w * 0.5 + 0.5 - vMid);
    gl_Position = m * vec4(position, 1.0);
  }
`;

const LENS_FRAGMENT = /* glsl */ `
  uniform sampler2D uBehind;
  uniform float uTime;
  uniform float uBend;
  varying vec2 vAt;
  varying vec2 vMid;
  varying vec4 vAxes;

  const float EDGE = ${SHADOW_EDGE.toFixed(5)};
  const float REACH = ${BENT.reach.toFixed(1)};
  const float RING = ${BENT.ring.toFixed(1)};

  void main() {
    vec2 b = vAt;
    float bl = max(length(b), 0.001);
    // Nothing is out of place by the edge of what is drawn.
    float fade = 1.0 - smoothstep(0.42 * REACH, 0.97 * REACH, bl);
    // A slow wave runs out through it.
    float wave = 1.0 + ${BENT.wave.toFixed(3)} * sin(bl * 1.9 - uTime * 2.4) * smoothstep(EDGE, EDGE + 2.5, bl);
    // Light passing a mass is turned towards it by so much the nearer it passes: what is seen at b left from nearer the middle,
    // and inside the ring from the other side of it.
    float bend = min(RING * RING / (bl * bl), 3.4) * fade * wave * uBend;
    vec2 from = b * (1.0 - bend);
    vec3 behind = texture2D(uBehind, clamp(vMid + vAxes.xy * from.x + vAxes.zw * from.y, 0.001, 0.999)).rgb;
    // Drawn out into a ring, it is brighter there.
    behind *= 1.0 + 0.5 * exp(-pow((bl - RING) / 0.8, 2.0)) * fade * uBend;
    gl_FragColor = vec4(behind, (1.0 - smoothstep(0.9 * REACH, REACH, bl)) * step(0.001, uBend));
  }
`;

const POINT_VERTEX = /* glsl */ `
  uniform float uPulse;
  uniform float uGather;
  uniform float uFlash;
  uniform float uStream;
  uniform float uFeed;
  uniform float uSize;
  uniform vec3 uPost;
  uniform vec2 uRing;
  uniform float uPixels;
  attribute vec2 extra;
  varying float vBright;
  varying float vHot;

  const float TAU = 6.28318530718;
  const float SHADOW = ${SHADOW_EDGE.toFixed(5)};

  void main() {
    vec4 s = vec4(position, extra.x);
    float w = 0.0;
    float size = 0.0;
    vec3 p;
    if (extra.y < 0.5) {
      // Leaving the track: from the four gaps between the coils, in four streams that wind round
      // the pit's axis as they climb, tightening and quickening, and are gone at the sight.
      float lane = s.y * 4.0;
      float off = fract(lane) - 0.5;
      float start = floor(lane) * (TAU / 4.0) + off * abs(off) * 5.2;
      float k = clamp((uGather - s.w * 0.4) / 0.6, 0.0, 1.0);
      float fall = k * k * (3.0 - 2.0 * k);
      float from = uRing.x + (s.x - 0.5) * 0.46;
      float to = uSize * (0.5 + s.z * 1.7);
      float r = mix(to, from, pow(1.0 - fall, 1.35));
      float ang = start + 5.6 * pow(fall, 1.45) + (s.z - 0.5) * 0.5 * fall;
      float y = uRing.y * (1.0 - pow(fall, 1.25)) + (s.x - 0.5) * 0.26 * (1.0 - fall);
      p = vec3(cos(ang) * r, y, sin(ang) * r);
      w = (0.22 + 1.5 * fall) * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.88, 1.0, k));
      size = 0.016 + 0.02 * min(w, 2.0);
    } else if (extra.y < 1.5) {
      // The pulse: a fine thread of light from the post to the ring, its head brighter than its tail.
      float along = clamp(uPulse * 1.45 - s.x * 0.45, 0.0, 1.0);
      p = mix(uPost, vec3(uRing.x, uRing.y, 0.0), along) + (vec3(s.y, s.z, s.w) - 0.5) * 0.035;
      w = (0.16 + 0.5 * (1.0 - s.x)) * smoothstep(0.0, 0.06, along) * (1.0 - smoothstep(0.86, 1.0, along)) * step(0.0, uPulse) * step(uPulse, 1.0);
      size = 0.016 + 0.02 * min(w, 2.0);
    } else if (extra.y < 2.5) {
      // Where they all arrive: the light closing on the sight, before it goes dark.
      p = vec3(0.0);
      w = uFlash * 1.6;
      size = 0.16 + 0.5 * uFlash;
    } else {
      // While it stands: a thin stream that keeps leaving the four gaps, winds up round the pit's
      // axis and joins the disc between its inner edge and its middle — each point again and again.
      float lane = s.y * 4.0;
      float start = floor(lane) * (TAU / 4.0) + (fract(lane) - 0.5) * 0.5;
      float k = fract(uStream * (0.15 + 0.08 * s.z) + s.w);
      float fall = k * k * (3.0 - 2.0 * k);
      float from = uRing.x + (s.x - 0.5) * 0.3;
      float to = uSize * (3.0 + s.z * 4.5);
      float r = mix(to, from, pow(1.0 - fall, 1.35));
      float ang = start + 5.2 * pow(fall, 1.45);
      float y = uRing.y * (1.0 - pow(fall, 1.25)) + (s.x - 0.5) * 0.2 * (1.0 - fall);
      p = vec3(cos(ang) * r, y, sin(ang) * r);
      w = uFeed * (0.1 + 0.42 * fall) * smoothstep(0.0, 0.1, k) * (1.0 - smoothstep(0.84, 1.0, k));
      size = 0.014 + 0.016 * min(w, 2.0);
      // What goes round behind the hole is not seen through its shadow.
      vec4 mid = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vec4 here = modelViewMatrix * vec4(p, 1.0);
      float off = length(here.xy * (mid.z / min(here.z, -0.01)) - mid.xy);
      w *= max(step(mid.z, here.z), smoothstep(uSize * SHADOW, uSize * SHADOW * 1.25, off));
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(size * uPixels / max(0.1, -mv.z), 1.0, 96.0);
    vBright = w;
    vHot = smoothstep(0.8, 1.7, w);
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  uniform float uGain;
  varying float vBright;
  varying float vHot;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float a = exp(-dot(c, c) * 12.8) - 0.04;
    if (a <= 0.0 || vBright <= 0.0) discard;
    vec3 colour = mix(vec3(1.0, 0.5, 0.19), vec3(1.0, 0.9, 0.68), vHot);
    gl_FragColor = vec4(colour * a * vBright * uGain, 1.0);
  }
`;

/** What the visitor has done at the exercise: handed in every frame by whoever runs the floor. */
export interface HoleState {
  /** Whether somebody is at it. */
  readonly active: boolean;
  /** The radius of the horizon Python returned for the mass last run, in kilometres; null before any run. */
  readonly radius: number | null;
  /** How many times it has been run since the exercise was opened: each is a formation, or a change of size. */
  readonly runs: number;
  /** Whether it is the core's own cloud that falls into it (neural/NeuralCore.ts): then no other points leave the ring as it is formed. */
  readonly fed?: boolean;
}

const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** How big the hole is in the hall for a radius of its horizon: metres for kilometres, the same for every mass. */
export function holeSize(radiusKm: number): number {
  return Math.max(0, radiusKm) * HOLE.metresPerKm;
}

export class Hole {
  readonly root = new Group();
  private readonly discGeometry: CircleGeometry;
  private discMaterial: ShaderMaterial;
  private octaves = OCTAVES.medium;
  private readonly disc: Mesh;
  private readonly pointGeometry: BufferGeometry;
  private readonly pointMaterial: ShaderMaterial;
  private readonly points: Points;
  private readonly lensGeometry: CircleGeometry;
  private readonly lensMaterial: ShaderMaterial;
  private readonly bent: Mesh;
  /** The hall as drawn so far, where the hole is: made the first time it is wanted, and again when the picture changes size. */
  private behind: FramebufferTexture | null = null;
  /** Whether the copy has been tried, and whether this machine refused it: then the hall is not bent. */
  private copied = false;
  private refused = false;
  private readonly corner = new Vector3();
  /** The view the hall was last copied from (the camera's place and lens, the rectangle copied), and how many frames ago. */
  private readonly view = new Float32Array(36);
  private readonly viewNow = new Float32Array(36);
  private since = Infinity;
  private readonly textures: DataTexture[] = [];
  private readonly lattice: Data3DTexture;
  private readonly buffer = new Vector2();
  private readonly turn = new Quaternion();
  private readonly rolled = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), HOLE_ROLL);
  private readonly uniforms = {
    uFirst: { value: null as DataTexture | null },
    uSecond: { value: null as DataTexture | null },
    uLattice: { value: null as Data3DTexture | null },
    uTime: { value: 7.3 },
    uBorn: { value: 0 },
    uGain: { value: 1.25 },
  };
  private clock = 0;
  private runs = 0;
  /** When the run under way began (its own clock), or a negative number; and whether it forms the hole or changes its size. */
  private started = -1;
  private growing = false;
  /** The horizon's radius in metres of the hall: now, where the change began, and where it is going. */
  private size = 0;
  private sizeFrom = 0;
  private sizeTo = 0;
  private born = 0;
  private bornFrom = 0;
  private glow = 0;
  /** How much of the stream from the ring there is, 0 to 1: it is there while the hole stands. */
  private feed = 0;
  /** How far the camera has come in on the first hole of this visit to the exercise: it does not go back out for the next. */
  private came = 0;
  private on = 0;
  /** Whether the table of light is wanted: somebody is near, or at the exercise. */
  private wanted = false;
  /** Whether the run under way is fed by the core's cloud. */
  private fed = false;
  /** How many runs have begun, ever: tests and tools read it. */
  formations = 0;

  constructor(
    floorY: number,
    private readonly calm: boolean,
  ) {
    this.root.name = "Lab:Hole";
    this.root.position.set(HOLE.x, floorY + HOLE.y, HOLE.z);

    const cells = new Uint8Array(LATTICE * LATTICE * LATTICE);
    const cell = seeded(9127);
    for (let i = 0; i < cells.length; i += 1) cells[i] = Math.floor(cell() * 256);
    this.lattice = new Data3DTexture(cells, LATTICE, LATTICE, LATTICE);
    this.lattice.format = RedFormat;
    this.lattice.type = UnsignedByteType;
    this.lattice.minFilter = LinearFilter;
    this.lattice.magFilter = LinearFilter;
    this.lattice.wrapS = RepeatWrapping;
    this.lattice.wrapT = RepeatWrapping;
    this.lattice.wrapR = RepeatWrapping;
    this.lattice.generateMipmaps = false;
    this.lattice.unpackAlignment = 1;
    this.lattice.needsUpdate = true;
    this.uniforms.uLattice.value = this.lattice;

    this.discGeometry = new CircleGeometry(1, 64);
    this.discGeometry.scale(SEEN.across, SEEN.up, 1);
    this.discMaterial = this.makeDisc(OCTAVES.medium);
    this.disc = new Mesh(this.discGeometry, this.discMaterial);
    this.disc.name = "Hole:disc";
    this.disc.frustumCulled = false;
    this.disc.visible = false;
    // After the cables of the six and the plates over the heads of the people of the floor: they are behind it.
    this.disc.renderOrder = 8;
    // It faces the eye, whichever eye draws it.
    this.disc.onBeforeRender = (_renderer, _scene, camera) => {
      this.root.getWorldQuaternion(this.turn).invert();
      this.disc.quaternion.copy(this.turn).multiply(camera.quaternion).multiply(this.rolled);
      this.disc.updateMatrixWorld();
    };

    // The hall behind, bent: drawn after everything behind the disc and before it.
    this.lensGeometry = new CircleGeometry(BENT.reach, 48);
    this.lensMaterial = new ShaderMaterial({
      uniforms: { uBehind: { value: null as FramebufferTexture | null }, uTime: this.uniforms.uTime, uBend: { value: 0 } },
      vertexShader: LENS_VERTEX,
      fragmentShader: LENS_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.bent = new Mesh(this.lensGeometry, this.lensMaterial);
    this.bent.name = "Hole:lens";
    this.bent.frustumCulled = false;
    this.bent.visible = false;
    this.bent.renderOrder = 7.9;
    this.bent.onBeforeRender = (renderer, _scene, camera) => {
      this.root.getWorldQuaternion(this.turn).invert();
      this.bent.quaternion.copy(this.turn).multiply(camera.quaternion);
      this.bent.updateMatrixWorld();
      // Without a picture of the hall there is nothing to bend: it is drawn as it is.
      this.lensMaterial.uniforms.uBend!.value = this.capture(renderer, camera) ? smooth((this.born - 0.2) / 0.7) : 0;
    };

    const count = POINTS.high;
    const seeds = new Float32Array(count * 3);
    const extra = new Float32Array(count * 2);
    const random = seeded(4410);
    for (let i = 0; i < count; i += 1) {
      seeds[i * 3] = random();
      seeds[i * 3 + 1] = random();
      seeds[i * 3 + 2] = random();
      extra[i * 2] = random();
      // The first of them is the light at the sight; then, of every fifty, a few are the pulse and a few the stream of the standing hole.
      extra[i * 2 + 1] = i === 0 ? 2 : i % 50 < PULSE_SHARE ? 1 : i % 50 < PULSE_SHARE + STREAM_SHARE ? 3 : 0;
    }
    this.pointGeometry = new BufferGeometry();
    this.pointGeometry.setAttribute("position", new BufferAttribute(seeds, 3));
    this.pointGeometry.setAttribute("extra", new BufferAttribute(extra, 2));
    // The points are in the pit's own frame, about the sight: where the pulse leaves the post
    // from, and the ring they leave (how far out, how far under the sight).
    const post = new Vector3(POST.x - HOLE.x, POST.height - HOLE.y, POST.z - HOLE.z);
    this.pointMaterial = new ShaderMaterial({
      uniforms: {
        uPulse: { value: -1 },
        uGather: { value: 0 },
        uFlash: { value: 0 },
        uStream: { value: 0 },
        uFeed: { value: 0 },
        uSize: { value: 0.2 },
        uPost: { value: post },
        uRing: { value: new Vector2(RING.radius, RING.y - HOLE.y) },
        uPixels: { value: 900 },
        uGain: { value: GAIN.medium },
      },
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.points = new Points(this.pointGeometry, this.pointMaterial);
    this.points.name = "Hole:matter";
    this.points.frustumCulled = false;
    this.points.renderOrder = 9;
    this.points.visible = false;
    // How big a point is on the screen depends on the picture it is drawn into.
    this.points.onBeforeRender = (renderer, _scene, camera) => {
      const fov = (camera as PerspectiveCamera).fov ?? 46;
      this.pointMaterial.uniforms.uPixels!.value = renderer.getDrawingBufferSize(this.buffer).y / (2 * Math.tan((fov * Math.PI) / 360));
    };
    this.geometrySetTier("medium");
    this.root.add(this.bent, this.disc, this.points);
  }

  /**
   * The hall as it has been drawn so far, copied where the lens is. Only for the picture on the
   * screen (a drawing into a texture has no hall behind it to read), and only the rectangle the
   * lens covers. Returns false where there is none to bend.
   */
  private capture(renderer: WebGLRenderer, camera: Camera): boolean {
    if (this.refused || renderer.getRenderTarget() !== null) return false;
    const picture = renderer.getDrawingBufferSize(this.buffer);
    const width = Math.floor(picture.x);
    const height = Math.floor(picture.y);
    if (width < 2 || height < 2) return false;
    if (!this.behind || this.behind.image.width !== width || this.behind.image.height !== height) {
      this.behind?.dispose();
      this.behind = new FramebufferTexture(width, height);
      this.since = Infinity;
      this.behind.minFilter = LinearFilter;
      this.behind.magFilter = LinearFilter;
      this.behind.generateMipmaps = false;
      renderer.initTexture(this.behind);
      this.lensMaterial.uniforms.uBehind!.value = this.behind;
    }
    let x0 = width;
    let x1 = 0;
    let y0 = height;
    let y1 = 0;
    for (let i = 0; i < 4; i += 1) {
      this.corner.set(i % 2 === 0 ? -BENT.reach : BENT.reach, i < 2 ? -BENT.reach : BENT.reach, 0).applyMatrix4(this.bent.matrixWorld).project(camera);
      if (!(Math.abs(this.corner.z) <= 1)) {
        // Part of it is behind the eye: all of the picture, then.
        x0 = 0;
        x1 = width;
        y0 = 0;
        y1 = height;
        break;
      }
      const x = (this.corner.x * 0.5 + 0.5) * width;
      const y = (this.corner.y * 0.5 + 0.5) * height;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    x0 = Math.max(0, Math.floor(x0) - 2);
    y0 = Math.max(0, Math.floor(y0) - 2);
    x1 = Math.min(width, Math.ceil(x1) + 2);
    y1 = Math.min(height, Math.ceil(y1) + 2);
    if (x1 <= x0 || y1 <= y0) return false;
    // The same view as the last copy, and not long ago: the copy is still the hall.
    const now = this.viewNow;
    now.set(camera.matrixWorld.elements, 0);
    now.set(camera.projectionMatrix.elements, 16);
    now[32] = x0;
    now[33] = y0;
    now[34] = x1;
    now[35] = y1;
    let same = this.copied && this.since < BENT.every;
    for (let i = 0; same && i < now.length; i += 1) same = Math.abs(now[i]! - this.view[i]!) < 1e-5;
    if (same) {
      this.since += 1;
      return true;
    }
    this.view.set(now);
    this.since = 1;
    const gl = renderer.getContext();
    const handle = (renderer.properties.get(this.behind) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!handle) return false;
    // The first time, whether the machine took it is asked (once: the question waits for the graphics card).
    if (!this.copied) gl.getError();
    renderer.state.bindTexture(gl.TEXTURE_2D, handle);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x0, y0, x1 - x0, y1 - y0);
    renderer.state.unbindTexture();
    if (!this.copied) {
      this.copied = true;
      if (gl.getError() !== gl.NO_ERROR) {
        this.refused = true;
        return false;
      }
    }
    return true;
  }

  private makeDisc(octaves: number): ShaderMaterial {
    return new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: DISC_VERTEX,
      fragmentShader: discFragment(octaves),
      transparent: true,
      depthWrite: false,
      // Its light is added to the hall's, and what it covers of the hall is taken away: the shadow covers all of it.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: OneFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
    });
  }

  private geometrySetTier(tier: QualityTier): void {
    this.pointGeometry.setDrawRange(0, POINTS[tier]);
    this.pointMaterial.uniforms.uGain!.value = GAIN[tier];
  }

  /** Somebody is near the railing: the table of light is begun, a little a frame. */
  prepare(): void {
    this.wanted = true;
  }

  /** Whether the table of light is made and handed to the graphics card. */
  get ready(): boolean {
    return this.textures.length === 2;
  }

  /** The table, as textures: made once it is whole. With `now`, what is left of it is done at once. */
  private lens(now: boolean): boolean {
    if (this.ready) return true;
    if (!buildLens(now ? Infinity : 2)) return false;
    const table = lensTable();
    for (const data of [table.first, table.second]) {
      const half = new Uint16Array(data.length);
      for (let i = 0; i < data.length; i += 1) half[i] = DataUtils.toHalfFloat(data[i]!);
      const texture = new DataTexture(half, LENS.columns, LENS.rows, RGBAFormat, HalfFloatType);
      texture.minFilter = LinearFilter;
      texture.magFilter = LinearFilter;
      texture.wrapS = ClampToEdgeWrapping;
      texture.wrapT = ClampToEdgeWrapping;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;
      this.textures.push(texture);
    }
    this.uniforms.uFirst.value = this.textures[0]!;
    this.uniforms.uSecond.value = this.textures[1]!;
    return true;
  }

  /** How much of itself it is, 0 to 1. */
  get presence(): number {
    return this.born;
  }

  /** The horizon's radius in metres of the hall, as it is drawn now. */
  get drawn(): number {
    return this.born > 0 ? this.size : 0;
  }

  /** How far the hall is hushed for it, 0 to 1 — a little with the exercise open, wholly once it is run: its daylight, the gallery's panel. */
  get hush(): number {
    return this.on;
  }

  /** How much of its light is on the hall, 0 and up (the largest hole lights it most). */
  get light(): number {
    return this.glow * this.born * (0.45 + 0.55 * Math.min(1, this.size / HOLE_LARGEST));
  }

  /** How far the first hole of this visit to the exercise has come, 0 to 1; it stays at 1 for the next. */
  get settled(): number {
    return this.calm ? 1 : this.came;
  }

  /** Whether a run is under way: the pulse, the spiral, the birth, the change of size. */
  get forming(): boolean {
    return this.started >= 0;
  }

  /** A run begins: Python has returned `radius` kilometres. */
  private begin(radius: number): void {
    const size = holeSize(radius);
    this.formations += 1;
    this.sizeTo = size;
    if (this.calm) {
      // Nothing moves: it is there, at its size, lit.
      this.size = size;
      this.born = 1;
      this.glow = 1;
      this.started = -1;
      return;
    }
    this.started = this.clock;
    // Another mass while it is there: it grows, or shrinks, to it. The same one, or none yet: it is formed.
    this.growing = this.born > 0.6 && Math.abs(size - this.size) > 1e-4;
    this.sizeFrom = this.size;
    this.bornFrom = this.born;
    if (!this.growing && this.born <= 0) this.size = size;
  }

  /** One frame. Returns true the frame a run begins (the ring is charged, the arms draw back). */
  update(delta: number, state: HoleState): boolean {
    if (!this.calm) {
      this.clock += delta;
      this.uniforms.uTime.value += delta;
    }
    const towards = (now: number, target: number, seconds: number) => (this.calm ? target : now + Math.sign(target - now) * Math.min(Math.abs(target - now), delta / seconds));
    this.on = towards(this.on, state.active ? (this.sizeTo > 0 ? 1 : 0.4) : 0, 0.7);
    if (state.active) this.wanted = true;

    let began = false;
    if (state.runs !== this.runs) {
      this.runs = state.runs;
      if (state.active && state.runs > 0 && state.radius !== null) {
        this.fed = state.fed === true;
        this.begin(state.radius);
        began = true;
      }
    }

    const points = this.pointMaterial.uniforms;
    if (!this.calm) points.uStream!.value += delta;
    // The stream is there while the hole stands, and while it grows: not while it is formed, and never for somebody who asked for less movement.
    const standing = state.active && this.born > 0.9 && (this.started < 0 || this.growing);
    this.feed = this.calm ? 0 : towards(this.feed, standing ? 1 : 0, standing ? 0.9 : 0.35);
    points.uFeed!.value = this.feed;
    let matter = false;
    if (!state.active) {
      // Left: it closes on itself and is gone, wherever it had got to.
      this.started = -1;
      this.born = towards(this.born, 0, LEAVING);
      this.glow = towards(this.glow, 0, LEAVING);
      if (this.born <= 0) {
        this.size = 0;
        this.sizeTo = 0;
      }
    } else if (this.started >= 0) {
      const t = this.clock - this.started;
      points.uPulse!.value = t / FORMING.pulse;
      if (this.growing) {
        this.size = this.sizeFrom + (this.sizeTo - this.sizeFrom) * smooth(t / GROWING);
        this.born = Math.max(this.born, towards(this.born, 1, 0.5));
        this.glow = towards(this.glow, 1, 0.8);
        points.uGather!.value = t / (GROWING * 0.85);
        points.uFlash!.value = 0;
        matter = t < GROWING * 0.9;
        if (t >= GROWING) this.started = -1;
      } else {
        if (t < FORMING.dark) {
          // What was there closes as the pulse goes out.
          this.born = this.bornFrom * (1 - smooth(t / FORMING.pulse));
          this.glow = Math.min(this.glow, this.born);
        } else {
          this.size = this.sizeTo;
          this.born = smooth((t - FORMING.dark) / (FORMING.born - FORMING.dark));
          // Its copper reaches the railing and the arms as the disc opens.
          this.glow = smooth((t - FORMING.dark - 0.35) / (FORMING.born - FORMING.dark - 0.35));
        }
        // The points leave the ring once the pulse has reached it, and the last is at the sight as it goes dark.
        points.uGather!.value = this.fed ? 0 : (t - FORMING.pulse) / (FORMING.dark - FORMING.pulse);
        points.uFlash!.value = smooth((t - FORMING.converge + 0.2) / (FORMING.dark - FORMING.converge + 0.2)) * (1 - smooth((t - FORMING.dark) / 0.3));
        matter = t < FORMING.dark + 0.3;
        if (t >= FORMING.born) this.started = -1;
      }
    }
    this.came = state.active ? Math.max(this.came, this.glow) : towards(this.came, 0, LEAVING);
    // The table of light: a little a frame while somebody is near; whole by the time the disc is born.
    if (this.wanted && !this.ready) this.lens(this.born > 0);
    const seen = this.born > 0.001 && this.ready;
    this.disc.visible = seen;
    this.bent.visible = seen;
    if (seen) {
      this.uniforms.uBorn.value = this.born;
      this.disc.scale.setScalar(Math.max(1e-4, this.size));
      this.bent.scale.setScalar(Math.max(1e-4, this.size));
    }
    // The points are there for the run, and after it for the stream alone.
    const stream = this.feed > 0.001;
    this.points.visible = matter || stream;
    if (matter || stream) points.uSize!.value = Math.max(0.05, this.growing || !matter ? this.size : this.sizeTo);
    this.root.visible = seen || matter || stream;
    return began;
  }

  setTier(tier: QualityTier): void {
    this.geometrySetTier(tier);
    if (OCTAVES[tier] === this.octaves) return;
    this.octaves = OCTAVES[tier];
    const next = this.makeDisc(this.octaves);
    this.discMaterial.dispose();
    this.discMaterial = next;
    this.disc.material = next;
  }

  dispose(): void {
    this.discGeometry.dispose();
    this.discMaterial.dispose();
    this.pointGeometry.dispose();
    this.pointMaterial.dispose();
    this.lensGeometry.dispose();
    this.lensMaterial.dispose();
    this.behind?.dispose();
    this.behind = null;
    for (const texture of this.textures) texture.dispose();
    this.textures.length = 0;
    this.lattice.dispose();
    this.root.clear();
  }
}
