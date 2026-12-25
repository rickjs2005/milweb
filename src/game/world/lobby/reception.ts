import type { StanceName } from "@/game/characters/contract";
import { GESTURES } from "@/game/characters/posture";
import { shortestAngle } from "@/game/player/motor";
import type { Gaze } from "@/game/staff/brain";
import { distanceToSegment, FloorNavigation, type PlanPoint } from "@/game/staff/navigation";
import { HQ } from "@/game/world/layout";
import { LOBBY_OBSTACLES, LOBBY_POINTS, MARK, MODEL, MODEL_STAND, POST } from "./plan";

/**
 * What whoever receives in the lobby is doing (23 Dec 2026; her acting, 24 Dec 2026, Rick's brief "Stephany Bernardi").
 * She works at the small screen on the desk's corner; she notices somebody who looks at her, once a visit, with her eyes
 * first, then her shoulders, then a small wave; she turns to whoever comes to her; she goes to the miniature with whoever
 * asks, at their side and at their pace, and waits when they stop; there she shows it once and steps out of the picture;
 * and she walks back to her work. Nobody who goes by is followed, not even with the eyes. Nothing here is said: what is
 * said is the visitor's to ask for (store/lobby.ts).
 *
 * One of these at a time, each with what begins it, what ends it, and what drops it half way:
 *
 *   desk       at the screen: a hand to it now and then, a look up at the hall         (the way she stands: work)
 *   doors      standing back from it, on her other leg, turned to the doors                                   (ease)
 *   noticing   somebody has looked at her for long enough: what her hand was at ends, her eyes go up, she turns (ease)
 *   greeting   the wave, and a moment after it: once a visit                                                  (ease)
 *   minding    looked at from close by: turned to them, until she is spoken to                                (ease)
 *   talking    a panel of hers is open                                                                      (listen)
 *   showing    an open hand to something: her eyes there first                                 (as she stood before)
 *   inviting   asked to come along: turned to the way, waiting for their first step                           (ease)
 *   walking    beside them, to the miniature                                                               (walking)
 *   waiting    they have stopped, or are far behind: so does she, and looks at them                           (ease)
 *   handing    the miniature is theirs: she has stepped aside, and stays out of it                            (ease)
 *   returning  on foot, to her post; and, before it, a nod to whoever sent her                             (walking)
 *
 * It moves nothing itself. It says where her feet are, which way her body faces, where her eyes are, how she stands and
 * which gesture her hands are to make, and the view (Greeter.ts) shows it. No clock but its own, no draw that is
 * not the same each time: a test can live her whole day.
 */
export type Duty = "desk" | "doors" | "noticing" | "greeting" | "minding" | "talking" | "showing" | "inviting" | "walking" | "waiting" | "handing" | "returning";
export type ReceptionGesture = "greet" | "touch" | "indicateLeft" | "indicateRight";
/** The ways of standing she has (characters/posture.ts). */
export type ReceptionStance = Exclude<StanceName, "casting">;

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
  /** ... and has it open: there is nothing left to show them of it. (Left out, she shows it, and is a moment longer in their picture.) */
  readonly open?: boolean;
  /** The visitor asked to be left alone, or has been here before and has not called her. */
  readonly quiet: boolean;
}

type Feet = NonNullable<ReceptionSenses["visitor"]>;
/** A hello under way: when her hand is free for it, and when she waved. */
interface Hello {
  readonly ready: number;
  waved: number | null;
}
/** Going somewhere with a visitor: in what, since when, on which side of them (1 is their left), and where they stood when it began. */
interface Together {
  readonly from: PlanPoint;
  mode: "inviting" | "walking" | "waiting";
  since: number;
  side: 1 | -1;
  /** They have not set off yet, and she has: she waits for them further on. */
  leading: boolean;
  /** What they are waited for: they have stopped, or they are far behind. */
  why: "still" | "behind";
}

const H = HQ.podium.height;
/** Her eyes over the floor she stands on (metres). */
export const HER_EYES = 1.55;
const VISITOR_EYES = 1.6;

const DEGREE = Math.PI / 180;
/** What her neck does before her shoulders follow, and how far they come round before her feet have to (radians): the brief's 30 and 12 degrees. */
export const HER_REACH = { yaw: 30 * DEGREE, up: 12 * DEGREE, down: 12 * DEGREE, shoulders: 20 * DEGREE } as const;
/** So what is no further round than this she looks at without a step; a hair less than all of it, not to be at the end of her neck. */
const WITHIN = HER_REACH.yaw + HER_REACH.shoulders - 0.06;

const headingTo = (from: PlanPoint, to: PlanPoint): number => Math.atan2(to.x - from.x, to.z - from.z);
const apart = (a: PlanPoint, b: PlanPoint): number => Math.hypot(a.x - b.x, a.z - b.z);

const { desk } = HQ.reception;
/** What she works at, and how she stands to it: not square on, or whoever comes in would see her back. */
const SCREEN: Gaze = { x: desk.terminal.x, y: H + desk.height + 0.09, z: desk.terminal.z };
const ASIDE_OF_SCREEN = 0.6;
export const WORKING = { heading: headingTo(POST, SCREEN) - ASIDE_OF_SCREEN, screen: SCREEN, aside: ASIDE_OF_SCREEN, far: apart(POST, SCREEN) } as const;
const DOORS: Gaze = { x: 0.4, y: H + 1.5, z: HQ.doors.z };
/** What she looks at on the way to the miniature, when it is not at whoever walks with her. */
const ON_THE_WAY: Gaze = { x: MODEL.origin.x, y: H + 1.35, z: MODEL.origin.z };
/** What there is to see of the miniature: its door, a little over the pedestal. */
export const THE_MODEL: Gaze = { x: MODEL.origin.x + 0.15, y: MODEL.top + 0.3, z: MODEL.origin.z };
/** Where she goes once the miniature is the visitor's: behind its end, out of the picture they have of it. */
const ASIDE: PlanPoint = HQ.reception.guide.aside;

/** Metres a second, by herself and at most; how she stops (metres a second, a second); and how briskly she turns: at her ease, and to where she is going (1 / seconds). */
const PACE = { own: 1.15, most: 1.9, stop: 6, turn: 5.2, slow: 3.6 } as const;
/** She turns no faster than this (radians a second), and it is worked out in steps no longer than this (seconds). */
const TURNING = { most: 3.6, step: 1 / 30 } as const;
/**
 * At her work (seconds): how long at the screen and how long back from it; from one touch of it to the next (they come
 * in twos as often as not, and then not for a while); and how often, and for how long, a touch is followed by a look up.
 */
const WORK = { desk: [13, 23], doors: [4, 6.5], touch: [2.8, 11], first: [1.3, 3.4], glance: [1, 1.9], glances: 0.42, settle: 0.7 } as const;
/** How long a hand is at the screen, or waves (seconds). */
const HAND = { touch: GESTURES.touch.seconds, wave: GESTURES.wave.seconds } as const;
/**
 * The hello, from when she is noticed (seconds): what is left of a touch is finished if it is little, and let go of if
 * it is not; then her eyes, her feet, the hand; and how long she stays with them. `slack` is how far round from them her body stops.
 */
const NOTICING = { finish: 0.8, letGo: 0.3, feet: 0.26, hand: 0.6, latest: 0.74, stay: 2.5, slack: 0.5 } as const;
/** Somebody who has come up to her and looks at her: from how near, until how far (metres), and how long after they have looked away (seconds). */
const MINDING = { near: 3.6, leave: 4.4, linger: 0.8, slack: 0.3 } as const;
/** Talking, she is turned this much away from whoever looks at her, to the side of the miniature: seen in three quarters, her face to them (radians). */
const OPEN = 0.42;
/**
 * An open hand towards something: how far round from it she stands (radians: she turns no more than she has to, so that
 * whoever she shows it to stays within her look); how long her eyes are there before the hand; and how long in all.
 */
const SHOWING = { least: 0.85, most: 1.75, hand: 0.4, latest: 1.1, glance: 1.5, for: 3.3 } as const;
/**
 * Beside a visitor: this far to one side of them and this much ahead (metres). Asked, she waits so long for their first
 * step, and then goes on and waits further along. Stopped for a moment, or this far behind, they are waited for; near
 * again, or on their way again, they are gone on with. Gone about something else, she lets them.
 */
const BESIDE_THEM = { side: 1, ahead: 0.25, least: 0.78, first: 2.5, step: 0.3, still: 0.7, behind: 3, again: 2, last: 2.4, gone: 7, goneFor: 3, wait: 45 } as const;
/**
 * Near enough to the miniature to have it (metres): it is theirs, and she only comes to her place by it. Further from it
 * than the second, for so long (seconds), they have left it. There so long before her, they have found it by themselves.
 */
const AT_MODEL = { have: 1.5, left: 2.9, leftFor: 1.1, first: 2.5 } as const;
const YIELDING = { ahead: 1.05, room: 0.72, patience: 2.4 } as const;
/** This near a place she is at it (metres). */
const ON_THE_SPOT = 0.02;
/** With something ahead of her she goes by it, this much to one side or the other (radians). */
const ROUND = [0, 0.5, -0.5, 1, -1] as const;
/** A nod: how deep (radians, as asked of a neck that is never quite there), and how long; and she stands for so long after it before she goes. */
const NOD = { deep: 0.26, seconds: 0.6, stay: 0.85 } as const;
/** How long after the last visitor has gone up she is taken to be at her post again (seconds): by then the picture is dark. */
const LEFT_ALONE = 2.2;

/** A number in [0, 1) from another: her small choices, the same every time. */
function hash(value: number): number {
  const s = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}
const pick = ([low, high]: readonly [number, number], value: number): number => low + (high - low) * hash(value);
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export class ReceptionBrain {
  private readonly feet = { x: POST.x as number, z: POST.z as number };
  private facing: number = WORKING.heading;
  /** How fast she is turning (radians a second): she begins to, and ends, as a body does. */
  private spin = 0;
  private pace = 0;
  private clock = 0;
  private gaze: Gaze | null = SCREEN;
  /** The visitor's eyes, and what she sees of the hall from her screen: written over, and not made anew, every time they are looked at. */
  private readonly theirEyes = { x: 0, y: 0, z: 0 };
  private readonly ahead = { x: 0, y: DOORS.y, z: 0 };
  private manner: ReceptionStance | null = "work";
  private queue: ReceptionGesture | null = null;
  private drop = false;
  private readonly navigation = new FloorNavigation(LOBBY_OBSTACLES, LOBBY_POINTS);

  private now: Duty = "desk";
  /** Where she is: at her post, on her way to the miniature, there, or on her way back. */
  private place: "post" | "going" | "there" | "back" = "post";
  private route: PlanPoint[] = [];
  private blocked = 0;
  private alone = 0;

  /** At her work: which part of it and until when; the next touch of the screen, and until when the last one lasts; a look up. */
  private task: { kind: "desk" | "doors"; since: number; until: number } | null = null;
  private nextTouch = 0;
  private busyUntil = 0;
  private glance = { from: Infinity, until: 0 };

  /** The hello of the visit: made, or not to be made any more; one under way; and how many waves there have been. */
  private greetedOnce = false;
  private hello: Hello | null = null;
  private waveCount = 0;
  private mindUntil = -Infinity;

  private talked = false;
  private pointing: { readonly thing: Gaze; readonly side: 1 | -1; readonly heading: number; readonly at: number; given: number | null } | null = null;
  private nodAt = -Infinity;

  private walk: Together = { from: POST, mode: "inviting", since: 0, side: 1, leading: false, why: "still" };
  /** At the miniature: showing it, on her way out of the picture, or out of it. */
  private hand: "showing" | "leaving" | "aside" = "showing";
  private arrivedAt = 0;
  /** Since when they have been at it, she still on her way. */
  private theirsAt = Infinity;
  private awayFor = 0;
  /** The visitor's own steps, as she sees them: where they were, how fast they go (metres a second), and for how long they have not been on their way to the miniature. */
  private seen: { x: number; z: number } | null = null;
  private vx = 0;
  private vz = 0;
  private idleFor = 0;

  /** Where the feet are, on the plan. */
  get where(): PlanPoint {
    return { x: this.feet.x, z: this.feet.z };
  }
  get heading(): number {
    return this.facing;
  }
  /** Ground speed (metres a second): what the legs are playing. */
  get speed(): number {
    return this.pace;
  }
  /** How fast she turns where she stands (radians a second; 0 while she walks): her feet step for it. */
  get turning(): number {
    return this.pace > 0 ? 0 : this.spin;
  }
  get looking(): Gaze | null {
    return this.gaze;
  }
  /** The way she stands, or null while she walks. */
  get stance(): ReceptionStance | null {
    return this.manner;
  }
  get duty(): Duty {
    return this.now;
  }
  /** What an open hand is being held out to, or null. */
  get pointedAt(): Gaze | null {
    return this.pointing?.thing ?? null;
  }
  /** How far her head is down in a nod, right now (radians). */
  get nodding(): number {
    const t = (this.clock - this.nodAt) / NOD.seconds;
    return t > 0 && t < 1 ? NOD.deep * Math.sin(Math.PI * t) ** 2 : 0;
  }
  /** How many times she has waved at somebody she noticed: once, however often they come and go. */
  get waves(): number {
    return this.waveCount;
  }
  get atPost(): boolean {
    return this.place === "post";
  }
  /** At the miniature, for the visitor who asked to be shown it. */
  get atModel(): boolean {
    return this.place === "there";
  }
  /** ... and out of the picture of it already: the miniature is theirs. */
  get aside(): boolean {
    return this.place === "there" && this.hand !== "showing";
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

  /* ---------------------------------------------------------------- what is asked of her */

  /**
   * An open hand towards something, once, from where she stands. She turns so that it is at her side: the hand
   * goes out beside her, and she still faces whoever she is showing it to (`to`).
   */
  show(thing: Gaze, to: PlanPoint | null = null): void {
    const toward = headingTo(this.feet, thing);
    // On her left the thing is further round than she faces; on her right, less.
    const round = shortestAngle(to ? headingTo(this.feet, to) : this.facing, toward);
    const side = round >= 0 ? 1 : -1;
    const heading = toward - side * clamp(Math.abs(round) - WITHIN, SHOWING.least, SHOWING.most);
    this.letGo();
    this.pointing = { thing, side, heading, at: this.clock, given: null };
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

  /** A small nod: to somebody who has chosen something, or who goes. */
  nod(): void {
    if (this.clock - this.nodAt > NOD.seconds) this.nodAt = this.clock;
  }

  /** Goodbye to somebody who would rather go alone: a nod, and she goes back to what she was doing. The wave is for a hello. */
  farewell(): void {
    this.stopShowing();
    this.greeted();
    this.nod();
  }

  /** They have begun to talk with no wave before it: that is this visit's hello, and there is no other. */
  greeted(): void {
    this.greetedOnce = true;
    this.letGo();
  }

  /** Goes to the miniature with the visitor. @returns false when there is no free way there, or she is there: she shows it from where she is */
  accompany(visitor: PlanPoint | null): boolean {
    if (this.place === "going" || this.place === "there") return this.place === "going";
    const way = this.navigation.route(this.where, MARK, visitor ? [visitor] : []);
    if (!way || (visitor && this.inTheWay(visitor, way))) return false;
    this.stopShowing();
    this.greeted();
    this.route = [];
    this.place = "going";
    this.blocked = this.awayFor = 0;
    this.theirsAt = Infinity;
    const from = visitor ? { x: visitor.x, z: visitor.z } : this.where;
    this.walk = { from, mode: "inviting", since: this.clock, side: this.sideOf(from, MODEL_STAND), leading: false, why: "still" };
    return true;
  }

  /** The visitor would rather go on alone: a nod, and she goes back. */
  stopEscort(): void {
    if (!this.accompanying) return;
    this.nod();
    this.release();
  }

  /** Back to her post, by a free way. */
  release(): void {
    if (this.place === "post" || this.place === "back") return;
    this.stopShowing();
    this.route = this.navigation.route(this.where, POST) ?? [];
    this.place = "back";
    this.blocked = 0;
  }

  /** Put at her post at once, with nothing under way: nobody is there to see it (the visitor is on another floor). */
  reset(): void {
    this.feet.x = POST.x;
    this.feet.z = POST.z;
    this.facing = WORKING.heading;
    this.spin = this.pace = 0;
    this.place = "post";
    this.route = [];
    this.pointing = null;
    this.queue = null;
    this.hello = null;
    this.task = null;
    this.busyUntil = 0;
    this.mindUntil = this.nodAt = -Infinity;
    this.talked = false;
    this.seen = null;
    this.gaze = SCREEN;
    this.manner = "work";
    this.now = "desk";
  }

  /* ---------------------------------------------------------------- one step of her day */

  tick(delta: number, senses: ReceptionSenses): void {
    // However long the page was hidden, she lives a tenth of a second of it: nothing is made up for.
    const dt = clamp(delta, 0, 0.1);
    this.clock += dt;
    const { visitor } = senses;
    // Nobody in the lobby: a ride has begun, and its doors are still closing. She stops where she is, and is at her post
    // once there is nobody left to see her get there.
    if (!visitor && this.place !== "post") {
      this.alone += dt;
      this.pace = this.spin = 0;
      this.now = "waiting";
      this.manner = "ease";
      this.gaze = null;
      if (this.alone > LEFT_ALONE) this.reset();
      return;
    }
    this.alone = 0;
    this.follow(dt, visitor);
    this.notice(senses);
    if (senses.talking && !this.talked) this.greeted();
    // The conversation has ended, and not to go anywhere together: a nod goes with it.
    if (!senses.talking && this.talked && this.place !== "going" && !this.pointing) this.nod();
    this.talked = senses.talking;
    if (this.now !== "desk" && this.now !== "doors") this.task = null;

    if (senses.talking) this.talk(dt, senses);
    else if (visitor && this.clock - this.nodAt < NOD.stay && this.place !== "going") this.part(dt, visitor);
    else if (this.place === "going") this.go(dt, visitor!, senses);
    else if (this.place === "there") this.stay(dt, visitor!, senses);
    else if (this.place === "back") this.comeBack(dt, visitor);
    else this.atWork(dt, senses);

    // A hand that was at the screen does not stay there while she turns to somebody.
    if (this.clock < this.busyUntil && this.now !== "desk") {
      this.drop = true;
      this.busyUntil = 0;
    }
  }

  /** The visitor's steps since the last look at them. */
  private follow(dt: number, visitor: Feet | null): void {
    if (!visitor) {
      this.seen = null;
      return;
    }
    if (dt === 0) return;
    if (this.seen) {
      const [dx, dz] = [visitor.x - this.seen.x, visitor.z - this.seen.z];
      // A leap is somebody who has been put somewhere else, and no step of theirs.
      const blend = Math.hypot(dx, dz) > 1.2 ? 0 : 1 - Math.exp(-9 * dt);
      this.vx += (dx / dt - this.vx) * blend;
      this.vz += (dz / dt - this.vz) * blend;
      this.seen.x = visitor.x;
      this.seen.z = visitor.z;
    } else {
      this.vx = this.vz = 0;
      this.seen = { x: visitor.x, z: visitor.z };
    }
    this.idleFor = this.advancing(visitor) ? 0 : this.idleFor + dt;
  }
  private get theirPace(): number {
    return Math.hypot(this.vx, this.vz);
  }
  /** Whether they are on their way to the miniature: walking, and more towards it than not. */
  private advancing(visitor: PlanPoint): boolean {
    const far = apart(visitor, MODEL_STAND);
    return this.theirPace > 0.4 && far > 0.3 && (this.vx * (MODEL_STAND.x - visitor.x) + this.vz * (MODEL_STAND.z - visitor.z)) / far > this.theirPace * 0.35;
  }

  /** Whether somebody looks at her, and the hello it is owed: once a visit, and none to somebody who would rather be left alone. */
  private notice({ noticed, talking, quiet, visitor }: ReceptionSenses): void {
    // Looked away from: a wave that has not begun is kept for another time, one under way is let down.
    if (!noticed || !visitor || talking || quiet || this.place !== "post") {
      this.letGo();
      return;
    }
    if (this.hello || this.greetedOnce || this.pointing) return;
    // What her hand is at is finished first, if there is little left of it.
    const left = this.busyUntil - this.clock;
    if (left > NOTICING.finish) this.drop = true;
    this.hello = { ready: this.clock + (left > NOTICING.finish ? NOTICING.letGo : Math.max(0, left)), waved: null };
    this.busyUntil = 0;
  }
  /** Lets go of a hello, wherever it has got to. */
  private letGo(): void {
    if (this.hello && this.hello.waved !== null && this.clock - this.hello.waved < HAND.wave) this.drop = true;
    if (this.queue === "greet") this.queue = null;
    this.hello = null;
  }

  private eyesOf(visitor: Feet): Gaze {
    this.theirEyes.x = visitor.x;
    this.theirEyes.y = visitor.y + VISITOR_EYES;
    this.theirEyes.z = visitor.z;
    return this.theirEyes;
  }

  /** Turns the body to a heading, from standing still to standing still. @returns true once it is there */
  private turn(dt: number, heading: number, rate: number = PACE.turn): boolean {
    const off = shortestAngle(this.facing, heading);
    const k = rate * 1.5;
    for (let left = dt; left > 1e-6; left -= TURNING.step) {
      const step = Math.min(left, TURNING.step);
      this.spin = clamp(this.spin + (k * k * shortestAngle(this.facing, heading) - 2 * k * this.spin) * step, -TURNING.most, TURNING.most);
      this.facing = shortestAngle(0, this.facing + this.spin * step);
    }
    return Math.abs(off) < 0.12;
  }
  /** Turns only until something is no further round than `slack`: the rest of the way is her head's and her shoulders'. */
  private turnTo(dt: number, thing: PlanPoint, slack: number, rate: number = PACE.slow): boolean {
    const off = shortestAngle(this.facing, headingTo(this.feet, thing));
    const over = Math.max(0, Math.abs(off) - slack);
    this.turn(dt, this.facing + Math.sign(off) * over, rate);
    return over < 0.15;
  }
  /** Stands where she is, some way; out of a walk, it takes her a step to stop. */
  private stand(dt: number, manner: ReceptionStance): void {
    this.manner = manner;
    if (this.pace === 0) return;
    this.pace = Math.max(0, this.pace - PACE.stop * dt);
    if (this.pace < 0.1 || !this.goOn(this.facing, this.pace * dt)) this.pace = 0;
  }
  /** So far along a heading, if there is room there: clear of everything, and no nearer the visitor than people walk. @returns whether there was */
  private goOn(heading: number, far: number): boolean {
    const next = { x: this.feet.x + Math.sin(heading) * far, z: this.feet.z + Math.cos(heading) * far };
    if (!this.navigation.standable(next)) return false;
    if (this.seen && apart(next, this.seen) < Math.min(BESIDE_THEM.least, apart(this.feet, this.seen))) return false;
    this.feet.x = next.x;
    this.feet.z = next.z;
    return true;
  }

  /* ---------------------------------------------------------------- at her post */

  private atWork(dt: number, senses: ReceptionSenses): void {
    const { visitor } = senses;
    const eyes = visitor ? this.eyesOf(visitor) : null;
    if (this.point(dt, eyes, "ease")) return;
    if (visitor && eyes && this.hello && this.greet(dt, visitor, eyes, this.hello)) return;
    if (visitor && eyes && this.minds(visitor, senses)) {
      // Looked at from close by, she turns to them, her shoulders down: no more than that, until she is spoken to.
      this.now = "minding";
      this.stand(dt, "ease");
      this.gaze = eyes;
      this.turnTo(dt, visitor, MINDING.slack);
      return;
    }
    this.serve(dt);
  }

  /** The hello: her hand from the screen, her eyes up, her feet, a wave. @returns false once it is over */
  private greet(dt: number, visitor: Feet, eyes: Gaze, hello: Hello): boolean {
    const since = this.clock - hello.ready;
    if (hello.waved !== null && this.clock - hello.waved > NOTICING.stay) {
      this.hello = null;
      return false;
    }
    this.now = hello.waved === null ? "noticing" : "greeting";
    if (since < 0) {
      this.stand(dt, "work");
      return true;
    }
    this.gaze = eyes;
    this.stand(dt, "ease");
    const turned = since > NOTICING.feet && this.turnTo(dt, visitor, NOTICING.slack);
    if (since <= NOTICING.feet) this.turn(dt, this.facing);
    if (hello.waved === null && ((turned && since >= NOTICING.hand) || since >= NOTICING.latest)) {
      this.queue = "greet";
      hello.waved = this.clock;
      this.greetedOnce = true;
      this.waveCount += 1;
    }
    return true;
  }

  private minds(visitor: PlanPoint, { noticed, quiet }: ReceptionSenses): boolean {
    if (quiet) return false;
    const far = apart(this.feet, visitor);
    const already = this.now === "minding";
    if (noticed && far < (already ? MINDING.leave : MINDING.near)) this.mindUntil = this.clock + MINDING.linger;
    // Gone past her, they are let go: she looks after nobody's back.
    return this.clock < this.mindUntil && far < MINDING.leave;
  }

  /** What there is to do at the desk: most of the time at the screen, and now and then back from it. */
  private serve(dt: number): void {
    if (!this.task || this.clock >= this.task.until) {
      const kind = this.task?.kind === "desk" ? "doors" : "desk";
      this.task = { kind, since: this.clock, until: this.clock + pick(WORK[kind], this.clock) };
      this.nextTouch = this.clock + pick(WORK.first, this.clock * 1.7);
      this.glance = { from: Infinity, until: 0 };
    }
    this.now = this.task.kind;
    if (this.task.kind === "doors") {
      // On her other leg, turned to the hall as much as she feels like.
      this.stand(dt, "ease");
      this.gaze = DOORS;
      this.turnTo(dt, DOORS, 0.15 + 0.4 * hash(this.task.since * 2.3), PACE.slow * 0.8);
      return;
    }
    this.stand(dt, "work");
    const there = this.turn(dt, WORKING.heading, PACE.slow);
    const up = this.clock >= this.glance.from && this.clock < this.glance.until;
    this.gaze = up ? this.hall() : SCREEN;
    if (up || !there || this.clock < this.nextTouch || this.clock < this.task.since + WORK.settle || this.clock > this.task.until - HAND.touch) return;
    this.queue = "touch";
    this.busyUntil = this.clock + HAND.touch;
    // Two in a row, or none for a good while; and after some of them a look up at the hall.
    const chance = hash(this.clock * 3.1);
    this.nextTouch = this.busyUntil + WORK.touch[0] * (0.3 + 0.7 * chance) + (WORK.touch[1] - WORK.touch[0]) * chance ** 3;
    if (hash(this.clock * 7.7) < WORK.glances) {
      const from = this.busyUntil - 0.15;
      this.glance = { from, until: from + pick(WORK.glance, this.clock * 5.3) };
      this.nextTouch = Math.max(this.nextTouch, this.glance.until + 0.7);
    }
  }

  /** As far towards the doors as she can look without a step. */
  private hall(): Gaze {
    const way = this.facing + clamp(shortestAngle(this.facing, headingTo(this.feet, DOORS)), -WITHIN, WITHIN);
    this.ahead.x = this.feet.x + Math.sin(way) * 6;
    this.ahead.z = this.feet.z + Math.cos(way) * 6;
    return this.ahead;
  }

  /* ---------------------------------------------------------------- with somebody */

  /** The open hand: her eyes to the thing, a breath, the hand; then her eyes back to whoever she is with. @returns true while it goes on */
  private point(dt: number, audience: Gaze | null, manner: ReceptionStance): boolean {
    const { pointing } = this;
    if (!pointing) return false;
    this.now = "showing";
    this.stand(dt, manner);
    const squared = this.turn(dt, pointing.heading, PACE.slow);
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
    const eye = senses.eye ?? (senses.visitor ? this.eyesOf(senses.visitor) : null);
    // (Called while she walked, she is where the picture of them was made for: she stops there.)
    this.pace = 0;
    if (this.point(dt, eye, "listen")) return;
    this.now = "talking";
    this.stand(dt, "listen");
    if (!eye) return;
    this.gaze = eye;
    // In three quarters: her body open to the side of the miniature, which is where she will be asked to show something, her face to them.
    const toward = headingTo(this.feet, eye);
    this.turn(dt, toward + Math.sign(shortestAngle(toward, headingTo(this.feet, THE_MODEL)) || -1) * OPEN);
  }

  /** The moment of a nod: she stands where she is and looks at whoever it is for. */
  private part(dt: number, visitor: Feet): void {
    this.now = this.place === "back" ? "returning" : this.place === "there" ? "handing" : "minding";
    this.stand(dt, "ease");
    this.gaze = this.eyesOf(visitor);
    this.turnTo(dt, visitor, WITHIN);
  }

  /** Whether somebody stands on a way, near enough to have to be pushed. */
  private inTheWay(person: PlanPoint, way: readonly PlanPoint[]): boolean {
    let from: PlanPoint = this.feet;
    for (const to of way) {
      if (distanceToSegment(person, from, to) < 0.62) return true;
      from = to;
    }
    return false;
  }

  /** One step along the way she is on, giving way to the visitor. @returns true once she is at its end */
  private step(dt: number, visitor: PlanPoint | null, to: PlanPoint, pace: number = PACE.own): boolean {
    const next = this.route[0];
    this.manner = null;
    if (!next) {
      this.pace = 0;
      return true;
    }
    const { feet } = this;
    const far = apart(feet, next);
    const [dx, dz] = far > 1e-6 ? [(next.x - feet.x) / far, (next.z - feet.z) / far] : [0, 0];
    if (visitor && far > 1e-3) {
      // Somebody right ahead is waited for; and gone round, if they stay there. Somebody at her shoulder is not in her way.
      const ahead = Math.min(far, YIELDING.ahead);
      const nearing = (visitor.x - feet.x) * dx + (visitor.z - feet.z) * dz > 0.05;
      if (nearing && distanceToSegment(visitor, feet, { x: feet.x + dx * ahead, z: feet.z + dz * ahead }) < YIELDING.room) {
        this.stand(dt, "ease");
        this.blocked += dt;
        this.turnTo(dt, visitor, WITHIN);
        if (this.blocked > YIELDING.patience) {
          this.blocked = 0;
          const round = this.navigation.route(this.where, to, [visitor]);
          if (round && !this.inTheWay(visitor, round)) this.route = round;
        }
        return false;
      }
    }
    this.blocked = 0;
    const heading = Math.atan2(dx, dz);
    this.turn(dt, heading);
    // She walks the way she faces: a way that begins behind her begins with the turn. She does not stop dead at its end.
    const off = Math.abs(shortestAngle(this.facing, heading));
    const wanted = off > 0.9 ? 0 : (this.route.length === 1 ? Math.min(pace, 0.25 + far * 2.2) : pace) * Math.cos(off);
    this.pace += (wanted - this.pace) * (1 - Math.exp(-7 * dt));
    if (this.pace < 0.02) this.pace = 0;
    const go = Math.min(far, this.pace * dt);
    feet.x += dx * go;
    feet.z += dz * go;
    if (far - go < (this.route.length === 1 ? 0.012 : 0.06)) {
      this.route.shift();
      if (this.route.length === 0) this.pace = 0;
    }
    return false;
  }

  /** Which side of somebody going from one point to another she is on: 1 is their left. */
  private sideOf(from: PlanPoint, to: PlanPoint): 1 | -1 {
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    // Their left is (dz, -dx): facing +z, it is +x.
    return (this.feet.x - from.x) * dz - (this.feet.z - from.z) * dx >= 0 ? 1 : -1;
  }

  private become(mode: Together["mode"]): void {
    this.walk.mode = mode;
    this.walk.since = this.clock;
    this.route = [];
  }

  /** On the way to the miniature with somebody. */
  private go(dt: number, visitor: Feet, { looking, open }: ReceptionSenses): void {
    const { walk } = this;
    if (this.goneAway(dt, visitor)) return;
    // Something decided on along the way is shown from where they are.
    if (this.point(dt, this.eyesOf(visitor), "ease")) return;
    const theirs = apart(visitor, MODEL_STAND);
    const hers = apart(this.feet, MARK);
    const between = apart(this.feet, visitor);
    // The miniature is theirs already: she only comes to her place by it.
    const arrived = open || looking || theirs < AT_MODEL.have;
    this.theirsAt = arrived ? Math.min(this.theirsAt, this.clock) : Infinity;
    const behind = !arrived && theirs > hers + 0.3;
    const advancing = this.advancing(visitor);

    if (walk.mode === "inviting") {
      this.now = "inviting";
      this.stand(dt, "ease");
      this.gaze = this.eyesOf(visitor);
      // Open to the way as far as leaves her face to them: come along.
      const toward = headingTo(this.feet, visitor);
      this.turn(dt, toward + clamp(shortestAngle(toward, headingTo(this.feet, MARK)), -WITHIN, WITHIN), PACE.slow);
      const set = apart(visitor, walk.from) > BESIDE_THEM.step && this.theirPace > 0.3;
      if (arrived || set || this.clock - walk.since > BESIDE_THEM.first) {
        walk.leading = !set && !arrived;
        this.become("walking");
      }
      return;
    }

    if (walk.mode === "waiting") {
      this.now = "waiting";
      this.stand(dt, "ease");
      this.gaze = this.eyesOf(visitor);
      this.turnTo(dt, visitor, 0.55);
      if (advancing) walk.leading = false;
      if (this.clock - walk.since > BESIDE_THEM.wait) return this.release();
      if (arrived || (advancing && this.clock - walk.since > 0.25) || (walk.why === "behind" && between < BESIDE_THEM.again)) this.become("walking");
      return;
    }

    if (hers < ON_THE_SPOT) return this.arrive(visitor, open || this.clock - this.theirsAt > AT_MODEL.first);
    // Left behind, or stopped to look at something, or gone off some other way, the visitor is waited for. Going ahead of
    // somebody who has not set off yet, she waits when she is far enough, and not before.
    if (advancing) walk.leading = false;
    if (behind && between > BESIDE_THEM.behind) walk.why = "behind";
    else if (!arrived && !walk.leading && this.idleFor > BESIDE_THEM.still) walk.why = "still";
    else {
      this.now = "walking";
      this.gaze = this.clock % 4.6 > 3.2 ? this.eyesOf(visitor) : ON_THE_WAY;
      // The last of the way is to her own place; so is all of it, going ahead of them, or after them.
      if (arrived || walk.leading || hers < BESIDE_THEM.last || theirs < BESIDE_THEM.last || between > BESIDE_THEM.behind) {
        if (this.route.length === 0) this.route = this.navigation.route(this.where, MARK, [visitor]) ?? [];
        // No way there: she stops, shows it from where she is, and goes back.
        if (this.route.length === 0) {
          this.release();
          this.show(THE_MODEL, visitor);
          return;
        }
        // (At their pace for as long as they walk, or she would be left behind just as they come to it.)
        this.step(dt, visitor, MARK, clamp(this.theirPace, PACE.own, PACE.most));
      } else {
        this.route = [];
        this.beside(dt, visitor);
      }
      if (this.pace === 0) this.manner = "ease";
      return;
    }
    this.become("waiting");
    this.now = "waiting";
    this.stand(dt, "ease");
  }

  /** At the visitor's side, at their pace: a little ahead, on the side that is free. */
  private beside(dt: number, visitor: Feet): void {
    const { walk } = this;
    const toModel = apart(visitor, MODEL_STAND);
    // The way they go; and when that says nothing, the way there.
    const pace = this.theirPace;
    const [dx, dz] = pace > 0.3 ? [this.vx / pace, this.vz / pace] : [(MODEL_STAND.x - visitor.x) / toModel, (MODEL_STAND.z - visitor.z) / toModel];
    const at = (side: number, ahead: number, wide: number = BESIDE_THEM.side): PlanPoint => ({ x: visitor.x + dz * side * wide + dx * ahead, z: visitor.z - dx * side * wide + dz * ahead });
    const free = (side: number) => this.navigation.standable(at(side, BESIDE_THEM.ahead)) && this.navigation.sees(at(side, 0), at(side, 1.1));
    if (!free(walk.side) && free(-walk.side)) walk.side = walk.side > 0 ? -1 : 1;

    // Where she is of them: along their way, and to the side she is to be on.
    const [rx, rz] = [this.feet.x - visitor.x, this.feet.z - visitor.z];
    const along = rx * dx + rz * dz;
    const across = (rx * dz - rz * dx) * walk.side;
    // On the wrong side, she comes round behind them, and never across their way.
    const spot = across < 0.3 ? (along > -0.75 ? at(-walk.side, -1.3, Math.min(BESIDE_THEM.side, Math.max(0.8, -across))) : at(walk.side, -1.1, 0.6)) : at(walk.side, BESIDE_THEM.ahead);
    // Her steps are theirs, and what it takes to be there: never backwards, never into them.
    let [ux, uz] = [this.vx + (spot.x - this.feet.x) * 1.6, this.vz + (spot.z - this.feet.z) * 1.6];
    const back = ux * dx + uz * dz;
    if (back < 0) [ux, uz] = [ux - back * dx, uz - back * dz];
    const near = Math.hypot(rx, rz);
    if (near < 1) {
      const into = (ux * rx + uz * rz) / near;
      const least = (BESIDE_THEM.least - near) * 3;
      if (into < least) [ux, uz] = [ux + (rx / near) * (least - into), uz + (rz / near) * (least - into)];
    }
    this.stroll(dt, ux, uz);
  }

  /** One step with a velocity of her own: as fast as she walks, the way she faces, and round whatever stands there. */
  private stroll(dt: number, ux: number, uz: number): void {
    this.manner = null;
    const fast = Math.hypot(ux, uz);
    if (fast < 0.22) {
      this.pace += (0 - this.pace) * (1 - Math.exp(-9 * dt));
      if (this.pace < 0.12) this.pace = 0;
      this.turn(dt, this.facing);
      return;
    }
    const heading = Math.atan2(ux, uz);
    this.turn(dt, heading);
    const off = Math.abs(shortestAngle(this.facing, heading));
    this.pace += (Math.min(PACE.most, fast) * clamp(1.6 - off, 0, 1) - this.pace) * (1 - Math.exp(-6 * dt));
    const way = off < 0.5 ? this.facing : heading;
    for (const round of ROUND) if (this.goOn(way + round, this.pace * dt)) return;
    this.pace = 0;
  }

  /** At her place by the miniature. `known`: they have it open, or have been at it for a while, and need no showing. */
  private arrive(visitor: Feet, known: boolean): void {
    this.pace = 0;
    this.place = "there";
    this.hand = known ? "leaving" : "showing";
    this.arrivedAt = this.clock;
    this.awayFor = 0;
    this.route = [];
    if (!known) this.show(THE_MODEL, visitor);
  }

  /** At the miniature: she shows it once, steps out of the picture, and leaves them to it until they have done. */
  private stay(dt: number, visitor: Feet, { looking: near, open }: ReceptionSenses): void {
    const eyes = this.eyesOf(visitor);
    const looking = near || open === true;
    this.awayFor = !looking && apart(visitor, MODEL_STAND) > AT_MODEL.left ? this.awayFor + dt : 0;
    if (this.awayFor > AT_MODEL.leftFor || (!looking && this.clock - this.arrivedAt > BESIDE_THEM.wait)) return this.release();
    // They have taken it up: there is nothing left to show of it, and she is in their picture.
    if (open && this.hand === "showing") this.stopShowing();
    if (this.point(dt, eyes, "ease")) return;
    if (this.hand === "showing") {
      this.hand = "leaving";
      this.route = this.navigation.route(this.where, ASIDE, [visitor]) ?? [];
    }
    this.now = "handing";
    if (this.hand === "leaving") {
      if (this.route.length === 0 && apart(this.feet, ASIDE) > ON_THE_SPOT) this.route = this.navigation.route(this.where, ASIDE) ?? [];
      this.gaze = null;
      if (!this.step(dt, visitor, ASIDE)) return;
      this.hand = "aside";
    }
    // Out of it, half turned to them and half to what they look at.
    this.stand(dt, "ease");
    this.gaze = looking && this.clock % 9 > 2 ? THE_MODEL : eyes;
    this.turnTo(dt, { x: (visitor.x + THE_MODEL.x) / 2, z: (visitor.z + THE_MODEL.z) / 2 }, 0.35);
  }

  /** Whether the visitor has gone about something else: she does not follow them, she goes back. */
  private goneAway(dt: number, visitor: PlanPoint): boolean {
    const away = Math.min(apart(visitor, this.feet), apart(visitor, MODEL_STAND)) > BESIDE_THEM.gone;
    this.awayFor = away ? this.awayFor + dt : 0;
    if (this.awayFor < BESIDE_THEM.goneFor) return false;
    this.release();
    return true;
  }

  private comeBack(dt: number, visitor: Feet | null): void {
    if (this.point(dt, visitor ? this.eyesOf(visitor) : null, "ease")) return;
    this.now = "returning";
    this.gaze = null;
    if (apart(this.feet, POST) > ON_THE_SPOT) {
      if (this.route.length === 0) this.route = this.navigation.route(this.where, POST) ?? [];
      if (this.step(dt, visitor, POST)) this.stand(dt, "ease");
      return;
    }
    this.pace = 0;
    this.manner = "ease";
    this.place = "post";
    this.route = [];
    this.feet.x = POST.x;
    this.feet.z = POST.z;
  }
}
