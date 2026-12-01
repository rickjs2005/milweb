import type { Locale } from "@/i18n/config";
import raw from "./portfolio.json";

/**
 * What the floors show. Written once, in the light site (projetos/milweb), and copied here by
 * `npm run content:sync`: nothing in this file or in portfolio.json is typed by hand.
 */
export type Localized = Readonly<Record<Locale, string>>;

/** A piece of work: a site, a system, a concept. */
export interface Work {
  readonly slug: string;
  readonly title: string;
  readonly kind: string | null;
  readonly year: number | null;
  /** The client's name, or true when there was one that is not named, or null for a study. */
  readonly client: string | true | null;
  readonly tagline: Localized;
  readonly problem: Localized;
  readonly result: Localized;
  readonly stack: readonly string[];
  /** An address that answers, or null. */
  readonly live: string | null;
  readonly image: string | null;
}

/** A film made in code. */
export interface Clip {
  readonly slug: string;
  readonly title: Localized;
  readonly description: Localized;
  readonly tags: readonly Localized[];
  readonly image: string | null;
  readonly video: string | null;
}

export interface Office {
  readonly headline: Localized | null;
  /** What he does, as his card would say it. */
  readonly role: Localized;
  readonly subtitle: Localized;
  readonly location: Localized;
  readonly email: string;
  /** Digits only, with the country code. */
  readonly whatsapp: string;
  readonly github: string;
  readonly linkedin: string;
  /** Null while the light site has no address for it: see src/data/social.ts. */
  readonly instagram: string | null;
  readonly youtube: string | null;
  readonly avatar: string | null;
  readonly deliverables: readonly { readonly title: Localized; readonly description: Localized }[];
  readonly process: readonly { readonly n: string; readonly title: Localized; readonly description: Localized }[];
  readonly technologies: readonly { readonly group: Localized; readonly items: readonly string[] }[];
}

/** The floors whose walls carry pieces of work. */
export type GalleryId = "projects" | "sketches" | "lab";

interface Portfolio {
  readonly floors: Readonly<Record<GalleryId, readonly Work[]>> & { readonly media: readonly Clip[] };
  readonly office: Office;
}

export const PORTFOLIO = raw as unknown as Portfolio;

export const isGallery = (id: string): id is GalleryId => id === "projects" || id === "sketches" || id === "lab";

export const worksOf = (floor: GalleryId): readonly Work[] => PORTFOLIO.floors[floor];
export const CLIPS: readonly Clip[] = PORTFOLIO.floors.media;
export const OFFICE: Office = PORTFOLIO.office;

export const clipBySlug = (slug: string): Clip | undefined => CLIPS.find((clip) => clip.slug === slug);
