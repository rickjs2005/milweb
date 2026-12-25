"use client";

import { useEffect, useState } from "react";

/** Less than this is a bar of the browser's, coming and going (pixels). */
const BAR = 60;

/**
 * How much of the foot of the page a phone's keyboard covers (pixels), or 0. The page is not made shorter by it (the browser
 * only shows less of it): what has to be in reach while somebody types stands on the keyboard by this much, and not under it.
 */
export function useKeyboard(): number {
  const [covered, setCovered] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const measure = () => {
      // Made larger with two fingers the picture is shorter too, and there is no keyboard in it.
      const high = view.scale > 1.01 ? 0 : Math.round(window.innerHeight - view.height - view.offsetTop);
      setCovered(high > BAR ? high : 0);
    };
    measure();
    view.addEventListener("resize", measure);
    view.addEventListener("scroll", measure);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("scroll", measure);
    };
  }, []);
  return covered;
}
