import type { Work } from "@/data/portfolio";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/types";
import { INTERVIEW } from "./experiments";
import type { ShowcasePiece } from "./Showcase";

/** The part of the dictionary the gallery's panel is written from. */
export type GalleryWords = Pick<Dictionary["showcase"], "how" | "position" | "pieces">;

const two = (value: number) => String(value).padStart(2, "0");

export interface PanelHead {
  /** The small line over the name: which experiment of how many. */
  readonly label: string;
  readonly title: string;
  /** A second line of the name, in italics (the film's). */
  readonly subtitle?: string;
  readonly line: string;
  readonly action: string;
}

/**
 * What the head of the panel says of an experiment — one account of it for the painting in the
 * hall (Showcase.ts) and for the interface laid on it (play/ShowcasePanel.tsx), so the two say
 * the same thing. The Academy's is its question: the panel asks it, and the sample answer is the
 * line under it. A piece the dictionary does not know (one the catalogue gained since) is
 * written from the catalogue itself.
 */
export function panelHead(work: Pick<Work, "slug" | "title" | "tagline">, index: number, total: number, words: GalleryWords, over: string, locale: Locale): PanelHead {
  const own = words.pieces[work.slug];
  const position = words.position(two(index + 1), two(total));
  if (work.slug === "llm-interview-academy" && own) {
    return { label: `${position}   ${own.name}`, title: INTERVIEW.question, line: `“${INTERVIEW.sample}”`, action: own.action };
  }
  const label = `${over.toUpperCase()} ${position}`;
  if (!own) return { label, title: work.title, line: work.tagline[locale], action: words.how };
  return { label, title: own.name, ...(own.subtitle ? { subtitle: own.subtitle } : {}), line: own.line, action: own.action };
}

/** The Lab's pieces as the gallery's panel paints them, in the visitor's language. */
export function galleryPieces(works: readonly Work[], words: GalleryWords, over: string, locale: Locale): ShowcasePiece[] {
  return works.map((work, index) => ({
    slug: work.slug,
    ...panelHead(work, index, works.length, words, over, locale),
    how: words.how,
    image: work.image,
  }));
}
