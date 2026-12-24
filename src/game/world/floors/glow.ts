import type { CanvasTexture } from "three";
import { INK, paintedTexture } from "@/game/world/text";

/**
 * A panel's glow: the one colour, soft round a rectangle the panel's size, clear in its middle
 * (the panel covers it), reaching `margin` past its edges. The Projects floor's featured station
 * glows the same way.
 */
export function glowPicture(width: number, height: number, margin: number): CanvasTexture {
  const px = (metres: number) => Math.round(metres * 80);
  return paintedTexture(px(width + 2 * margin), px(height + 2 * margin), (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.shadowColor = INK.signal;
    ctx.shadowBlur = px(margin * 0.7);
    ctx.strokeStyle = INK.signal;
    ctx.lineWidth = px(0.03);
    ctx.strokeRect(px(margin), px(margin), px(width), px(height));
  });
}
