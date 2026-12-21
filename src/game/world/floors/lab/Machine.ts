import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Points,
  RingGeometry,
  ShaderMaterial,
  type Material,
  type PerspectiveCamera,
  Vector2,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { QualityTier } from "@/game/quality/profiles";
import { SIGHT_GAP } from "./armPoses";
import { at, box, chamfered, circle, faceted, Kit, rod, swept, washer } from "./hardware";
import { CHANNELS, channelAngle, HOLE, PIT, RING } from "./plan";
import { hardwareMaterial, TONE, type HallUniforms } from "./shading";

/**
 * The machine in the mouth of the pit (the brief of 20 Dec 2026 and its pictures 01, 05, 06): a
 * ring of four housings of wound copper, banded in steel, each ending in a chamfered terminal
 * with an opening of light on the line a beam would run on; a fine tracer that closes that line
 * across the gaps; brackets that carry each housing from the pit's wall; and, inside the track,
 * six lights — one for each experiment of the Lab. The black hole's is lit while the gallery
 * shows it and while one is made here: it is the one experiment made at the pit. The other five
 * light only when a technology they were made with is asked about at "Tecnologias da casa". Over
 * the middle, the sight the two arms hold: where the particles converge and the black hole is
 * made (lab/Hole.ts).
 *
 * The four housings are one piece drawn four times; the rail, the six lights, the tracer with
 * the sight's lines and the sight's glint are one draw each. Nothing here is rebuilt in a frame:
 * what changes is a handful of uniforms.
 */

/** Where the bands are along a housing (radians from its middle), and how wide. */
const BANDS = [(-13 * Math.PI) / 180, (13 * Math.PI) / 180] as const;
const BAND_WIDE = (4.2 * Math.PI) / 180;
/** Where the winding ends and the terminal begins, from the housing's middle. */
const WOUND = (22 * Math.PI) / 180;
/** The strands round the winding. */
const STRANDS = 46;
/** The order the coils light in when the machine is run, from the gap that faces the post round to the far side; and the seconds between them. */
const CHARGE_ORDER = [3, 0, 2, 1] as const;
const CHARGE_STEP = 0.075;

const LIGHT_VERTEX = /* glsl */ `
  attribute vec3 beam;
  varying float vBright;
  varying float vAngle;
  varying float vKind;
  void main() {
    vBright = beam.x;
    vKind = beam.y;
    vAngle = beam.z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** The tracer round the ring and the sight's lines: light, added to the hall. */
const LIGHT_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uBeam;
  uniform float uAim;
  uniform float uPulseAt;
  varying float vBright;
  varying float vAngle;
  varying float vKind;
  void main() {
    float level;
    if (vKind < 0.5) {
      // The tracer: a steady line with something always going round it, and the pulse of a run
      // leaving the gap that faces the post both ways round.
      float run = 0.8 + 0.2 * sin(vAngle * 9.0 - uTime * 2.6);
      float since = uTime - uPulseAt;
      float head = since * 9.5;
      float pulse = exp(-pow((abs(vAngle) - head) * 2.4, 2.0)) * step(0.0, since) * step(head, 3.6) * 2.2;
      level = uBeam * run + pulse;
    } else {
      level = uAim * (0.85 + 0.15 * sin(uTime * 3.1));
    }
    gl_FragColor = vec4(vec3(1.0, 0.56, 0.22) * level * vBright, 1.0);
  }
`;

const CHANNEL_VERTEX = /* glsl */ `
  uniform float uGlow[6];
  uniform float uTime;
  attribute float channel;
  varying float vGlow;
  void main() {
    int index = int(channel + 0.5);
    float glow = uGlow[index];
    // The one looked at breathes in a rhythm of its own.
    glow *= 1.0 + 0.16 * sin(uTime * (2.1 + 0.45 * channel)) * smoothstep(0.7, 1.2, glow);
    vGlow = glow;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CHANNEL_FRAGMENT = /* glsl */ `
  varying float vGlow;
  void main() {
    vec3 colour = mix(vec3(0.9, 0.36, 0.1), vec3(1.0, 0.82, 0.56), smoothstep(0.5, 1.3, vGlow)) * vGlow * 1.5;
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const GLINT_VERTEX = /* glsl */ `
  uniform float uPixels;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(0.62 * uPixels / max(0.1, -mv.z), 6.0, 120.0);
  }
`;

const GLINT_FRAGMENT = /* glsl */ `
  uniform float uAim;
  uniform float uTime;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float core = exp(-dot(c, c) * 90.0);
    // Four fine rays, across and up.
    float rays = exp(-abs(c.y) * 70.0) * exp(-abs(c.x) * 7.0) + exp(-abs(c.x) * 70.0) * exp(-abs(c.y) * 9.0);
    float a = (core * 1.4 + rays * 0.55) * uAim * (0.9 + 0.1 * sin(uTime * 4.3));
    if (a < 0.004) discard;
    gl_FragColor = vec4(vec3(1.0, 0.72, 0.4) * a, 1.0);
  }
`;

export class Machine {
  readonly root = new Group();
  /** How bright each of the six channels is. */
  readonly glow = new Float32Array(CHANNELS.count);
  /** How hard each of the four coils is driven. */
  readonly coil = new Float32Array(RING.middles.length);
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly light: ShaderMaterial;
  private readonly glint: ShaderMaterial;
  private readonly halo: Mesh;
  private readonly buffer = new Vector2();
  private chargedAt = -100;
  private held = 0;
  private aim = 0;

  constructor(
    private readonly shared: HallUniforms,
    floorY: number,
    private readonly calm: boolean,
  ) {
    this.root.name = "Lab:Machine";
    this.root.position.y = floorY;
    this.coil.fill(0.5);
    this.glow.fill(0.16);

    // ── The housing: one, drawn four times ─────────────────────────────────────────────────────
    const housing = new InstancedMesh(this.geo(housingGeometry()), this.keep(hardwareMaterial(shared, { coils: this.coil })), RING.middles.length);
    const place = new Matrix4();
    const turn = new Matrix4();
    RING.middles.forEach((middle, index) => housing.setMatrixAt(index, place.makeTranslation(PIT.x, 0, PIT.z).multiply(turn.makeRotationY(-middle))));
    housing.name = "Machine:coils";
    this.root.add(housing);

    // ── The rail inside the track, hung from the housings, and its six lights ──────────────────
    const rail = new Kit();
    const { radius, y } = CHANNELS;
    rail.add(swept([[radius - 0.05, y - 0.03], [radius + 0.05, y - 0.03], [radius + 0.05, y + 0.03], [radius - 0.05, y + 0.03], [radius - 0.05, y - 0.03]], 0, Math.PI * 2, 96), TONE.graphite);
    for (const middle of RING.middles) {
      for (const off of [-0.31, 0.31]) {
        const a = middle + off;
        const reach = RING.radius - RING.tube - radius + 0.06;
        rail.add(box(reach, 0.04, 0.05), TONE.darkSteel, { place: at(Math.cos(a) * (radius + reach / 2), y, Math.sin(a) * (radius + reach / 2), 0, -a, 0) });
      }
    }
    const railGeometry = this.geo(rail.build());
    railGeometry.translate(PIT.x, 0, PIT.z);
    const railMesh = new Mesh(railGeometry, this.keep(hardwareMaterial(shared)));
    railMesh.name = "Machine:rail";
    this.root.add(railMesh);

    const lights: BufferGeometry[] = [];
    for (let i = 0; i < CHANNELS.count; i += 1) {
      const middle = channelAngle(i);
      const arc = swept(
        [[radius - 0.036, y + 0.03], [radius + 0.036, y + 0.03], [radius + 0.036, y + 0.052], [radius - 0.036, y + 0.052], [radius - 0.036, y + 0.03]],
        middle - CHANNELS.arc / 2,
        middle + CHANNELS.arc / 2,
        14,
      );
      arc.deleteAttribute("normal");
      arc.setAttribute("channel", new BufferAttribute(new Float32Array(arc.getAttribute("position").count).fill(i), 1));
      lights.push(arc);
    }
    const lightsGeometry = this.geo(mergeGeometries(lights)!);
    for (const arc of lights) arc.dispose();
    lightsGeometry.translate(PIT.x, 0, PIT.z);
    const channels = new Mesh(
      lightsGeometry,
      this.keep(new ShaderMaterial({ uniforms: { uGlow: { value: this.glow }, uTime: shared.uTime }, vertexShader: CHANNEL_VERTEX, fragmentShader: CHANNEL_FRAGMENT })),
    );
    channels.name = "Machine:channels";
    this.root.add(channels);

    // ── The tracer round the line, and the sight's lines: one mesh of light ────────────────────
    const lit = (geometry: BufferGeometry, bright: number, kind: number, angle?: (x: number, z: number) => number): BufferGeometry => {
      const position = geometry.getAttribute("position");
      const beam = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i += 1) {
        beam[i * 3] = bright;
        beam[i * 3 + 1] = kind;
        beam[i * 3 + 2] = angle ? angle(position.getX(i), position.getZ(i)) : 0;
      }
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      if (flat !== geometry) geometry.dispose();
      for (const name of Object.keys(flat.attributes)) if (name !== "position") flat.deleteAttribute(name);
      // The attribute was measured before the geometry lost its index: measure again on what is left.
      const left = flat.getAttribute("position");
      const again = new Float32Array(left.count * 3);
      for (let i = 0; i < left.count; i += 1) {
        again[i * 3] = bright;
        again[i * 3 + 1] = kind;
        again[i * 3 + 2] = angle ? angle(left.getX(i), left.getZ(i)) : 0;
      }
      void beam;
      flat.setAttribute("beam", new BufferAttribute(again, 3));
      return flat;
    };
    const round = (x: number, z: number) => Math.atan2(z, x);
    const core: BufferGeometry[] = [
      lit(swept(circle(RING.radius, RING.y, 0.02, 6), 0, Math.PI * 2, 160), 1.6, 0, round),
      // The beam between the two arms' fingers, across the sight; and the hairline down to the ring.
      lit(rod(0.011, (SIGHT_GAP - 0.2) * 2, "z", 6).translate(0, HOLE.y, 0), 1.25, 1),
      lit(rod(0.0055, 6.4, "y", 6).translate(0, RING.y + 0.2 + 3.2, 0), 0.5, 1),
    ];
    const soft: BufferGeometry[] = [
      lit(swept(circle(RING.radius, RING.y, 0.085, 6), 0, Math.PI * 2, 96), 0.13, 0, round),
      lit(rod(0.05, (SIGHT_GAP - 0.2) * 2, "z", 6).translate(0, HOLE.y, 0), 0.1, 1),
    ];
    this.light = this.keep(
      new ShaderMaterial({
        uniforms: { uTime: shared.uTime, uBeam: { value: 0.6 }, uAim: { value: 0 }, uPulseAt: { value: -100 } },
        vertexShader: LIGHT_VERTEX,
        fragmentShader: LIGHT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    const lines = new Mesh(this.geo(mergeGeometries(core)!), this.light);
    lines.name = "Machine:tracer";
    this.halo = new Mesh(this.geo(mergeGeometries(soft)!), this.light);
    this.halo.name = "Machine:halo";
    for (const geometry of [...core, ...soft]) geometry.dispose();
    for (const mesh of [lines, this.halo]) {
      mesh.geometry.translate(PIT.x, 0, PIT.z);
      mesh.renderOrder = 6;
      this.root.add(mesh);
    }

    // ── The glint on the sight ─────────────────────────────────────────────────────────────────
    const point = this.geo(new BufferGeometry());
    point.setAttribute("position", new BufferAttribute(new Float32Array([HOLE.x, HOLE.y, HOLE.z]), 3));
    this.glint = this.keep(
      new ShaderMaterial({
        uniforms: { uAim: this.light.uniforms.uAim!, uTime: shared.uTime, uPixels: { value: 900 } },
        vertexShader: GLINT_VERTEX,
        fragmentShader: GLINT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    const glint = new Points(point, this.glint);
    glint.name = "Machine:sight";
    glint.frustumCulled = false;
    glint.renderOrder = 7;
    glint.onBeforeRender = (renderer, _scene, camera) => {
      const fov = (camera as PerspectiveCamera).fov ?? 46;
      this.glint.uniforms.uPixels!.value = renderer.getDrawingBufferSize(this.buffer).y / (2 * Math.tan((fov * Math.PI) / 360));
    };
    this.root.add(glint);

    for (const child of this.root.children) {
      child.matrixAutoUpdate = false;
      child.updateMatrix();
    }
  }

  /** The machine is run: a pulse leaves the gap that faces the post, and the four coils light in turn. */
  charge(): void {
    this.chargedAt = this.shared.uTime.value;
    this.light.uniforms.uPulseAt!.value = this.calm ? -100 : this.chargedAt;
  }

  /** How much it is held driven (0 to 1): while a black hole stands over it. */
  sustain(amount: number): void {
    this.held = Math.min(1, Math.max(0, amount));
  }

  /** How far the two arms are on the sight (0 to 1): the beam between their fingers, and the glint. */
  sight(amount: number): void {
    this.aim = Math.min(1, Math.max(0, amount));
  }

  /**
   * One frame. `focused` are the channels lit because of the visitor: the black hole's while the
   * gallery shows it or one is made, or every one made with a technology they asked about (none,
   * most of the time); `near` how close they are to the pit (0 to 1). The machine's own light is
   * what the hall's amber is made of.
   */
  update(delta: number, focused: readonly number[], near: number): void {
    const now = this.shared.uTime.value;
    const ease = Math.min(1, delta * 6);
    for (let i = 0; i < CHANNELS.count; i += 1) {
      const target = focused.includes(i) ? 1.25 : 0.16 + near * 0.1;
      this.glow[i] = this.calm ? target : this.glow[i]! + (target - this.glow[i]!) * ease;
    }
    // Each coil: at rest, held driven, and the moment the run reaches it.
    const since = now - this.chargedAt;
    for (let order = 0; order < CHARGE_ORDER.length; order += 1) {
      const index = CHARGE_ORDER[order]!;
      const reached = since - order * CHARGE_STEP;
      const flare = this.calm || reached < 0 ? 0 : Math.exp(-reached * 2.2) * 1.5;
      const target = 0.5 + near * 0.15 + this.held * 0.75 + flare;
      this.coil[index] = this.calm || flare > 0 ? target : this.coil[index]! + (target - this.coil[index]!) * ease;
    }
    const uniforms = this.light.uniforms;
    uniforms.uBeam!.value = 0.55 + near * 0.2 + this.held * 0.55;
    uniforms.uAim!.value = this.aim * (1 - this.held);
    // The hall's amber follows the machine.
    const flare = since >= 0 ? Math.max(0, 1 - since * 0.7) * 0.4 : 0;
    // The hall keeps the amber it has always had (0.52: a channel was always lit, until 20 Dec 2026), whatever the gallery shows.
    const target = 0.52 + this.held * 0.3 + (this.calm ? 0 : flare);
    this.shared.uCore.value += (target - this.shared.uCore.value) * Math.min(1, delta * 3);
  }

  /** On a modest machine the soft light round the tracer is left out. */
  setTier(tier: QualityTier): void {
    this.halo.visible = tier !== "low";
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.root.clear();
  }

  private keep<T extends Material>(material: T): T {
    this.materials.push(material);
    return material;
  }

  private geo<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }
}

/**
 * One housing, about the pit's axis, its middle on +x: the winding with its strands, the dark
 * shell it lies in, three bands of steel each with a guide on top, a terminal at each end with
 * its opening of light, and the two brackets that carry it from the pit's wall.
 */
export function housingGeometry(): BufferGeometry {
  const kit = new Kit();
  const { radius, y, tube, band } = RING;
  const { copper, graphite, darkSteel, steel, lamp } = TONE;
  // Round the tube: 0 is outwards, a quarter turn is up.
  const top = [0.78, Math.PI + 0.35] as const;
  const strands = (px: number, py: number, pz: number) => (Math.atan2(py - y, Math.hypot(px, pz) - radius) / (Math.PI * 2)) * STRANDS;
  kit.add(swept(circle(radius, y, tube, 20, top[0], top[1]), -WOUND, WOUND, 22, { out: radius, up: y }), copper, { ridge: strands });
  // The shell it lies in, a little proud of the winding, with a lip at each edge.
  const shell = tube + 0.04;
  kit.add(swept(circle(radius, y, shell, 18, top[1], Math.PI * 2 + top[0]), -WOUND, WOUND, 22, { out: radius, up: y }), darkSteel);
  for (const edge of top) {
    const cos = Math.cos(edge);
    const sin = Math.sin(edge);
    const lip: [number, number][] = [[radius + cos * tube, y + sin * tube], [radius + cos * shell, y + sin * shell]];
    kit.add(swept(edge === top[0] ? lip.reverse() : lip, -WOUND, WOUND, 22), darkSteel);
  }
  // The bands, with their flat sides, and a guide on top of each.
  for (const middle of BANDS) {
    const from = middle - BAND_WIDE / 2;
    const to = middle + BAND_WIDE / 2;
    kit.add(swept(circle(radius, y, band, 26), from, to, 2, { out: radius, up: y }), darkSteel);
    kit.add(washer(radius, y, tube, band, 26, to, 1), steel);
    kit.add(washer(radius, y, tube, band, 26, from, -1), steel);
    kit.add(chamfered(0.15, 0.035, 0.13, 0.01), darkSteel, { place: at(Math.cos(middle) * radius, y + band + 0.0175, Math.sin(middle) * radius, 0, -middle, 0) });
  }
  // The terminals: a chamfered block of dark steel at each end with a nose on it, its opening on
  // the line, looking along it.
  const long = 0.42;
  const nose = 0.1;
  const wide = 2 * band + 0.14;
  for (const end of [-1, 1] as const) {
    const a = end * (WOUND + long / 2 / radius);
    // Its own +x looks along the line, away from the housing's middle.
    const turn = end === 1 ? Math.atan2(-Math.cos(a), -Math.sin(a)) : Math.atan2(Math.cos(a), Math.sin(a));
    const here = at(Math.cos(a) * radius, y, Math.sin(a) * radius, 0, turn, 0);
    kit.add(chamfered(wide, wide, long, 0.13).rotateY(Math.PI / 2), darkSteel, { place: here });
    kit.add(faceted(rod(0.36, nose, "x", 10, 0.24)).translate(long / 2 + nose / 2, 0, 0), graphite, { place: here });
    kit.add(new RingGeometry(0.13, 0.24, 20).rotateY(Math.PI / 2).translate(long / 2 + nose + 0.002, 0, 0), darkSteel, { place: here });
    kit.add(new CircleGeometry(0.13, 20).rotateY(Math.PI / 2).translate(long / 2 + nose + 0.001, 0, 0), lamp, { place: here });
    // A plate of steel on its top, bolted, and a strap round its foot.
    kit.add(chamfered(long * 0.62, 0.03, wide * 0.5, 0.008), steel, { place: at(Math.cos(a) * radius, y + wide / 2 + 0.015, Math.sin(a) * radius, 0, turn, 0) });
  }
  // The brackets: a beam from the wall under the housing, a brace under the beam, a plate on the wall, a column down to the first level.
  const under = y - band - 0.07;
  for (const a of [-0.27, 0.27]) {
    const out = (r: number, up: number, tilt = 0) => at(Math.cos(a) * r, up, Math.sin(a) * r, 0, -a, tilt);
    kit.add(box(PIT.edge - radius + 0.14, 0.14, 0.16), darkSteel, { place: out((PIT.edge + radius) / 2 - 0.05, under) });
    kit.add(box(1.5, 0.1, 0.1), darkSteel, { place: out(4.44, under - 0.62, Math.atan2(1.16, -0.95)) });
    kit.add(box(0.06, 1.5, 0.42), darkSteel, { place: out(PIT.edge - 0.035, under - 0.62) });
    for (const [dy, dz] of [[-0.6, -0.14], [-0.6, 0.14], [0.6, -0.14], [0.6, 0.14]] as const) {
      kit.add(rod(0.03, 0.05, "x", 6), steel, { place: at(Math.cos(a) * (PIT.edge - 0.08) - Math.sin(a) * dz, under - 0.62 + dy, Math.sin(a) * (PIT.edge - 0.08) + Math.cos(a) * dz, 0, -a, 0) });
    }
    const drop = -PIT.levels[0] + under - 0.07;
    kit.add(box(0.16, drop, 0.16), darkSteel, { place: out(4.28, under - 0.07 - drop / 2) });
  }
  return kit.build();
}
