import { worksOf, type GalleryId } from "./portfolio";

/**
 * What the building's pieces were made with, as one map: every technology named in a piece's
 * stack (the light site's, or its repository's), and every piece that uses it. The Lab shows it
 * as the core of the room; nothing here is typed by hand but the way names are written.
 */

/**
 * The same technology, named as each project's page names it ("Next.js 16", "Tailwind v4",
 * "GSAP ScrollTrigger"), under one name. A version is not a different technology; a plugin of
 * one is that one.
 */
const ALIASES: readonly (readonly [RegExp, string])[] = [
  [/^next\.?js( \d+)?$/i, "Next.js"],
  [/^react( \d+)?$/i, "React"],
  [/^tailwind( css)?( v?\d+)?$/i, "Tailwind CSS"],
  [/^(gsap( scrolltrigger)?|scrolltrigger)$/i, "GSAP"],
  [/^(react three fiber|r3f)$/i, "React Three Fiber"],
  [/^react-postprocessing$/i, "Postprocessing"],
];

/** The technologies a stack entry names: one, or two where a page writes two as one ("Three.js · R3F"). */
export function canonicalTech(entry: string): string[] {
  return entry
    .split(" · ")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => ALIASES.find(([pattern]) => pattern.test(part))?.[1] ?? part);
}

export interface TechNode {
  readonly name: string;
  /** How many of the building's pieces use it. */
  readonly count: number;
  /** Which, by slug, in the order they hang. */
  readonly pieces: readonly string[];
}

export interface PieceNode {
  readonly slug: string;
  readonly title: string;
  /** The first floor it hangs on (a piece of the Lab may hang on the Projects floor too). */
  readonly floor: GalleryId;
  readonly techs: readonly string[];
}

export interface TechGraph {
  /** Most used first; a tie in the order of the name. */
  readonly techs: readonly TechNode[];
  /** Every piece once. */
  readonly pieces: readonly PieceNode[];
}

/** The map of the building's pieces and what they were made with. */
export function techGraph(floors: readonly GalleryId[] = ["projects", "sketches", "lab"]): TechGraph {
  const pieces: PieceNode[] = [];
  const seen = new Set<string>();
  for (const floor of floors) {
    for (const work of worksOf(floor)) {
      if (seen.has(work.slug)) continue;
      seen.add(work.slug);
      const techs = [...new Set(work.stack.flatMap(canonicalTech))];
      pieces.push({ slug: work.slug, title: work.title, floor, techs });
    }
  }
  const users = new Map<string, string[]>();
  for (const piece of pieces) {
    for (const tech of piece.techs) users.set(tech, [...(users.get(tech) ?? []), piece.slug]);
  }
  const techs = [...users.entries()]
    .map(([name, slugs]) => ({ name, count: slugs.length, pieces: slugs }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { techs, pieces };
}

export const TECH: TechGraph = techGraph();

export const techByName = (name: string): TechNode | undefined => TECH.techs.find((tech) => tech.name === name);
export const pieceBySlug = (slug: string): PieceNode | undefined => TECH.pieces.find((piece) => piece.slug === slug);

/** A name as a test id or a key: "Three.js" is "three-js". */
export const techId = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
