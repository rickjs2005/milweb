import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  NormalBlending,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type CanvasTexture,
  type Texture,
} from "three";
import { INNER_LINES, SKYLINE, type Point2 } from "@/game/world/layout/massing";
import type { FloorConsole } from "@/game/world/places";
import { INK, paintedTexture } from "@/game/world/text";

/**
 * The console on Rick's desk: a desk whose instruments are light. Three panes stand between him
 * and the room, as glass would, and what is on them is drawn in light — code on one, the
 * building on the middle one, how things are going on the third. Keys lie drawn on the desk's
 * top in front of him. At one end of the desk the building itself turns, a hand high, in lines.
 *
 * Nothing here is a thing: no glass, no screen, no keyboard was modelled or baked. The panes
 * are pictures of smoked glass with light drawn on it — the city, the room and Rick himself are
 * seen through them, a little darker —, and the keys and the model are light added to what is
 * behind. Nothing is written on it either: it says what kind of desk this is, not what is
 * being worked on.
 */

type Context = CanvasRenderingContext2D;

/** Pixels to the metre of a pane's picture. */
const DENSITY = 620;
const PAPER = INK.paper;
const SIGNAL = INK.signal;
/** How dark the glass of a pane is, and how much of what is behind it it hides. */
const SMOKE = "rgba(9, 9, 11, 0.46)";
/** How bright what is drawn on the panes is: light on glass, not a lamp. */
const PANE_LEVEL = 0.96;
const KEYS_LEVEL = 0.5;
const MODEL_LEVEL = 0.95;
/** The panes breathe a little: this much of their brightness, this often (radians a second). */
const BREATH = 0.07;
const BREATH_RATE = 1.3;
/** The model turns once in this many seconds. */
const MODEL_TURN = 26;
/** How thick the model is, front to back, as a fraction of its width. */
const MODEL_DEPTH = 0.16;

const alpha = (hex: string, opacity: number): string => {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
};

/** What every pane has: smoked glass, a hairline round it, and a bracket at each corner. */
function frame(ctx: Context, width: number, height: number): void {
  ctx.fillStyle = SMOKE;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = alpha(PAPER, 0.42);
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  ctx.strokeStyle = alpha(PAPER, 1);
  ctx.lineWidth = 6;
  const arm = Math.round(height * 0.07);
  for (const [x, y, dx, dy] of [
    [3, 3, 1, 1],
    [width - 3, 3, -1, 1],
    [3, height - 3, 1, -1],
    [width - 3, height - 3, -1, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x + dx * arm, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * arm);
    ctx.stroke();
  }
  // A rule under a short bar, top left: every pane begins the same way.
  ctx.fillStyle = alpha(SIGNAL, 0.95);
  ctx.fillRect(26, 26, Math.round(width * 0.09), 7);
  ctx.fillStyle = alpha(PAPER, 0.5);
  ctx.fillRect(26 + Math.round(width * 0.11), 26, Math.round(width * 0.2), 7);
  ctx.fillStyle = alpha(PAPER, 0.22);
  ctx.fillRect(26, 48, width - 52, 2);
}

/** Lines of code, as bars: how far each is indented, then the lengths of its words. */
function paintCode(ctx: Context, width: number, height: number): void {
  frame(ctx, width, height);
  const rows: readonly (readonly number[])[] = [
    [0, 46, 88, 30],
    [1, 64, 40],
    [1, 30, 96, 52],
    [2, 72, 34, 60],
    [2, 44, 110],
    [3, 58, 36, 24],
    [2, 18],
    [1, 18],
    [],
    [0, 58, 70],
    [1, 36, 84, 28, 44],
    [2, 90, 38],
    [2, 26, 62, 48],
    [1, 18],
    [0, 12],
  ];
  const step = (height - 96) / rows.length;
  const unit = width / 440;
  rows.forEach((row, index) => {
    const y = Math.round(74 + index * step);
    ctx.fillStyle = alpha(PAPER, 0.3);
    ctx.fillRect(28, y, 16 * unit, 9);
    let x = 28 + 34 * unit + (row[0] ?? 0) * 24 * unit;
    row.slice(1).forEach((length, word) => {
      // One word in a few is the one colour: a name being defined.
      ctx.fillStyle = (index * 3 + word) % 7 === 0 ? alpha(SIGNAL, 1) : alpha(PAPER, word % 2 ? 0.6 : 0.95);
      ctx.fillRect(x, y, length * unit, 9);
      x += (length + 10) * unit;
    });
  });
  // Where the hand is: a block of the one colour at the end of a line.
  ctx.fillStyle = alpha(SIGNAL, 0.9);
  ctx.fillRect(28 + 34 * unit + 3 * 24 * unit + 132 * unit, Math.round(74 + 5 * step) - 5, 9 * unit, 16);
}

/** The building in elevation, as the loading screen draws it, with a draughtsman's marks. */
function paintBuilding(ctx: Context, width: number, height: number): void {
  frame(ctx, width, height);
  // A field of points, as on drawing paper.
  ctx.fillStyle = alpha(PAPER, 0.16);
  for (let y = 80; y < height - 24; y += 32) for (let x = 40; x < width - 24; x += 32) ctx.fillRect(x, y, 2, 2);

  const xs = SKYLINE.map((point) => point[0]);
  const ys = SKYLINE.map((point) => point[1]);
  const [x0, x1, y1] = [Math.min(...xs), Math.max(...xs), Math.max(...ys)];
  const scale = Math.min((width * 0.74) / (x1 - x0), (height * 0.66) / y1);
  const left = (width - (x1 - x0) * scale) / 2;
  const ground = height - 74;
  const at = ([x, y]: Point2): [number, number] => [left + (x - x0) * scale, ground - y * scale];
  const trace = (points: readonly Point2[]) => {
    ctx.beginPath();
    points.forEach((point, index) => (index === 0 ? ctx.moveTo(...at(point)) : ctx.lineTo(...at(point))));
    ctx.stroke();
  };
  ctx.lineJoin = "round";
  ctx.strokeStyle = alpha(PAPER, 0.5);
  ctx.lineWidth = 3;
  for (const line of INNER_LINES) trace(line);
  ctx.strokeStyle = alpha(PAPER, 1);
  ctx.lineWidth = 6;
  trace(SKYLINE);
  // The ground it stands on, and how tall it is: a rule beside it with a mark at every tenth.
  ctx.strokeStyle = alpha(PAPER, 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left - 46, ground);
  ctx.lineTo(left + (x1 - x0) * scale + 46, ground);
  ctx.stroke();
  const rule = left - 30;
  ctx.beginPath();
  ctx.moveTo(rule, ground);
  ctx.lineTo(rule, ground - y1 * scale);
  ctx.stroke();
  for (let mark = 0; mark <= 10; mark += 1) {
    const y = ground - (y1 * scale * mark) / 10;
    ctx.fillStyle = alpha(PAPER, mark % 5 === 0 ? 0.9 : 0.45);
    ctx.fillRect(rule - (mark % 5 === 0 ? 12 : 6), y - 1, mark % 5 === 0 ? 12 : 6, 2);
  }
  // The highest point, and the level being looked at: the one colour.
  const summit = at(SKYLINE.reduce((highest, point) => (point[1] > highest[1] ? point : highest)));
  ctx.strokeStyle = alpha(SIGNAL, 1);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(summit[0], summit[1], 9, 0, Math.PI * 2);
  ctx.stroke();
  const level = ground - y1 * scale * 0.56;
  ctx.setLineDash([14, 9]);
  ctx.beginPath();
  ctx.moveTo(left - 20, level);
  ctx.lineTo(left + (x1 - x0) * scale + 20, level);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = alpha(SIGNAL, 0.95);
  ctx.fillRect(left + (x1 - x0) * scale + 26, level - 4, 40, 8);
}

/** How things are going: a line that climbs, columns, and a dial three quarters round. */
function paintReadings(ctx: Context, width: number, height: number): void {
  frame(ctx, width, height);
  const left = 34;
  const right = width - 34;
  // The line.
  const top = 84;
  const base = Math.round(height * 0.5);
  const values = [0.18, 0.24, 0.2, 0.36, 0.33, 0.5, 0.46, 0.62, 0.7, 0.66, 0.84, 0.92];
  ctx.strokeStyle = alpha(PAPER, 0.22);
  ctx.lineWidth = 2;
  for (let line = 0; line <= 3; line += 1) {
    const y = top + ((base - top) * line) / 3;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }
  ctx.strokeStyle = alpha(PAPER, 1);
  ctx.lineWidth = 6;
  ctx.lineJoin = "round";
  ctx.beginPath();
  values.forEach((value, index) => {
    const x = left + ((right - left) * index) / (values.length - 1);
    const y = base - (base - top) * value;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = alpha(SIGNAL, 1);
  ctx.beginPath();
  ctx.arc(right, base - (base - top) * values.at(-1)!, 8, 0, Math.PI * 2);
  ctx.fill();
  // The columns.
  const floor = height - 36;
  const tall = floor - base - 34;
  const columns = [0.42, 0.66, 0.5, 0.82, 0.6, 0.94, 0.72];
  const span = (right - left) * 0.56;
  const column = span / columns.length;
  columns.forEach((value, index) => {
    ctx.fillStyle = index === 5 ? alpha(SIGNAL, 0.95) : alpha(PAPER, 0.62);
    ctx.fillRect(left + index * column, floor - tall * value, column * 0.56, tall * value);
  });
  ctx.fillStyle = alpha(PAPER, 0.5);
  ctx.fillRect(left, floor + 4, span, 2);
  // The dial.
  const radius = Math.min(tall * 0.5, (right - left) * 0.16);
  const cx = right - radius - 6;
  const cy = floor - radius;
  ctx.lineWidth = 9;
  ctx.strokeStyle = alpha(PAPER, 0.22);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0.75 * Math.PI, 2.25 * Math.PI);
  ctx.stroke();
  ctx.strokeStyle = alpha(SIGNAL, 1);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0.75 * Math.PI, 1.86 * Math.PI);
  ctx.stroke();
}

/** Keys drawn on the desk's top: four rows, a wide one at the bottom, and a pad beside them. */
function paintKeys(ctx: Context, width: number, height: number): void {
  const pad = Math.round(width * 0.2);
  const board = width - pad - 22;
  const rows = 4;
  const keys = 13;
  const gap = 6;
  const key = (board - gap * (keys - 1)) / keys;
  const tall = (height - gap * (rows - 1) - 8) / rows;
  ctx.lineWidth = 2;
  for (let row = 0; row < rows; row += 1) {
    const y = 4 + row * (tall + gap);
    for (let index = 0; index < keys; index += 1) {
      const x = 4 + index * (key + gap);
      // The bottom row has a long key in the middle.
      if (row === rows - 1 && index > 3 && index < 9) continue;
      ctx.strokeStyle = alpha(PAPER, 0.62);
      ctx.strokeRect(x, y, key, tall);
      if ((row * 5 + index * 3) % 11 === 0) {
        ctx.fillStyle = alpha(PAPER, 0.2);
        ctx.fillRect(x, y, key, tall);
      }
    }
  }
  const y = 4 + (rows - 1) * (tall + gap);
  ctx.strokeStyle = alpha(PAPER, 0.62);
  ctx.strokeRect(4 + 4 * (key + gap), y, 5 * key + 4 * gap, tall);
  // The key under the finger.
  ctx.fillStyle = alpha(SIGNAL, 0.85);
  ctx.fillRect(4 + 9 * (key + gap), 4 + (tall + gap), key, tall);
  // The pad.
  ctx.strokeStyle = alpha(PAPER, 0.62);
  ctx.strokeRect(board + 22, 4, pad - 6, height - 8);
  ctx.strokeStyle = alpha(SIGNAL, 0.9);
  ctx.beginPath();
  ctx.arc(board + 22 + (pad - 6) * 0.62, height * 0.4, 10, 0, Math.PI * 2);
  ctx.stroke();
}

/** The building in lines: its outline twice, a front and a back, joined at every corner. */
function modelGeometry(): BufferGeometry {
  const xs = SKYLINE.map((point) => point[0]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const scale = 1 / (x1 - x0);
  const middle = (x0 + x1) / 2;
  const half = MODEL_DEPTH / 2;
  const positions: number[] = [];
  const line = (a: Point2, b: Point2, za: number, zb: number) => {
    positions.push((a[0] - middle) * scale, a[1] * scale, za, (b[0] - middle) * scale, b[1] * scale, zb);
  };
  SKYLINE.forEach((point, index) => {
    const next = SKYLINE[(index + 1) % SKYLINE.length]!;
    line(point, next, half, half);
    line(point, next, -half, -half);
    line(point, point, half, -half);
  });
  // What is inside the outline is drawn on its face only.
  for (const run of INNER_LINES) for (let index = 1; index < run.length; index += 1) line(run[index - 1]!, run[index]!, half, half);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * A picture standing in the room, lit by nothing. `added` adds it to what is behind (light
 * thrown on a dark top); otherwise it is laid over it, and its own dark parts darken.
 */
const light = (map: Texture | null, level: number, added: boolean): MeshBasicMaterial =>
  new MeshBasicMaterial({
    map,
    color: new Color(level, level, level),
    transparent: true,
    blending: added ? AdditiveBlending : NormalBlending,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
    fog: false,
  });

/**
 * Independent of React; whoever owns it adds `root` to the scene and calls `update` once a
 * frame. `still` is for a visitor who asked for less motion: the model then stands as it is
 * drawn, and the panes do not breathe.
 */
export class HoloDesk {
  readonly root = new Group();
  /** Every picture it shows, so they can be sent to the GPU before the doors open. */
  readonly textures: CanvasTexture[] = [];
  private readonly panes: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  private readonly model: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly owned: (() => void)[] = [];
  private clock = 0;

  constructor(
    spec: FloorConsole,
    level: number,
    private readonly still: boolean,
  ) {
    this.root.name = "HoloDesk";
    const { panes, keys, model } = spec;

    /** A pane of `width`, with the picture `paint` draws, where `place` puts it. */
    const pane = (name: string, width: number, paint: (ctx: Context, w: number, h: number) => void, place: (mesh: Mesh) => void) => {
      const texture = paintedTexture(Math.round(width * DENSITY), Math.round(panes.height * DENSITY), paint);
      const mesh = new Mesh(new PlaneGeometry(width, panes.height), light(texture, PANE_LEVEL, false));
      mesh.name = `Pane:${name}`;
      place(mesh);
      mesh.renderOrder = 3;
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
      this.textures.push(texture);
      this.panes.push(mesh);
      this.owned.push(() => {
        texture.dispose();
        mesh.material.dispose();
        mesh.geometry.dispose();
      });
    };
    const y = level + panes.y;
    // The middle one is square to the room and is read from it; a wing hangs on each of its edges,
    // folded back towards whoever works here (+z).
    pane("building", panes.width, paintBuilding, (mesh) => {
      mesh.position.set(panes.x, y, panes.z);
      mesh.rotation.y = Math.PI;
    });
    const out = (panes.wing / 2) * Math.cos(panes.fold);
    const back = (panes.wing / 2) * Math.sin(panes.fold);
    // Seen from the room, +x is on the left: the code is there, as on a page one starts at the left.
    pane("code", panes.wing, paintCode, (mesh) => {
      mesh.position.set(panes.x + panes.width / 2 + out, y, panes.z + back);
      mesh.rotation.y = Math.PI + panes.fold;
    });
    pane("readings", panes.wing, paintReadings, (mesh) => {
      mesh.position.set(panes.x - panes.width / 2 - out, y, panes.z + back);
      mesh.rotation.y = Math.PI - panes.fold;
    });

    const wide = keys.x1 - keys.x0;
    const deep = keys.z1 - keys.z0;
    const drawn = paintedTexture(Math.round(wide * DENSITY), Math.round(deep * DENSITY), paintKeys);
    const board = new Mesh(new PlaneGeometry(wide, deep), light(drawn, KEYS_LEVEL, true));
    board.name = "Keys";
    // Flat on the desk's top, a hair over it, and the right way up for whoever stands behind it (+z).
    board.position.set((keys.x0 + keys.x1) / 2, level + keys.y + 0.006, (keys.z0 + keys.z1) / 2);
    board.rotation.set(-Math.PI / 2, 0, Math.PI);
    board.renderOrder = 3;
    board.updateMatrix();
    board.matrixAutoUpdate = false;
    this.root.add(board);
    this.textures.push(drawn);
    this.owned.push(() => {
      drawn.dispose();
      board.material.dispose();
      board.geometry.dispose();
    });

    const lines = new LineBasicMaterial({
      color: new Color().setStyle(SIGNAL, SRGBColorSpace).multiplyScalar(MODEL_LEVEL),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    this.model = new LineSegments(modelGeometry(), lines);
    this.model.name = "Model";
    this.model.position.set(model.x, level + model.y, model.z);
    this.model.scale.setScalar(model.size);
    // At rest it shows the room three quarters of its face.
    this.model.rotation.y = Math.PI * 0.82;
    this.model.renderOrder = 3;
    this.root.add(this.model);
    this.owned.push(() => {
      lines.dispose();
      this.model.geometry.dispose();
    });
  }

  /** How far round the model is (radians): tests read it. */
  get turn(): number {
    return this.model.rotation.y;
  }

  /** One frame. */
  update(delta: number): void {
    if (this.still) return;
    this.clock += delta;
    this.model.rotation.y += (delta * Math.PI * 2) / MODEL_TURN;
    const breath = PANE_LEVEL * (1 - BREATH + BREATH * Math.sin(this.clock * BREATH_RATE));
    for (const pane of this.panes) pane.material.color.setScalar(breath);
  }

  dispose(): void {
    for (const release of this.owned) release();
    this.owned.length = 0;
    this.textures.length = 0;
    this.panes.length = 0;
    this.root.clear();
  }
}
