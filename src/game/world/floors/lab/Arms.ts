import { CircleGeometry, DoubleSide, Group, Matrix4, Mesh, Sphere, Vector3, type BufferGeometry, type ShaderMaterial } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { QualityTier } from "@/game/quality/profiles";
import { buildArm, PART, PARTS } from "./armModel";
import { ARM_BUILT as ARM, ARM_SIZE, GUIDE, attending, between, eased, posesOf, type Joints, type Poses } from "./armPoses";
import { at, box, chamfered, Kit, rod, Strung } from "./hardware";
import { REST_SHAPE, SHAPES, type ShapeId } from "./neural/plan";
import { ARMS, armBase, FORMING, PIT } from "./plan";
import { contactShadowMaterial, hardwareMaterial, TONE, type HallUniforms } from "./shading";

/**
 * The two arms that calibrate the ring (the brief of 20 Dec 2026, pictures 01 and 05): white
 * manipulators of one family standing on the floor either side of the pit, each with its own
 * pose. What they are made of is lab/armModel.ts; where their joints may go, lab/armPoses.ts.
 * Here they move.
 *
 * As the visitor walks out of the lift, once a visit: the right-hand one seats a small piece in
 * the guide of a coil and opens its fingers once it is down; the left-hand one comes down and
 * settles on the sight. Then both wait, their fingertips either side of what hangs there — the
 * Neural Core (lab/neural), whose shape they go with: a short move of both when it becomes another
 * (armPoses.ts, ATTEND), and their wrists after the hand that turns it. A black hole run at the command post: the fingers open, the wrists rise, and
 * both fold back over their own bases, outside the railing — and come back when it is left.
 * Run in the middle of the calibration, the piece stays in the fingers that hold it and is
 * seated afterwards: nothing is dropped, nothing jumps.
 *
 * A move is from five angles to five others, eased, inside the joints' limits: no length ever
 * changes. Both arms are one draw (and their hoses and pistons another): each vertex knows its
 * part, and each part is one matrix.
 */

/** Once a visit: a visitor who saw the calibration finds it done when they come back to the floor. */
let calibratedThisVisit = false;

/** For tests: a visit begins again. */
export function forgetCalibration(): void {
  calibratedThisVisit = false;
}

interface Move {
  readonly to: Joints;
  readonly seconds: number;
  readonly then?: () => void;
}

const T = new Matrix4();
const R = new Matrix4();
const copy = (to: Joints, from: Joints) => {
  to.yaw = from.yaw;
  to.shoulder = from.shoulder;
  to.elbow = from.elbow;
  to.wrist = from.wrist;
  to.grip = from.grip;
};

/** One arm in motion: where its joints are, the moves it has still to make, and its parts' matrices. */
class Arm {
  readonly joints: Joints;
  readonly poses: Poses;
  private readonly from: Joints;
  private readonly shown: Joints;
  private readonly base = new Matrix4();
  private readonly turret = new Matrix4();
  private queue: readonly Move[] = [];
  private index = 0;
  private spent = 0;

  constructor(
    which: "placer" | "checker",
    private readonly parts: Matrix4[],
    private readonly first: number,
    /** Its own rhythm when it waits. */
    private readonly phase: number,
  ) {
    const angle = ARMS[which].angle;
    const foot = armBase(angle);
    this.poses = posesOf(which);
    this.joints = { ...this.poses.wait };
    this.from = { ...this.joints };
    this.shown = { ...this.joints };
    // The base faces the pit's middle: its own +x points there. The arm's size is here, once:
    // every part is placed on the one before it, in the lengths it was modelled with.
    this.base.makeTranslation(foot.x, 0, foot.z).multiply(R.makeRotationY(-(angle + Math.PI))).multiply(new Matrix4().makeScale(ARM_SIZE, ARM_SIZE, ARM_SIZE));
    parts[first + PART.base]!.copy(this.base);
  }

  /** The hand's matrix: what it holds goes with it. */
  get hand(): Matrix4 {
    return this.parts[this.first + PART.hand]!;
  }

  get busy(): boolean {
    return this.index < this.queue.length;
  }

  /** Begins a run of moves from wherever it is. */
  go(moves: readonly Move[]): void {
    this.queue = moves;
    this.index = 0;
    this.spent = 0;
    copy(this.from, this.joints);
  }

  /** Is there at once, with nothing left to do. */
  set(pose: Joints): void {
    this.queue = [];
    this.index = 0;
    copy(this.joints, pose);
  }

  /** One frame: goes on with its moves, then puts its parts in place. `sway` is how much of its waiting it shows (0 to 1), `after` how far its wrist goes after what it waits on. */
  step(delta: number, time: number, sway: number, after = 0): void {
    let left = delta;
    while (this.index < this.queue.length && left > 0) {
      const move = this.queue[this.index]!;
      const used = Math.min(move.seconds - this.spent, left);
      this.spent += used;
      left -= used;
      between(this.from, move.to, eased(move.seconds > 0 ? this.spent / move.seconds : 1), this.joints);
      if (this.spent >= move.seconds - 1e-9) {
        copy(this.joints, move.to);
        copy(this.from, move.to);
        this.index += 1;
        this.spent = 0;
        move.then?.();
      }
    }
    // Waiting, nothing stands quite still: a servo holding against its own weight.
    copy(this.shown, this.joints);
    if (sway > 0) {
      const t = time + this.phase;
      this.shown.shoulder += Math.sin(t * 0.61) * 0.004 * sway;
      this.shown.elbow += Math.sin(t * 0.83 + 1.3) * 0.006 * sway;
      this.shown.wrist += Math.sin(t * 0.47 + 0.4) * 0.012 * sway;
      this.shown.grip += (0.5 + 0.5 * Math.sin(t * 0.29)) * 0.08 * sway;
      this.shown.wrist += after;
      this.shown.yaw += after * 0.12;
    }
    this.place(this.shown);
  }

  private place(j: Joints): void {
    const { parts, first } = this;
    const sx = ARM.shoulder.forward;
    const sy = ARM.shoulder.up;
    this.turret.copy(this.base).multiply(T.makeTranslation(0, ARM.plinth, 0)).multiply(R.makeRotationY(-j.yaw));
    parts[first + PART.turret]!.copy(this.turret);
    parts[first + PART.upper]!.copy(this.turret).multiply(T.makeTranslation(sx, sy, 0)).multiply(R.makeRotationZ(j.shoulder));
    const ex = sx + ARM.upper * Math.cos(j.shoulder);
    const ey = sy + ARM.upper * Math.sin(j.shoulder);
    parts[first + PART.fore]!.copy(this.turret).multiply(T.makeTranslation(ex, ey, 0)).multiply(R.makeRotationZ(j.elbow));
    const wx = ex + ARM.fore * Math.cos(j.elbow);
    const wy = ey + ARM.fore * Math.sin(j.elbow);
    const hand = parts[first + PART.hand]!.copy(this.turret).multiply(T.makeTranslation(wx, wy, 0)).multiply(R.makeRotationZ(j.wrist));
    const open = j.grip * ARM.spread;
    parts[first + PART.fingerUp]!.copy(hand).multiply(T.makeTranslation(ARM.knuckle.along, ARM.knuckle.off, 0)).multiply(R.makeRotationZ(open));
    parts[first + PART.fingerDown]!.copy(hand).multiply(T.makeTranslation(ARM.knuckle.along, -ARM.knuckle.off, 0)).multiply(R.makeRotationZ(-open));
  }
}

/** A pose with other fingers. */
const gripped = (pose: Joints, grip: number): Joints => ({ ...pose, grip });

/** How the piece sits in the fingers that hold it: its foot past the fingertips, its length back along the hand. */
const HELD = new Matrix4().makeTranslation(ARM.hand + GUIDE.held / ARM_SIZE, 0, 0).multiply(new Matrix4().makeRotationZ(Math.PI / 2));

export class Assembly {
  readonly root = new Group();
  private readonly parts: Matrix4[] = [];
  private readonly placer: Arm;
  private readonly checker: Arm;
  private readonly piece: Mesh;
  private readonly rigid: Mesh;
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: ShaderMaterial[] = [];
  /** Where in the rigid geometry the small things begin: left undrawn on a modest machine. */
  private readonly fine: number;
  /** Whether the piece is still in the placer's fingers. */
  private held = true;
  /** before the visitor is seen · calibrating · waiting on the sight · away from the pit while a hole is made. */
  private state: "before" | "calibrating" | "waiting" | "away" = "before";
  private sway = 0;
  private onSight = 0;
  /** What they wait on; and where each waits on each of the shapes it can be. */
  private shape: ShapeId = REST_SHAPE;
  private readonly waits: Readonly<Record<ShapeId, readonly [Joints, Joints]>>;
  /** How far the wrists are after the hand that turns the core (radians), eased. */
  private follow = 0;

  constructor(
    private readonly shared: HallUniforms,
    floorY: number,
    private readonly calm: boolean,
  ) {
    this.root.name = "Lab:Arms";
    this.root.position.y = floorY;
    for (let i = 0; i < PARTS * 2; i += 1) this.parts.push(new Matrix4());
    this.placer = new Arm("placer", this.parts, 0, 0);
    this.checker = new Arm("checker", this.parts, PARTS, 2.7);

    this.waits = Object.fromEntries(SHAPES.map((shape) => [shape, [attending("placer", shape), attending("checker", shape)]])) as unknown as Record<ShapeId, readonly [Joints, Joints]>;

    // Both arms, one geometry: the big pieces of each, then the small things of each.
    const kit = new Kit();
    const strung = new Strung();
    buildArm(kit, strung, 0, false);
    buildArm(kit, strung, PARTS, false);
    this.fine = kit.size;
    buildArm(kit, null, 0, true);
    buildArm(kit, null, PARTS, true);
    // Neither geometry says where it is until the shader has placed it: both are told the space the arms move in.
    const space = new Sphere(new Vector3(PIT.x, 2.6, PIT.z), ARMS.reach + ARMS.foot + 1.6);
    const body = this.geo(kit.build());
    body.boundingSphere = space;
    this.rigid = new Mesh(body, this.keep(hardwareMaterial(shared, { parts: this.parts })));
    this.rigid.name = "Arms:parts";
    const lines = this.geo(strung.build());
    lines.boundingSphere = space;
    const hoses = new Mesh(lines, this.keep(hardwareMaterial(shared, { parts: this.parts, strung: true, side: DoubleSide })));
    hoses.name = "Arms:hoses";

    // The calibration piece: a small block with a light, held by the arm that places it until it is seated.
    const small = new Kit();
    small.add(chamfered(0.09, GUIDE.height, 0.075, 0.012), TONE.graphite, { place: at(0, GUIDE.height / 2, 0) });
    small.add(box(0.094, 0.05, 0.03), TONE.amber, { place: at(0, GUIDE.height * 0.62, 0) });
    small.add(rod(0.022, 0.05, "y", 8), TONE.steel, { place: at(0, -0.015, 0) });
    this.piece = new Mesh(this.geo(small.build()), this.keep(hardwareMaterial(shared)));
    this.piece.name = "Arms:piece";
    this.piece.frustumCulled = false;

    // What each base leaves on the floor under itself.
    const shadows = [ARMS.placer, ARMS.checker].map((arm) => {
      const foot = armBase(arm.angle);
      const round = new CircleGeometry(ARMS.foot * 1.55, 28);
      round.rotateX(-Math.PI / 2);
      round.translate(foot.x, 0.012, foot.z);
      return round;
    });
    const shadow = new Mesh(this.geo(mergeGeometries(shadows)!), this.keep(contactShadowMaterial()));
    for (const round of shadows) round.dispose();
    shadow.name = "Arms:shadows";
    shadow.renderOrder = 1;

    this.root.add(shadow, this.rigid, hoses, this.piece);
    for (const child of this.root.children) {
      child.matrixAutoUpdate = false;
      child.updateMatrix();
    }

    if (calm || calibratedThisVisit) this.finish();
    else {
      this.placer.set(this.placer.poses.hover);
      this.checker.set(this.checker.poses.high);
    }
    this.step(0, 0);
  }

  /** Whether the calibration has begun (or is long done). */
  get running(): boolean {
    return this.state !== "before";
  }

  /** How far the two arms are on the sight, still, the beam between their fingers (0 to 1). */
  get aligned(): number {
    return this.onSight;
  }

  /** Whether the calibration piece is still in the fingers that place it. */
  get holding(): boolean {
    return this.held;
  }

  /** The visitor is on the floor: the calibration begins. */
  start(): void {
    if (this.state !== "before") return;
    this.state = "calibrating";
    calibratedThisVisit = true;
    this.placer.go(this.seating(0.5));
    const sight = this.waits[this.shape][1];
    this.checker.go([
      { to: this.checker.poses.high, seconds: 0.6 },
      { to: { ...sight, yaw: sight.yaw + 0.05, wrist: sight.wrist - 0.08 }, seconds: 2.1 },
      { to: { ...sight, yaw: sight.yaw - 0.022 }, seconds: 0.8 },
      { to: sight, seconds: 0.7 },
    ]);
  }

  /** Everything where the calibration leaves it: the piece seated, both arms on the sight. */
  finish(): void {
    calibratedThisVisit = true;
    this.state = "waiting";
    // The piece, on its guide, as the placer's fingers would have left it.
    this.placer.set(this.placer.poses.seat);
    this.placer.step(0, 0, 0);
    this.piece.matrix.multiplyMatrices(this.placer.hand, HELD);
    this.held = false;
    this.placer.set(this.waits[this.shape][0]);
    this.checker.set(this.waits[this.shape][1]);
    this.sway = this.calm ? 0 : 1;
    this.onSight = 1;
  }

  /**
   * What hangs between them is becoming another shape: both let it, a little, and go to where that one
   * is waited on. While they calibrate, or are away from the pit, it is only remembered.
   */
  attend(shape: ShapeId): void {
    if (shape === this.shape) return;
    this.shape = shape;
    if (this.state !== "waiting") return;
    [this.placer, this.checker].forEach((arm, which) => {
      const to = this.waits[shape][which]!;
      if (this.calm) arm.set(to);
      else arm.go([{ to: { ...arm.joints, wrist: arm.joints.wrist + 0.16, grip: 1 }, seconds: 0.4 }, { to, seconds: 1.35 }]);
    });
  }

  /** A black hole is run at the post: the fingers open, the wrists rise, both fold back over their bases. */
  recoil(): void {
    if (this.state === "away") return;
    this.state = "away";
    for (const arm of [this.placer, this.checker]) {
      // The one that still holds the piece keeps hold of it.
      const holds = arm === this.placer && this.held;
      const back = gripped(arm.poses.back, holds ? 0 : arm.poses.back.grip);
      if (this.calm) {
        arm.set(back);
        continue;
      }
      arm.go([
        { to: gripped(arm.joints, holds ? 0 : 1), seconds: FORMING.pulse },
        { to: gripped(arm.poses.clear, holds ? 0 : 1), seconds: FORMING.converge - FORMING.pulse },
        { to: back, seconds: FORMING.born - FORMING.converge },
      ]);
    }
  }

  /** The exercise is left: both come back to the sight (and the piece, if it was never seated, is seated now). */
  settle(): void {
    if (this.state !== "away") return;
    if (this.calm) {
      this.finish();
      return;
    }
    this.state = "calibrating";
    // A moment after the core has begun to come back: they come in once it is what it was.
    const [right, left] = this.waits[this.shape];
    this.placer.go(this.held ? this.seating(0) : [{ to: { ...this.placer.joints }, seconds: 0.5 }, { to: right, seconds: 2.2 }]);
    this.checker.go([{ to: { ...this.checker.joints }, seconds: 0.5 }, { to: left, seconds: 2.2 }]);
  }

  /** One frame. `turning` is how fast the core is being turned by hand (radians a second): the wrists go a little after it. */
  update(delta: number, turning = 0): void {
    const target = this.calm ? 0 : Math.min(0.13, Math.max(-0.13, turning * 0.05));
    this.follow += (target - this.follow) * Math.min(1, delta * 5);
    this.step(delta, this.shared.uTime.value);
  }

  setTier(tier: QualityTier): void {
    const all = this.rigid.geometry.getAttribute("position").count;
    this.rigid.geometry.setDrawRange(0, tier === "low" ? this.fine : all);
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.root.clear();
  }

  /** The placer's part of the calibration: over the guide, down onto it, the fingers open, up, and to the sight. */
  private seating(wait: number): Move[] {
    const { hover, seat } = this.placer.poses;
    const sight = this.waits[this.shape][0];
    return [
      { to: hover, seconds: wait > 0 ? wait : 1.7 },
      {
        to: seat,
        seconds: 1.5,
        // Down: from here on the piece is the machine's, exactly where the fingers put it.
        then: () => {
          this.held = false;
        },
      },
      { to: gripped(seat, 0.9), seconds: 0.45 },
      { to: gripped(hover, 0.9), seconds: 0.75 },
      { to: sight, seconds: 2.2 },
    ];
  }

  private step(delta: number, time: number): void {
    if (this.state === "calibrating" && !this.placer.busy && !this.checker.busy) this.state = "waiting";
    const waiting = this.state === "waiting";
    const towards = (now: number, target: number, seconds: number) => (this.calm ? target : now + Math.sign(target - now) * Math.min(Math.abs(target - now), delta / seconds));
    this.sway = this.calm ? 0 : towards(this.sway, waiting ? 1 : 0, 0.8);
    this.onSight = towards(this.onSight, waiting ? 1 : 0, waiting ? 0.7 : 0.25);
    this.placer.step(delta, time, this.sway, this.follow * this.sway);
    this.checker.step(delta, time, this.sway, -this.follow * this.sway);
    if (this.held) this.piece.matrix.multiplyMatrices(this.placer.hand, HELD);
  }

  private keep(material: ShaderMaterial): ShaderMaterial {
    this.materials.push(material);
    return material;
  }

  private geo<G extends BufferGeometry>(geometry: G): G {
    this.geometries.push(geometry);
    return geometry;
  }
}
