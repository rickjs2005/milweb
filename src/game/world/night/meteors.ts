import { Vector3 } from "three";
import { LOST_TIME } from "./night";

/**
 * The falling stars: one controller, one star at the most.
 *
 * The first is a discovery. Whoever stands still on the terrace and looks at the Moon for five
 * seconds on end sees it go by; nothing announces it, nothing counts it down, and it happens once
 * a visit. After it, while the visitor stays on the terrace, others go by on their own, far apart.
 *
 * It knows nothing of the scene: it is told what the visitor is doing, and asks for a path in the
 * open sky when it is time (sight.ts). Everything is in seconds.
 */
export const METEOR = {
  /** Seconds of looking at the Moon, on end, before the first. */
  focus: 5,
  /** Degrees from the Moon within which looking begins to count, and beyond which it stops. */
  enter: 6,
  leave: 8,
  /** Seconds on the terrace between one and the next, once the first has been seen. */
  interval: { min: 45, max: 90 },
  /** It appears, crosses, and its trail goes out. */
  appear: 0.08,
  cross: 0.45,
  fade: 0.2,
  /** The most its trail measures, in degrees of sky: about two Moons, and less than it travels. */
  trail: 5.4,
  /** With the time come and no open sky where it could be seen, how often it is looked for again. */
  retry: 0.25,
} as const;

/** Where a star goes: two points of the sky, as directions. */
export interface MeteorPath {
  readonly from: Vector3;
  readonly to: Vector3;
}

export interface Watching {
  /** On the terrace, playing, with nothing open over the scene. */
  readonly present: boolean;
  /** The character is standing. */
  readonly still: boolean;
  /** Degrees between where the visitor looks and the Moon. */
  readonly gaze: number;
  /** Enough of the Moon can be seen. */
  readonly moon: boolean;
}

/** Whether a path is wanted for the discovery or for one of those that go by on their own. */
export type MeteorKind = "discovery" | "ambient";
/** A path that can be seen from where the visitor is, or null when there is none. */
export type PathFinder = (kind: MeteorKind) => MeteorPath | null;

export class MeteorWatch {
  /** The first one has been seen in this visit. */
  seen = false;
  /** Seconds the visitor has been looking at the Moon, on end. */
  focused = 0;
  /** How many have gone by. */
  count = 0;
  private looking = false;
  private wait = 0;
  /** Seconds before the open sky is looked for again, with the first one due and none to be had. */
  private pause = 0;
  private flight: { readonly path: MeteorPath; age: number } | null = null;

  constructor(private readonly random: () => number = Math.random) {}

  /** Seconds until the next is due, once the first has been seen. */
  get due(): number {
    return this.wait;
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  /** Lets go of whatever is under way: the visitor went elsewhere. What was seen stays seen. */
  clear(): void {
    this.flight = null;
    this.release();
  }

  private release(): void {
    this.focused = 0;
    this.looking = false;
    this.pause = 0;
  }

  private launch(path: MeteorPath): void {
    this.flight = { path, age: 0 };
    this.count += 1;
    this.wait = this.interval();
  }

  private interval(): number {
    const { min, max } = METEOR.interval;
    return min + (max - min) * this.random();
  }

  update(delta: number, watching: Watching, find: PathFinder): void {
    // Time the page was not there for is nobody's: nothing falls because of it, nothing is owed.
    if (delta > LOST_TIME) {
      this.clear();
      return;
    }
    if (this.flight) {
      this.flight.age += delta;
      if (this.flight.age >= METEOR.appear + METEOR.cross + METEOR.fade) this.flight = null;
    }
    if (!watching.present) {
      this.release();
      return;
    }

    if (!this.seen) {
      this.looking = watching.still && watching.moon && watching.gaze <= (this.looking ? METEOR.leave : METEOR.enter);
      if (!this.looking) {
        this.release();
        return;
      }
      this.focused += delta;
      if (this.focused < METEOR.focus) return;
      this.pause -= delta;
      if (this.pause > 0) return;
      const path = find("discovery");
      if (!path) {
        this.pause = METEOR.retry;
        return;
      }
      this.seen = true;
      this.release();
      this.launch(path);
      return;
    }

    this.wait -= delta;
    if (this.flight || this.wait > 0) return;
    const path = find("ambient");
    if (path) this.launch(path);
    // Nowhere to be seen: this one never was, and the next is drawn anew.
    else this.wait = this.interval();
  }

  /**
   * Writes where the star is now: its head, the end of its trail and how bright it is.
   * @returns 0 when there is none
   */
  draw(head: Vector3, tail: Vector3): number {
    const flight = this.flight;
    if (!flight) return 0;
    const { appear, cross, fade, trail } = METEOR;
    const { from, to } = flight.path;
    const { age } = flight;
    const travel = from.angleTo(to);
    const along = Math.min(1, Math.max(0, (age - appear) / cross));
    // The trail grows out of the head as it goes, and runs into it once it has stopped.
    const longest = Math.min((trail * Math.PI) / 180, travel * 0.8) / travel;
    const going = Math.min(1, Math.max(0, (age - appear - cross) / fade));
    const behind = Math.max(0, along - Math.min(along, longest) * (1 - going));
    head.lerpVectors(from, to, along).normalize();
    tail.lerpVectors(from, to, behind).normalize();
    return Math.min(1, age / appear) * (1 - going) ** 1.5;
  }
}
