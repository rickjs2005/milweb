import { GENESIS } from "./plan";

/**
 * The door of Project Genesis (Rick's brief of 20 Dec 2026, "Acesso ao Genesis 07"): two graphite
 * leaves that part for whoever asks at the reader, and close again behind them. One door, one
 * logic: what the scene draws, what the physics stops bodies with and what the interface says all
 * read it from here.
 *
 * It is narrative, not a lock: anybody may go in, nothing is asked of them but the gesture (the key,
 * a tap on "Enter Genesis"). From inside it opens as one comes near it — nobody repeats the gesture
 * to leave — and for the floor's people whenever one of them is on the way through. It does not close
 * while anybody, or the camera, is in its way or by it: it waits for two seconds with nobody there,
 * and if somebody comes while it is closing it opens again from where it had got to.
 */

export type DoorState = "closed" | "releasing" | "opening" | "open" | "closing";

/** How long each part of it takes (seconds), and with reduced motion. */
export const DOOR_TIMES = {
  /** The reader says "access granted" and the latch clicks, before the leaves move. */
  release: 0.25,
  /** The leaves part, or meet. */
  travel: 1.1,
  /** Nobody in the way, nor by it, for this long: then it closes. */
  linger: 2,
  calm: { release: 0.1, travel: 0.35 },
} as const;

/** What is in the door's way or near it this frame (DoorSensors in the scene works it out). */
export interface DoorSenses {
  /** The visitor stands in the sweep of the leaves or on the sill. */
  readonly sill: boolean;
  /** The visitor is near it on the hall's side / on the passage's side. */
  readonly outside: boolean;
  readonly inside: boolean;
  /** One of the floor's people is in the way, or on the way through it. */
  readonly agent: boolean;
  /** The camera is in the sweep of the leaves. */
  readonly camera: boolean;
}

export const NOBODY: DoorSenses = { sill: false, outside: false, inside: false, agent: false, camera: false };

/** What happened this frame that something else answers (a sound, the reader's message). */
export type DoorEvent = "granted" | "opening" | "closing" | "shut" | null;

export class GenesisDoor {
  state: DoorState = "closed";
  /** How far open it is, 0 to 1 (before easing). */
  progress = 0;
  /** How long the current state has lasted, and how long nobody has been there. */
  private time = 0;
  private free = 0;
  private asked = false;

  constructor(private calm = false) {}

  /** Reduced motion: the same steps, shorter, and the leaves still where the physics has them. */
  setCalm(calm: boolean): void {
    this.calm = calm;
  }

  /**
   * The visitor asked to go in (the key, or a tap on the prompt). Once: asked again while it is
   * already letting them in, nothing more happens — the reader does not fire twice.
   * @returns whether this was taken as a request
   */
  request(): boolean {
    if (this.state !== "closed" && this.state !== "closing") return false;
    if (this.asked) return false;
    this.asked = true;
    return true;
  }

  /** Whether anybody is in its way or by it now (the occupancy the brief asks to be told apart from the state). */
  occupied(senses: DoorSenses): boolean {
    return senses.sill || senses.outside || senses.inside || senses.agent || senses.camera;
  }

  /** How far apart the leaves are, 0 to 1, eased: they start and stop gently. */
  get open(): number {
    const t = Math.min(1, Math.max(0, this.progress));
    return t * t * (3 - 2 * t);
  }

  /** The free width between the leaves, in metres. */
  get width(): number {
    return (GENESIS.door.x1 - GENESIS.door.x0) * this.open;
  }

  /** One frame. @returns what happened, if anything worth a sound or a word. */
  update(delta: number, senses: DoorSenses): DoorEvent {
    const times = this.calm ? { ...DOOR_TIMES, ...DOOR_TIMES.calm } : DOOR_TIMES;
    const dt = Math.max(0, Math.min(delta, 0.1));
    this.time += dt;
    const occupied = this.occupied(senses);
    // From inside, and for the floor's people, it opens by itself; from the hall it is asked for
    // (standing at it from the hall's side is not asking).
    const comes = senses.inside || senses.agent;
    const asked = this.asked;
    this.asked = false;
    switch (this.state) {
      case "closed":
        if (asked) return this.go("releasing", "granted");
        if (comes) return this.go("opening", "opening");
        return null;
      case "releasing":
        if (this.time >= times.release) return this.go("opening", "opening");
        return null;
      case "opening":
        this.progress = Math.min(1, this.progress + dt / times.travel);
        if (this.progress >= 1) {
          this.free = 0;
          return this.go("open", null);
        }
        return null;
      case "open":
        this.free = occupied ? 0 : this.free + dt;
        if (this.free >= times.linger) return this.go("closing", "closing");
        return null;
      case "closing":
        // Somebody came, or asked: it opens again from where it is — the reader says so if it was asked.
        if (occupied || asked) return this.go("opening", asked ? "granted" : "opening");
        this.progress = Math.max(0, this.progress - dt / times.travel);
        if (this.progress <= 0) return this.go("closed", "shut");
        return null;
    }
  }

  private go(state: DoorState, event: DoorEvent): DoorEvent {
    this.state = state;
    this.time = 0;
    return event;
  }
}

/**
 * Where each of the four sections of the leaves stands along x for a given opening (0 to 1, eased),
 * and on which of the two tracks (z). Each leaf is two sections that telescope: the wall beside the
 * door is 0.6 m on the west (the workshop's end is right behind it) — not enough for a whole leaf —
 * so the inner section runs twice as far as the outer one and both end side by side in the pocket.
 */
export function doorSections(open: number): { x: number; z: number; width: number }[] {
  const { x0, x1 } = GENESIS.door;
  const quarter = (x1 - x0) / 4;
  const front = GENESIS.z1 - 0.2;
  const back = GENESIS.z1 - 0.29;
  return [
    { x: x0 + quarter * 0.5 - quarter * open, z: front, width: quarter },
    { x: x0 + quarter * 1.5 - 2 * quarter * open, z: back, width: quarter },
    { x: x0 + quarter * 2.5 + 2 * quarter * open, z: back, width: quarter },
    { x: x0 + quarter * 3.5 + quarter * open, z: front, width: quarter },
  ];
}

/** How thick a section is, and how far its top stops under the door's head. */
export const SECTION = { thickness: 0.05, gap: 0.04 } as const;

/** Where the door is sensed from, on the plan: the sill (the leaves' sweep), the hall's side and the passage's. */
export const DOOR_ZONES = {
  sill: { x0: GENESIS.door.x0 - 0.1, x1: GENESIS.door.x1 + 0.1, z0: GENESIS.z1 - GENESIS.face - 0.1, z1: GENESIS.z1 + 0.25 },
  outside: { x0: GENESIS.door.x0 - 0.4, x1: GENESIS.door.x1 + 0.4, z0: GENESIS.z1 + 0.25, z1: GENESIS.z1 + 2.3 },
  inside: { x0: GENESIS.entry.x0, x1: GENESIS.entry.x1, z0: GENESIS.z1 - GENESIS.face - 1.9, z1: GENESIS.z1 - GENESIS.face - 0.1 },
} as const;

/** Whether a point of the plan is in one of those zones. */
export function inZone(zone: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number, margin = 0): boolean {
  return x >= zone.x0 - margin && x <= zone.x1 + margin && z >= zone.z0 - margin && z <= zone.z1 + margin;
}

/**
 * The door as the rest of the building reads it, written every frame by the Lab (LabCavern): the
 * physics puts the four sections' bodies where `sections` says (play/PlayWorld), the HUD publishes
 * the state and the occupancy for tests and tools. Shared like the hole's link: no React.
 */
export const genesisLink = {
  state: "closed" as DoorState,
  occupied: false,
  /** How many times the reader has granted access since the page opened (it never fires twice for one asking). */
  grants: 0,
  /** Where the four sections stand on the plan (x, z) — shut until the Lab says otherwise. */
  sections: doorSections(0),
};

/** Somebody of the floor, as the door senses them: where they are, and whether they are on their way into the passage. */
export interface DoorAgent {
  readonly x: number;
  readonly z: number;
  readonly bound: boolean;
}

/**
 * What the door senses this frame: the visitor (their feet, or null off the floor), the camera
 * (plan x, height over the floor, plan z, or null) and the floor's people. Somebody of the floor
 * counts on the sill, or near the door on their way in or out of the passage — not walking by.
 */
export function senseDoor(visitor: { x: number; z: number } | null, camera: { x: number; y: number; z: number } | null, agents: readonly DoorAgent[]): DoorSenses {
  const middle = { x: (GENESIS.door.x0 + GENESIS.door.x1) / 2, z: GENESIS.z1 - GENESIS.face / 2 };
  const agent = agents.some((one) => {
    if (inZone(DOOR_ZONES.sill, one.x, one.z, 0.3)) return true;
    const near = Math.hypot(one.x - middle.x, one.z - middle.z) < 3.2;
    const within = one.z < GENESIS.z1 && one.x > GENESIS.x0 && one.x < GENESIS.x1;
    return near && (one.bound || within);
  });
  return {
    sill: visitor !== null && inZone(DOOR_ZONES.sill, visitor.x, visitor.z),
    outside: visitor !== null && inZone(DOOR_ZONES.outside, visitor.x, visitor.z),
    inside: visitor !== null && inZone(DOOR_ZONES.inside, visitor.x, visitor.z),
    agent,
    camera: camera !== null && (inSweep(camera) || (visitor !== null && seenThrough(visitor, camera))),
  };
}

/** The camera in the leaves' sweep: shutting would pass through it. */
function inSweep(camera: { x: number; y: number; z: number }): boolean {
  return camera.y < GENESIS.door.height + 0.4 && inZone(DOOR_ZONES.sill, camera.x, camera.z, 0.35);
}

/**
 * The visitor seen through the doorway: the line from the camera to them (at the follow camera's
 * pivot, 1.45 m up) crosses the leaves' track inside the opening, under its head. Shutting then would
 * close between the two; the camera would be pulled through the leaves, cross the sill, and the door
 * would open again — over and over. It waits instead, until the visitor turns or goes on and the camera
 * comes round to their side.
 */
function seenThrough(visitor: { x: number; z: number }, camera: { x: number; y: number; z: number }): boolean {
  const track = GENESIS.z1 - 0.245;
  if ((visitor.z - track) * (camera.z - track) >= 0) return false;
  const t = (track - visitor.z) / (camera.z - visitor.z);
  const x = visitor.x + (camera.x - visitor.x) * t;
  const y = 1.45 + (camera.y - 1.45) * t;
  return x > GENESIS.door.x0 + 0.05 && x < GENESIS.door.x1 - 0.05 && y < GENESIS.door.height;
}
