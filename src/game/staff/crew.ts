import { crewOf, type GuideFloor, type StaffId, type StaffMember } from "@/data/characters";
import { floorColliders } from "@/game/physics/colliders";
import { floorById } from "@/game/world/places";
import { StaffBrain, type Gaze } from "./brain";
import { FloorNavigation, type PlanBox, type PlanPoint } from "./navigation";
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

/** The open ground of a floor: worked out once, the first time somebody walks it. */
export function navigationOf(floor: GuideFloor): FloorNavigation {
  let found = NAVIGATIONS.get(floor);
  if (!found) {
    const routine = routineOf(floor);
    const obstacles = obstaclesOf(floor);
    const points: PlanPoint[] = [...routine.waypoints];
    for (const spot of routine.spots) {
      points.push(approachOf(spot));
      if (spot.meet) points.push(spot.meet);
      for (const aside of spot.asides ?? []) points.push(aside);
      for (const exit of spot.exits ?? []) points.push(exit);
    }
    found = { navigation: new FloorNavigation(obstacles, points), obstacles };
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
   * has a panel open with; `busy`, whether the visitor has something else open.
   */
  update(delta: number, visitor: { x: number; y: number; z: number } | null, talkingWith: StaffId | null, busy: boolean): void {
    this.clock += delta;
    this.keepMeeting(visitor);
    for (const brain of this.brains) {
      const others = this.brains.filter((other) => other !== brain).map((other) => other.where);
      brain.tick(delta, { visitor, talking: talkingWith === brain.id, busy: busy || (talkingWith !== null && talkingWith !== brain.id), others });
    }
  }

  /** The specialist calls the director over to the visitor, who stands at `visitor`. */
  summon(id: StaffId, visitor: PlanPoint): boolean {
    const brain = this.brainOf(id);
    if (!brain) return false;
    this.endMeeting();
    return brain.summon(visitor);
  }

  /** Somebody presents what the visitor was taken to: they stand at `stand`, in front of `thing`. */
  present(id: StaffId, stand: PlanPoint, thing: Gaze): boolean {
    const brain = this.brainOf(id);
    if (!brain) return false;
    this.endMeeting();
    return brain.present(stand, thing);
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
      if (over || interrupted) this.endMeeting();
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
      const host = kind === "report" ? director : specialist;
      const guest = kind === "report" ? specialist : director;
      const at = host.spot?.meet;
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
