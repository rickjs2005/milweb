import { CHANGE, FALL, REST_SHAPE, type ShapeId } from "./plan";

/**
 * What the cloud is and what it is becoming, as numbers: no drawing here (NeuralCore.ts), so that
 * tests can walk it. Two things can happen to it, and they do not get in each other's way:
 *
 *   Change   from one shape to another. One at a time: a shape asked for in the middle of a change is
 *            the next one, and only the last asked for is kept — nothing ever jumps to a third shape
 *            from half way between two. A change that has another waiting hurries.
 *   Fall     into the black hole, and back out of it. It is asked for by a run of Python and by
 *            nothing else, and it can be turned round at any moment of it: it goes back the way it came.
 */
export class Change {
  from: ShapeId;
  to: ShapeId;
  /** How far from the one to the other: 0 is the first exactly, and 1 the second. */
  progress = 1;
  private next: ShapeId | null = null;

  constructor(
    shape: ShapeId = REST_SHAPE,
    private readonly calm = false,
  ) {
    this.from = shape;
    this.to = shape;
  }

  /** Whether it stands still in one shape. */
  get still(): boolean {
    return this.progress >= 1 && this.next === null;
  }

  /** The shape it will end up in, as far as anybody has asked. */
  get wanted(): ShapeId {
    return this.next ?? this.to;
  }

  /** The shape it is in, or is leaving: the last one it stood in. */
  get stood(): ShapeId {
    return this.progress >= 1 ? this.to : this.from;
  }

  /** Asks for a shape: the last one asked for is the one that is kept. */
  ask(shape: ShapeId): void {
    // There, or on its way there, already: whatever was to come after is not wanted any more.
    this.next = shape === this.to ? null : shape;
  }

  /** Is there at once, with nothing on its way (nobody sees it: it is hidden, or fallen). */
  put(shape: ShapeId): void {
    this.from = shape;
    this.to = shape;
    this.progress = 1;
    this.next = null;
  }

  /**
   * One frame. `ready` says whether a shape's points have been made: a change to one that has none
   * yet begins when it does. Returns true the frame a change begins (its points are to be handed to
   * the graphics card).
   */
  step(delta: number, ready: (shape: ShapeId) => boolean = () => true): boolean {
    if (this.progress < 1) {
      const seconds = this.calm ? CHANGE.calm : this.next ? CHANGE.hurried : CHANGE.seconds;
      this.progress = Math.min(1, this.progress + delta / seconds);
      if (this.progress < 1) return false;
      // There: what it was going to is what it is, before anything else is begun.
      this.from = this.to;
      return false;
    }
    if (this.next === null || !ready(this.next)) return false;
    this.from = this.to;
    this.to = this.next;
    this.next = null;
    this.progress = 0;
    return true;
  }
}

export class Fall {
  /** Seconds into it, 0 (nothing of it) to FALL.closed (all of it is the hole's). */
  time = 0;

  constructor(private readonly calm = false) {}

  /** How much of it there is, 0 to 1. */
  get amount(): number {
    return this.time / FALL.closed;
  }

  /** Whether the cloud is all gone into the hole: nothing of it is drawn. */
  get gone(): boolean {
    return this.time >= FALL.closed;
  }

  /** One frame: on towards the hole while `wanted`, back out of it otherwise. */
  step(delta: number, wanted: boolean): void {
    if (this.calm) this.time = wanted ? FALL.closed : 0;
    else if (wanted) this.time = Math.min(FALL.closed, this.time + delta);
    else this.time = Math.max(0, this.time - (delta * FALL.closed) / FALL.back);
  }
}
