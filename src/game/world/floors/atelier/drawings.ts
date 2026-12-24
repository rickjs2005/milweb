import { INK, type Fonts } from "@/game/world/text";

/**
 * What the atelier has drawn on its walls and in its notebooks, painted once on canvases: graphite
 * lines with the small unsteadiness of a hand, construction lines lighter than the drawing's own,
 * hatching where something turns from the light. Nothing here is a picture brought in from outside:
 * every stroke is drawn by these functions, from a seed, the same each time. (The sheets of the
 * collection are drawn in sheets.ts, with these same strokes.)
 */

type Context = CanvasRenderingContext2D;

/** A small generator of the same numbers every time from a seed (mulberry32). */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GRAPHITE = "rgba(38, 36, 34, ";

/** A line as a hand draws it: from a to b, a little off straight, sometimes gone over twice. */
export function stroke(ctx: Context, random: () => number, ax: number, ay: number, bx: number, by: number, weight = 1.4, strength = 0.75): void {
  const passes = random() < 0.35 ? 2 : 1;
  for (let pass = 0; pass < passes; pass += 1) {
    const length = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(2, Math.round(length / 40));
    const nx = -(by - ay) / (length || 1);
    const ny = (bx - ax) / (length || 1);
    const wobble = Math.min(3.2, length * 0.012) * (pass === 0 ? 1 : 1.4);
    ctx.beginPath();
    // Overshoots a little at either end, as a quick line does.
    const over = (random() - 0.3) * 0.04;
    for (let i = 0; i <= steps; i += 1) {
      const t = -over + (i / steps) * (1 + over * 2);
      const bend = Math.sin(t * Math.PI) * (random() - 0.5) * wobble;
      const x = ax + (bx - ax) * t + nx * bend;
      const y = ay + (by - ay) * t + ny * bend;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `${GRAPHITE}${(strength * (pass === 0 ? 1 : 0.55)).toFixed(3)})`;
    ctx.lineWidth = weight * (0.8 + random() * 0.45);
    ctx.lineCap = "round";
    ctx.stroke();
  }
}

/** Parallel strokes inside a quadrilateral's bounds, as shading. */
export function hatch(ctx: Context, random: () => number, x: number, y: number, width: number, height: number, angle: number, gap: number, strength = 0.35): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  const cx = x + width / 2;
  const cy = y + height / 2;
  const reach = Math.hypot(width, height) / 2;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (let s = -reach; s <= reach; s += gap * (0.8 + random() * 0.4)) {
    const px = cx - dy * s;
    const py = cy + dx * s;
    stroke(ctx, random, px - dx * reach, py - dy * reach, px + dx * reach, py + dy * reach, 0.9, strength);
  }
  ctx.restore();
}

/**
 * The far wall's studies of perspective: a horizon, two vanishing points, blocks and arches drawn
 * to them, a staircase; the lines that run to the ceiling go on in the room as beams (Atelier).
 * `width` × `height` pixels for a wall of `metres` across. Transparent where nothing is drawn.
 */
export function paintPerspective(ctx: Context, width: number, height: number): void {
  const random = seeded(311);
  ctx.clearRect(0, 0, width, height);
  const horizon = height * 0.62;
  const left = { x: width * 0.06, y: horizon };
  const right = { x: width * 0.94, y: horizon };
  stroke(ctx, random, 0, horizon, width, horizon, 1.6, 0.5);
  // Rays from each vanishing point: the construction, light.
  for (let i = 0; i < 18; i += 1) {
    const y = height * (0.02 + (i / 17) * 0.96);
    stroke(ctx, random, left.x, left.y, width * 0.52, y, 0.9, 0.18);
    stroke(ctx, random, right.x, right.y, width * 0.48, y, 0.9, 0.18);
  }
  // Blocks in two-point perspective, their edges heavier.
  const blocks = [
    { x: 0.2, top: 0.22, bottom: 0.86, depth: 0.1 },
    { x: 0.34, top: 0.36, bottom: 0.8, depth: 0.07 },
    { x: 0.66, top: 0.3, bottom: 0.84, depth: 0.08 },
    { x: 0.8, top: 0.42, bottom: 0.78, depth: 0.06 },
  ];
  for (const block of blocks) {
    const x = width * block.x;
    const top = height * block.top;
    const bottom = height * block.bottom;
    stroke(ctx, random, x, top, x, bottom, 2.2, 0.8);
    for (const end of [top, bottom]) {
      for (const point of [left, right]) {
        const t = block.depth * 3.2;
        const ex = x + (point.x - x) * t;
        const ey = end + (point.y - end) * t;
        stroke(ctx, random, x, end, ex, ey, 1.8, 0.7);
      }
    }
    const towards = block.x < 0.5 ? right : left;
    const t = block.depth * 3.2;
    const fx = x + (towards.x - x) * t;
    stroke(ctx, random, fx, top + (towards.y - top) * t, fx, bottom + (towards.y - bottom) * t, 1.8, 0.65);
    // Shading on the side turned from the light.
    hatch(ctx, random, Math.min(x, fx), top + (bottom - top) * 0.15, Math.abs(fx - x), (bottom - top) * 0.7, 1.1, 14, 0.22);
  }
  // An arcade in the middle, its arches drawn to the horizon.
  const arches = 5;
  for (let i = 0; i < arches; i += 1) {
    const scale = 1 - i * 0.16;
    const cx = width * 0.5;
    const base = horizon + (height * 0.3) * scale;
    const span = width * 0.07 * scale;
    const rise = height * 0.22 * scale;
    ctx.beginPath();
    ctx.strokeStyle = `${GRAPHITE}${(0.55 - i * 0.07).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.moveTo(cx - span, base);
    ctx.lineTo(cx - span, base - rise);
    ctx.arc(cx, base - rise, span, Math.PI, 0);
    ctx.lineTo(cx + span, base);
    ctx.stroke();
  }
  // A staircase going up to the right.
  for (let i = 0; i < 9; i += 1) {
    const x = width * (0.56 + i * 0.022);
    const y = height * (0.9 - i * 0.035);
    stroke(ctx, random, x, y, x + width * 0.022, y, 1.5, 0.6);
    stroke(ctx, random, x + width * 0.022, y, x + width * 0.022, y - height * 0.035, 1.5, 0.6);
  }
  // Notes in the margins, in pencil: measures and marks.
  ctx.fillStyle = `${GRAPHITE}0.45)`;
  ctx.font = `italic ${Math.round(height * 0.022)}px Georgia, serif`;
  ctx.fillText("PF  ·  1:50", width * 0.08, height * 0.12);
  ctx.fillText("h = 2,40", width * 0.86, height * 0.94);
  ctx.fillText("✕", left.x - 6, left.y + 6);
  ctx.fillText("✕", right.x - 6, right.y + 6);
}

/** The letters on the far wall: "03" in the brand's orange, the room's name in charcoal, spaced out. */
export function paintInscription(ctx: Context, width: number, height: number, fonts: Fonts, name: string): void {
  ctx.clearRect(0, 0, width, height);
  const size = height * 0.78;
  ctx.textBaseline = "middle";
  ctx.font = `800 ${size}px ${fonts.display}`;
  ctx.fillStyle = INK.signal;
  ctx.fillText("03", 0, height / 2);
  const number = ctx.measureText("03").width;
  ctx.font = `600 ${size * 0.62}px ${fonts.display}`;
  ctx.fillStyle = "#1c1916";
  const letters = name.toUpperCase().split("").join(String.fromCharCode(8202));
  ctx.fillText(letters, number + size * 0.32, height / 2 + size * 0.04);
}

/**
 * A page of the notebook the macaw takes off from: studies of its head and of a wing's bones, the
 * proportions marked; on the page `withLine`, the stroke its tail is still drawn with, running off
 * towards the spine where it lifts into the air.
 */
export function paintNotebookPage(ctx: Context, width: number, height: number, withLine: boolean, seed: number): void {
  const random = seeded(seed);
  ctx.fillStyle = "#f1e9d6";
  ctx.fillRect(0, 0, width, height);
  // The paper's faint grid, and its fibres.
  ctx.strokeStyle = "rgba(120, 110, 95, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += width / 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += width / 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  if (withLine) {
    // A macaw's head in profile: the round of the skull, the hooked beak, the eye, the bare face's lines.
    const cx = width * 0.42;
    const cy = height * 0.36;
    const r = width * 0.13;
    ctx.strokeStyle = `${GRAPHITE}0.25)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    stroke(ctx, random, cx - r * 1.3, cy + r * 0.2, cx + r * 1.6, cy - r * 0.1, 1, 0.2);
    ctx.beginPath();
    ctx.strokeStyle = `${GRAPHITE}0.8)`;
    ctx.lineWidth = 2.4;
    ctx.moveTo(cx - r * 0.9, cy - r * 0.3);
    ctx.quadraticCurveTo(cx - r * 0.2, cy - r * 1.15, cx + r * 0.7, cy - r * 0.55);
    ctx.quadraticCurveTo(cx + r * 1.45, cy - r * 0.2, cx + r * 1.25, cy + r * 0.75);
    ctx.quadraticCurveTo(cx + r * 1.0, cy + r * 0.3, cx + r * 0.75, cy + r * 0.35);
    ctx.quadraticCurveTo(cx + r * 0.2, cy + r * 0.9, cx - r * 0.6, cy + r * 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + r * 0.25, cy - r * 0.2, r * 0.09, 0, Math.PI * 2);
    ctx.fillStyle = `${GRAPHITE}0.85)`;
    ctx.fill();
    for (let i = 0; i < 4; i += 1) stroke(ctx, random, cx - r * 0.3, cy + r * (0.0 + i * 0.13), cx + r * 0.15, cy + r * (-0.05 + i * 0.13), 1, 0.4);
    hatch(ctx, random, cx + r * 0.75, cy - r * 0.5, r * 0.7, r * 1.2, 0.9, 7, 0.3);
    // The line the tail is drawn with: from the study down the page to the spine.
    ctx.beginPath();
    ctx.strokeStyle = `${GRAPHITE}0.85)`;
    ctx.lineWidth = 3.2;
    ctx.moveTo(width * 0.2, height * 0.88);
    ctx.bezierCurveTo(width * 0.45, height * 0.8, width * 0.55, height * 0.62, width * 0.82, height * 0.6);
    ctx.lineTo(width * 0.995, height * 0.56);
    ctx.stroke();
    for (let i = 0; i < 5; i += 1) stroke(ctx, random, width * (0.3 + i * 0.1), height * (0.84 - i * 0.05), width * (0.36 + i * 0.1), height * (0.86 - i * 0.05), 1, 0.35);
  } else {
    // A wing's bones and the fan of its flight feathers, drawn as construction.
    const sx = width * 0.18;
    const sy = height * 0.62;
    const elbow = { x: width * 0.42, y: height * 0.4 };
    const wrist = { x: width * 0.64, y: height * 0.46 };
    const tip = { x: width * 0.9, y: height * 0.22 };
    stroke(ctx, random, sx, sy, elbow.x, elbow.y, 2.6, 0.85);
    stroke(ctx, random, elbow.x, elbow.y, wrist.x, wrist.y, 2.6, 0.85);
    stroke(ctx, random, wrist.x, wrist.y, tip.x, tip.y, 2.2, 0.8);
    for (const joint of [{ x: sx, y: sy }, elbow, wrist]) {
      ctx.beginPath();
      ctx.arc(joint.x, joint.y, 7, 0, Math.PI * 2);
      ctx.strokeStyle = `${GRAPHITE}0.7)`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    for (let i = 0; i < 11; i += 1) {
      const t = i / 10;
      const bx = elbow.x + (tip.x - elbow.x) * t;
      const by = elbow.y + (tip.y - elbow.y) * t;
      const length = height * (0.18 + t * 0.2);
      const angle = Math.PI * 0.55 - t * 0.9;
      stroke(ctx, random, bx, by, bx + Math.cos(angle) * length, by + Math.sin(angle) * length, 1.6, 0.6);
    }
    ctx.fillStyle = `${GRAPHITE}0.5)`;
    ctx.font = `italic ${Math.round(height * 0.04)}px Georgia, serif`;
    ctx.fillText("Ara macao", width * 0.12, height * 0.14);
    ctx.fillText("envergadura ≈ 1 m", width * 0.12, height * 0.2);
  }
}

/**
 * The sky through the skylight: warm, bright, a little darker at the top, with the tops of trees
 * at its edges — it is a picture on the glass seen from far below, so it is kept simple.
 */
export function paintSky(ctx: Context, width: number, height: number): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#f6e4c3");
  gradient.addColorStop(0.55, "#fff3dd");
  gradient.addColorStop(1, "#ffe1b0");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  const random = seeded(77);
  for (let i = 0; i < 46; i += 1) {
    const edge = random() < 0.5;
    const x = edge ? random() * width * 0.22 : width * (0.78 + random() * 0.22);
    const y = random() * height;
    const r = height * (0.05 + random() * 0.12);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${Math.round(70 + random() * 40)}, ${Math.round(90 + random() * 40)}, ${Math.round(50 + random() * 30)}, ${(0.25 + random() * 0.35).toFixed(2)})`;
    ctx.fill();
  }
}

/**
 * The coffee farm's book, its left page (the second reference): the piece's name in a book's face,
 * the hills of Minas in pencil at the top, a branch of the coffee plant with its red cherries drawn
 * and washed in, the pencil's contour lines going off towards the fold — where they rise as paper —
 * and the orange line that becomes the farm's road. The tab of "open project" is laid on it in the
 * scene. Read from the bench's side: its top is the far edge.
 */
export function paintCoffeePage(ctx: Context, width: number, height: number, title: string): void {
  const random = seeded(808);
  ctx.fillStyle = "#f1e8d4";
  ctx.fillRect(0, 0, width, height);
  // Hills in pencil along the top.
  ctx.lineWidth = 2;
  for (let range = 0; range < 3; range += 1) {
    ctx.beginPath();
    ctx.strokeStyle = `${GRAPHITE}${(0.45 - range * 0.1).toFixed(2)})`;
    const base = height * (0.17 + range * 0.035);
    ctx.moveTo(width * 0.08, base);
    for (let i = 0; i <= 12; i += 1) {
      const x = width * (0.08 + (i / 12) * 0.84);
      const peak = Math.sin(i * 1.3 + range * 2) * 0.5 + 0.5;
      ctx.lineTo(x, base - height * 0.06 * peak * (1 - range * 0.2));
    }
    ctx.stroke();
  }
  // The name.
  ctx.fillStyle = "#1d1a17";
  ctx.textBaseline = "alphabetic";
  const words = title.split(" ");
  const size = Math.round(height * 0.105);
  ctx.font = `500 ${size}px Georgia, "Times New Roman", serif`;
  const half = Math.ceil(words.length / 2);
  ctx.fillText(words.slice(0, half).join(" "), width * 0.1, height * 0.36);
  ctx.fillText(words.slice(half).join(" "), width * 0.1, height * 0.36 + size * 1.05);
  // A branch of the coffee plant: its stem, pairs of leaves drawn and veined, the cherries in red.
  const stem = { x: width * 0.2, y: height * 0.92 };
  const tip = { x: width * 0.62, y: height * 0.6 };
  ctx.strokeStyle = `${GRAPHITE}0.75)`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(stem.x, stem.y);
  ctx.quadraticCurveTo(width * 0.36, height * 0.72, tip.x, tip.y);
  ctx.stroke();
  for (let i = 0; i < 5; i += 1) {
    const t = 0.15 + i * 0.18;
    const bx = stem.x + (tip.x - stem.x) * t;
    const by = stem.y + (tip.y - stem.y) * t - Math.sin(t * Math.PI) * height * 0.04;
    for (const side of [-1, 1]) {
      const angle = -0.9 + side * 0.9 + (random() - 0.5) * 0.3;
      const length = width * (0.16 + random() * 0.06) * (1 - t * 0.35);
      const ex = bx + Math.cos(angle) * length;
      const ey = by + Math.sin(angle) * length * 0.8 - side * height * 0.01;
      const cx1 = bx + Math.cos(angle - 0.5) * length * 0.55;
      const cy1 = by + Math.sin(angle - 0.5) * length * 0.55;
      const cx2 = bx + Math.cos(angle + 0.5) * length * 0.55;
      const cy2 = by + Math.sin(angle + 0.5) * length * 0.55;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(cx1, cy1, ex, ey);
      ctx.quadraticCurveTo(cx2, cy2, bx, by);
      ctx.fillStyle = "rgba(205, 214, 186, 0.35)";
      ctx.fill();
      ctx.strokeStyle = `${GRAPHITE}0.7)`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      stroke(ctx, random, bx, by, ex, ey, 1, 0.45);
      for (let v = 1; v < 5; v += 1) {
        const vx = bx + (ex - bx) * (v / 5);
        const vy = by + (ey - by) * (v / 5);
        stroke(ctx, random, vx, vy, vx + Math.cos(angle + side * 0.9) * length * 0.12, vy + Math.sin(angle + side * 0.9) * length * 0.12, 0.8, 0.35);
      }
    }
    // Cherries in clusters along the stem.
    if (i > 0 && i < 4) {
      for (let k = 0; k < 6; k += 1) {
        const r = width * 0.016;
        const cx = bx + (random() - 0.5) * width * 0.06;
        const cy = by + (random() - 0.2) * height * 0.04;
        const gradient = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
        gradient.addColorStop(0, "#e5553c");
        gradient.addColorStop(1, "#8e1a12");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `${GRAPHITE}0.5)`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }
  // Contour lines going off towards the fold (the page's right edge), and the orange line of the road.
  for (let i = 0; i < 9; i += 1) {
    const y = height * (0.45 + i * 0.05);
    ctx.beginPath();
    ctx.strokeStyle = `${GRAPHITE}${(0.16 + i * 0.02).toFixed(2)})`;
    ctx.lineWidth = 1.3;
    ctx.moveTo(width * 0.55, y);
    ctx.bezierCurveTo(width * 0.7, y - height * 0.04, width * 0.82, y + height * 0.03, width, y - height * 0.02);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.strokeStyle = "rgba(255, 98, 20, 0.95)";
  ctx.lineWidth = 4;
  ctx.moveTo(width * 0.38, height * 0.86);
  ctx.bezierCurveTo(width * 0.6, height * 0.8, width * 0.78, height * 0.66, width, height * 0.6);
  ctx.stroke();
}

/** The orange tab laid on the coffee page: "open project" and its arrow, black on orange. */
export function paintTab(ctx: Context, width: number, height: number, words: string, fonts: Fonts): void {
  ctx.fillStyle = "#ff7a1f";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(0, 0, 0, 0.06)";
  for (let y = 0; y < height; y += 3) ctx.fillRect(0, y, width, 1);
  ctx.fillStyle = "#1d1a17";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.round(height * 0.42)}px ${fonts.display}`;
  ctx.fillText(`${words}  ↗`, width * 0.08, height * 0.54, width * 0.86);
}

/**
 * The folded map of "Pânico de Estado" on its bench: streets in a grid, blocks, a river through
 * them, marks of pencil; paper, as a map that has been unfolded many times.
 */
export function paintMap(ctx: Context, width: number, height: number): void {
  const random = seeded(1312);
  ctx.fillStyle = "#ece3cf";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(160, 175, 168, 0.55)";
  ctx.beginPath();
  ctx.moveTo(0, height * 0.7);
  ctx.bezierCurveTo(width * 0.3, height * 0.55, width * 0.6, height * 0.95, width, height * 0.72);
  ctx.lineTo(width, height * 0.8);
  ctx.bezierCurveTo(width * 0.6, height * 1.02, width * 0.3, height * 0.63, 0, height * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(60, 55, 50, 0.55)";
  for (let x = 0; x < width; x += width / 16) {
    ctx.lineWidth = random() < 0.25 ? 3 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + (random() - 0.5) * 6, 0);
    ctx.lineTo(x + (random() - 0.5) * 6, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += height / 7) {
    ctx.lineWidth = random() < 0.25 ? 3 : 1.2;
    ctx.beginPath();
    ctx.moveTo(0, y + (random() - 0.5) * 6);
    ctx.lineTo(width, y + (random() - 0.5) * 6);
    ctx.stroke();
  }
  // A few marks: red where something happens in the piece's city.
  for (let i = 0; i < 9; i += 1) {
    ctx.fillStyle = i % 3 === 0 ? "rgba(196, 40, 28, 0.85)" : "rgba(40, 36, 32, 0.5)";
    ctx.beginPath();
    ctx.arc(random() * width, random() * height * 0.65, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // The folds: the paper was folded in eight.
  ctx.strokeStyle = "rgba(0, 0, 0, 0.12)";
  ctx.lineWidth = 2;
  for (const x of [0.25, 0.5, 0.75]) {
    ctx.beginPath();
    ctx.moveTo(width * x, 0);
    ctx.lineTo(width * x, height);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();
}
