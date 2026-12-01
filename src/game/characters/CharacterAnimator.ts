import { AnimationMixer, LoopOnce, LoopRepeat, type AnimationAction, type AnimationClip, type Object3D } from "three";
import type { CharacterAsset, GestureClip, LocomotionClip } from "./contract";
import { LOCOMOTION_CLIPS, OPTIONAL_CLIPS } from "./contract";
import { cycleRate } from "./locomotion";

const BLEND_SECONDS = 0.28;
/** A gesture comes in and goes out over this long (seconds). */
const GESTURE_BLEND = 0.22;
/**
 * A gesture is played on top of whatever cycle is running, at many times its weight: the mixer
 * averages by weight, so the bones the gesture moves follow it almost wholly, and the ones it
 * leaves alone (the legs) go on with the cycle. No cycle's weight is touched, so a change of
 * gait in the middle of a wave blends as it always does.
 */
const GESTURE_WEIGHT = 12;

/** 0 before a gesture and after it, 1 in its middle, eased over GESTURE_BLEND at both ends. */
export function gestureEnvelope(elapsed: number, duration: number, blend = GESTURE_BLEND): number {
  if (!(duration > 0) || elapsed <= 0 || elapsed >= duration) return 0;
  const edge = Math.min(blend, duration / 2);
  const t = Math.min(1, elapsed / edge, (duration - elapsed) / edge);
  return t * t * (3 - 2 * t);
}

/**
 * Plays a character's locomotion cycles. Changing state cross-fades, never cuts, and each
 * moving cycle is played at the rate that matches the ground actually covered.
 */
export class CharacterAnimator {
  private readonly mixer: AnimationMixer;
  private readonly actions: Record<LocomotionClip, AnimationAction>;
  /** The gestures this character's file carries: not every file has them. */
  private readonly gestures: Partial<Record<GestureClip, AnimationAction>> = {};
  private current: LocomotionClip = "idle";
  /** The gesture under way: how long it has run, and when it is to be over (its clip's end, or sooner). */
  private playing: { action: AnimationAction; elapsed: number; end: number } | null = null;

  /**
   * @param scale factor from the file's units to metres, as applied to the model
   */
  constructor(
    root: Object3D,
    clips: readonly AnimationClip[],
    private readonly asset: CharacterAsset,
    private scale: number,
  ) {
    this.mixer = new AnimationMixer(root);
    const action = (name: LocomotionClip) => {
      const clip = clips.find((candidate) => candidate.name === name);
      if (!clip) throw new Error(`Character is missing the "${name}" animation.`);
      const created = this.mixer.clipAction(clip);
      created.setLoop(LoopRepeat, Infinity);
      created.enabled = true;
      created.setEffectiveWeight(name === "idle" ? 1 : 0);
      created.play();
      return created;
    };
    this.actions = { idle: action("idle"), walk: action("walk"), run: action("run") };
    for (const name of OPTIONAL_CLIPS) {
      const clip = clips.find((candidate) => candidate.name === name);
      if (!clip) continue;
      const gesture = this.mixer.clipAction(clip);
      gesture.setLoop(LoopOnce, 1);
      gesture.clampWhenFinished = true;
      this.gestures[name] = gesture;
    }
  }

  /** The gesture being made right now, or null. */
  get gesture(): GestureClip | null {
    if (!this.playing) return null;
    return OPTIONAL_CLIPS.find((name) => this.gestures[name] === this.playing?.action) ?? null;
  }

  /**
   * Makes a gesture once, over whatever the legs are doing. Asked again while it is being made,
   * it is left to finish.
   * @returns false when this character's file does not carry it
   */
  play(name: GestureClip): boolean {
    const action = this.gestures[name];
    if (!action) return false;
    if (this.playing?.action === action) return true;
    this.stopGesture();
    action.reset();
    action.enabled = true;
    action.setEffectiveWeight(0);
    action.play();
    this.playing = { action, elapsed: 0, end: action.getClip().duration };
    return true;
  }

  /** Lets go of the gesture, if one is being made: over the usual blend, or at once. */
  stopGesture(immediate = true): void {
    const playing = this.playing;
    if (!playing) return;
    if (!immediate) {
      // It goes on moving while it fades: only its end comes sooner.
      playing.end = Math.min(playing.end, playing.elapsed + GESTURE_BLEND);
      return;
    }
    playing.action.stop();
    this.playing = null;
  }

  get state(): LocomotionClip {
    return this.current;
  }

  /**
   * Where the walking or running cycle is, 0..1, or null while standing. Footsteps are heard
   * when it passes the moments a foot lands (see game/audio/steps.ts).
   */
  get stride(): number | null {
    if (this.current === "idle") return null;
    const action = this.actions[this.current];
    const duration = action.getClip().duration;
    return (((action.time % duration) + duration) % duration) / duration;
  }

  setScale(scale: number): void {
    this.scale = scale;
  }

  /** Cross-fades to another cycle. Walk and run keep their stride phase through the blend. */
  setState(next: LocomotionClip, immediate = false): void {
    if (next === this.current && !immediate) return;
    const from = this.actions[this.current];
    const to = this.actions[next];

    if (this.current !== "idle" && next !== "idle") {
      to.time = (from.time / from.getClip().duration) * to.getClip().duration;
    } else if (next !== "idle") {
      to.time = 0;
    }

    if (immediate) {
      for (const name of LOCOMOTION_CLIPS) this.actions[name].setEffectiveWeight(name === next ? 1 : 0);
    } else {
      to.enabled = true;
      to.setEffectiveWeight(1);
      to.crossFadeFrom(from, BLEND_SECONDS, false);
    }
    this.current = next;
  }

  /**
   * @param speed ground speed in metres per second
   * @param backward the body is going backwards: the same cycles, played in reverse
   */
  update(delta: number, speed: number, backward = false): void {
    for (const name of ["walk", "run"] as const) {
      const authored = (this.asset.clips[name]?.speed ?? 0) * this.scale;
      this.actions[name].timeScale = cycleRate(speed, authored) * (backward ? -1 : 1);
    }
    const playing = this.playing;
    if (playing) {
      playing.elapsed += delta;
      if (playing.elapsed >= playing.end) {
        playing.action.stop();
        this.playing = null;
      } else {
        playing.action.setEffectiveWeight(GESTURE_WEIGHT * gestureEnvelope(playing.elapsed, playing.end));
      }
    }
    this.mixer.update(delta);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
