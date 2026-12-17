import { Vector3 } from "three";
import { drawer } from "@/game/staff/brain";
import { insideLump, outOfLump, sandHeight, type Reef } from "./reef";
import { SPECIES, type FishKind } from "./species";

/**
 * What the fish do: each one decides where it is going by the habits of its kind, and gets
 * there as a fish does — always forwards, turning at a rate its body allows, slowing to turn,
 * keeping clear of the glass, the sand, the surface, the rock, the corals and of each other.
 * Nothing is scripted and nothing is in step: every fish has its own clock, its own pace and
 * its own next idea, drawn from a seeded draw (the same tank swims the same way for the same
 * seed: the tests rely on it).
 *
 *   clownfish    a pair that keeps to its anemone, hovering in the tentacles, with a short
 *                trip out now and then
 *   blue tang    patrols the length of the tank, mid-water, and stops to look about
 *   yellow tang  goes from rock to rock grazing, nose down
 *   chromis      a loose school in the open water over the reef
 *   gramma       keeps to its ledge
 *   firefish     hovers over the sand by its burrow, a few centimetres up
 *
 * And the visitor: somebody who stands still by the long glass, or looks into the tank, draws
 * the curious ones (the tangs, a few chromis, the clownfish to the near edge of their anemone)
 * to the glass in front of them; somebody who comes at it running sends the small ones into
 * the rock for a few seconds. Everything is in the reef's frame (frame.ts), in metres.
 */

/** The visitor, as the tank sees them: on the plan in the reef's frame, how fast they move, and whether they are looking into it. */
export interface Onlooker {
  readonly x: number;
  readonly z: number;
  readonly speed: number;
  readonly watching: boolean;
}

type Mode = "roam" | "hover" | "glass" | "flee";

export class Fish {
  readonly position = new Vector3();
  /** Which way it points: about y (0 is +x, the way its head is in its own frame) and up or down. */
  yaw = 0;
  pitch = 0;
  /** How it leans into a turn, and how much its body bends with it. */
  roll = 0;
  bend = 0;
  speed = 0;
  /** The tail's beat (radians, ever growing), how wide it swings, and the pectoral fins' sculling. */
  phase = 0;
  swing = 0.06;
  scull = 0;
  /** Whether the visitor's presence has got it to come over, 0..1. */
  interest = 0;
  mode: Mode = "roam";
  readonly target = new Vector3();
  /** Seconds until it thinks again. */
  timer = 0;
  /** Its own pace: a little faster or slower than its kind. */
  readonly pace: number;

  constructor(
    readonly kind: FishKind,
    readonly size: number,
    readonly seed: number,
    /** Its place in the school's list of its kind (who comes to the glass is decided by it). */
    readonly rank: number,
  ) {
    this.pace = 0.85 + ((seed * 0.618) % 0.3);
  }

  /** The way its head points. */
  forward(out = new Vector3()): Vector3 {
    const c = Math.cos(this.pitch);
    return out.set(Math.cos(this.yaw) * c, Math.sin(this.pitch), -Math.sin(this.yaw) * c);
  }
}

/** Who is in the tank, by kind, at each quality (the lowest keeps fewer small fish). */
export const ROSTER: Readonly<Record<FishKind, number>> = { clown: 2, tang: 1, yellow: 1, chromis: 5, gramma: 1, firefish: 2 };
export const LEAN_ROSTER: Readonly<Record<FishKind, number>> = { clown: 2, tang: 1, yellow: 1, chromis: 3, gramma: 1, firefish: 1 };

/** How far the visitor may be from the glass and still be noticed, how still they must be, and how fast is a fright (metres, m/s). */
const NOTICE = { reach: 1.9, still: 0.7, fright: 2.4 } as const;
/** How quickly interest grows and fades (per second). */
const INTEREST = { rise: 0.45, fall: 0.3 } as const;
/** How fast a fish may turn (radians a second) and pitch. */
const TURN = 2.6;
const PITCH_RATE = 1.6;
const PITCH_MAX = 0.55;

export class School {
  readonly fish: Fish[] = [];
  private readonly random: () => number;
  /** Where the chromis are heading together. */
  private readonly schoolTarget = new Vector3();
  private schoolTimer = 0;
  /** Seconds left of a fright. */
  private fright = 0;
  private readonly scratch = { a: new Vector3(), b: new Vector3(), c: new Vector3(), d: new Vector3(), e: new Vector3(), f: new Vector3(), g: new Vector3() };

  constructor(
    private readonly reef: Reef,
    private readonly width: number,
    private readonly length: number,
    private readonly depth: number,
    seed = 20261216,
  ) {
    this.random = drawer(seed);
    let serial = 0;
    for (const kind of Object.keys(ROSTER) as FishKind[]) {
      for (let rank = 0; rank < ROSTER[kind]; rank += 1) {
        const fish = new Fish(kind, 0.86 + this.random() * 0.26, (serial += 1), rank);
        fish.phase = this.random() * Math.PI * 2;
        fish.yaw = this.random() * Math.PI * 2;
        this.home(fish, fish.position);
        this.free(fish);
        fish.target.copy(fish.position);
        fish.timer = this.random() * 2;
        this.fish.push(fish);
      }
    }
    this.pickSchoolTarget();
  }

  /** One step of everything, `delta` seconds long; `visitor` is null with nobody by the tank. */
  update(delta: number, visitor: Onlooker | null): void {
    const dt = Math.min(0.05, Math.max(0, delta));
    if (dt === 0) return;
    const side = visitor ? Math.sign(visitor.x) || 1 : 0;
    const gap = visitor ? Math.abs(visitor.x) - this.width / 2 : Infinity;
    const near = visitor !== null && (visitor.watching || (gap < NOTICE.reach && Math.abs(visitor.z) < this.length / 2 + 0.8));
    const still = visitor !== null && (visitor.watching || visitor.speed < NOTICE.still);
    if (visitor && !visitor.watching && gap < NOTICE.reach + 0.6 && visitor.speed > NOTICE.fright && this.fright <= 0) {
      this.fright = 2.5 + this.random() * 1.5;
      for (const fish of this.fish) {
        if (this.skittish(fish)) {
          fish.mode = "flee";
          fish.timer = this.fright;
          this.refuge(fish, fish.target);
        }
      }
    }
    this.fright = Math.max(0, this.fright - dt);

    this.schoolTimer -= dt;
    if (this.schoolTimer <= 0) this.pickSchoolTarget();

    for (const fish of this.fish) {
      // Interest in the visitor grows while they stand by, and goes when they leave.
      const curious = this.curious(fish);
      fish.interest = Math.max(0, Math.min(1, fish.interest + (near && still && curious ? INTEREST.rise : -INTEREST.fall) * dt));
      this.think(fish, dt, visitor, side);
      this.swim(fish, dt, visitor, side);
    }
  }

  /** The small ones that hide when frightened. */
  private skittish(fish: Fish): boolean {
    return fish.kind === "chromis" || fish.kind === "gramma" || fish.kind === "firefish" || fish.kind === "clown";
  }

  /** The ones that come to the glass. */
  private curious(fish: Fish): boolean {
    return fish.kind === "tang" || fish.kind === "yellow" || fish.kind === "clown" || (fish.kind === "chromis" && fish.rank < 2);
  }

  /** Where a fish of this kind keeps when it has nothing better to do. */
  private home(fish: Fish, out: Vector3): Vector3 {
    const { reef, random } = this;
    const W = this.width / 2;
    const Lh = this.length / 2;
    switch (fish.kind) {
      case "clown":
        return out.copy(reef.anemone).add(new Vector3((random() - 0.5) * 0.08, random() * 0.05, (random() - 0.5) * 0.08));
      case "gramma":
        return out.copy(reef.ledge).add(new Vector3((random() - 0.5) * 0.04, (random() - 0.5) * 0.04, (random() - 0.5) * 0.08));
      case "firefish": {
        out.copy(reef.burrow).add(new Vector3((random() - 0.5) * 0.08, 0, (random() - 0.5) * 0.1));
        out.y = sandHeight(out.x, out.z, reef.lumps) + 0.03 + random() * 0.05;
        return out;
      }
      case "chromis":
        return out.copy(this.schoolTarget).add(new Vector3((random() - 0.5) * 0.1, (random() - 0.5) * 0.08, (random() - 0.5) * 0.2));
      case "yellow": {
        // A point by the rock, where there is something to pick at.
        const lump = reef.lumps[Math.floor(random() * Math.min(13, reef.lumps.length))]!;
        const direction = new Vector3(random() - 0.5, 0.4 + random() * 0.6, random() - 0.5).normalize();
        const reach = Math.max(...lump.r) * 1.35 + 0.05;
        return out.set(lump.c[0], lump.c[1], lump.c[2]).add(direction.multiplyScalar(reach));
      }
      default:
        return out.set((random() - 0.5) * 2 * (W - 0.1), 0.16 + random() * (this.depth - 0.26), (random() - 0.5) * 2 * (Lh - 0.2));
    }
  }

  /** Where a frightened fish goes: clownfish into their anemone, the rest under the nearest rock. */
  private refuge(fish: Fish, out: Vector3): Vector3 {
    if (fish.kind === "clown") return out.copy(this.reef.anemone);
    let best = this.reef.hides[0]!;
    let distance = Infinity;
    for (const hide of this.reef.hides) {
      const d = hide.distanceTo(fish.position);
      if (d < distance) {
        distance = d;
        best = hide;
      }
    }
    return out.copy(best);
  }

  private pickSchoolTarget(): void {
    const { random } = this;
    this.schoolTarget.set((random() - 0.5) * (this.width - 0.24), this.depth * (0.5 + random() * 0.3), (random() - 0.5) * (this.length - 0.6));
    this.schoolTimer = 5 + random() * 5;
  }

  /** The fish decides where it is going next, when it is time to, or when the visitor changes things. */
  private think(fish: Fish, dt: number, visitor: Onlooker | null, side: number): void {
    fish.timer -= dt;
    if (fish.mode === "flee") {
      if (fish.timer > 0) return;
      fish.mode = "roam";
    }
    // To the glass in front of the visitor, each at its own spot, at the height of its kind.
    if (visitor && fish.interest > 0.5) {
      if (fish.mode !== "glass" || fish.timer <= 0) {
        fish.mode = "glass";
        fish.timer = 1.5 + this.random() * 2;
        const along = Math.max(-this.length / 2 + 0.12, Math.min(this.length / 2 - 0.12, visitor.z + (this.random() - 0.5) * 0.5));
        const height = fish.kind === "clown" ? this.reef.anemone.y + 0.02 : this.depth * (0.35 + this.random() * 0.35);
        const out = this.width / 2 - 0.035 - fish.size * SPECIES[fish.kind].length * 0.3;
        if (fish.kind === "clown") {
          // Clownfish do not leave home for anybody: they come to its near edge.
          fish.target.copy(this.reef.anemone).add(new Vector3(side * 0.06, 0.02, (this.random() - 0.5) * 0.05));
        } else {
          fish.target.set(side * out, height, along);
        }
      }
      return;
    }
    if (fish.mode === "glass") {
      fish.mode = "roam";
      fish.timer = 0;
    }
    const arrived = fish.position.distanceTo(fish.target) < 0.03 + SPECIES[fish.kind].length * 0.3;
    if (arrived && fish.mode === "roam") {
      // Got there: stay a while, for the kinds that do.
      const lingers = fish.kind === "clown" || fish.kind === "gramma" || fish.kind === "firefish" || fish.kind === "yellow" || this.random() < 0.3;
      if (lingers) {
        fish.mode = "hover";
        fish.timer = fish.kind === "yellow" ? 1.5 + this.random() * 2 : 0.8 + this.random() * 2.5;
      } else {
        fish.timer = 0;
      }
    }
    if (fish.timer > 0) return;
    fish.mode = "roam";
    if (fish.kind === "chromis") {
      fish.timer = 0.8 + this.random() * 1.5;
      this.home(fish, fish.target);
    } else if (fish.kind === "clown" && this.random() < 0.12) {
      // Now and then a short trip out of the anemone and back.
      fish.target.copy(this.reef.anemone).add(new Vector3((this.random() - 0.5) * 0.3, 0.05 + this.random() * 0.1, (this.random() - 0.5) * 0.35));
      fish.timer = 2 + this.random() * 2;
    } else {
      this.home(fish, fish.target);
      fish.timer = fish.kind === "tang" ? 4 + this.random() * 5 : 2 + this.random() * 3;
    }
    this.contain(fish.target, 0.05);
  }

  /** Keeps a point inside the water, `margin` from glass, sand and surface. */
  private contain(p: Vector3, margin: number): void {
    const W = this.width / 2 - margin;
    const Lh = this.length / 2 - margin;
    p.x = Math.max(-W, Math.min(W, p.x));
    p.z = Math.max(-Lh, Math.min(Lh, p.z));
    const floor = sandHeight(p.x, p.z, this.reef.lumps) + margin;
    p.y = Math.max(floor, Math.min(this.depth - margin, p.y));
  }

  /** Pushes a fish out of anything solid it has got into. */
  private free(fish: Fish): void {
    const radius = SPECIES[fish.kind].length * fish.size * 0.28;
    this.contain(fish.position, 0.012 + radius);
    for (let round = 0; round < 8; round += 1) {
      let moved = false;
      for (const lump of this.reef.lumps) {
        if (insideLump(lump, fish.position, 0.006 + radius)) {
          fish.position.addScaledVector(outOfLump(lump, fish.position), 0.006);
          moved = true;
        }
      }
      if (!moved) break;
    }
    this.contain(fish.position, 0.012 + radius);
  }

  /** One step of the fish's body: where it wants to point, how fast, and the move itself. */
  private swim(fish: Fish, dt: number, visitor: Onlooker | null, side: number): void {
    const { a: want, b: ahead, c: push, d: forward } = this.scratch;
    const kind = SPECIES[fish.kind];
    const body = kind.length * fish.size;
    fish.forward(forward);
    want.copy(fish.target).sub(fish.position);
    const distance = want.length();
    if (distance > 1e-4) want.divideScalar(distance);

    // How fast it means to go.
    let pace = kind.cruise * fish.pace;
    if (fish.mode === "flee") pace *= 3.5;
    else if (fish.mode === "hover") pace *= 0.12;
    else if (fish.mode === "glass") pace *= distance < 0.12 ? 0.35 : 0.9;
    const arriving = Math.min(1, distance / (0.06 + body));
    let speedWanted = pace * (fish.mode === "flee" ? 1 : 0.25 + 0.75 * arriving);

    // At the glass it goes back and forth along it, turning now and then to look out at the
    // visitor; hovering, it turns into the current (which runs to -z).
    if (fish.mode === "glass" && distance < 0.12 && visitor) {
      const turn = Math.sin(fish.phase * 0.045 + fish.seed * 1.7);
      want.set(side * (0.2 + 0.8 * Math.max(0, Math.abs(turn) < 0.25 ? 1 : 0)), 0.03, Math.sign(turn) * 0.9).normalize();
    }
    else if (fish.mode === "hover" && distance < 0.06) want.lerp(new Vector3(0, fish.kind === "yellow" ? -0.45 : 0, -1), 0.6).normalize();

    // Looking ahead: what it is about to run into pushes it away.
    const look = 0.05 + body + fish.speed * 0.7;
    ahead.copy(fish.position).addScaledVector(forward, look);
    push.set(0, 0, 0);
    const margin = 0.03 + body * 0.4;
    const W = this.width / 2 - margin;
    const Lh = this.length / 2 - margin;
    if (ahead.x > W) push.x -= (ahead.x - W) * 8;
    if (ahead.x < -W) push.x += (-W - ahead.x) * 8;
    if (ahead.z > Lh) push.z -= (ahead.z - Lh) * 8;
    if (ahead.z < -Lh) push.z += (-Lh - ahead.z) * 8;
    const floor = sandHeight(ahead.x, ahead.z, this.reef.lumps) + 0.015 + body * 0.3;
    if (ahead.y < floor) push.y += (floor - ahead.y) * 10;
    if (ahead.y > this.depth - margin) push.y -= (ahead.y - (this.depth - margin)) * 10;
    for (const lump of this.reef.lumps) {
      if (insideLump(lump, ahead, 0.015 + body * 0.3)) push.addScaledVector(outOfLump(lump, ahead), 1.4);
    }
    const { e: away, f: center, g: heading } = this.scratch;
    for (const bulk of this.reef.bulks) {
      const d = ahead.distanceTo(bulk.c);
      const clear = bulk.r + body * 0.5;
      if (d < clear && d > 1e-5) push.addScaledVector(away.copy(ahead).sub(bulk.c).divideScalar(d), (1 - d / clear) * 1.6);
    }
    // Room for each other; the chromis keep loosely together.
    center.set(0, 0, 0);
    heading.set(0, 0, 0);
    let mates = 0;
    for (const other of this.fish) {
      if (other === fish) continue;
      const d = other.position.distanceTo(fish.position);
      const room = (body + SPECIES[other.kind].length * other.size) * 0.7;
      if (d < room && d > 1e-5) push.addScaledVector(away.copy(fish.position).sub(other.position).divideScalar(d), (1 - d / room) * 1.2);
      if (fish.kind === "chromis" && other.kind === "chromis" && d < 0.3) {
        center.add(other.position);
        heading.add(other.forward(away));
        mates += 1;
      }
    }
    if (mates > 0 && fish.mode === "roam") {
      center.divideScalar(mates).sub(fish.position);
      want.addScaledVector(center, 0.8).addScaledVector(heading.normalize(), 0.35);
    }
    want.add(push);
    if (want.lengthSq() < 1e-8) want.copy(forward);
    want.normalize();
    if (push.lengthSq() > 0.04) speedWanted = Math.max(speedWanted, kind.cruise * 0.5);

    // Turn towards it, as fast as a fish turns, and slow down for a sharp turn.
    const yawWanted = Math.atan2(-want.z, want.x);
    let turn = yawWanted - fish.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const rate = TURN * (fish.mode === "flee" ? 1.8 : 1);
    const step = Math.max(-rate * dt, Math.min(rate * dt, turn));
    fish.yaw += step;
    const pitchWanted = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, Math.asin(Math.max(-1, Math.min(1, want.y)))));
    fish.pitch += Math.max(-PITCH_RATE * dt, Math.min(PITCH_RATE * dt, pitchWanted - fish.pitch));
    const sharp = Math.min(1, Math.abs(turn) / 1.6);
    speedWanted *= 1 - 0.65 * sharp;
    const accel = fish.mode === "flee" ? 1.2 : 0.25;
    fish.speed += Math.max(-accel * dt, Math.min(accel * dt, speedWanted - fish.speed));
    fish.speed = Math.max(0, fish.speed);

    fish.forward(forward);
    fish.position.addScaledVector(forward, fish.speed * dt);
    // A fish hovering drifts a hair with the water, and bobs.
    fish.position.y += Math.sin(fish.phase * 0.21 + fish.seed) * 0.0025 * dt;
    this.free(fish);

    // The body: the tail beats faster the faster it goes; it bends and leans into its turns.
    const effort = Math.min(2.2, fish.speed / Math.max(kind.cruise, 1e-3));
    fish.phase += dt * Math.PI * 2 * kind.beat * fish.pace * (0.3 + 0.9 * effort);
    fish.swing += ((0.035 + 0.05 * Math.min(1.4, effort)) - fish.swing) * Math.min(1, dt * 4);
    const turning = step / Math.max(dt, 1e-4);
    fish.bend += (Math.max(-1, Math.min(1, turning * 0.18)) - fish.bend) * Math.min(1, dt * 6);
    fish.roll += (Math.max(-0.35, Math.min(0.35, -turning * 0.09)) - fish.roll) * Math.min(1, dt * 5);
    fish.scull = 0.4 + 0.6 * (1 - Math.min(1, effort));
  }
}
