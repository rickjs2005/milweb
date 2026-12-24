import { worksOf, type Work } from "@/data/portfolio";
import { canonicalTech } from "@/data/tech";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/types";

/**
 * Everything the Neural Core knows of anything: the six projects of the Lab, each by the five fields
 * written here and no others. They come from the building's own catalogue (data/portfolio.ts, what the
 * site publishes), copied one by one, so that a field added there is not shown here until somebody
 * writes it down. The core reads nothing else: no folder, no conversation, no record of work, no key
 * and no count of anything. Its other points are the sculpture's and stand for nothing.
 */
export interface CorePiece {
  /** Its name in the catalogue: what the gallery is asked for. */
  readonly id: string;
  /** Its title and, where the gallery gives it a second line, that. */
  readonly title: string;
  readonly subtitle: string | null;
  /** One sentence of what it is, the catalogue's own. */
  readonly line: string;
  /** What it was made with, as the catalogue says it, one name for each technology. */
  readonly technologies: readonly string[];
  /** Where "see it in the gallery" goes. */
  readonly destination: { readonly place: "lab"; readonly match: string };
}

/** The six, in the catalogue's order: a project's place in this list is its number, and its light's in every shape. */
export function corePieces(locale: Locale, names: Pick<Dictionary["showcase"], "pieces">, works: readonly Work[] = worksOf("lab")): CorePiece[] {
  return works.map((work) => {
    const own = names.pieces[work.slug];
    return {
      id: work.slug,
      title: own?.name ?? work.title,
      subtitle: own?.subtitle ?? null,
      line: work.tagline[locale],
      technologies: [...new Set(work.stack.flatMap(canonicalTech))],
      destination: { place: "lab", match: work.slug },
    };
  });
}

/** Every technology the six were made with, once, in the order they are first named: its place in this list is its light's on the helix. */
export function coreTechnologies(pieces: readonly Pick<CorePiece, "technologies">[]): string[] {
  return [...new Set(pieces.flatMap((piece) => piece.technologies))];
}

/** Which of the six were made with a technology, by their places. */
export function madeWith(pieces: readonly Pick<CorePiece, "technologies">[], technology: string): number[] {
  return pieces.flatMap((piece, index) => (piece.technologies.includes(technology) ? [index] : []));
}

/** How many technologies there are, for the scene, which has no language. */
export const TECHNOLOGIES = coreTechnologies(worksOf("lab").map((work) => ({ technologies: [...new Set(work.stack.flatMap(canonicalTech))] })));
