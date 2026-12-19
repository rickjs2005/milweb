import { Group, MathUtils } from "three";
import { RECEPTIONIST } from "@/data/characters";
import type { CharacterModel } from "@/game/characters/assets";
import { CharacterAvatar, HEAD_REACH } from "@/game/characters/CharacterAvatar";
import type { CharacterModelId } from "@/game/characters/contract";
import { shortestAngle } from "@/game/player/motor";
import { EYE_HEIGHT, HQ, type Vec3 } from "@/game/world/layout";

/** Where the receptionist stands: behind the desk, facing the doors (a heading of 0 is +z). */
export const GREETER_SPOT: Vec3 = [0, HQ.podium.height, HQ.reception.desk.backZ - 0.8];

/**
 * How the receptionist notices somebody, in metres from where she stands.
 *   notice   from here in she looks at them; her attention grows as they come closer
 *   attend   and from here in it is whole: the lobby from the doors to the lifts
 *   greet    crossing this, coming in, she waves and says hello — once
 *   forget   having gone further than this, they are greeted again when they come back: it is
 *            further than any corner of the lobby, so a walk to the lifts is the same visit
 */
export const GREETING = { notice: 20, attend: 12, greet: 8.5, forget: 21 } as const;

/** The distances somebody who receives visitors notices them at: the receptionist's, or another host's. */
export type Noticing = Readonly<Record<keyof typeof GREETING, number>>;

/** Of the way round to a visitor, the part her shoulders take; her neck and head take the rest. */
const BODY_SHARE = 0.3;
const BODY_RATE = 4;

export interface Regard {
  /** How far round from straight ahead the visitor is (radians; to her left is positive). */
  readonly yaw: number;
  /** How far down from level her eyes have to go to meet theirs (up is negative). */
  readonly pitch: number;
  /** 0 when they are too far to notice, 1 when they have her whole attention. */
  readonly attention: number;
  /** Metres between them, on the floor. */
  readonly distance: number;
}

/**
 * Where a visitor standing at `feet` is, for somebody standing at `spot` and facing `heading`:
 * the angles her eyes turn through to meet theirs, and how much she minds.
 */
export function regard(
  spot: Vec3,
  heading: number,
  feet: { x: number; y: number; z: number },
  eyes = EYE_HEIGHT,
  noticing: Noticing = GREETING,
): Regard {
  const dx = feet.x - spot[0];
  const dz = feet.z - spot[2];
  const distance = Math.hypot(dx, dz);
  // Eye to eye: both stand about as tall, so it is the floors under them that differ.
  const rise = feet.y - spot[1];
  return {
    yaw: distance < 1e-3 ? 0 : shortestAngle(heading, Math.atan2(dx, dz)),
    pitch: -Math.atan2(rise, Math.max(distance, eyes * 0.5)),
    attention: 1 - MathUtils.smoothstep(distance, noticing.attend, noticing.notice),
    distance,
  };
}

/**
 * Decides when a greeting is due. Somebody who comes within `greet` is greeted once; they are
 * greeted again only after having gone beyond `forget`, or away altogether.
 */
export class Welcome {
  private due = true;

  /** Whether the greeting is still to be made. */
  get owed(): boolean {
    return this.due;
  }

  constructor(private readonly noticing: Noticing = GREETING) {}

  /** @returns true on the step the greeting is to be made */
  step(distance: number | null): boolean {
    if (distance === null || distance > this.noticing.forget) {
      this.due = true;
      return false;
    }
    if (!this.due || distance > this.noticing.greet) return false;
    this.due = false;
    return true;
  }
}

/**
 * The person behind the reception desk: Stephany Bernardi, always. She stands at her post and works: she
 * watches the doors for a while, then turns to one of the two screens on the desk and works at
 * it, the hand on the keys now and then, then watches the doors again (16 Dec 2026: a reception
 * that works when nobody comes, not one that waits). Somebody who comes in has her eyes, more the
 * nearer they are, her head and a little of her shoulders turning to them; she waves once when
 * they are close enough to be spoken to, and the interface says her hello (`onGreet`). A visitor
 * walking about the far end of the lobby gets a glance now and then, not a stare; one who comes
 * back to the desk has her attention again. At the desk it speaks for her (the reception panel).
 * No library, no pathfinding: a colleague who notices you.
 */
export class Greeter {
  readonly root = new Group();
  private readonly avatar: CharacterAvatar;
  private readonly welcome = new Welcome();
  private heading = 0;
  private onGreet: () => void = () => {};
  private clock = 0;
  /** What she is about: the doors, or a screen (which: -1 the one on her right, 1 on her left). */
  private task: { kind: "doors" | "screen"; side: 1 | -1; until: number } = { kind: "doors", side: 1, until: RECEPTION_WORK.doors[0] };
  private nextKeys = 0;
  /** Her eyes on whoever came in: until when (seconds of her clock). */
  private eyesUntil = 0;
  private nextGlance = 0;

  constructor(models: Readonly<Record<CharacterModelId, CharacterModel>>) {
    this.root.name = "Greeter";
    this.root.position.set(...GREETER_SPOT);
    this.avatar = new CharacterAvatar(models[RECEPTIONIST.model], RECEPTIONIST);
    this.avatar.setHeading(0);
    this.avatar.setState("idle", true);
    this.root.add(this.avatar.root);
  }

  /** Registers who hears that she has just greeted the visitor (one listener). */
  listen(onGreet: () => void): void {
    this.onGreet = onGreet;
  }

  /** The gesture she is making, or null: tests and tools read it. */
  get gesturing(): string | null {
    return this.avatar.gesturing;
  }

  /** Where her head is turned, on its way to the visitor. */
  get looking(): { yaw: number; pitch: number } {
    return this.avatar.lookNow;
  }

  /** What she is doing: watching the doors, at a screen, or minding the visitor (tests and tools read it). */
  get doing(): "doors" | "screen" | "visitor" {
    return this.minding ? "visitor" : this.task.kind;
  }

  private minding = false;

  /**
   * One frame. `visitor` is where the visitor's feet are, or null when there is nobody for her
   * to notice (the tour, a floor upstairs, the selection).
   */
  update(delta: number, visitor: { x: number; y: number; z: number } | null): void {
    this.clock += delta;
    const seen = visitor ? regard(GREETER_SPOT, 0, visitor) : null;
    const attention = seen?.attention ?? 0;

    // Whoever comes in has her eyes until a moment after her hello; whoever comes up to the desk
    // has them again; a visitor further off gets a glance now and then.
    if (!seen) this.eyesUntil = 0;
    else if (seen.distance < RECEPTION_WORK.near || (seen.distance < GREETING.notice && this.welcomeOwed)) this.eyesUntil = this.clock + 0.6;
    else if (seen.distance < GREETING.notice && this.clock >= this.nextGlance) {
      this.eyesUntil = this.clock + RECEPTION_WORK.glance;
      this.nextGlance = this.clock + RECEPTION_WORK.glance + RECEPTION_WORK.between[0] + (RECEPTION_WORK.between[1] - RECEPTION_WORK.between[0]) * hash(this.clock);
    }
    this.minding = seen !== null && this.clock < this.eyesUntil;

    if (this.welcome.step(seen ? seen.distance : null)) {
      this.avatar.gesture("greet");
      this.onGreet();
      this.eyesUntil = this.clock + 3;
      this.nextGlance = this.clock + 3 + RECEPTION_WORK.between[0];
    }

    // Her work, when the visitor does not have her eyes: the doors, then a screen, in turn.
    if (this.clock >= this.task.until) {
      const next = this.task.kind === "doors" ? "screen" : "doors";
      const [low, high] = next === "doors" ? RECEPTION_WORK.doors : RECEPTION_WORK.screen;
      const side = hash(this.clock * 1.7) < 0.5 ? 1 : -1;
      this.task = { kind: next, side, until: this.clock + low + (high - low) * hash(this.clock * 3.1) };
      this.nextKeys = this.clock + 1.5;
    }
    let wanted = 0;
    let pitch = 0;
    let shoulders = 0;
    if (this.minding && seen) {
      wanted = seen.yaw * Math.max(attention, 0.6);
      pitch = seen.pitch * Math.max(attention, 0.6);
      shoulders = wanted * BODY_SHARE;
    } else if (this.task.kind === "screen") {
      // The screen on the desk, a step to one side: she turns a little to it and looks down at it.
      const screen = RECEPTION_WORK.screenAt(this.task.side);
      wanted = Math.atan2(screen.x - GREETER_SPOT[0], screen.z - GREETER_SPOT[2]);
      pitch = Math.atan2(EYES - screen.y, Math.hypot(screen.x - GREETER_SPOT[0], screen.z - GREETER_SPOT[2]));
      shoulders = wanted * 0.55;
      if (this.clock >= this.nextKeys && !this.avatar.gesturing) {
        this.avatar.gesture("interact");
        this.nextKeys = this.clock + 4 + 3 * hash(this.clock * 5.3);
      }
    }
    // Her shoulders take a part of the way round, slowly; her neck and head the rest, quickly.
    this.heading = MathUtils.damp(this.heading, shoulders, BODY_RATE, delta);
    this.avatar.setHeading(this.heading);
    const rest = MathUtils.clamp(wanted - this.heading, -HEAD_REACH.yaw, HEAD_REACH.yaw);
    this.avatar.setLook(rest, pitch);
    this.avatar.update(delta, 0);
  }

  /** Whether her hello is still to come. */
  private get welcomeOwed(): boolean {
    return this.welcome.owed;
  }

  /** Frees what she is made of. The host removes `root` from the scene. */
  dispose(): void {
    this.onGreet = () => {};
    this.avatar.dispose();
    this.root.clear();
  }
}

/** Her eyes, over the podium (metres). */
const EYES = 1.55;

/** A number in [0, 1) from another: the receptionist's small choices, the same every time. */
function hash(value: number): number {
  const s = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * The receptionist's work. How long she watches the doors and works at a screen (seconds), how
 * near the visitor has her attention whatever she is doing (metres: at the desk), how long a
 * glance lasts and how long between two, and where the two screens of the desk are.
 */
export const RECEPTION_WORK = {
  doors: [8, 14] as const,
  screen: [10, 18] as const,
  near: 6,
  glance: 1.4,
  between: [7, 12] as const,
  screenAt(side: 1 | -1): { x: number; y: number; z: number } {
    const [left, right] = HQ.reception.decor.screens;
    const screen = side === 1 ? right! : left!;
    return { x: (screen.x0 + screen.x1) / 2, y: HQ.reception.desk.height + 0.25, z: HQ.reception.desk.backZ + 0.25 };
  },
};
