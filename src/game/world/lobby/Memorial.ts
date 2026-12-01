import type { Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { HQ } from "@/game/world/layout";
import { body, disposeWallText, INK, label, paintedTexture, track, wallText, wrap, type Fonts } from "@/game/world/text";

/** The words on the memorial, as the dictionaries carry them (`memorial`). */
export interface MemorialWords {
  /** The sentence, in the visitor's language. */
  readonly quote: string;
  /** As it was said, when that is another language; null when `quote` already is the original. */
  readonly original: string | null;
  readonly author: string;
  /** Where and when it was said. */
  readonly source: string;
}

/** The field the words are set in: a little smaller than the slab, on every side. */
const MARGIN = { side: 0.63, top: 0.72, bottom: 0.9 };
const PIXELS_PER_METRE = 220;

/**
 * The sentence on the slab of dark stone in the lobby. Painted at run time, like every word in
 * the building, so it is in the visitor's language — with what was actually said under it.
 */
export function createMemorial(words: MemorialWords, fonts: Fonts): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const { podium, reception, memorial } = HQ;
  const width = memorial.nearZ - memorial.farZ - MARGIN.side * 2;
  const height = memorial.top - podium.height - MARGIN.top - MARGIN.bottom;
  const pxWidth = Math.round(width * PIXELS_PER_METRE);
  const pxHeight = Math.round(height * PIXELS_PER_METRE);

  const texture = paintedTexture(pxWidth, pxHeight, (ctx) => {
    // The opening mark, in the one colour.
    ctx.fillStyle = INK.signal;
    ctx.font = body(210, fonts, 800);
    ctx.fillText("“", -8, 170);

    ctx.fillStyle = INK.paper;
    ctx.font = body(72, fonts, 500);
    track(ctx, -1);
    let y = 250;
    for (const line of wrap(ctx, words.quote, pxWidth - 20, 5)) {
      ctx.fillText(line, 0, y);
      y += 94;
    }

    if (words.original) {
      y += 6;
      ctx.fillStyle = INK.smoke;
      ctx.font = `italic ${body(32, fonts)}`;
      track(ctx, 0);
      for (const line of wrap(ctx, words.original, pxWidth - 20, 3)) {
        ctx.fillText(line, 0, y);
        y += 44;
      }
    }

    ctx.fillStyle = INK.signal;
    ctx.fillRect(0, pxHeight - 96, 96, 3);
    ctx.font = label(30, fonts);
    track(ctx, 7);
    ctx.fillText(words.author.toUpperCase(), 0, pxHeight - 46);
    ctx.fillStyle = INK.ash;
    ctx.font = label(22, fonts);
    track(ctx, 3);
    ctx.fillText(words.source.toUpperCase(), 0, pxHeight - 10);
  });

  const mesh = wallText(texture, width, height);
  mesh.name = "Memorial";
  mesh.position.set(
    -reception.halfWidth + memorial.thickness + 0.012,
    podium.height + MARGIN.bottom + height / 2,
    (memorial.nearZ + memorial.farZ) / 2,
  );
  // The slab's face looks into the room: +x.
  mesh.rotation.y = Math.PI / 2;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export const disposeMemorial = disposeWallText;
