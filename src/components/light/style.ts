import type { Viewport } from "next";

/**
 * The Light pages' own few styles (components/light): paper and ink, the brand's colours the
 * other way round from the building's night, with the signal orange for what is to be pressed.
 */

/** The page's paper, a little lighter than the building's ivory so that the screenshots stand out. */
export const PAPER = "#f6f3ee";

/** A label over a heading: mono, small, wide. */
export const LABEL = "font-mono text-[0.6875rem] uppercase tracking-[0.2em]";

/** The call to action: ink that turns signal on intent. */
export const BUTTON =
  "inline-flex min-h-12 items-center gap-3 bg-[#100f0e] px-6 text-sm font-semibold text-[#f6f3ee] transition-colors duration-300 hover:bg-[#ff4f00] focus-visible:bg-[#ff4f00]";

/** A second way on, quieter than the button. */
export const QUIET_LINK =
  "inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#100f0e] underline decoration-[#100f0e]/25 underline-offset-[6px] transition-colors hover:decoration-[#ff4f00]";

/** A section's heading. */
export const HEADING = "text-[clamp(2rem,4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.025em]";

export const two = (value: number) => String(value).padStart(2, "0");

/** The Light version is paper, not night: the browser's own chrome follows it. */
export const lightViewport: Viewport = {
  themeColor: PAPER,
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};
