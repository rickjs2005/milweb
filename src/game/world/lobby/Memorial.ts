import type { Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { HQ } from "@/game/world/layout";
import { body, disposeWallText, fit, INK, paintedTexture, track, wallText, type Fonts } from "@/game/world/text";

/** A sentence somebody said, as the dictionaries carry it (`memorial` and `sentences`). */
export interface MemorialWords {
  /** The sentence, in the visitor's language. */
  readonly quote: string;
  /** As it was said, when that is another language; null when `quote` already is the original. */
  readonly original: string | null;
  readonly author: string;
  /** Where and when it was said. */
  readonly source: string;
}

/** What the slab says: a title of the house's own, which quotes nobody, and that there is something to read. */
export interface MemorialSign {
  readonly headline: string;
  readonly read: string;
}

/**
 * The field the words are set in: the near end of the slab, over the sofa that stands against it. Until 24 Dec 2026 they ran
 * along the head of it, behind the miniature, and the two were read as one thing: the sentence is the reading corner's.
 *   near    from the slab's near end to where the line ends (metres); `foot` is how high the field begins over the floor:
 *           at the height of the eyes, a hand over the sofa. (Higher, it came down over the name of the place, in the corner
 *           of the screen, for whoever stood before the miniature. And longer, its last letter looked in at the edge of the
 *           picture of the open miniature, on a wide screen.)
 */
export const FIELD = { near: 0.12, width: 2.4, foot: 1.16, height: 1 } as const;
const PIXELS_PER_METRE = 300;

/**
 * The head of the slab of dark stone by the waiting area (23 Dec 2026). It carried a whole paragraph, and each of
 * the other walls one more: four things to read at once, round a visitor who had just come in. Now it has one
 * line, with room about it, and says that the rest is there for whoever wants it: the four sentences, each with
 * its author, its source and what was actually said, one at a time (interface/play/LobbyPanels.tsx, Reflections).
 */
export function createMemorial(words: MemorialSign, fonts: Fonts): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const { reception, memorial, podium } = HQ;
  const { width, height } = FIELD;
  const pxWidth = Math.round(width * PIXELS_PER_METRE);
  const pxHeight = Math.round(height * PIXELS_PER_METRE);

  const texture = paintedTexture(pxWidth, pxHeight, (ctx) => {
    ctx.fillStyle = INK.paper;
    track(ctx, -1);
    const size = fit(ctx, words.headline, pxWidth, 104, 56, (at) => body(at, fonts, 500));
    ctx.fillText(words.headline, 0, size);
    ctx.fillStyle = INK.signal;
    ctx.fillRect(0, size + 46, 84, 6);
    ctx.fillStyle = INK.ash;
    ctx.font = body(38, fonts, 500);
    track(ctx, 0);
    ctx.fillText(words.read, 0, size + 116);
  });

  const mesh = wallText(texture, width, height);
  mesh.name = "Memorial";
  mesh.position.set(-reception.halfWidth + memorial.thickness + 0.012, podium.height + FIELD.foot + height / 2, memorial.nearZ - FIELD.near - width / 2);
  // The slab's face looks into the room: +x.
  mesh.rotation.y = Math.PI / 2;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export const disposeMemorial = disposeWallText;
