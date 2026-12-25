import { AnimationClip, AnimationMixer, LoopOnce, LoopRepeat, PropertyBinding, QuaternionKeyframeTrack, type AnimationAction, type KeyframeTrack, type Object3D } from "three";
import type { CharacterAsset, GestureClip, LocomotionClip, MadeGesture, StanceName } from "./contract";
import { LOCOMOTION_CLIPS, OPTIONAL_CLIPS } from "./contract";
import { cycleRate } from "./locomotion";

const BLEND_SECONDS = 0.28;
/** A gesture comes in and goes out over this long (seconds). */
const GESTURE_BLEND = 0.22;
/** One made from the skeleton is held still in its middle: it comes and goes more slowly than a clip that moves, unless it says otherwise. */
const MADE_BLEND = 0.5;
/** A way of standing comes in, goes out, or gives way to another over this long (seconds). */
const STANCE_BLEND = 0.5;
/**
 * A gesture is played on top of whatever cycle is running, at many times its weight: the mixer
 * averages by weight, so the bones the gesture moves follow it almost wholly, and the ones it
 * leaves alone (the legs) go on with the cycle. No cycle's weight is touched, so a change of
 * gait in the middle of a wave blends as it always does.
 */
const GESTURE_WEIGHT = 12;

/**
 * The seated cycle is played over the standing one, like a gesture, at the weight that makes the
 * mixer's average come out where the figure is between the two: s of the way down takes
 * s / (1 - s) against the standing cycle's 1. Fully seated it is held at this weight, and the
 * standing cycle's part in the pose is a fraction of a percent.
 */
const SEATED_WEIGHT = 400;

/** The weight of the seated cycle for a figure `seat` of the way down (0 standing, 1 seated). */
export function seatedWeight(seat: number): number {
  if (!(seat > 0)) return 0;
  return seat >= 1 ? SEATED_WEIGHT : Math.min(SEATED_WEIGHT, seat / (1 - seat));
}

const eased = (t: number): number => t * t * (3 - 2 * t);

/** 0 before a gesture and after it, 1 in its middle, eased over GESTURE_BLEND at both ends. */
export function gestureEnvelope(elapsed: number, duration: number, blend = GESTURE_BLEND): number {
  if (!(duration > 0) || elapsed <= 0 || elapsed >= duration) return 0;
  const edge = Math.min(blend, duration / 2);
  return eased(Math.min(1, elapsed / edge, (duration - elapsed) / edge));
}

/**
 * A gesture under way: how long it has run, and when it is to be over (its clip's end, or sooner). One made from the
 * skeleton has no way in or out of its own, and is made from however the figure stands: `amount` is how much of the way
 * the arm has gone from there to it, and it goes back from wherever it had got to.
 */
interface Playing {
  readonly name: GestureClip;
  readonly action: AnimationAction;
  readonly blend: number;
  readonly made: boolean;
  elapsed: number;
  end: number;
  amount: number;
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
  /** The gesture under way; and one made from the skeleton that another has taken the place of, on its way out. */
  private playing: Playing | null = null;
  private leaving: Playing | null = null;
  /** How long each made gesture takes to come and to go (seconds). */
  private readonly blends = new Map<AnimationAction, number>();
  /** The seated cycle, once the figure has been taught one, and how far down it is (0..1). */
  private seated: AnimationAction | null = null;
  private seat = 0;

  /**
   * The ways of standing the figure has been taught (posture.ts), and how much of each there is in the pose now; `held` is
   * the one asked for. From what there was (`before`) to it goes `passed` of the way: changed again half way, it goes from there.
   */
  private readonly stances: { readonly name: StanceName; readonly action: AnimationAction; amount: number; before: number }[] = [];
  private held: StanceName | null = null;
  private towards: StanceName | null = null;
  private passed = 1;
  /** The cycle of the legs while the body turns on the spot, and how much of it there is (0..1). */
  private steps: AnimationAction | null = null;
  private stepping = 0;
  /**
   * How the bones rest that the standing clip leaves alone (the chest, the wrists, the fingers) and something taught here
   * moves. While any of that is in the pose it goes with the standing clip, at its weight, so that they come and go at the
   * pace of all the others: a bone with nothing to be weighed against is wholly the newcomer's as soon as it weighs one.
   */
  private rest: AnimationAction | null = null;
  private readonly resting = new Map<string, KeyframeTrack>();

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

  /** Gives the figure a gesture its file does not carry (see hand.ts, posture.ts). Teach it while it stands. */
  teachGesture(name: MadeGesture, clip: AnimationClip, blend = MADE_BLEND): void {
    if (this.gestures[name]) return;
    this.settle(clip);
    const gesture = this.mixer.clipAction(clip);
    gesture.setLoop(LoopOnce, 1);
    gesture.clampWhenFinished = true;
    this.gestures[name] = gesture;
    this.blends.set(gesture, blend);
  }

  /** Gives the figure a way of standing (see posture.ts). Teach it while it stands. */
  teachStance(name: StanceName, clip: AnimationClip): void {
    if (this.stances.some((stance) => stance.name === name)) return;
    this.settle(clip);
    this.stances.push({ name, action: this.cycle(clip), amount: 0, before: 0 });
  }

  /** Gives the figure the steps of turning on the spot (see posture.ts). */
  teachSteps(clip: AnimationClip): void {
    if (this.steps) return;
    this.settle(clip);
    this.steps = this.cycle(clip);
  }

  /** A cycle that goes round by itself, and weighs nothing until it is asked for. */
  private cycle(clip: AnimationClip): AnimationAction {
    const action = this.mixer.clipAction(clip);
    action.setLoop(LoopRepeat, Infinity);
    action.enabled = true;
    action.setEffectiveWeight(0);
    action.play();
    return action;
  }

  /** Takes note of how the bones of a clip rest that the standing one does not move. */
  private settle(clip: AnimationClip): void {
    const standing = new Set(this.actions.idle.getClip().tracks.map((track) => track.name));
    const root = this.mixer.getRoot() as Object3D;
    const known = this.resting.size;
    for (const { name } of clip.tracks) {
      if (standing.has(name) || this.resting.has(name)) continue;
      const { nodeName, propertyName } = PropertyBinding.parseTrackName(name);
      const bone = propertyName === "quaternion" ? root.getObjectByName(nodeName) : null;
      if (bone) this.resting.set(name, new QuaternionKeyframeTrack(name, [0], bone.quaternion.toArray()));
    }
    if (this.resting.size === known) return;
    if (this.rest) {
      const old = this.rest.getClip();
      this.rest.stop();
      this.mixer.uncacheAction(old);
    }
    this.rest = this.cycle(new AnimationClip("rest", 1, [...this.resting.values()]));
  }

  /** Gives the figure a seated cycle (see seat.ts): from then on it can be asked to sit. */
  teachSeat(clip: AnimationClip): void {
    if (this.seated) return;
    this.seated = this.cycle(clip);
  }

  /** True once the figure has a seated cycle. */
  get canSit(): boolean {
    return this.seated !== null;
  }

  /** How far down the figure is: 0 standing, 1 seated. Whoever asks moves it there over time. */
  setSeat(seat: number): void {
    this.seat = Math.min(1, Math.max(0, seat));
  }

  /**
   * Asks the figure to stand some way it has been taught, or (null) as its file has it. It gets there over a moment; it
   * lets go of it to walk, and takes it up again when it stops.
   */
  setStance(name: StanceName | null, immediate = false): void {
    this.held = this.stances.some((stance) => stance.name === name) ? name : null;
    if (!immediate) return;
    this.towards = this.current === "idle" ? this.held : null;
    this.passed = 1;
    for (const stance of this.stances) stance.amount = stance.before = stance.name === this.towards ? 1 : 0;
  }

  /** The way of standing asked for, or null. */
  get stance(): StanceName | null {
    return this.held;
  }

  /** How much of a way of standing there is in the pose, 0 to 1. */
  stanceAmount(name: StanceName): number {
    for (let i = 0; i < this.stances.length; i += 1) if (this.stances[i]!.name === name) return this.stances[i]!.amount;
    return 0;
  }

  /** How much of a step the feet take where they stand: 0 none, 1 the whole of it. Whoever turns the body asks for it. */
  setSteps(amount: number): void {
    this.stepping = Math.min(1, Math.max(0, amount));
  }

  /** The gesture being made right now, or null. */
  get gesture(): GestureClip | null {
    return this.playing?.name ?? null;
  }

  /** How much of the way the arm has gone to a gesture made from the skeleton, 0 to 1. */
  get gestureAmount(): number {
    return this.playing?.made ? eased(this.playing.amount) : 0;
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
    if (this.playing?.made) {
      // The arm goes on from where it is: the one before it is let down while the new one comes.
      this.leaving?.action.stop();
      this.stopGesture(false);
      this.leaving = this.playing;
      this.playing = null;
    } else this.stopGesture();
    if (this.leaving?.action === action) this.leaving = null;
    action.reset();
    action.enabled = true;
    action.setEffectiveWeight(0);
    action.play();
    const blend = this.blends.get(action);
    this.playing = { name, action, elapsed: 0, end: action.getClip().duration, blend: blend ?? GESTURE_BLEND, made: blend !== undefined, amount: 0 };
    return true;
  }

  /** Lets go of the gesture, if one is being made: over the usual blend, or at once. */
  stopGesture(immediate = true): void {
    const playing = this.playing;
    if (!playing) return;
    if (!immediate) {
      // It goes on moving while it fades: only its end comes sooner.
      playing.end = Math.min(playing.end, playing.elapsed + playing.blend * (playing.made ? playing.amount : 1));
      return;
    }
    playing.action.stop();
    this.playing = null;
  }

  /**
   * One step of a gesture. `under` is what everything it is played over weighs together.
   * @returns false once it is over
   */
  private advance(playing: Playing, delta: number, under: number): boolean {
    playing.elapsed += delta;
    if (playing.elapsed >= playing.end) {
      playing.action.stop();
      return false;
    }
    if (playing.made) {
      const out = playing.end - playing.elapsed < playing.blend * playing.amount;
      playing.amount = Math.min(1, Math.max(0, playing.amount + (out ? -delta : delta) / playing.blend));
      playing.action.setEffectiveWeight(under * seatedWeight(eased(playing.amount)));
    } else playing.action.setEffectiveWeight(under * GESTURE_WEIGHT * gestureEnvelope(playing.elapsed, playing.end, playing.blend));
    return true;
  }

  /** The ways of standing, on their way to the one asked for: none at all while the legs walk. @returns what they weigh together */
  private pose(delta: number): number {
    if (this.stances.length === 0) return 0;
    const towards = this.current === "idle" ? this.held : null;
    if (towards !== this.towards) {
      this.towards = towards;
      this.passed = 0;
      for (const stance of this.stances) stance.before = stance.amount;
    }
    // Setting off, it is gone by the time the first step is whole.
    this.passed = Math.min(1, this.passed + delta / (this.current === "idle" ? STANCE_BLEND : BLEND_SECONDS));
    const way = eased(this.passed);
    let all = 0;
    for (const stance of this.stances) {
      stance.amount = stance.before + ((stance.name === towards ? 1 : 0) - stance.before) * way;
      all += stance.amount;
    }
    const weight = seatedWeight(all);
    for (const stance of this.stances) stance.action.setEffectiveWeight(all > 0 ? (weight * stance.amount) / all : 0);
    return weight;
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
    // Each thing is weighed against all that is under it: the standing cycle's one, the way of standing, the steps, the hands.
    let under = 1 + this.pose(delta);
    if (this.steps) {
      const weight = under * seatedWeight(this.current === "idle" ? this.stepping : 0);
      // They begin at their beginning, with a foot about to go up, and not in the middle of a stride nobody saw.
      if (weight === 0) this.steps.time = 0;
      this.steps.setEffectiveWeight(weight);
      under += weight;
    }
    if (this.leaving && !this.advance(this.leaving, delta, under)) this.leaving = null;
    if (this.playing && !this.advance(this.playing, delta, under)) this.playing = null;
    if (this.rest) {
      const taught = under > 1 || this.leaving !== null || this.playing?.made === true;
      this.rest.setEffectiveWeight(taught ? this.actions.idle.getEffectiveWeight() : 0);
    }
    this.seated?.setEffectiveWeight(seatedWeight(this.seat));
    this.mixer.update(delta);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
