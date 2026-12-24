import { titleParts, type DrawingId } from "@/data/atelier";
import { drawArt, type Art } from "./art";
import { fit, INK, type Fonts } from "@/game/world/text";
import { hatch, seeded, stroke } from "./drawings";

/**
 * The sheets of the collection (Rick's brief of 21 Dec 2026, "Os projetos do ateliê"): ivory paper,
 * portrait, a drawing of what the piece is about in graphite with a little watercolour, its name
 * under it and a small orange tab with its number. The drawings are the room's own, made here from a
 * seed: nothing of anybody's brand, character or crest is drawn (the fan concepts are said to be fan
 * concepts on their own pages). A piece with no drawing of its own carries a print of its picture.
 *
 * Since 22 Dec 2026 a sheet carries its illustration (art.ts) over most of its width; the drawings
 * here are what it falls back on while that has not come, or when a sketch has none.
 */

type Context = CanvasRenderingContext2D;

/** The canvas a sheet is painted on: its proportions are the sheet's (SHEET in plan.ts, 0.94 by 1.14). */
export const SHEET_CANVAS = { width: 620, height: 752 } as const;

/** What a sheet says under its drawing: the piece's name, its number in the room. */
export interface SheetWords {
  readonly title: string;
  readonly number: string;
}

const GRAPHITE = "rgba(38, 36, 34, ";
const COLOURS = {
  red: "178, 39, 28",
  orange: "255, 90, 18",
  green: "47, 90, 58",
  leaf: "111, 154, 69",
  gold: "184, 146, 89",
  sepia: "107, 79, 55",
  sea: "92, 120, 132",
  ink: "28, 26, 25",
  ochre: "200, 152, 82",
  terracotta: "181, 128, 94",
} as const;
type Colour = keyof typeof COLOURS;

/** A wash of watercolour: an uneven blob, a little darker at its edge where the pigment gathers. */
function wash(ctx: Context, random: () => number, cx: number, cy: number, rx: number, ry: number, colour: Colour, alpha = 0.45): void {
  const points = 18;
  ctx.beginPath();
  for (let i = 0; i <= points; i += 1) {
    const a = (i / points) * Math.PI * 2;
    const wobble = 0.86 + random() * 0.24;
    const x = cx + Math.cos(a) * rx * wobble;
    const y = cy + Math.sin(a) * ry * wobble;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = `rgba(${COLOURS[colour]}, ${alpha.toFixed(3)})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(${COLOURS[colour]}, ${(alpha * 0.6).toFixed(3)})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/** A filled shape in watercolour along points (closed), its edge pencilled. */
function shape(ctx: Context, random: () => number, points: readonly (readonly [number, number])[], colour: Colour, alpha = 0.5, edge = 0.55): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = `rgba(${COLOURS[colour]}, ${alpha.toFixed(3)})`;
  ctx.fill();
  outline(ctx, random, points, 1.2, edge, true);
}

/** A pencil line through points. */
function outline(ctx: Context, random: () => number, points: readonly (readonly [number, number])[], weight = 1.3, strength = 0.7, closed = false): void {
  const all = closed ? [...points, points[0]!] : points;
  for (let i = 1; i < all.length; i += 1) stroke(ctx, random, all[i - 1]![0], all[i - 1]![1], all[i]![0], all[i]![1], weight, strength);
}

/** An ellipse drawn as a hand draws one: in short strokes, from `from` to `to`. */
function ring(ctx: Context, random: () => number, cx: number, cy: number, rx: number, ry: number, weight = 1.2, strength = 0.65, from = 0, to = Math.PI * 2, turn = 0): void {
  const steps = Math.max(8, Math.round(((to - from) / (Math.PI * 2)) * 28));
  const at = (t: number): [number, number] => {
    const a = from + (to - from) * t;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    return [cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)];
  };
  for (let i = 1; i <= steps; i += 1) {
    const [ax, ay] = at((i - 1) / steps);
    const [bx, by] = at(i / steps);
    stroke(ctx, random, ax, ay, bx, by, weight, strength);
  }
}

/** A box on the canvas, in a few lines: what each drawing is drawn in. */
interface Frame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
const point = (f: Frame, u: number, v: number): [number, number] => [f.x + u * f.w, f.y + v * f.h];

/** The coffee plant: a branch across the sheet, its leaves, and its cherries in clusters along it. */
function drawCoffee(ctx: Context, f: Frame, random: () => number): void {
  const branch: [number, number][] = [point(f, 0.08, 0.9), point(f, 0.3, 0.68), point(f, 0.52, 0.5), point(f, 0.72, 0.3), point(f, 0.92, 0.1)];
  outline(ctx, random, branch, 3.2, 0.75);
  outline(ctx, random, branch.map(([x, y]) => [x + 3, y + 2] as [number, number]), 1.2, 0.4);
  const leaf = (u: number, v: number, angle: number, size: number) => {
    const [cx, cy] = point(f, u, v);
    const length = f.w * size;
    const tip: [number, number] = [cx + Math.cos(angle) * length, cy + Math.sin(angle) * length];
    const side = (s: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (let t = 0; t <= 1.0001; t += 0.125) {
        const bulge = Math.sin(t * Math.PI) * length * 0.26 * s;
        pts.push([cx + Math.cos(angle) * length * t - Math.sin(angle) * bulge, cy + Math.sin(angle) * length * t + Math.cos(angle) * bulge]);
      }
      return pts;
    };
    const outlinePoints = [...side(1), ...side(-1).reverse()];
    shape(ctx, random, outlinePoints, random() < 0.5 ? "leaf" : "green", 0.5, 0.6);
    stroke(ctx, random, cx, cy, tip[0], tip[1], 1.1, 0.55);
    for (let t = 0.2; t < 0.9; t += 0.16) {
      const [mx, my] = [cx + Math.cos(angle) * length * t, cy + Math.sin(angle) * length * t];
      for (const s of [1, -1]) {
        const a = angle + s * 0.9;
        stroke(ctx, random, mx, my, mx + Math.cos(a) * length * 0.18, my + Math.sin(a) * length * 0.18, 0.8, 0.35);
      }
    }
  };
  leaf(0.3, 0.68, -2.6, 0.3);
  leaf(0.3, 0.68, 0.35, 0.28);
  leaf(0.52, 0.5, -2.2, 0.32);
  leaf(0.52, 0.5, 0.7, 0.3);
  leaf(0.72, 0.3, -1.9, 0.26);
  leaf(0.72, 0.3, 0.25, 0.27);
  leaf(0.9, 0.12, -0.7, 0.2);
  const cherries = (u: number, v: number, count: number) => {
    const [cx, cy] = point(f, u, v);
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const r = random() * f.w * 0.045;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      const size = f.w * (0.022 + random() * 0.01);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${COLOURS.red}, ${(0.72 + random() * 0.2).toFixed(2)})`;
      ctx.fill();
      ring(ctx, random, x, y, size, size, 1, 0.6);
      ctx.beginPath();
      ctx.arc(x - size * 0.35, y - size * 0.35, size * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 240, 225, 0.6)";
      ctx.fill();
    }
  };
  cherries(0.24, 0.74, 7);
  cherries(0.45, 0.56, 8);
  cherries(0.64, 0.38, 7);
  cherries(0.82, 0.22, 5);
}

/** A corner of a city on squared paper: the grid, two streets crossing, blocks drawn as they rise. */
function drawCorner(ctx: Context, f: Frame, random: () => number): void {
  ctx.strokeStyle = "rgba(92, 120, 132, 0.22)";
  ctx.lineWidth = 1;
  const step = f.w / 18;
  for (let x = f.x; x <= f.x + f.w + 0.5; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, f.y);
    ctx.lineTo(x, f.y + f.h);
    ctx.stroke();
  }
  for (let y = f.y; y <= f.y + f.h + 0.5; y += step) {
    ctx.beginPath();
    ctx.moveTo(f.x, y);
    ctx.lineTo(f.x + f.w, y);
    ctx.stroke();
  }
  // Isometric: x goes down-right, z down-left, y up.
  const origin = point(f, 0.5, 0.42);
  const unit = f.w * 0.06;
  const iso = (x: number, z: number, y = 0): [number, number] => [origin[0] + (x - z) * unit * 0.87, origin[1] + (x + z) * unit * 0.5 - y * unit];
  // The streets.
  shape(ctx, random, [iso(-6, -1), iso(6, -1), iso(6, 1), iso(-6, 1)], "ochre", 0.18, 0.35);
  shape(ctx, random, [iso(-1, -6), iso(1, -6), iso(1, 6), iso(-1, 6)], "ochre", 0.18, 0.35);
  for (let i = -5; i <= 5; i += 1) if (Math.abs(i) > 1) stroke(ctx, random, ...iso(i, -0.05), ...iso(i + 0.5, -0.05), 1, 0.4);
  // The blocks, back to front: a roof of terracotta or ochre, the walls in pencil.
  const block = (x: number, z: number, w: number, d: number, h: number, roof: Colour) => {
    const top = [iso(x, z, h), iso(x + w, z, h), iso(x + w, z + d, h), iso(x, z + d, h)];
    shape(ctx, random, [iso(x + w, z, 0), iso(x + w, z + d, 0), iso(x + w, z + d, h), iso(x + w, z, h)], "terracotta", 0.16, 0.6);
    shape(ctx, random, [iso(x, z + d, 0), iso(x + w, z + d, 0), iso(x + w, z + d, h), iso(x, z + d, h)], "sepia", 0.12, 0.6);
    shape(ctx, random, top, roof, 0.55, 0.65);
    for (let level = 0.6; level < h - 0.3; level += 0.7) {
      for (let along = 0.3; along < w - 0.2; along += 0.55) stroke(ctx, random, ...iso(x + along, z + d, level), ...iso(x + along + 0.25, z + d, level), 1.4, 0.45);
    }
  };
  const blocks: [number, number, number, number, number, Colour][] = [
    [-5.5, -5.5, 3.4, 3.4, 3.2, "terracotta"],
    [1.6, -5.5, 3.6, 3.2, 2.2, "ochre"],
    [-5.5, 1.6, 3.2, 3.6, 2.6, "ochre"],
    [1.6, 1.6, 3.4, 3.4, 4.2, "terracotta"],
  ];
  for (const b of blocks) block(...b);
  // A marker at the corner: where the next choice is made.
  const [mx, my] = iso(1.1, 1.1, 0);
  ctx.beginPath();
  ctx.arc(mx, my - unit * 0.8, unit * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${COLOURS.orange}, 0.9)`;
  ctx.fill();
  stroke(ctx, random, mx, my - unit * 0.5, mx, my, 1.4, 0.8);
}

/** A sea chart: hatched water, islands in sepia, a compass rose, a dotted route and a small sailing ship. */
function drawChart(ctx: Context, f: Frame, random: () => number): void {
  for (let y = f.y + 10; y < f.y + f.h; y += 14) stroke(ctx, random, f.x + 6, y, f.x + f.w - 6, y + (random() - 0.5) * 3, 0.7, 0.12);
  const island = (u: number, v: number, r: number) => {
    const [cx, cy] = point(f, u, v);
    const pts: [number, number][] = [];
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      const k = 0.7 + random() * 0.5;
      pts.push([cx + Math.cos(a) * r * f.w * k, cy + Math.sin(a) * r * f.w * 0.7 * k]);
    }
    shape(ctx, random, pts, "ochre", 0.4, 0.7);
    ring(ctx, random, cx, cy, r * f.w * 1.25, r * f.w * 0.9, 0.7, 0.25);
  };
  island(0.18, 0.24, 0.08);
  island(0.72, 0.18, 0.06);
  island(0.82, 0.62, 0.09);
  island(0.3, 0.74, 0.05);
  // The route in ink, dotted, from island to island.
  const route: [number, number][] = [point(f, 0.3, 0.74), point(f, 0.45, 0.6), point(f, 0.42, 0.4), point(f, 0.6, 0.3), point(f, 0.72, 0.18)];
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = `rgba(${COLOURS.red}, 0.75)`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  route.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
  ctx.setLineDash([]);
  // The compass rose.
  const [rx, ry] = point(f, 0.2, 0.52);
  const size = f.w * 0.11;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const long = i % 2 === 0 ? size : size * 0.55;
    const tip: [number, number] = [rx + Math.cos(a) * long, ry + Math.sin(a) * long];
    const left: [number, number] = [rx + Math.cos(a - 0.4) * size * 0.16, ry + Math.sin(a - 0.4) * size * 0.16];
    const right: [number, number] = [rx + Math.cos(a + 0.4) * size * 0.16, ry + Math.sin(a + 0.4) * size * 0.16];
    shape(ctx, random, [left, tip, right], i % 2 === 0 ? "ink" : "sepia", i % 2 === 0 ? 0.55 : 0.25, 0.6);
  }
  ring(ctx, random, rx, ry, size * 1.1, size * 1.1, 0.9, 0.4);
  // The ship: a hull, a mast, two sails.
  const [sx, sy] = point(f, 0.56, 0.5);
  const s = f.w * 0.11;
  shape(ctx, random, [[sx - s, sy], [sx + s, sy], [sx + s * 0.7, sy + s * 0.35], [sx - s * 0.75, sy + s * 0.35]], "sepia", 0.55, 0.8);
  stroke(ctx, random, sx, sy, sx, sy - s * 1.5, 1.6, 0.8);
  shape(ctx, random, [[sx + 4, sy - s * 1.4], [sx + s * 0.8, sy - s * 0.3], [sx + 4, sy - s * 0.25]], "ochre", 0.15, 0.7);
  shape(ctx, random, [[sx - 4, sy - s * 1.2], [sx - s * 0.7, sy - s * 0.3], [sx - 4, sy - s * 0.25]], "ochre", 0.12, 0.7);
}

/** A bestiary: an engraved wing spread across the page, hatched where it turns from the light, and the book's eight markers. */
function drawBestiary(ctx: Context, f: Frame, random: () => number): void {
  const [ox, oy] = point(f, 0.22, 0.7);
  const fingers = 5;
  const tips: [number, number][] = [];
  for (let i = 0; i < fingers; i += 1) {
    const a = -1.95 + i * 0.36;
    const length = f.w * (0.62 - Math.abs(i - 1.5) * 0.07);
    tips.push([ox + Math.cos(a) * length, oy + Math.sin(a) * length]);
  }
  // The membranes between the fingers, scalloped, washed in sepia; hatched in the lower ones.
  for (let i = 0; i < fingers - 1; i += 1) {
    const a = tips[i]!;
    const b = tips[i + 1]!;
    const mid: [number, number] = [(a[0] + b[0]) / 2 + (ox - (a[0] + b[0]) / 2) * 0.22, (a[1] + b[1]) / 2 + (oy - (a[1] + b[1]) / 2) * 0.22];
    shape(ctx, random, [[ox, oy], a, mid, b], "sepia", 0.12 + i * 0.05, 0.4);
    const xs = [ox, a[0], mid[0], b[0]];
    const ys = [oy, a[1], mid[1], b[1]];
    if (i >= 2) hatch(ctx, random, Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0.8 + i * 0.1, 7, 0.08);
  }
  for (const tip of tips) {
    stroke(ctx, random, ox, oy, tip[0], tip[1], 2.2, 0.85);
    stroke(ctx, random, tip[0], tip[1], tip[0] + 6, tip[1] - 9, 1.4, 0.8);
  }
  // The arm the wing grows from, and its claw.
  stroke(ctx, random, ox, oy, ox - f.w * 0.12, oy + f.h * 0.16, 3, 0.85);
  stroke(ctx, random, ox - f.w * 0.12, oy + f.h * 0.16, ox - f.w * 0.06, oy + f.h * 0.22, 2, 0.8);
  // The eight markers out of the book's top edge.
  for (let i = 0; i < 8; i += 1) {
    const x = f.x + f.w * (0.12 + i * 0.105);
    const length = f.h * (0.07 + random() * 0.05);
    shape(ctx, random, [[x, f.y], [x + f.w * 0.04, f.y], [x + f.w * 0.04, f.y + length], [x + f.w * 0.02, f.y + length - 8], [x, f.y + length]], i % 3 === 0 ? "red" : i % 3 === 1 ? "orange" : "ochre", 0.75, 0.5);
  }
}

/** Buildings of red paper between two open pages, a street running away between them. */
function drawBuildings(ctx: Context, f: Frame, random: () => number): void {
  const [vx, vy] = point(f, 0.52, 0.32);
  // The two pages, open in a V.
  shape(ctx, random, [point(f, 0.02, 0.98), point(f, 0.5, 0.86), point(f, 0.5, 0.62), point(f, 0.06, 0.68)], "ochre", 0.12, 0.6);
  shape(ctx, random, [point(f, 0.98, 0.98), point(f, 0.5, 0.86), point(f, 0.5, 0.62), point(f, 0.94, 0.68)], "ochre", 0.08, 0.6);
  // The street to the vanishing point.
  stroke(ctx, random, ...point(f, 0.42, 0.86), vx, vy, 1.2, 0.5);
  stroke(ctx, random, ...point(f, 0.6, 0.86), vx, vy, 1.2, 0.5);
  // Towers either side, red, taller towards the viewer, their windows in pencil.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      const near = 1 - i * 0.22;
      const x = f.x + f.w * (0.5 + side * (0.08 + 0.36 * near));
      const width = f.w * 0.13 * near;
      const base = f.y + f.h * (0.66 + 0.18 * near);
      const height = f.h * (0.32 + random() * 0.22) * near;
      const left = side < 0 ? x - width : x;
      shape(ctx, random, [[left, base], [left + width, base], [left + width, base - height], [left, base - height]], "red", 0.42 + 0.25 * near, 0.7);
      for (let y = base - height + 10; y < base - 8; y += 12 * near + 4) {
        for (let wx = left + 6; wx < left + width - 6; wx += 10 * near + 4) stroke(ctx, random, wx, y, wx + 4 * near, y, 1, 0.5);
      }
    }
  }
}

/** Two globes drawn on two transparent sheets, one laid a little over the other. */
function drawGlobes(ctx: Context, f: Frame, random: () => number): void {
  const globe = (u: number, v: number, r: number, tilt: number, colour: Colour) => {
    const [cx, cy] = point(f, u, v);
    const radius = f.w * r;
    wash(ctx, random, cx, cy, radius, radius, colour, 0.16);
    ring(ctx, random, cx, cy, radius, radius, 1.6, 0.8);
    for (let i = 1; i < 4; i += 1) ring(ctx, random, cx, cy, radius * Math.sin((i / 4) * Math.PI), radius, 0.9, 0.45, 0, Math.PI * 2, tilt);
    for (let i = -2; i <= 2; i += 1) {
      const y = (i / 3) * radius;
      const w = Math.sqrt(Math.max(0, radius * radius - y * y));
      ring(ctx, random, cx + Math.sin(tilt) * -y, cy + Math.cos(tilt) * y, w, w * 0.18, 0.8, 0.4, 0, Math.PI * 2, tilt);
    }
    // Its stand.
    stroke(ctx, random, cx - radius * 0.4, cy + radius * 1.25, cx + radius * 0.4, cy + radius * 1.25, 2, 0.7);
    stroke(ctx, random, cx, cy + radius, cx, cy + radius * 1.25, 1.6, 0.7);
  };
  // The two transparent sheets, as faint panes with an edge.
  shape(ctx, random, [point(f, 0.04, 0.1), point(f, 0.62, 0.06), point(f, 0.66, 0.82), point(f, 0.08, 0.86)], "sea", 0.06, 0.35);
  shape(ctx, random, [point(f, 0.36, 0.2), point(f, 0.95, 0.16), point(f, 0.96, 0.94), point(f, 0.38, 0.96)], "sea", 0.06, 0.35);
  globe(0.33, 0.42, 0.2, 0.25, "sea");
  globe(0.66, 0.56, 0.2, -0.3, "ochre");
}

/** A sticker album: a page of stickers, one lifted at its corner, and a stadium folding up from the page. */
function drawAlbum(ctx: Context, f: Frame, random: () => number): void {
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      const [x, y] = point(f, 0.06 + c * 0.31, 0.04 + r * 0.24);
      const w = f.w * 0.26;
      const h = f.h * 0.2;
      const lifted = r === 0 && c === 2;
      if (lifted) {
        shape(ctx, random, [[x, y], [x + w, y], [x + w - 6, y + h - 26], [x + w - 30, y + h + 4], [x, y + h]], "orange", 0.25, 0.6);
        shape(ctx, random, [[x + w - 6, y + h - 26], [x + w - 30, y + h + 4], [x + w - 4, y + h + 10]], "ink", 0.12, 0.6);
      } else {
        shape(ctx, random, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], r === 1 && c === 0 ? "green" : "ochre", 0.16, 0.6);
        ring(ctx, random, x + w / 2, y + h * 0.42, w * 0.16, w * 0.16, 1, 0.45);
        stroke(ctx, random, x + w * 0.2, y + h * 0.82, x + w * 0.8, y + h * 0.82, 1, 0.45);
      }
    }
  }
  // The stadium: its oval of stands in rings, the pitch in green, folding up out of the page.
  const [cx, cy] = point(f, 0.5, 0.78);
  const rx = f.w * 0.36;
  const ry = f.h * 0.12;
  for (let i = 0; i < 4; i += 1) ring(ctx, random, cx, cy - i * 9, rx - i * 10, ry - i * 4, 1.2, 0.55 - i * 0.06);
  wash(ctx, random, cx, cy + 2, rx * 0.55, ry * 0.5, "leaf", 0.55);
  stroke(ctx, random, cx, cy + 2 - ry * 0.45, cx, cy + 2 + ry * 0.45, 1, 0.5);
  ring(ctx, random, cx, cy + 2, rx * 0.1, ry * 0.12, 0.9, 0.5);
}

/** A ticket with its stub to tear off, and under it a strip folded in a fan: a history in chapters. */
function drawTicket(ctx: Context, f: Frame, random: () => number): void {
  const [x, y] = point(f, 0.08, 0.08);
  const w = f.w * 0.84;
  const h = f.h * 0.32;
  const notch = 14;
  shape(
    ctx,
    random,
    [[x, y], [x + w, y], [x + w, y + h / 2 - notch], [x + w - notch, y + h / 2], [x + w, y + h / 2 + notch], [x + w, y + h], [x, y + h], [x, y + h / 2 + notch], [x + notch, y + h / 2], [x, y + h / 2 - notch]],
    "ochre",
    0.3,
    0.75,
  );
  // The perforation, and on the stub a seat's rows in pencil.
  const stub = x + w * 0.72;
  for (let yy = y + 8; yy < y + h - 6; yy += 10) stroke(ctx, random, stub, yy, stub, yy + 4, 1.2, 0.6);
  for (let i = 0; i < 3; i += 1) stroke(ctx, random, stub + 14, y + h * (0.3 + i * 0.2), x + w - 18, y + h * (0.3 + i * 0.2), 1.1, 0.5);
  shape(ctx, random, [[x + 18, y + 18], [x + w * 0.62, y + 18], [x + w * 0.62, y + 36], [x + 18, y + 36]], "red", 0.55, 0.4);
  for (let i = 0; i < 3; i += 1) stroke(ctx, random, x + 18, y + h * (0.52 + i * 0.14), x + w * 0.55, y + h * (0.52 + i * 0.14), 1.1, 0.5);
  // The fan of chapters: panels folded alternately, each with its little mark.
  const panels = 7;
  const top = f.y + f.h * 0.52;
  const bottom = f.y + f.h * 0.92;
  for (let i = 0; i < panels; i += 1) {
    const a = f.x + f.w * (0.06 + (i / panels) * 0.88);
    const b = f.x + f.w * (0.06 + ((i + 1) / panels) * 0.88);
    const lift = i % 2 === 0 ? 0 : 16;
    shape(ctx, random, [[a, top + lift], [b, top + 16 - lift], [b, bottom - lift], [a, bottom - 16 + lift]], i % 2 === 0 ? "ochre" : "sepia", i % 2 === 0 ? 0.12 : 0.22, 0.6);
    ring(ctx, random, (a + b) / 2, (top + bottom) / 2, (b - a) * 0.18, (b - a) * 0.18, 1, 0.5);
  }
}

/** A map folded in panels, two bands of time across it with their marks, and tabs for its sources along its edge. */
function drawMap(ctx: Context, f: Frame, random: () => number): void {
  const panels = 4;
  for (let i = 0; i < panels; i += 1) {
    const a = f.x + f.w * (0.04 + (i / panels) * 0.84);
    const b = f.x + f.w * (0.04 + ((i + 1) / panels) * 0.84);
    shape(ctx, random, [[a, f.y + f.h * 0.06], [b, f.y + f.h * 0.06], [b, f.y + f.h * 0.94], [a, f.y + f.h * 0.94]], i % 2 === 0 ? "ochre" : "sepia", i % 2 === 0 ? 0.1 : 0.18, 0.55);
  }
  // Coast and borders, in pencil.
  const coast: [number, number][] = [];
  for (let i = 0; i <= 16; i += 1) coast.push(point(f, 0.08 + i * 0.05, 0.22 + Math.sin(i * 0.9) * 0.04 + random() * 0.03));
  outline(ctx, random, coast, 1.3, 0.6);
  for (let i = 0; i < 6; i += 1) stroke(ctx, random, ...point(f, 0.1 + random() * 0.7, 0.3 + random() * 0.2), ...point(f, 0.12 + random() * 0.7, 0.35 + random() * 0.2), 0.9, 0.35);
  // Two bands of time, the same width and the same marks: neither is drawn in its own colour.
  for (const [v, colour] of [[0.62, "sea"], [0.76, "sea"]] as const) {
    shape(ctx, random, [point(f, 0.08, v), point(f, 0.86, v), point(f, 0.86, v + 0.06), point(f, 0.08, v + 0.06)], colour, 0.28, 0.55);
    for (let i = 0; i < 9; i += 1) {
      const [x, y] = point(f, 0.12 + i * 0.085, v + 0.03);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(38, 36, 34, 0.7)";
      ctx.fill();
    }
  }
  // The tabs of its sources, out of its right edge.
  for (let i = 0; i < 5; i += 1) {
    const [x, y] = point(f, 0.88, 0.12 + i * 0.16);
    shape(ctx, random, [[x, y], [x + f.w * 0.09, y + 4], [x + f.w * 0.09, y + f.h * 0.08], [x, y + f.h * 0.08 + 4]], i % 2 === 0 ? "orange" : "ochre", 0.6, 0.5);
  }
}

/** A paper box, its lid lifted and turned over: one treatment outside, the other inside; a stroke of red ink behind it. */
function drawBox(ctx: Context, f: Frame, random: () => number): void {
  // The stroke of ink behind.
  for (let i = 0; i < 4; i += 1) {
    const pts: [number, number][] = [];
    for (let t = 0; t <= 1.0001; t += 0.1) pts.push(point(f, 0.12 + t * 0.76, 0.3 + Math.sin(t * Math.PI * 1.3 + i * 0.4) * 0.14 - i * 0.02));
    ctx.strokeStyle = `rgba(${COLOURS.red}, ${(0.35 + i * 0.12).toFixed(2)})`;
    ctx.lineWidth = 9 - i * 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    pts.forEach(([x, y], k) => (k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }
  // The box in a little perspective: its front and side red, its inside dark.
  const p = (u: number, v: number) => point(f, u, v);
  shape(ctx, random, [p(0.2, 0.62), p(0.66, 0.66), p(0.66, 0.92), p(0.2, 0.88)], "red", 0.78, 0.8);
  shape(ctx, random, [p(0.66, 0.66), p(0.84, 0.58), p(0.84, 0.82), p(0.66, 0.92)], "red", 0.55, 0.8);
  shape(ctx, random, [p(0.2, 0.62), p(0.38, 0.54), p(0.84, 0.58), p(0.66, 0.66)], "ink", 0.82, 0.8);
  // The lid, open on its hinge, its inside the other way round: dark with a red lining.
  shape(ctx, random, [p(0.38, 0.54), p(0.84, 0.58), p(0.9, 0.3), p(0.46, 0.24)], "ink", 0.7, 0.85);
  shape(ctx, random, [p(0.44, 0.5), p(0.8, 0.54), p(0.84, 0.34), p(0.5, 0.3)], "red", 0.45, 0.5);
}

/** A dark sphere in a ring of gold, and the lines of light bending round it. */
function drawLens(ctx: Context, f: Frame, random: () => number): void {
  const [cx, cy] = point(f, 0.5, 0.48);
  const radius = f.w * 0.17;
  // The lines of light: straight far off, bent near the sphere.
  for (let i = -6; i <= 6; i += 1) {
    if (i === 0) continue;
    const pts: [number, number][] = [];
    const offset = i * f.h * 0.06;
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const x = f.x + t * f.w;
      const dx = (x - cx) / (f.w * 0.5);
      const pull = (radius * 1.6 * Math.sign(offset)) / (1 + dx * dx * 6) / (1 + Math.abs(offset) / (f.h * 0.12));
      pts.push([x, cy + offset - pull]);
    }
    outline(ctx, random, pts, 1, 0.3 + 0.25 / Math.abs(i));
  }
  // The sphere: dark, a little light on its rim.
  const gradient = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius);
  gradient.addColorStop(0, "rgba(70, 64, 60, 0.95)");
  gradient.addColorStop(1, "rgba(14, 13, 12, 0.98)");
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = gradient;
  ctx.fill();
  ring(ctx, random, cx, cy, radius, radius, 1.4, 0.8);
  // The ring of gold, tilted, behind the sphere above and in front of it below.
  ctx.lineCap = "round";
  for (const [from, to, front] of [[Math.PI, Math.PI * 2, false], [0, Math.PI, true]] as const) {
    ctx.strokeStyle = `rgba(${COLOURS.gold}, ${front ? 0.95 : 0.55})`;
    ctx.lineWidth = front ? 7 : 5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius * 2.1, radius * 0.5, -0.18, from, to);
    ctx.stroke();
  }
  ring(ctx, random, cx, cy, radius * 2.1, radius * 0.5, 0.9, 0.5, 0, Math.PI * 2, -0.18);
}

/** A print of the piece's own picture, whole, with a pencil line round it; hatching where it has none (yet). */
function drawPrint(ctx: Context, f: Frame, random: () => number, picture: CanvasImageSource | null): void {
  const box = { x: f.x, y: f.y + f.h * 0.18, w: f.w, h: f.w / 1.6 };
  if (picture) {
    const source = picture as HTMLImageElement;
    const sw = source.naturalWidth || source.width || 16;
    const sh = source.naturalHeight || source.height || 10;
    const scale = Math.min(box.w / sw, box.h / sh);
    ctx.fillStyle = "#1d1b19";
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.drawImage(picture, box.x + (box.w - sw * scale) / 2, box.y + (box.h - sh * scale) / 2, sw * scale, sh * scale);
  } else hatch(ctx, random, box.x, box.y, box.w, box.h, 0.7, 9, 0.22);
  outline(ctx, random, [[box.x - 5, box.y - 5], [box.x + box.w + 5, box.y - 5], [box.x + box.w + 5, box.y + box.h + 5], [box.x - 5, box.y + box.h + 5]], 1.2, 0.45, true);
}

const DRAWINGS: Record<Exclude<DrawingId, "print">, (ctx: Context, f: Frame, random: () => number) => void> = {
  coffee: drawCoffee,
  corner: drawCorner,
  chart: drawChart,
  bestiary: drawBestiary,
  buildings: drawBuildings,
  globes: drawGlobes,
  album: drawAlbum,
  ticket: drawTicket,
  map: drawMap,
  box: drawBox,
  lens: drawLens,
};

/** Just the drawing, on a transparent canvas of any size: the sheet's, and the notebook's left page's. */
export function paintDrawing(ctx: Context, width: number, height: number, drawing: DrawingId, seed: number, picture: CanvasImageSource | null = null): void {
  const random = seeded(seed);
  const frame: Frame = { x: width * 0.06, y: height * 0.05, w: width * 0.88, h: height * 0.9 };
  ctx.lineJoin = "round";
  if (drawing === "print") drawPrint(ctx, frame, random, picture);
  else DRAWINGS[drawing](ctx, frame, random);
}

/** How much of a sheet's width its illustration takes: read from across the room, with a margin of paper round it. */
export const ART_SHARE = 0.8;

/**
 * A sheet of the collection: the room's paper with its fibres, darker at its edges; its illustration
 * (or its drawing) in its upper part; the piece's name under it, as large as it fits, and in a
 * second, lighter line what the name goes on to say; and an orange tab at the foot's right corner
 * with its number in the room.
 */
export function paintSheet(ctx: Context, width: number, height: number, drawing: DrawingId, words: SheetWords, fonts: Fonts, seed: number, picture: CanvasImageSource | null = null, art: Art | null = null): void {
  const random = seeded(seed);
  ctx.fillStyle = "#f3ebda";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(120, 104, 84, 0.07)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 220; i += 1) {
    const x = random() * width;
    const y = random() * height;
    const a = random() * Math.PI;
    const l = 4 + random() * 10;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  const edge = ctx.createLinearGradient(0, 0, 0, height);
  edge.addColorStop(0, "rgba(90, 74, 58, 0.07)");
  edge.addColorStop(0.1, "rgba(90, 74, 58, 0)");
  edge.addColorStop(0.88, "rgba(90, 74, 58, 0)");
  edge.addColorStop(1, "rgba(90, 74, 58, 0.12)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, width, height);

  // The drawing, in the sheet's upper part.
  const margin = Math.round(width * 0.06);
  const drawingHeight = Math.round(height * 0.68);
  if (art) {
    const side = Math.round(width * ART_SHARE);
    drawArt(ctx, art, Math.round((width - side) / 2), Math.round(height * 0.03), side);
  } else {
    ctx.save();
    ctx.translate(margin, margin);
    paintDrawing(ctx, width - margin * 2, drawingHeight - margin, drawing, seed + 7, picture);
    ctx.restore();
  }

  // The name, under it; what it goes on to say in a lighter line of its own.
  const [name, rest] = titleParts(words.title);
  const line = Math.round(height * (rest ? 0.775 : 0.8));
  const tab = { width: Math.round(width * 0.2), height: Math.round(height * 0.075) };
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#231f1c";
  fit(ctx, name, width - margin * 2, Math.round(height * 0.082), Math.round(height * 0.05), (size) => `700 ${size}px ${fonts.display}`);
  const lines = wrapTwo(ctx, name, width - margin * 2);
  lines.forEach((text, i) => ctx.fillText(text, margin, line + i * Math.round(height * 0.066)));
  let foot = line + (lines.length - 1) * Math.round(height * 0.066);
  let drawnWidth = ctx.measureText(lines[0]!).width;
  if (rest && lines.length === 1) {
    foot += Math.round(height * 0.058);
    fit(ctx, rest, width - margin * 2, Math.round(height * 0.052), Math.round(height * 0.036), (size) => `600 ${size}px ${fonts.display}`);
    ctx.fillStyle = "#3a322b";
    ctx.fillText(rest, margin, foot);
    drawnWidth = ctx.measureText(rest).width;
  }
  stroke(ctx, random, margin, foot + 12, margin + Math.min(width * 0.5, drawnWidth), foot + 14, 1.4, 0.35);

  // The orange tab at the foot's right corner, its number in it.
  const tx = width - tab.width;
  const ty = height - tab.height - Math.round(height * 0.03);
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(width, ty);
  ctx.lineTo(width, ty + tab.height);
  ctx.lineTo(tx, ty + tab.height);
  ctx.lineTo(tx + tab.height * 0.32, ty + tab.height / 2);
  ctx.closePath();
  ctx.fillStyle = INK.signal;
  ctx.fill();
  ctx.font = `600 ${Math.round(tab.height * 0.5)}px ${fonts.mono}`;
  ctx.fillStyle = "#fff6ec";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(words.number, tx + tab.width * 0.56, ty + tab.height / 2 + 1);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  void GRAPHITE;
}

/** A name in one line, or two where it is long, with the context's font as `fit` left it. */
function wrapTwo(ctx: Context, text: string, maxWidth: number): string[] {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const words = text.split(/\s+/);
  let first = "";
  for (const word of words) {
    const next = first ? `${first} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth) break;
    first = next;
  }
  const rest = text.slice(first.length).trim();
  return first ? [first, rest] : [text];
}
