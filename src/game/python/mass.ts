import { HTML_LANG, type Locale } from "@/i18n/config";

/**
 * What the Lab's line of Python is given (floor 04, at the railing of the pit): the mass of a
 * black hole in masses of the Sun, a whole number the visitor types. Everything about that number
 * that is not Python is here — what counts as one, what is suggested next, and how the answer is
 * written in the visitor's language. The answer itself is never worked out here: it is whatever
 * the interpreter returned (game/python/runtime.ts).
 */

/** The masses it takes, in masses of the Sun, and the one suggested to begin with. */
export const MASS = { least: 5, most: 30, suggested: 10 } as const;

/**
 * Kilometres of horizon for each mass of the Sun: the Schwarzschild radius, 2GM/c², of a black
 * hole that does not turn. It is here to be shown in the line of code; the multiplication is done
 * by Python, with the same number written in its program (public/python/horizon.worker.mjs).
 */
export const KM_PER_SUN = 2.95;

/**
 * The two lines of the exercise with the suggested mass written in: what the page of text shows
 * where there is no interpreter (components/experience/SiteIndex.tsx). An example to read, not a run.
 */
export const EXAMPLE_LINES = `massa = ${MASS.suggested}\nraio_km = ${KM_PER_SUN.toFixed(2)} * massa`;

export type MassReading = { readonly ok: true; readonly mass: number } | { readonly ok: false; readonly reason: "empty" | "invalid" };

/**
 * Reads what was typed. The whole of it has to be a whole number written in plain digits, as
 * Python would take it — no sign, no point, no exponent, no leading zero, no other script's
 * digits — and within the range; only then is it turned into a number. Anything else is refused
 * here, before it is anywhere near the interpreter.
 */
export function readMass(text: string): MassReading {
  const typed = text.trim();
  if (typed === "") return { ok: false, reason: "empty" };
  if (!/^[1-9][0-9]?$/.test(typed)) return { ok: false, reason: "invalid" };
  const mass = Number(typed);
  if (mass < MASS.least || mass > MASS.most) return { ok: false, reason: "invalid" };
  return { ok: true, mass };
}

/**
 * What to try after a mass: its double while that is within the range (up to 15), which is the
 * question the exercise asks; above that, the first one again, to compare with.
 */
export function nextMass(mass: number): { readonly mass: number; readonly doubled: boolean } {
  return mass * 2 <= MASS.most ? { mass: mass * 2, doubled: true } : { mass: MASS.suggested, doubled: false };
}

/** A radius, or any number of the exercise, in the visitor's language: at most two decimals. */
export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(HTML_LANG[locale], { maximumFractionDigits: 2 }).format(value);
}
