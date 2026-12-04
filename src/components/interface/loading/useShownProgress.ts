"use client";

import { useEffect, useRef, useState } from "react";

/** The fastest the drawing moves: the whole building in a little over a second. */
const PER_SECOND = 0.9;

/**
 * The progress the drawing shows: the real one, reached at a hand's speed. It never runs
 * ahead of what has loaded and never backwards; on a cached visit, where everything arrives
 * at once, the building is still drawn rather than switched on.
 */
export function useShownProgress(real: number, instant: boolean): number {
  const [shown, setShown] = useState(0);
  const value = useRef(0);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      const next = instant ? real : Math.min(real, value.current + seconds * PER_SECOND);
      value.current = Math.max(value.current, next);
      setShown(value.current);
      if (value.current < real) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [real, instant]);

  return shown;
}
