import type { LocomotionClip } from "./contract";

export interface LocomotionConfig {
  /** Speeds the character is driven at, in metres per second. */
  readonly walkSpeed: number;
  readonly runSpeed: number;
}

/** A state must last this long before it can change again: no flicker at a threshold. */
const MIN_DWELL = 0.14;

/**
 * Which locomotion cycle a character should be playing for a given ground speed. Thresholds
 * are wider apart going up than coming down, so a speed hovering near one does not make the
 * animation chatter.
 */
export class Locomotion {
  private current: LocomotionClip = "idle";
  private dwell = MIN_DWELL;

  constructor(private readonly config: LocomotionConfig) {}

  get state(): LocomotionClip {
    return this.current;
  }

  update(speed: number, dt: number): LocomotionClip {
    this.dwell += dt;
    if (this.dwell < MIN_DWELL) return this.current;

    const { walkSpeed, runSpeed } = this.config;
    const startMoving = Math.min(0.3, walkSpeed * 0.2);
    const stopMoving = startMoving * 0.5;
    const breakIntoRun = walkSpeed + (runSpeed - walkSpeed) * 0.45;
    const dropToWalk = walkSpeed + (runSpeed - walkSpeed) * 0.25;

    let next = this.current;
    if (this.current === "idle") {
      if (speed > breakIntoRun) next = "run";
      else if (speed > startMoving) next = "walk";
    } else if (this.current === "walk") {
      if (speed < stopMoving) next = "idle";
      else if (speed > breakIntoRun) next = "run";
    } else if (speed < stopMoving) {
      next = "idle";
    } else if (speed < dropToWalk) {
      next = "walk";
    }

    if (next !== this.current) {
      this.current = next;
      this.dwell = 0;
    }
    return this.current;
  }

  reset(): void {
    this.current = "idle";
    this.dwell = MIN_DWELL;
  }
}

/**
 * Playback rate that makes a cycle's stride match the ground actually covered. It is kept
 * within sane limits: beyond them a little foot sliding looks better than frantic legs. The
 * ceiling is generous because library cycles are often animated as a stroll: at twice their
 * pace the people on the roster step about 125 times a minute, which is a brisk walk.
 */
export function cycleRate(speed: number, authoredSpeed: number, min = 0.7, max = 2): number {
  if (!(authoredSpeed > 0)) return 1;
  return Math.min(max, Math.max(min, speed / authoredSpeed));
}
