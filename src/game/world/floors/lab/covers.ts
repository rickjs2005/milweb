/**
 * The pictures of the Lab's six experiments, drawn (20 Dec 2026): one set of painters on a 2D
 * canvas, used three ways — small on the bench (Showcase.paintAtlas), still on the long panel
 * while the hall is walked (Showcase.paintPanel), and alive in the interface while the panel is
 * looked at (components/interface/play/showcase). Before them the panel showed captures of whole
 * pages: a browser window shrunk to a bench says nothing, and one of them was a screen that said
 * a service was not running.
 *
 * What is drawn and what is real:
 *   llm-interview-academy  a waveform and a studio microphone, drawn: an illustration, no sound in it
 *   my-company-ai          an office in isometric pixel art, drawn here (the project draws its own
 *                          in three.js and has no picture files to borrow)
 *   rick-clone             a neutral head of points and lines, drawn: nobody's face
 *   buraco-negro           the project's own render (public/portfolio), and on the panel its ray tracer
 *   vorcaro-film           a frame of the film itself (public/portfolio), in black and white
 *   milclip                a frame of the project's test film, Big Buck Bunny (© Blender Foundation, CC BY 3.0)
 *
 * Nothing here knows the DOM beyond a canvas: no words are painted (the panel and the interface
 * write their own, in the visitor's language).
 */

import { cropWindow } from "./experiments";

type Context = CanvasRenderingContext2D;
/** Anything a canvas draws from: a picture, a film at its present frame, another canvas. */
export type Source = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

export const AMBER = "#ffa23f";
export const SIGNAL = "#ff4f00";

/** The pictures the painters draw from, by experiment: the others are drawn from nothing. */
export const COVER_IMAGES: Readonly<Record<string, string>> = {
  "buraco-negro": "/portfolio/buraco-negro.webp",
  "vorcaro-film": "/portfolio/vorcaro-film.webp",
  milclip: "/experiments/milclip-quadro.webp",
};

/** The experiments whose picture is drawn from nothing: no file is asked for. */
export const DRAWN: ReadonlySet<string> = new Set(["llm-interview-academy", "my-company-ai", "rick-clone"]);

/** Whether an experiment has a picture made for it: drawn, or painted from a file of its own. */
export const hasCover = (slug: string): boolean => DRAWN.has(slug) || slug in COVER_IMAGES;

/** The part of each of those that says what it is (fractions: x0, y0, x1, y1). */
const FOCUS: Readonly<Record<string, readonly [number, number, number, number]>> = {
  "buraco-negro": [0.3, 0.14, 1, 0.88],
  // Without the film's own small captions along its head and its foot.
  "vorcaro-film": [0, 0.1, 0.9, 0.82],
  milclip: [0, 0, 1, 1],
};

const sizeOf = (source: Source): [number, number] =>
  source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] : source instanceof HTMLImageElement ? [source.naturalWidth, source.naturalHeight] : [source.width, source.height];

/** Draws the part `focus` of a picture so that it covers a box, cut to the box's shape about its middle. */
export function cover(ctx: Context, source: Source, focus: readonly [number, number, number, number], x: number, y: number, w: number, h: number): void {
  const [sw, sh] = sizeOf(source);
  if (!(sw > 0 && sh > 0 && w > 0 && h > 0)) return;
  let fx = focus[0] * sw;
  let fy = focus[1] * sh;
  let fw = (focus[2] - focus[0]) * sw;
  let fh = (focus[3] - focus[1]) * sh;
  if (fw / fh > w / h) {
    const keep = (fh * w) / h;
    fx += (fw - keep) / 2;
    fw = keep;
  } else {
    const keep = (fw * h) / w;
    fy += (fh - keep) / 2;
    fh = keep;
  }
  ctx.drawImage(source, fx, fy, fw, fh, x, y, w, h);
}

const hump = (u: number, at: number, wide: number) => Math.exp(-(((u - at) / wide) ** 2));

/**
 * A waveform: bars about a middle line, a few large peaks among small ones, alive with `t`. It
 * is an illustration: nothing is listened to and nothing is played.
 */
export function paintWaveform(ctx: Context, x: number, y: number, w: number, h: number, t: number, level = 1, bars = 72): void {
  const mid = y + h / 2;
  const step = w / bars;
  const shade = ctx.createLinearGradient(0, y, 0, y + h);
  shade.addColorStop(0, "#ff6a00");
  shade.addColorStop(0.5, "#ffc27a");
  shade.addColorStop(1, "#ff6a00");
  ctx.fillStyle = shade;
  for (let i = 0; i < bars; i += 1) {
    const u = i / (bars - 1);
    const large = Math.max(hump(u, 0.2, 0.07) * 0.62, hump(u, 0.47, 0.1), hump(u, 0.76, 0.06) * 0.5);
    const live = Math.abs(Math.sin(i * 1.7 + t * 5.2) * Math.sin(i * 0.37 - t * 2.1));
    const reach = (0.05 + 0.95 * large) * (0.3 + 0.7 * live) * level * (h / 2);
    const wide = Math.max(1, step * 0.46);
    ctx.fillRect(x + i * step + (step - wide) / 2, mid - reach, wide, reach * 2);
  }
  // Two thin lines through it: the same signal, smoothed.
  ctx.lineWidth = Math.max(1, h * 0.008);
  for (const [phase, alpha] of [
    [0, 0.5],
    [1.9, 0.28],
  ] as const) {
    ctx.strokeStyle = `rgba(255, 170, 90, ${alpha * Math.min(1, level)})`;
    ctx.beginPath();
    for (let i = 0; i <= 96; i += 1) {
      const u = i / 96;
      const large = Math.max(hump(u, 0.2, 0.1) * 0.6, hump(u, 0.47, 0.14), hump(u, 0.76, 0.1) * 0.5);
      const at = mid + Math.sin(u * 22 + t * 3.1 + phase) * large * (h / 2) * 0.62 * level;
      if (i === 0) ctx.moveTo(x, at);
      else ctx.lineTo(x + u * w, at);
    }
    ctx.stroke();
  }
}

/** A studio microphone on its arm, drawn: its head towards the lower left, `length` from head to tail. */
export function paintMicrophone(ctx: Context, cx: number, cy: number, length: number, angle = -0.42): void {
  const L = length;
  const R = L * 0.165;
  ctx.save();
  ctx.translate(cx, cy);
  // The arm it hangs from, behind it: up and away to the right.
  ctx.strokeStyle = "#1b1917";
  ctx.lineWidth = L * 0.06;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(L * 0.16, -R * 0.4);
  ctx.lineTo(L * 0.34, -L * 0.62);
  ctx.lineTo(L * 0.95, -L * 0.82);
  ctx.stroke();
  ctx.strokeStyle = "#35302b";
  ctx.lineWidth = L * 0.018;
  ctx.beginPath();
  ctx.moveTo(L * 0.15, -R * 0.5);
  ctx.lineTo(L * 0.33, -L * 0.63);
  ctx.lineTo(L * 0.95, -L * 0.835);
  ctx.stroke();
  ctx.fillStyle = "#26221f";
  ctx.beginPath();
  ctx.arc(L * 0.34, -L * 0.62, L * 0.055, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(angle);
  // Its cable, out of the tail.
  ctx.strokeStyle = "#141210";
  ctx.lineWidth = L * 0.03;
  ctx.beginPath();
  ctx.moveTo(L * 0.5, 0);
  ctx.bezierCurveTo(L * 0.72, L * 0.02, L * 0.86, L * 0.3, L * 1.2, L * 0.34);
  ctx.stroke();
  // The body: ivory, shaded across.
  const body = ctx.createLinearGradient(0, -R, 0, R);
  body.addColorStop(0, "#fbf1dc");
  body.addColorStop(0.45, "#e2d2b4");
  body.addColorStop(1, "#7d6a4e");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-L * 0.06, -R * 0.94, L * 0.5, R * 1.88, R * 0.5);
  ctx.fill();
  ctx.fillStyle = "#1a1715";
  ctx.beginPath();
  ctx.roundRect(L * 0.4, -R * 0.62, L * 0.11, R * 1.24, R * 0.2);
  ctx.fill();
  // The head: a capsule of copper mesh.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-L * 0.52, -R, L * 0.5, R * 2, R);
  ctx.clip();
  const mesh = ctx.createRadialGradient(-L * 0.34, -R * 0.4, R * 0.1, -L * 0.3, 0, R * 1.9);
  mesh.addColorStop(0, "#f0b27a");
  mesh.addColorStop(0.5, "#b46e3a");
  mesh.addColorStop(1, "#4a2a14");
  ctx.fillStyle = mesh;
  ctx.fillRect(-L * 0.55, -R * 1.1, L * 0.6, R * 2.2);
  ctx.strokeStyle = "rgba(30, 14, 4, 0.5)";
  ctx.lineWidth = Math.max(0.6, L * 0.004);
  const gap = L * 0.017;
  ctx.beginPath();
  for (let d = -L * 0.9; d < L * 0.5; d += gap) {
    ctx.moveTo(d, -R * 1.2);
    ctx.lineTo(d + R * 2.4, R * 1.2);
    ctx.moveTo(d + R * 2.4, -R * 1.2);
    ctx.lineTo(d, R * 1.2);
  }
  ctx.stroke();
  ctx.restore();
  // The band between the two, and the rings of its cradle.
  ctx.fillStyle = "#1c1917";
  ctx.fillRect(-L * 0.065, -R * 1.02, L * 0.045, R * 2.04);
  ctx.strokeStyle = "#15120f";
  ctx.lineWidth = L * 0.022;
  for (const at of [L * 0.06, L * 0.3]) {
    ctx.beginPath();
    ctx.ellipse(at, 0, R * 0.34, R * 1.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------------------------------ */
/* My Company AI: an office in isometric pixel art.                                            */
/* ------------------------------------------------------------------------------------------ */

/** The office is drawn this small and shown enlarged, pixel for pixel. */
export const OFFICE = { width: 284, height: 190 } as const;
const ISO = { tw: 28, th: 14, zh: 15, ox: 121, oy: 53 } as const;

/** The four desks a request goes through, in order, where each is on the floor, and the colour of who sits at it. */
export const DESKS = [
  { role: "coordination", x: 1.5, y: 1.5, shirt: "#e8632a", hair: "#3a241a", skin: "#d9a273" },
  { role: "research", x: 6.3, y: 1.3, shirt: "#e9e3d6", hair: "#1c1a1a", skin: "#8d5a3a" },
  { role: "creation", x: 6.7, y: 4.8, shirt: "#4d8a4a", hair: "#241a14", skin: "#c68d5e" },
  { role: "review", x: 1.9, y: 5.0, shirt: "#3f78b8", hair: "#6b3a1f", skin: "#e2b48c" },
] as const;

/** What the office is doing: which desk is lit (-1: none), how many desks are done, and where the request is along its way (0 at the first desk, 3 at the last; null while it is nowhere). */
export interface OfficeState {
  readonly lit: number;
  readonly done: number;
  readonly envelope: number | null;
  readonly t: number;
}

const iso = (gx: number, gy: number, gz: number): [number, number] => [ISO.ox + ((gx - gy) * ISO.tw) / 2, ISO.oy + ((gx + gy) * ISO.th) / 2 - gz * ISO.zh];

function face(ctx: Context, points: readonly (readonly [number, number])[], colour: string): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  points.forEach(([x, y], index) => (index === 0 ? ctx.moveTo(Math.round(x), Math.round(y)) : ctx.lineTo(Math.round(x), Math.round(y))));
  ctx.closePath();
  ctx.fill();
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly wx: number;
  readonly wy: number;
  readonly wz: number;
  /** Its top, its face to the lower left (at y + wy) and its face to the lower right (at x + wx). */
  readonly top: string;
  readonly left: string;
  readonly right: string;
  /** Drawn after everything at its depth (what stands on something). */
  readonly lift?: number;
}

function drawBox(ctx: Context, box: Box): void {
  const { x, y, z, wx, wy, wz } = box;
  face(ctx, [iso(x, y, z + wz), iso(x + wx, y, z + wz), iso(x + wx, y + wy, z + wz), iso(x, y + wy, z + wz)], box.top);
  face(ctx, [iso(x, y + wy, z + wz), iso(x + wx, y + wy, z + wz), iso(x + wx, y + wy, z), iso(x, y + wy, z)], box.left);
  face(ctx, [iso(x + wx, y, z + wz), iso(x + wx, y + wy, z + wz), iso(x + wx, y + wy, z), iso(x + wx, y, z)], box.right);
}

/** Where a desk's middle is in the office's picture, as fractions of it: its label goes there. */
export function deskAt(index: number): { u: number; v: number } {
  const desk = DESKS[index]!;
  const [sx, sy] = iso(desk.x + 1, desk.y + 0.5, 1.95);
  return { u: sx / OFFICE.width, v: sy / OFFICE.height };
}

/** Where the request is in the office's picture when it is `along` its way (0..3), over the desks. */
function envelopeAt(along: number): [number, number] {
  const clamped = Math.min(DESKS.length - 1, Math.max(0, along));
  const from = Math.min(DESKS.length - 2, Math.floor(clamped));
  const k = clamped - from;
  const a = DESKS[from]!;
  const b = DESKS[from + 1]!;
  const ease = k * k * (3 - 2 * k);
  return iso(a.x + 1 + (b.x - a.x) * ease, a.y + 0.5 + (b.y - a.y) * ease, 1.75 + Math.sin(Math.PI * ease) * 0.7);
}

/**
 * Paints the office on a canvas of OFFICE.width × OFFICE.height (the interface's own small
 * canvas, or a buffer: see `officeStill`): the room, the four desks and who sits at them, the
 * way a request takes between them, and the request itself where it is.
 */
export function paintOffice(ctx: Context, state: OfficeState): void {
  const { lit, done, envelope, t } = state;
  ctx.clearRect(0, 0, OFFICE.width, OFFICE.height);

  // The floor: boards, a shade apart, along one way of the room.
  const boards = ["#8f5d36", "#7f5230", "#99663c", "#855631"];
  for (let gx = 0; gx < 11; gx += 1) {
    for (let gy = 0; gy < 8; gy += 1) {
      face(ctx, [iso(gx, gy, 0), iso(gx + 1, gy, 0), iso(gx + 1, gy + 1, 0), iso(gx, gy + 1, 0)], boards[(gx + (gy >> 1)) % boards.length]!);
    }
  }
  // A rug under the far desks.
  face(ctx, [iso(4.6, 0.8, 0), iso(9.6, 0.8, 0), iso(9.6, 3.2, 0), iso(4.6, 3.2, 0)], "#5c3a2a");
  face(ctx, [iso(4.8, 1.0, 0), iso(9.4, 1.0, 0), iso(9.4, 3.0, 0), iso(4.8, 3.0, 0)], "#6b4532");
  // The two walls behind.
  face(ctx, [iso(0, 0, 3.1), iso(11, 0, 3.1), iso(11, 0, 0), iso(0, 0, 0)], "#3d302b");
  face(ctx, [iso(0, 0, 3.1), iso(0, 8, 3.1), iso(0, 8, 0), iso(0, 0, 0)], "#312622");
  face(ctx, [iso(0, 0, 3.1), iso(11, 0, 3.1), iso(11, -0.25, 3.1), iso(0, -0.25, 3.1)], "#57463e");
  face(ctx, [iso(0, 0, 3.1), iso(0, 8, 3.1), iso(-0.25, 8, 3.1), iso(-0.25, 0, 3.1)], "#4b3b34");
  // A window in each, the evening in it.
  face(ctx, [iso(2.2, 0, 2.5), iso(4.4, 0, 2.5), iso(4.4, 0, 1.2), iso(2.2, 0, 1.2)], "#f0a45a");
  face(ctx, [iso(2.3, 0, 2.4), iso(4.3, 0, 2.4), iso(4.3, 0, 1.3), iso(2.3, 0, 1.3)], "#ffd9a0");
  face(ctx, [iso(0, 2.6, 2.5), iso(0, 4.4, 2.5), iso(0, 4.4, 1.2), iso(0, 2.6, 1.2)], "#c9793c");
  face(ctx, [iso(0, 2.7, 2.4), iso(0, 4.3, 2.4), iso(0, 4.3, 1.3), iso(0, 2.7, 1.3)], "#f2b877");

  const boxes: Box[] = [];
  const put = (box: Box) => boxes.push(box);
  // The servers against the far wall, shelves against the other, plants, a sofa.
  put({ x: 8.6, y: 0.1, z: 0, wx: 1.9, wy: 0.8, wz: 2.5, top: "#2b2826", left: "#1a1817", right: "#232120" });
  put({ x: 0.1, y: 5.4, z: 0, wx: 0.6, wy: 2.2, wz: 2.2, top: "#8a5c36", left: "#5f3d22", right: "#734a2a" });
  put({ x: 9.2, y: 5.4, z: 0, wx: 0.8, wy: 2.0, wz: 0.55, top: "#d9682c", left: "#9c4418", right: "#b9521f" });
  put({ x: 9.75, y: 5.4, z: 0.55, wx: 0.25, wy: 2.0, wz: 0.55, top: "#e27434", left: "#9c4418", right: "#b9521f" });
  for (const [px, py] of [
    [0.3, 0.4],
    [5.0, 0.3],
    [10.1, 3.6],
    [4.6, 6.9],
  ] as const) {
    put({ x: px, y: py, z: 0, wx: 0.5, wy: 0.5, wz: 0.45, top: "#8a6a55", left: "#5b4336", right: "#6e5343" });
    put({ x: px - 0.12, y: py - 0.12, z: 0.45, wx: 0.74, wy: 0.74, wz: 0.5, top: "#4f9a46", left: "#2f6b2c", right: "#3b7f36", lift: 0.1 });
    put({ x: px + 0.05, y: py + 0.05, z: 0.95, wx: 0.4, wy: 0.4, wz: 0.4, top: "#63b257", left: "#3b7f36", right: "#49913f", lift: 0.2 });
  }
  // The desks, what is on them, and who sits at them (towards the lower left of each).
  DESKS.forEach((desk, index) => {
    const on = index === lit;
    const worked = index < done;
    put({ x: desk.x, y: desk.y, z: 0, wx: 2, wy: 1, wz: 0.78, top: on ? "#d99a5c" : "#b47d48", left: "#7c5430", right: "#966639" });
    const screen = on ? "#ffc27a" : worked ? "#ff8a3c" : "#3d6f8f";
    put({ x: desk.x + 0.65, y: desk.y + 0.12, z: 0.78, wx: 0.75, wy: 0.14, wz: 0.6, top: "#1d1b1a", left: screen, right: "#141312", lift: 0.3 });
    put({ x: desk.x + 1.5, y: desk.y + 0.5, z: 0.78, wx: 0.2, wy: 0.2, wz: 0.2, top: "#efe7da", left: "#bfb6a6", right: "#d6cdbd", lift: 0.3 });
    // The chair and the person, a head that nods as they work.
    const cx = desk.x + 0.78;
    const cy = desk.y + 1.12;
    const nod = on ? Math.round(Math.sin(t * 7 + index) * 0.5 + 0.5) * 0.06 : 0;
    put({ x: cx - 0.05, y: cy + 0.4, z: 0, wx: 0.6, wy: 0.14, wz: 1.0, top: "#2a2623", left: "#1a1716", right: "#221f1d" });
    put({ x: cx, y: cy, z: 0.3, wx: 0.5, wy: 0.42, wz: 0.62, top: desk.shirt, left: shade(desk.shirt, 0.72), right: shade(desk.shirt, 0.86), lift: 0.05 });
    put({ x: cx + 0.04, y: cy + 0.02, z: 0.92 - nod, wx: 0.42, wy: 0.4, wz: 0.4, top: desk.hair, left: desk.skin, right: shade(desk.skin, 0.86), lift: 0.1 });
    put({ x: cx + 0.02, y: cy + 0.26, z: 1.2 - nod, wx: 0.46, wy: 0.18, wz: 0.16, top: desk.hair, left: desk.hair, right: shade(desk.hair, 0.8), lift: 0.15 });
  });
  boxes.sort((a, b) => a.x + a.wx / 2 + a.y + a.wy / 2 + (a.lift ?? 0) - (b.x + b.wx / 2 + b.y + b.wy / 2 + (b.lift ?? 0)));
  for (const box of boxes) drawBox(ctx, box);

  // The lights of the servers.
  for (let row = 0; row < 6; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      const [sx, sy] = iso(8.8 + col * 0.34, 0.9, 0.35 + row * 0.36);
      ctx.fillStyle = (row * 3 + col + Math.floor(t * 3)) % 4 === 0 ? "#ffd08a" : "#e0701f";
      ctx.fillRect(Math.round(sx), Math.round(sy), 3, 1);
    }
  }
  // The light of each desk that works, warm on what is round it.
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  DESKS.forEach((desk, index) => {
    if (index !== lit) return;
    const [gx, gy] = iso(desk.x + 1, desk.y + 0.6, 0.9);
    const glow = ctx.createRadialGradient(gx, gy, 2, gx, gy, 58);
    glow.addColorStop(0, "rgba(255, 150, 60, 0.42)");
    glow.addColorStop(1, "rgba(255, 150, 60, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(gx - 60, gy - 60, 120, 120);
  });
  ctx.restore();

  // The way a request takes, in dots over the desks: lit behind it.
  for (let step = 0; step < (DESKS.length - 1) * 9 + 1; step += 1) {
    const along = step / 9;
    const [sx, sy] = envelopeAt(along);
    const passed = envelope !== null ? along <= envelope + 0.02 : along <= done - 1 + 0.02;
    ctx.fillStyle = passed ? "#ffb347" : "rgba(236, 231, 222, 0.3)";
    ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 2, 2);
  }
  // The request: a small envelope of light.
  if (envelope !== null) {
    const [ex, ey] = envelopeAt(envelope);
    const x = Math.round(ex) - 7;
    const y = Math.round(ey) - 5;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const halo = ctx.createRadialGradient(x + 7, y + 5, 1, x + 7, y + 5, 20);
    halo.addColorStop(0, "rgba(255, 190, 90, 0.6)");
    halo.addColorStop(1, "rgba(255, 190, 90, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(x - 14, y - 16, 42, 42);
    ctx.restore();
    ctx.fillStyle = "#fff0c9";
    ctx.fillRect(x, y, 14, 10);
    ctx.strokeStyle = "#c26a1a";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, 13, 9);
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 1);
    ctx.lineTo(x + 7, y + 6);
    ctx.lineTo(x + 13, y + 1);
    ctx.stroke();
  }
}

/** A colour, darker: `k` of what it was. */
function shade(hex: string, k: number): string {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  const part = (value: number) => Math.round(Math.min(255, Math.max(0, value * k)));
  return `rgb(${part((n >> 16) & 255)}, ${part((n >> 8) & 255)}, ${part(n & 255)})`;
}

let officeBuffer: HTMLCanvasElement | null = null;
/** The office at rest, painted once into a buffer of its own size: what the bench and the panel show of it. */
function officeStill(): HTMLCanvasElement | null {
  if (officeBuffer) return officeBuffer;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = OFFICE.width;
  canvas.height = OFFICE.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  paintOffice(ctx, { lit: 0, done: 0, envelope: 0.55, t: 0 });
  officeBuffer = canvas;
  return canvas;
}

/* ------------------------------------------------------------------------------------------ */
/* Rick Clone: a head of points.                                                               */
/* ------------------------------------------------------------------------------------------ */

const HEAD = { rings: 34, spokes: 36 } as const;
type Profile = readonly (readonly [number, number])[];
/**
 * Its shape, by height (0 under the chin, 1 at the crown): half its width, how far its face
 * comes forward, how far its skull goes back. Nobody's: the proportions any head has.
 */
const HEAD_WIDE: Profile = [
  [0, 0.24],
  [0.08, 0.38],
  [0.2, 0.56],
  [0.35, 0.655],
  [0.5, 0.7],
  [0.7, 0.72],
  [0.85, 0.62],
  [0.95, 0.37],
  [1, 0.04],
];
const HEAD_FRONT: Profile = [
  [0, 0.5],
  [0.07, 0.74],
  [0.16, 0.71],
  [0.24, 0.77],
  [0.34, 0.775],
  [0.5, 0.75],
  [0.59, 0.8],
  [0.75, 0.79],
  [0.9, 0.6],
  [0.97, 0.34],
  [1, 0.04],
];
const HEAD_BACK: Profile = [
  [0, 0.06],
  [0.1, 0.3],
  [0.2, 0.52],
  [0.35, 0.78],
  [0.55, 0.92],
  [0.75, 0.9],
  [0.9, 0.68],
  [0.97, 0.38],
  [1, 0.04],
];
/** How round its sections are: 1 an ellipse, less a squarer face. */
const HEAD_ROUND = 0.82;
/** The height of its lips, in the profiles' measure and in its own (-1 under the chin, 1 at the crown). */
const LIPS = { v: 0.24, y: -0.52, half: 0.2 } as const;
/** The neck and the shoulders under it: the height of each ring, half its width, half its depth. */
const BUST: readonly (readonly [number, number, number])[] = [
  [-1.02, 0.31, 0.33],
  [-1.14, 0.3, 0.33],
  [-1.26, 0.3, 0.34],
  [-1.38, 0.33, 0.36],
  [-1.5, 0.46, 0.4],
  [-1.6, 0.78, 0.44],
  [-1.71, 1.1, 0.47],
  [-1.84, 1.33, 0.5],
  [-1.99, 1.44, 0.52],
  [-2.16, 1.48, 0.54],
  [-2.34, 1.5, 0.55],
];

function along(profile: Profile, v: number): number {
  for (let i = 1; i < profile.length; i += 1) {
    const [v1, a1] = profile[i]!;
    if (v <= v1) {
      const [v0, a0] = profile[i - 1]!;
      return a0 + ((a1 - a0) * (v - v0)) / (v1 - v0);
    }
  }
  return profile[profile.length - 1]![1];
}

let headPoints: Float32Array | null = null;

/**
 * The head at rest: points on rings from its crown to under its chin (x to its left, y up, z
 * forward), closer together on its face, which has a brow, the hollows of the eyes, a nose,
 * cheekbones, lips and a chin. Nobody's: a shape.
 */
function headAtRest(): Float32Array {
  if (headPoints) return headPoints;
  const { rings, spokes } = HEAD;
  const points = new Float32Array((rings + 1) * spokes * 3);
  for (let j = 0; j <= rings; j += 1) {
    const v = 1 - j / rings;
    const y = v * 2 - 1;
    const wide = along(HEAD_WIDE, v);
    const front = along(HEAD_FRONT, v);
    const back = along(HEAD_BACK, v);
    for (let i = 0; i < spokes; i += 1) {
      // Round the head from its face, the spokes closer together there: a face has more to say than a nape.
      const u = (i / spokes) * Math.PI * 2 - Math.PI;
      const phi = Math.PI / 2 + u - 0.42 * Math.sin(u);
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      let x = wide * Math.sign(c) * Math.abs(c) ** HEAD_ROUND;
      let z = (s > 0 ? front : back) * Math.sign(s) * Math.abs(s) ** HEAD_ROUND;
      if (z > 0) {
        const ax = Math.abs(x);
        // The nose: a ridge that grows from between the eyes to its tip, and is gone a little under it.
        const down = (0.06 - y) / 0.32;
        const ridge = down <= 0 ? 0 : down <= 1 ? down ** 0.8 : Math.max(0, 1 - (down - 1) / 0.3);
        z += 0.2 * ridge * Math.exp(-((x / (0.07 + 0.05 * Math.min(1, Math.max(0, down)))) ** 2));
        z += 0.035 * Math.exp(-(((y - 0.17) / 0.06) ** 2 + (x / 0.5) ** 2)); // the brow
        z -= 0.075 * Math.exp(-(((ax - 0.3) / 0.13) ** 2 + ((y - 0.02) / 0.085) ** 2)); // the eyes
        z += 0.03 * Math.exp(-(((ax - 0.43) / 0.14) ** 2 + ((y + 0.12) / 0.12) ** 2)); // the cheekbones
        z += 0.04 * Math.exp(-((x / LIPS.half) ** 2 + ((y - LIPS.y) / 0.055) ** 2)); // the lips
        z -= 0.02 * Math.exp(-((x / 0.2) ** 2 + ((y + 0.66) / 0.05) ** 2)); // the hollow under them
      }
      // The ears, at its sides.
      x += Math.sign(x) * 0.08 * Math.exp(-(((y + 0.08) / 0.17) ** 2 + ((z + 0.08) / 0.16) ** 2));
      const at = (j * spokes + i) * 3;
      points[at] = x;
      points[at + 1] = y;
      points[at + 2] = z;
    }
  }
  headPoints = points;
  return points;
}

const HEAD_LINES = [0.04, 0.09, 0.15, 0.24] as const;
const HEAD_DOTS = ["rgba(200, 110, 60, 0.2)", "rgba(255, 190, 140, 0.6)", "rgba(255, 215, 175, 0.82)", "rgba(255, 238, 208, 1)"] as const;
/** How much a point faces the visitor, in four steps: 0 the back of the head. */
const facingStep = (depth: number): number => (depth <= 0 ? 0 : 1 + Math.min(2, Math.floor(depth * 3.3)));

/**
 * Paints the head and the shoulders under it, turned `yaw` from facing the visitor (negative:
 * towards the picture's left), its mouth as it is told: `open` (0..1, the jaw down) and `wide`
 * (-1 rounded .. 1 spread). `size` is the head's height in pixels, (cx, cy) its middle: the
 * shoulders go 1.2 of that height further down.
 */
export function paintHead(ctx: Context, cx: number, cy: number, size: number, t: number, mouth: { readonly open: number; readonly wide: number }, yaw = -1.0): void {
  const rest = headAtRest();
  const { rings, spokes } = HEAD;
  const count = (rings + 1) * spokes;
  const scale = size / 2;
  const turn = yaw + Math.sin(t * 0.5) * 0.06;
  const cosY = Math.cos(turn);
  const sinY = Math.sin(turn);
  const jaw = mouth.open * 0.12;

  // The neck and the shoulders, behind the head: rings that fade as they go down.
  ctx.lineWidth = Math.max(0.6, size * 0.0035);
  BUST.forEach(([y, wide, deep], ring) => {
    const middle = ring < 4 ? -0.16 : -0.1;
    const steps = Math.round(20 + wide * 22);
    const fade = 1 - (ring / BUST.length) * 0.82;
    const sy = cy - y * scale;
    ctx.strokeStyle = `rgba(255, 150, 70, ${0.26 * fade})`;
    ctx.beginPath();
    for (let k = 0; k <= steps; k += 1) {
      const angle = (k / steps) * Math.PI * 2;
      const x = Math.cos(angle) * wide;
      const z = middle + Math.sin(angle) * deep;
      const sx = cx + (x * cosY + z * sinY) * scale;
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    // Its points, on the half that faces the visitor.
    ctx.fillStyle = `rgba(255, 205, 160, ${0.7 * fade})`;
    const r = Math.max(0.6, size * 0.0045);
    for (let k = 0; k < steps; k += 1) {
      const angle = (k / steps) * Math.PI * 2;
      const x = Math.cos(angle) * wide;
      const z = middle + Math.sin(angle) * deep;
      if (-x * sinY + (z - middle) * cosY <= 0) continue;
      ctx.fillRect(cx + (x * cosY + z * sinY) * scale - r, sy - r, r * 2, r * 2);
    }
  });

  const px = new Float32Array(count);
  const py = new Float32Array(count);
  const step = new Uint8Array(count);
  for (let n = 0; n < count; n += 1) {
    let x = rest[n * 3]!;
    let y = rest[n * 3 + 1]!;
    const z = rest[n * 3 + 2]!;
    // The mouth: the jaw goes down under the lips, the corners come in or go out.
    if (z > 0.2) {
      const near = Math.exp(-((x / 0.36) ** 2 + ((y + 0.64) / 0.3) ** 2));
      if (y < LIPS.y + 0.02) y -= jaw * near;
      x *= 1 + mouth.wide * 0.1 * near;
    }
    px[n] = cx + (x * cosY + z * sinY) * scale;
    py[n] = cy - y * scale;
    step[n] = facingStep(-x * sinY + z * cosY);
  }
  // The lines along the rings and down the spokes, brighter where they face the visitor: four strokes in all.
  ctx.lineWidth = Math.max(0.6, size * 0.003);
  for (let level = 0; level < HEAD_LINES.length; level += 1) {
    ctx.strokeStyle = `rgba(255, 150, 70, ${HEAD_LINES[level]})`;
    ctx.beginPath();
    for (let j = 0; j <= rings; j += 1) {
      for (let i = 0; i < spokes; i += 1) {
        const a = j * spokes + i;
        const b = j * spokes + ((i + 1) % spokes);
        if (Math.min(step[a]!, step[b]!) === level) {
          ctx.moveTo(px[a]!, py[a]!);
          ctx.lineTo(px[b]!, py[b]!);
        }
        if (j < rings) {
          const c = a + spokes;
          if (Math.min(step[a]!, step[c]!) === level) {
            ctx.moveTo(px[a]!, py[a]!);
            ctx.lineTo(px[c]!, py[c]!);
          }
        }
      }
    }
    ctx.stroke();
  }
  // The points.
  for (let level = 0; level < HEAD_DOTS.length; level += 1) {
    ctx.fillStyle = HEAD_DOTS[level]!;
    const r = Math.max(0.6, size * (level === 0 ? 0.0035 : 0.0045 + 0.0016 * level));
    for (let n = 0; n < count; n += 1) {
      if (step[n] === level) ctx.fillRect(px[n]! - r, py[n]! - r, r * 2, r * 2);
    }
  }
  // The lips, drawn: two lines that part as the jaw goes down, the dark of the mouth between them.
  const half = LIPS.half * (1 + mouth.wide * 0.22);
  const lipWide = along(HEAD_WIDE, LIPS.v);
  const lipFront = along(HEAD_FRONT, LIPS.v) + 0.048;
  const upper: number[] = [];
  const lower: number[] = [];
  for (let k = 0; k <= 12; k += 1) {
    const x = -half + (2 * half * k) / 12;
    const q = 1 - (x / half) ** 2;
    const z = lipFront * (1 - Math.min(1, Math.abs(x) / lipWide) ** (2 / HEAD_ROUND)) ** (HEAD_ROUND / 2);
    const sx = cx + (x * cosY + z * sinY) * scale;
    upper.push(sx, cy - (LIPS.y + 0.02 + (0.008 + 0.02 * mouth.open) * q) * scale);
    lower.push(sx, cy - (LIPS.y - 0.005 - (0.01 + jaw * 1.05) * q) * scale);
  }
  ctx.fillStyle = "rgba(6, 4, 3, 0.92)";
  ctx.beginPath();
  for (let k = 0; k <= 12; k += 1) {
    if (k === 0) ctx.moveTo(upper[0]!, upper[1]!);
    else ctx.lineTo(upper[k * 2]!, upper[k * 2 + 1]!);
  }
  for (let k = 12; k >= 0; k -= 1) ctx.lineTo(lower[k * 2]!, lower[k * 2 + 1]!);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 222, 184, 0.95)";
  ctx.lineWidth = Math.max(1, size * 0.008);
  ctx.lineJoin = "round";
  for (const line of [upper, lower]) {
    ctx.beginPath();
    for (let k = 0; k <= 12; k += 1) {
      if (k === 0) ctx.moveTo(line[0]!, line[1]!);
      else ctx.lineTo(line[k * 2]!, line[k * 2 + 1]!);
    }
    ctx.stroke();
  }
}

/* ------------------------------------------------------------------------------------------ */
/* The film, and the cut.                                                                      */
/* ------------------------------------------------------------------------------------------ */

const greys = new WeakMap<Source, Map<string, HTMLCanvasElement>>();

/** A frame in black and white, as a film projects it: drawn once for a size and kept. */
export function paintGrey(ctx: Context, source: Source, focus: readonly [number, number, number, number], x: number, y: number, w: number, h: number, corners = 0.6): void {
  const key = `${Math.round(w)}x${Math.round(h)}:${focus.join(",")}`;
  let kept = greys.get(source);
  if (!kept) {
    kept = new Map();
    greys.set(source, kept);
  }
  let canvas = kept.get(key);
  if (!canvas && typeof document !== "undefined") {
    // Worked out small: it is a soft picture, and a large one would be read back from the GPU for nothing.
    const bw = Math.max(2, Math.min(640, Math.round(w)));
    const bh = Math.max(2, Math.round((bw * h) / w));
    canvas = document.createElement("canvas");
    canvas.width = bw;
    canvas.height = bh;
    const own = canvas.getContext("2d", { willReadFrequently: true });
    if (own) {
      cover(own, source, focus, 0, 0, bw, bh);
      try {
        const data = own.getImageData(0, 0, bw, bh);
        const px = data.data;
        for (let i = 0; i < px.length; i += 4) {
          const light = 0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!;
          // The frame is a night: its middle tones are lifted, or the hall, which is dark too, swallows it.
          const v = 255 * Math.min(1, Math.max(0, (light - 12) / 205)) ** 0.62;
          px[i] = v;
          px[i + 1] = v * 0.985;
          px[i + 2] = v * 0.96;
        }
        own.putImageData(data, 0, 0);
      } catch {
        // A picture that cannot be read back stays as it is.
      }
    }
    kept.set(key, canvas);
  }
  if (canvas) ctx.drawImage(canvas, x, y, w, h);
  const dark = ctx.createRadialGradient(x + w * 0.55, y + h * 0.45, h * 0.2, x + w * 0.55, y + h * 0.45, w * 0.75);
  dark.addColorStop(0, "rgba(10, 9, 8, 0)");
  dark.addColorStop(1, `rgba(10, 9, 8, ${corners})`);
  ctx.fillStyle = dark;
  ctx.fillRect(x, y, w, h);
}

/**
 * A wide picture with the window of a vertical cut on it: what is outside the window is turned
 * down, and the window has a frame of the house's orange.
 */
export function paintSourceWithWindow(ctx: Context, source: Source, x: number, y: number, w: number, h: number, at: number, line = 3): void {
  cover(ctx, source, [0, 0, 1, 1], x, y, w, h);
  const window = cropWindow(w, h, at);
  ctx.fillStyle = "rgba(10, 9, 8, 0.58)";
  ctx.fillRect(x, y, window.x, h);
  ctx.fillRect(x + window.x + window.width, y, w - window.x - window.width, h);
  ctx.strokeStyle = SIGNAL;
  ctx.lineWidth = line;
  ctx.strokeRect(x + window.x + line / 2, y + line / 2, window.width - line, h - line);
}

/** The vertical cut itself: the part of the wide picture the window holds, filling a box of 9:16. */
export function paintVerticalCut(ctx: Context, source: Source, x: number, y: number, w: number, h: number, at: number): void {
  const [sw, sh] = sizeOf(source);
  if (!(sw > 0 && sh > 0)) return;
  const window = cropWindow(sw, sh, at);
  ctx.drawImage(source, window.x, 0, window.width, sh, x, y, w, h);
}

/* ------------------------------------------------------------------------------------------ */
/* The six, small and large.                                                                   */
/* ------------------------------------------------------------------------------------------ */

/**
 * Where a picture did not come (the network refused it): a plate that says so without words — a
 * frame, and the sign of a picture struck through. Nothing is made up in its place.
 */
export function paintMissing(ctx: Context, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = "#0b0a09";
  ctx.fillRect(x, y, w, h);
  const line = Math.max(1, Math.min(w, h) * 0.006);
  const inset = Math.min(w, h) * 0.06;
  ctx.lineWidth = line;
  ctx.strokeStyle = "rgba(236, 231, 222, 0.14)";
  ctx.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  // The sign: a small frame, a horizon and a sun in it, and a stroke across.
  const s = Math.min(w, h) * 0.2;
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.lineWidth = line * 1.6;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(236, 231, 222, 0.42)";
  ctx.strokeRect(cx - s * 0.8, cy - s * 0.55, s * 1.6, s * 1.1);
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.8, cy + s * 0.3);
  ctx.lineTo(cx - s * 0.25, cy - s * 0.1);
  ctx.lineTo(cx + s * 0.15, cy + s * 0.22);
  ctx.lineTo(cx + s * 0.4, cy + s * 0.02);
  ctx.lineTo(cx + s * 0.8, cy + s * 0.34);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + s * 0.42, cy - s * 0.26, s * 0.09, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#ff4f00";
  ctx.beginPath();
  ctx.moveTo(cx - s * 1.05, cy + s * 0.8);
  ctx.lineTo(cx + s * 1.05, cy - s * 0.8);
  ctx.stroke();
  ctx.restore();
}

/** Where the window of the cut stands on the still pictures of MilClip: on the one who moves. */
const STILL_WINDOW = 0.6;

/**
 * Paints an experiment's small picture, for the bench: made to be read at that size. False when
 * the experiment has none of its own (a piece the catalogue gained since): the caller shows what it has.
 */
export function paintCover(ctx: Context, slug: string, x: number, y: number, w: number, h: number, image: Source | null): boolean {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = "#060505";
  ctx.fillRect(x, y, w, h);
  let painted = true;
  switch (slug) {
    case "llm-interview-academy":
      paintWaveform(ctx, x + w * 0.08, y + h * 0.14, w * 0.84, h * 0.72, 0.4, 1, 44);
      break;
    case "my-company-ai": {
      const office = officeStill();
      if (office) {
        ctx.imageSmoothingEnabled = false;
        // Two desks and who sits at one of them.
        const sw = 210;
        const sh = (sw * h) / w;
        ctx.drawImage(office, OFFICE.width - sw, 7, sw, sh, x, y, w, h);
        ctx.imageSmoothingEnabled = true;
      }
      break;
    }
    case "rick-clone":
      paintHead(ctx, x + w * 0.52, y + h * 0.41, h * 0.62, 0, { open: 0.3, wide: 0.2 });
      break;
    case "buraco-negro":
    case "vorcaro-film":
      if (!image) painted = false;
      else if (slug === "vorcaro-film") paintGrey(ctx, image, FOCUS[slug]!, x, y, w, h, 0.3);
      else cover(ctx, image, FOCUS[slug]!, x, y, w, h);
      break;
    case "milclip":
      if (!image) painted = false;
      else paintSourceWithWindow(ctx, image, x, y, w, h, STILL_WINDOW, Math.max(2, w * 0.012));
      break;
    default:
      painted = false;
  }
  ctx.restore();
  return painted;
}

/**
 * Paints an experiment's picture as the long panel shows it while the hall is walked: still, the
 * same composition the interface brings alive when the panel is looked at. False as for `paintCover`.
 */
export function paintHero(ctx: Context, slug: string, x: number, y: number, w: number, h: number, image: Source | null): boolean {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  let painted = true;
  switch (slug) {
    case "llm-interview-academy":
      paintWaveform(ctx, x + w * 0.1, y + h * 0.31, w * 0.58, h * 0.38, 0.4, 1, 72);
      paintMicrophone(ctx, x + w * 0.74, y + h * 0.52, h * 0.92);
      break;
    case "my-company-ai": {
      const office = officeStill();
      if (office) {
        ctx.imageSmoothingEnabled = false;
        const scale = Math.min(w / OFFICE.width, h / OFFICE.height);
        const dw = OFFICE.width * scale;
        const dh = OFFICE.height * scale;
        ctx.drawImage(office, x + w - dw, y + (h - dh) / 2, dw, dh);
        ctx.imageSmoothingEnabled = true;
      }
      break;
    }
    case "rick-clone":
      paintWaveform(ctx, x + w * 0.12, y + h * 0.14, w * 0.4, h * 0.2, 0.4, 0.5, 56);
      paintHead(ctx, x + w * 0.74, y + h * 0.43, h * 0.56, 0, { open: 0.3, wide: 0.1 });
      break;
    case "buraco-negro":
      if (!image) painted = false;
      else cover(ctx, image, FOCUS[slug]!, x, y, w, h);
      break;
    case "vorcaro-film":
      if (!image) painted = false;
      else paintGrey(ctx, image, FOCUS[slug]!, x, y, w, h);
      break;
    case "milclip": {
      if (!image) {
        painted = false;
        break;
      }
      // The wide picture with its window, an arrow, and the cut standing beside it.
      const sh = h * 0.56;
      const sw = (sh * 16) / 9;
      const sx = x + w * 0.1;
      const sy = y + h * 0.16;
      paintSourceWithWindow(ctx, image, sx, sy, sw, sh, STILL_WINDOW, 5);
      const ch = h * 0.74;
      const cw = (ch * 9) / 16;
      const cx = x + w - cw - w * 0.05;
      const cy = y + (h - ch) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, cw * 0.08);
      ctx.clip();
      paintVerticalCut(ctx, image, cx, cy, cw, ch, STILL_WINDOW);
      ctx.restore();
      ctx.strokeStyle = SIGNAL;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, cw * 0.08);
      ctx.stroke();
      const ax = sx + sw + (cx - sx - sw) * 0.3;
      const bx = sx + sw + (cx - sx - sw) * 0.7;
      const ay = sy + sh / 2;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, ay);
      ctx.moveTo(bx - 14, ay - 12);
      ctx.lineTo(bx, ay);
      ctx.lineTo(bx - 14, ay + 12);
      ctx.stroke();
      break;
    }
    default:
      painted = false;
  }
  ctx.restore();
  return painted;
}
