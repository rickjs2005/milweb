/**
 * Footsteps are not timed by a clock: they are heard when a foot lands. The animator says where
 * its walking or running cycle is (0..1), and this says how many feet came down between two
 * readings of it.
 */
export type Gait = "walk" | "run";

/**
 * The moments of each cycle at which a foot meets the ground, measured on the packed characters
 * (`node .audit/footfalls.mjs`): the two people of the roster agree to within a few hundredths.
 */
export const FOOTFALLS: Readonly<Record<Gait, readonly [number, number]>> = {
  walk: [0.04, 0.53],
  run: [0.42, 0.96],
};

/** A reading this far behind the last one is the cycle settling, not a lap completed. */
const JITTER = 0.5;

export class Footfalls {
  private gait: Gait | null = null;
  private phase = 0;

  /**
   * Takes this frame's reading (`gait` null: standing still) and answers how many feet landed
   * since the last one. Changing gait never lands a foot by itself: the cycles are blended, and
   * the first reading of the new one only sets where to count from.
   */
  advance(gait: Gait | null, phase: number): number {
    if (gait === null || gait !== this.gait) {
      this.gait = gait;
      this.phase = phase;
      return 0;
    }
    const from = this.phase;
    this.phase = phase;
    if (phase === from) return 0;
    // A small step backwards is two cycles being blended: nothing landed.
    if (phase < from && from - phase < JITTER) return 0;

    let landed = 0;
    for (const mark of FOOTFALLS[gait]) {
      const crossed = phase > from ? from < mark && mark <= phase : mark > from || mark <= phase;
      if (crossed) landed += 1;
    }
    return landed;
  }

  reset(): void {
    this.gait = null;
    this.phase = 0;
  }
}
