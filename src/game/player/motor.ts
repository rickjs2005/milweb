import type { MoveIntent } from "@/game/input/InputState";

export interface MotorConfig {
  /** Metres per second. */
  readonly walkSpeed: number;
  readonly runSpeed: number;
  /** Metres per second squared, when speeding up and when slowing down or turning. */
  readonly acceleration: number;
  readonly deceleration: number;
  /** How quickly the body turns to face where it is going (1 / seconds). */
  readonly turnRate: number;
  readonly gravity: number;
  readonly terminalVelocity: number;
}

export const PLAYER_MOTOR: MotorConfig = {
  walkSpeed: 1.75,
  runSpeed: 4.4,
  acceleration: 11,
  deceleration: 15,
  turnRate: 11,
  gravity: 24,
  terminalVelocity: 30,
};

/**
 * When collisions let through less than this fraction of the intended movement, the body is
 * pressed against something: the motor forgets its speed, so walking away starts from rest.
 */
const BLOCKED_FRACTION = 0.25;

/**
 * A movement further round than this from where the view looks (radians) is a step backwards:
 * the body keeps its back to the camera and walks in reverse, instead of turning to face it.
 * A third of a turn: straight back and the two diagonals behind, but not a step to the side.
 */
export const BACKING_FROM = (2 * Math.PI) / 3;

export interface Displacement {
  x: number;
  y: number;
  z: number;
}

/** Signed shortest way from angle `from` to angle `to`, in -PI..PI. */
export function shortestAngle(from: number, to: number): number {
  const turn = (to - from) % (Math.PI * 2);
  if (turn > Math.PI) return turn - Math.PI * 2;
  if (turn < -Math.PI) return turn + Math.PI * 2;
  return turn;
}

/**
 * Turns intent into motion, with no knowledge of rendering or physics. Each step it proposes
 * a displacement; whoever owns collisions answers with what was actually possible.
 *
 * The motor keeps the velocity it *intends*. A slope or a wall met at an angle returns a
 * little less movement than asked for, every step; adopting that as the new velocity would
 * compound into a crawl (it did: the character could not climb the stairs). Only when almost
 * nothing got through does the motor let go of its speed.
 *
 * It asks for no vertical movement while grounded: staying on slopes and steps is the
 * collision side's job (snap-to-ground). A downward push would be read as walking into the
 * ramp and cancel the climb.
 *
 * The body and the view. Driven `withView` (the visitor's own character), the body belongs to
 * the view, as in a first-person game seen from behind: standing, it turns to face where the
 * camera looks, so turning the view turns the character; walking, it faces where it goes, which
 * is forward of the view or to its side; and asked to go back it steps backwards, still facing
 * ahead. There are no side-stepping cycles to play, so a step to the side turns the body.
 *
 * Conventions: heading 0 faces +z; a camera yaw of 0 looks towards -z.
 */
export class PlayerMotor {
  /** Intended velocity, in metres per second. */
  readonly velocity: Displacement = { x: 0, y: 0, z: 0 };
  heading = Math.PI;
  grounded = true;
  /** True while the body moves against the way it faces: its legs then walk in reverse. */
  backward = false;

  private achieved = 0;

  constructor(private readonly config: MotorConfig = PLAYER_MOTOR) {}

  /** Ground speed actually achieved on the last step: what the legs should be animated to. */
  get speed(): number {
    return this.achieved;
  }

  /**
   * @param withView the body turns with the view (see the class): the visitor's own character
   * @returns the displacement this step wants, before collisions.
   */
  step(intent: MoveIntent, cameraYaw: number, dt: number, withView = false): Displacement {
    const { config, velocity } = this;
    const amount = Math.min(1, Math.hypot(intent.x, intent.y));
    const moving = amount > 0.05;
    const backing = withView && moving && Math.abs(Math.atan2(intent.x, intent.y)) > BACKING_FROM;

    // Intent is relative to the camera: forward is where the camera looks.
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const dirX = -sin * intent.y + cos * intent.x;
    const dirZ = -cos * intent.y - sin * intent.x;

    // Nobody sprints without looking where they go: backwards is a walk.
    const top = intent.run && !backing ? config.runSpeed : config.walkSpeed;
    const targetX = dirX * top;
    const targetZ = dirZ * top;

    const deltaX = targetX - velocity.x;
    const deltaZ = targetZ - velocity.z;
    const gap = Math.hypot(deltaX, deltaZ);
    if (gap > 1e-6) {
      const speedingUp = Math.hypot(targetX, targetZ) > Math.hypot(velocity.x, velocity.z);
      const reach = (speedingUp ? config.acceleration : config.deceleration) * dt;
      const fraction = Math.min(1, reach / gap);
      velocity.x += deltaX * fraction;
      velocity.z += deltaZ * fraction;
    }

    const turn = 1 - Math.exp(-config.turnRate * dt);
    if (moving) {
      const going = Math.atan2(dirX, dirZ);
      this.heading += shortestAngle(this.heading, backing ? going + Math.PI : going) * turn;
    } else if (withView) {
      // Standing still, the body follows the view round.
      this.heading += shortestAngle(this.heading, Math.atan2(-sin, -cos)) * turn;
    }

    if (this.grounded) velocity.y = 0;
    else velocity.y = Math.max(-config.terminalVelocity, velocity.y - config.gravity * dt);

    return { x: velocity.x * dt, y: velocity.y * dt, z: velocity.z * dt };
  }

  /** Reports what the collision system allowed for the step just proposed. */
  resolve(moved: Displacement, grounded: boolean, dt: number): void {
    if (dt <= 0) return;
    const { velocity } = this;
    const actualX = moved.x / dt;
    const actualZ = moved.z / dt;
    this.achieved = Math.hypot(actualX, actualZ);
    const along = actualX * Math.sin(this.heading) + actualZ * Math.cos(this.heading);
    this.backward = this.achieved > 0.05 && along < -0.5 * this.achieved;

    const intended = Math.hypot(velocity.x, velocity.z);
    if (intended > 1e-3 && this.achieved < intended * BLOCKED_FRACTION) {
      velocity.x = actualX;
      velocity.z = actualZ;
    }

    // On the ground, and on the very step it walks off an edge, the fall starts from rest.
    if (grounded || this.grounded) velocity.y = 0;
    this.grounded = grounded;
  }

  /** Stops dead, facing `heading`: used when the character is placed somewhere. */
  reset(heading: number): void {
    this.velocity.x = 0;
    this.velocity.y = 0;
    this.velocity.z = 0;
    this.achieved = 0;
    this.backward = false;
    this.heading = heading;
    this.grounded = true;
  }
}
