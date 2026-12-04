import {
  Color,
  Group,
  InstancedMesh,
  LinearSRGBColorSpace,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type CanvasTexture,
} from "three";
import type { CommitYear } from "@/data/office";
import type { CommitField } from "@/game/world/places";
import { body, disposeWallText, heading, INK, label, paintedTexture, track, wallText, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";

/**
 * The wall of commits: Rick's year on GitHub as a field of squares of light on steel — a square
 * a day, a column a week, the oldest week on the left, as the profile draws it. A day nothing
 * was pushed is a square of the steel's own dark; the more a day had, the more of the
 * building's one colour its square burns with. Over the field, how many contributions the year
 * had; under it, the months.
 *
 * What it shows is a file (src/data/commits.json: the public calendar, as GitHub showed it on
 * the day the file names): the building asks GitHub for nothing.
 */

/** What is written on the steel, in the visitor's language (dictionary: `office.commits`). */
export interface CommitWords {
  readonly label: string;
  readonly total: (count: string) => string;
  readonly less: string;
  readonly more: string;
  readonly asOf: (date: string) => string;
}

/** A day of the year, as a square of the field. */
export interface CommitCell {
  /** The week it is in, from the oldest (0), and the day of that week, from Sunday (0). */
  readonly column: number;
  readonly row: number;
  /** GitHub's own five shades, 0 (nothing) to 4. */
  readonly level: number;
  readonly count: number;
  readonly date: string;
}

const DAY = 86_400_000;

/** The year as a calendar: a column a week, Sunday at the top, the oldest week on the left. */
export function commitCells(year: CommitYear): { cells: CommitCell[]; weeks: number } {
  const first = Date.parse(`${year.from}T00:00:00Z`);
  const lead = new Date(first).getUTCDay();
  const cells = year.counts.map((count, index) => {
    const slot = index + lead;
    return {
      column: Math.floor(slot / 7),
      row: slot % 7,
      level: year.levels[index] ?? 0,
      count,
      date: new Date(first + index * DAY).toISOString().slice(0, 10),
    };
  });
  return { cells, weeks: cells.length > 0 ? cells.at(-1)!.column + 1 : 0 };
}

/** Where a square's middle is on the wall: along it, and above the floor of its room. */
export function cellSpot(field: CommitField, weeks: number, cell: { column: number; row: number }): { x: number; y: number } {
  const middle = (field.pane.x0 + field.pane.x1) / 2;
  return { x: middle + (cell.column - (weeks - 1) / 2) * field.pitch, y: field.top - cell.row * field.pitch };
}

const SIGNAL = new Color().setStyle(INK.signal, SRGBColorSpace);
/** How much of the one colour each of the five shades burns with; the first is the steel's dark, a little lifted. */
const BURN = [0, 0.16, 0.36, 0.64, 1] as const;
const EMPTY = new Color().setRGB(0.03, 0.029, 0.028, LinearSRGBColorSpace);
export const COMMIT_SHADES: readonly Color[] = BURN.map((burn) => (burn === 0 ? EMPTY.clone() : EMPTY.clone().lerp(SIGNAL, burn)));

/** The year lights up from its oldest week to its newest in this long (seconds), once. */
const REVEAL_SECONDS = 2.6;
/** How many weeks wide the edge of that light is. */
const REVEAL_EDGE = 7;
/** Pixels to the metre of what is written on the steel. */
const DENSITY = 300;

/**
 * Independent of React; whoever owns it adds `root` to the scene and calls `update` once a
 * frame. `still` is for a visitor who asked for less motion: the year is then simply there.
 */
export class CommitWall {
  readonly root = new Group();
  /** What it writes, so it can be sent to the GPU before the doors open. */
  readonly textures: CanvasTexture[] = [];
  private readonly squares: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly cells: readonly CommitCell[];
  private readonly weeks: number;
  private readonly written: ReturnType<typeof wallText>;
  private readonly scratch = new Color();
  /** How much of the year is lit, 0..1. */
  private lit: number;

  constructor(field: CommitField, level: number, year: CommitYear, words: CommitWords, locale: Locale, fonts: Fonts, still: boolean) {
    this.root.name = "CommitWall";
    const { cells, weeks } = commitCells(year);
    this.cells = cells;
    this.weeks = weeks;
    this.lit = still ? 1 : 0;

    const material = new MeshBasicMaterial({
      toneMapped: false,
      // A few millimetres in front of the steel, and drawn nearer than it from across the room.
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.squares = new InstancedMesh(new PlaneGeometry(field.cell, field.cell), material, cells.length);
    this.squares.name = "Commits";
    const place = new Matrix4();
    cells.forEach((cell, index) => {
      const spot = cellSpot(field, weeks, cell);
      this.squares.setMatrixAt(index, place.makeTranslation(spot.x, level + spot.y, field.pane.z + 0.006));
    });
    this.squares.instanceMatrix.needsUpdate = true;
    this.paint();
    this.squares.computeBoundingSphere();
    this.root.add(this.squares);

    const texture = this.write(field, year, words, locale, fonts);
    this.written = wallText(texture, field.pane.x1 - field.pane.x0, field.pane.y1 - field.pane.y0);
    this.written.name = "CommitWords";
    this.written.position.set((field.pane.x0 + field.pane.x1) / 2, level + (field.pane.y0 + field.pane.y1) / 2, field.pane.z + 0.008);
    this.written.updateMatrix();
    this.written.matrixAutoUpdate = false;
    this.root.add(this.written);
    this.textures.push(texture);
  }

  /** How much of the year is lit, 0..1: tests and tools read it. */
  get shown(): number {
    return this.lit;
  }

  /** Every square in the shade it has now: its own, if the light has reached its week. */
  private paint(): void {
    const reach = this.lit * (this.weeks + REVEAL_EDGE);
    this.cells.forEach((cell, index) => {
      const arrived = MathUtils.smoothstep(reach - cell.column, 0, REVEAL_EDGE);
      this.scratch.copy(COMMIT_SHADES[0]!).lerp(COMMIT_SHADES[cell.level] ?? COMMIT_SHADES[0]!, arrived);
      this.squares.setColorAt(index, this.scratch);
    });
    if (this.squares.instanceColor) this.squares.instanceColor.needsUpdate = true;
  }

  /**
   * What is written over and under the field: whose year it is and how many contributions it
   * had, the scale of shades, the months under the weeks they begin in, and the day the
   * picture was taken.
   */
  private write(field: CommitField, year: CommitYear, words: CommitWords, locale: Locale, fonts: Fonts): CanvasTexture {
    const px = (metres: number) => Math.round(metres * DENSITY);
    const { pane, pitch, cell } = field;
    const width = px(pane.x1 - pane.x0);
    const height = px(pane.y1 - pane.y0);
    const along = (x: number) => px(x - pane.x0);
    const down = (y: number) => px(pane.y1 - y);
    const first = cellSpot(field, this.weeks, { column: 0, row: 0 });
    const last = cellSpot(field, this.weeks, { column: this.weeks - 1, row: 6 });
    const left = along(first.x - cell / 2);
    const right = along(last.x + cell / 2);
    const count = new Intl.NumberFormat(locale).format(year.total);
    const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const month = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
    const tidy = (text: string) => text.replace(/\./g, "").toUpperCase();

    return paintedTexture(width, height, (ctx) => {
      // Whose year: small capitals in the one colour, as over a floor's name.
      const head = down(first.y + cell / 2);
      ctx.fillStyle = INK.signal;
      ctx.font = label(px(0.062), fonts);
      track(ctx, 5);
      ctx.fillText(`${words.label} · @${year.login}`.toUpperCase(), left, Math.round(head * 0.36));
      // How many: the number is the heading, what it counts runs after it.
      ctx.fillStyle = INK.paper;
      ctx.font = heading(px(0.17), fonts);
      track(ctx, -2);
      const baseline = Math.round(head * 0.83);
      const said = words.total(count);
      const cut = said.indexOf(count);
      const number = cut === 0 ? count : "";
      const rest = cut === 0 ? said.slice(count.length) : said;
      if (number) ctx.fillText(number, left, baseline);
      const indent = number ? ctx.measureText(number).width + px(0.05) : 0;
      ctx.fillStyle = INK.ash;
      ctx.font = body(px(0.085), fonts);
      track(ctx, 0);
      ctx.fillText(rest.trim(), left + indent, baseline);

      // The scale, at the right: less, the five shades, more.
      ctx.font = label(px(0.05), fonts);
      track(ctx, 3);
      const more = words.more.toUpperCase();
      const less = words.less.toUpperCase();
      const square = px(cell * 0.8);
      const gap = px(0.03);
      let x = right - ctx.measureText(more).width;
      ctx.fillStyle = INK.ash;
      ctx.fillText(more, x, baseline);
      for (let shade = COMMIT_SHADES.length - 1; shade >= 0; shade -= 1) {
        x -= square + gap;
        ctx.fillStyle = `#${COMMIT_SHADES[shade]!.getHexString(SRGBColorSpace)}`;
        ctx.fillRect(x, baseline - square + 2, square, square);
        if (shade === 0) {
          ctx.strokeStyle = INK.smoke;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, baseline - square + 2.5, square - 1, square - 1);
        }
      }
      ctx.fillStyle = INK.ash;
      ctx.fillText(less, x - gap - ctx.measureText(less).width, baseline);

      // The months, under the week each begins in.
      const foot = down(last.y - cell / 2) + px(0.115);
      ctx.fillStyle = INK.ash;
      let previous = -1;
      let lastAt = -Infinity;
      for (let column = 0; column < this.weeks; column += 1) {
        const opens = this.cells.find((candidate) => candidate.column === column);
        if (!opens) continue;
        const date = new Date(`${opens.date}T00:00:00Z`);
        const which = date.getUTCMonth();
        if (which === previous) continue;
        previous = which;
        const at = along(cellSpot(field, this.weeks, { column, row: 0 }).x - cell / 2);
        // A month that begins in the year's first days would sit on top of the next one's name.
        if (at - lastAt < px(pitch * 3)) continue;
        ctx.fillText(tidy(month.format(date)), at, foot);
        lastAt = at;
      }
      // The day the picture was taken.
      const taken = tidy(words.asOf(day.format(new Date(`${year.fetched}T00:00:00Z`))));
      ctx.fillStyle = INK.smoke;
      ctx.fillText(taken, right - ctx.measureText(taken).width, foot + px(0.1));
    });
  }

  /**
   * One frame. `awake` is whether somebody is in the room to see: the year lights up, once,
   * from the moment they are.
   */
  update(delta: number, awake: boolean): void {
    if (this.lit >= 1 || !awake) return;
    this.lit = Math.min(1, this.lit + delta / REVEAL_SECONDS);
    this.paint();
  }

  dispose(): void {
    this.squares.geometry.dispose();
    this.squares.material.dispose();
    this.squares.dispose();
    disposeWallText(this.written);
    this.textures.length = 0;
    this.root.clear();
  }
}
