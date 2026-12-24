import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, ConeGeometry, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry, Matrix4, PlaneGeometry, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from "three";
import { at, Kit, rod } from "../lab/hardware";
import { seeded } from "./drawings";
import { BENCH_SPECS, BENCHES, type Wall } from "./plan";
import { TONE } from "./shading";
import type { BenchId } from "@/data/atelier";

/**
 * The pieces' own objects on the benches of stories, archives and showcases (Rick's brief of 21 Dec
 * 2026; made larger and given their illustrations' shapes on the 22nd, to be told from where the
 * visitor is offered them), each under its sheet, at rest: a ship under sail on a paper sea (ONE
 * PIECE), a dragon standing out of an open bestiary (THE AGE OF DRAGONS), a street of brick fronts
 * with a thread across it (Spider-Man: Brand New Day), two worlds about to touch (Vingadores: Doutor
 * Destino), a stadium (As Copas), a cup, a ball and a ticket (Real Madrid), a map on its board with a
 * dotted route (Atlas Político), a folded box with red smoke out of it (Akatsuki), a dark sphere in
 * its disc of light (NEXUS). Each keeps within half a slot of its middle and under its sheet's foot.
 * One merged geometry in the room's material. Nothing of anybody's brand, character or crest is
 * modelled. The coffee farm and the paper city are their own (CoffeeBook, PaperCity).
 */

/** The benches whose objects are drawn here, and the benches they stand on. */
const ON: Readonly<Partial<Record<BenchId, { x0: number; x1: number; z0: number; z1: number; height: number }>>> = {
  stories: BENCHES.stories,
  archives: BENCHES.archives,
  showcases: BENCHES.showcases,
};

/** Where an object stands under a bench's slot: on the bench's top, a little towards the room, turned to face it. */
function anchor(wall: Wall, along: number, box: { x0: number; x1: number; z0: number; z1: number; height: number }): Matrix4 {
  if (wall === "far") return at(box.x0 + (box.x1 - box.x0) * 0.58, box.height, along, 0, Math.PI / 2, 0);
  if (wall === "back") return at(along, box.height, box.z0 + (box.z1 - box.z0) * 0.6, 0, 0, 0);
  return at(along, box.height, box.z1 - (box.z1 - box.z0) * 0.6, 0, Math.PI, 0);
}

type Build = (kit: Kit, place: (x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => Matrix4) => void;

/** A flat piece cut along points (x, y), `thick` deep, its middle at z 0. */
function cut(points: readonly (readonly [number, number])[], thick: number): BufferGeometry {
  const shape = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  return new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2);
}

/** A tube along points whose thickness changes along it (`radii`, spread evenly from its start to its end): a neck, a tail, a curl of smoke. */
function taper(points: readonly (readonly [number, number, number])[], radii: readonly number[], sides = 8, steps = 28): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)), false, "centripetal");
  const frames = curve.computeFrenetFrames(steps, false);
  const positions: number[] = [];
  const index: number[] = [];
  const middle = new Vector3();
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    curve.getPointAt(t, middle);
    const along = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(along));
    const radius = radii[k]! + (radii[k + 1]! - radii[k]!) * (along - k);
    for (let j = 0; j < sides; j += 1) {
      const angle = (j / sides) * Math.PI * 2;
      const n = frames.normals[i]!;
      const b = frames.binormals[i]!;
      const [c, d] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      positions.push(middle.x + n.x * c + b.x * d, middle.y + n.y * c + b.y * d, middle.z + n.z * c + b.z * d);
      if (i === steps) continue;
      const [p, q] = [i * sides + j, i * sides + ((j + 1) % sides)];
      index.push(p, q, p + sides, q, q + sides, p + sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A sphere in two geometries, its land and its sea, told apart by a few soft waves over it. */
function world(radius: number, turn: number): { land: BufferGeometry; sea: BufferGeometry } {
  const whole = new SphereGeometry(radius, 36, 24).toNonIndexed();
  const position = whole.getAttribute("position");
  const [land, sea]: [number[], number[]] = [[], []];
  for (let i = 0; i < position.count; i += 3) {
    const [x, y, z] = [0, 1, 2].map((axis) => (position.getComponent(i, axis) + position.getComponent(i + 1, axis) + position.getComponent(i + 2, axis)) / (3 * radius)) as [number, number, number];
    const height = Math.sin(x * 3.1 + turn) * Math.cos(y * 2.7 - turn) + Math.sin(z * 3.7 + y * 2 + turn * 2) * 0.7;
    const into = height > 0.28 ? land : sea;
    for (let k = 0; k < 3; k += 1) into.push(position.getX(i + k), position.getY(i + k), position.getZ(i + k));
  }
  whole.dispose();
  const [a, b] = [land, sea].map((points, side) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
    // Round, not faceted: the normals are the sphere's.
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(points.map((value) => value / radius)), 3));
    return side === 0 ? geometry.scale(1.012, 1.012, 1.012) : geometry;
  }) as [BufferGeometry, BufferGeometry];
  return { land: a, sea: b };
}

/** A ship's hull, its bow at +x: `length` long, `beam` wide, its rail rising to the bow and the stern. */
function hull(length: number, beam: number, depth: number): BufferGeometry {
  const [along, round] = [20, 8];
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= along; i += 1) {
    const t = (i / along) * 2 - 1;
    const width = (beam / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), t > 0 ? 2.2 : 5)), 0.7);
    const rail = depth * (0.86 + 0.34 * t * t + (t < -0.55 ? 0.22 : 0));
    for (let j = 0; j <= round; j += 1) {
      const angle = (j / round) * Math.PI;
      positions.push((t * length) / 2 + (t > 0 ? 0.05 * (1 - Math.sin(angle)) * t : 0), rail * (1 - Math.pow(Math.sin(angle), 0.8)), Math.cos(angle) * width);
      if (i === along || j === round) continue;
      const a = i * (round + 1) + j;
      const b = a + round + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** The coast of Brazil in a few points (degrees of longitude and latitude, rounded): a paper shape, not a source of data. */
const BRAZIL: readonly (readonly [number, number])[] = [
  [-60, 5], [-51.5, 4], [-50, 0], [-44, -2.5], [-39, -3], [-35, -5.5], [-35, -9], [-39, -13], [-39, -18], [-41, -22], [-45, -23.5], [-48.5, -26], [-49, -29], [-53.5, -34],
  [-57.5, -30], [-54, -26], [-55, -23], [-58, -20], [-58, -16.5], [-60.5, -14], [-65, -11], [-70, -11], [-73.5, -7.5], [-70, -4], [-69.5, 1], [-66, 1], [-64, 4],
];

const BUILDS: Readonly<Record<string, Build>> = {
  "one-piece": (kit, p) => {
    // The sea: a sheet of paper in waves, foam along the ship.
    const sea = new PlaneGeometry(0.9, 0.62, 30, 20).rotateX(-Math.PI / 2);
    const water = sea.getAttribute("position");
    for (let i = 0; i < water.count; i += 1) water.setY(i, 0.03 + 0.016 * Math.sin(water.getX(i) * 17 + water.getZ(i) * 6) + 0.01 * Math.sin(water.getZ(i) * 23 - water.getX(i) * 5));
    sea.computeVertexNormals();
    kit.add(sea, TONE.sea, { place: p(0, 0, 0) });
    // The ship across it, turned enough for its sails to be seen: hull, a lighter strake, deck, three masts, their sails, a red pennant.
    const turn = -0.62;
    const on = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => p(0, 0.02, 0.02, 0, turn, 0).multiply(at(x, y, z, rx, ry, rz));
    kit.add(hull(0.66, 0.2, 0.15), TONE.woodDark, { place: on(0, 0, 0) });
    kit.add(new BoxGeometry(0.5, 0.012, 0.166), TONE.wood, { place: on(-0.03, 0.118, 0) });
    kit.add(new BoxGeometry(0.1, 0.09, 0.15), TONE.wood, { place: on(-0.27, 0.17, 0) });
    kit.add(rod(0.007, 0.24, "x", 6), TONE.wood, { place: on(0.4, 0.21, 0, 0, 0, 0.35) });
    for (const [x, height, width] of [[0.17, 0.46, 0.25], [-0.02, 0.56, 0.3], [-0.21, 0.42, 0.22]] as const) {
      kit.add(rod(0.008, height, "y", 6), TONE.woodDark, { place: on(x, 0.12 + height / 2, 0) });
      for (const [from, to, share] of [[0.16, 0.56, 1], [0.6, 0.9, 0.74]] as const) {
        const tall = height * (to - from);
        const sail = new PlaneGeometry(width * share, tall, 8, 6).rotateY(Math.PI / 2);
        const cloth = sail.getAttribute("position");
        for (let i = 0; i < cloth.count; i += 1) cloth.setX(i, 0.055 * (1 - Math.pow(cloth.getZ(i) / ((width * share) / 2), 2)) * (1 - Math.pow(cloth.getY(i) / (tall / 2), 2) * 0.6));
        sail.computeVertexNormals();
        // Cloth has two sides: the second is the same, wound the other way.
        const back = sail.clone();
        const wound = back.index!;
        for (let i = 0; i < wound.count; i += 3) {
          const keep = wound.getX(i);
          wound.setX(i, wound.getX(i + 2));
          wound.setX(i + 2, keep);
        }
        back.computeVertexNormals();
        kit.add(sail, TONE.paper, { place: on(x + 0.01, 0.12 + height * ((from + to) / 2), 0) });
        kit.add(back, TONE.paper, { place: on(x + 0.009, 0.12 + height * ((from + to) / 2), 0) });
        kit.add(rod(0.005, width * share + 0.02, "z", 5), TONE.woodDark, { place: on(x, 0.12 + height * to, 0) });
      }
    }
    kit.add(cut([[0, 0], [0.12, 0.012], [0.09, 0.03], [0.13, 0.05], [0, 0.045]], 0.004), TONE.brick, { place: on(-0.02, 0.66, 0) });
  },
  "age-of-dragons": (kit, p) => {
    // The bestiary, open under it: two blocks of pages on their covers, the eight markers at its foot.
    for (const side of [-1, 1]) {
      kit.add(new BoxGeometry(0.42, 0.014, 0.5), TONE.charcoal, { place: p(side * 0.215, 0.012, 0, 0, 0, side * 0.03) });
      kit.add(new BoxGeometry(0.4, 0.034, 0.47), TONE.paper, { place: p(side * 0.205, 0.036, 0, 0, 0, side * 0.03) });
    }
    for (let i = 0; i < 8; i += 1) kit.add(new BoxGeometry(0.026, 0.003, 0.07), [TONE.orange, TONE.berry, TONE.terracotta][i % 3]!, { place: p(-0.34 + i * 0.097, 0.05, 0.255) });
    // The rock it stands on.
    for (const [x, y, z, r] of [[0.02, 0.08, 0, 0.1], [0.14, 0.07, 0.03, 0.075], [-0.1, 0.07, 0.02, 0.07]] as const) kit.add(new IcosahedronGeometry(r, 0), TONE.concrete, { place: p(x, y, z, r * 9, r * 5, 0) });
    // Tail, body and neck in one line that swells and thins; the head, its jaw, its horns; the legs.
    kit.add(taper([[-0.4, 0.1, 0.12], [-0.26, 0.07, 0.14], [-0.1, 0.16, 0.05], [0.02, 0.27, 0], [0.12, 0.4, 0], [0.09, 0.53, 0], [0.17, 0.62, 0]], [0.004, 0.022, 0.05, 0.085, 0.062, 0.038, 0.034], 9, 40), TONE.terracotta, { place: p(0, 0, 0) });
    kit.add(new ConeGeometry(0.043, 0.17, 7), TONE.terracotta, { place: p(0.24, 0.625, 0, 0, 0, -1.62) });
    kit.add(new ConeGeometry(0.024, 0.11, 6), TONE.wood, { place: p(0.225, 0.59, 0, 0, 0, -1.85) });
    for (const z of [-0.02, 0.02]) kit.add(taper([[0.17, 0.645, z], [0.11, 0.69, z * 1.6], [0.04, 0.7, z * 2]], [0.012, 0.009, 0.001], 6, 8), TONE.wood, { place: p(0, 0, 0) });
    for (const [x, z] of [[0.13, 0.05], [0.0, 0.07], [0.12, -0.05]] as const) kit.add(taper([[x - 0.04, 0.26, z * 0.6], [x + 0.03, 0.2, z], [x + 0.02, 0.12, z]], [0.034, 0.022, 0.016], 7, 10), TONE.terracotta, { place: p(0, 0, 0) });
    // The wings, spread behind it: fingers of dark wood, the skin between them scalloped, in ochre.
    const wing = (side: 1 | -1, z: number, size: number) => {
      const root: [number, number] = [side < 0 ? -0.02 : 0.04, 0.36];
      const tips = [[0.1, 0.36], [0.33, 0.35], [0.43, 0.2], [0.42, 0.03], [0.3, -0.08]].map(([x, y]) => [root[0] + side * x! * size, root[1] + y! * size] as [number, number]);
      const edge: [number, number][] = [root];
      tips.forEach((tip, i) => {
        edge.push(tip);
        const next = tips[i + 1];
        if (next) edge.push([(tip[0] + next[0]) / 2 + (root[0] - (tip[0] + next[0]) / 2) * 0.17, (tip[1] + next[1]) / 2 + (root[1] - (tip[1] + next[1]) / 2) * 0.17]);
      });
      kit.add(cut(side < 0 ? edge : [...edge].reverse(), 0.006), TONE.cork, { place: p(0, 0, z) });
      for (const tip of tips) kit.add(taper([[root[0], root[1], 0], [(root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2 + 0.012, 0], [tip[0], tip[1], 0]], [0.012, 0.008, 0.003], 5, 8), TONE.woodDark, { place: p(0, 0, z) });
    };
    wing(-1, -0.03, 1);
    wing(1, -0.07, 0.88);
  },
  "spiderman-bnd": (kit, p) => {
    // The street: its pavement, the alley down its middle with its dashes, a crossing at the near end, three cabs.
    kit.add(new BoxGeometry(0.96, 0.014, 0.8), TONE.concrete, { place: p(0, 0.007, -0.06) });
    kit.add(new BoxGeometry(0.17, 0.004, 0.8), TONE.charcoal, { place: p(0, 0.016, -0.06) });
    for (let i = 0; i < 5; i += 1) kit.add(new BoxGeometry(0.018, 0.002, 0.07), TONE.paper, { place: p(-0.064 + i * 0.032, 0.019, 0.27) });
    for (let i = 0; i < 5; i += 1) kit.add(new BoxGeometry(0.006, 0.002, 0.05), TONE.paper, { place: p(0, 0.019, 0.17 - i * 0.12) });
    for (const [x, z] of [[0.04, 0.16], [-0.042, 0.02], [0.04, -0.12]] as const) {
      kit.add(new BoxGeometry(0.042, 0.022, 0.085), TONE.brass, { place: p(x, 0.03, z) });
      kit.add(new BoxGeometry(0.036, 0.018, 0.042), TONE.ink, { place: p(x, 0.049, z) });
    }
    // Two rows of fronts either side of it, each higher than the one before it: cornice, windows (some lit), and on every roof something of its own.
    const random = seeded(1962);
    const fronts: [side: 1 | -1, z: number, width: number, height: number, tone: number, roof: "tank" | "gable" | "parapet" | "steps"][] = [
      [-1, 0.2, 0.34, 0.3, TONE.brick, "tank"],
      [-1, -0.05, 0.32, 0.46, TONE.terracotta, "parapet"],
      [-1, -0.3, 0.3, 0.6, TONE.charcoal, "steps"],
      [1, 0.2, 0.34, 0.37, TONE.terracotta, "gable"],
      [1, -0.05, 0.32, 0.52, TONE.brick, "parapet"],
      [1, -0.3, 0.3, 0.66, TONE.brick, "gable"],
    ];
    const deep = 0.22;
    for (const [side, z, width, height, tone, roof] of fronts) {
      const x = side * (0.095 + width / 2);
      const top = 0.014 + height;
      kit.add(new BoxGeometry(width, height, deep), tone, { place: p(x, 0.014 + height / 2, z) });
      kit.add(new BoxGeometry(width + 0.024, 0.016, deep + 0.024), TONE.plaster, { place: p(x, top + 0.004, z) });
      const pane = (px: number, py: number, pz: number, turned: boolean) => {
        const lit = random() < 0.42;
        kit.add(new BoxGeometry(turned ? 0.004 : 0.032, 0.044, turned ? 0.032 : 0.004), lit ? TONE.lamp : TONE.ink, { place: p(px, py, pz) });
      };
      for (let y = 0.075; y < height - 0.03; y += 0.078) {
        for (let k = 0; k < 5; k += 1) pane(x - width / 2 + (width / 5) * (k + 0.5), 0.014 + y, z + deep / 2 + 0.002, false);
        for (let k = 0; k < 3; k += 1) pane(x - side * (width / 2 + 0.002), 0.014 + y, z - deep / 2 + (deep / 3) * (k + 0.5), true);
      }
      if (roof === "gable") kit.add(cut([[-deep / 2 - 0.01, 0], [deep / 2 + 0.01, 0], [0, 0.085]], width + 0.02), TONE.charcoal, { place: p(x, top + 0.012, z, 0, Math.PI / 2, 0) });
      if (roof === "parapet") for (const end of [-1, 1]) kit.add(new BoxGeometry(width, 0.03, 0.012), tone, { place: p(x, top + 0.027, z + (end * deep) / 2) });
      if (roof === "steps") {
        kit.add(new BoxGeometry(width * 0.62, 0.05, deep * 0.62), tone, { place: p(x, top + 0.035, z) });
        kit.add(rod(0.005, 0.09, "y", 5), TONE.steel, { place: p(x, top + 0.1, z) });
      }
      if (roof === "tank") {
        // The water tank on its legs, as on the illustration's nearest roof.
        for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) kit.add(rod(0.0045, 0.08, "y", 5), TONE.ink, { place: p(x + lx * 0.038, top + 0.05, z + lz * 0.038) });
        kit.add(rod(0.058, 0.09, "y", 14), TONE.wood, { place: p(x, top + 0.132, z) });
        kit.add(new ConeGeometry(0.068, 0.05, 14), TONE.steel, { place: p(x, top + 0.2, z) });
      }
    }
    // The thread between the two sides, slack.
    kit.add(taper([[-0.2, 0.335, 0.31], [-0.02, 0.215, 0.33], [0.2, 0.395, 0.31]], [0.0035, 0.0035], 5, 20), TONE.paper, { place: p(0, 0, 0) });
    kit.add(taper([[-0.12, 0.49, 0.06], [0.02, 0.42, 0.07], [0.12, 0.54, 0.06]], [0.003, 0.003], 5, 16), TONE.paper, { place: p(0, 0, 0) });
  },
  "vingadores-doutor-destino": (kit, p) => {
    // Two worlds on their stands, a hand from touching; light and broken stone in the gap.
    for (const [x, y, z, radius, turn, land, sea] of [
      [-0.21, 0.36, -0.02, 0.2, 0.4, TONE.leaf, TONE.sea],
      [0.21, 0.3, 0.03, 0.19, 2.6, TONE.plaster, TONE.concrete],
    ] as const) {
      const globe = world(radius, turn);
      kit.add(globe.sea, sea, { place: p(x, y, z, 0.2, 0, x) });
      kit.add(globe.land, land, { place: p(x, y, z, 0.2, 0, x) });
      kit.add(rod(0.1, 0.018, "y", 20), TONE.woodDark, { place: p(x, 0.009, z) });
      kit.add(rod(0.011, y - radius, "y", 8), TONE.brass, { place: p(x, (y - radius) / 2 + 0.01, z) });
      kit.add(new TorusGeometry(radius + 0.018, 0.005, 5, 32, Math.PI), TONE.brass, { place: p(x, y, z, 0, 0, x < 0 ? Math.PI / 2 + 0.3 : -Math.PI / 2 + 0.3) });
    }
    kit.add(taper([[0.03, 0.14, 0.04], [-0.02, 0.26, 0.05], [0.03, 0.34, 0.04], [-0.02, 0.44, 0.04], [0.04, 0.55, 0.02]], [0.002, 0.009, 0.013, 0.009, 0.002], 6, 24), TONE.lamp, { place: p(0, 0, 0) });
    const random = seeded(616);
    for (let i = 0; i < 16; i += 1) {
      const rise = random();
      const size = 0.008 + random() * 0.018;
      kit.add(new IcosahedronGeometry(size, 0), i % 3 === 0 ? TONE.orange : TONE.charcoal, { place: p(0.02 + (random() - 0.5) * (0.08 + rise * 0.24), 0.1 + rise * 0.52, 0.04 + (random() - 0.5) * 0.16, random() * 3, random() * 3, 0) });
    }
  },
  "as-copas": (kit, p) => {
    // The stadium, whole: its outer wall in fins, three rings of stands down to the pitch, its lines, its lights.
    // On a slanted stand: from where one stands before it the pitch is seen, not only the wall.
    kit.add(cut([[-0.3, 0], [0.3, 0], [0.3, 0.02], [-0.3, 0.29]], 0.6), TONE.woodDark, { place: p(0, 0, 0, 0, -Math.PI / 2, 0) });
    const on = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => p(0, 0.165, 0, 0.43, 0, 0).multiply(at(x, y, z, rx, ry, rz));
    const flat = 0.72;
    const ring = (profile: readonly (readonly [number, number])[], tone: number) =>
      kit.add(new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 56).scale(1, 1, flat), tone, { place: on(0, 0, -0.03) });
    ring([[0.4, 0], [0.425, 0.17]], TONE.plaster);
    ring([[0.425, 0.17], [0.435, 0.185], [0.37, 0.2], [0.36, 0.19]], TONE.paper);
    ring([[0.36, 0.19], [0.33, 0.15]], TONE.green);
    ring([[0.33, 0.15], [0.322, 0.142], [0.29, 0.1]], TONE.meadow);
    ring([[0.29, 0.1], [0.282, 0.092], [0.25, 0.045]], TONE.green);
    ring([[0.25, 0.045], [0.24, 0.02], [0, 0.02]], TONE.leaf);
    for (let i = 0; i < 40; i += 1) {
      const a = (i / 40) * Math.PI * 2;
      kit.add(new BoxGeometry(0.02, 0.175, 0.012), TONE.concrete, { place: on(Math.cos(a) * 0.426, 0.088, -0.03 + Math.sin(a) * 0.426 * flat, 0, -Math.atan2(Math.sin(a) * flat, Math.cos(a)), 0) });
    }
    for (let i = 0; i < 6; i += 1) kit.add(new BoxGeometry(0.052, 0.003, 0.2), i % 2 === 0 ? TONE.meadow : TONE.leaf, { place: on(-0.13 + i * 0.052, 0.022, -0.03) });
    for (const x of [-0.156, 0, 0.156]) kit.add(new BoxGeometry(0.004, 0.002, 0.2), TONE.paper, { place: on(x, 0.025, -0.03) });
    for (const z of [-0.13, 0.07]) kit.add(new BoxGeometry(0.316, 0.002, 0.004), TONE.paper, { place: on(0, 0.025, z) });
    kit.add(new TorusGeometry(0.034, 0.002, 4, 24).rotateX(Math.PI / 2), TONE.paper, { place: on(0, 0.025, -0.03) });
    for (const [x, z] of [[-0.36, -0.27], [0.36, -0.27], [-0.37, 0.2], [0.37, 0.2]] as const) {
      kit.add(rod(0.006, 0.36, "y", 6), TONE.steel, { place: on(x, 0.18, z) });
      kit.add(new BoxGeometry(0.075, 0.042, 0.012), TONE.lamp, { place: on(x, 0.375, z, 0.3, x > 0 ? -0.6 : 0.6, 0) });
    }
  },
  "real-madrid-legacy": (kit, p) => {
    // The cup, its two handles, on its plinth; the ball and the ticket at its foot.
    kit.add(rod(0.12, 0.05, "y", 28), TONE.ink, { place: p(-0.02, 0.025, -0.04) });
    kit.add(rod(0.095, 0.03, "y", 28, 0.08), TONE.ink, { place: p(-0.02, 0.065, -0.04) });
    kit.add(new LatheGeometry([[0.075, 0.08], [0.06, 0.1], [0.026, 0.13], [0.022, 0.17], [0.04, 0.19], [0.09, 0.26], [0.13, 0.36], [0.142, 0.46], [0.15, 0.52], [0.158, 0.528], [0.146, 0.53], [0.13, 0.46], [0, 0.4]].map(([x, y]) => new Vector2(x, y)), 36), TONE.silver, { place: p(-0.02, 0, -0.04) });
    for (const side of [-1, 1]) kit.add(taper([[side * 0.09, 0.27, 0], [side * 0.18, 0.33, 0], [side * 0.25, 0.48, 0], [side * 0.22, 0.6, 0], [side * 0.15, 0.6, 0], [side * 0.148, 0.51, 0]], [0.012, 0.016, 0.017, 0.016, 0.014, 0.012], 8, 28), TONE.silver, { place: p(-0.02, 0, -0.04) });
    for (const side of [-1, 1]) kit.add(taper([[side * 0.2, 0.44, 0.02], [side * 0.27, 0.3, 0.06], [side * 0.24, 0.16, 0.08], [side * 0.33, 0.04, 0.1]], [0.01, 0.016, 0.012, 0.004], 4, 18), side < 0 ? TONE.brass : TONE.paper, { place: p(-0.02, 0, -0.04) });
    kit.add(new SphereGeometry(0.09, 24, 16), TONE.terracotta, { place: p(0.25, 0.09, 0.14) });
    for (const [rx, ry] of [[0.4, 0], [1.5, 0.5], [0.2, 1.4]] as const) kit.add(new TorusGeometry(0.0895, 0.0025, 4, 32), TONE.woodDark, { place: p(0.25, 0.09, 0.14, rx, ry, 0) });
    kit.add(new BoxGeometry(0.26, 0.005, 0.11), TONE.paper, { place: p(-0.25, 0.03, 0.2, 0.28, 0.25, 0) });
    kit.add(new BoxGeometry(0.02, 0.006, 0.11), TONE.brick, { place: p(-0.17, 0.031, 0.181, 0.28, 0.25, 0) });
  },
  "atlas-politico": (kit, p) => {
    // The map on its board, leaning back to be read: a country of green paper, its route dotted, its pins; a compass before it.
    const board = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => p(0, 0.03, 0.0, -0.36, 0, 0).multiply(at(x, y, z, rx, ry, rz));
    kit.add(new BoxGeometry(0.84, 0.64, 0.02), TONE.woodDark, { place: board(0, 0.32, -0.014) });
    for (let i = 0; i < 4; i += 1) kit.add(new BoxGeometry(0.196, 0.59, 0.006), i % 2 === 0 ? TONE.paper : TONE.plaster, { place: board(-0.294 + i * 0.196, 0.32, 0.004, 0, i % 2 === 0 ? 0.05 : -0.05, 0) });
    const on = (longitude: number, latitude: number): [number, number] => [(longitude + 54.5) * 0.0135, 0.32 + (latitude + 14.5) * 0.0135];
    kit.add(cut([...BRAZIL].reverse().map(([x, y]) => on(x, y)), 0.012), TONE.meadow, { place: board(0, 0, 0.018) });
    const stops = [on(-60, -3), on(-63, -9), on(-52, -12), on(-47.9, -15.8), on(-38.5, -12), on(-43, -21)];
    for (let i = 1; i < stops.length; i += 1) {
      const [a, b] = [stops[i - 1]!, stops[i]!];
      const steps = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.026));
      for (let k = 0; k < steps; k += 1) kit.add(new SphereGeometry(0.0055, 6, 4), TONE.berry, { place: board(a[0] + ((b[0] - a[0]) * (k + 0.5)) / steps, a[1] + ((b[1] - a[1]) * (k + 0.5)) / steps, 0.026) });
    }
    for (const [x, y] of stops) {
      kit.add(new SphereGeometry(0.015, 12, 8), TONE.orange, { place: board(x, y, 0.05) });
      kit.add(rod(0.002, 0.03, "z", 5), TONE.steel, { place: board(x, y, 0.034) });
    }
    kit.add(rod(0.085, 0.022, "y", 28), TONE.brass, { place: p(-0.24, 0.05, 0.24, 0.55, 0, 0) });
    kit.add(rod(0.07, 0.004, "y", 28), TONE.paper, { place: p(-0.24, 0.061, 0.247, 0.55, 0, 0) });
    kit.add(cut([[-0.01, 0], [0, -0.055], [0.01, 0], [0, 0.055]], 0.004), TONE.brick, { place: p(-0.24, 0.066, 0.25, 0.55 - Math.PI / 2, 0, 0.5) });
  },
  akatsuki: (kit, p) => {
    // The folded box, dark outside and red in, its four flaps out; the smoke that comes up from it.
    const [side, tall] = [0.24, 0.2];
    const turned = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => p(0, 0, -0.02, 0, 0.5, 0).multiply(at(x, y, z, rx, ry, rz));
    for (let i = 0; i < 4; i += 1) {
      const face = (x: number, y: number, z: number, rx = 0) => turned(0, 0, 0, 0, (i * Math.PI) / 2, 0).multiply(at(x, y, z, rx, 0, 0));
      kit.add(new BoxGeometry(side, tall, 0.008), TONE.charcoal, { place: face(0, tall / 2, side / 2) });
      kit.add(new BoxGeometry(side - 0.016, tall, 0.004), TONE.berry, { place: face(0, tall / 2 + 0.002, side / 2 - 0.007) });
      // A flap: a triangle of the same card, folded out and down over the edge, red on its inner side.
      const flap: [number, number][] = [[-side / 2, 0], [side / 2, 0], [i % 2 === 0 ? 0.05 : -0.04, 0.17]];
      const fold = i % 2 === 0 ? 1.0 : 1.35;
      kit.add(cut(flap, 0.006), TONE.charcoal, { place: face(0, tall, side / 2, fold) });
      kit.add(cut(flap.map(([x, y]) => [x * 0.94, y * 0.94]), 0.003), TONE.berry, { place: face(0, tall + 0.004, side / 2 - 0.002, fold) });
    }
    kit.add(new BoxGeometry(side - 0.02, 0.006, side - 0.02), TONE.berry, { place: turned(0, tall * 0.6, 0) });
    kit.add(taper([[0, 0.12, 0], [-0.05, 0.26, 0.02], [0.05, 0.36, 0], [0.01, 0.47, -0.02], [0.13, 0.55, 0], [0.22, 0.49, 0.02], [0.18, 0.42, 0.03]], [0.06, 0.085, 0.075, 0.06, 0.055, 0.04, 0.006], 10, 44), TONE.berry, { place: p(0, 0, -0.02) });
    kit.add(taper([[-0.02, 0.2, 0.03], [-0.09, 0.34, 0.04], [-0.05, 0.45, 0.04], [-0.13, 0.52, 0.03], [-0.19, 0.47, 0.03]], [0.04, 0.045, 0.035, 0.024, 0.004], 9, 30), TONE.brick, { place: p(0, 0, -0.02) });
  },
  "nexus-geek": (kit, p) => {
    // The dark sphere, the light bent round it and its disc, wide and tilted; two small worlds on their orbits.
    const y = 0.36;
    kit.add(rod(0.11, 0.02, "y", 26), TONE.charcoal, { place: p(0, 0.01, 0) });
    kit.add(rod(0.01, y - 0.14, "y", 8), TONE.steel, { place: p(0, (y - 0.14) / 2 + 0.02, 0) });
    kit.add(new SphereGeometry(0.15, 32, 22), TONE.ink, { place: p(0, y, 0) });
    for (const [radius, tube, tone] of [[0.215, 0.034, TONE.lamp], [0.285, 0.04, TONE.brass], [0.355, 0.032, TONE.terracotta]] as const) {
      kit.add(new TorusGeometry(radius, tube, 8, 56).rotateX(Math.PI / 2).scale(1, 0.12, 1), tone, { place: p(0, y, 0, 0.3, 0, 0.16) });
    }
    kit.add(new TorusGeometry(0.166, 0.011, 8, 48), TONE.lamp, { place: p(0, y, 0, -0.12, 0, 0) });
    for (const [x, up, z, radius, tone] of [[0.34, 0.6, -0.06, 0.036, TONE.brass], [-0.33, 0.17, 0.12, 0.046, TONE.concrete]] as const) {
      kit.add(new SphereGeometry(radius, 16, 12), tone, { place: p(x, up, z) });
      kit.add(rod(0.0025, up, "y", 5), TONE.steel, { place: p(x, up / 2, z) });
    }
  },
};

/** The objects of the pieces the catalogue has, under their slots; null when there are none. */
export function collectionObjects(has: (slug: string) => boolean): BufferGeometry | null {
  const kit = new Kit();
  let any = false;
  for (const spec of Object.values(BENCH_SPECS)) {
    const box = ON[spec.id];
    if (!box) continue;
    for (const [slug, slot] of Object.entries(spec.objects)) {
      const build = BUILDS[slug];
      const along = spec.slots[slot];
      if (!build || along === undefined || !has(slug)) continue;
      const base = anchor(spec.wall, along, box);
      build(kit, (x, y, z, rx = 0, ry = 0, rz = 0) => base.clone().multiply(at(x, y, z, rx, ry, rz)));
      any = true;
    }
  }
  return any ? kit.build() : null;
}

/** Whether a piece has an object of its own drawn here (or the room's own farm or city). */
export function hasObject(slug: string): boolean {
  return slug in BUILDS;
}
