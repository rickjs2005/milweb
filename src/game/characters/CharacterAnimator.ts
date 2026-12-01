import { AnimationMixer, LoopRepeat, type AnimationAction, type AnimationClip, type Object3D } from "three";
import type { CharacterAsset, LocomotionClip } from "./contract";
import { LOCOMOTION_CLIPS } from "./contract";
import { cycleRate } from "./locomotion";

const BLEND_SECONDS = 0.28;

/**
 * Plays a character's locomotion cycles. Changing state cross-fades, never cuts, and each
 * moving cycle is played at the rate that matches the ground actually covered.
 */
export class CharacterAnimator {
  private readonly mixer: AnimationMixer;
  private readonly actions: Record<LocomotionClip, AnimationAction>;
  private current: LocomotionClip = "idle";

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
    this.mixer.update(delta);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
