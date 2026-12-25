import { BufferAttribute, BufferGeometry, Color, Group, Mesh, ShaderMaterial } from "three";
import { HQ, STAIRS_BOTTOM_Z, type Vec3 } from "@/game/world/layout";

/**
 * The first step lights the way (24 Dec 2026, Rick's brief "Fachada e térreo", 02). As the visitor sets out, a short
 * stretch of the two lines of light in the plaza turns amber at their feet and runs ahead of them to the stairs; it goes up
 * the first three edges, in from the lines to the middle, and dies away. Once to a visit, and by itself: nobody waits for
 * it, and it goes on whether they stop, run or turn round.
 *
 * No lamp is lit for it. The lines are the building's own mesh and stay as they are; this is one mesh of bands laid over
 * them and over the edges, every point of which knows when the light comes to it, and it is drawn only while it runs.
 */
export const ARRIVAL_LIGHT = {
  /** From the visitor's feet to the first step (seconds), however far that is: the further, the faster it goes. */
  run: 0.62,
  /** From one edge of the stairs to the next one up, and along an edge from the line to the middle (seconds). */
  climb: 0.1,
  edge: 0.26,
  /** How long an edge takes to go out behind it (seconds). */
  out: 0.42,
  /** How much of a line is alight at a time (metres). It never sets out from nearer the stairs than this. */
  trail: 4,
  edges: 3,
  /** For somebody who asked for less movement: how long the lines and the edges are lit, all at once and still (seconds). */
  still: 1.6,
} as const;

/** How long all of it takes (seconds): from anywhere on the plaza the same, 1.5. */
export const ARRIVAL_SECONDS = ARRIVAL_LIGHT.run + ARRIVAL_LIGHT.climb * (ARRIVAL_LIGHT.edges - 1) + ARRIVAL_LIGHT.edge + ARRIVAL_LIGHT.out;

/** A frame longer than this is the machine standing still, and the light stands still with it: its end is always seen. */
const LONGEST = 0.1;
/** It sets out slowly and gathers speed: going away from whoever looks, at one pace it would leap from their feet and then crawl. */
const GATHERS = 1.6;

/** How far before the first step the light sets out from (metres), for a visitor who stands at `z`. */
export const setsOutFrom = (z: number): number => Math.min(HQ.axisLights.farZ - STAIRS_BOTTOM_Z, Math.max(ARRIVAL_LIGHT.trail, z - STAIRS_BOTTOM_Z));

/**
 * Where the light is on the lines, so many seconds after it set out `from` metres before the first step: how far before the
 * step still. Past it (under 0) it is on the stairs, and what is left of its trail goes by at the pace it came with.
 */
export function aheadAt(from: number, seconds: number): number {
  const along = Math.max(0, seconds) / ARRIVAL_LIGHT.run;
  if (along <= 1) return from * (1 - along ** GATHERS);
  return -(along - 1) * Math.max(from * GATHERS, ARRIVAL_LIGHT.trail * 2);
}

/** How far the tread stands out over its riser (tools/world/build_exterior.py). */
const NOSE = 0.03;
/** Clear of the stone, and of the white lines (6 mm over it), by a hair more than the depth buffer needs across the plaza. */
const PROUD = 0.008;
const HAIR = 0.003;
/** Half the width of the line of light itself: a little more than the white one it covers; and how far its glow goes on the stone. */
const LINE = 0.042;
const GLOW = 0.5;
/** How far past the line the light fades out along an edge, the other way from the middle (metres). */
const PAST = 0.9;

/** One corner of a band: where it is; metres before the first step (-1 on the stairs) and seconds after it; metres across from the middle of the line; and how strong the light is. */
type Corner = readonly [at: Vec3, before: number, after: number, across: number, strong: number];

/** The three edges, from the lowest: the height of the tread, and how far out its nosing is. */
export function arrivalEdges(): readonly { readonly y: number; readonly z: number }[] {
  const { podium, stairs } = HQ;
  return Array.from({ length: ARRIVAL_LIGHT.edges }, (_, index) => {
    const step = stairs.risers - 1 - index;
    return { y: podium.height - stairs.rise * step, z: podium.frontZ + stairs.tread * step + NOSE };
  });
}

/** The bands of light: along the two lines, on over the last of the paving, up the steps at their end, and in along the three edges. */
export function arrivalGeometry(): BufferGeometry {
  const corners: Corner[] = [];
  /** A band between two ends, each given by its two corners, wound to face the visitor and the sky. */
  const band = (a: readonly [Corner, Corner], b: readonly [Corner, Corner]) => corners.push(a[0], a[1], b[1], a[0], b[1], b[0]);
  const { axisLights, stairs } = HQ;
  const edges = arrivalEdges();
  for (const side of [-1, 1] as const) {
    const x = side * axisLights.x;
    /** The two corners of a band's end that lies across a line, `half` to each side of it. */
    const across = (y: number, z: number, half: number, before: number, after: number): readonly [Corner, Corner] => [
      [[x - half, y, z], before, after, -half, 1],
      [[x + half, y, z], before, after, half, 1],
    ];
    const foot = edges[0]!.z - NOSE + HAIR;
    band(across(PROUD, axisLights.farZ, GLOW, axisLights.farZ - STAIRS_BOTTOM_Z, 0), across(PROUD, foot, GLOW, 0, 0));

    edges.forEach(({ y, z }, index) => {
      const after = index * ARRIVAL_LIGHT.climb;
      // Up the riser, and over the tread to the next one: the way from an edge to the one above it.
      const riser = z - NOSE + HAIR;
      band(across(y - stairs.rise + HAIR, riser, LINE, -1, index === 0 ? 0 : after - ARRIVAL_LIGHT.climb * 0.24), across(y, riser, LINE, -1, after));
      if (index < edges.length - 1) band(across(y + HAIR, z, LINE, -1, after), across(y + HAIR, z - NOSE - stairs.tread, LINE, -1, after + ARRIVAL_LIGHT.climb * 0.76));

      // Along the edge, as if it were unfolded: in on the tread, down the nosing, down the riser under it.
      const ends: readonly (readonly [x: number, after: number, strong: number])[] = [
        [side * (axisLights.x + PAST), after + (ARRIVAL_LIGHT.edge * PAST) / axisLights.x, 0],
        [x, after, 1],
        [0, after + ARRIVAL_LIGHT.edge, 1],
      ];
      const folds: readonly (readonly [from: readonly [y: number, z: number, across: number], to: readonly [y: number, z: number, across: number]])[] = [
        [[y + HAIR, z - stairs.tread, stairs.tread], [y + HAIR, z, 0]],
        [[y, z + HAIR, 0], [y - NOSE, z + HAIR, NOSE]],
        [[y - NOSE, riser, NOSE], [y - stairs.rise, riser, stairs.rise]],
      ];
      for (const [upper, lower] of folds) {
        for (let next = 1; next < ends.length; next += 1) {
          const at = ([ex, late, strong]: (typeof ends)[number]): readonly [Corner, Corner] => [
            [[ex, upper[0], upper[1]], -1, late, upper[2], strong],
            [[ex, lower[0], lower[1]], -1, late, lower[2], strong],
          ];
          const [a, b] = [at(ends[next - 1]!), at(ends[next]!)];
          // The same way round on both sides of the axis.
          if (side < 0) band(a, b);
          else band(b, a);
        }
      }
    });
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(corners.flatMap(([at]) => [...at])), 3));
  geometry.setAttribute("aWay", new BufferAttribute(new Float32Array(corners.flatMap(([, before, after, across, strong]) => [before, after, across, strong])), 4));
  return geometry;
}

/** Amber for what the light leaves behind, and for its head nearly the orange of the house. */
const AMBER = new Color("#ffa63d");
const HEAD = AMBER.clone().lerp(new Color("#ff4f00"), 0.8);

const lightOf = (): ShaderMaterial =>
  new ShaderMaterial({
    name: "arrival-light",
    uniforms: {
      uFrom: { value: 0 },
      uAhead: { value: 0 },
      uSince: { value: 0 },
      uStill: { value: 0 },
      uShown: { value: 0 },
      uAmber: { value: AMBER },
      uHead: { value: HEAD },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aWay; // metres before the first step (-1 on the stairs), seconds after it, metres across, how strong
      uniform float uFrom;
      uniform float uAhead;
      uniform float uSince;
      uniform float uStill;
      varying vec4 vWay; // how far behind the light's head (1: gone), metres across, how strong, and how much of a glow
      varying float vIn; // metres in from where it set out
      void main() {
        float stairs = step( aWay.x, -0.5 );
        float behind = mix( ( aWay.x - uAhead ) / ${ARRIVAL_LIGHT.trail.toFixed(1)}, ( uSince - aWay.y ) / ${ARRIVAL_LIGHT.out.toFixed(2)}, stairs );
        // Lit all together and still, the edges have to be told from one another: less of a glow on what is between them.
        vWay = vec4( mix( behind, 0.3, uStill ), aWay.zw, mix( 0.42, mix( 0.74, 0.3, uStill ), stairs ) );
        vIn = mix( uFrom - aWay.x, 1.0, max( stairs, uStill ) );
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      }`,
    fragmentShader: /* glsl */ `
      uniform float uShown;
      uniform float uStill;
      uniform vec3 uAmber;
      uniform vec3 uHead;
      varying vec4 vWay;
      varying float vIn;
      void main() {
        // Its glow on the stone comes a little after the line itself: the light has a head, and not a front.
        float off = abs( vWay.y );
        float behind = vWay.x - 0.35 * off;
        if ( behind < -0.05 || behind > 1.0 || vIn < 0.0 ) discard;
        // Never thinner than the pixel it falls on: across the plaza it would break into dashes.
        float line = 1.0 - smoothstep( ${LINE.toFixed(3)}, ${LINE.toFixed(3)} + max( 0.006, fwidth( vWay.y ) ), off );
        float glow = max( 0.0, 1.0 - off / ${GLOW.toFixed(2)} );
        float lit = max( line, glow * glow * vWay.w );
        // Whole behind its head, and out a little at a time after that; still, it is all there at once.
        float there = smoothstep( -0.05, 0.0, behind ) * ( 1.0 - smoothstep( 0.35, 1.0, behind ) ) * smoothstep( 0.0, 0.5, vIn );
        there = mix( there, 0.95, uStill );
        vec3 colour = mix( uHead, uAmber, smoothstep( 0.04, 0.5, behind ) );
        gl_FragColor = vec4( colour, lit * there * vWay.z * uShown );
        #include <colorspace_fragment>
      }`,
    // The colour of the house is a colour and not a quantity of light: past the tone curve, as the lobby's way is (lobby/floorWay.ts).
    toneMapped: false,
    transparent: true,
    depthWrite: false,
    // Over the white lines, which stand on the same stone with half as much.
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

export class ArrivalLight {
  readonly root = new Group();
  private readonly material = lightOf();
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** Seconds since it set out; null while it is not running. */
  private clock: number | null = null;
  private done = false;
  private from = 0;
  private still = false;

  constructor() {
    this.root.name = "Arrival";
    this.mesh = new Mesh(arrivalGeometry(), this.material);
    this.mesh.name = "Arrival:light";
    this.mesh.visible = false;
    this.root.add(this.mesh);
  }

  /** The visitor has taken their first step, at `z`. Asked again it changes nothing, until `reset`. */
  begin(z: number, calm: boolean): void {
    if (this.clock !== null || this.done) return;
    this.clock = 0;
    this.still = calm;
    this.from = setsOutFrom(z);
    this.material.uniforms.uFrom!.value = this.from;
    this.material.uniforms.uStill!.value = calm ? 1 : 0;
    this.mesh.visible = true;
    this.show(0);
  }

  /** Whoever comes in again is met again: it may run once more. */
  reset(): void {
    this.clock = null;
    this.done = false;
    this.mesh.visible = false;
  }

  update(delta: number): void {
    if (this.clock === null) return;
    this.clock += Math.min(LONGEST, Math.max(0, delta));
    if (this.clock < this.seconds) {
      this.show(this.clock);
      return;
    }
    this.clock = null;
    this.done = true;
    this.mesh.visible = false;
  }

  private get seconds(): number {
    return this.still ? ARRIVAL_LIGHT.still : ARRIVAL_SECONDS;
  }

  private show(clock: number): void {
    const { uniforms } = this.material;
    uniforms.uAhead!.value = aheadAt(this.from, clock);
    uniforms.uSince!.value = clock - ARRIVAL_LIGHT.run;
    // Lit all at once it comes up and goes, softly; running, it brings its own beginning and end.
    uniforms.uShown!.value = this.still ? Math.min(1, clock / 0.25, (ARRIVAL_LIGHT.still - clock) / 0.45) : 1;
  }

  /** Before it, how far it has gone (0 to 1), or after it: tests and tools read it. */
  get report(): string {
    if (this.clock === null) return this.done ? "done" : "idle";
    return (this.clock / this.seconds).toFixed(2);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.root.clear();
  }
}
