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
  private owed = true;

  constructor(private readonly noticing: Noticing = GREETING) {}

  /** @returns true on the step the greeting is to be made */
  step(distance: number | null): boolean {
    if (distance === null || distance > this.noticing.forget) {
      this.owed = true;
      return false;
    }
    if (!this.owed || distance > this.noticing.greet) return false;
    this.owed = false;
    return true;
  }
}

/**
 * The person behind the reception desk: Samili, always. She stands at her post and breathes;
 * she looks at whoever comes in, more the nearer they are, turning her head and a little of her
 * shoulders; she waves once when they are close enough to be spoken to, and the interface says
 * her hello (`onGreet`). At the desk it speaks for her (the reception panel). No library, no
 * pathfinding: a colleague who notices you.
 */
export class Greeter {
  readonly root = new Group();
  private readonly avatar: CharacterAvatar;
  private readonly welcome = new Welcome();
  private heading = 0;
  private onGreet: () => void = () => {};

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

  /**
   * One frame. `visitor` is where the visitor's feet are, or null when there is nobody for her
   * to notice (the tour, a floor upstairs, the selection).
   */
  update(delta: number, visitor: { x: number; y: number; z: number } | null): void {
    const seen = visitor ? regard(GREETER_SPOT, 0, visitor) : null;
    const attention = seen?.attention ?? 0;

    // Her shoulders take a part of the way round, slowly; her neck and head the rest, quickly.
    const wanted = seen ? seen.yaw * attention : 0;
    this.heading = MathUtils.damp(this.heading, wanted * BODY_SHARE, BODY_RATE, delta);
    this.avatar.setHeading(this.heading);
    const rest = MathUtils.clamp(wanted - this.heading, -HEAD_REACH.yaw, HEAD_REACH.yaw);
    this.avatar.setLook(rest, (seen?.pitch ?? 0) * attention);

    if (this.welcome.step(seen ? seen.distance : null)) {
      this.avatar.gesture("greet");
      this.onGreet();
    }
    this.avatar.update(delta, 0);
  }

  /** Frees what she is made of. The host removes `root` from the scene. */
  dispose(): void {
    this.onGreet = () => {};
    this.avatar.dispose();
    this.root.clear();
  }
}
