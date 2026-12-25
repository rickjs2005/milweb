import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, type CanvasTexture, type Texture } from "three";
import { seeded, stroke } from "@/game/world/floors/atelier/drawings";
import { HQ, type Vec3 } from "@/game/world/layout";
import { elevation, onPaper, volume, type Stroke } from "@/game/world/layout/drawing";
import { ARCH_LEFT, ARCH_OPENING, ARCH_RIGHT, SKYLINE, SLAB, WING, WING_GLASS, type Point2 } from "@/game/world/layout/massing";
import { INK, paintedTexture } from "@/game/world/text";

/**
 * The studio's notebook, open on the low table of the waiting area (24 Dec 2026, Rick's brief "Fachada e térreo", 07): a
 * thin dark cover, two blocks of leaves that swell from the binding, an orange ribbon between them. It lies as one reads it
 * from beside the table, looking at the sofa: the head of its pages is away from whoever stands there. On the left page is
 * the façade, on the right the same in volume, in pencil, from the building's own lines (layout/drawing.ts); there are no
 * words on it, for it is the same book in the three languages. It is read on the screen (interface/play/StudioBook.tsx).
 *
 * One mesh and one picture, as the miniature is: the pages, and beside them in the same picture a patch each for the edges
 * of the leaves, the ribbon and the cover. Nothing in it moves.
 */

const { podium, reception } = HQ;
const { book } = reception.decor.reading;

/** The book as its own reader has it: x to their right, y up from the table, z towards them (metres). */
const BOOK = {
  half: book.width / 2,
  deep: book.height / 2,
  /** How thick the cover is, and how much of it shows round the leaves. */
  cover: 0.005,
  margin: 0.007,
  /** How high the leaves stand: where they are bound, where they swell, and at their edge; and how far out they swell (0 to 1). */
  bound: 0.004,
  swell: 0.026,
  edge: 0.013,
  crest: 0.22,
  /** The leaves on top reach less far out than those under them. */
  bevel: 0.005,
  /** The book is open near its beginning: there is less of it on the left. */
  left: 0.74,
} as const;
/** How many strips a page's curve is made of, closer together where it bends most. */
const STRIPS = 12;

/** The ribbon: how wide, where it lies on the right-hand page, and how far off the paper. */
const RIBBON = { width: 0.01, from: 0.004, off: 0.0014 } as const;

/** The picture: the two pages, and under them the three patches (pixels), far enough apart that none runs into another from across the room. */
const PICTURE = { width: 1024, height: 768, pages: 688 } as const;
const PATCH = {
  leaves: { x: 8, y: 716, width: 650, height: 44 },
  ribbon: { x: 698, y: 716, width: 126, height: 44 },
  cover: { x: 864, y: 716, width: 152, height: 44 },
} as const;
type Patch = keyof typeof PATCH;

/** What the reading lamp gives the paper. Its light is baked into the stone and the wool round it; a thing put there after the bake has to be told of it. */
const LAMPLIGHT = { colour: "#ffd9a6", strength: 0.32 } as const;

/* ------------------------------------------------------------------ the shape */

/** How high the paper is over the cover, from the binding (0) to its edge (1). */
function paperAt(out: number): number {
  const { bound, swell, edge, crest } = BOOK;
  if (out < crest) return bound + (swell - bound) * Math.sin((out / crest) * (Math.PI / 2));
  return edge + ((swell - edge) * (1 + Math.cos(((out - crest) / (1 - crest)) * Math.PI))) / 2;
}

type Uv = readonly [u: number, v: number];
/** A point of the picture, in pixels from its upper left corner, as a mesh asks for it. */
const inPicture = (x: number, y: number): Uv => [x / PICTURE.width, 1 - y / PICTURE.height];
/** A point of one of its patches, 0 to 1 across it and up it. */
const inPatch = (patch: Patch, across: number, up: number): Uv => {
  const { x, y, width, height } = PATCH[patch];
  return inPicture(x + width * across, y + height * (1 - up));
};

interface Corner {
  readonly at: Vec3;
  readonly uv: Uv;
  readonly normal: Vec3;
}

/** The whole of the book, on its table: in its reader's axes, the middle of its binding at the origin. */
export function bookGeometry(): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  /** Corners counter-clockwise as seen from where the face is looked at. */
  const face = (...corners: Corner[]) => {
    for (let index = 1; index + 1 < corners.length; index += 1) {
      for (const corner of [corners[0]!, corners[index]!, corners[index + 1]!]) {
        position.push(...corner.at);
        normal.push(...corner.normal);
        uv.push(...corner.uv);
      }
    }
  };
  const unit = (x: number, y: number, z: number): Vec3 => {
    const long = Math.hypot(x, y, z);
    return [x / long, y / long, z / long];
  };

  const { half, deep, cover, margin, bevel } = BOOK;

  // The cover: its upper face and its four edges. Nobody sees under it.
  const plate = (corners: readonly Vec3[], n: Vec3) => face(...corners.map((at, index) => ({ at, normal: n, uv: inPatch("cover", index === 1 || index === 2 ? 0.9 : 0.1, index > 1 ? 0.8 : 0.2) })));
  plate([[-half, cover, deep], [half, cover, deep], [half, cover, -deep], [-half, cover, -deep]], [0, 1, 0]);
  plate([[-half, 0, deep], [half, 0, deep], [half, cover, deep], [-half, cover, deep]], [0, 0, 1]);
  plate([[half, 0, -deep], [-half, 0, -deep], [-half, cover, -deep], [half, cover, -deep]], [0, 0, -1]);
  plate([[half, 0, deep], [half, 0, -deep], [half, cover, -deep], [half, cover, deep]], [1, 0, 0]);
  plate([[-half, 0, -deep], [-half, 0, deep], [-half, cover, deep], [-half, cover, -deep]], [-1, 0, 0]);

  // The two blocks of leaves.
  const [foot, head] = [deep - margin, margin - deep];
  const reach = half - margin;
  for (const side of [-1, 1] as const) {
    const tall = side < 0 ? BOOK.left : 1;
    const section = Array.from({ length: STRIPS + 1 }, (_, index) => {
      const out = (index / STRIPS) ** 1.6;
      return { out, x: side * out * (reach - bevel), low: side * out * reach, y: cover + paperAt(out) * tall };
    });
    // Along the paper, and not along the table: what is printed on it is not stretched where it climbs.
    const run = [0];
    section.slice(1).forEach(({ x, y }, index) => run.push(run[index]! + Math.hypot(x - section[index]!.x, y - section[index]!.y)));
    const whole = run.at(-1)!;
    const across = (index: number) => (PICTURE.width / 2) * (1 + (side * run[index]!) / whole);
    const up = section.map((_, index) => {
      const [before, after] = [section[Math.max(0, index - 1)]!, section[Math.min(STRIPS, index + 1)]!];
      return unit(-(after.y - before.y) * side, Math.abs(after.x - before.x), 0);
    });
    for (let index = 0; index < STRIPS; index += 1) {
      const [near, far] = side > 0 ? [index, index + 1] : [index + 1, index];
      const [a, b] = [section[near]!, section[far]!];
      const page = (at: number, z: number): Corner => ({ at: [section[at]!.x, section[at]!.y, z], normal: up[at]!, uv: inPicture(across(at), z > 0 ? PICTURE.pages : 0) });
      face(page(near, foot), page(far, foot), page(far, head), page(near, head));
      // Their edges at the foot and at the head of the book, where the leaves close up towards the binding.
      const leaf = (at: typeof a, z: number, top: boolean, n: Vec3): Corner => ({ at: [top ? at.x : at.low, top ? at.y : cover, z], normal: n, uv: inPatch("leaves", at.out, top ? 1 : 0) });
      face(leaf(a, foot, false, [0, 0, 1]), leaf(b, foot, false, [0, 0, 1]), leaf(b, foot, true, [0, 0, 1]), leaf(a, foot, true, [0, 0, 1]));
      face(leaf(b, head, false, [0, 0, -1]), leaf(a, head, false, [0, 0, -1]), leaf(a, head, true, [0, 0, -1]), leaf(b, head, true, [0, 0, -1]));
    }
    // And their long edge.
    const last = section.at(-1)!;
    const out = unit(side * (last.y - cover), bevel, 0);
    const [first, second] = side > 0 ? [foot, head] : [head, foot];
    const edge = (z: number, top: boolean, along: number): Corner => ({ at: [top ? last.x : last.low, top ? last.y : cover, z], normal: out, uv: inPatch("leaves", along, top ? 1 : 0) });
    face(edge(first, false, 0), edge(second, false, 1), edge(second, true, 1), edge(first, true, 0));
  }

  // The ribbon: along the binding on the right-hand page, over the foot of the book, and out on the table, where it ends in two points.
  const onPage = (x: number) => cover + paperAt(x / (reach - bevel)) + RIBBON.off;
  const lies = onPage(RIBBON.from + RIBBON.width);
  const path: readonly (readonly [x: number, y: number, z: number])[] = [
    [0, lies, head],
    [0.001, lies, head * 0.35],
    [0, lies, foot * 0.5],
    [0.001, lies, foot + 0.001],
    [0.003, lies * 0.72, foot + 0.008],
    [0.006, lies * 0.32, foot + 0.017],
    [0.011, 0.0022, foot + 0.028],
    [0.02, 0.0016, foot + 0.046],
    [0.027, 0.0014, foot + 0.057],
  ];
  const strip = (index: number, right: boolean): Corner => {
    const [x, y, z] = path[index]!;
    const [before, after] = [path[Math.max(0, index - 1)]!, path[Math.min(path.length - 1, index + 1)]!];
    return { at: [RIBBON.from + x + (right ? RIBBON.width : 0), y, z], normal: unit(0, after[2] - before[2], before[1] - after[1]), uv: inPatch("ribbon", right ? 0.9 : 0.1, 0.1 + (0.8 * index) / path.length) };
  };
  for (let index = 1; index < path.length; index += 1) face(strip(index, false), strip(index, true), strip(index - 1, true), strip(index - 1, false));
  const [left, right] = [strip(path.length - 1, false), strip(path.length - 1, true)];
  const middle: Corner = { ...left, at: [(left.at[0] + right.at[0]) / 2, left.at[1], left.at[2]] };
  const point = (corner: Corner): Corner => ({ ...corner, at: [corner.at[0] + 0.002, corner.at[1], corner.at[2] + 0.009] });
  face(left, point(left), middle);
  face(middle, point(right), right);

  const made = new BufferGeometry();
  made.setAttribute("position", new Float32BufferAttribute(position, 3));
  made.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  made.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return made;
}

/* ------------------------------------------------------------------ what is on the pages */

type Context = CanvasRenderingContext2D;

/** How heavy a pencil line of the drawings is here, in pixels to one of their own: the book is looked at from a step away. */
const PENCIL = 2.5;

/** The three peaks of the building against the sky, and its two ends: what a drawing of it is set out from. */
const PEAKS = SKYLINE.filter(([, y], index) => index > 0 && y > SKYLINE[index - 1]![1] && y > (SKYLINE[index + 1]?.[1] ?? Infinity));
const ENDS = [SKYLINE[0]!, SKYLINE.at(-1)!] as const;

/** The lines the façade is set out by: up through each peak and each end, and the measure under them, with a tick at each. */
function plumbs(): [Point2, Point2][] {
  /** Where the measure is, under the ground (metres on the paper). */
  const foot = -5;
  const [west, east] = ENDS;
  return [
    ...[...ENDS, ...PEAKS].flatMap(([x]): [Point2, Point2][] => [[[x, foot - 1.2], [x, 38]], [[x - 0.8, foot - 0.8], [x + 0.8, foot + 0.8]]]),
    [[west[0] - 1.5, foot], [east[0] + 1.5, foot]],
  ];
}
/** ... and those of the volume: the depth of the paper, through each peak and each end. */
const depths = (): [Point2, Point2][] => [...PEAKS, ...ENDS].map(([x, y]) => [onPaper([x, y, 12]), onPaper([x, y, -26])]);

/** The façade's masses as a brush would leave them, one over another: dark metal and dark roof, pale stone, and glass with the light on behind it. */
const WASHES: readonly (readonly [outline: readonly Point2[], colour: string])[] = [
  [SLAB, "rgba(46, 41, 37, 0.74)"],
  [WING, "rgba(46, 41, 37, 0.74)"],
  [WING_GLASS, "#f2d59c"],
  [ARCH_LEFT, "#c9bba1"],
  [ARCH_RIGHT, "#c9bba1"],
  [ARCH_OPENING, "#f6dcaa"],
];

interface Study {
  readonly strokes: readonly Stroke[];
  readonly guides: readonly (readonly [Point2, Point2])[];
  readonly washes?: typeof WASHES;
}

/** A drawing on a page: as wide as the room it is given, its middle at a height of the page, over the lines it is set out by. The letters are in the one colour. */
function sketch(ctx: Context, random: () => number, { strokes, guides, washes = [] }: Study, x0: number, x1: number, middle: number): void {
  const points = strokes.flatMap((line) => line.points);
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = (x1 - x0) / (right - left);
  const place = ([x, y]: Point2): [number, number] => [x0 + (x - left) * scale, middle - (y - (low + high) / 2) * scale];
  const trace = (line: readonly Point2[]) => {
    ctx.beginPath();
    line.forEach((point, index) => (index === 0 ? ctx.moveTo(...place(point)) : ctx.lineTo(...place(point))));
  };
  for (const [from, to] of guides) stroke(ctx, random, ...place(from), ...place(to), 1.1, 0.26);
  for (const [outline, colour] of washes) {
    trace(outline);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  for (const { name, weight, points: line } of strokes) {
    if (name === "monogram") {
      trace(line);
      ctx.strokeStyle = INK.signal;
      ctx.lineWidth = weight * PENCIL;
      ctx.lineCap = "round";
      ctx.lineJoin = "miter";
      ctx.stroke();
      continue;
    }
    // The shading is wide and faint: from where one stands it is a grey, and not lines.
    const shade = name === "shade";
    line.slice(1).forEach((point, index) => stroke(ctx, random, ...place(line[index]!), ...place(point), weight * PENCIL * (shade ? 1.7 : 1), shade ? 0.34 : 0.82));
  }
}

/** The picture of the book: both pages as the light has them, and the patches. */
function paintBook(ctx: Context, width: number): void {
  const tall = PICTURE.pages;
  const middle = width / 2;
  const random = seeded(0x2412);
  ctx.fillStyle = "#efe4cd";
  ctx.fillRect(0, 0, width, PICTURE.height);

  sketch(ctx, random, { strokes: elevation(), guides: plumbs(), washes: WASHES }, 26, middle - 52, tall * 0.47);
  sketch(ctx, random, { strokes: volume(), guides: depths() }, middle + 60, width - 22, tall * 0.47);

  // The pages fall into the binding: more of a shadow on the right, which the lamp is on the far side of.
  for (const [side, dark, wide] of [[-1, 0.4, 0.15], [1, 0.52, 0.21]] as const) {
    const fall = ctx.createLinearGradient(middle, 0, middle + side * middle * wide, 0);
    fall.addColorStop(0, `rgba(58, 36, 16, ${dark})`);
    fall.addColorStop(0.3, `rgba(74, 48, 24, ${dark * 0.42})`);
    fall.addColorStop(1, "rgba(74, 48, 24, 0)");
    ctx.fillStyle = fall;
    ctx.fillRect(side < 0 ? 0 : middle, 0, middle, tall);
  }

  // The edges of the leaves: a line for each few of them.
  const { leaves, ribbon, cover } = PATCH;
  ctx.fillStyle = "#cdbd9d";
  ctx.fillRect(leaves.x - 8, leaves.y - 6, leaves.width + 16, leaves.height + 12);
  for (let y = leaves.y; y < leaves.y + leaves.height; y += 3) {
    ctx.fillStyle = `rgba(70, 50, 28, ${(0.22 + random() * 0.4).toFixed(2)})`;
    ctx.fillRect(leaves.x - 8, y, leaves.width + 16, 1.3);
  }
  ctx.fillStyle = INK.signal;
  ctx.fillRect(ribbon.x - 8, ribbon.y - 6, ribbon.width + 16, ribbon.height + 12);
  ctx.fillStyle = "#1a1715";
  ctx.fillRect(cover.x - 8, cover.y - 6, cover.width + 16, cover.height + 12);
}

/* ------------------------------------------------------------------ the thing itself */

export class OpenBook {
  readonly root = new Group();
  private readonly picture: CanvasTexture;
  private readonly material: MeshStandardMaterial;
  private readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;

  constructor() {
    this.root.name = "Lobby:notebook";
    this.picture = paintedTexture(PICTURE.width, PICTURE.height, paintBook);
    this.material = new MeshStandardMaterial({
      name: "notebook",
      map: this.picture,
      roughness: 0.88,
      metalness: 0,
      emissive: new Color(LAMPLIGHT.colour),
      emissiveMap: this.picture,
      emissiveIntensity: LAMPLIGHT.strength,
      dithering: true,
    });
    this.mesh = new Mesh(bookGeometry(), this.material);
    this.mesh.name = "Lobby:open-book";
    this.mesh.position.set(book.x, podium.height + reception.decor.table.height, book.z);
    // The reader looks along -x: their right is the room's -z.
    this.mesh.rotation.y = Math.PI / 2;
    this.mesh.updateMatrix();
    this.mesh.matrixAutoUpdate = false;
    this.root.add(this.mesh);
  }

  /** What the light of the room is, for paper as for metal: the lobby round it. */
  reflect(lobby: Texture | null): void {
    if (this.material.envMap === lobby) return;
    this.material.envMap = lobby;
    this.material.needsUpdate = true;
  }

  get triangles(): number {
    return this.mesh.geometry.getAttribute("position").count / 3;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.picture.dispose();
    this.root.clear();
  }
}
