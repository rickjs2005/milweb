export interface DprGovernorOptions {
  readonly min: number;
  readonly max: number;
  /** window.devicePixelRatio — rendering above it buys nothing. */
  readonly deviceDpr: number;
  readonly targetFps?: number;
  readonly windowMs?: number;
  /**
   * Where to begin, kept between its floor and ceiling; the ceiling when absent. A governor that
   * replaces one which gave up (an automatic step down) begins where that one was, rather than at
   * a ceiling the device has just shown it cannot hold.
   */
  readonly start?: number;
}

const STEP = 0.05;
/** A frame this long means the tab was hidden or the browser hitched; it says nothing about load. */
const HITCH_MS = 250;
const GOOD_WINDOWS_TO_RAISE = 3;
const BAD_WINDOWS_TO_STRUGGLE = 3;
/** After a raise that was taken back: how many windows until another is tried, twice as many each time, and never more than this. */
const REST = 20;
const LONGEST_REST = 160;

/** Snaps to the 0.05 grid; the second rounding removes binary noise such as 0.6000000000000001. */
const quantize = (value: number) => Math.round(Math.round(value / STEP) * STEP * 100) / 100;

/**
 * Adaptive pixel ratio with hysteresis. Fed one frame time per frame, it lowers resolution
 * quickly when the frame rate sinks and raises it back cautiously, so the image never
 * oscillates between two sizes.
 *
 * A raise is on trial for one window (24 Dec 2026): it used to climb until frames were being
 * lost and stay there, between the two thresholds, one frame in eight late. One that costs the
 * rate is taken back, and not tried again for a while.
 */
export class DprGovernor {
  private readonly floor: number;
  private readonly ceiling: number;
  private readonly targetFps: number;
  private readonly windowMs: number;

  private value: number;
  private measuredFps = 0;
  private elapsedMs = 0;
  private frames = 0;
  private goodWindows = 0;
  private badWindowsAtFloor = 0;
  /** The ratio before the last raise, while that is on trial. */
  private before: number | null = null;
  private rest = 0;
  private takenBack = 0;

  constructor(options: DprGovernorOptions) {
    this.ceiling = quantize(Math.max(options.min, Math.min(options.max, options.deviceDpr)));
    this.floor = quantize(Math.min(options.min, this.ceiling));
    this.targetFps = options.targetFps ?? 60;
    this.windowMs = options.windowMs ?? 1500;
    this.value = options.start === undefined ? this.ceiling : quantize(Math.max(this.floor, Math.min(this.ceiling, options.start)));
  }

  get dpr(): number {
    return this.value;
  }

  /** Frame rate of the last completed window; 0 until the first one closes. */
  get fps(): number {
    return this.measuredFps;
  }

  /** True once the device stayed below target at the lowest resolution for several windows. */
  get struggling(): boolean {
    return this.badWindowsAtFloor >= BAD_WINDOWS_TO_STRUGGLE;
  }

  /** Another picture to draw (another floor): what could not be held in the last one may be in this. */
  relax(): void {
    this.rest = 0;
    this.takenBack = 0;
  }

  /** Feed one frame duration. Returns the new ratio when it changed, otherwise null. */
  sample(frameMs: number): number | null {
    if (!(frameMs > 0)) return null;
    if (frameMs > HITCH_MS) {
      this.elapsedMs = 0;
      this.frames = 0;
      return null;
    }

    this.elapsedMs += frameMs;
    this.frames += 1;
    if (this.elapsedMs < this.windowMs) return null;

    const fps = (this.frames * 1000) / this.elapsedMs;
    this.measuredFps = fps;
    this.elapsedMs = 0;
    this.frames = 0;
    if (this.rest > 0) this.rest -= 1;

    const healthy = fps > this.targetFps * 0.92;
    const { before } = this;
    this.before = null;
    if (before !== null) {
      if (healthy) this.takenBack = 0;
      else {
        this.rest = Math.min(LONGEST_REST, REST * 2 ** this.takenBack);
        this.takenBack += 1;
        this.goodWindows = 0;
        // Far too slow is for the rule below: it goes further down than where it was.
        if (fps >= this.targetFps * 0.75) return this.apply(before);
      }
    }

    if (fps < this.targetFps * 0.75) {
      this.goodWindows = 0;
      if (this.value <= this.floor) {
        this.badWindowsAtFloor += 1;
        return null;
      }
      return this.apply(Math.max(this.floor, quantize(this.value * 0.85)));
    }

    this.badWindowsAtFloor = 0;

    if (healthy) {
      this.goodWindows += 1;
      if (this.goodWindows >= GOOD_WINDOWS_TO_RAISE && this.value < this.ceiling && this.rest === 0) {
        this.goodWindows = 0;
        this.before = this.value;
        return this.apply(Math.min(this.ceiling, quantize(this.value + STEP * 2)));
      }
      return null;
    }

    this.goodWindows = 0;
    return null;
  }

  private apply(next: number): number | null {
    if (Math.abs(next - this.value) < STEP / 2) return null;
    this.value = next;
    return next;
  }
}
