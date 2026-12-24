import { shortestAngle } from "@/game/player/motor";
import type { Gaze } from "@/game/staff/brain";
import { distanceToSegment, FloorNavigation, type PlanPoint } from "@/game/staff/navigation";
import { HQ } from "@/game/world/layout";
import { LOBBY_OBSTACLES, LOBBY_POINTS, MARK, MODEL, MODEL_STAND, POST } from "./plan";

/**
 * What whoever receives in the lobby is doing (23 Dec 2026). She has a post at the end of her desk and work
 * there; she notices somebody who looks at her, once a visit, with her eyes first, then her shoulders, then a
 * wave; she talks to whoever comes to her; she goes to the miniature with whoever asks to be shown the
 * building, a step at their side and never in their way; and she goes back. Nothing here is said: what is
 * said is the visitor's to ask for (store/lobby.ts).
 *
 * It moves nothing itself. It says where her feet are, which way her body faces, where her eyes are and which
 * gesture her hands are to make, and the view (Greeter.ts) shows it. No clock but its own, no draw that is
 * not the same each time: a test can live her whole day.
 */
export type Duty = "doors" | "desk" | "noticing" | "minding" | "talking" | "walking" | "waiting" | "showing" | "returning";
export type ReceptionGesture = "greet" | "interact" | "indicateLeft" | "indicateRight";

export interface ReceptionSenses {
  /** The visitor's feet, or null when there is nobody in her lobby. */
  readonly visitor: { readonly x: number; readonly y: number; readonly z: number } | null;
  /** The eyes that look at her while a panel of hers is open: the camera's. */
  readonly eye: Gaze | null;
  /** She has been looked at for long enough to take it as meant for her (plan.ts, Attention). */
  readonly noticed: boolean;
  /** A panel of hers is open. */
  readonly talking: boolean;
  /** The visitor is at the miniature, or has it open: she keeps out of it. */
  readonly looking: boolean;
  /** The visitor asked to be left alone, or has been here before and has not called her. */
  readonly quiet: boolean;
}

const H = HQ.podium.height;
/** Her eyes over the floor she stands on (metres). */
export const HER_EYES = 1.55;
const VISITOR_EYES = 1.6;

const PACE = { walk: 1.15, turn: 5.5, slow: 3.2 } as const;
/** The wave, from when she is noticed (seconds): her eyes at once, then her shoulders, and then the hand. */
const NOTICING = { shoulders: 0.22, hand: 0.6, for: 3.4 } as const;
/**
 * An open hand towards something: how far round from it she stands (radians: she turns no more than she has to, so that
 * her face stays with whoever she shows it to), how long until the hand, and how long in all.
 */
const SHOWING = { aside: [0.85, 1.9], hand: 0.3, latest: 1.1, for: 3.3, glance: 1.4 } as const;
const WALKING = { ahead: 1.05, patience: 2.4, behind: 4.6, again: 3.3, gone: 9.5, goneFor: 4, wait: 45 } as const;
/** How long after the last visitor has gone up she is taken to be at her post again (seconds): by then the picture is dark. */
const LEFT_ALONE = 2.2;
/** How long she watches the doors and works at the desk, in turn (seconds). */
const WORK = { doors: [6, 11], desk: [7, 13], first: 5, hand: [2.6, 5.2] } as const;

const DESK: Gaze = { x: -HQ.reception.desk.halfWidth + 0.35, y: H + HQ.reception.desk.height, z: HQ.reception.desk.frontZ - 0.3 };
const DOORS: Gaze = { x: 0.4, y: H + 1.5, z: HQ.doors.z };
/** What there is to see of the miniature: its door, a little over the pedestal. */
export const THE_MODEL: Gaze = { x: MODEL.origin.x + 0.15, y: MODEL.top + 0.3, z: MODEL.origin.z };

/** A number in [0, 1) from another: her small choices, the same every time. */
function hash(value: number): number {
  const s = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

export class ReceptionBrain {
  private x: number = POST.x;
  private z: number = POST.z;
  private facing: number = POST.heading;
  private pace = 0;
  private clock = 0;
  private gaze: Gaze | null = DESK;
  private queue: ReceptionGesture | null = null;
  private drop = false;
  private readonly navigation = new FloorNavigation(LOBBY_OBSTACLES, LOBBY_POINTS);

  private now: Duty = "desk";
  /** Where she is: at her post, on her way to the miniature or there, or on her way back. */
  private place: "post" | "going" | "there" | "back" = "post";
  private route: PlanPoint[] = [];
  private waited = 0;
  private arrivedAt = 0;
  private awayFor = 0;

  private task: { kind: "doors" | "desk"; until: number } = { kind: "desk", until: WORK.first };
  private nextHand: number = WORK.hand[0];

  private noticedAt: number | null = null;
  private lostFor = 0;
  private waving = false;
  private waveCount = 0;

  private alone = 0;
  private pointing: { readonly thing: Gaze; readonly side: 1 | -1; readonly aside: number; readonly at: number; given: number | null } | null = null;

  /** Where the feet are, on the plan. */
  get where(): PlanPoint {
    return { x: this.x, z: this.z };
  }
  get heading(): number {
    return this.facing;
  }
  /** Ground speed (metres a second): what the legs are playing. */
  get speed(): number {
    return this.pace;
  }
  get looking(): Gaze | null {
    return this.gaze;
  }
  get duty(): Duty {
    return this.now;
  }
  /** How many times she has waved at somebody she noticed: once, however often they come and go. */
  get waves(): number {
    return this.waveCount;
  }
  get atPost(): boolean {
    return this.place === "post";
  }
  /** Beside the miniature, for the visitor who asked to be shown it. */
  get atModel(): boolean {
    return this.place === "there";
  }
  /** With a visitor who asked for it: on her way with them, or there. */
  get accompanying(): boolean {
    return this.place === "going" || this.place === "there";
  }

  /** The hand to make, once: the view takes it. */
  takeGesture(): ReceptionGesture | null {
    const gesture = this.queue;
    this.queue = null;
    return gesture;
  }
  /** Whether a gesture under way is to be let go of: whoever it was for has looked away. */
  takeDrop(): boolean {
    const drop = this.drop;
    this.drop = false;
    return drop;
  }

  /**
   * An open hand towards something, once, from where she stands. She turns so that it is at her side: the hand
   * goes out beside her, and she still faces whoever she is showing it to (`to`).
   */
  show(thing: Gaze, to: PlanPoint | null = null): void {
    const toward = Math.atan2(thing.x - this.x, thing.z - this.z);
    const facing = to ? Math.atan2(to.x - this.x, to.z - this.z) : this.facing;
    // On her left the thing is further round than she faces; on her right, less.
    const round = shortestAngle(facing, toward);
    const aside = Math.min(SHOWING.aside[1], Math.max(SHOWING.aside[0], Math.abs(round)));
    this.pointing = { thing, side: round >= 0 ? 1 : -1, aside, at: this.clock, given: null };
    this.waving = false;
  }
  get showing(): boolean {
    return this.pointing !== null;
  }
  /** Lets go of what she was showing: something else has been asked for. */
  stopShowing(): void {
    if (!this.pointing) return;
    if (this.pointing.given !== null) this.drop = true;
    this.pointing = null;
    if (this.queue === "indicateLeft" || this.queue === "indicateRight") this.queue = null;
  }

  /** A short wave to somebody who would rather go alone. */
  farewell(): void {
    this.stopShowing();
    this.queue = "greet";
  }

  /** Goes to the miniature with the visitor. @returns false when there is no free way there, or she is there: she shows it from where she is */
  accompany(visitor: PlanPoint | null): boolean {
    if (this.place === "going" || this.place === "there") return this.place === "going";
    const way = this.navigation.route(this.where, MARK, visitor ? [visitor] : []);
    if (!way || (visitor && this.blockedBy(visitor, way))) return false;
    this.stopShowing();
    this.route = way;
    this.place = "going";
    this.waited = this.awayFor = 0;
    return true;
  }

  /** Back to her post, by a free way. */
  release(): void {
    if (this.place === "post" || this.place === "back") return;
    this.stopShowing();
    this.route = this.navigation.route(this.where, POST) ?? [];
    this.place = "back";
    this.waited = 0;
  }

  /** Put at her post at once, with nothing under way: nobody is there to see it (the visitor is on another floor). */
  reset(): void {
    this.x = POST.x;
    this.z = POST.z;
    this.facing = POST.heading;
    this.pace = 0;
    this.place = "post";
    this.route = [];
    this.pointing = null;
    this.queue = null;
    this.noticedAt = null;
    this.waving = false;
    this.task = { kind: "desk", until: this.clock + WORK.first };
  }

  tick(delta: number, senses: ReceptionSenses): void {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    this.clock += dt;
    const { visitor } = senses;
    // Nobody in the lobby: a ride has begun, and its doors are still closing. She stops where she is, and is at her post
    // once there is nobody left to see her get there.
    if (!visitor && this.place !== "post") {
      this.alone += dt;
      this.pace = 0;
      this.now = "waiting";
      this.gaze = null;
      if (this.alone > LEFT_ALONE) this.reset();
      return;
    }
    this.alone = 0;
    this.notice(dt, senses);

    if (senses.talking) this.talk(dt, senses);
    else if (this.place === "going") this.go(dt, visitor!);
    else if (this.place === "there") this.stay(dt, senses);
    else if (this.place === "back") this.comeBack(dt, visitor);
    else this.work(dt, senses);
  }

  /** Whether somebody looks at her, and what she does about it: once a visit, and never to somebody who would rather be left alone. */
  private notice(dt: number, senses: ReceptionSenses): void {
    const { noticed, talking, quiet, visitor } = senses;
    if (!visitor || talking || quiet) {
      this.noticedAt = null;
      this.waving = false;
      return;
    }
    if (noticed) {
      this.lostFor = 0;
      if (this.noticedAt === null && this.waveCount === 0 && this.place === "post") {
        this.noticedAt = this.clock;
        this.waving = false;
      }
    } else if (this.noticedAt !== null) {
      this.lostFor += dt;
      // Looked away from: a wave that has not begun is kept for another time, one under way is let down.
      if (this.waving) this.drop = true;
      if (this.lostFor > 0 && !this.waving) this.noticedAt = null;
      else if (this.waving) {
        this.waving = false;
        this.noticedAt = null;
      }
    }
    if (this.noticedAt !== null && !this.waving && this.waveCount === 0 && this.clock - this.noticedAt >= NOTICING.hand) {
      this.queue = "greet";
      this.waveCount += 1;
      this.waving = true;
    }
    if (this.noticedAt !== null && this.clock - this.noticedAt > NOTICING.for) {
      this.noticedAt = null;
      this.waving = false;
    }
  }

  private eyesOf(visitor: { readonly x: number; readonly y: number; readonly z: number }): Gaze {
    return { x: visitor.x, y: visitor.y + VISITOR_EYES, z: visitor.z };
  }

  /** Turns the body to a heading. @returns true once it is there */
  private turn(dt: number, heading: number, rate: number = PACE.turn): boolean {
    const off = shortestAngle(this.facing, heading);
    this.facing += off * (1 - Math.exp(-rate * dt));
    return Math.abs(off) < 0.1;
  }

  /** The open hand: turned to have the thing at her side, a breath, the hand; then her eyes back to whoever she is with. @returns true while it goes on */
  private point(dt: number, audience: Gaze | null): boolean {
    const { pointing } = this;
    if (!pointing) return false;
    const toward = Math.atan2(pointing.thing.x - this.x, pointing.thing.z - this.z);
    const squared = this.turn(dt, toward - pointing.side * pointing.aside, PACE.turn * 0.8);
    const since = this.clock - pointing.at;
    if (pointing.given === null && ((squared && since > SHOWING.hand) || since > SHOWING.latest)) {
      pointing.given = this.clock;
      this.queue = pointing.side > 0 ? "indicateLeft" : "indicateRight";
    }
    // Her eyes go there first, and the hand after them; then back to the visitor, to see that they have seen.
    this.gaze = pointing.given !== null && this.clock - pointing.given > SHOWING.glance && audience ? audience : pointing.thing;
    if (pointing.given !== null && this.clock - pointing.given > SHOWING.for) this.pointing = null;
    return true;
  }

  private talk(dt: number, senses: ReceptionSenses): void {
    this.pace = 0;
    this.now = "talking";
    const eye = senses.eye ?? (senses.visitor ? this.eyesOf(senses.visitor) : null);
    if (this.point(dt, eye)) {
      this.now = "showing";
      return;
    }
    if (!eye) return;
    // Not square on: her shoulders a little short of it, her head the rest of the way.
    const toward = Math.atan2(eye.x - this.x, eye.z - this.z);
    this.turn(dt, this.facing + shortestAngle(this.facing, toward) * 0.86);
    this.gaze = eye;
  }

  /** Whether somebody stands on a way, near enough to have to be pushed. */
  private blockedBy(person: PlanPoint, way: readonly PlanPoint[]): boolean {
    let from: PlanPoint = this.where;
    for (const to of way) {
      if (distanceToSegment(person, from, to) < 0.62) return true;
      from = to;
    }
    return false;
  }

  /** One step along the way she is on, giving way to the visitor. @returns true once she is at its end */
  private step(dt: number, visitor: PlanPoint | null, to: PlanPoint): boolean {
    const next = this.route[0];
    if (!next) {
      this.pace = 0;
      return true;
    }
    const dx = next.x - this.x;
    const dz = next.z - this.z;
    const far = Math.hypot(dx, dz);
    const heading = Math.atan2(dx, dz);
    if (visitor && far > 1e-3) {
      // Somebody right ahead is waited for; and gone round, if they stay there.
      const ahead = { x: this.x + (dx / far) * Math.min(far, WALKING.ahead), z: this.z + (dz / far) * Math.min(far, WALKING.ahead) };
      if (distanceToSegment(visitor, this.where, ahead) < 0.72) {
        this.pace = 0;
        this.waited += dt;
        this.turn(dt, Math.atan2(visitor.x - this.x, visitor.z - this.z), PACE.slow);
        if (this.waited > WALKING.patience) {
          this.waited = 0;
          const round = this.navigation.route(this.where, to, [visitor]);
          if (round && !this.blockedBy(visitor, round)) this.route = round;
        }
        return false;
      }
    }
    this.waited = 0;
    this.turn(dt, heading);
    // She walks the way she faces: a way that begins behind her begins with the turn.
    const off = Math.abs(shortestAngle(this.facing, heading));
    this.pace += ((off > 0.9 ? 0 : PACE.walk) - this.pace) * (1 - Math.exp(-7 * dt));
    const go = Math.min(far, this.pace * dt);
    if (far > 1e-6) {
      this.x += (dx / far) * go;
      this.z += (dz / far) * go;
    }
    if (far - go < 0.06) this.route.shift();
    return false;
  }

  private go(dt: number, visitor: { readonly x: number; readonly y: number; readonly z: number }): void {
    this.now = "walking";
    const apart = Math.hypot(visitor.x - this.x, visitor.z - this.z);
    const left = Math.hypot(MARK.x - this.x, MARK.z - this.z);
    const ahead = Math.hypot(visitor.x - MODEL_STAND.x, visitor.z - MODEL_STAND.z) < left;
    if (this.goneAway(dt, visitor)) return;
    // Left behind, the visitor is waited for: she stops, turns, and goes on when they come.
    if (!ahead && apart > (this.waited < 0 ? WALKING.again : WALKING.behind)) {
      this.pace = 0;
      this.waited = -1;
      this.now = "waiting";
      this.gaze = this.eyesOf(visitor);
      this.turn(dt, Math.atan2(visitor.x - this.x, visitor.z - this.z), PACE.slow);
      return;
    }
    if (this.waited < 0) this.waited = 0;
    if (this.step(dt, visitor, MARK)) {
      this.place = "there";
      this.arrivedAt = this.clock;
      this.show(THE_MODEL, visitor);
      return;
    }
    // On the way, a look to the side at whoever walks with her.
    this.gaze = this.clock % 5 > 3.6 ? this.eyesOf(visitor) : { x: MODEL.origin.x, y: H + 1.35, z: MODEL.origin.z };
  }

  private stay(dt: number, senses: ReceptionSenses): void {
    const visitor = senses.visitor!;
    this.pace = 0;
    if (this.goneAway(dt, visitor)) return;
    const eyes = this.eyesOf(visitor);
    if (this.point(dt, eyes)) {
      this.now = "showing";
      return;
    }
    this.now = "waiting";
    // Looking at the miniature, they are left to it: she looks at it too.
    this.gaze = senses.looking && this.clock % 9 > 2 ? THE_MODEL : eyes;
    this.turn(dt, MARK.heading + shortestAngle(MARK.heading, Math.atan2(visitor.x - this.x, visitor.z - this.z)) * 0.5, PACE.slow);
    if (!senses.looking && this.clock - this.arrivedAt > WALKING.wait) this.release();
  }

  /** Whether the visitor has gone about something else: she does not follow them, she goes back. */
  private goneAway(dt: number, visitor: PlanPoint): boolean {
    const away = Math.min(Math.hypot(visitor.x - this.x, visitor.z - this.z), Math.hypot(visitor.x - MODEL_STAND.x, visitor.z - MODEL_STAND.z)) > WALKING.gone;
    this.awayFor = away ? this.awayFor + dt : 0;
    if (this.awayFor < WALKING.goneFor) return false;
    this.release();
    return true;
  }

  private comeBack(dt: number, visitor: { readonly x: number; readonly y: number; readonly z: number } | null): void {
    this.now = "returning";
    this.gaze = null;
    if (this.point(dt, visitor ? this.eyesOf(visitor) : null)) {
      this.pace = 0;
      return;
    }
    if (!this.step(dt, visitor, POST)) return;
    this.place = "post";
    this.task = { kind: "doors", until: this.clock + WORK.doors[0] };
  }

  /** At her post: what there is to do there, and whoever comes. */
  private work(dt: number, senses: ReceptionSenses): void {
    this.pace = 0;
    const { visitor } = senses;
    const eyes = visitor ? this.eyesOf(visitor) : null;
    if (this.point(dt, eyes)) {
      this.now = "showing";
      return;
    }
    if (visitor && eyes && this.noticedAt !== null) {
      this.now = "noticing";
      this.gaze = eyes;
      const since = this.clock - this.noticedAt;
      const toward = Math.atan2(visitor.x - this.x, visitor.z - this.z);
      if (since > NOTICING.shoulders) this.turn(dt, POST.heading + shortestAngle(POST.heading, toward) * 0.7, PACE.slow);
      return;
    }
    const near = visitor ? Math.hypot(visitor.x - this.x, visitor.z - this.z) : Infinity;
    if (visitor && eyes && senses.noticed && near < 5 && !senses.quiet) {
      // Looked at from close by, she looks back: no more than that, until she is spoken to.
      this.now = "minding";
      this.gaze = eyes;
      this.turn(dt, Math.atan2(visitor.x - this.x, visitor.z - this.z), PACE.slow);
      return;
    }
    if (this.clock >= this.task.until) {
      const kind = this.task.kind === "desk" ? "doors" : "desk";
      const [low, high] = WORK[kind];
      this.task = { kind, until: this.clock + low + (high - low) * hash(this.clock) };
      this.nextHand = this.clock + WORK.hand[0];
    }
    this.now = this.task.kind;
    if (this.task.kind === "desk") {
      // Side on to the desk's end, her eyes on what lies on it, and a hand to it now and then.
      this.gaze = DESK;
      this.turn(dt, POST.heading + 1.05, PACE.slow);
      if (this.clock >= this.nextHand) {
        this.queue = "interact";
        this.nextHand = this.clock + WORK.hand[0] + (WORK.hand[1] - WORK.hand[0]) * hash(this.clock * 3.1);
      }
    } else {
      this.gaze = DOORS;
      this.turn(dt, POST.heading, PACE.slow);
    }
  }
}
