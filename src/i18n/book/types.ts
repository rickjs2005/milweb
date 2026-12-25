/**
 * What the studio's notebook says (24 Dec 2026, Rick's brief "Fachada e térreo", 07): it lies open on the reading table of
 * the lobby, and is read on the screen (interface/play/StudioBook.tsx). Three pages on how the building was drawn, each a
 * drawing worked out from the building's own measures (game/world/layout/drawing.ts) and what of it can be seen from where
 * the visitor is. The sentences in its other part, "Previous", "Next" and "1 of 3" are the lobby's (`lobby.reflections`).
 */
export interface BookPage {
  readonly title: string;
  /** Three sentences at most, each something to look at in the building itself. Nothing is said here that the code does not do. */
  readonly lines: readonly string[];
  /** The drawing, for whoever does not see it: its name, and what is in it. */
  readonly drawing: { readonly name: string; readonly description: string };
}

export interface BookWords {
  readonly title: string;
  readonly close: string;
  /** Accessible name of the two ways into the notebook, and the first of them: the building. */
  readonly parts: string;
  readonly building: string;
  /** Accessible name of the two buttons that turn its pages. */
  readonly turn: string;
  /** What each drawing is, over it with its number; and how it came to be, under it. They are studies, and say so. */
  readonly study: string;
  readonly made: string;
  /** The line of the loading screen, the same shape in volume, and the miniature open. */
  readonly pages: readonly [line: BookPage, volume: BookPage, miniature: BookPage];
  /** At the end of the last page, and the way it leads to: the floor by the name it has in the building. */
  readonly question: string;
  readonly route: (floor: string) => string;
}
