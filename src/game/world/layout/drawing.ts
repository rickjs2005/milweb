import { CUT, TRAYS } from "@/game/world/lobby/cutaway/plan";
import { HQ, type Vec3 } from "./index";
import { ARCH_LEFT, ARCH_OPENING, ARCH_RIGHT, DEPTH, INNER_LINES, MONOGRAM, SKYLINE, SLAB, WING, WING_GLASS, insideOutline, type Point2 } from "./massing";

/**
 * The building as lines on paper (24 Dec 2026, Rick's brief "Fachada e térreo", 07): the three drawings of the studio's
 * notebook, which lies open in the lobby (lobby/OpenBook.ts) and is read on the screen (interface/play/StudioBook.tsx).
 *
 *   elevation   the line the loading screen draws: the façade as an outline
 *   volume      the same shape given its depth
 *   opened      the same again, the arch open on its five trays, as the miniature in the lobby opens
 *
 * None of it is drawn by hand. Every line is an edge of a mass of massing.ts, or of a tray of the miniature, put on the
 * paper by one projection and cut where something stands before it: change the file of measures and the three drawings
 * change with it. They are studies made from the building as it is, and not sketches it was made from: whoever shows them
 * says so.
 */

/** What a line is a line of. */
export type Part = "ground" | "outline" | "terrace" | "arch" | "wing" | "slab" | "glass" | "porch" | "monogram" | "tray" | "tray-out" | "shade";

/** A line of a drawing: metres on the paper, x to the right and y up from the plaza. */
export interface Stroke {
  readonly name: Part;
  /** How heavy the pencil is on it: 1 is an edge like any other. */
  readonly weight: number;
  readonly points: readonly Point2[];
}

/**
 * What has nothing but paper beyond it is drawn heaviest, then the other edges, then what is on a face and is not its
 * shape, and the shading lightest of all: how one tells what is before what, in a drawing with no tones.
 */
const WEIGHT = { rim: 1.8, edge: 1, mark: 0.5, shade: 0.32, monogram: 2, out: 1.7 } as const;

const { podium, stairs, cheek, wing, portal, reception, plaza, monogram } = HQ;
const H = podium.height;
const MODULE = HQ.module;
/** How far back the building goes in the drawings: as far as its miniature does, which is the one that can be walked round. */
const BACK = reception.model.cut;

/* ------------------------------------------------------------------ the paper */

/**
 * Depth goes back on the paper as in a cabinet projection: at 30 degrees and at half its length, up and to the left. What
 * faces the plaza keeps its true shape, so whoever turns the page finds the line they have just seen, with a building
 * behind it. To the left, because the roofs of the wing, the arch and the slab all fall to that side: they are what shows
 * the depth, and it is the side the miniature is looked at from (lobby/plan.ts, miniatureView).
 */
const RECEDE = { x: 0.5 * Math.cos(Math.PI / 6), y: 0.5 * Math.sin(Math.PI / 6) } as const;
export const onPaper = ([x, y, z]: Vec3): Point2 => [x + z * RECEDE.x, y - z * RECEDE.y];
/** Towards whoever looks: the one way a point can go and stay where it is on the paper. */
const TO_EYE: Vec3 = [-RECEDE.x, RECEDE.y, 1];

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const between = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const along = (a: Point2, b: Point2, t: number): Point2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const at = ([x, y]: Point2, z: number): Vec3 => [x, y, z];
/** The sides of an outline: each corner with the next. */
const sidesOf = <P>(corners: readonly P[]): [P, P][] => corners.map((corner, index) => [corner, corners[(index + 1) % corners.length]!]);

/* ------------------------------------------------------------------ faces, and the lines on them */

interface Face {
  readonly name: Part;
  readonly corners: readonly Vec3[];
  /** The same on the paper, and the box it is in there. */
  readonly outline: readonly Point2[];
  readonly box: readonly [x0: number, x1: number, y0: number, y1: number];
  /** Its plane: `normal · point` is `level` for every point of it. */
  readonly normal: Vec3;
  readonly level: number;
  /** How far it is turned to whoever looks: not at all, for one that is seen edge on. */
  readonly turned: number;
}

interface Line {
  readonly name: Part;
  readonly a: Vec3;
  readonly b: Vec3;
  /** An edge has none of its own: what there is beside it says how heavy it is. */
  readonly weight?: number;
}

function face(name: Part, corners: readonly Vec3[]): Face {
  const sum: [number, number, number] = [0, 0, 0];
  for (const [[ax, ay, az], [bx, by, bz]] of sidesOf(corners)) {
    sum[0] += (ay - by) * (az + bz);
    sum[1] += (az - bz) * (ax + bx);
    sum[2] += (ax - bx) * (ay + by);
  }
  const long = Math.hypot(...sum);
  const normal: Vec3 = [sum[0] / long, sum[1] / long, sum[2] / long];
  const outline = corners.map(onPaper);
  const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
  return { name, corners, outline, box: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], normal, level: dot(normal, corners[0]!), turned: dot(normal, TO_EYE) };
}

/** An outline as a face to the plaza. */
const front = (name: Part, outline: readonly Point2[], z: number): Face => face(name, outline.map((corner) => at(corner, z)));
/** What one side of an outline leaves behind it, from one depth to another. */
const flank = (name: Part, a: Point2, b: Point2, from: number, to: number): Face => face(name, [at(a, to), at(a, from), at(b, from), at(b, to)]);
/** An outline given a depth: its front, and all its sides but the one it stands on. Nobody sees its back, nor under it. */
const mass = (name: Part, outline: readonly Point2[], from: number, to: number): Face[] => [
  front(name, outline, to),
  ...sidesOf(outline).flatMap(([a, b]) => (a[1] === H && b[1] === H ? [] : [flank(name, a, b, from, to)])),
];

interface Box {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;
}
function block(name: Part, { x0, x1, y0, y1, z0, z1 }: Box): Face[] {
  const corners: readonly Point2[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return [front(name, corners, z1), ...sidesOf(corners).slice(1).map(([a, b]) => flank(name, a, b, z0, z1))];
}

/** The edges of some faces: each once, however many of them share it. */
function edges(faces: readonly Face[], weight?: number): Line[] {
  const known = new Set<string>();
  return faces.flatMap(({ name, corners }) =>
    sidesOf(corners).flatMap(([a, b]) => {
      const key = [a, b].map((point) => point.map((value) => value.toFixed(5)).join()).sort().join("|");
      if (known.has(key)) return [];
      known.add(key);
      return [{ name, a, b, weight }];
    }),
  );
}

/* ------------------------------------------------------------------ what is in sight */

/** Less than this in front of a line is the face the line is on (metres). */
const TOUCHING = 1e-6;
/** How far to either side of a line one looks, to know what is beside it (metres). */
const HAIR = 1e-4;
/** What is left of a line that is shorter than this on the paper is no line (metres). */
const SPECK = 0.03;

/** Where, from a to b (0 to 1), an outline crosses the line between them: added to `cuts`. */
function crossings([ax, ay]: Point2, [bx, by]: Point2, outline: readonly Point2[], cuts: number[]): void {
  const [dx, dy] = [bx - ax, by - ay];
  for (const [[px, py], [qx, qy]] of sidesOf(outline)) {
    const [ex, ey] = [qx - px, qy - py];
    const slant = dx * ey - dy * ex;
    if (Math.abs(slant) < 1e-9) continue;
    const t = ((px - ax) * ey - (py - ay) * ex) / slant;
    const s = ((px - ax) * dy - (py - ay) * dx) / slant;
    if (t > 0 && t < 1 && s > -1e-9 && s < 1 + 1e-9) cuts.push(t);
  }
}

/** The stretches of a line between its cuts, each with the two points to either side of its middle. */
function stretches(a: Point2, b: Point2, cuts: readonly number[]): { readonly from: number; readonly to: number; readonly beside: readonly [Point2, Point2] }[] {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [hx, hy] = [((a[1] - b[1]) / long) * HAIR, ((b[0] - a[0]) / long) * HAIR];
  const ends = [0, ...cuts, 1].sort((m, n) => m - n);
  return ends.slice(1).flatMap((to, index) => {
    const from = ends[index]!;
    if (to - from < 1e-9) return [];
    const [x, y] = along(a, b, (from + to) / 2);
    return [{ from, to, beside: [[x + hx, y + hy], [x - hx, y - hy]] as const }];
  });
}

/** What of a line from a to b is over an outline, and not along the edge of it. */
function within(a: Point2, b: Point2, outline: readonly Point2[]): (readonly [Point2, Point2])[] {
  const cuts: number[] = [];
  crossings(a, b, outline, cuts);
  return stretches(a, b, cuts)
    .filter(({ beside }) => beside.every(([x, y]) => insideOutline(outline, x, y)))
    .map(({ from, to }) => [along(a, b, from), along(a, b, to)] as const);
}

/**
 * What can be seen of a line. Every place on the paper where the edge of a face crosses it, or where it goes in behind
 * one, cuts it; and between two cuts it is all in sight or none of it is, so its middle answers for it. It is out of sight
 * when there is something nearer on both sides of it: with nothing on one of them it is the edge of what hides the other,
 * and that is drawn. `rim` says that on one side there is nothing at all, near or far.
 */
function inSight({ a, b, weight }: Line, faces: readonly Face[]): { readonly from: number; readonly to: number; readonly rim: boolean }[] {
  const [start, end] = [onPaper(a), onPaper(b)];
  const long = Math.hypot(end[0] - start[0], end[1] - start[1]);
  if (long < SPECK) return [];
  const [x0, x1] = [Math.min(start[0], end[0]) - HAIR, Math.max(start[0], end[0]) + HAIR];
  const [y0, y1] = [Math.min(start[1], end[1]) - HAIR, Math.max(start[1], end[1]) + HAIR];
  const cuts: number[] = [];
  const about = faces.flatMap(({ outline, box, normal, level, turned }) => {
    if (Math.abs(turned) < 1e-9 || box[0] > x1 || box[1] < x0 || box[2] > y1 || box[3] < y0) return [];
    // How far in front of the line the face is, at either end of it. What is behind it matters only to an edge, for its weight.
    const [from, to] = [(level - dot(normal, a)) / turned, (level - dot(normal, b)) / turned];
    if (weight !== undefined && from <= TOUCHING && to <= TOUCHING) return [];
    crossings(start, end, outline, cuts);
    if ((from - TOUCHING) * (to - TOUCHING) < 0) cuts.push((from - TOUCHING) / (from - to));
    return [{ outline, from, to }];
  });
  /** What there is at a point of the paper, a stretch of the line going by it: nothing at all, or something before it. */
  const look = ([x, y]: Point2, t: number) => {
    const there = about.filter(({ outline }) => insideOutline(outline, x, y));
    return { empty: there.length === 0, hidden: there.some(({ from, to }) => from + (to - from) * t > TOUCHING) };
  };
  const seen: { from: number; to: number; rim: boolean }[] = [];
  for (const { from, to, beside } of stretches(start, end, cuts)) {
    const [one, other] = [look(beside[0], (from + to) / 2), look(beside[1], (from + to) / 2)];
    if (one.hidden && other.hidden) continue;
    const rim = weight === undefined && (one.empty || other.empty);
    const last = seen.at(-1);
    if (last && last.rim === rim && from - last.to < 1e-9) last.to = to;
    else seen.push({ from, to, rim });
  }
  return seen.filter(({ from, to }) => (to - from) * long >= SPECK);
}

/** All that is in sight of some lines, in as few strokes as it takes: where one goes on from another, they are one. */
function drawn(lines: readonly Line[], faces: readonly Face[]): Stroke[] {
  const strokes: { name: Part; weight: number; points: Point2[] }[] = [];
  const meet = (p: Point2, q: Point2) => Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6;
  for (const line of lines) {
    for (const { from, to, rim } of inSight(line, faces)) {
      const [p, q] = [onPaper(between(line.a, line.b, from)), onPaper(between(line.a, line.b, to))];
      const weight = line.weight ?? (rim ? WEIGHT.rim : WEIGHT.edge);
      const goesOn = strokes.some((stroke) => {
        if (stroke.name !== line.name || stroke.weight !== weight) return false;
        const [head, tail] = [stroke.points[0]!, stroke.points.at(-1)!];
        if (meet(tail, p)) stroke.points.push(q);
        else if (meet(tail, q)) stroke.points.push(p);
        else if (meet(head, p)) stroke.points.unshift(q);
        else if (meet(head, q)) stroke.points.unshift(p);
        else return false;
        return true;
      });
      if (!goesOn) strokes.push({ name: line.name, weight, points: [p, q] });
    }
  }
  return strokes;
}

/* ------------------------------------------------------------------ the building */

interface Body {
  readonly faces: readonly Face[];
  readonly lines: readonly Line[];
}

const [leftOut, leftIn, apexIn, apexOut] = ARCH_LEFT as readonly [Point2, Point2, Point2, Point2];
const [rightIn, rightOut] = ARCH_RIGHT as readonly [Point2, Point2, Point2, Point2];
const [wingWest, , wingEast, wingApex, wingTip] = WING as readonly [Point2, Point2, Point2, Point2, Point2];
const [, , underEast, underApex] = WING_GLASS as readonly [Point2, Point2, Point2, Point2];
const [slabFoot, slabEast, , slabSummit, slabTip] = SLAB as readonly [Point2, Point2, Point2, Point2, Point2];

/** The roof of the wing alone: it comes out over the glass under it. */
const EAVE: readonly Point2[] = [wingWest, underApex, underEast, wingEast, wingApex, wingTip];
/**
 * The glass of the wing, as much of it as is outside the arch: the two are in one plane, and what is seen in at the arch is
 * the lobby.
 */
const PANE: readonly Point2[] = sidesOf(WING_GLASS).flatMap(([p, q]) => {
  const outside = ([x, y]: Point2) => (apexOut[0] - leftOut[0]) * (y - leftOut[1]) - (apexOut[1] - leftOut[1]) * (x - leftOut[0]);
  const [m, n] = [outside(p), outside(q)];
  return [...(m >= 0 ? [p] : []), ...(m * n < 0 ? [along(p, q, m / (m - n))] : [])];
});

/** What stands on the terrace, and how far forward each comes. They go back into one another. */
const MASSES: readonly { readonly name: Part; readonly outline: readonly Point2[]; readonly front: number }[] = [
  { name: "arch", outline: [leftOut, rightOut, apexOut], front: DEPTH.archFront },
  { name: "wing", outline: EAVE, front: DEPTH.wingFront },
  { name: "slab", outline: SLAB, front: DEPTH.slabFront },
  { name: "glass", outline: PANE, front: DEPTH.glass },
];

/**
 * The lines where one mass comes out of another, on the face of the one behind and back from it. They are edges of neither,
 * and without them the arch would hang in the air before the other two.
 */
const meetings = (): Line[] =>
  MASSES.flatMap((near) =>
    MASSES.filter((far) => far.front < near.front).flatMap((far) =>
      sidesOf(near.outline).flatMap(([a, b]): Line[] => {
        const cuts: number[] = [];
        crossings(a, b, far.outline, cuts);
        return [
          ...within(a, b, far.outline).map(([p, q]) => ({ name: near.name, a: at(p, far.front), b: at(q, far.front) })),
          ...cuts.map((t) => ({ name: near.name, a: at(along(a, b, t), far.front), b: at(along(a, b, t), BACK) })),
        ];
      }),
    ),
  );

/** The terrace, its steps with a wall at either side, and the lines where those walls stand in it. */
function ground(): Body {
  const terrace = block("terrace", { x0: -podium.halfWidth, x1: podium.halfWidth, y0: 0, y1: H, z0: BACK, z1: podium.frontZ });
  const sides = [-stairs.halfWidth - cheek.width, stairs.halfWidth];
  const walls = sides.flatMap((x0) => block("terrace", { x0, x1: x0 + cheek.width, y0: 0, y1: cheek.height, z0: cheek.backZ, z1: cheek.frontZ }));
  const feet = sides.flatMap((x0) => [x0, x0 + cheek.width]).flatMap((x): Line[] => [
    { name: "terrace", a: [x, H, cheek.backZ], b: [x, H, podium.frontZ] },
    { name: "terrace", a: [x, H, podium.frontZ], b: [x, 0, podium.frontZ] },
  ]);
  const treads = Array.from({ length: stairs.risers - 1 }, (_, index): Box => {
    const z0 = podium.frontZ + stairs.tread * index;
    return { x0: -stairs.halfWidth, x1: stairs.halfWidth, y0: 0, y1: H - stairs.rise * (index + 1), z0, z1: z0 + stairs.tread };
  });
  // Of each step, the line of its edge: with all of theirs they would be a stain at the foot of the page.
  const steps = treads.map(({ x0, x1, y1, z1 }): Line => ({ name: "terrace", weight: WEIGHT.mark, a: [x0, y1, z1], b: [x1, y1, z1] }));
  const { x0, x1, z1 } = treads.at(-1)!;
  const last: Line = { name: "terrace", a: [x0, 0, z1], b: [x1, 0, z1] };
  return { faces: [...terrace, ...treads.flatMap((tread) => block("terrace", tread)), ...walls], lines: [...edges(terrace), ...steps, last, ...edges(walls), ...feet] };
}

/** The three masses, the arch hollow as far back as `hollow`: the glass of the lobby, or the wall behind the trays. */
function building(hollow: number): Body {
  const faces = [
    ...mass("slab", SLAB, BACK, DEPTH.slabFront),
    ...mass("wing", EAVE, BACK, DEPTH.wingFront),
    ...mass("glass", PANE, BACK, DEPTH.glass),
    front("arch", [leftOut, leftIn, apexIn, rightIn, rightOut, apexOut], DEPTH.archFront),
    flank("arch", rightOut, apexOut, BACK, DEPTH.archFront),
    flank("arch", apexOut, leftOut, BACK, DEPTH.archFront),
    flank("arch", leftIn, apexIn, hollow, DEPTH.archFront),
    flank("arch", apexIn, rightIn, hollow, DEPTH.archFront),
    front("glass", ARCH_OPENING, hollow),
  ];
  return { faces, lines: [...edges(faces), ...meetings()] };
}

/** Lines on a face to the plaza. */
const marks = (name: Part, weight: number, z: number, points: readonly Point2[]): Line[] =>
  points.slice(1).map((point, index) => ({ name, weight, a: at(points[index]!, z), b: at(point, z) }));
/** One to each of the building's own steps, from `from` and short of `to`. */
const spaced = (from: number, to: number, step: number): number[] => Array.from({ length: Math.ceil((to - from) / step) - 1 }, (_, index) => from + step * (index + 1));

/** What is on the wing and on the slab: a line for each fin and for each storey, and the letters. */
function facades(): Line[] {
  const { west, east, apexY, finSpacing, storey } = wing;
  const fins = spaced(west, east, finSpacing).map((x): [Point2, Point2] => [[x, H], [x, apexY]]);
  const storeys = spaced(H, apexY, storey).map((y): [Point2, Point2] => [[west, y], [east, y]]);
  return [
    ...[...fins, ...storeys].flatMap(([a, b]) => within(a, b, PANE)).flatMap((piece) => marks("glass", WEIGHT.mark, DEPTH.glass, piece)),
    ...marks("monogram", WEIGHT.monogram, DEPTH.slabFront, MONOGRAM),
  ];
}

/** The glass of the lobby: its posts, up to the ceiling; the beam over the porch; and the mouth of the porch, as the loading screen has it. */
function entrance(): Line[] {
  const { halfWidth, ceiling } = reception;
  const posts = spaced(-halfWidth, halfWidth, wing.finSpacing).map((x): [Point2, Point2] => [[x, Math.abs(x) < portal.halfWidth ? portal.top : H], [x, ceiling]]);
  const beams = [portal.top, ceiling].map((y): [Point2, Point2] => [[-halfWidth, y], [halfWidth, y]]);
  return [
    ...[...posts, ...beams].flatMap(([a, b]) => within(a, b, ARCH_OPENING)).flatMap((piece) => marks("glass", WEIGHT.mark, DEPTH.glass, piece)),
    ...marks("porch", WEIGHT.edge, DEPTH.glass, INNER_LINES[4]!),
  ];
}

/** The shading of something that goes back from a to b: lines along its depth, `apart` metres from one another. */
function boards(a: Point2, b: Point2, from: number, to: number, apart: number): Line[] {
  const count = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / apart);
  return Array.from({ length: Math.max(0, count - 1) }, (_, index) => {
    const point = along(a, b, (index + 1) / count);
    return { name: "shade", weight: WEIGHT.shade, a: at(point, to), b: at(point, from) };
  });
}

/** The shading of the dark face of the slab: lines that lean as it leans, with room left round the letters. */
function slabShade(): Line[] {
  const { centerX: x, centerY: y, width, height } = monogram;
  const [wide, tall] = [width / 2 + MODULE / 2, height / 2 + MODULE / 2];
  const letters: readonly Point2[] = [[x - wide, y - tall], [x + wide, y - tall], [x + wide, y + tall], [x - wide, y + tall]];
  const top = slabSummit[1];
  const lean = ((slabTip[0] - slabFoot[0]) / (slabTip[1] - slabFoot[1])) * (top - H);
  return spaced(slabFoot[0], slabEast[0] - lean, MODULE * 1.5)
    .flatMap((foot) => within([foot, H], [foot + lean, top], SLAB))
    .flatMap(([p, q]) => {
      const cuts: number[] = [];
      crossings(p, q, letters, cuts);
      return stretches(p, q, cuts)
        .filter(({ beside }) => !beside.some(([bx, by]) => insideOutline(letters, bx, by)))
        .flatMap(({ from, to }) => marks("shade", WEIGHT.shade, DEPTH.slabFront, [along(p, q, from), along(p, q, to)]));
    });
}

/** All of the shading: back over the three roofs, in at the side of the arch as far as it is `hollow`, and down the slab. */
const shades = (hollow: number): Line[] => [
  ...boards(wingTip, wingApex, BACK, DEPTH.wingFront, MODULE),
  ...boards(leftOut, apexOut, BACK, DEPTH.archFront, MODULE),
  ...boards(slabTip, slabSummit, BACK, DEPTH.slabFront, MODULE),
  ...boards(rightIn, apexIn, hollow, DEPTH.archFront, MODULE),
  ...slabShade(),
];

/* ------------------------------------------------------------------ the five trays */

/** The one that is drawn as the miniature has a floor somebody looks at: come forward. The middle one, with two on either side to tell it by. */
const OUT = Math.floor(TRAYS.length / 2);

/** Each tray as the box it is, in the building's metres, by the miniature's own measures (lobby/cutaway/plan.ts). */
export const trayBoxes = (): Box[] =>
  TRAYS.map(({ y, x0, x1, index }) => {
    const forward = index === OUT ? CUT.advance : 0;
    return { x0, x1, y0: y - CUT.slab, y1: y, z0: CUT.back + forward, z1: CUT.front + forward };
  });

function trays(): Body {
  const boxes = trayBoxes();
  const faces = boxes.map((box, index) => block(index === OUT ? "tray-out" : "tray", box));
  return {
    faces: faces.flat(),
    lines: [...faces.flatMap((tray, index) => edges(tray, index === OUT ? WEIGHT.out : undefined)), ...boxes.flatMap(({ x0, x1, y1, z0, z1 }) => boards([x0, y1], [x1, y1], z0, z1, MODULE * 2))],
  };
}

/* ------------------------------------------------------------------ the drawings */

/** Worked out the first time somebody asks, and kept: nothing in it changes while the page lives. */
function once<T>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}

/** What the lines inside the outline are, in the order massing.ts has them (INNER_LINES). */
const INNER: readonly Part[] = ["arch", "arch", "arch", "wing", "porch"];

/** The line of the loading screen: the outline against the sky, what is drawn inside it, the letters, and the ground. */
export const elevation = once((): readonly Stroke[] => [
  { name: "ground", weight: WEIGHT.mark, points: [[-plaza.halfWidth, 0], [plaza.halfWidth, 0]] },
  ...INNER_LINES.map((points, index) => ({ name: INNER[index] ?? "arch", weight: WEIGHT.edge, points })),
  { name: "outline", weight: WEIGHT.rim, points: SKYLINE },
  { name: "monogram", weight: WEIGHT.monogram, points: MONOGRAM },
]);

/** The same shape in volume. */
export const volume = once((): readonly Stroke[] => {
  const [below, body] = [ground(), building(DEPTH.glass)];
  return drawn([...shades(DEPTH.glass), ...facades(), ...entrance(), ...below.lines, ...body.lines], [...below.faces, ...body.faces]);
});

/** The same with the arch open: what the visitor has just opened on the pedestal. */
export const opened = once((): readonly Stroke[] => {
  const [below, body, inside] = [ground(), building(CUT.wall), trays()];
  return drawn([...shades(CUT.wall), ...facades(), ...below.lines, ...body.lines, ...inside.lines], [...below.faces, ...body.faces, ...inside.faces]);
});

/** The one frame the three are shown in, so that the building stays where it is as the page is turned (metres on the paper). */
export const frame = once((): { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number } => {
  const points = [elevation, volume, opened].flatMap((drawing) => drawing().flatMap((stroke) => stroke.points));
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  return { x0: Math.min(...xs) - MODULE, x1: Math.max(...xs) + MODULE, y0: Math.min(...ys) - MODULE, y1: Math.max(...ys) + MODULE };
});
