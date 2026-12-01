import gsap from "gsap";
import { Vector3 } from "three";
import { curtain, dipSeconds } from "./curtain";
import { shotMove, type Shot } from "./shots";

const CUT_SECONDS = 0.7;

export interface DirectorOptions {
  /** No drift: the shot is a still. */
  reducedMotion: boolean;
  /** Called when a shot ran its course. Leave it out and the shot simply holds its last frame. */
  onShotEnd?: () => void;
}

/**
 * Plays composed camera shots: a slow drift inside each one, a dip to black between them.
 * It only writes `pose`; the rig reads it every frame. Driven by GSAP so a cut can be
 * interrupted at any point without the picture jumping.
 */
export class CinematicDirector {
  readonly pose = { position: new Vector3(), target: new Vector3(), fov: 40 };

  private current: Shot;
  private drift: gsap.core.Tween | null = null;
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private options: DirectorOptions | null = null;
  /** Progress of the current shot's move and the viewport shape it is composed for. */
  private t = 0;
  private aspect = 16 / 9;
  /** Bumped on every change of plan, so a cut that was overtaken never lands. */
  private plan = 0;

  constructor(first: Shot) {
    this.current = first;
    this.applyPose(first, 0);
  }

  get shot(): Shot {
    return this.current;
  }

  /** Tells the director the viewport's shape; shots recompose for upright screens. */
  setAspect(aspect: number): void {
    if (aspect === this.aspect || !(aspect > 0)) return;
    this.aspect = aspect;
    this.applyPose(this.current, this.t);
  }

  /**
   * Starts playing `shot` at once, with no cut: the caller made sure nobody sees the jump
   * (the loading screen is still up, or the curtain is down).
   */
  begin(shot: Shot, options: DirectorOptions): void {
    this.options = options;
    this.play(shot, false);
  }

  /** Cuts to another shot, keeping the current options. A no-op for the shot on screen. */
  show(shot: Shot): void {
    if (shot.id === this.current.id) return;
    if (!this.options) {
      // Not playing: nobody is looking, so just move there.
      this.current = shot;
      this.applyPose(shot, 0);
      return;
    }
    this.play(shot, true);
  }

  /** Freezes on the current frame and forgets what it was going to do next. */
  stop(): void {
    this.plan += 1;
    this.drift?.kill();
    this.drift = null;
    this.options = null;
  }

  dispose(): void {
    this.stop();
  }

  private play(shot: Shot, cut: boolean): void {
    const options = this.options;
    if (!options) return;
    this.plan += 1;
    const plan = this.plan;
    this.drift?.kill();
    this.drift = null;

    const still = options.reducedMotion;
    const progress = { t: still ? 0.5 : 0 };
    const land = () => {
      if (plan !== this.plan) return;
      this.current = shot;
      this.applyPose(shot, progress.t);
    };

    const cutSeconds = dipSeconds(still, CUT_SECONDS);
    if (cut) curtain.dip(land, cutSeconds);
    else land();

    if (still) return;
    this.drift = gsap.to(progress, {
      t: 1,
      duration: shot.duration,
      delay: cut ? cutSeconds : 0,
      ease: "sine.inOut",
      onUpdate: () => {
        if (plan === this.plan && this.current === shot) this.applyPose(shot, progress.t);
      },
      onComplete: () => {
        if (plan === this.plan) options.onShotEnd?.();
      },
    });
  }

  private applyPose(shot: Shot, t: number): void {
    this.t = t;
    const { from, to } = shotMove(shot, this.aspect);
    this.pose.position.copy(this.from.fromArray(from.position)).lerp(this.to.fromArray(to.position), t);
    this.pose.target.copy(this.from.fromArray(from.target)).lerp(this.to.fromArray(to.target), t);
    this.pose.fov = shot.fov;
  }
}
