import { PREFIX, type Locale } from "@/i18n/config";

/**
 * The two ways into the same studio: the building in 3D (the home of each language) and the
 * Light version, an editorial page of text with no 3D at all (app/(pt)/light and the others).
 *
 * Which one a visitor last chose is remembered on their device, and only a choice they made
 * writes it: following a link to the Light version says "light", its "full experience" link
 * says "immersive" before it leaves. The home reads it once, when it opens, and goes on to the
 * Light version only for "light" — so there is no way round from one to the other and back.
 * The browser's own Back is a choice like the others: it leads where it says (`cameBack`).
 */
export type ExperienceMode = "immersive" | "light";

export const EXPERIENCE_KEY = "milweb.experience";

/** The parts of the Light version, in the order the page and its menu show them. */
export const LIGHT_SECTIONS = ["work", "services", "process", "about", "contact"] as const;
export type LightSection = (typeof LIGHT_SECTIONS)[number];

/** The Light version's address in each language. */
export const LIGHT_PATH: Record<Locale, string> = {
  pt: "/light",
  en: `${PREFIX.en}/light`,
  es: `${PREFIX.es}/light`,
};

/** The building's address in each language. */
export const IMMERSIVE_PATH: Record<Locale, string> = {
  pt: "/",
  en: PREFIX.en,
  es: PREFIX.es,
};

export function rememberExperience(mode: ExperienceMode): void {
  try {
    window.localStorage.setItem(EXPERIENCE_KEY, mode);
  } catch {
    // Storage refused (a private window, a full disk): the choice holds for this visit only.
  }
}

export function rememberedExperience(): ExperienceMode | null {
  try {
    const value = window.localStorage.getItem(EXPERIENCE_KEY);
    return value === "light" || value === "immersive" ? value : null;
  } catch {
    return null;
  }
}

/**
 * Whether this page was come to with the browser's Back or Forward. Somebody who left the building for the Light version and
 * goes back wants the building: sent on to what they had chosen before, they could never leave it that way.
 */
export function cameBack(): boolean {
  try {
    const [arrival] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    return arrival?.type === "back_forward";
  } catch {
    return false;
  }
}
