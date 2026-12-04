import type { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { faceVector, type ExhibitSpot, type ScreenSpec } from "@/game/world/places";
import { disposeWallText, INK, label, paintedTexture, repaint, track, wallText, type Fonts } from "@/game/world/text";

/**
 * The marks round a screen of the sketch room, in metres: how far the sheet they are drawn on
 * reaches past the screen's panel at the sides, how high above the floor it starts and ends, how
 * finely it is painted, and how fast the marks are drawn (levels a second; they are rubbed out
 * half as fast again).
 */
export const MARKS = { side: 0.4, foot: 0.2, head: 4.3, pixelsPerMetre: 170, rate: 1.7 } as const;

/** What is written round a screen: its number on the floor, what kind of thing it is, and what it was made with. */
export interface MarkWords {
  /** "Sketch 03". */
  readonly sheet: string;
  /** "Unofficial concept", "Personal project": what the wall says the piece is. */
  readonly kind: string;
  /** The tools it was made with: a few. */
  readonly notes: readonly string[];
}

/**
 * How much of a screen's marks is drawn a moment later: towards 0 at rest, 1 for whoever stands
 * at it, 2 while it is open.
 */
export function markLevel(now: number, wanted: number, delta: number, rate: number = MARKS.rate): number {
  if (now === wanted) return now;
  return now < wanted ? Math.min(wanted, now + rate * delta) : Math.max(wanted, now - rate * 1.5 * delta);
}

interface Marked {
  readonly slug: string;
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly texture: CanvasTexture;
  readonly words: MarkWords;
  /** How much is drawn now, and how much the picture on the wall shows. */
  level: number;
  painted: number;
}

/**
 * A sketch room is not a gallery: what hangs in it is work in progress, and the wall says so the
 * way a drawing board does. Round each screen, drawn on the concrete in pencil: the corners
 * marked, always; for whoever stands at it, the sheet's number, what kind of thing it is and
 * the screen's format, ruled in; and while the piece is open, what it was made with, noted
 * over it. The marks are drawn as one watches, and rubbed out when one walks on.
 *
 * Each screen has a sheet of its own, painted again only while its marks are changing: at rest
 * the room costs one still picture a screen. A visitor who asked for less motion gets the marks
 * whole, at once.
 */
export class SketchMarks {
  private readonly marked: Marked[] = [];

  constructor(
    private readonly screen: ScreenSpec,
    private readonly fonts: Fonts,
    private readonly still = false,
  ) {}

  /** The sheet's size on the wall: wider than the panel, from near the floor to near the ceiling. */
  private get sheet(): { width: number; height: number } {
    return { width: this.screen.panelWidth + 2 * MARKS.side, height: MARKS.head - MARKS.foot };
  }

  /**
   * The marks of one screen, standing on its wall behind its panel. `floor` is the height of the
   * room's floor. The caller adds the mesh to the scene; `dispose` frees it.
   */
  add(slug: string, spot: ExhibitSpot, floor: number, words: MarkWords): Mesh<PlaneGeometry, MeshBasicMaterial> {
    const { width, height } = this.sheet;
    const texture = paintedTexture(Math.round(width * MARKS.pixelsPerMetre), Math.round(height * MARKS.pixelsPerMetre), (ctx) => this.paint(ctx, words, 0));
    const mesh = wallText(texture, width, height);
    mesh.name = `Marks:${slug}`;
    const [nx, nz] = faceVector(spot.face);
    // On the wall itself: the panel stands in front of it, and hides what is behind it.
    mesh.position.set(spot.x + nx * 0.02, floor + (MARKS.foot + MARKS.head) / 2, spot.z + nz * 0.02);
    mesh.rotation.y = Math.atan2(nx, nz);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    this.marked.push({ slug, mesh, texture, words, level: 0, painted: 0 });
    return mesh;
  }

  /** Every sheet's texture, to send to the GPU before the doors open. */
  get textures(): CanvasTexture[] {
    return this.marked.map((item) => item.texture);
  }

  /** How much of a screen's marks is drawn (0 to 2): tests and tools read it. */
  levelOf(slug: string): number {
    return this.marked.find((item) => item.slug === slug)?.level ?? 0;
  }

  /** One frame. `focus` is the piece whose screen the visitor stands at; `open` whether its panel is open. */
  update(delta: number, focus: string | null, open: boolean): void {
    for (const item of this.marked) {
      const wanted = item.slug === focus ? (open ? 2 : 1) : 0;
      item.level = this.still ? wanted : markLevel(item.level, wanted, delta);
      if (item.level === item.painted) continue;
      item.painted = item.level;
      repaint(item.texture, (ctx) => this.paint(ctx, item.words, item.level));
    }
  }

  /** The marks, as far as `level` has them drawn. Positions are in metres from the sheet's top left corner. */
  private paint(ctx: CanvasRenderingContext2D, words: MarkWords, level: number): void {
    const S = this.screen;
    const px = (metres: number) => metres * MARKS.pixelsPerMetre;
    const standing = Math.min(1, Math.max(0, level));
    const opened = Math.min(1, Math.max(0, level - 1));
    // The panel, on this sheet: its sides, and its top and bottom from the top of the sheet.
    const left = MARKS.side;
    const right = left + S.panelWidth;
    const top = MARKS.head - (S.centre + S.panelHeight / 2);
    const bottom = MARKS.head - (S.centre - S.panelHeight / 2);
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      ctx.beginPath();
      ctx.moveTo(px(x0), px(y0));
      ctx.lineTo(px(x1), px(y1));
      ctx.stroke();
    };

    // The corners, always: fainter at rest, as pencil that has been there a while.
    ctx.lineCap = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK.graphite;
    ctx.globalAlpha = 0.42 + 0.58 * standing;
    const gap = 0.07;
    const tick = 0.24;
    for (const [x, sx] of [[left, -1], [right, 1]] as const) {
      for (const [y, sy] of [[top, -1], [bottom, 1]] as const) {
        line(x + sx * gap, y + sy * gap, x + sx * gap, y + sy * (gap + tick));
        line(x + sx * gap, y + sy * gap, x + sx * (gap + tick), y + sy * gap);
      }
    }

    if (standing > 0) {
      // Over the panel: a rule drawn from the left, the sheet's number at its start and what
      // kind of thing it is at its end.
      const rule = top - 0.34;
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK.graphite;
      line(left, rule, left + (right - left) * standing, rule);
      const size = Math.round(px(0.105));
      ctx.font = label(size, this.fonts);
      track(ctx, Math.round(size * 0.2));
      const typed = (text: string, part: number) => text.slice(0, Math.round(text.length * Math.min(1, Math.max(0, part))));
      ctx.fillStyle = INK.signal;
      ctx.textAlign = "left";
      ctx.fillText(typed(words.sheet.toUpperCase(), standing * 1.6), px(left), px(rule - 0.09));
      ctx.fillStyle = INK.ink;
      ctx.textAlign = "right";
      ctx.fillText(typed(words.kind.toUpperCase(), standing * 1.6 - 0.6), px(right), px(rule - 0.09));

      // Under it: the screen's width, as a drawing gives a measure, and its format.
      const measure = bottom + 0.2;
      const s0 = (left + right) / 2 - S.width / 2;
      const s1 = s0 + S.width;
      const reach = (S.width / 2) * standing;
      const middle = (s0 + s1) / 2;
      ctx.strokeStyle = INK.graphite;
      line(middle - reach, measure, middle + reach, measure);
      if (standing === 1) {
        line(s0, measure - 0.06, s0, measure + 0.06);
        line(s1, measure - 0.06, s1, measure + 0.06);
        ctx.fillStyle = INK.graphite;
        ctx.textAlign = "center";
        const format = `${Math.round((S.width / S.height) * 10)} : 10`;
        ctx.fillText(format, px(middle), px(measure + 0.17));
      }
    }

    if (opened > 0 && words.notes.length > 0) {
      // While the piece is open: what it was made with, noted over the rule, each note tied
      // to the panel by a short stroke. One after another, as somebody writes them.
      const rule = top - 0.34;
      const row = rule - 0.42;
      ctx.textAlign = "left";
      const step = (right - left) / words.notes.length;
      words.notes.forEach((note, index) => {
        const part = opened * words.notes.length - index;
        if (part <= 0) return;
        const x = left + step * index;
        // As large as lets the whole name stand in its column, and no smaller than can be read.
        const room = px(step - 0.24);
        let size = Math.round(px(0.1));
        for (; size > Math.round(px(0.055)); size -= 1) {
          ctx.font = label(size, this.fonts);
          track(ctx, Math.round(size * 0.16));
          if (ctx.measureText(note.toUpperCase()).width <= room) break;
        }
        ctx.font = label(size, this.fonts);
        track(ctx, Math.round(size * 0.16));
        ctx.globalAlpha = Math.min(1, part);
        ctx.fillStyle = INK.signal;
        ctx.fillRect(px(x), px(row - 0.085), px(0.07), px(0.07));
        ctx.fillStyle = INK.ink;
        ctx.fillText(note.toUpperCase().slice(0, Math.round(note.length * Math.min(1, part))), px(x + 0.14), px(row));
        ctx.strokeStyle = INK.graphite;
        ctx.lineWidth = 1.5;
        line(x + 0.035, row + 0.05, x + 0.035, row + 0.05 + (rule - row - 0.25) * Math.min(1, part));
      });
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = "left";
    ctx.globalAlpha = 1;
  }

  /** Frees the sheets. Whoever added the meshes to a scene takes them out of it. */
  dispose(): void {
    for (const item of this.marked) disposeWallText(item.mesh);
    this.marked.length = 0;
  }
}
