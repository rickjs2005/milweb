import { MathUtils, Vector3 } from "three";
import type { Opening } from "./arrival";

export interface FollowConfig {
  /** Height above the character's feet the camera orbits and looks at. */
  readonly pivotHeight: number;
  readonly minDistance: number;
  readonly maxDistance: number;
  readonly defaultDistance: number;
  /** Radians. Negative looks up at the character from below the pivot. */
  readonly minPitch: number;
  readonly maxPitch: number;
  /** Radians of orbit per CSS pixel of pointer travel. */
  readonly sensitivity: number;
  /** Extra room left between the camera and whatever stops it, along its line of sight. */
  readonly collisionMargin: number;
}

/** Where the camera rests when nobody has moved it: a little above the shoulders. */
export const REST_PITCH = 0.2;
/**
 * Stepping out of a lift: lower and almost level. From its usual height the camera would still
 * be under the doorway's head when the doors part, and the head would cut the floor's name off
 * the far wall; from here the doorway frames it.
 */
export const ARRIVAL_PITCH = 0.08;

export const FOLLOW_CAMERA: FollowConfig = {
  pivotHeight: 1.45,
  minDistance: 2.2,
  maxDistance: 9,
  defaultDistance: 5.4,
  minPitch: -0.3,
  maxPitch: 1.1,
  sensitivity: 0.0046,
  collisionMargin: 0.1,
};

/**
 * How far the camera can travel from `origin` along `direction` before something stops it,
 * up to `maxDistance`. The physics world answers this, giving the camera a small body so it
 * keeps clear of walls it passes at a shallow angle; tests answer it with a formula.
 */
export type ObstructionQuery = (origin: Vector3, direction: Vector3, maxDistance: number) => number;

/**
 * With its back to a wall the character leaves the camera nowhere to go: it ends up this
 * close to the pivot, inside the character, which fades out of its way (closeUpOpacity).
 */
const MIN_DISTANCE = 0.1;

/** Between which distances of the camera the character thins out: gone nearer than `gone`, whole from `whole` on. */
export interface CloseFade {
  readonly gone: number;
  readonly whole: number;
}
export const CLOSE_FADE: CloseFade = { gone: 0.9, whole: 1.6 };

/**
 * A floor's own touch on the follow camera where the visitor stands (the Lab: in front of the
 * Genesis door, in its room): how far to the side of the view the camera stands (metres, positive
 * to the right), how far over the pivot it aims, how near it may be at the most, and how high it
 * looks from at the least. Never the visitor's yaw, never their distance: eased in and out.
 */
export interface CameraLocal {
  readonly side: number;
  readonly lift: number;
  readonly cap: number;
  readonly pitch: number;
  /** How much less room than straight behind the visitor the camera may have to one side (metres) before it stays behind: 0.35, when not said. */
  readonly slack?: number;
  /** How much wider the lens is there (degrees of vertical field of view at 16:9): nothing, when not said. */
  readonly wide?: number;
}

/**
 * How solid the character is drawn for a camera this far from it. Squeezed in close, the
 * camera would otherwise show the inside of a head; the character thins out instead — in a
 * stipple (the avatar's material hashes its alpha), which is what is seen while it is partly there.
 */
export function closeUpOpacity(distance: number, fade: CloseFade = CLOSE_FADE): number {
  return MathUtils.smoothstep(distance, fade.gone, fade.whole);
}

/**
 * How much wider the view opens for a body moving at `speed`, in degrees of field of view at
 * 16:9: nothing at a walk, all of `most` at a run. The ground then goes by faster at the edges
 * of the picture, which is most of what reads as speed.
 */
export const RUN_WIDENING = 3.5;
export function widening(speed: number, walkSpeed: number, runSpeed: number, most = RUN_WIDENING): number {
  return most * MathUtils.smoothstep(speed, walkSpeed * 1.15, runSpeed * 0.95);
}

const FOLLOW_DAMPING = 12;
const HEIGHT_DAMPING = 7;
const PULL_IN_DAMPING = 28;
const EASE_OUT_DAMPING = 3.5;

/**
 * Third-person camera: orbits a point above the character at a distance the visitor chooses,
 * follows with a little lag, and pulls in when a wall would come between them — quickly, so
 * the character is never hidden, and back out slowly, so the picture does not pump.
 *
 * Yaw 0 puts the camera on the +z side of the character looking towards -z.
 */
export class FollowCamera {
  yaw = 0;
  pitch = 0.2;
  /** Distance the visitor asked for. */
  distance: number;
  /**
   * How far over the pivot the camera aims (metres): nothing, but on a floor whose thing to see
   * is overhead (compose.ts), where the picture is tilted up and the character stands lower in it.
   * The camera itself stays where the yaw, the pitch and the distance put it.
   */
  lift = 0;
  /** The floor's touch where the visitor stands, or null (see CameraLocal); and how far it has eased in. */
  local: CameraLocal | null = null;
  /**
   * The picture play begins with (arrival.ts), or null; how much of it is left of the distance and the aim, and how much of
   * the height, which is the visitor's from the moment they turn the camera.
   */
  private opening: Opening | null = null;
  private far = 0;
  private low = 0;
  /** The visitor has asked it nearer: the rest of the opening goes by itself. And the way it looked when it began. */
  private nearing = false;
  private ahead = 0;
  /** The slack of the last touch: it holds while that one eases out. */
  private slack = 0.35;
  private readonly eased = { side: 0, lift: 0, cap: 0, pitch: 0, wide: 0, weight: 0 };

  private readonly pivot = new Vector3();
  private readonly origin = new Vector3();
  private readonly right = new Vector3();
  private readonly direction = new Vector3();
  private clearDistance: number;

  constructor(private readonly config: FollowConfig = FOLLOW_CAMERA) {
    this.distance = config.defaultDistance;
    this.clearDistance = config.defaultDistance;
  }

  /** Where the camera actually sits this frame: `distance`, unless something is in the way. */
  get actualDistance(): number {
    return this.clearDistance;
  }

  /** The height the camera looks from, as it is now (radians): the visitor's own, or on its way to it. */
  get height(): number {
    return this.opening ? MathUtils.lerp(this.pitch, this.opening.pitch, this.low) : this.pitch;
  }

  /** How far back it is asked to be, as it is now (metres). */
  get reach(): number {
    return this.opening ? MathUtils.lerp(this.distance, this.opening.distance, this.far) : this.distance;
  }

  /** How much wider the lens is where the visitor stands (degrees; see CameraLocal). */
  get widened(): number {
    return this.eased.wide * this.eased.weight;
  }

  /** Whether any of the picture it began with is left. */
  get opened(): boolean {
    return this.opening !== null;
  }

  /** Puts the camera at the distance it is asked to be, with nothing to catch up on. */
  settle(): void {
    this.clearDistance = this.reach;
  }

  /** Begins from a composed picture (with null, from none): `left` of it, 1 for all of it. It only ever gets less. */
  open(opening: Opening | null, left = 1): void {
    if (!opening) {
      this.opening = null;
      this.far = this.low = 0;
      this.nearing = false;
      return;
    }
    if (!this.opening) {
      this.far = this.low = left;
      this.ahead = this.yaw;
    }
    this.opening = opening;
    this.far = Math.min(this.far, left);
    this.low = Math.min(this.low, left);
    if (this.far <= 0) this.open(null);
  }

  /** The visitor has taken the camera: its height is theirs from where it is. */
  private take(): void {
    if (this.low === 0) return;
    this.pitch = this.height;
    this.low = 0;
  }

  /** Pointer travel in CSS pixels. Dragging right swings the view to the right. */
  orbit(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    this.take();
    const { sensitivity, minPitch, maxPitch } = this.config;
    this.yaw -= dx * sensitivity;
    this.pitch = MathUtils.clamp(this.pitch + dy * sensitivity, minPitch, maxPitch);
  }

  /** Positive moves the camera away. One wheel notch is about 1. */
  zoom(amount: number): void {
    if (amount === 0) return;
    const { minDistance, maxDistance } = this.config;
    // Asked to come nearer while it is still where play began: it comes, over a moment, to where the visitor has it.
    if (amount < 0 && this.far > 0) this.nearing = true;
    this.distance = MathUtils.clamp(this.distance * Math.exp(amount * 0.12), minDistance, maxDistance);
  }

  /**
   * Places the camera straight behind a character facing `heading`, with no lag to catch up.
   * `pitch` is how far above the character's shoulders it looks down from, in radians; `turn`
   * how far round them it is put from straight behind (what is to be seen is not straight ahead).
   */
  snapBehind(feet: Vector3, heading: number, pitch = REST_PITCH, turn = 0): void {
    this.yaw = heading + Math.PI + turn;
    this.open(null);
    this.lift = 0;
    this.pitch = MathUtils.clamp(pitch, this.config.minPitch, this.config.maxPitch);
    this.pivot.set(feet.x, feet.y + this.config.pivotHeight, feet.z);
    this.clearDistance = this.distance;
  }

  /** Writes this frame's camera position and look-at point into `out`. */
  update(
    feet: Vector3,
    delta: number,
    obstruction: ObstructionQuery | null,
    out: { position: Vector3; target: Vector3 },
  ): void {
    const { pivotHeight, collisionMargin } = this.config;

    this.pivot.x = MathUtils.damp(this.pivot.x, feet.x, FOLLOW_DAMPING, delta);
    this.pivot.z = MathUtils.damp(this.pivot.z, feet.z, FOLLOW_DAMPING, delta);
    this.pivot.y = MathUtils.damp(this.pivot.y, feet.y + pivotHeight, HEIGHT_DAMPING, delta);

    // The floor's touch, eased in where it is asked for and out again where it is not.
    const local = this.local;
    const eased = this.eased;
    const ease = 1 - Math.exp(-delta * 2.6);
    // Coming in from nothing, it starts from the camera as it is: no dip on the way in.
    if (this.nearing) {
      this.far = this.far < 0.004 ? 0 : MathUtils.damp(this.far, 0, 2.4, delta);
      this.low = Math.min(this.low, this.far);
      if (this.far === 0) this.open(null);
    }
    const own = this.height;
    const reach = this.reach;
    if (local && eased.weight < 0.002) {
      eased.side = 0;
      eased.lift = 0;
      eased.cap = reach;
      eased.pitch = own;
      eased.wide = 0;
    }
    eased.weight += ((local ? 1 : 0) - eased.weight) * ease;
    if (local) {
      this.slack = local.slack ?? 0.35;
      eased.side += (local.side - eased.side) * ease;
      eased.lift += (local.lift - eased.lift) * ease;
      eased.cap += (local.cap - eased.cap) * ease;
      eased.pitch += (local.pitch - eased.pitch) * ease;
      eased.wide += ((local.wide ?? 0) - eased.wide) * ease;
    } else if (eased.weight < 0.002) {
      eased.weight = 0;
    }
    const w = eased.weight;
    const pitch = Math.max(own, own + (Math.max(own, eased.pitch) - own) * w);
    const cosPitch = Math.cos(pitch);
    this.direction.set(Math.sin(this.yaw) * cosPitch, Math.sin(pitch), Math.cos(this.yaw) * cosPitch);
    // To the side of the view: no further than the room there is (a wall beside the visitor).
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let side = eased.side * w;
    if (obstruction && Math.abs(side) > 0.01) {
      const toward = this.right.clone().multiplyScalar(Math.sign(side));
      side = Math.sign(side) * Math.max(0, Math.min(Math.abs(side), obstruction(this.pivot, toward, Math.abs(side) + 0.3) - 0.3));
    }
    this.origin.copy(this.pivot).addScaledVector(this.right, side);
    const wanted = w > 0 ? Math.min(reach, reach + (Math.min(reach, eased.cap) - reach) * w) : reach;

    let allowed = wanted;
    let limit = wanted;
    if (obstruction) {
      let clear = obstruction(this.origin, this.direction, wanted + collisionMargin);
      // Moved to the side, the camera must have at least the room it had straight behind: by a
      // column or a wall the side would put it against something — there it stays behind.
      if (side !== 0) {
        const behind = obstruction(this.pivot, this.direction, wanted + collisionMargin);
        if (clear < behind - (local?.slack ?? this.slack)) {
          this.origin.copy(this.pivot);
          clear = behind;
        }
      }
      allowed = Math.max(MIN_DISTANCE, Math.min(wanted, clear - collisionMargin));
      limit = Math.max(MIN_DISTANCE, Math.min(wanted, clear));
    }
    const damping = allowed < this.clearDistance ? PULL_IN_DAMPING : EASE_OUT_DAMPING;
    this.clearDistance = MathUtils.damp(this.clearDistance, allowed, damping, delta);
    // Damping may ease the pull-in, but it never leaves the camera past the obstacle.
    if (this.clearDistance > limit) this.clearDistance = limit;

    out.target.copy(this.origin);
    out.target.y += this.lift + eased.lift * w;
    if (this.opening) {
      // It looks over the visitor's head at the building, and at nothing else: turned away from it, it looks at them.
      const turned = Math.abs(Math.atan2(Math.sin(this.yaw - this.ahead), Math.cos(this.yaw - this.ahead)));
      out.target.y += this.opening.lift * this.far * (1 - MathUtils.smoothstep(turned, 0.35, 1.1));
    }
    out.position.copy(this.origin).addScaledVector(this.direction, this.clearDistance);
  }
}
