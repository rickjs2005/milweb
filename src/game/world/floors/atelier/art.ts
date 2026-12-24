import type { ArtId } from "@/data/atelier";

/**
 * The atelier's illustrations (Rick's package of 21 Dec 2026, "Acabamento da Sala de Rascunho"): two
 * pictures of 1536 by 1024, six drawings in each on a white ground, 512 a side. The sheets on the
 * wall and the notebooks draw them over their own ivory paper by multiplication, so the white goes
 * and the ink stays. The two pictures are asked for once, when the floor is entered, and serve the
 * whole room; one that does not come is asked for again the next time, and what wanted it keeps the
 * drawing it had before (sheets.ts).
 */

const SIDE = 512;
const SIZE = { width: SIDE * 3, height: SIDE * 2 } as const;

type Sheet = "a" | "b";
const FILE: Readonly<Record<Sheet, string>> = { a: "/atelier/folhas-a.webp", b: "/atelier/folhas-b.webp" };

/** Where each drawing is: its picture, its column and its row. */
export const ART: Readonly<Record<ArtId, readonly [Sheet, number, number]>> = {
  estadio: ["a", 0, 0],
  navio: ["a", 1, 0],
  caixa: ["a", 2, 0],
  orbita: ["a", 0, 1],
  dragao: ["a", 1, 1],
  "nova-york": ["a", 2, 1],
  trofeu: ["b", 0, 0],
  mundos: ["b", 1, 0],
  cidade: ["b", 2, 0],
  cafe: ["b", 0, 1],
  atlas: ["b", 1, 1],
  arara: ["b", 2, 1],
};

/** A drawing ready to be drawn: its picture, decoded, and its corner in it. */
export interface Art {
  readonly image: HTMLImageElement;
  readonly x: number;
  readonly y: number;
}

const asked = new Map<Sheet, Promise<HTMLImageElement>>();

function load(sheet: Sheet): Promise<HTMLImageElement> {
  const before = asked.get(sheet);
  if (before) return before;
  const image = new Image();
  const coming = new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`atelier: ${FILE[sheet]} did not come`));
    image.src = FILE[sheet];
  })
    // Decoded off the frame that first draws it, where the browser can.
    .then(() => image.decode?.().catch(() => undefined))
    .then(() => {
      if (image.naturalWidth !== SIZE.width || image.naturalHeight !== SIZE.height) throw new Error(`atelier: ${FILE[sheet]} is not ${SIZE.width} by ${SIZE.height}`);
      return image;
    });
  asked.set(sheet, coming);
  coming.catch(() => asked.delete(sheet));
  return coming;
}

/** A drawing, once its picture is here. Rejects when it does not come. */
export async function loadArt(id: ArtId): Promise<Art> {
  const [sheet, column, row] = ART[id];
  return { image: await load(sheet), x: column * SIDE, y: row * SIDE };
}

/** Draws it in a square over paper already painted there (or, `over` false, by itself on a clear canvas). */
export function drawArt(ctx: CanvasRenderingContext2D, art: Art, x: number, y: number, side: number, over = true): void {
  ctx.save();
  if (over) ctx.globalCompositeOperation = "multiply";
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(art.image, art.x, art.y, SIDE, SIDE, x, y, side, side);
  ctx.restore();
}
