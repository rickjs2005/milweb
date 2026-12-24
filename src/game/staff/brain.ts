import type { StaffId, StaffRank } from "@/data/characters";
import { shortestAngle } from "@/game/player/motor";
import { FloorNavigation, routeDistance, type PlanPoint } from "./navigation";
import { approachOf, type StaffSpot } from "./routines";

/**
 * What one person who works on a floor is doing, and decides to do next (16 Dec 2026). Rick's
 * brief: people who work, not figures that wait — a routine of their own, a hello for whoever
 * comes, a colleague to talk to, and never walking about for nothing.
 *
 * It is a state machine with priorities, in this order:
 *   1. the visitor    talking to them, standing by them, a hello owed
 *   2. the way        out of the visitor's path, out of a place the visitor came to use
 *   3. the work       the routine: a place, what is done there, for a while, then the next
 *   4. the floor      a colleague's report, a glance about
 *   5. rest           standing, breathing
 * It moves nothing itself: it says where the feet are, which way the body faces, where the eyes
 * are, how far down the body is (seated), what the hands do, and the view (Staff.ts) shows it.
 * Everything it decides by is local and deterministic (a seeded draw for the routine's choices):
 * no AI runs to make somebody walk to a desk.
 */
export type StaffState =
  | "idle"
  | "working"
  | "walking"
  | "greeting"
  | "talking"
  | "presenting"
  | "assisting"
  | "observing"
  | "returning";

export type StaffGesture = "greet" | "interact";

/** Where somebody is looking: a point in the world (metres; y over the ground). */
export interface Gaze {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** What a person perceives on one frame. */
export interface StaffSenses {
  /** The visitor's feet, or null when nobody is about (a ride, the tour). */
  readonly visitor: { readonly x: number; readonly y: number; readonly z: number } | null;
  /** The visitor is talking to this person: its panel is open. */
  readonly talking: boolean;
  /** The visitor has something else open: a hello can wait. */
  readonly busy: boolean;
  /** Where the floor's other people stand: nobody walks into a colleague. */
  readonly others: readonly PlanPoint[];
  /**
   * A part of the floor the visitor is looking at through a camera that stands back from it
   * (the Lab's gallery of experiments): true for a place in that picture. Nobody stays in it,
   * goes to a place in it, or takes a way through it. Null or absent when nothing is.
   */
  readonly clear?: ClearOf | null;
}

/** Whether a place on the plan is in a picture that is to be kept clear of people. */
export type ClearOf = (x: number, z: number) => boolean;

/** Whether a way, from somebody's feet through its turns, goes through a picture to be kept clear. */
export function crossesClear(way: readonly PlanPoint[], clear: ClearOf): boolean {
  for (let step = 1; step < way.length; step += 1) {
    const a = way[step - 1]!;
    const b = way[step]!;
    const pieces = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.4));
    for (let piece = 1; piece <= pieces; piece += 1) {
      const t = piece / pieces;
      if (clear(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return true;
    }
  }
  return false;
}

/** Distances that decide how a person minds the visitor (metres on the plan). */
export const MINDING = {
  /** Within this, a passing glance; never a stare. */
  glance: 5,
  /** A visitor who stops within this has their attention: the work stops, the body turns. */
  attend: 2,
  /** ... and keeps it until they are this far again. */
  release: 3.1,
  /** The same two for somebody at a desk, in a chair that turns: spoken to over the back of it, from a step further. */
  attendSeated: 2.6,
  releaseSeated: 3.5,
  /** Nearer than this is attention whether they stopped or not. */
  close: 1.2,
  /** A walker waits for a visitor this near in front of them. */
  yieldAhead: 1.7,
  /** ... and for one this near anywhere. */
  yieldAround: 1,
  /** A place is not set out for when the visitor is this near it ... */
  clearOfSpot: 4,
  /** ... nor when its way passes this near them. */
  clearOfWay: 1.6,
  /** A visitor this near what a place stands beside sends whoever is there aside. */
  shared: 3.4,
} as const;

/** Paces (metres a second; turning: 1 / seconds) and times (seconds). */
export const PACE = {
  walk: 1.1,
  /** ... and getting out of somebody's way. */
  brisk: 1.7,
  turn: 6,
  /** ... and in a chair that turns. */
  swivel: 3.2,
  /** Sitting down, or getting up. */
  sit: 1.1,
  /** Squared up to a place within this, they begin what is done there (radians). */
  square: 0.14,
  /** A visitor who has stopped for this long has stopped. */
  stopped: 0.5,
  /** Walking speed under which a visitor counts as stopped (m/s). */
  still: 0.6,
  /** How long a waiting walker waits before choosing elsewhere to go. */
  patience: 3.5,
  /** ... and before getting out of a narrow place the visitor wants through. */
  standoff: 0.45,
} as const;

/** The director's first minutes on the floor: by the lifts, receiving, until the visitor has gone in. */
export const RECEIVING = {
  /** The least time at the lifts after the floor comes. */
  least: 8,
  /** The visitor has gone further than this from the lifts' place ... */
  away: 6,
  /** ... for this long. */
  settled: 5,
} as const;

/** Of a turn of the head towards a visitor, the part the shoulders take while just looking. */
const SHOULDERS = 0.3;

/** A plan: what the person is about, besides minding the visitor. */
type Plan =
  | { readonly kind: "spot"; readonly spot: StaffSpot }
  | { readonly kind: "meet"; readonly at: PlanPoint; readonly with: StaffBrain; readonly as: "report" | "review"; readonly looks: Gaze }
  | { readonly kind: "assist"; readonly at: PlanPoint }
  | { readonly kind: "aside"; readonly at: PlanPoint; readonly from: readonly PlanPoint[] }
  | { readonly kind: "present"; readonly at: PlanPoint; readonly stand: PlanPoint; readonly thing: Gaze }
  | { readonly kind: "pause" };

type Phase = "going" | "entering" | "settling" | "doing" | "rising" | "done";

/** A seeded draw: the same floor plays out the same way for the same seed (tests rely on it). */
export function drawer(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BrainSetup {
  readonly id: StaffId;
  readonly rank: StaffRank;
  /** How tall they stand (metres): where the eyes are. */
  readonly height: number;
  /** The floor's places; those this person goes to are the ones that name them. */
  readonly spots: readonly StaffSpot[];
  /** Where they are when the floor comes. */
  readonly home: StaffSpot;
  readonly navigation: FloorNavigation;
  /** Where visitors stand for what each place stands beside (routines.ts, sharesOf). */
  readonly shares: ReadonlyMap<string, readonly PlanPoint[]>;
  /** Whether their skeleton can sit: places with a seat are for those who can. */
  readonly canSit: boolean;
  /** Where to step to when they come up against the visitor in a narrow place (routines.ts, FloorRoutine.refuges). */
  readonly refuges?: readonly PlanPoint[];
  readonly seed: number;
  /** Whether they have greeted this visitor already, on an earlier visit to the floor. */
  readonly greeted: boolean;
  /** Whether a place is someone else's for now (the crew keeps two people off one place). */
  readonly taken: (spot: StaffSpot, by: StaffBrain) => boolean;
}

export class StaffBrain {
  readonly id: StaffId;
  readonly rank: StaffRank;

  private x: number;
  private z: number;
  private facing: number;
  private sitting = 0;
  private pace = 0;
  private current: StaffState = "idle";
  private gaze: Gaze | null = null;
  private gestureQueue: StaffGesture | null = null;

  private plan: Plan;
  private phase: Phase = "doing";
  private route: PlanPoint[] = [];
  /** Seconds left at what is being done; the next reach of the hand, in seconds. */
  private left = 0;
  private nextGesture = Infinity;
  private waited = 0;
  private last: StaffSpot | null = null;
  private clock = 0;
  private readonly draw: () => number;

  /** The visitor as perceived: where, how fast, for how long still, whether attended. */
  private seen: { x: number; y: number; z: number } | null = null;
  /** The picture to keep out of, as last perceived (StaffSenses.clear). */
  private clearOf: ClearOf | null = null;
  /** When a place in that picture is next looked at again (nowhere else to go, the first time). */
  private clearCheck = 0;
  /** Presenting, until when the eyes stay on the thing (it has just changed). */
  private pointUntil = 0;
  private visitorSpeed = 0;
  private stillFor = 0;
  private attending = false;
  private talked = false;
  private greetedVisitor: boolean;
  private onGreet: () => void = () => {};
  /** The direction they turned to when a conversation began: the camera frames them from it. */
  private talkHeading = 0;

  /** The director at the lifts, receiving, before the routine begins. */
  private receiving: boolean;
  private awayFor = 0;
  /** A glance at the visitor, while working: until when, and when the next may come. */
  private glanceUntil = 0;
  private nextGlance = 0;
  /** A small shift of the eyes about what is being looked at. */
  private wander = { x: 0, y: 0, until: 0 };
  /** A colleague who has come to this person, and is being talked to. */
  private guest: StaffBrain | null = null;
  /** For how long the plan lasts, where it has no end of its own (seconds left). */
  private span = 0;
  private awayFromThing = 0;
  /** Whether a plan began while they were seated: they stand before they walk. */
  private pendingRise = false;
  /** The way out of the place they are at, when it has one: a route from there starts by it. */
  private exitFrom: StaffSpot | null = null;
  /** Until when the wave of a hello is being made. */
  private greetingUntil = 0;
  /** Until when somebody who said hello from where they work stays turned to whoever it was to. */
  private turnedUntil = 0;
  /** Something, or somebody, they have been asked to turn to where they are (`heed`), and until when. */
  private heeding: { point: Gaze | null; until: number } | null = null;
  /** Where they go when done here, chosen before getting up. */
  private upcoming: StaffSpot | null = null;
  /** Sent by what the visitor has asked for, and not by the routine: a quicker step, and no making way for that very visitor. */
  private asked = false;

  constructor(private readonly setup: BrainSetup) {
    this.id = setup.id;
    this.rank = setup.rank;
    this.draw = drawer(setup.seed);
    const home = setup.home;
    this.x = home.x;
    this.z = home.z;
    this.facing = headingTo(home, home.faces);
    this.plan = { kind: "spot", spot: home };
    this.phase = "doing";
    this.last = home;
    this.greetedVisitor = setup.greeted;
    this.receiving = home.activity === "receive";
    if (home.sits && setup.canSit) this.sitting = 1;
    this.exitFrom = home.via ? home : null;
    this.left = this.receiving ? Infinity : this.between(home.dwell);
    this.nextGesture = home.gestures ? this.between(home.gestures) : Infinity;
    this.nextGlance = this.between([4, 9]);
  }

  /** Registers who hears that they have just greeted the visitor. */
  listen(onGreet: () => void): void {
    this.onGreet = onGreet;
  }

  /** Where the feet are, on the plan. */
  get where(): PlanPoint {
    return { x: this.x, z: this.z };
  }

  /** Which way the body faces (0 is +z). */
  get heading(): number {
    return this.facing;
  }

  /** How far down the body is: 0 standing, 1 seated. */
  get seat(): number {
    return this.sitting;
  }

  /** Ground speed (metres a second): what the legs are playing. */
  get speed(): number {
    return this.pace;
  }

  get state(): StaffState {
    return this.current;
  }

  /** What the eyes are on, or null for straight ahead. */
  get looking(): Gaze | null {
    return this.gaze;
  }

  /** The way they faced when the visitor began talking to them. */
  get facingForTalk(): number {
    return this.talkHeading;
  }

  /** The place they are at or going to, if the plan is one. */
  get spot(): StaffSpot | null {
    return this.plan.kind === "spot" ? this.plan.spot : null;
  }

  /** True while at their place by the lifts, settled there. */
  get atPost(): boolean {
    return this.plan.kind === "spot" && this.plan.spot.activity === "receive" && this.phase === "doing";
  }

  /** True while the director is still at the lifts receiving, before the routine. */
  get receivingVisitor(): boolean {
    return this.receiving;
  }

  /** True when at a place, doing what is done there, free of the visitor and of colleagues. */
  get free(): boolean {
    return (
      this.plan.kind === "spot" &&
      this.phase === "doing" &&
      !this.receiving &&
      !this.attending &&
      !this.talked &&
      this.guest === null &&
      this.left > 3
    );
  }

  /** True while the visitor has their attention: talking to them, or standing by them. */
  get engaged(): boolean {
    return this.attending || this.talked;
  }

  /** Where the eyes are over the floor (metres), sitting or standing. */
  get eyes(): number {
    return this.setup.height * (0.93 - 0.28 * this.sitting);
  }

  /** The hand to make, once: the view takes it. */
  takeGesture(): StaffGesture | null {
    const gesture = this.gestureQueue;
    this.gestureQueue = null;
    return gesture;
  }

  /** A colleague has come over (`guest`), or gone (null): they are talked to while there. */
  receive(guest: StaffBrain | null): void {
    this.guest = guest;
  }

  /** Sent to a colleague: to report at `at` (the specialist), or to look over their work (the director). */
  visit(colleague: StaffBrain, at: PlanPoint, as: "report" | "review", seconds: number): boolean {
    const spot = colleague.spot;
    const looks: Gaze = spot ? { x: spot.looks.x, y: spot.looks.y, z: spot.looks.z } : { x: colleague.x, y: 1.2, z: colleague.z };
    return this.start({ kind: "meet", at, with: colleague, as, looks }, seconds);
  }

  /** True while on the way to a colleague or with them. */
  get meeting(): StaffBrain | null {
    return this.plan.kind === "meet" ? this.plan.with : null;
  }

  /** True once they stand with the colleague they went to. */
  get arrived(): boolean {
    return this.plan.kind === "meet" && this.phase === "doing";
  }

  /** Called over to the visitor, who stands at `visitor`: they come and wait by them. */
  summon(visitor: PlanPoint): boolean {
    const toward = Math.atan2(this.x - visitor.x, this.z - visitor.z);
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI]) {
      const at = { x: visitor.x + Math.sin(toward + turn) * 1.35, z: visitor.z + Math.cos(toward + turn) * 1.35 };
      if (this.setup.navigation.standable(at) && this.start({ kind: "assist", at }, 25)) return true;
    }
    return false;
  }

  /**
   * Asked to present something to the visitor, who has been taken to stand at `stand` in front of
   * `thing`: they come to stand beside it, and present it while the visitor is there. `beside` is
   * where to stand for a thing that is looked at from far back (the Lab's gallery: at its end,
   * out of the picture), in order of preference; without it, at the visitor's side. `standing` is
   * where the colleagues who are not walking are: the way goes round them.
   */
  present(stand: PlanPoint, thing: Gaze, beside?: readonly PlanPoint[], clear: ClearOf | null = null, standing: readonly PlanPoint[] = []): boolean {
    const across = Math.atan2(thing.x - stand.x, thing.z - stand.z) + Math.PI / 2;
    // Beside it, on the side they come from first: a way round the visitor is no way to arrive.
    const places: PlanPoint[] = [];
    if (beside) places.push(...beside);
    else {
      for (const side of [1, -1]) {
        for (const reach of [1.35, 1.7]) places.push({ x: stand.x + Math.sin(across) * side * reach, z: stand.z + Math.cos(across) * side * reach });
      }
      places.sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z));
    }
    for (const at of places) {
      if (!this.setup.navigation.standable(at)) continue;
      // Already there (the place is their own): nothing to walk.
      const here = Math.hypot(at.x - this.x, at.z - this.z) < 0.3;
      // Round whoever stands on the floor: come up against a colleague at the railing, they would wait, and give the errand up.
      const way = here ? [] : this.setup.navigation.route({ x: this.x, z: this.z }, at, standing);
      if (!way || (!here && routeDistance([{ x: this.x, z: this.z }, ...way], stand) < 0.9)) continue;
      // Not through the picture the visitor is looking at: whoever is not near enough carries on with their day.
      if (clear && (clear(at.x, at.z) || crossesClear([{ x: this.x, z: this.z }, ...way], clear))) continue;
      if (this.start({ kind: "present", at, stand, thing }, 60, standing)) return true;
    }
    return false;
  }

  /** Where they present from, while they do (or are on the way to it). */
  get presentingAt(): PlanPoint | null {
    return this.plan.kind === "present" ? this.plan.at : null;
  }

  /** Presenting, shows the thing again now: it has changed (another experiment chosen on the Lab's gallery). */
  indicate(): void {
    if (this.plan.kind !== "present") return;
    this.pointUntil = this.clock + 2.4;
    this.nextGesture = Math.min(this.nextGesture, this.clock + 0.2);
    this.span = Math.max(this.span, 60);
  }

  /**
   * Sent to one of the floor's places, whatever the routine says, to stay there `seconds`: they walk
   * there (never put there). `asked`, by what the visitor has just asked for: they come at a quicker step, and
   * keep the place with the visitor beside them. @returns false when they are there already, or there is no way
   */
  send(id: string, seconds: number, asked = false): boolean {
    const spot = this.setup.spots.find((item) => item.id === id);
    if (!spot) return false;
    if (this.plan.kind === "spot" && this.plan.spot === spot) {
      this.left = Math.max(this.left, seconds);
      this.asked = asked;
      return false;
    }
    // Asked over, they go round the visitor who asked, and never through them; where there is no way round, the way there is.
    const round = asked && this.seen ? [{ x: this.seen.x, z: this.seen.z }] : [];
    if (!(round.length > 0 && this.start({ kind: "spot", spot }, 0, round)) && !this.start({ kind: "spot", spot })) return false;
    this.asked = asked;
    this.receiving = false;
    this.left = seconds;
    return true;
  }

  /** Whether they are at one of the floor's places, and settled there. */
  isAt(id: string): boolean {
    return this.plan.kind === "spot" && this.plan.spot.id === id && this.phase === "doing";
  }

  /** Turns to a point where they are, and keeps to it for a while: a colleague across the room, a screen — or, with null, the visitor. */
  heed(point: Gaze | null, seconds: number): void {
    this.heeding = { point, until: this.clock + seconds };
  }

  /** Back to what they were at. */
  unheed(): void {
    this.heeding = null;
  }

  /** The hello, now, from where they are; or, without `wave`, none is due any more (somebody who would rather be alone). */
  hello(wave: boolean): void {
    this.greetedVisitor = true;
    if (!wave) return;
    this.gestureQueue = "greet";
    this.greetingUntil = this.clock + 2;
    this.onGreet();
  }

  /** Reaches out a hand now: to the thing they are at, or towards what they speak of. */
  act(): void {
    this.gestureQueue = "interact";
  }

  /** Lets go of a colleague's meeting or an errand: back to the routine. */
  release(): void {
    if (this.plan.kind === "meet" || this.plan.kind === "assist" || this.plan.kind === "present") this.finish();
  }

  /** One frame. */
  tick(delta: number, senses: StaffSenses): void {
    const dt = Math.min(delta, 0.1);
    this.clock += dt;
    this.perceive(dt, senses.visitor);
    this.clearOf = senses.clear ?? null;
    const visitor = this.seen;
    const distance = visitor ? Math.hypot(visitor.x - this.x, visitor.z - this.z) : Infinity;

    // 1. The visitor. Talking, they have the whole of somebody's attention.
    const talking = senses.talking && visitor !== null;
    if (talking && !this.talked) {
      this.talkHeading = Math.atan2(visitor.x - this.x, visitor.z - this.z);
      this.gestureQueue = "interact";
      this.nextGesture = this.clock + this.between([4, 7]);
      this.greetedVisitor = true;
    }
    this.talked = talking;
    // A visitor come for what somebody's place stands beside wants the thing, not them: they make way.
    const making = visitor !== null && !talking && !this.asked && this.plan.kind === "spot" && this.phase !== "going" && this.inTheWay(this.plan.spot, visitor, true);
    // On the way out of the visitor's way, or on the way to them, the walk is finished first.
    const errand = this.phase === "going" && (this.asked || this.plan.kind === "aside" || this.plan.kind === "assist" || this.plan.kind === "present");
    // A visitor who stops by somebody, or comes very near, is attended to; one walking past is not.
    // Nor does somebody on their way through a narrow place stop in it to look at whoever wants through: they are spoken to by the key.
    const passing = this.phase === "going" && this.plan.kind === "spot" && this.setup.refuges !== undefined;
    if (!visitor || senses.busy || making || errand || passing) this.attending = false;
    else {
      const seated = this.swivel !== null;
      if (this.attending) this.attending = distance < (seated ? MINDING.releaseSeated : MINDING.release);
      else this.attending = distance < MINDING.close || (distance < (seated ? MINDING.attendSeated : MINDING.attend) && this.stillFor > PACE.stopped);
    }
    // The hello: the director's, a step out of the lifts; anybody's, to a visitor who stops by them.
    if (visitor && !this.greetedVisitor && !senses.busy && !talking) {
      const hails = this.plan.kind === "spot" && this.phase === "doing" ? (this.plan.spot.hails ?? 0) : 0;
      const due = this.receiving ? distance < 4.6 && this.facingVisitor(visitor) : this.attending || (distance < hails && this.clock > 1.2);
      if (due) {
        this.greetedVisitor = true;
        this.gestureQueue = "greet";
        this.greetingUntil = this.clock + 2;
        this.turnedUntil = this.clock + 5.5;
        this.glanceUntil = this.clock + 3;
        this.nextGlance = this.glanceUntil + this.between([6, 11]);
        this.onGreet();
      }
    }
    if (this.receiving) this.settle(dt, visitor);

    if (talking || this.attending) {
      this.mind(dt, visitor!, talking);
      return;
    }

    // Asked to turn to something: whatever they are at waits, where they stand or sit.
    if (this.heeding) {
      const { point, until } = this.heeding;
      const on = point ?? (visitor ? this.eyesOf(visitor) : null);
      if (this.clock >= until || !on) this.heeding = null;
      else if (this.sitting === 0 || this.swivel) {
        this.pace = 0;
        const from = this.swivel ?? this.where;
        this.turn(dt, Math.atan2(on.x - from.x, on.z - from.z));
        this.gaze = on;
        this.current = "presenting";
        return;
      }
    }

    // 2a. A place in a picture the visitor is looking at from across the floor is left, and not gone to.
    if (this.clearOf && !this.asked && this.plan.kind === "spot" && this.clock >= this.clearCheck && this.clearOf(this.plan.spot.x, this.plan.spot.z)) {
      if (this.sitting > 0) {
        this.rise(dt);
        this.current = "working";
        return;
      }
      this.clearCheck = this.clock + 2;
      this.last = this.plan.spot;
      this.finish();
    }

    // 2. The way: a visitor come for what a place stands beside has it to themselves.
    if (making && this.plan.kind === "spot" && visitor) {
      const spot = this.plan.spot;
      const from = this.setup.shares.get(spot.id) ?? [];
      if (this.sitting > 0) {
        this.rise(dt);
        this.current = "working";
        this.gaze = this.eyesOf(visitor);
        return;
      }
      // Of the places to step to, the furthest from the visitor that can be walked to.
      const asides = [...(spot.asides ?? [])].sort(
        (a, b) => Math.hypot(b.x - visitor.x, b.z - visitor.z) - Math.hypot(a.x - visitor.x, a.z - visitor.z),
      );
      if (!asides.some((at) => this.start({ kind: "aside", at, from }, 40))) {
        this.last = spot;
        this.makeWay();
      }
    }

    // 3 and 4. The plan: the routine, or what a colleague or the visitor asked of them.
    this.follow(dt, senses);
  }

  /** Minds the visitor: stopped, turned to them, eyes on them; the hands now and then if talking. */
  private mind(dt: number, visitor: { x: number; y: number; z: number }, talking: boolean): void {
    this.pace = 0;
    const toward = Math.atan2(visitor.x - this.x, visitor.z - this.z);
    // Asked to talk, somebody seated gets up; somebody only looked at turns their head from the seat.
    // In a chair that turns, they turn to the visitor either way, and stay in it.
    if (this.swivel && this.sitting === 1) this.turn(dt, toward);
    else if (talking && this.sitting > 0) this.rise(dt);
    else if (this.sitting === 0) this.turn(dt, talking ? toward : this.facing + shortestAngle(this.facing, toward) * (this.attendingFully ? 1 : SHOULDERS));
    if (talking && this.clock >= this.nextGesture) {
      this.gestureQueue = "interact";
      this.nextGesture = this.clock + this.between([4, 7]);
    }
    this.gaze = this.eyesOf(visitor);
    this.current = talking ? "talking" : this.clock < this.greetingUntil ? "greeting" : "assisting";
  }

  /** Whether attention turns the whole body (standing), not just the head. */
  private get attendingFully(): boolean {
    return this.plan.kind !== "spot" || this.plan.spot.activity !== "work" || this.sitting === 0;
  }

  /** The director at the lifts: free to go about the floor once the visitor has gone in. */
  private settle(dt: number, visitor: { x: number; z: number } | null): void {
    const home = this.setup.home;
    const away = !visitor || Math.hypot(visitor.x - home.x, visitor.z - home.z) > RECEIVING.away;
    this.awayFor = away ? this.awayFor + dt : 0;
    if (this.clock > RECEIVING.least && this.awayFor > RECEIVING.settled) {
      this.receiving = false;
      if (this.plan.kind === "spot" && this.plan.spot === home) this.left = this.between([2, 6]);
    }
  }

  private perceive(dt: number, visitor: StaffSenses["visitor"]): void {
    if (!visitor) {
      this.seen = null;
      this.visitorSpeed = 0;
      this.stillFor = 0;
      return;
    }
    if (this.seen && dt > 0) {
      const moved = Math.hypot(visitor.x - this.seen.x, visitor.z - this.seen.z) / dt;
      this.visitorSpeed += (Math.min(moved, 8) - this.visitorSpeed) * (1 - Math.exp(-8 * dt));
    }
    this.seen = { x: visitor.x, y: visitor.y, z: visitor.z };
    this.stillFor = this.visitorSpeed < PACE.still ? this.stillFor + dt : 0;
  }

  /** Whether the visitor is somewhere they could see this person's face from (in front of them). */
  private facingVisitor(visitor: PlanPoint): boolean {
    return Math.abs(shortestAngle(this.facing, Math.atan2(visitor.x - this.x, visitor.z - this.z))) < 2.2;
  }

  /**
   * Whether the visitor has come for what this place stands beside: near it — or, `stopped`,
   * near it and stopped there (one walking past along the wall has not come for it).
   */
  private inTheWay(spot: StaffSpot, visitor: PlanPoint, stopped = false): boolean {
    const shares = this.setup.shares.get(spot.id);
    if (!shares || shares.length === 0) return false;
    return shares.some((stand) => {
      const near = Math.hypot(stand.x - visitor.x, stand.z - visitor.z);
      return stopped ? near < 1.8 || (near < MINDING.shared && this.stillFor > 0.8) : near < MINDING.shared;
    });
  }

  /** Follows the plan, one frame. */
  private follow(dt: number, senses: StaffSenses): void {
    const plan = this.plan;
    if (this.phase === "going") {
      this.current = plan.kind === "spot" && plan.spot.activity === "receive" ? "returning" : "walking";
      if (this.walk(dt, senses)) this.arrive();
      return;
    }
    if (this.phase === "entering" && plan.kind === "spot") {
      this.current = "walking";
      if (this.step(dt, { x: plan.spot.x, z: plan.spot.z }, PACE.walk * 0.6)) this.phase = "settling";
      return;
    }
    this.pace = 0;
    if (this.phase === "rising") {
      this.current = "working";
      if (this.rise(dt)) this.finish();
      return;
    }
    if (plan.kind === "spot") this.atSpot(dt, plan.spot);
    else if (plan.kind === "meet") this.atMeeting(dt, plan);
    else if (plan.kind === "assist") this.waitOnVisitor(dt);
    else if (plan.kind === "aside") this.standAside(dt, plan);
    else if (plan.kind === "present") this.presentThing(dt, plan);
    else {
      this.current = "idle";
      this.gaze = null;
      this.span -= dt;
      if (this.span <= 0) this.finish();
    }
  }

  /** At a place of the routine: square up to it, sit if it has a seat, do what is done there. */
  private atSpot(dt: number, spot: StaffSpot): void {
    if (this.phase === "settling") {
      this.current = spot.activity === "observe" ? "observing" : spot.activity === "receive" ? "idle" : "working";
      const squared = this.turn(dt, headingTo(spot, spot.faces));
      if (!squared) return;
      if (spot.sits && this.setup.canSit) {
        this.sitting = Math.min(1, this.sitting + dt / PACE.sit);
        if (this.sitting < 1) return;
      }
      this.phase = "doing";
      return;
    }
    // Doing. Somebody who got up to talk sits down again first.
    if (spot.sits && this.setup.canSit && this.sitting < 1 && this.guest === null) {
      this.phase = "settling";
      return;
    }
    this.current = spot.activity === "observe" ? "observing" : spot.activity === "receive" ? "idle" : "working";
    const guest = this.guest;
    if (guest) {
      // A colleague has come over: they are talked to, from the seat if seated.
      const near = Math.hypot(guest.x - this.x, guest.z - this.z) < 2.6;
      if (near) {
        this.current = "talking";
        if (this.sitting === 0 || this.swivel) this.turn(dt, Math.atan2(guest.x - this.x, guest.z - this.z));
        this.gaze = guest.headGaze();
        if (this.clock >= this.nextGesture) {
          this.gestureQueue = "interact";
          this.nextGesture = this.clock + this.between([4, 6.5]);
        }
        return;
      }
    }
    // Somebody just said hello to from here is looked at for a moment: from a chair that turns, all of
    // them turned; on their feet, the shoulders round as far as lets the head do the rest.
    const greeted = (this.swivel || spot.hails) && this.seen && this.clock < this.turnedUntil ? this.seen : null;
    const work = this.swivel ? this.seatedFacing(spot) : headingTo(spot, spot.faces);
    if (greeted) {
      const toward = Math.atan2(greeted.x - this.x, greeted.z - this.z);
      this.turn(dt, this.swivel ? toward : work + shortestAngle(work, toward) * 0.62);
    } else this.turn(dt, work);
    // A colleague on their way over is waited for: the time here runs on once they have come and gone.
    if (!guest) this.left -= dt;
    if (spot.gestures && this.clock >= this.nextGesture) {
      this.gestureQueue = "interact";
      this.nextGesture = this.clock + this.between(spot.gestures);
    }
    // Where the work is in two places (a monitor and the screen it is shown on), the eyes go from one to the other.
    this.gaze = greeted ? this.eyesOf(greeted) : this.glancing(spot.also && this.clock % 9 > 5.6 ? spot.also : spot.looks);
    if (this.left <= 0) {
      // The next place is chosen before getting up: with nowhere to go, they carry on here.
      this.upcoming = this.choose();
      if (!this.upcoming) {
        this.left = this.between([6, 10]);
        return;
      }
      if (this.sitting > 0) this.phase = "rising";
      else this.finish();
    }
  }

  /** With a colleague: reporting to them (the specialist), or looking over their work (the director). */
  private atMeeting(dt: number, plan: Extract<Plan, { kind: "meet" }>): void {
    const other = plan.with;
    this.turn(dt, Math.atan2(other.x - this.x, other.z - this.z));
    if (plan.as === "report") {
      this.current = "presenting";
      this.gaze = other.headGaze();
      if (this.clock >= this.nextGesture) {
        this.gestureQueue = "interact";
        this.nextGesture = this.clock + this.between([2.2, 3.6]);
      }
    } else {
      this.current = "observing";
      // Mostly on the work, now and then on whoever does it.
      this.gaze = this.clock % 6 < 4.2 ? plan.looks : other.headGaze();
    }
    this.span -= dt;
    if (this.span <= 0) this.finish();
  }

  /** Called over to the visitor: waits by them, available, until spoken to or let go. */
  private waitOnVisitor(dt: number): void {
    const visitor = this.seen;
    this.current = "assisting";
    if (visitor) {
      this.turn(dt, Math.atan2(visitor.x - this.x, visitor.z - this.z));
      this.gaze = this.eyesOf(visitor);
      if (Math.hypot(visitor.x - this.x, visitor.z - this.z) > 6) this.span = Math.min(this.span, 2);
    }
    this.span -= dt;
    if (this.span <= 0) this.finish();
  }

  /** Out of the way of a visitor who came for what their place stands beside: they wait, then go back. */
  private standAside(dt: number, plan: Extract<Plan, { kind: "aside" }>): void {
    const visitor = this.seen;
    this.current = "observing";
    const near = visitor !== null && plan.from.some((stand) => Math.hypot(stand.x - visitor.x, stand.z - visitor.z) < MINDING.shared + 1.5);
    if (visitor) {
      this.turn(dt, Math.atan2(visitor.x - this.x, visitor.z - this.z));
      this.gaze = this.glancing({ x: visitor.x, y: 1.1, z: visitor.z });
    }
    this.awayFromThing = near ? 0 : this.awayFromThing + dt;
    this.span -= dt;
    if (this.awayFromThing > 3 || this.span <= 0) this.finish();
  }

  /** Presents what the visitor was brought to: beside it, turned to them, with the hands. */
  private presentThing(dt: number, plan: Extract<Plan, { kind: "present" }>): void {
    const visitor = this.seen;
    const there = visitor !== null && Math.hypot(plan.stand.x - visitor.x, plan.stand.z - visitor.z) < 3;
    this.current = there ? "presenting" : "observing";
    if (there) {
      this.turn(dt, Math.atan2(visitor.x - this.x, visitor.z - this.z));
      this.gaze = this.clock >= this.pointUntil && this.clock % 7 < 4.6 ? this.eyesOf(visitor) : plan.thing;
      if (this.clock >= this.nextGesture) {
        this.gestureQueue = "interact";
        this.nextGesture = this.clock + this.between([3, 5]);
      }
    } else this.gaze = plan.thing;
    this.awayFromThing = there ? 0 : this.awayFromThing + dt;
    this.span -= dt;
    if (this.awayFromThing > 3 || this.span <= 0) this.finish();
  }

  /** Where the eyes go while working: on the work, with a small drift, and a glance at a visitor nearby now and then. */
  private glancing(work: Gaze): Gaze {
    const visitor = this.seen;
    // Receiving, the director looks at whoever comes out of the lifts until the hello is made.
    if (visitor && this.receiving && !this.greetedVisitor && Math.hypot(visitor.x - this.x, visitor.z - this.z) < 8) return this.eyesOf(visitor);
    if (visitor && Math.hypot(visitor.x - this.x, visitor.z - this.z) < MINDING.glance) {
      if (this.clock < this.glanceUntil) return this.eyesOf(visitor);
      if (this.clock >= this.nextGlance) {
        this.glanceUntil = this.clock + this.between([1.2, 2.2]);
        this.nextGlance = this.glanceUntil + this.between([6, 11]);
        return this.eyesOf(visitor);
      }
    }
    if (this.clock >= this.wander.until) {
      this.wander = { x: (this.draw() - 0.5) * 0.5, y: (this.draw() - 0.5) * 0.2, until: this.clock + this.between([1.6, 3.4]) };
    }
    return { x: work.x + this.wander.x, y: work.y + this.wander.y, z: work.z + this.wander.x * 0.5 };
  }

  /** Where somebody's eyes are, seen from here. */
  private eyesOf(visitor: { x: number; y: number; z: number }): Gaze {
    return { x: visitor.x, y: 1.55, z: visitor.z };
  }

  /** Where this person's head is, for a colleague looking at them. */
  headGaze(): Gaze {
    return { x: this.x, y: this.eyes, z: this.z };
  }

  /** Sets out on a plan: a route to it, from wherever they are. @returns false when there is no way */
  private start(plan: Plan, seconds = 0, around: readonly PlanPoint[] = []): boolean {
    this.asked = false;
    const target = plan.kind === "spot" ? approachOf(plan.spot) : plan.kind === "pause" ? null : plan.at;
    let route: PlanPoint[] = [];
    if (target) {
      // At a place with a way in (between a chair and its desk), they step back out by it first.
      const from = this.exitFrom ? this.exitOf(this.exitFrom) : null;
      const start = from ?? { x: this.x, z: this.z };
      const way = this.setup.navigation.route(start, target, around);
      if (!way) return false;
      route = from ? [from, ...way] : way;
      this.exitFrom = null;
    }
    if (this.sitting > 0) {
      // Seated, they get up first: the new plan waits for it (see `rise`).
      this.pendingRise = true;
    }
    this.plan = plan;
    this.route = route;
    this.phase = route.length > 0 ? "going" : "doing";
    this.waited = 0;
    this.span = seconds;
    this.awayFromThing = 0;
    if (plan.kind === "spot") {
      this.left = this.between(plan.spot.dwell);
      this.nextGesture = plan.spot.gestures ? this.clock + this.between(plan.spot.gestures) : Infinity;
    } else this.nextGesture = this.clock + this.between([1.5, 3]);
    return true;
  }

  /** Which way out of a place they take: of its ways out, the one furthest from the visitor. */
  private exitOf(spot: StaffSpot): PlanPoint | null {
    const ways = [spot.via, ...(spot.exits ?? [])].filter((way): way is PlanPoint => way !== undefined);
    const visitor = this.seen;
    if (!visitor || ways.length < 2) return ways[0] ?? null;
    return ways.reduce((best, way) =>
      Math.hypot(way.x - visitor.x, way.z - visitor.z) > Math.hypot(best.x - visitor.x, best.z - visitor.z) ? way : best,
    );
  }

  /** Done with the plan: the next one comes from the routine. */
  private finish(): void {
    const spot = this.plan.kind === "spot" ? this.plan.spot : null;
    if (spot) this.last = spot;
    const afterErrand = this.plan.kind !== "spot" && this.plan.kind !== "pause";
    this.plan = { kind: "pause" };
    this.phase = "doing";
    // After an errand, they go back to their own place; otherwise to the next of the routine.
    const next = afterErrand ? this.homeIfFree() : (this.upcoming ?? this.choose());
    this.upcoming = null;
    if (next && this.start({ kind: "spot", spot: next })) return;
    // Nowhere else to go for now: somebody still at their place stays at it, and carries on.
    const wanted = spot !== null && this.seen !== null && this.inTheWay(spot, this.seen, true);
    if (spot && !wanted && Math.hypot(spot.x - this.x, spot.z - this.z) < 0.3) {
      this.plan = { kind: "spot", spot };
      this.phase = "settling";
      this.left = this.between([6, 10]);
      return;
    }
    this.start({ kind: "pause" }, this.between([2, 4]));
  }

  /** Off a place the visitor came for, with nowhere set aside to step to: elsewhere, or a step back. */
  private makeWay(): void {
    const next = this.choose();
    if (next && this.start({ kind: "spot", spot: next })) return;
    // A couple of steps away from the visitor, wherever there is room for them.
    const visitor = this.seen;
    const away = visitor ? Math.atan2(this.x - visitor.x, this.z - visitor.z) : this.facing + Math.PI;
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const at = { x: this.x + Math.sin(away + turn) * 1.8, z: this.z + Math.cos(away + turn) * 1.8 };
      if (this.setup.navigation.standable(at) && this.start({ kind: "aside", at, from: [] }, 12)) return;
    }
    this.start({ kind: "pause" }, this.between([2, 4]));
  }

  /** Out of a narrow place the visitor wants through: to the nearest refuge that is not past them. @returns false on a floor without any */
  private hurrying = false;
  private giveWay(visitor: PlanPoint): boolean {
    const here = { x: this.x, z: this.z };
    const now = Math.hypot(visitor.x - here.x, visitor.z - here.z);
    const open = (this.setup.refuges ?? [])
      .filter((at) => Math.hypot(at.x - here.x, at.z - here.z) > 0.3 && Math.hypot(at.x - visitor.x, at.z - visitor.z) > 1.3)
      .filter((at) => {
        const way = this.setup.navigation.route(here, at);
        return way !== null && routeDistance([here, ...way], visitor) > now - 0.12;
      })
      .sort((a, b) => Math.hypot(a.x - here.x, a.z - here.z) - Math.hypot(b.x - here.x, b.z - here.z));
    this.hurrying = open.some((at) => this.start({ kind: "aside", at, from: [] }, 6));
    return this.hurrying;
  }

  private homeIfFree(): StaffSpot | null {
    const home = this.setup.home;
    return this.usable(home) ? home : this.choose();
  }

  /** The next place of the routine, by weight, among those free and clear of the visitor. */
  private choose(): StaffSpot | null {
    const options: { spot: StaffSpot; weight: number }[] = [];
    let total = 0;
    for (const spot of this.setup.spots) {
      const weight = spot.who[this.id] ?? 0;
      if (weight <= 0 || spot === this.last || !this.usable(spot)) continue;
      options.push({ spot, weight });
      total += weight;
    }
    if (options.length === 0) return null;
    let pick = this.draw() * total;
    for (const option of options) {
      pick -= option.weight;
      if (pick <= 0) return option.spot;
    }
    return options[options.length - 1]!.spot;
  }

  /** Whether a place can be gone to now: not somebody else's, nowhere near the visitor, with a way to it clear of them. */
  private usable(spot: StaffSpot): boolean {
    if (spot.sits && !this.setup.canSit) return false;
    if (this.setup.taken(spot, this)) return false;
    // Not a place in the picture the visitor is looking at, nor one with its way through it.
    const clear = this.clearOf;
    if (clear) {
      if (clear(spot.x, spot.z)) return false;
      const through = this.setup.navigation.route({ x: this.x, z: this.z }, approachOf(spot));
      if (through && crossesClear([{ x: this.x, z: this.z }, ...through], clear) && !clear(this.x, this.z)) return false;
    }
    const visitor = this.seen;
    if (!visitor) return true;
    const near = Math.hypot(spot.x - visitor.x, spot.z - visitor.z);
    if (near < MINDING.clearOfSpot) return false;
    if (this.inTheWay(spot, visitor) || (near < MINDING.clearOfSpot + 2 && (this.setup.shares.get(spot.id)?.length ?? 0) > 0)) return false;
    const way = this.setup.navigation.route({ x: this.x, z: this.z }, approachOf(spot));
    // Its way keeps clear of the visitor — or, for somebody already near them, no nearer than now.
    const now = Math.hypot(visitor.x - this.x, visitor.z - this.z);
    return way !== null && routeDistance([{ x: this.x, z: this.z }, ...way], visitor) > Math.min(MINDING.clearOfWay, now - 0.15);
  }

  /** Walks the route, one frame; waits for whoever is in the way. @returns true on arrival */
  private walk(dt: number, senses: StaffSenses): boolean {
    if (this.pendingRise) {
      if (!this.rise(dt)) {
        this.pace = 0;
        return false;
      }
      this.pendingRise = false;
    }
    const target = this.route[0];
    if (!target) return true;
    const heading = Math.atan2(target.x - this.x, target.z - this.z);
    // Somebody in the way: wait for them, looking at them; then think again.
    const blocker = this.blocking(heading, senses);
    if (blocker) {
      // Come up against the very colleague they are going to (the place for it is past them):
      // that is having come to them, not somebody in the way to wait for and give up on.
      const plan = this.plan;
      if (plan.kind === "meet" && blocker !== this.seen && Math.hypot(blocker.x - plan.with.x, blocker.z - plan.with.z) < 0.1) {
        this.route = [];
        return true;
      }
      this.pace = 0;
      this.waited += dt;
      this.gaze = { x: blocker.x, y: 1.5, z: blocker.z };
      // In a doorway with the visitor it is not for them to wait: they get out of it, and go on after.
      if (blocker === this.seen && this.waited > PACE.standoff && plan.kind !== "aside" && this.giveWay(blocker)) return false;
      if (this.waited > PACE.patience) this.finish();
      return false;
    }
    this.waited = 0;
    this.gaze = null;
    if (this.step(dt, target, this.asked || (this.hurrying && this.plan.kind === "aside") ? PACE.brisk : PACE.walk)) this.route.shift();
    return this.route.length === 0;
  }

  /** The visitor or a colleague, close in front (or very close anywhere): who to wait for. */
  private blocking(heading: number, senses: StaffSenses): PlanPoint | null {
    const ahead = { x: Math.sin(heading), z: Math.cos(heading) };
    const check = (p: PlanPoint, front: number, around: number) => {
      const dx = p.x - this.x;
      const dz = p.z - this.z;
      const far = Math.hypot(dx, dz);
      if (far < around) return true;
      return far < front && (dx * ahead.x + dz * ahead.z) / Math.max(far, 1e-6) > 0.45;
    };
    // Going out of their way, or to them, only a visitor right in front stops the walk.
    const errand = this.asked || this.plan.kind === "aside" || this.plan.kind === "assist" || this.plan.kind === "present";
    if (this.seen && check(this.seen, errand ? 0.9 : MINDING.yieldAhead, errand ? 0.6 : MINDING.yieldAround)) return this.seen;
    // A specialist makes way for the director; the director waits only for somebody right in front.
    // On an errand, so does the specialist: a colleague standing at the railing a step off the
    // way is not in it (Iara, sent to present the gallery, waited for Leon at the west railing
    // until she gave the errand up — 20 Dec 2026).
    for (const other of senses.others) if (check(other, this.rank === "specialist" && !errand ? 1.4 : 0.9, errand ? 0.6 : 0.7)) return other;
    return null;
  }

  /** A step towards a point, turning to face the way. @returns true when there */
  private step(dt: number, target: PlanPoint, speed: number): boolean {
    const dx = target.x - this.x;
    const dz = target.z - this.z;
    const far = Math.hypot(dx, dz);
    // With their back to where they go, they turn first and set off as they come round: a body
    // that keeps its pace while it turns walks sideways, and backwards when it turns right about.
    const off = far > 0.05 ? Math.abs(shortestAngle(this.facing, Math.atan2(dx, dz))) : 0;
    const willing = Math.min(1, Math.max(0, (TURN_FIRST.still - off) / (TURN_FIRST.still - TURN_FIRST.free)));
    const stride = speed * willing * dt;
    if (far <= stride) {
      this.x = target.x;
      this.z = target.z;
      this.pace = far / Math.max(dt, 1e-6);
      return true;
    }
    this.x += (dx / far) * stride;
    this.z += (dz / far) * stride;
    this.pace = speed * willing;
    if (far > 0.05) this.turn(dt, Math.atan2(dx, dz));
    return false;
  }

  /** At the end of a route: into the place, or there. */
  private arrive(): void {
    this.pace = 0;
    const plan = this.plan;
    if (plan.kind === "spot") {
      this.phase = plan.spot.via ? "entering" : "settling";
      this.exitFrom = plan.spot.via ? plan.spot : null;
      return;
    }
    this.phase = "doing";
  }

  /** Gets up from a seat, one frame. @returns true when standing */
  private rise(dt: number): boolean {
    this.sitting = Math.max(0, this.sitting - dt / PACE.sit);
    return this.sitting === 0;
  }

  /** Turns the body towards a heading, one frame. @returns true when squared up to it */
  private turn(dt: number, heading: number): boolean {
    const off = shortestAngle(this.facing, heading);
    // A chair is turned by whoever is in it, slower than a body on its feet.
    this.facing += off * (1 - Math.exp(-(this.swivel ? PACE.swivel : PACE.turn) * dt));
    const chair = this.swivel;
    if (chair) {
      const spot = this.plan.kind === "spot" ? this.plan.spot : null;
      const back = Math.hypot((spot?.x ?? this.x) - chair.x, (spot?.z ?? this.z) - chair.z);
      this.x = chair.x + Math.sin(this.facing) * back;
      this.z = chair.z + Math.cos(this.facing) * back;
    }
    return Math.abs(shortestAngle(this.facing, heading)) < PACE.square;
  }

  /** The chair they are down in, if it is one that turns. */
  private get swivel(): PlanPoint | null {
    return this.sitting === 1 && this.plan.kind === "spot" && this.phase === "doing" ? (this.plan.spot.swivel ?? null) : null;
  }

  /** Which way they face at work in a chair that turns: from the chair, not from where the turn has taken their feet. */
  private seatedFacing(spot: StaffSpot): number {
    const from = spot.swivel ?? spot;
    return Math.atan2(spot.faces.x - from.x, spot.faces.z - from.z);
  }

  /** A time between two (seconds), drawn. */
  private between([low, high]: readonly [number, number]): number {
    return low + (high - low) * this.draw();
  }
}

/**
 * Turning before walking (radians off the way to go): within `free` of it they walk at their
 * pace; from `still` on they stand and turn; between the two they set off slowly.
 */
const TURN_FIRST = { free: 0.7, still: 1.7 } as const;

/** The heading from a point to another (0 is +z). */
export function headingTo(from: PlanPoint, to: PlanPoint): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}
