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
  /** Whether the light site has a page (its case) for it: one it has none for is written from its repository. */
  readonly page: boolean;
  readonly title: string;
  readonly kind: string | null;
  readonly year: number | null;
  /** The client's name, or true when there was one that is not named, or null for a study. */
  readonly client: string | true | null;
  /** What the light site says it is (delivered, a proposal, a demo, a study), or null. */
  readonly status: Localized | null;
  /** The caveat the light site puts under it (a demo for a real company is not its site), or null. */
  readonly note: Localized | null;
  /** The one line the light site sums it up in, or null. */
  readonly metric: Localized | null;
  readonly tagline: Localized;
  /** A sentence or two more, for a piece the light site has no page for (its repository's own words); else null. */
  readonly summary: Localized | null;
  /** What it was made to solve and what was delivered: the light site's. Null for a piece it has no page for. */
  readonly problem: Localized | null;
  readonly result: Localized | null;
  readonly stack: readonly string[];
  /** An address that answers, or null. */
  readonly live: string | null;
  readonly image: string | null;
  /** The few lines the light site sums the making up in: what, and how. Empty where it has none. */
  readonly highlights: readonly { readonly label: Localized; readonly detail: Localized }[];
  /** More screens of the piece, each with what the light site says is on it: three at most. */
  readonly gallery: readonly { readonly image: string; readonly alt: Localized }[];
  /** A fan's or an independent concept about somebody else's brand, film or club: the wall and the panel say so. */
  readonly unofficial: boolean;
  /**
   * The piece as a desktop, a tablet and a phone show it: screenshots of its live address
   * (`npm run devices:capture`). Null for a piece that is not online.
   */
  readonly devices: { readonly desktop: string | null; readonly tablet: string | null; readonly phone: string | null } | null;
  /** The films of the media floor that show it (their slugs), the site filmed whole first: its presentation plays them. */
  readonly films: readonly string[];
  /** The Projects floor's featured project: it hangs in front of the lifts, with a plate and its film on its screen. */
  readonly featured: boolean;
}

/**
 * A film made in code: upright, as a phone shows it. The light site's films first, then Rick's
 * own that it does not show (tools/content/films.ts).
 */
export interface Clip {
  readonly slug: string;
  readonly title: Localized;
  readonly description: Localized;
  readonly tags: readonly Localized[];
  /** Its poster, upright (9:16). */
  readonly image: string | null;
  readonly video: string | null;
  /** As its file says: frames a second, frames in all, seconds, and whether it has sound. Null where there is no file. */
  readonly fps: number | null;
  readonly frames: number | null;
  readonly duration: number | null;
  readonly sound: boolean;
  /**
   * Its colour as it goes, measured from its file: `rate` times a second, the whole picture
   * averaged, six hex figures each. What the screen throws on the floor while it plays.
   */
  readonly tint: { readonly rate: number; readonly colours: string } | null;
  /** Seconds at which it cuts to another shot, as its file shows (FFmpeg's scene changes): the far board's timeline draws them. */
  readonly cuts: readonly number[];
  /** Its loudness as it goes, in equal stretches, one base-36 figure each (0 silent … z full); "" without sound. */
  readonly wave: string;
  /** A fan's piece about somebody else's film, brand or song: the wall, the boards and the bar say so. */
  readonly unofficial: boolean;
  /** Which part of the programme it is in: its category in the Central Audiovisual, by what it is for. */
  readonly section: FilmSection;
  /** Whose film it is: MilWeb's, the Gojinho Dev channel's, or nobody's. */
  readonly brand: "milweb" | "gojinho" | null;
  /** What it is for, in a line. */
  readonly objective: Localized;
  /** The networks it was made for, as its notes say (none where they do not). */
  readonly madeFor: readonly Platform[];
  /** Where it was posted, and when ("2026-12-13"): only what a record shows. */
  readonly posted: readonly { readonly on: Platform; readonly account: string; readonly date: string }[];
  /** The day it was finished ("2026-12-15"), or null where nothing says. */
  readonly date: string | null;
  /** Made wide (16:9), not upright: the big screen turns to show it. */
  readonly wide: boolean;
  /** Frames that tell what it goes through, in order, each with its second: only on the films a sketch's notebook shows. */
  readonly moments?: readonly { readonly at: number; readonly image: string }[];
}

/**
 * The categories of the Central Audiovisual, which are also the parts of the cinema's programme,
 * in the order they are shown (tools/content/films.ts): Edits & Motion, Presentations,
 * Commercial & Advertising, Content & Social, Behind the scenes & Experiments.
 */
export const FILM_SECTIONS = ["edits", "apresentacoes", "comercial", "social", "bastidores"] as const;
export type FilmSection = (typeof FILM_SECTIONS)[number];

/** A network a film was made for, or posted on. */
export const PLATFORMS = ["youtube", "instagram", "tiktok"] as const;
export type Platform = (typeof PLATFORMS)[number];

/** A film's colour at a moment of it (0 to 1 each, as written in the file: sRGB), between two of its measures. */
export function tintAt(clip: Clip, time: number): [number, number, number] | null {
  const tint = clip.tint;
  if (!tint || tint.colours.length < 6) return null;
  const count = tint.colours.length / 6;
  const at = Math.min(count - 1, Math.max(0, time * tint.rate));
  const read = (index: number) => [0, 1, 2].map((channel) => parseInt(tint.colours.slice(index * 6 + channel * 2, index * 6 + channel * 2 + 2), 16) / 255);
  const [a, b] = [read(Math.floor(at)), read(Math.min(count - 1, Math.floor(at) + 1))];
  const k = at - Math.floor(at);
  return [0, 1, 2].map((channel) => a[channel]! + (b[channel]! - a[channel]!) * k) as [number, number, number];
}

/**
 * A film that can be walked through on the media floor (tools/content/films.ts, WALKS): an excerpt of
 * it, and what was measured of that excerpt from its file.
 */
export interface Walk {
  readonly slug: string;
  /** The excerpt, in seconds into the film. */
  readonly from: number;
  readonly to: number;
  /** Its frames on one sheet, evenly through it, row after row; and the frame the main screen rests on. */
  readonly sheet: string;
  readonly still: string;
  readonly frames: number;
  readonly columns: number;
  readonly rows: number;
  /** What runs along the strip, a base-36 figure a column: how loud the film is, or — for one with no sound — how much its picture moves. */
  readonly trace: string;
  readonly traces: "sound" | "motion";
  /** The hard cuts inside the excerpt, each looked at (seconds into the film); none for a film that is one take. */
  readonly cuts: readonly number[];
}

/** What the light site's page of the films says of them, and its call under them. */
export interface FilmWords {
  /** "Made of code," */
  readonly title: Localized;
  /** "from the first frame to the last" */
  readonly highlight: Localized;
  readonly sub: Localized;
  /** "Made with" */
  readonly madeWith: Localized;
  readonly call: { readonly title: Localized; readonly message: Localized; readonly button: Localized };
  /** The films that can be walked through on the media floor, the first the one the room opens on. */
  readonly walks: readonly Walk[];
  /**
   * The video wall over the Content Wall: one picture holding `frames` frames of each film, in
   * `order` (the programme's), row after row of `columns` upright cells. Null where no film is.
   */
  readonly wall: { readonly atlas: string; readonly columns: number; readonly rows: number; readonly frames: number; readonly order: readonly string[] } | null;
  /** The skill the films are made with, public on GitHub, as its own repository describes it. */
  readonly skill: {
    readonly name: string;
    readonly url: string;
    readonly description: Localized;
    /** As its repository says: its version, its licence, what kind of thing it is, six things it does, the order it works in, the tools it runs or guides. */
    readonly version: string;
    readonly licence: string;
    readonly kind: Localized;
    readonly does: readonly Localized[];
    readonly flow: readonly Localized[];
    readonly tools: readonly string[];
  };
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
  /**
   * What the light site answers to the questions somebody asks before hiring, in its own words;
   * null where it does not answer. `unanswered` is what it says of a question that depends on
   * the project. See src/data/lounge.ts.
   */
  readonly answers: {
    readonly time: Localized | null;
    readonly tech: Localized | null;
    readonly budget: Localized | null;
    readonly payment: Localized | null;
    readonly support: Localized | null;
    readonly maintenance: Localized | null;
    readonly hire: Localized | null;
    readonly unanswered: Localized;
  };
  /** The light site's call where somebody decides: its question, and the line under it. */
  readonly call: { readonly title: Localized; readonly sub: Localized };
  /** The guarantees it lists there: each already offered, none a price or a testimonial. */
  readonly trust: readonly Localized[];
  /** Who is being hired, in the light site's words. */
  readonly about: { readonly title: Localized; readonly body: Localized };
}

/** The floors whose walls carry pieces of work. */
export type GalleryId = "projects" | "sketches" | "lab";

interface Portfolio {
  /** What the light site calls the parts of a case that the panels here show too. */
  readonly labels: { readonly built: Localized; readonly more: Localized };
  readonly floors: Readonly<Record<GalleryId, readonly Work[]>> & { readonly media: readonly Clip[] };
  readonly films: FilmWords;
  readonly office: Office;
}

export const PORTFOLIO = raw as unknown as Portfolio;

export const isGallery = (id: string): id is GalleryId => id === "projects" || id === "sketches" || id === "lab";

export const worksOf = (floor: GalleryId): readonly Work[] => PORTFOLIO.floors[floor];
export const CLIPS: readonly Clip[] = PORTFOLIO.floors.media;
export const OFFICE: Office = PORTFOLIO.office;
export const CASE_LABELS = PORTFOLIO.labels;

export const FILMS: FilmWords = PORTFOLIO.films;

export const clipBySlug = (slug: string): Clip | undefined => CLIPS.find((clip) => clip.slug === slug);

/** The films that can be walked through on the media floor's strip, each with its film: the first is the one the room opens on. */
export const WALKS: readonly (Walk & { readonly clip: Clip })[] = FILMS.walks.flatMap((walk) => {
  const clip = clipBySlug(walk.slug);
  return clip ? [{ ...walk, clip }] : [];
});

export const walkBySlug = (slug: string | null): (Walk & { readonly clip: Clip }) | undefined => WALKS.find((walk) => walk.slug === slug);

/** The film `step` places after `slug` in the floor's programme (before it, for a negative step), round again at the ends. */
export function clipAfter(slug: string | null, step: number): Clip | undefined {
  if (CLIPS.length === 0) return undefined;
  const at = slug ? CLIPS.findIndex((clip) => clip.slug === slug) : -1;
  const from = at < 0 ? (step > 0 ? -1 : 0) : at;
  return CLIPS[(((from + step) % CLIPS.length) + CLIPS.length) % CLIPS.length];
}
