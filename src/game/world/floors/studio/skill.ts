import type { Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import type { Localized } from "@/data/portfolio";
import type { CanvasTexture } from "three";
import { body, fit, heading, INK, label, paintedTexture, repaint, track, wallText, wrap, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";

/** The words of the skill's board. */
export interface SkillWords {
  readonly flow: string;
  readonly tools: string;
}

/** The skill, as its repository describes it: what the Editing Technology station's board says. */
export interface SkillInfo {
  readonly name: string;
  readonly url: string;
  readonly version: string;
  readonly licence: string;
  readonly kind: Localized;
  readonly flow: readonly Localized[];
  readonly tools: readonly string[];
}

/** Where the board hangs: its middle on the wall behind it (it looks along +z), and its size. */
export interface BoardPlace {
  readonly x: number;
  readonly z: number;
  readonly centre: number;
  readonly width: number;
  readonly height: number;
}

/** How many pixels a metre it is painted at. */
const PIXELS = 200;

/**
 * The board of the skill the films are made with: the skill's name, its version and licence, what kind
 * of thing it is, the order it works in (a row of steps), the tools it runs or guides, and where
 * it is. What it does in full is in its panel, opened from the station.
 */
export interface SkillBoard {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** Lights some of its steps, the rest going down — or, with null, none more than another. */
  light(steps: readonly number[] | null): void;
}

export function skillBoard(place: BoardPlace, level: number, skill: SkillInfo, words: SkillWords, locale: Locale, fonts: Fonts): SkillBoard {
  const { width, height } = place;
  // Everything on it was drawn for a board two metres tall: a lower one's is the same, smaller.
  const px = (metres: number) => Math.round(metres * PIXELS * (height / 2));
  const metres = (value: number) => Math.round(value * PIXELS);
  const paint = (lit: readonly number[] | null) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(21,19,17,0.92)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = INK.signal;
    ctx.fillRect(0, 0, w, px(0.025));
    const margin = px(0.2);
    const column = w * 0.44;
    // Left: its name, version and licence, what it is, and where it is.
    ctx.fillStyle = INK.paper;
    const size = fit(ctx, skill.name.toUpperCase(), column - margin - px(0.12), px(0.3), px(0.16), (pixels) => heading(pixels, fonts));
    track(ctx, -px(0.004));
    ctx.fillText(skill.name.toUpperCase(), margin, px(0.25) + size);
    ctx.fillStyle = INK.signal;
    ctx.font = label(px(0.1), fonts);
    track(ctx, px(0.015));
    ctx.fillText(`v${skill.version} · ${skill.licence}`, margin, px(0.25) + size + px(0.22));
    ctx.fillStyle = INK.ash;
    ctx.font = body(px(0.1), fonts);
    track(ctx, 0);
    let y = px(0.25) + size + px(0.48);
    for (const line of wrap(ctx, skill.kind[locale], column - margin, 4)) {
      ctx.fillText(line, margin, y);
      y += px(0.15);
    }
    ctx.fillStyle = INK.signal;
    track(ctx, px(0.004));
    fit(ctx, skill.url.replace(/^https:\/\//, ""), column - margin - px(0.12), px(0.095), px(0.06), (pixels) => label(pixels, fonts));
    ctx.fillText(skill.url.replace(/^https:\/\//, ""), margin, h - px(0.18));
    // Right: the order it works in, step by step, and the tools.
    const x0 = column + px(0.1);
    ctx.fillStyle = INK.smoke;
    ctx.font = label(px(0.09), fonts);
    track(ctx, px(0.02));
    ctx.fillText(words.flow.toUpperCase(), x0, px(0.34));
    const perRow = 4;
    const cell = { w: (w - x0 - margin) / perRow, h: px(0.42) };
    skill.flow.forEach((step, index) => {
      const row = Math.floor(index / perRow);
      const col = index % perRow;
      const cx = x0 + col * cell.w;
      const cy = px(0.48) + row * (cell.h + px(0.12));
      const on = lit?.includes(index) ?? false;
      ctx.globalAlpha = lit && !on ? 0.38 : 1;
      if (on) {
        ctx.fillStyle = "rgba(255,79,0,0.24)";
        ctx.fillRect(cx, cy, cell.w - px(0.14), cell.h);
      }
      ctx.strokeStyle = on || (!lit && (index === 0 || index === skill.flow.length - 1)) ? INK.signal : "#3a3631";
      ctx.lineWidth = on ? 5 : 2;
      ctx.strokeRect(cx, cy, cell.w - px(0.14), cell.h);
      ctx.fillStyle = INK.signal;
      ctx.font = label(px(0.075), fonts);
      ctx.fillText(String(index + 1).padStart(2, "0"), cx + px(0.06), cy + px(0.13));
      ctx.fillStyle = INK.paper;
      ctx.font = body(px(0.1), fonts, 600);
      track(ctx, 0);
      ctx.fillText(step[locale], cx + px(0.06), cy + px(0.32));
      track(ctx, px(0.02));
      // An arrow to the next step, on the same row.
      if (col < perRow - 1 && index < skill.flow.length - 1) {
        ctx.fillStyle = INK.smoke;
        ctx.fillRect(cx + cell.w - px(0.13), cy + cell.h / 2 - 1, px(0.12), 2);
      }
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = INK.smoke;
    ctx.font = label(px(0.09), fonts);
    ctx.fillText(words.tools.toUpperCase(), x0, h - px(0.42));
    ctx.fillStyle = INK.paper;
    track(ctx, px(0.004));
    fit(ctx, skill.tools.join(" · "), w - x0 - margin, px(0.1), px(0.06), (pixels) => label(pixels, fonts));
    ctx.fillText(skill.tools.join(" · "), x0, h - px(0.22));
  };
  const texture: CanvasTexture = paintedTexture(metres(width), metres(height), paint(null));
  const board = wallText(texture, width, height);
  board.name = "SkillBoard";
  board.position.set(place.x, level + place.centre, place.z);
  board.updateMatrix();
  board.matrixAutoUpdate = false;
  let now = "";
  return {
    mesh: board,
    light(steps) {
      const asked = steps ? steps.join() : "";
      if (asked === now) return;
      now = asked;
      repaint(texture, paint(steps && steps.length > 0 ? steps : null));
    },
  };
}
