import type { Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { HQ } from "@/game/world/layout";
import { body, disposeWallText, fit, INK, label, paintedTexture, track, wallText, type Fonts } from "@/game/world/text";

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

/** The field the words are set in: the head of the slab, over the miniature that stands before it. */
const FIELD = { side: 0.63, top: 0.66, height: 1.75 };
const PIXELS_PER_METRE = 200;

/**
 * The head of the slab of dark stone by the waiting area (23 Dec 2026). It carried a whole paragraph, and each of
 * the other walls one more: four things to read at once, round a visitor who had just come in. Now it has one
 * line, with room about it, and says that the rest is there for whoever wants it: the four sentences, each with
 * its author, its source and what was actually said, one at a time (interface/play/LobbyPanels.tsx, Reflections).
 */
export function createMemorial(words: MemorialSign, fonts: Fonts): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const { reception, memorial } = HQ;
  const width = memorial.nearZ - memorial.farZ - FIELD.side * 2;
  const pxWidth = Math.round(width * PIXELS_PER_METRE);
  const pxHeight = Math.round(FIELD.height * PIXELS_PER_METRE);

  const texture = paintedTexture(pxWidth, pxHeight, (ctx) => {
    ctx.fillStyle = INK.paper;
    track(ctx, -2);
    const size = fit(ctx, words.headline, pxWidth * 0.86, 106, 60, (at) => body(at, fonts, 500));
    ctx.fillText(words.headline, 0, size);
    ctx.fillStyle = INK.signal;
    ctx.fillRect(0, size + 62, 74, 4);
    ctx.fillStyle = INK.ash;
    ctx.font = label(30, fonts);
    track(ctx, 6);
    ctx.fillText(words.read.toUpperCase(), 0, size + 122);
  });

  const mesh = wallText(texture, width, FIELD.height);
  mesh.name = "Memorial";
  mesh.position.set(-reception.halfWidth + memorial.thickness + 0.012, memorial.top - FIELD.top - FIELD.height / 2, (memorial.nearZ + memorial.farZ) / 2);
  // The slab's face looks into the room: +x.
  mesh.rotation.y = Math.PI / 2;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export const disposeMemorial = disposeWallText;
