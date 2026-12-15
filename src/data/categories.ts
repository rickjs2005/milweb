import { CLIPS, FILM_SECTIONS, type Clip, type FilmSection } from "./portfolio";

/**
 * The Central Audiovisual of the Media Studio (a brief Rick approved on 15 Dec 2026): the room's
 * films in five categories by what each is for, in place of the three cards of his channels.
 * YouTube, Instagram and TikTok are no longer parts of the room: they are what each film says it
 * was made for, and where it was posted (only where a record says so: `Clip.posted`).
 *
 * A category's films are the room's own, in the programme's order: nothing is listed twice and
 * no file is copied. Its panel on the wall shows a few of them, chosen to show its range.
 */
export type CategoryId = FilmSection;

export interface Category {
  readonly id: CategoryId;
  /** "01" … "05", as the wall and the gallery number them. */
  readonly number: string;
  readonly films: readonly Clip[];
  /** How long its films run together, in whole minutes. */
  readonly minutes: number;
  /** The films its panel on the wall shows, in the order its layout takes them. */
  readonly wall: readonly Clip[];
}

/**
 * The films each panel shows on the wall, in its layout's order: three fanned out for the edits,
 * one wide over four upright for the presentations, one large and four small for the commercials,
 * three phones for the content, four frames of a strip for the making-of.
 */
export const WALL_PICKS: Readonly<Record<CategoryId, readonly string[]>> = {
  edits: ["barba-negra", "quem-e-o-xerex", "cosmos"],
  apresentacoes: ["terral-filme", "vingadores-rolagem", "fala-comigo", "isso-nao-e-um-jogo", "showreel"],
  comercial: ["kavita-mineiro", "kavita-comercial", "sede-01-terreo", "site-mineiro", "hq-agencia-mineiro"],
  social: ["gojinho-voz", "binance-ataque", "cerebro-llm"],
  bastidores: ["sede-como-foi-feita-a", "sede-como-foi-feita-b", "arvore-de-natal", "sede-youtube"],
};

function category(id: CategoryId, index: number): Category {
  const films = CLIPS.filter((clip) => clip.section === id);
  const seconds = films.reduce((sum, clip) => sum + (clip.duration ?? 0), 0);
  const wall = WALL_PICKS[id].map((slug) => films.find((clip) => clip.slug === slug)).filter((clip): clip is Clip => clip !== undefined && clip.image !== null);
  return { id, number: String(index + 1).padStart(2, "0"), films, minutes: Math.round(seconds / 60), wall };
}

export const CATEGORIES: readonly Category[] = FILM_SECTIONS.map(category);

export const isCategoryId = (value: unknown): value is CategoryId => (FILM_SECTIONS as readonly unknown[]).includes(value);

export const categoryById = (id: CategoryId): Category => CATEGORIES.find((item) => item.id === id)!;
