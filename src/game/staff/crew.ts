import { crewOf, type GuideFloor, type StaffId, type StaffMember } from "@/data/characters";
import { floorColliders } from "@/game/physics/colliders";
import { ARMS, armBase, PIT } from "@/game/world/floors/lab/plan";
import { studioBoxes } from "@/game/world/floors/studio/plan";
import { floorById } from "@/game/world/places";
import { StaffBrain, type ClearOf, type Gaze } from "./brain";
import { FloorNavigation, type PlanBox, type PlanDisc, type PlanPoint } from "./navigation";
import { approachOf, routineOf, sharesOf, type StaffSpot } from "./routines";

/**
 * The people of one floor together (16 Dec 2026): the director and the specialist, each with a
 * mind of their own (brain.ts), and what happens between them — which this keeps.
 *
 *   places     two people are never sent to one place
 *   meetings   now and then the specialist goes to report to the director, or the director goes
 *              over to look at the specialist's work: one at a time, only when both are free and
 *              the visitor is not about them, and never across floors — the hierarchy is seen,
 *              not only written on the plates
 *   errands    what the visitor asks of them: the specialist calling the director over, the
 *              director presenting what the visitor was taken to
 *
 * It lives as long as the floor is on stage: the routine starts when the visitor arrives, as the
 * building only has the floor the visitor is on.
 */

/** Who has greeted the visitor already, this visit to the building: nobody waves twice. */
const GREETED = new Set<StaffId>();

/** Forgets who has greeted the visitor (tests; a new visit to the building starts with a page load). */
export function forgetGreetings(): void {
  GREETED.clear();
}

/** How often colleagues get together (seconds between the end of one meeting and the next). */
export const MEETINGS = { first: [28, 45], between: [40, 75], length: [8, 13] } as const;

const NAVIGATIONS = new Map<GuideFloor, { navigation: FloorNavigation; obstacles: readonly PlanBox[] }>();

const OBSTACLES = new Map<GuideFloor, readonly PlanBox[]>();

/** What a body walks round on a floor, on its plan: everything that stands on it from ankle to head. */
export function obstaclesOf(floor: GuideFloor): readonly PlanBox[] {
  const kept = OBSTACLES.get(floor);
  if (kept) return kept;
  const y = floorById(floor).y;
  const found = floorColliders()
    .filter((box) => box.id.startsWith(`${floor}-`) && box.kind !== "bounds")
    .filter((box) => box.center[1] - box.halfExtents[1] < y + 1.8 && box.center[1] + box.halfExtents[1] > y + 0.1)
    .map((box) => ({
      x0: box.center[0] - box.halfExtents[0],
      x1: box.center[0] + box.halfExtents[0],
      z0: box.center[2] - box.halfExtents[2],
      z1: box.center[2] + box.halfExtents[2],
    }));
  OBSTACLES.set(floor, found);
  return found;
}

/**
 * The round ground of a floor nobody walks, on its plan: the Lab's pit, to its railing (19 Dec
 * 2026). It stops the visitor as an edge of the grounds — "bounds" colliders, so that the camera
 * may lean over the railing — and `obstaclesOf` leaves every such edge out, as the camera needs.
 * To the people of the floor the pit was open floor, and the straight line across it the shortest
 * way: Rick saw Iara walk over it in the air. Their map has it now, as the circle it is.
 */
export function holesOf(floor: GuideFloor): readonly PlanDisc[] {
  // The set of the media floor's studio: its tripod, its stands and its stool stop only bodies.
  if (floorById(floor).studio) {
    return studioBoxes()
      .filter((item) => item.kind === "bounds")
      .map((item) => ({ x: (item.x0 + item.x1) / 2, z: (item.z0 + item.z1) / 2, radius: (item.x1 - item.x0) / 2 }));
  }
  if (!floorById(floor).cavern) return [];
  // The two arms' bases stand on the floor outside the railing (20 Dec 2026): round things a body
  // walks round, like the pit — behind them, never over their flanges.
  const bases = [ARMS.placer, ARMS.checker].map((arm) => ({ ...armBase(arm.angle), radius: ARMS.foot }));
  return [{ x: PIT.x, z: PIT.z, radius: PIT.rim }, ...bases];
}

/**
 * Where a colleague coming from `from` stands with whoever is at `spot`: of the place's sides for
 * it, the nearer one — the side they arrive on, so that nobody has to walk past the one they came to.
 */
export function meetingPlace(spot: StaffSpot | null, from: PlanPoint): PlanPoint | null {
  const sides = [spot?.meet, spot?.meetAlso].filter((side): side is PlanPoint => side !== undefined);
  if (sides.length === 0) return null;
  const far = (side: PlanPoint) => Math.hypot(side.x - from.x, side.z - from.z);
  return sides.reduce((best, side) => (far(side) < far(best) ? side : best));
}

/** The open ground of a floor: worked out once, the first time somebody walks it. */
export function navigationOf(floor: GuideFloor): FloorNavigation {
  let found = NAVIGATIONS.get(floor);
  if (!found) {
    const routine = routineOf(floor);
    const obstacles = obstaclesOf(floor);
    const points: PlanPoint[] = [...routine.waypoints, ...(routine.refuges ?? [])];
    for (const spot of routine.spots) {
      points.push(approachOf(spot));
      if (spot.meet) points.push(spot.meet);
      if (spot.meetAlso) points.push(spot.meetAlso);
      for (const aside of spot.asides ?? []) points.push(aside);
      for (const exit of spot.exits ?? []) points.push(exit);
    }
    found = { navigation: new FloorNavigation(obstacles, points, holesOf(floor)), obstacles };
    NAVIGATIONS.set(floor, found);
  }
  return found.navigation;
}

export interface CrewSetup {
  /** Whether each one's skeleton can sit (the view finds out). */
  readonly canSit: (id: StaffId) => boolean;
  readonly seed?: number;
}

export class Crew {
  readonly members: readonly StaffMember[];
  readonly brains: readonly StaffBrain[];
  private clock = 0;
  private nextMeeting: number;
  private meeting: { guest: StaffBrain; host: StaffBrain } | null = null;
  private lastMeeting: "report" | "review" = "review";
  private onGreet: (id: StaffId) => void = () => {};
  private readonly draw: () => number;

  constructor(
    readonly floor: GuideFloor,
    setup: CrewSetup,
  ) {
    const routine = routineOf(floor);
    const navigation = navigationOf(floor);
    const shares = new Map<string, readonly PlanPoint[]>(routine.spots.map((spot) => [spot.id, sharesOf(floor, spot)]));
    const seed = setup.seed ?? Math.floor(Math.random() * 2 ** 31);
    this.members = crewOf(floor);
    this.brains = this.members.map((member, index) => {
      const id = member.definition.id;
      const homeId = routine.homes[id];
      const home = routine.spots.find((spot) => spot.id === homeId);
      if (!home) throw new Error(`${member.definition.name} has no place on the ${floor} floor.`);
      const brain = new StaffBrain({
        id,
        rank: member.rank,
        height: member.definition.height,
        spots: routine.spots,
        home,
        navigation,
        shares,
        canSit: setup.canSit(id),
        refuges: routine.refuges,
        seed: seed + index * 7919,
        greeted: GREETED.has(id),
        taken: (spot, by) => this.taken(spot, by),
      });
      brain.listen(() => {
        GREETED.add(id);
        this.onGreet(id);
      });
      return brain;
    });
    let state = (seed ^ 0x5bd1e995) >>> 0;
    this.draw = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    this.nextMeeting = this.between(MEETINGS.first);
  }

  /** Registers who hears that somebody has just greeted the visitor (one listener). */
  /**
   * A part of the floor the visitor is looking at through a camera that stands back from it
   * (StaffSenses.clear): set by whoever puts the camera there, null again when it is over.
   */
  private clear: ClearOf | null = null;
  /** Nobody sets out to a colleague for now: the visitor is in the middle of something they are part of, or on the way between them. */
  private hushed = false;

  /** Sets, or with null lifts, the part of the floor that is kept clear of people (see `clear`). */
  keepClear(clear: ClearOf | null): void {
    this.clear = clear;
  }

  /** Keeps colleagues from getting together, or, with false, lets them again; one on the way to the other goes back. */
  hush(hushed: boolean): void {
    if (this.hushed === hushed) return;
    this.hushed = hushed;
    if (hushed) this.endMeeting();
  }

  listen(onGreet: (id: StaffId) => void): void {
    this.onGreet = onGreet;
  }

  /** The director of the floor. */
  get director(): StaffBrain {
    return this.brains[0]!;
  }

  /** The specialist of the floor. */
  get specialist(): StaffBrain {
    return this.brains[1]!;
  }

  brainOf(id: StaffId): StaffBrain | null {
    return this.brains.find((brain) => brain.id === id) ?? null;
  }

  /** The colleagues who are together right now, if any: tests and tools read it. */
  get together(): { guest: StaffId; host: StaffId } | null {
    return this.meeting ? { guest: this.meeting.guest.id, host: this.meeting.host.id } : null;
  }

  /**
   * One frame. `visitor` is where the visitor's feet are, or null; `talkingWith`, who the visitor
   * has a panel open with; `busy`, whether the visitor has something else open; `from`, where whoever is
   * talked with is to take the visitor to be, when they were called from across the room.
   */
  update(delta: number, visitor: { x: number; y: number; z: number } | null, talkingWith: StaffId | null, busy: boolean, from: PlanPoint | null = null): void {
    this.clock += delta;
    this.keepMeeting(visitor);
    for (const brain of this.brains) {
      const others = this.brains.filter((other) => other !== brain).map((other) => other.where);
      const seen = from && visitor && talkingWith === brain.id ? { x: from.x, y: visitor.y, z: from.z } : visitor;
      brain.tick(delta, { visitor: seen, talking: talkingWith === brain.id, busy: busy || (talkingWith !== null && talkingWith !== brain.id), others, clear: this.clear });
    }
  }

  /** The specialist calls the director over to the visitor, who stands at `visitor`. */
  summon(id: StaffId, visitor: PlanPoint): boolean {
    const brain = this.brainOf(id);
    if (!brain) return false;
    this.endMeeting();
    return brain.summon(visitor);
  }

  /**
   * Somebody presents what the visitor was taken to: they stand at `stand`, in front of `thing`.
   * `beside`, where to stand for a thing looked at from far back, is theirs only where no
   * colleague stands or presents from; and nobody goes to it through the picture kept clear.
   */
  present(id: StaffId, stand: PlanPoint, thing: Gaze, beside?: readonly PlanPoint[]): boolean {
    const brain = this.brainOf(id);
    if (!brain) return false;
    const free = beside?.filter((at) =>
      this.brains.every((other) => {
        if (other === brain) return true;
        const theirs = other.presentingAt;
        return Math.hypot(other.where.x - at.x, other.where.z - at.z) > 0.7 && (!theirs || Math.hypot(theirs.x - at.x, theirs.z - at.z) > 0.7);
      }),
    );
    if (free && free.length === 0) return false;
    const standing = this.brains.filter((other) => other !== brain && other.speed === 0).map((other) => other.where);
    if (!brain.present(stand, thing, free, this.clear, standing)) return false;
    this.endMeeting();
    return true;
  }

  /** Whoever presents shows the thing again: it has changed. */
  indicate(): void {
    for (const brain of this.brains) brain.indicate();
  }

  /** Who presents now, or is on the way to. */
  get presenter(): StaffBrain | null {
    return this.brains.find((brain) => brain.presentingAt !== null) ?? null;
  }

  /** Whether a place is somebody else's: they are at it, going to it, or standing on it. */
  private taken(spot: StaffSpot, by: StaffBrain): boolean {
    return this.brains.some((brain) => {
      if (brain === by) return false;
      if (brain.spot === spot) return true;
      const at = brain.where;
      return Math.hypot(at.x - spot.x, at.z - spot.z) < 1.2;
    });
  }

  /** Starts a meeting when one is due and both are free; ends one that is over or interrupted. */
  private keepMeeting(visitor: PlanPoint | null): void {
    const meeting = this.meeting;
    if (meeting) {
      const over = meeting.guest.meeting !== meeting.host;
      const interrupted = meeting.guest.engaged || meeting.host.engaged;
      // A picture kept clear of people (the gallery looked at, a black hole being made): whoever
      // was on the way to a colleague lets it go — the way is as likely through it as not.
      const across = this.clear !== null && meeting.guest.state === "walking";
      if (over || interrupted || across) this.endMeeting();
      return;
    }
    // And nobody sets out to one while it is kept (20 Dec 2026: Iara, done presenting the gallery,
    // walked along its bench to meet Leon at the railing, across what the visitor was looking at).
    if (this.clear || this.hushed) {
      this.nextMeeting = Math.max(this.nextMeeting, this.clock + 4);
      return;
    }
    if (this.clock < this.nextMeeting) return;
    const { director, specialist } = this;
    const clear = (p: PlanPoint) => !visitor || Math.hypot(p.x - visitor.x, p.z - visitor.z) > 5;
    if (!director.free || !specialist.free || !clear(director.where) || !clear(specialist.where)) {
      this.nextMeeting = this.clock + 4;
      return;
    }
    const kinds = this.lastMeeting === "review" ? (["report", "review"] as const) : (["review", "report"] as const);
    for (const kind of kinds) {
      // A director at a desk of their own (the studio's) is reported to: they do not leave it to look over a colleague's work.
      if (kind === "review" && director.spot?.swivel) continue;
      const host = kind === "report" ? director : specialist;
      const guest = kind === "report" ? specialist : director;
      const at = meetingPlace(host.spot, guest.where);
      if (!at || !clear(at)) continue;
      if (guest.visit(host, at, kind, this.between(MEETINGS.length))) {
        host.receive(guest);
        this.meeting = { guest, host };
        this.lastMeeting = kind;
        return;
      }
    }
    this.nextMeeting = this.clock + 10;
  }

  private endMeeting(): void {
    const meeting = this.meeting;
    if (!meeting) return;
    meeting.host.receive(null);
    if (meeting.guest.meeting === meeting.host) meeting.guest.release();
    this.meeting = null;
    this.nextMeeting = this.clock + this.between(MEETINGS.between);
  }

  private between([low, high]: readonly [number, number]): number {
    return low + (high - low) * this.draw();
  }
}
