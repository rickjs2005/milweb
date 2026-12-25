import { Group, MathUtils, Vector3 } from "three";
import { RECEPTIONIST } from "@/data/characters";
import type { CharacterModel } from "@/game/characters/assets";
import { CharacterAvatar, shouldersFor } from "@/game/characters/CharacterAvatar";
import type { CharacterModelId } from "@/game/characters/contract";
import type { Spot } from "@/game/characters/posture";
import { dress } from "@/game/characters/props";
import { shortestAngle } from "@/game/player/motor";
import { EYE_HEIGHT, HQ, type Vec3 } from "@/game/world/layout";
import { POST } from "./plan";
import { HER_EYES, HER_REACH, ReceptionBrain, WORKING, type ReceptionSenses } from "./reception";

/** Where the receptionist stands when the visitor comes in: at the end of the desk, on their side of it. */
export const GREETER_SPOT: Vec3 = [POST.x, HQ.podium.height, POST.z];

/**
 * How somebody who keeps a room notices a visitor, in metres from where they stand (the office's host, a
 * floor's guide; the receptionist goes by whether she is looked at: plan.ts, Attention).
 *   notice   from here in they look at them; their attention grows as they come closer
 *   attend   and from here in it is whole
 *   greet    crossing this, coming in, they wave and say hello — once
 *   forget   having gone further than this, they are greeted again when they come back
 */
export const GREETING = { notice: 20, attend: 12, greet: 8.5, forget: 21 } as const;

/** The distances somebody who receives visitors notices them at. */
export type Noticing = Readonly<Record<keyof typeof GREETING, number>>;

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
 * What her finger goes to, in her own terms as she stands at the screen: the lower half of it, a centimetre and a half
 * over the desk's top and as far over the leaf as the leaf is thick (Furnishings.ts builds it from the same measures).
 */
const TOUCHED: Spot = (() => {
  const { desk } = HQ.reception;
  const { height, tilt } = desk.terminal;
  const [down, proud] = [0.02, 0.006];
  const far = WORKING.far + 0.014 - down * Math.cos(tilt) - proud * Math.sin(tilt);
  return [Math.sin(WORKING.aside) * far, desk.height + 0.014 + (height / 2 - down) * Math.sin(tilt) + proud * Math.cos(tilt), Math.cos(WORKING.aside) * far];
})();

/** Turning faster than the first of these her feet begin to step, and at the second they step whole (radians a second); and how quickly they take it up (1 / seconds). */
const STEPPING = { from: 0.35, whole: 1.3, rate: 9 } as const;

/**
 * The person who receives in the lobby: Stephany Bernardi, always. What she does is decided in reception.ts; this is her
 * in the scene: the figure, its glasses, where its feet are, how it stands and where it looks. She stands on the
 * visitors' side of her desk (23 Dec 2026: behind it, the desk hid her to the waist and the visitor's own
 * character hid the rest), she says nothing by herself, and she waves once.
 */
export class Greeter {
  readonly root = new Group();
  readonly brain = new ReceptionBrain();
  /** How far short of the screen her finger stays, the arm as long as it is (metres; 0 when it is long enough), or null when she cannot touch it. */
  readonly short: number | null;
  private readonly avatar: CharacterAvatar;
  private stepping = 0;

  constructor(models: Readonly<Record<CharacterModelId, CharacterModel>>) {
    this.root.name = "Greeter";
    this.avatar = new CharacterAvatar(models[RECEPTIONIST.model], RECEPTIONIST);
    this.avatar.setHeading(0);
    this.avatar.setState("idle", true);
    this.avatar.update(0, 0);
    this.root.add(this.avatar.root);
    dress(this.avatar, RECEPTIONIST.props);
    // What she does is worked out from her skeleton, once, each gesture over the way she stands when she makes it.
    this.avatar.setReach(HER_REACH);
    for (const stance of ["work", "ease", "listen"] as const) this.avatar.learnStance(stance);
    this.short = this.avatar.learnToTouch({ at: TOUCHED, shoulders: shouldersFor(WORKING.aside, HER_REACH) });
    this.avatar.learnToIndicate();
    this.avatar.learnToWave();
    this.avatar.learnToTurn();
    this.avatar.setStance(this.brain.stance, true);
    this.avatar.setHeading(this.brain.heading);
    this.place();
  }

  /** The gesture she is making, or null: tests and tools read it. A wave is a greeting, whichever file it is not in. */
  get gesturing(): string | null {
    const made = this.avatar.gesturing;
    return made === "wave" ? "greet" : made;
  }

  /** Where her head is turned on her shoulders, on its way to what she looks at; and how far they have come round. */
  get looking(): { yaw: number; pitch: number; shoulders: number } {
    return this.avatar.lookNow;
  }

  /** The middle of her face, in the world. */
  face(into: Vector3): Vector3 {
    const { x, z } = this.brain.where;
    return into.set(x, HQ.podium.height + HER_EYES, z);
  }

  private place(): void {
    const { x, z } = this.brain.where;
    this.root.position.set(x, HQ.podium.height, z);
  }

  /** One frame. After a page that was hidden, a tenth of a second of it: neither her thoughts nor her arms make up for the rest. */
  update(delta: number, senses: ReceptionSenses): void {
    const { brain, avatar } = this;
    const dt = MathUtils.clamp(delta, 0, 0.1);
    brain.tick(dt, senses);
    this.place();
    if (brain.takeDrop()) avatar.dropGesture();
    const gesture = brain.takeGesture();
    if (gesture) avatar.gesture(gesture === "greet" ? "wave" : gesture);

    const { heading } = brain;
    const { x, z } = this.root.position;
    avatar.setHeading(heading);
    avatar.setStance(brain.stance);
    // Turning where she stands, her feet are lifted round: they are not wiped over the floor.
    const wanted = MathUtils.clamp((Math.abs(brain.turning) - STEPPING.from) / (STEPPING.whole - STEPPING.from), 0, 1);
    this.stepping += (wanted - this.stepping) * (1 - Math.exp(-STEPPING.rate * dt));
    avatar.setSteps(this.stepping < 0.02 ? 0 : this.stepping);

    const gaze = brain.looking;
    if (gaze) {
      const dx = gaze.x - x;
      const dz = gaze.z - z;
      const far = Math.max(0.3, Math.hypot(dx, dz));
      avatar.setLook(shortestAngle(heading, Math.atan2(dx, dz)), Math.atan2(HQ.podium.height + HER_EYES - gaze.y, far) + brain.nodding);
    } else avatar.setLook(0, brain.nodding);
    const shown = brain.pointedAt;
    avatar.aimHand(shown ? shortestAngle(heading, Math.atan2(shown.x - x, shown.z - z)) : null);
    avatar.setState(brain.speed > 0.12 ? "walk" : "idle");
    avatar.update(dt, brain.speed);
  }

  /** Frees what she is made of. The host removes `root` from the scene. */
  dispose(): void {
    this.avatar.dispose();
    this.root.clear();
  }
}
