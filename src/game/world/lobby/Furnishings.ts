import {
  Box3,
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector2,
  Vector3,
  type Material,
  type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { HQ } from "@/game/world/layout";
import { INK } from "@/game/world/text";

/**
 * What says that somebody works at the desk and that somebody reads by the slab (24 Dec 2026, Rick's brief "Fachada e
 * térreo", 03 and 07): the upright ribs on the desk's front, the screen its corner is worked at and the lamp on it; the
 * lamp that leans over the end of the sofa, the two cushions under it, a plant on the table and another that hangs from
 * the bookcase. The stone, the seats, the bookcase and the light on them are baked (tools/world/build_exterior.py); this
 * is what stands on them, and all of it is still.
 *
 * It is made piece by piece, each in its own place of the layout, and drawn by what it is made of: the lobby's two
 * metals, which are lent (fittings.ts), brass, whatever is matt, and what is lit. No lamp here is a light: the bake has
 * theirs, and these are the shades it comes from.
 */

/** What a thing is made of. The first two are the lobby's own metals. */
export type Stuff = "pale" | "graphite" | "brass" | "matte" | "lit";
export interface Part {
  readonly stuff: Stuff;
  readonly geometry: BufferGeometry;
}
/** The pieces, by name. */
export type Piece = "ribs" | "terminal" | "deskLamp" | "readingLamp" | "cushions" | "tray" | "hanging" | "books";

const { podium, reception } = HQ;
const H = podium.height;
const { desk, decor } = reception;
const { reading, table } = decor;
const DESK_TOP = H + desk.height;

/* ------------------------------------------------------------------ how they are put together */

/** Which of them carry a colour of their own at every corner; the metals are of one. */
const PAINTED: ReadonlySet<Stuff> = new Set<Stuff>(["matte", "lit"]);

/** One colour, or one chosen by where a face is and the way it looks. */
type Paint = Color | ((at: Vector3, normal: Vector3) => Color);

/** A solid as a part of a piece: nothing in it but what its material reads. */
function part(stuff: Stuff, solid: BufferGeometry, paint: Paint = new Color(1, 1, 1)): Part {
  const geometry = solid.index ? solid.toNonIndexed() : solid;
  if (geometry !== solid) solid.dispose();
  for (const name of Object.keys(geometry.attributes)) if (name !== "position" && name !== "normal") geometry.deleteAttribute(name);
  if (PAINTED.has(stuff)) {
    const [at, normal] = [geometry.getAttribute("position"), geometry.getAttribute("normal")];
    const color = new Float32Array(at.count * 3);
    const [p, n] = [new Vector3(), new Vector3()];
    for (let index = 0; index < at.count; index += 1) {
      const chosen = paint instanceof Color ? paint : paint(p.fromBufferAttribute(at, index), n.fromBufferAttribute(normal, index));
      chosen.toArray(color, index * 3);
    }
    geometry.setAttribute("color", new Float32BufferAttribute(color, 3));
  }
  return { stuff, geometry };
}

/** Triangles, corner after corner, each its own flat face. */
function faceted(corners: readonly Vector3[]): BufferGeometry {
  const made = new BufferGeometry();
  made.setAttribute("position", new Float32BufferAttribute(corners.flatMap((corner) => corner.toArray()), 3));
  made.computeVertexNormals();
  return made;
}

type Side = "+x" | "-x" | "+y" | "-y" | "+z" | "-z";
const SIDES: readonly Side[] = ["+x", "-x", "+y", "-y", "+z", "-z"];
/** A box between two corners, without the sides nobody can see. */
function block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, ...unseen: readonly Side[]): BufferGeometry {
  const box = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const index = box.index!;
  // Six corners to a side, in this order.
  box.setIndex(SIDES.flatMap((side, at) => (unseen.includes(side) ? [] : [0, 1, 2, 3, 4, 5].map((corner) => index.getX(at * 6 + corner)))));
  return box;
}

/** A profile (out from the axis, up) turned round the upright through (x, z); it is seen from the outside when it goes up. */
const turned = (profile: readonly (readonly [out: number, up: number])[], x: number, z: number, sides: number): BufferGeometry =>
  new LatheGeometry(profile.map(([out, up]) => new Vector2(out, up)), sides).translate(x, 0, z);

/** A quarter of an ellipse, from its foot out at `wide` up to its crown over the axis, `tall` above it. */
const dome = (wide: number, foot: number, tall: number, steps: number): [number, number][] =>
  Array.from({ length: steps + 1 }, (_, step) => {
    const turn = (step / steps) * (Math.PI / 2);
    return [step === steps ? 0.0001 : Math.cos(turn) * wide, foot + Math.sin(turn) * tall];
  });

/** A round bar along a way that stays in one upright plane; `across` is square to that plane. */
function bar(way: readonly Vector3[], across: Vector3, radius: number, sides: number): BufferGeometry {
  const rings = way.map((point, index) => {
    const along = way[Math.min(way.length - 1, index + 1)]!.clone().sub(way[Math.max(0, index - 1)]!).normalize();
    const up = across.clone().cross(along);
    return Array.from({ length: sides }, (_, side) => {
      const turn = (side / sides) * Math.PI * 2;
      const out = across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn));
      return { at: point.clone().addScaledVector(out, radius), out };
    });
  });
  const [position, normal]: [number[], number[]] = [[], []];
  for (let index = 0; index + 1 < rings.length; index += 1) {
    for (let side = 0; side < sides; side += 1) {
      const [a, b] = [rings[index]![side]!, rings[index]![(side + 1) % sides]!];
      const [c, d] = [rings[index + 1]![(side + 1) % sides]!, rings[index + 1]![side]!];
      for (const corner of [a, b, c, a, c, d]) {
        position.push(...corner.at.toArray());
        normal.push(...corner.out.toArray());
      }
    }
  }
  const made = new BufferGeometry();
  made.setAttribute("position", new Float32BufferAttribute(position, 3));
  made.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  return made;
}

/** Always the same draw for the same number (0 to 1): the room is the same every time it is entered. */
const noise = (seed: number): number => {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};

/* ------------------------------------------------------------------ on the desk */

/** The ribs of metal on the desk's front, from over its plinth to under its top. On a modest device, every other one. */
function ribs(plain: boolean): Part[] {
  const { pitch, width, proud, low, high } = desk.ribs;
  const every = plain ? pitch * 2 : pitch;
  const count = Math.floor((desk.halfWidth * 2) / every);
  return Array.from({ length: count }, (_, index) => {
    const x = (index - (count - 1) / 2) * every;
    return part("pale", block(x - width / 2, x + width / 2, H + low, H + high, desk.frontZ, desk.frontZ + proud, "-z", "-y"));
  });
}

/** Lamps, as one sees them lit; the screen, which is on and no more; and the line on it. */
const LIT = { bulb: new Color("#fff3dc"), shade: new Color("#ffcf8d"), rim: new Color("#ffdca8"), screen: new Color("#8f8570"), line: new Color(INK.signal) } as const;

/** Which way the screen looks: at whoever stands at her post. */
const facing = new Vector3(reception.guide.post.x - desk.terminal.x, 0, reception.guide.post.z - desk.terminal.z).normalize();

/** The screen at the desk's corner: a thin leaf of graphite that leans on its foot, turned to whoever receives, and dim. */
function terminal(): Part[] {
  const { x, z, width, height, tilt } = desk.terminal;
  const up = new Vector3(0, Math.sin(tilt), 0).addScaledVector(facing, -Math.cos(tilt));
  const out = new Vector3(0, Math.cos(tilt), 0).addScaledVector(facing, Math.sin(tilt));
  // On the leaf: x to the right of whoever reads it, y up it, z out of it. Its lower edge is a finger over the stone.
  const leaf = new Matrix4().makeBasis(up.clone().cross(out), up, out).setPosition(x, DESK_TOP + 0.014 + (height / 2) * up.y, z);
  const flat = (x0: number, x1: number, y0: number, y1: number, lift: number) => block(x0, x1, y0, y1, 0, lift, "-x", "+x", "-y", "+y", "-z").applyMatrix4(leaf);
  // The foot, seen from the side: out from under the leaf, back along the stone, and up to the back of it.
  const right = new Vector3().setFromMatrixColumn(leaf, 0);
  const foot = [[0.022, 0.05], [0.004, 0], [-0.08, 0], [-0.022, 0.108]] as const;
  const profile = (side: number) => foot.map(([ahead, over]) => new Vector3(x, DESK_TOP + over, z).addScaledVector(facing, ahead).addScaledVector(right, side * 0.026));
  const [near, far] = [profile(1), profile(-1)] as const;
  const wall = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => [a, b, c, a, c, d];
  const stand = [...wall(near[0]!, near[1]!, near[2]!, near[3]!), ...wall(far[3]!, far[2]!, far[1]!, far[0]!), ...[0, 2].flatMap((at) => wall(far[at]!, far[at + 1]!, near[(at + 1) % 4]!, near[at]!))];
  const parts = [
    part("graphite", block(-width / 2, width / 2, -height / 2, height / 2, -0.012, 0).applyMatrix4(leaf)),
    part("graphite", faceted(stand)),
    part("lit", flat(-width / 2 + 0.009, width / 2 - 0.009, -height / 2 + 0.009, height / 2 - 0.009, 0.0008), LIT.screen),
    part("lit", flat(-width / 2 + 0.026, -width / 2 + 0.1, height / 2 - 0.038, height / 2 - 0.032, 0.0016), LIT.line),
  ];
  // It is asked for ten centimetres from both edges of the corner, and turned to whoever stands beyond it, its own
  // corners would hang over them: it is drawn in by those two centimetres.
  const box = parts.reduce((all, { geometry }) => all.union(new Box3().setFromBufferAttribute(geometry.getAttribute("position") as Float32BufferAttribute)), new Box3());
  const inside = 0.006;
  const [dx, dz] = [Math.max(0, -desk.halfWidth + inside - box.min.x), Math.min(0, desk.frontZ - inside - box.max.z)];
  for (const { geometry } of parts) geometry.translate(dx, 0, dz);
  return parts;
}

/** The lamp on the desk: a foot, a stem, and a brass cap with the light under it. The light shows a finger's breadth below the brass, or nobody taller than the lamp would know that it is lit. */
function deskLamp(): Part[] {
  const { x, z, height, radius } = desk.lamp;
  const [rim, tall] = [DESK_TOP + height - 0.155, 0.155];
  return [
    part("brass", turned([[0.064, DESK_TOP], [0.062, DESK_TOP + 0.01], [0.05, DESK_TOP + 0.016], [0.0001, DESK_TOP + 0.017]], x, z, 20)),
    part("brass", new CylinderGeometry(0.0075, 0.0075, rim - DESK_TOP - 0.01, 8, 1, true).translate(x, (rim + DESK_TOP + 0.01) / 2, z)),
    part("brass", turned(dome(radius, rim, tall, 7), x, z, 22)),
    ...lamp(x, z, rim, radius - 0.005, 0.009),
  ];
}

/** What is lit under a shade: the glass across its mouth, brightest in the middle, and as much of its edge as hangs below the rim. */
function lamp(x: number, z: number, rim: number, radius: number, below: number): Part[] {
  const low = rim - below;
  return [
    part("lit", turned([[radius, low], [radius, rim + 0.002]], x, z, 22), LIT.rim),
    // Seen from under: the profile goes down, from the axis out.
    part("lit", turned([[0.0001, low], [radius * 0.45, low], [radius, low]], x, z, 22), (at) => LIT.bulb.clone().lerp(LIT.shade, Math.min(1, Math.max(0, Math.hypot(at.x - x, at.z - z) / radius - 0.2)))),
  ];
}

/* ------------------------------------------------------------------ where one reads */

/** The mouth of the reading lamp: the middle of it, and how wide its shade is and how deep. */
const HEAD = { rim: H + reading.lamp.height - 0.197, radius: 0.185, deep: 0.15 } as const;

/** The lamp on the block by the sofa: its bar goes up, bends, and leans over the end of the seat with the shade. */
function readingLamp(): Part[] {
  const { lamp: at, side } = reading;
  const foot = H + side.height;
  const radius = 0.0115;
  const top = H + at.height - radius;
  const way = new Vector3(at.head.x - at.x, 0, at.head.z - at.z);
  const reach = way.length();
  way.normalize();
  const point = (along: number, y: number) => new Vector3(at.x, y, at.z).addScaledVector(way, along);
  const bend = 0.1;
  const steps = 6;
  const corner = Array.from({ length: steps + 1 }, (_, step) => {
    const turn = (step / steps) * (Math.PI / 2);
    return point(bend * (1 - Math.cos(turn)), top - bend * (1 - Math.sin(turn)));
  });
  const crown = HEAD.rim + HEAD.deep;
  return [
    part("graphite", turned([[0.082, foot], [0.08, foot + 0.012], [0.02, foot + 0.02], [0.0001, foot + 0.021]], at.x, at.z, 20)),
    part("graphite", bar([point(0, foot + 0.01), ...corner, point(reach + 0.012, top)], new Vector3(-way.z, 0, way.x), radius, 9)),
    // Where the bar holds the shade.
    part("graphite", new CylinderGeometry(0.02, 0.026, top + radius - crown + 0.012, 12).translate(at.head.x, (top + radius + crown - 0.012) / 2, at.head.z)),
    part("graphite", turned(dome(HEAD.radius, HEAD.rim, HEAD.deep, 7), at.head.x, at.head.z, 24)),
    ...lamp(at.head.x, at.head.z, HEAD.rim, HEAD.radius - 0.006, 0.008),
  ];
}

const UNDER_THE_LAMP = new Vector3(reading.lamp.head.x, HEAD.rim + 0.03, reading.lamp.head.z);
const TASK = new Color("#ffc98a");
/**
 * The colour of something matt with the reading lamp's light on it. What is baked round it has that light already; this
 * was put in after the bake, and would be the one thing by the lamp that the lamp does not reach.
 */
function underTheLamp(colour: Color, at: Vector3, normal: Vector3, strength = 1.5): Color {
  const toward = UNDER_THE_LAMP.clone().sub(at);
  const far = toward.length();
  const lit = (Math.max(0, normal.dot(toward) / far) * strength) / (1 + (far / 0.75) ** 2);
  return colour.clone().multiplyScalar(0.82).add(colour.clone().multiply(TASK).multiplyScalar(lit));
}

/** A cushion standing on its foot, its face to +z, its middle on the axis: full in the middle, thin at the seam, its four corners a little out. */
function cushion(size: number, thick: number, seed: number): BufferGeometry {
  const cells = 6;
  const at = (i: number, j: number, front: boolean): Vector3 => {
    const seam = i === 0 || j === 0 || i === cells || j === cells;
    // Off the seam no fold is in a row with the next: cloth is not a grid.
    const aside = (salt: number) => (seam ? 0 : (noise(seed + salt + i * 7 + j * 13) - 0.5) * 0.17);
    const [u, v] = [(i / cells) * 2 - 1 + aside(0), (j / cells) * 2 - 1 + aside(50)];
    const full = seam ? 0 : ((1 - u * u) * (1 - v * v)) ** 0.62;
    return new Vector3((u * (1 - 0.075 * (1 - v * v)) * size) / 2, (v * (1 - 0.075 * (1 - u * u)) * size) / 2, full * thick * (front ? 0.62 : -0.38));
  };
  const corners: Vector3[] = [];
  for (const front of [true, false]) {
    for (let i = 0; i < cells; i += 1) for (let j = 0; j < cells; j += 1) {
      const [a, b, c, d] = [at(i, j, front), at(i + 1, j, front), at(i + 1, j + 1, front), at(i, j + 1, front)] as const;
      // The cloth is pulled from the corners to the middle, and its folds go that way.
      const faces = (i < cells / 2) === (j < cells / 2) ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
      corners.push(...(front ? faces : faces.reverse()));
    }
  }
  return faceted(corners);
}

/** The cloth of the two cushions: burnt orange, without a light of its own, and linen. */
const CLOTH = { orange: new Color("#b8652c"), linen: new Color("#cdc1ab") } as const;

/** Two cushions at the lamp's end of the sofa, against its back: the linen one in the corner, the other beside it, let fall. */
function cushions(): Part[] {
  const sofa = decor.sofas.find(({ id }) => id === "sofa-slab")!;
  const seat = H + decor.sofa.seat + decor.sofa.cushion;
  const put = (size: number, thick: number, z: number, lean: number, roll: number, turn: number, cloth: Color, seed: number): Part => {
    // Fallen to one side, leant back, and turned to the room: the sofa's back is on its -x side.
    const made = cushion(size, thick, seed).applyMatrix4(new Matrix4().makeRotationZ(roll)).applyMatrix4(new Matrix4().makeRotationX(-lean)).applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2 + turn));
    made.computeBoundingBox();
    const { min } = made.boundingBox!;
    made.translate(sofa.x0 + 0.004 - min.x, seat + 0.002 - min.y, z);
    // Where it meets the seat there is less light.
    return part("matte", made, (at, normal) => underTheLamp(cloth, at, normal).multiplyScalar(0.72 + 0.28 * Math.min(1, (at.y - seat) / 0.16)));
  };
  return [put(0.47, 0.17, sofa.z1 - 0.32, 0.24, 0.05, 0.1, CLOTH.linen, 3), put(0.41, 0.16, sofa.z1 - 0.81, 0.4, -0.14, -0.12, CLOTH.orange, 41)];
}

/* ------------------------------------------------------------------ what grows, and what it grows in */

const CLAY = new Color("#cbbda5");
const EARTH = new Color("#2b211a");
const STEM = new Color("#4d4a2c");
const LEAF = [new Color("#5a7440"), new Color("#688049"), new Color("#4a6238"), new Color("#758b53")] as const;

/** A pot cut in facets, as the crowns of the trees are: three rings of corners, each half a step round from the last. */
function pot(x: number, y: number, z: number, wide: number, tall: number): BufferGeometry[] {
  const sides = 8;
  const ring = (out: number, up: number, turn: number) => Array.from({ length: sides }, (_, side) => {
    const angle = ((side + turn) / sides) * Math.PI * 2;
    return new Vector3(x + Math.sin(angle) * out, y + up, z + Math.cos(angle) * out);
  });
  const rings = [ring(wide * 0.58, 0, 0), ring(wide, tall * 0.5, 0.5), ring(wide * 0.8, tall, 0)];
  const corners: Vector3[] = [];
  rings.slice(1).forEach((over, index) => {
    const under = rings[index]!;
    for (let side = 0; side < sides; side += 1) {
      const next = (side + 1) % sides;
      // Which corner of the ring above stands between two of the one below depends on which of them is turned.
      const [between, after] = index === 0 ? [over[side]!, over[next]!] : [over[next]!, over[(side + 2) % sides]!];
      corners.push(under[side]!, under[next]!, between, under[next]!, after, between);
    }
  });
  const earth = ring(wide * 0.8, tall - 0.006, 0).flatMap((corner, side, all) => [new Vector3(x, y + tall - 0.006, z), corner, all[(side + 1) % sides]!]);
  return [faceted(corners), faceted(earth)];
}

/** A leaf: a point at each end, folded along its rib. It goes `long` along `way`, and its upper face looks to `up`. */
function leaf(from: Vector3, way: Vector3, up: Vector3, long: number, wide: number): Vector3[] {
  const along = way.clone().normalize();
  const side = along.clone().cross(up).normalize();
  const face = side.clone().cross(along);
  const rib = from.clone().addScaledVector(along, long * 0.46).addScaledVector(face, -long * 0.07);
  const tip = from.clone().addScaledVector(along, long).addScaledVector(face, -long * 0.2);
  const edge = (to: number) => from.clone().addScaledVector(along, long * 0.4).addScaledVector(side, (to * wide) / 2).addScaledVector(face, long * 0.05);
  const [left, right] = [edge(-1), edge(1)];
  return [from, rib, left, left, rib, tip, from, right, rib, right, tip, rib];
}

/** The leaves of one plant as a part, each of its own green. */
function foliage(leaves: readonly (readonly Vector3[])[]): Part {
  // The corners are asked for in the order they were given: twelve to a leaf.
  let corner = 0;
  return part("matte", faceted(leaves.flat()), () => LEAF[Math.floor(noise(Math.floor(corner++ / 12) * 3 + 5) * LEAF.length)]!);
}

/** A tuft out of the earth of a pot, which is at `y`: leaves round and round it, the first ones all but upright in the middle, the last ones out over the rim. */
function tuft(x: number, y: number, z: number, count: number, long: number): Vector3[][] {
  return Array.from({ length: count }, (_, index) => {
    const out = index / count;
    // Each a golden angle on from the last: none stands over another.
    const turn = index * 2.4;
    const rise = 1.3 - out * 1.12 + (noise(index + 60) - 0.5) * 0.3;
    const away = new Vector3(Math.sin(turn), 0, Math.cos(turn));
    const size = long * (1.1 - 0.15 * out + (noise(index + 9) - 0.5) * 0.25);
    const from = new Vector3(x, y, z).addScaledVector(away, 0.004 + out * 0.03);
    return leaf(from, away.clone().multiplyScalar(Math.cos(rise)).setY(Math.sin(rise)), new Vector3(0, 1, 0).addScaledVector(away, -0.6), size, size * 0.72);
  });
}

/** On the end of the table the book is not on: a low tray, a pot, and what grows in it. */
function tray(plain: boolean): Part[] {
  const top = H + table.height;
  const [half, deep, tall, wall] = [0.21, 0.14, 0.03, 0.008];
  // In the far corner from whoever stands at the book.
  const [x, z] = [table.x0 + deep + 0.13, table.z1 - half - 0.13];
  const [x0, x1, z0, z1] = [x - deep, x + deep, z - half, z + half];
  const parts = [
    part("graphite", block(x0, x1, top, top + 0.008, z0, z1, "-y")),
    part("graphite", block(x0, x1, top + 0.008, top + tall, z0, z0 + wall, "-y")),
    part("graphite", block(x0, x1, top + 0.008, top + tall, z1 - wall, z1, "-y")),
    part("graphite", block(x0, x0 + wall, top + 0.008, top + tall, z0 + wall, z1 - wall, "-y", "-z", "+z")),
    part("graphite", block(x1 - wall, x1, top + 0.008, top + tall, z0 + wall, z1 - wall, "-y", "-z", "+z")),
  ];
  const [px, py, pz] = [x, top + 0.008, z - 0.05];
  const [clay, earth] = pot(px, py, pz, 0.088, 0.112);
  parts.push(part("matte", clay!, CLAY), part("matte", earth!, EARTH));
  if (!plain) parts.push(foliage(tuft(px, py + 0.106, pz, 26, 0.092)));
  return parts;
}

/** Where a shelf of the bookcase lies, counted from the floor's (tools/world/build_exterior.py has the same). */
const SHELF_BOARD = 0.045;
export const shelfAt = (row: number): number => H + 0.1 + ((reading.shelf.height - SHELF_BOARD - 0.1) * row) / reading.shelf.shelves;

/** On the highest shelf, at the end away from the lamp: a pot whose plant has grown over the edge and hangs before the shelf below. */
function hanging(): Part[] {
  const { shelf } = reading;
  const y = shelfAt(shelf.shelves - 1);
  const [x, z] = [shelf.x1 - 0.13, shelf.z1 - 0.38];
  const [clay, earth] = pot(x, y, z, 0.085, 0.115);
  const leaves = tuft(x, y + 0.109, z, 15, 0.085);
  const stems: Vector3[] = [];
  // Each runner goes out over the edge, a hand off the bookcase, and down as far as it has grown.
  [[-0.13, 0.5], [-0.06, 0.3], [0.01, 0.58], [0.08, 0.38], [0.15, 0.24]].forEach(([aside, fall], runner) => {
    const [start, edge] = [new Vector3(x + 0.05, y + 0.12, z + aside! * 0.3), new Vector3(shelf.x1 + 0.03, y + 0.045, z + aside!)];
    const steps = Math.round((fall! + 0.2) / 0.048);
    let last = start;
    for (let step = 1; step <= steps; step += 1) {
      const gone = (step / steps) * (fall! + 0.2) - 0.2;
      const at = gone < 0 ? start.clone().lerp(edge, 1 + gone / 0.2) : edge.clone().add(new Vector3(0.012 * Math.sin(gone * 9 + runner), -gone, 0.022 * Math.sin(gone * 7 + runner * 2)));
      if (gone < 0) at.y += Math.sin((1 + gone / 0.2) * Math.PI) * 0.035;
      const side = (step + runner) % 2 === 0 ? 1 : -1;
      const size = 0.072 * (1.1 - (0.45 * step) / steps) * (0.85 + noise(runner * 31 + step) * 0.3);
      const way = new Vector3(0.45 + noise(step + runner * 5) * 0.3, gone < 0 ? 0.25 : -0.75, side * 0.75);
      leaves.push(leaf(at, way, new Vector3(1, 0.55, side * 0.25), size, size * 0.74));
      // The stem between this leaf and the last, as thin as a reed and flat to the room.
      const [a, b, c, d] = [last, last, at, at].map((point, corner) => point.clone().setZ(point.z + (corner === 0 || corner === 3 ? -0.002 : 0.002))) as [Vector3, Vector3, Vector3, Vector3];
      stems.push(a, b, c, a, c, d);
      last = at;
    }
  });
  return [part("matte", clay!, CLAY), part("matte", earth!, EARTH), part("matte", faceted(stems), STEM), foliage(leaves)];
}

/** What there is to read, by its back: dark cloth, a pale one now and then, a short mark on each. */
const COVERS = [new Color("#25221f"), new Color("#2e2a27"), new Color("#1d1c1c"), new Color("#3a322b"), new Color("#2a2624"), new Color("#7a705e")] as const;
const MARK = new Color("#a89c86");

/** The books: from the lamp's end of each shelf, and as many as leave it room; the last of a row leans on the others. */
function books(): Part[] {
  const { shelf } = reading;
  const parts: Part[] = [];
  [13, 9, 11].forEach((count, row) => {
    const y = shelfAt(row);
    let z = shelf.z0 + SHELF_BOARD + 0.035;
    for (let index = 0; index < count; index += 1) {
      const seed = row * 40 + index;
      const [thick, tall] = [0.032 + noise(seed) * 0.022, 0.27 + noise(seed + 7) * 0.09];
      const back = shelf.x1 - 0.055 - noise(seed + 3) * 0.012;
      const cover = COVERS[Math.floor(noise(seed + 21) * COVERS.length)]!;
      const lean = index === count - 1 ? 0.13 : 0;
      const place = new Matrix4().makeRotationX(-lean).setPosition(0, y, z + (lean > 0 ? Math.sin(lean) * tall : 0));
      // Lit from over them, by the line under the next shelf.
      const paint = (colour: Color) => (at: Vector3) => colour.clone().multiplyScalar(0.65 + 0.9 * ((at.y - y) / 0.36) ** 2);
      parts.push(part("matte", block(back - 0.21, back, 0, tall, 0, thick, "-x", "-y").applyMatrix4(place), paint(cover)));
      parts.push(part("matte", block(back, back + 0.0012, tall * 0.7, tall * 0.7 + 0.02 + noise(seed + 2) * 0.03, thick * 0.3, thick * 0.7, "-x", "-y", "+y", "-z", "+z").applyMatrix4(place), paint(MARK)));
      z += thick + 0.0015;
    }
  });
  return parts;
}

/** All of it, piece by piece. On a modest device there are no plants, and half the ribs. */
export function furnishings(plain: boolean): Readonly<Record<Piece, readonly Part[]>> {
  return {
    ribs: ribs(plain),
    terminal: terminal(),
    deskLamp: deskLamp(),
    readingLamp: readingLamp(),
    cushions: cushions(),
    tray: tray(plain),
    hanging: plain ? [] : hanging(),
    books: books(),
  };
}

/* ------------------------------------------------------------------ in the scene */

const BRASS = new Color("#c9964f");

export class Furnishings {
  readonly root = new Group();
  private readonly brass = new MeshStandardMaterial({ name: "lobby-brass", color: BRASS, metalness: 1, roughness: 0.34, emissive: BRASS, emissiveIntensity: 0.07, dithering: true });
  private readonly matte = new MeshStandardMaterial({ name: "lobby-matte", vertexColors: true, roughness: 0.96, metalness: 0, side: DoubleSide, dithering: true });
  /** Lit is lit: a lamp's own colour, past the tone curve, as the words on the walls are. */
  private readonly lit = new MeshBasicMaterial({ name: "lobby-lit", vertexColors: true, toneMapped: false });
  private readonly meshes: Mesh<BufferGeometry>[] = [];

  /** @param metals the lobby's own (fittings.ts): lent, and given back as they were */
  constructor(metals: { readonly pale: MeshStandardMaterial; readonly graphite: MeshStandardMaterial }, plain: boolean) {
    this.root.name = "Lobby:furnishings";
    const { brass, matte, lit } = this;
    const all: Readonly<Record<Stuff, Material>> = { pale: metals.pale, graphite: metals.graphite, brass, matte, lit };
    const parts = Object.values(furnishings(plain)).flat();
    for (const stuff of Object.keys(all) as Stuff[]) {
      const own = parts.filter((made) => made.stuff === stuff).map(({ geometry }) => geometry);
      const geometry = mergeGeometries(own);
      for (const made of own) made.dispose();
      if (!geometry) throw new Error("The lobby's furnishings could not be put together.");
      const mesh = new Mesh(geometry, all[stuff]);
      mesh.name = `Lobby:furnishings:${stuff}`;
      mesh.matrixAutoUpdate = false;
      this.meshes.push(mesh);
      this.root.add(mesh);
    }
    this.root.matrixAutoUpdate = false;
  }

  /** What the brass reflects, and the light that falls on what is matt: the lobby's. (The lent metals have theirs from the fittings.) */
  reflect(lobby: Texture | null): void {
    for (const material of [this.brass, this.matte]) {
      if (material.envMap === lobby) continue;
      material.envMap = lobby;
      material.needsUpdate = true;
    }
  }

  get triangles(): number {
    return this.meshes.reduce((sum, mesh) => sum + mesh.geometry.getAttribute("position").count / 3, 0);
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.geometry.dispose();
    for (const material of [this.brass, this.matte, this.lit]) material.dispose();
    this.root.clear();
  }
}
