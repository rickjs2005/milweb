import { BufferAttribute, BufferGeometry, CustomBlending, Group, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial, type Camera, type PerspectiveCamera, type WebGLRenderer, Vector2 } from "three";
import { HQ, type Vec3 } from "@/game/world/layout";
import { ARCH_LEFT, ARCH_OPENING, ARCH_RIGHT, DEPTH, insideOutline, WING, WING_GLASS, type Point2 } from "@/game/world/layout/massing";
import { inMiniature, MODEL } from "./plan";

/**
 * The Lab decided on, seen on the miniature (24 Dec 2026, Rick's brief "MilWeb Neural Core"): a wave of
 * points — the Lab's own way of showing anything — comes over the building's two gables from the visitor's
 * left, each point flying in to its place on them, bright as it lands; and it goes as it came. After it
 * the miniature is what it was. One wave to a choice, whoever it was made with; a change of mind puts it out.
 *
 * The points are the miniature's: the outlines it is built from (layout/massing.ts), taken along its
 * roofs, over the glass and down the two slabs. Nothing of the Lab is fetched or made for it.
 */
export const WAVE = {
  /** How long it takes, from the first point in the air to the last one gone (seconds). */
  seconds: 1.4,
  /** How long its front takes to go over the two gables, and how long before landing a point is seen coming. */
  front: 0.86,
  flight: 0.34,
  /** Asked for less movement: every point in its place, coming up and going, with no front and no flight. */
  calm: 1.1,
  /** A change of mind: how long what is lit takes to go. */
  out: 0.18,
  points: { usual: 2600, plain: 1500 },
} as const;

/** The same numbers every time (mulberry32). */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where a point lands (metres of the room), and how far along the wave that is (0 its first, 1 its last). */
export interface WavePoints {
  readonly position: Float32Array;
  readonly along: Float32Array;
}

/** The points of the wave, on the miniature's two gables. */
export function wavePoints(count: number, seed = 0x04ab): WavePoints {
  const random = seeded(seed);
  const { podium, wing } = HQ;
  const [wingWest, wingEast, eastTop, apex, westTip] = WING as readonly [Point2, Point2, Point2, Point2, Point2];
  const under: Point2 = [wing.apexX, wing.apexY - wing.roof];
  const [leftIn, rightIn, apexIn] = ARCH_OPENING as readonly [Point2, Point2, Point2];
  // Proud of the face it lies on by a hand of the building: five millimetres of the room.
  const proud = 0.13;
  const list: { readonly weight: number; readonly put: () => Vec3 }[] = [];
  const line = (a: Vec3, b: Vec3, dense: number) =>
    list.push({
      weight: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * dense,
      put: () => {
        const t = random();
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      },
    });
  /** A face towards the room, its points in rows. */
  const face = (points: readonly Point2[], z: number, dense: number, pitch: number) => {
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    list.push({
      weight: (x1 - x0) * (y1 - y0) * 0.5 * dense,
      put: () => {
        for (let tries = 0; tries < 80; tries += 1) {
          const [x, y] = [x0 + Math.round((random() * (x1 - x0)) / pitch) * pitch, y0 + Math.round((random() * (y1 - y0)) / pitch) * pitch];
          if (insideOutline(points, x, y)) return [x, y, z];
        }
        return [points[0]![0], points[0]![1], z];
      },
    });
  };
  /** A roof: the slope between two corners, back into the depth. */
  const slope = (a: Point2, b: Point2, z1: number, dense: number) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, ny] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
    list.push({
      weight: long * 6 * dense,
      put: () => {
        const [t, s] = [Math.round(random() * 60) / 60, Math.round(random() * 9) / 9];
        return [a[0] + (b[0] - a[0]) * t + nx * proud, a[1] + (b[1] - a[1]) * t + ny * proud, MODEL.cut + (z1 - MODEL.cut) * s];
      },
    });
  };

  // The gable on the visitor's left: its roof, up one side and down the other, and the frame of its glass.
  const front = DEPTH.wingFront + proud;
  face([wingWest, under, apex, westTip], front, 5.2, 0.42);
  face([under, [wingEast[0], eastTop[1] - wing.roof], eastTop, apex], front, 5.2, 0.42);
  line([...westTip, front], [...apex, front], 5);
  line([...wingWest, front], [...under, front], 5);
  slope(westTip, apex, DEPTH.wingFront, 0.5);
  slope(apex, eastTop, DEPTH.wingFront, 0.5);
  const glazed = (x: number, y: number) => insideOutline(WING_GLASS, x, y) && !(x > ARCH_LEFT[0]![0] && y < ARCH_LEFT[0]![1] + ((x - ARCH_LEFT[0]![0]) * (ARCH_LEFT[3]![1] - ARCH_LEFT[0]![1])) / (ARCH_LEFT[3]![0] - ARCH_LEFT[0]![0]));
  list.push({
    weight: 150,
    put: () => {
      for (let tries = 0; tries < 80; tries += 1) {
        // Along a floor, or up a post.
        let x = wingWest[0] + random() * (wingEast[0] - wingWest[0]);
        let y = podium.height + random() * (wing.apexY - podium.height);
        if (random() < 0.5) y = podium.height + Math.max(1, Math.round((y - podium.height) / wing.storey)) * wing.storey;
        else x = wing.west + Math.round((x - wing.west) / (wing.finSpacing * 2)) * wing.finSpacing * 2;
        if (glazed(x, y)) return [x, y, 0.55];
      }
      return [under[0], under[1], front];
    },
  });
  // The arch: its two slabs, and their inner edges.
  const arch = DEPTH.archFront + proud;
  face(ARCH_LEFT, arch, 7, 0.36);
  face(ARCH_RIGHT, arch, 5.2, 0.42);
  line([...leftIn, arch], [...apexIn, arch], 4);
  line([...apexIn, arch], [...rightIn, arch], 4);

  const total = list.reduce((sum, { weight }) => sum + weight, 0);
  const owed = list.map(() => 0);
  const position = new Float32Array(count * 3);
  const along = new Float32Array(count);
  const [west, east] = [westTip[0], Math.max(...ARCH_RIGHT.map(([x]) => x))];
  for (let i = 0; i < count; i += 1) {
    let most = 0;
    for (let k = 0; k < list.length; k += 1) {
      owed[k]! += list[k]!.weight / total;
      if (owed[k]! > owed[most]!) most = k;
    }
    owed[most]! -= 1;
    const place = list[most]!.put();
    position.set(inMiniature(place), i * 3);
    along[i] = Math.min(1, Math.max(0, (place[0] - west) / (east - west) + (random() - 0.5) * 0.05));
  }
  return { position, along };
}

const wave = (): ShaderMaterial =>
  new ShaderMaterial({
    name: "lobby-wave",
    uniforms: { uTime: { value: 0 }, uShown: { value: 0 }, uCalm: { value: 0 }, uPixels: { value: 900 } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uShown;
      uniform float uCalm;
      uniform float uPixels;
      attribute float aAlong;
      attribute vec4 aSeed;
      varying vec4 vLight;
      void main() {
        float lands = ${WAVE.flight.toFixed(2)} * 0.5 + aAlong * ${(WAVE.front - WAVE.flight * 0.5).toFixed(3)};
        float t = clamp((uTime - lands) / ${WAVE.flight.toFixed(2)} + 1.0, 0.0, 1.0);
        float since = uTime - lands;
        // In from over the visitor's left, along a curve, slower as it comes to its place.
        float off = (1.0 - t) * (1.0 - t) * (1.0 - uCalm);
        vec3 from = vec3(0.05 + 0.16 * aSeed.x, 0.05 + 0.3 * aSeed.y * aSeed.y, 0.16 + 0.3 * aSeed.z);
        vec3 p = position + from * off + vec3(0.0, 0.05 * sin(t * 3.1416) * (1.0 - uCalm), 0.0);
        // Bright as it lands, the house's orange after, and gone from where the wave came first.
        float hot = exp(-pow(since * 7.5, 2.0)) * (1.0 - uCalm);
        float gone = 1.0 - smoothstep(${(WAVE.seconds - WAVE.front - 0.2).toFixed(2)}, ${(WAVE.seconds - WAVE.front).toFixed(2)}, since);
        float there = mix(smoothstep(0.0, 0.7, t) * gone, 1.0, uCalm) * uShown;
        vec4 seen = viewMatrix * vec4(p, 1.0);
        gl_Position = there > 0.004 ? projectionMatrix * seen : vec4(2.0, 2.0, 2.0, 1.0);
        float drawn = clamp(2.0 * 0.0052 * (0.7 + 0.5 * aSeed.w + 0.7 * hot) * uPixels / max(0.2, -seen.z), 1.4, 9.0);
        gl_PointSize = drawn + 0.75;
        vec3 colour = mix(mix(vec3(1.0, 0.404, 0.114), vec3(0.96, 0.66, 0.32), 0.2 + 0.6 * aSeed.w), vec3(1.0, 0.95, 0.84), hot);
        float a = there * (0.7 + 0.3 * hot);
        vLight = vec4(colour * a, a * 0.75);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 vLight;
      void main() {
        float whole = 1.0 - smoothstep(0.5, 1.0, length(gl_PointCoord - 0.5) * 2.0);
        if (whole <= 0.004) discard;
        gl_FragColor = vLight * whole;
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    toneMapped: false,
  });

export class LabWave {
  readonly root = new Group();
  private readonly material = wave();
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  /** The choice it is asked for, the one under way (or last seen to), and how long that one has been going. */
  private asked: number | null = null;
  private current: number | null = null;
  private clock = Infinity;
  private shown = 0;
  private run = 0;
  private drawn = false;
  private readonly buffer = new Vector2();

  constructor(plain: boolean) {
    this.root.name = "Lobby:wave";
    const count = plain ? WAVE.points.plain : WAVE.points.usual;
    const { position, along } = wavePoints(count);
    const random = seeded(0x3c11);
    const seeds = Uint8Array.from({ length: count * 4 }, () => Math.floor(random() * 256));
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("aAlong", new BufferAttribute(along, 1));
    geometry.setAttribute("aSeed", new BufferAttribute(seeds, 4, true));
    this.points = new Points(geometry, this.material);
    this.points.name = "Lobby:wave-points";
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    // Drawn once, unseen, with everything else the lobby has: its shader is ready before anybody chooses.
    this.points.onBeforeRender = (renderer: WebGLRenderer, _scene, camera: Camera) => {
      this.drawn = true;
      const fov = (camera as PerspectiveCamera).fov ?? 46;
      this.material.uniforms.uPixels!.value = renderer.getDrawingBufferSize(this.buffer).y / (2 * Math.tan((fov * Math.PI) / 360));
    };
    this.root.add(this.points);
  }

  /** The choice of the Lab there is (its count in the lobby's store), or null when it is not where the visitor is going. The same one again changes nothing. */
  ask(count: number | null): void {
    this.asked = count;
  }

  /** The choice whose wave is on the miniature (null when none is), how far it has gone (0 to 1), and how many there have been: tests and tools read it. */
  get report(): { readonly count: number | null; readonly along: number; readonly waves: number } {
    const going = this.clock <= this.length;
    return { count: going ? this.current : null, along: going ? this.clock / this.length : 0, waves: this.run };
  }

  private length: number = WAVE.seconds;

  update(delta: number, calm: boolean): void {
    const { uniforms } = this.material;
    if (this.asked !== this.current) {
      // Whatever is lit goes first; then the choice there is now has its own, from the beginning.
      const lit = this.clock <= this.length;
      this.shown = lit && !calm ? Math.max(0, this.shown - delta / WAVE.out) : 0;
      if (this.shown === 0) {
        this.current = this.asked;
        this.length = calm ? WAVE.calm : WAVE.seconds;
        this.clock = this.asked === null ? Infinity : 0;
        if (this.asked !== null) {
          this.run += 1;
          this.shown = calm ? 0 : 1;
          uniforms.uCalm!.value = calm ? 1 : 0;
        }
      } else this.clock += delta;
    } else if (this.clock <= this.length) this.clock += delta;
    const going = this.clock <= this.length;
    if (going && uniforms.uCalm!.value === 1) this.shown = Math.min(1, this.clock / 0.22) * Math.min(1, Math.max(0, (WAVE.calm - this.clock) / 0.3));
    uniforms.uTime!.value = going ? this.clock : WAVE.seconds;
    uniforms.uShown!.value = going ? this.shown : 0;
    this.points.visible = going || !this.drawn;
  }

  /** Off the ground floor: nothing of it goes on, nor comes back late. */
  stop(): void {
    this.asked = this.current = null;
    this.clock = Infinity;
    this.shown = 0;
    this.material.uniforms.uShown!.value = 0;
    this.points.visible = !this.drawn;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
    this.root.clear();
  }
}
