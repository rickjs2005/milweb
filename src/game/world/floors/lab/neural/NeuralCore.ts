import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  LineSegments,
  Matrix3,
  Matrix4,
  Mesh,
  NoBlending,
  NormalBlending,
  Points,
  Quaternion,
  Vector2,
  Vector3,
  type Camera,
  type PerspectiveCamera,
  type ShaderMaterial,
  type Vector4,
  type WebGLRenderer,
} from "three";
import type { QualityTier } from "@/game/quality/profiles";
import { miniatureGeometry } from "@/game/world/lobby/Miniature";
import type { FigureData } from "../genesisFigure";
import { HOLE_ROLL } from "../Hole";
import { POST } from "../plan";
import type { Body, BrainData, Way } from "./brainFile";
import { Change, Fall } from "./change";
import { bodyMaterial, cloudMaterial, discFrame, starMaterial, threadMaterial, veilMaterial } from "./material";
import { ordering } from "./order";
import { CORE, FALL, FINISH, HAND, MARKS, marked, POINTS, REACH, REST_SHAPE, SHAPES, SPARK, STANCE, type ShapeId } from "./plan";
import { figureSteps, galaxySteps, helixSteps, houseAt, houseSteps, PART, PARTS, seeded, technologyAt, type Cloud, type Steps } from "./shapes";

/**
 * The Neural Core (24 Dec 2026): the cloud of points over the Lab's pit. At rest it is a brain; asked,
 * the same points are a double helix, a galaxy, the building or the figure of the Genesis; and when
 * Python answers at the command post they fall into the black hole that is made there (lab/Hole.ts),
 * and come back out of it as what they were.
 *
 * It is one draw of points. Each shape is two small buffers on the graphics card — where its points
 * are, and which way they face with how bright they are and what part of it they belong to — in the
 * same order (order.ts), so that a change is no work here at all: the two buffers of the one shape and
 * the two of the other are bound, and a number goes from 0 to 1. Around it, a dark body that hides a
 * surface's far side, the lights of the six projects, a few threads and the dark behind: five draws.
 *
 * The shapes are made a slice at a time (the brain first, the rest once the visitor is near), and
 * nothing here is made in a frame that is being drawn.
 */

/** What is asked of it for the frame to come. */
export interface CoreAsk {
  readonly shape: ShapeId;
  /** Python has answered, and somebody is at the exercise: the cloud falls (and stays gone). */
  readonly falling: boolean;
  /** The radius of the hole it falls into, in metres of the hall. */
  readonly hole: number;
  /** Whether somebody has it open: it does not sway by itself, and its projects' lights are at their brightest. */
  readonly open: boolean;
  /** How far it has been turned by hand from how it stands (radians). */
  readonly yaw: number;
  readonly pitch: number;
  /** The project picked (its place in the catalogue), or -1. */
  readonly picked: number;
  /** On the helix, the technology asked about and the projects made with it; null for all of them. */
  readonly made: { readonly technology: number; readonly projects: readonly number[] } | null;
  /** On the headquarters, the storey lit by itself (0 the ground), or null. */
  readonly storey: number | null;
  /** How near the visitor is to the command post, 0 to 1. */
  readonly near: number;
  /** Whether they stand at it. */
  readonly atPost: boolean;
}

export const NOTHING_ASKED: CoreAsk = { shape: REST_SHAPE, falling: false, hole: 0.17, open: false, yaw: 0, pitch: 0, picked: -1, made: null, storey: null, near: 0, atPost: false };

/** Where a project's light is on the visitor's screen: given each time the picture is drawn (see `onPicture`). */
export interface SeenMark {
  /** In the picture, 0 to 1 from its top left. */
  x: number;
  y: number;
  /** How far from the eye (metres): the nearer goes over the further. */
  depth: number;
  /** How much of it can be seen and picked, 0 to 1. */
  shown: number;
}

/** One shape as the graphics card has it. */
interface Made {
  readonly place: BufferAttribute;
  readonly face: BufferAttribute;
  readonly marks: Cloud["marks"];
}

const TECHNOLOGIES = PARTS - PART.dnaTech;
/** The stars: the six projects, the technologies, the galaxy's middle, the spark. */
const STARS = MARKS + TECHNOLOGIES + 2;
/** The nodes of a thread on the helix, from a technology to a project. */
const ARC = 18;
const TO_BODY: Partial<Record<ShapeId, true>> = { brain: true, house: true };

/** How near somebody has to be (CoreAsk.near) for the shapes they have not asked for to be made: walking up to it, and not as they come out of the lift. */
const SOON = 0.36;

const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const TURN = new Quaternion();
const ANGLES = new Euler();
const [BASIS, STEP] = [new Matrix4(), new Matrix4()];
const turnedBy = (x: number, y: number, z: number) => STEP.makeRotationFromQuaternion(TURN.setFromEuler(ANGLES.set(x, y, z)));

/** How a shape stands: turned about its own upright, leaned as it is (plan.ts, STANCE), and then as far up or down as the hand has it. */
export function standing(shape: ShapeId, yaw: number, pitch: number, into: Matrix3 = new Matrix3()): Matrix3 {
  const { roll, nod, yaw: own } = STANCE[shape];
  // About the picture's own axes: into it is x, across it is z.
  BASIS.makeRotationZ(-pitch).multiply(turnedBy(roll, 0, 0)).multiply(turnedBy(0, 0, -nod)).multiply(turnedBy(0, own + yaw, 0));
  return into.setFromMatrix4(BASIS);
}

/** One way made of two: the longest there is to a place that has one down to the foot of the stem, and then that one. */
function meeting(ways: readonly Way[]): Way | null {
  const long = ({ nodes }: Way) => {
    let sum = 0;
    for (let i = 3; i < nodes.length; i += 3) sum += Math.hypot(nodes[i]! - nodes[i - 3]!, nodes[i + 1]! - nodes[i - 2]!, nodes[i + 2]! - nodes[i - 1]!);
    return sum;
  };
  let best: Way | null = null;
  let most = 0;
  for (const down of ways) {
    if (down.to !== null) continue;
    for (const way of ways) {
      if (way.to === null || (way.to !== down.from && way.from !== down.from)) continue;
      const length = long(way) + long(down);
      if (length <= most) continue;
      most = length;
      // Run towards that place, whichever way round it was drawn.
      const there = way.to === down.from ? way.nodes : Float32Array.from({ length: way.nodes.length }, (_, i) => way.nodes[way.nodes.length - 3 - Math.floor(i / 3) * 3 + (i % 3)]!);
      best = { from: way.to === down.from ? way.from : way.to, to: null, nodes: Float32Array.from([...there, ...down.nodes.subarray(3)]) };
    }
    best ??= down;
  }
  return best;
}

export class NeuralCore {
  readonly root = new Group();
  /** Told where the projects' lights are, each time the picture is drawn: the interface lays its targets on them. */
  onPicture: ((marks: readonly SeenMark[], camera: Camera) => void) | null = null;
  readonly change: Change;
  readonly fall: Fall;
  /** How many sparks have run, and how many times one has gone to the post: tests and tools read them. */
  sparks = 0;
  greetings = 0;

  private count = 0;
  /** How much larger a point is than plan.ts has it: fewer of them have as much of the surface to draw between them. */
  private grain = 1;
  private cloudGeometry = new BufferGeometry();
  private readonly cloud: ShaderMaterial;
  private readonly points: Points;
  private readonly made = new Map<ShapeId, Made>();
  /** What is being made, a slice at a time; and what is still to be. */
  private making: { readonly shape: ShapeId; readonly steps: Generator<void, Made, void> } | null = null;
  private brain: BrainData | null = null;
  /** The dark bodies, each with its mask: the same solid, drawn first of all as nothing but how far it is (material.ts, bodyMaterial). */
  private readonly bodies = new Map<ShapeId, { readonly dark: Mesh; readonly mask: Mesh }>();
  private readonly body: ShaderMaterial;
  private readonly mask: ShaderMaterial;
  private readonly starGeometry = new BufferGeometry();
  private readonly star: ShaderMaterial;
  private readonly stars: Points;
  private threads: LineSegments | null = null;
  private readonly thread: ShaderMaterial;
  private readonly arcGeometry = new BufferGeometry();
  private readonly arc: ShaderMaterial;
  private readonly arcs: LineSegments;
  /** What the threads of the helix were last laid for. */
  private arcFor: CoreAsk["made"] = null;
  private readonly veil: Mesh;
  private readonly veilOf: ShaderMaterial;

  private clock = 0;
  /** How much it sways by itself, and how much of it there is (0 while it has no points, or the floor is just up). */
  private sway = 1;
  private shown = 0;
  /** Where the hand has turned it to, eased. */
  private yaw = 0;
  private pitch = 0;
  private readonly turnFrom = new Matrix3();
  private readonly turnTo = new Matrix3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly out = new Vector3();
  private readonly buffer = new Vector2();
  private readonly at = new Vector3();
  private readonly other = new Vector3();
  private readonly facing = new Vector3();
  private readonly world = new Vector3();
  private readonly eye = new Vector3();
  private readonly seen: SeenMark[] = Array.from({ length: MARKS }, () => ({ x: 0, y: 0, depth: 0, shown: 0 }));
  private readonly markShown = new Float32Array(MARKS);
  /** The spark: the way it runs (its place in the brain's list), how far along, and how long until the next. */
  private spark: { way: number; time: number; toPost: boolean } | null = null;
  /** The way of the one that goes to meet the visitor: across the side they see, down the stem. */
  private toMeet: Way | null = null;
  private wait = 2.2;
  private greeted = false;
  private readonly random = seeded(0x5a7c);
  private readonly technologies: number;
  /** Where each technology's light is on the helix. */
  private readonly technologyPlaces: Float32Array;

  constructor(
    floorY: number,
    private readonly calm: boolean,
    private readonly source: { readonly figure: FigureData | null; readonly technologies: number },
    private tier: QualityTier = "medium",
  ) {
    this.root.name = "Lab:NeuralCore";
    this.root.position.set(CORE.x, floorY + CORE.y, CORE.z);
    this.change = new Change(REST_SHAPE, calm);
    this.fall = new Fall(calm);
    this.technologies = Math.min(TECHNOLOGIES, Math.max(1, source.technologies));
    this.technologyPlaces = Float32Array.from(Array.from({ length: this.technologies }, (_, i) => technologyAt(i, this.technologies)).flat());

    this.cloud = cloudMaterial();
    this.points = new Points(this.cloudGeometry, this.cloud);
    this.points.name = "Neural:cloud";
    this.points.renderOrder = 7.2;
    // Its bounds are the two shapes' and everywhere the points go between them: it is never out of the picture by a box.
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.onBeforeRender = (renderer, _scene, camera) => this.measure(renderer, camera);

    this.body = bodyMaterial();
    this.mask = bodyMaterial(this.body.uniforms);
    this.star = starMaterial();
    this.starGeometry.setAttribute("position", new BufferAttribute(new Float32Array(STARS * 3), 3).setUsage(DynamicDrawUsage));
    this.starGeometry.setAttribute("aStar", new BufferAttribute(new Float32Array(STARS * 3), 3).setUsage(DynamicDrawUsage));
    this.stars = new Points(this.starGeometry, this.star);
    this.stars.name = "Neural:stars";
    this.stars.renderOrder = 7.4;
    this.stars.frustumCulled = false;
    this.stars.onBeforeRender = (renderer, _scene, camera) => this.picture(renderer, camera);

    this.thread = threadMaterial();
    this.arc = threadMaterial();
    this.arcGeometry.setAttribute("position", new BufferAttribute(new Float32Array(MARKS * (ARC - 1) * 2 * 3), 3).setUsage(DynamicDrawUsage));
    this.arcGeometry.setAttribute("aAlong", new BufferAttribute(new Float32Array(MARKS * (ARC - 1) * 2 * 2), 2).setUsage(DynamicDrawUsage));
    this.arcs = new LineSegments(this.arcGeometry, this.arc);
    this.arcs.name = "Neural:arcs";
    this.arcs.renderOrder = 7.3;
    this.arcs.frustumCulled = false;
    this.arcs.visible = false;

    this.veilOf = veilMaterial();
    this.veil = new Mesh(new CircleGeometry(1, 40), this.veilOf);
    this.veil.name = "Neural:veil";
    this.veil.renderOrder = 7;
    this.veil.frustumCulled = false;
    this.veil.visible = false;
    this.veil.onBeforeRender = (_renderer, _scene, camera) => {
      // It faces the eye, behind everything the cloud ever reaches.
      this.out.setFromMatrixColumn(camera.matrixWorld, 2);
      this.veil.quaternion.copy(camera.quaternion);
      this.veil.position.copy(this.out).multiplyScalar(-1.25 * CORE.size);
      this.veil.scale.set(1.75 * CORE.size, 1.45 * CORE.size, 1);
      this.veil.updateMatrixWorld();
    };
    this.root.add(this.veil, this.points, this.arcs, this.stars);
  }

  /** The brain has come (or the one drawn in its place): it is made first, before anything else. */
  setBrain(brain: BrainData): void {
    this.brain = brain;
    this.rebuild();
  }

  /** The quality has changed: the same points, fewer or more of them. */
  setTier(tier: QualityTier): void {
    if (tier === this.tier) return;
    this.tier = tier;
    if (this.brain) this.rebuild();
  }

  /** How many points it is drawn with, and which shapes are made. */
  get report(): { readonly points: number; readonly made: readonly ShapeId[]; readonly procedural: boolean } {
    return { points: this.count, made: SHAPES.filter((shape) => this.made.has(shape)), procedural: this.brain !== null && this.brain.body === null };
  }

  /** Whether a shape can be gone to at once. */
  ready(shape: ShapeId): boolean {
    return this.made.has(shape);
  }

  /** Everything made at once, for a floor that is still behind its curtain, or a test. */
  finish(shapes: readonly ShapeId[] = [REST_SHAPE]): void {
    for (const shape of shapes) {
      if (this.made.has(shape)) continue;
      if (this.making && this.making.shape !== shape) this.making = null;
      this.making ??= this.begin(shape);
      if (this.making) while (this.making) this.work(Infinity);
    }
  }

  private rebuild(): void {
    const brain = this.brain!;
    this.count = Math.min(POINTS[this.tier], brain.cloud.count);
    this.grain = Math.sqrt(Math.max(1, POINTS.medium / this.count));
    // What the graphics card holds of the last ones is let go with the geometry they are handed to.
    this.release();
    this.cloudGeometry = new BufferGeometry();
    this.points.geometry = this.cloudGeometry;
    const seeds = new Uint8Array(this.count * 4);
    const random = seeded(0x71e5);
    for (let i = 0; i < seeds.length; i += 1) seeds[i] = Math.floor(random() * 256);
    this.cloudGeometry.setAttribute("aSeed", new BufferAttribute(seeds, 4, true));
    this.making = null;
    this.change.put(this.change.wanted);
    this.finish([this.change.to]);
    this.bind();
    this.toMeet = meeting(brain.ways);
    if (!this.threads) this.weave(brain.ways);
    if (brain.body && !this.bodies.has("brain")) this.addBody("brain", brain.body);
  }

  /** Hands the graphics card the two shapes of the change. */
  private bind(): void {
    const from = this.made.get(this.change.from);
    const to = this.made.get(this.change.to);
    if (!from || !to) return;
    this.cloudGeometry.setAttribute("position", from.place);
    this.cloudGeometry.setAttribute("aFace", from.face);
    this.cloudGeometry.setAttribute("aTo", to.place);
    this.cloudGeometry.setAttribute("aFaceTo", to.face);
    this.cloudGeometry.setDrawRange(0, this.count);
  }

  private begin(shape: ShapeId): { readonly shape: ShapeId; readonly steps: Generator<void, Made, void> } | null {
    if (!this.brain) return null;
    return { shape, steps: this.make(shape) };
  }

  /** A shape made, slice by slice: its points, their order, and the two buffers. */
  private *make(shape: ShapeId): Generator<void, Made, void> {
    const count = this.count;
    const cloud = shape === "brain" ? this.brain!.cloud : yield* this.drawn(shape, count);
    yield;
    // As it stands before the visitor: neighbours in the picture are what goes together.
    const turn = standing(shape, 0, 0).elements;
    const stood = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const [x, y, z] = [cloud.position[i * 3]!, cloud.position[i * 3 + 1]!, cloud.position[i * 3 + 2]!];
      stood[i * 3] = turn[0]! * x + turn[3]! * y + turn[6]! * z;
      stood[i * 3 + 1] = turn[1]! * x + turn[4]! * y + turn[7]! * z;
      stood[i * 3 + 2] = turn[2]! * x + turn[5]! * y + turn[8]! * z;
    }
    const order = yield* ordering(stood);
    yield;
    const place = new Int16Array(count * 4);
    const face = new Int8Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      if (i % 4000 === 3999) yield;
      const from = order[i]!;
      for (let k = 0; k < 3; k += 1) place[i * 4 + k] = Math.round(clamp(cloud.position[from * 3 + k]! / REACH, -1, 1) * 32767);
      // The octahedron unfolded on a square: a direction in two numbers.
      const [x, y, z] = [cloud.normal[from * 3]!, cloud.normal[from * 3 + 1]!, cloud.normal[from * 3 + 2]!];
      const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
      let [u, v] = [x / sum, y / sum];
      if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
      face[i * 4] = Math.round(u * 127);
      face[i * 4 + 1] = Math.round(v * 127);
      face[i * 4 + 2] = Math.round(clamp(cloud.light[from]!) * 127);
      face[i * 4 + 3] = cloud.part[from]!;
    }
    return { place: new BufferAttribute(place, 4, true), face: new BufferAttribute(face, 4, true), marks: cloud.marks };
  }

  /** The points of a shape that is worked out here. A figure that could not be had is a helix: the form is still there to be gone to. */
  private drawn(shape: ShapeId, count: number): Steps {
    if (shape === "galaxy") return galaxySteps(count);
    if (shape === "house") return houseSteps(count);
    if (shape === "genesis" && this.source.figure) return figureSteps(count, this.source.figure);
    return helixSteps(count, this.technologies);
  }

  /** Goes on with what is being made, for about so many milliseconds. */
  private work(budget: number): void {
    const until = performance.now() + budget;
    while (this.making) {
      const { shape, steps } = this.making;
      const step = steps.next();
      if (step.done) {
        this.made.set(shape, step.value);
        this.making = null;
        if (shape === "house") this.addHouse();
        return;
      }
      if (performance.now() >= until) return;
    }
  }

  private addBody(shape: ShapeId, { position, index }: Body): void {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setIndex(new BufferAttribute(index, 1));
    this.stand(shape, geometry);
  }

  /** The building's own solids, from the lobby's miniature, under its points. */
  private addHouse(): void {
    if (this.bodies.has("house")) return;
    const solids = miniatureGeometry(true);
    const position = solids.getAttribute("position");
    const placed = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i += 1) placed.set(houseAt(position.getX(i), position.getY(i), position.getZ(i) - 0.12), i * 3);
    solids.dispose();
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(placed, 3));
    this.stand("house", geometry);
  }

  private stand(shape: ShapeId, geometry: BufferGeometry): void {
    const [dark, mask] = [new Mesh(geometry, this.body), new Mesh(geometry, this.mask)];
    dark.name = `Neural:body:${shape}`;
    dark.renderOrder = 7.1;
    mask.name = `Neural:mask:${shape}`;
    mask.renderOrder = -1;
    for (const mesh of [dark, mask]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.root.add(mesh);
    }
    this.bodies.set(shape, { dark, mask });
  }

  /** The threads along the brain's surface: every way, drawn faint at its two ends and lit where the spark is. */
  private weave(ways: readonly Way[]): void {
    const position: number[] = [];
    const along: number[] = [];
    ways.forEach((way, which) => {
      const nodes = way.nodes.length / 3;
      for (let i = 0; i + 1 < nodes; i += 1) {
        for (const at of [i, i + 1]) {
          // A hair over the surface.
          position.push(way.nodes[at * 3]! * 1.004, way.nodes[at * 3 + 1]! * 1.004, way.nodes[at * 3 + 2]! * 1.004);
          along.push(at / (nodes - 1), which);
        }
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(Float32Array.from(position), 3));
    geometry.setAttribute("aAlong", new BufferAttribute(Float32Array.from(along), 2));
    this.threads = new LineSegments(geometry, this.thread);
    this.threads.name = "Neural:threads";
    this.threads.renderOrder = 7.3;
    this.threads.frustumCulled = false;
    this.root.add(this.threads);
  }

  /** One frame. */
  update(delta: number, ask: CoreAsk): void {
    if (!this.brain) return;
    if (!this.calm) this.clock += delta;
    const { cloud, change, fall } = this;
    const u = cloud.uniforms;

    // What is still to be made: what is asked for before anything; the rest once somebody is near.
    if (!this.making) {
      const next = !this.made.has(ask.shape) ? ask.shape : ask.near > SOON || ask.open ? SHAPES.find((shape) => !this.made.has(shape)) : undefined;
      if (next) this.making = this.begin(next);
    }
    if (this.making) this.work(this.making.shape === ask.shape ? 6 : 2.2);

    // Gone into the hole, it can be made another shape unseen: it comes back out as what was last asked for.
    if (fall.gone && change.wanted !== ask.shape && this.made.has(ask.shape)) {
      change.put(ask.shape);
      this.bind();
    } else change.ask(ask.shape);
    if (change.step(delta, (shape) => this.made.has(shape))) this.bind();
    else if (change.progress >= 1 && this.cloudGeometry.getAttribute("position") !== this.made.get(change.to)?.place) this.bind();
    fall.step(delta, ask.falling);

    const ease = (now: number, target: number, rate: number) => (this.calm ? target : now + (target - now) * (1 - Math.exp(-delta * rate)));
    this.shown = ease(this.shown, 1, 2.4);
    this.sway = ease(this.sway, ask.open || fall.time > 0 ? 0 : 1, 1.6);
    this.yaw = ease(this.yaw, ask.yaw, 14);
    this.pitch = ease(this.pitch, clamp(ask.pitch, -HAND.pitch, HAND.pitch), 14);

    // How it stands: slowly this way and that by itself, never round and round.
    const lull = Math.sin(this.clock * 0.42) * 0.72 + Math.sin(this.clock * 0.173 + 1.1) * 0.5;
    const nod = Math.sin(this.clock * 0.29 + 0.7) * 0.018 * this.sway;
    standing(change.from, this.yaw + lull * STANCE[change.from].sway * this.sway, this.pitch + nod, this.turnFrom);
    standing(change.to, this.yaw + lull * STANCE[change.to].sway * this.sway, this.pitch + nod, this.turnTo);
    (u.uTurnFrom!.value as Matrix3).copy(this.turnFrom);
    (u.uTurnTo!.value as Matrix3).copy(this.turnTo);
    const [liftFrom, liftTo] = [STANCE[change.from].lift, STANCE[change.to].lift];
    (u.uLift!.value as Vector2).set(liftFrom, liftTo);
    u.uProgress!.value = change.progress;
    u.uTime!.value = this.clock;
    u.uStill!.value = this.calm ? 0 : 1;
    u.uMetres!.value = CORE.size;
    u.uFall!.value = fall.time;
    u.uHole!.value = Math.max(0.02, ask.hole / CORE.size);
    u.uShown!.value = this.shown;
    const [before, after] = [FINISH[change.from], FINISH[change.to]];
    (u.uFinishFrom!.value as Vector4).set(before.solid, before.glow, before.dot * this.grain, before.gain);
    (u.uFinishTo!.value as Vector4).set(after.solid, after.glow, after.dot * this.grain, after.gain);
    (u.uEmber!.value as Vector2).set(before.ember ?? PARTS, after.ember ?? PARTS);
    this.light(u.uLitFrom!.value as Float32Array, change.from, ask, delta);
    if (change.from === change.to) (u.uLitTo!.value as Float32Array).set(u.uLitFrom!.value as Float32Array);
    else this.light(u.uLitTo!.value as Float32Array, change.to, ask, delta);
    this.points.visible = !fall.gone && this.shown > 0.01;

    // How much of the shape's own things there is: gone at the first of a change, there again at the last of it.
    const whole = (shape: ShapeId) => {
      const leaving = change.from === shape ? 1 - smooth(0, 0.16, change.progress) : 0;
      const coming = change.to === shape ? smooth(0.86, 1, change.progress) : 0;
      return Math.max(leaving, coming) * smooth(0.5, 1, this.shown);
    };
    for (const [shape, { dark, mask }] of this.bodies) {
      const there = TO_BODY[shape] && fall.time < FALL.undone ? whole(shape) : 0;
      dark.visible = there > 0.01;
      // Coming and going it only veils what is behind it, and hides nothing: it must not cut the points that go through it.
      mask.visible = there > 0.99;
      if (!dark.visible) continue;
      (this.body.uniforms.uTurn!.value as Matrix3).copy(change.to === shape ? this.turnTo : this.turnFrom);
      this.body.uniforms.uLift!.value = STANCE[shape].lift;
      this.body.uniforms.uMetres!.value = CORE.size;
      this.body.uniforms.uShown!.value = there;
      this.body.uniforms.uFall!.value = fall.time;
      // Whole, there is nothing of what is behind it to be mixed in.
      this.body.blending = mask.visible ? NoBlending : NormalBlending;
    }
    this.veilOf.uniforms.uShown!.value = 0.62 * this.shown * (1 - smooth(0.2, 0.9, fall.time));
    this.veil.visible = this.veilOf.uniforms.uShown!.value > 0.01;

    // What is drawn over the points goes at the first of the fall.
    const yet = 1 - smooth(0, 0.22, fall.time);
    this.run(delta, ask, whole("brain") * yet);
    if (this.threads) {
      const there = whole("brain") * yet;
      this.threads.visible = there > 0.01;
      (this.thread.uniforms.uTurn!.value as Matrix3).copy(change.to === "brain" ? this.turnTo : this.turnFrom);
      this.thread.uniforms.uLift!.value = STANCE.brain.lift;
      this.thread.uniforms.uMetres!.value = CORE.size;
      this.thread.uniforms.uShown!.value = there * (0.5 + 0.5 * (ask.open ? 1 : ask.near));
      this.thread.uniforms.uWay!.value = this.spark ? this.spark.way : -1;
      this.thread.uniforms.uHead!.value = this.spark && !this.spark.toPost ? clamp(this.spark.time / SPARK.seconds) * 1.0001 : 0;
    }
    this.join(ask, whole("dna") * yet);
    this.place(ask, delta);
  }

  /** How brightly each part of a shape is lit: all alike, unless something of it has been asked about. */
  private light(into: Float32Array, shape: ShapeId, ask: CoreAsk, delta: number): void {
    const rate = this.calm ? 1 : 1 - Math.exp(-delta * 7);
    for (let part = 0; part < PARTS; part += 1) {
      let target = 1;
      if (shape === "dna" && ask.made) {
        const technology = part - PART.dnaTech;
        target = part < MARKS ? (ask.made.projects.includes(part) ? 1.45 : 0.16) : technology === ask.made.technology ? 1.7 : 0.16;
      } else if ((shape === "dna" || shape === "galaxy") && ask.picked >= 0) target = part === ask.picked ? 1.4 : part < MARKS ? 0.55 : part === PART.galaxyCore && shape === "galaxy" ? 0.8 : 0.5;
      else if (shape === "house" && ask.storey !== null) target = part === ask.storey ? 1.75 : part < MARKS ? 0.2 : 0.42;
      into[part] = into[part]! + (target - into[part]!) * rate;
    }
  }

  /** The spark: along one of the brain's ways, now and then; and once down to the post, to meet whoever comes up to it. */
  private run(delta: number, ask: CoreAsk, there: number): void {
    const ways = this.brain!.ways;
    const lights = this.cloud.uniforms.uSpark!.value as Vector4[];
    const { greeting } = SPARK;
    for (const light of lights) light.w = 0;
    if (!ask.near) this.greeted = false;
    if (this.calm || there < 0.99 || ways.length === 0) {
      this.spark = null;
      this.wait = Math.max(this.wait, 1.2);
    } else if (!this.greeted && !ask.open && this.toMeet && (ask.atPost || ask.near >= greeting.near)) {
      // Whatever was running gives way to it.
      this.greeted = true;
      this.greetings += 1;
      this.spark = { way: -1, time: 0, toPost: true };
    } else if (!this.spark) {
      this.wait -= delta;
      if (this.wait <= 0) {
        const among = ways.map((way, i) => (way.to === null ? -1 : i)).filter((i) => i >= 0);
        this.spark = { way: among[Math.floor(this.random() * among.length)] ?? 0, time: 0, toPost: false };
        this.sparks += 1;
      }
    }
    if (this.spark) {
      this.spark.time += delta;
      const { way, time, toPost } = this.spark;
      const run = toPost ? this.toMeet! : ways[way]!;
      const seconds = toPost ? greeting.surface : SPARK.seconds;
      if (time < seconds) {
        // The points it passes are lit by it, and those it has just left still are.
        const t = time / seconds;
        const strong = Math.min(1, Math.sin(Math.PI * Math.min(1, t * 1.02)) * 1.6) * (toPost ? 1.5 : 1);
        this.along(run, t, this.at).applyMatrix3(this.turnTo).y += STANCE.brain.lift;
        lights[0]!.set(this.at.x, this.at.y, this.at.z, strong);
        this.along(run, Math.max(0, t - 0.09), this.at).applyMatrix3(this.turnTo).y += STANCE.brain.lift;
        lights[2]!.set(this.at.x, this.at.y, this.at.z, 0.55 * strong);
      }
      // Come over by the visitor, the camera is where it would fly to.
      const over = toPost ? seconds + greeting.flight + greeting.flare : seconds + 0.35;
      if (time >= over || (toPost && ask.open && time >= seconds)) {
        this.spark = null;
        this.wait = SPARK.least + this.random() * (SPARK.most - SPARK.least);
      }
    }
    // The project picked keeps the surface round it lit.
    if (ask.picked >= 0 && there > 0.5) {
      const marks = this.made.get("brain")?.marks;
      if (marks) {
        this.at.fromArray(marks.position, ask.picked * 3).applyMatrix3(this.turnTo).y += STANCE.brain.lift;
        lights[1]!.set(this.at.x, this.at.y, this.at.z, 0.85 * there);
      }
    }
  }

  private along({ nodes }: Way, t: number, into: Vector3): Vector3 {
    const last = nodes.length / 3 - 1;
    const s = clamp(t) * last;
    const i = Math.min(last - 1, Math.floor(s));
    return into.fromArray(nodes, i * 3).lerp(this.other.fromArray(nodes, (i + 1) * 3), s - i);
  }

  /** On the helix: threads from the technology asked about to each project made with it. */
  private join(ask: CoreAsk, there: number): void {
    const made = ask.made;
    if (made && made !== this.arcFor) {
      const marks = this.made.get("dna")?.marks;
      if (marks) {
        this.arcFor = made;
        const position = this.arcGeometry.getAttribute("position") as BufferAttribute;
        const along = this.arcGeometry.getAttribute("aAlong") as BufferAttribute;
        const a = technologyAt(made.technology, this.technologies);
        let at = 0;
        for (const project of made.projects) {
          const b = [0, 1, 2].map((k) => marks.position[project * 3 + k]!) as [number, number, number];
          // From the one strand to the other as a rung goes, bent a little to one side: so they are told apart from the rungs.
          const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
          const long = Math.hypot(dx, dz) || 1;
          const node = (t: number): [number, number, number] => {
            const bend = 0.1 * Math.sin(Math.PI * t);
            return [a[0] + dx * t - (dz / long) * bend, a[1] + (b[1] - a[1]) * t, a[2] + dz * t + (dx / long) * bend];
          };
          for (let i = 0; i + 1 < ARC; i += 1) for (const k of [i, i + 1]) {
            const t = k / (ARC - 1);
            position.setXYZ(at, ...node(t));
            along.setXY(at, t, project);
            at += 1;
          }
        }
        this.arcGeometry.setDrawRange(0, at);
        position.needsUpdate = true;
        along.needsUpdate = true;
      }
    } else if (!made) this.arcFor = null;
    const shown = made ? there : 0;
    this.arcs.visible = shown > 0.01;
    (this.arc.uniforms.uTurn!.value as Matrix3).copy(this.change.to === "dna" ? this.turnTo : this.turnFrom);
    this.arc.uniforms.uLift!.value = STANCE.dna.lift;
    this.arc.uniforms.uMetres!.value = CORE.size;
    this.arc.uniforms.uShown!.value = shown;
    this.arc.uniforms.uWhole!.value = 1;
  }

  /** Where the stars are for this frame, and how bright: the six projects, the technologies on the helix, the spark. */
  private place(ask: CoreAsk, delta: number): void {
    const { change, fall } = this;
    const position = this.starGeometry.getAttribute("position") as BufferAttribute;
    const star = this.starGeometry.getAttribute("aStar") as BufferAttribute;
    const from = this.made.get(change.from)?.marks ?? null;
    const to = this.made.get(change.to)?.marks ?? null;
    const k = smooth(0, 0.84, change.progress);
    const gathering = smooth(0, FALL.gather + 0.1, fall.time);
    for (let i = 0; i < MARKS; i += 1) {
      const a = from ? this.at.fromArray(from.position, i * 3).applyMatrix3(this.turnFrom) : null;
      const b = to ? this.other.fromArray(to.position, i * 3).applyMatrix3(this.turnTo) : null;
      if (a) a.y += STANCE[change.from].lift;
      if (b) b.y += STANCE[change.to].lift;
      const p = a && b ? this.world.lerpVectors(a, b, k) : this.world.copy(a ?? b ?? this.world.set(0, 0, 0));
      if (a && b && k > 0 && k < 1) {
        // The same current the points go with.
        const swing = 4 * k * (1 - k) * 0.42;
        const x = p.x;
        p.x += p.z * swing;
        p.z -= x * swing;
      }
      p.multiplyScalar(1 - gathering);
      position.setXYZ(i, p.x, p.y, p.z);
      const there = (marked(change.from) ? 1 - k : 0) + (marked(change.to) ? k : 0);
      const part = ask.made && change.to === "dna" ? (ask.made.projects.includes(i) ? 1.1 : 0.12) : ask.picked < 0 ? 1 : ask.picked === i ? 1.35 : 0.5;
      const target = there * part * (0.62 + 0.38 * (ask.open ? 1 : ask.near)) * this.shown;
      this.markShown[i] = this.calm ? target : this.markShown[i]! + (target - this.markShown[i]!) * (1 - Math.exp(-delta * 9));
      const gone = 1 - smooth(FALL.gather, FALL.gather + 0.35, fall.time);
      star.setXYZ(i, this.markShown[i]! * gone * (1 + 0.6 * gathering), ask.picked === i ? 0.33 : 0.25, 0.8);
    }
    // The technologies: small lights along the second strand, the one asked about by itself.
    const helixThere = (change.to === "dna" ? smooth(0.8, 1, change.progress) : change.from === "dna" ? 1 - smooth(0, 0.2, change.progress) : 0) * (1 - gathering);
    const turn = change.to === "dna" ? this.turnTo : this.turnFrom;
    for (let i = 0; i < TECHNOLOGIES; i += 1) {
      const at = MARKS + i;
      if (helixThere <= 0.01 || i >= this.technologies) {
        star.setXYZ(at, 0, 0, 0);
        continue;
      }
      this.at.fromArray(this.technologyPlaces, i * 3).applyMatrix3(turn).y += STANCE.dna.lift;
      position.setXYZ(at, this.at.x, this.at.y, this.at.z);
      const on = ask.made ? (ask.made.technology === i ? 1.15 : 0.08) : 0.42;
      star.setXYZ(at, on * helixThere, ask.made?.technology === i ? 0.24 : 0.1, 0.35);
    }
    // The galaxy's middle: a glow, and no star.
    const middle = (change.to === "galaxy" ? smooth(0.45, 1, change.progress) : change.from === "galaxy" ? 1 - smooth(0, 0.5, change.progress) : 0) * (1 - gathering) * this.shown;
    position.setXYZ(STARS - 2, 0, STANCE.galaxy.lift, 0);
    star.setXYZ(STARS - 2, 0.34 * middle, 1.05, 0);
    // The spark: on the surface; then, to meet whoever comes, down from the stem, out through the ring's gap and up beside the post.
    const last = STARS - 1;
    star.setXYZ(last, 0, 0, 0);
    if (this.spark) {
      const { way, time, toPost } = this.spark;
      const { greeting } = SPARK;
      const run = toPost ? this.toMeet! : this.brain!.ways[way]!;
      const seconds = toPost ? greeting.surface : SPARK.seconds;
      if (time < seconds) {
        this.along(run, time / seconds, this.at).applyMatrix3(this.turnTo).y += STANCE.brain.lift;
        position.setXYZ(last, this.at.x, this.at.y, this.at.z);
        const there = toPost ? smooth(0, 0.12, time / seconds) : Math.min(1, Math.sin(Math.PI * clamp(time / seconds)) * 2);
        star.setXYZ(last, there * (toPost ? 1.25 : 0.95), toPost ? 0.27 : 0.18, 1);
      } else if (toPost) {
        const t = clamp((time - seconds) / greeting.flight);
        this.along(run, 1, this.at).applyMatrix3(this.turnTo).y += STANCE.brain.lift;
        const [px, py, pz] = [(POST.x - CORE.x) / CORE.size, (POST.height + greeting.over - CORE.y) / CORE.size, (POST.z - greeting.beside - CORE.z) / CORE.size];
        const s = t * t * (3 - 2 * t);
        // Down first, then out, and up to it.
        const low = Math.min(this.at.y, py) - 0.12;
        const y = (1 - s) * (1 - s) * this.at.y + 2 * s * (1 - s) * low + s * s * py;
        position.setXYZ(last, this.at.x + (px - this.at.x) * s, y, this.at.z + (pz - this.at.z) * s);
        const flare = t >= 1 ? clamp((time - seconds - greeting.flight) / greeting.flare) : 0;
        star.setXYZ(last, t >= 1 ? 1.7 * (1 - flare) * (1 - flare) : 1.25, 0.27 + 0.16 * Math.sqrt(flare), 1);
      }
    }
    position.needsUpdate = true;
    star.needsUpdate = true;
    this.star.uniforms.uMetres!.value = CORE.size;
    this.star.uniforms.uTime!.value = this.clock;
  }

  /** As the cloud is drawn: how big a point is on this picture, and which way the hole's disc lies in it. */
  private measure(renderer: WebGLRenderer, camera: Camera): void {
    const fov = (camera as PerspectiveCamera).fov ?? 46;
    const size = renderer.getDrawingBufferSize(this.buffer);
    this.cloud.uniforms.uPixels!.value = size.y / (2 * Math.tan((fov * Math.PI) / 360));
    (this.cloud.uniforms.uPicture!.value as Vector2).copy(size);
    // No point is less than a pixel or so, nor, near the eye, a disc.
    (this.cloud.uniforms.uDot!.value as Vector2).set(size.y < 700 ? 1.05 : 1.2, Math.max(9, size.y * 0.014));
    if (this.fall.time <= 0) return;
    const m = camera.matrixWorld;
    this.right.setFromMatrixColumn(m, 0);
    this.up.setFromMatrixColumn(m, 1);
    this.out.setFromMatrixColumn(m, 2);
    discFrame(this.right, this.up, this.out, HOLE_ROLL, this.cloud.uniforms.uDisc!.value as Matrix3);
  }

  /** As the stars are drawn: where each project's light falls in the picture, for whoever lays a target on it. */
  private picture(renderer: WebGLRenderer, camera: Camera): void {
    const fov = (camera as PerspectiveCamera).fov ?? 46;
    this.star.uniforms.uPixels!.value = renderer.getDrawingBufferSize(this.buffer).y / (2 * Math.tan((fov * Math.PI) / 360));
    if (!this.onPicture) return;
    const { change } = this;
    const position = this.starGeometry.getAttribute("position") as BufferAttribute;
    const still = change.progress >= 1 && this.fall.time <= 0 && marked(change.to);
    const marks = this.made.get(change.to)?.marks ?? null;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    for (let i = 0; i < MARKS; i += 1) {
      const seen = this.seen[i]!;
      this.world.set(position.getX(i), position.getY(i), position.getZ(i)).multiplyScalar(CORE.size).add(this.root.position);
      seen.depth = this.world.distanceTo(this.eye);
      let front = 1;
      if (still && marks && FINISH[change.to].solid > 0) {
        // On a surface, a place that has turned away is behind it.
        this.facing.fromArray(marks.normal, i * 3).applyMatrix3(this.turnTo);
        const toEye = this.at.copy(this.eye).sub(this.world).normalize().dot(this.facing);
        front = change.to === "brain" ? smooth(-0.02, 0.2, toEye) : 1;
      }
      this.world.project(camera);
      seen.x = this.world.x * 0.5 + 0.5;
      seen.y = 0.5 - this.world.y * 0.5;
      seen.shown = still && this.world.z < 1 ? front : 0;
    }
    this.onPicture(this.seen, camera);
  }

  /**
   * How far it is to be turned by hand (radians, in all) for a project's light to face the visitor: as
   * little as it takes, the short way round. Null for a shape that shows every light from anywhere.
   */
  turnFor(mark: number): number | null {
    const shape = this.change.wanted;
    const normals = this.made.get(shape)?.marks?.normal;
    if (shape !== "brain" || !normals || mark < 0 || mark >= MARKS) return null;
    // Which way it faces about its own upright, and how far that is from the visitor's side as it is turned now.
    const faces = Math.atan2(normals[mark * 3 + 2]!, normals[mark * 3]!);
    const off = Math.atan2(Math.sin(faces - STANCE.brain.yaw - this.yaw), Math.cos(faces - STANCE.brain.yaw - this.yaw));
    const enough = 0.62;
    return Math.abs(off) <= enough ? null : this.yaw + off - Math.sign(off) * enough;
  }

  /** What the graphics card holds of the shapes is freed with the one geometry that is told of all of them. */
  private release(): void {
    let i = 0;
    for (const { place, face } of this.made.values()) {
      this.cloudGeometry.setAttribute(`held${i}`, place);
      this.cloudGeometry.setAttribute(`held${i + 1}`, face);
      i += 2;
    }
    this.cloudGeometry.dispose();
    this.made.clear();
  }

  dispose(): void {
    this.onPicture = null;
    this.making = null;
    this.release();
    for (const { dark } of this.bodies.values()) dark.geometry.dispose();
    this.bodies.clear();
    this.threads?.geometry.dispose();
    this.arcGeometry.dispose();
    this.starGeometry.dispose();
    this.veil.geometry.dispose();
    for (const material of [this.cloud, this.body, this.mask, this.star, this.thread, this.arc, this.veilOf]) material.dispose();
    this.root.clear();
  }
}

