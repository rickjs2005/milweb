import { categoryById, type CategoryId } from "./categories";
import { clipBySlug, FILMS, walkBySlug, WALKS, type Clip } from "./portfolio";

/**
 * What the people of the media floor put forward, and what is known of how a film was made: all of it
 * read from the catalogue. Nothing is said of a film that its record does not say.
 */

/**
 * The film to show of a category: the one already on the strip when it is one of them (a choice made
 * is kept), else one that can be walked through, else the first on the wall. Never `not`, the one just seen.
 */
export function recommend(category: CategoryId, strip: string, not: string | null = null): Clip | null {
  const films = categoryById(category).films.filter((film) => film.video && film.slug !== not);
  return films.find((film) => film.slug === strip) ?? films.find((film) => walkBySlug(film.slug)) ?? categoryById(category).wall.find((film) => film.video && film.slug !== not) ?? films[0] ?? null;
}

/** The one after it on the wall of its category, round again at the end; null when there is no other. */
export function another(slug: string): Clip | null {
  const now = clipBySlug(slug);
  if (!now) return null;
  const { wall, films } = categoryById(now.section);
  const row = (wall.length > 1 ? wall : films).filter((film) => film.video);
  const at = row.findIndex((film) => film.slug === slug);
  const next = row[(at + 1) % row.length];
  return next && next.slug !== slug ? next : null;
}

/** What has been looked at, frame by frame, of how a film was cut: only the ones on the strip have been. */
export interface Edition {
  readonly from: number;
  readonly to: number;
  /** The cuts of that stretch (seconds into the film); none for a film that is one take. */
  readonly cuts: readonly number[];
  readonly sound: boolean;
}
export function editionOf(slug: string): Edition | null {
  const walk = WALKS.find((item) => item.slug === slug);
  return walk ? { from: walk.from, to: walk.to, cuts: walk.cuts, sound: walk.clip.sound } : null;
}

/** The steps of the studio's way of working (the board on the wall) that there is something to show of for this film: its editing, and its sound if it has one. */
export function stepsShown(slug: string): number[] {
  const edition = editionOf(slug);
  if (!edition) return [];
  const step = (name: string) => FILMS.skill.flow.findIndex((item) => item.en === name);
  return [step("Editing"), ...(edition.sound ? [step("Audio")] : [])].filter((index) => index >= 0);
}
