/**
 * The Lab as a cavern (Rick, 18 Dec 2026: "surreal and cinematic, something that plays with the
 * visitor's mind"; the brief and its picture: a hall cut into the rock, monumental crystals on the
 * left, a glass workshop on the right with the 04 on its concrete, a sunken fabrication pit in the
 * middle). Since 20 Dec 2026 (his brief "Simulador de buraco negro" and its eight pictures) the
 * pit holds a machine: a ring of four copper coils in its mouth, two white arms standing on the
 * floor either side that calibrate it, a command post at the railing — and, over the ring, the
 * one point the sight, the particles and the black hole a visitor makes with Python all share.
 *
 * Everything here is plain numbers, in the world's metres, with y measured up from the floor the
 * lift stops at (the floor's own y is added by whoever builds): the cavern draws from it, the
 * physics stops bodies with it, the people of the floor walk round it and the tests check it. The
 * lifts are where they are on every floor (east, x 14.4, cabins at z -6.3 and -10.8); the
 * visitor walks out of them westwards, towards -x, so that the left of the picture is +z and its
 * right -z.
 */

/** The pit the machine stands in: its middle on the plan, between the two cabins. */
export const PIT = {
  x: -2.6,
  z: -8.55,
  /** Where the floor stops and the machined edge begins: the pit's free radius, the measure of everything in it. */
  edge: 4.9,
  /** The outer line of the machined ring, where the railing stands. */
  rim: 5.4,
  /** How far down its bottom is: lost in the dark. */
  depth: 8.4,
  /** The service levels down its wall (y of each walkway), and how far in from the wall each reaches. */
  levels: [-2.3, -4.6, -6.9],
  walk: 0.95,
} as const;

/** The railing round the pit, and along the floor's edges where the rock falls away. */
export const RAIL = { height: 1.05, post: 0.05, spacing: 1.4 } as const;

/** The floor of the hall: the room's plan, laid in plates of graphite. */
export const DECK = { west: -14.4, east: 14.4, back: -17.1, front: 0, plate: 1.2, thickness: 0.32 } as const;

/** The line of copper laid into the floor from the lifts to the pit's rim: the path the pulse runs. */
export const COPPER = {
  z: -8.55,
  x0: PIT.x + PIT.rim + 0.25,
  x1: 14.25,
  width: 0.09,
  /** The two lines run side by side, this far apart, from `joins` to the railing: the command post stands between them. */
  apart: 1.4,
  joins: 9.6,
} as const;

/**
 * The cavern round the hall: an irregular vault of rock, far wider and higher than the room (none
 * of it is walked on: the room's walls stop bodies where they always did), with a fracture in its
 * roof the daylight comes through, over the pit.
 */
export const CAVERN = {
  centre: { x: -4, y: 3, z: -8.55 },
  radius: { x: 24, y: 15, z: 19 },
  /** Where the roof is split open: a line over the pit, along the hall's width. */
  slit: { x: -2.4, z0: -2.2, z1: -15, width: 1.1, y: 15 },
  floorDrop: -7,
} as const;

/**
 * The glass workshop in the rock: two storeys at the south-west, its front of glass to the hall
 * (facing +z) and its east end of concrete, facing the lifts, with the floor's number on it. Its
 * inside is seen through the glass and not walked into.
 */
export const WORKSHOP = {
  x0: -16.4,
  x1: -3.0,
  /** Its front, to the hall: the gallery of the experiments is on it. */
  z: -16.0,
  /** How deep it goes into the rock. */
  depth: 6.5,
  storey: 3.6,
  storeys: 2,
} as const;

/**
 * The gallery of the experiments, on the workshop's front (19 Dec 2026; before it, six small
 * terminals between the columns): one long panel that shows the experiment chosen — its number,
 * its name, what it does, what it was made with, and a picture of it that is the piece itself —
 * and, under it, a bench with the six of them in small, in the order the Lab's pieces are in
 * (data/portfolio.ts, worksOf("lab")). A line of copper in the floor joins the bench to the pit:
 * what is chosen here lights its module of the intelligence, and the other way round.
 */
export const GALLERY = {
  /** The panel's middle on the plan, and where its face is (it looks at +z, into the hall). */
  x: -8.8,
  z: WORKSHOP.z + 0.3,
  width: 8.8,
  height: 2.95,
  /** Its lower edge, over every head. */
  bottom: 1.62,
  /**
   * How far its two ends come forward of its middle: nothing. It was bowed until 20 Dec 2026; it is
   * flat so that the interface lies on it exactly while it is looked at (galleryView, gallerySurface).
   */
  bow: 0,
  /** Where the picture starts, from the panel's left edge (a fraction of its width): the words have the rest. */
  words: 0.36,
  /**
   * The bench under it: how wide, how far it comes out of the panel's face, how high at its lip,
   * and its slanted top — how far back it runs from the lip and how high it gets there. Its
   * body stands off the floor on a foot set back under it (`toe`: how far back, how high), where
   * its light is: indirect, on the foot and on the floor before it.
   */
  bench: { width: 9.0, depth: 0.95, lip: 0.52, slope: 0.6, back: 1.52, toe: { back: 0.3, height: 0.22 } },
  /** The six small pictures on the bench: their size, and how far apart their middles are. */
  thumb: { width: 1.36, height: 0.765, pitch: 1.45 },
  /** The fins of copper at each of the panel's ends: how many, how far the first is from the panel, how far apart. */
  fins: { count: 12, first: 0.17, pitch: 0.075 },
  /**
   * Where a visitor stands to use it (three places along the bench, one thing), and how near is
   * near enough: far enough from the bench for the panel to be seen whole over one's shoulder
   * when the key is offered — nearer, the follow camera cuts its top. The third is nearer the
   * bench: the pit's railing leaves no room further back at that end, which is the end a
   * visitor coming round the pit from the lifts reaches first.
   */
  stand: {
    reach: 2.6,
    spots: [
      { x: -8.8, z: -12.9 },
      { x: -11.3, z: -12.9 },
      { x: -6.4, z: -13.5 },
    ],
  },
  /** Where the copper from the bench meets the pit's rim (radians round the pit, 0 towards the lifts). */
  meets: 4.05,
} as const;

/**
 * The middle of one of the bench's small pictures on the plan. Whoever reads the panel looks at
 * -z, with the west (-x) on their left: the first experiment is at the west end, and they run on
 * to the east as a line of text does.
 */
export function thumbX(index: number): number {
  return GALLERY.x + (index - 2.5) * GALLERY.thumb.pitch;
}

/** Where the bench's front is. */
export const BENCH_FRONT = GALLERY.z - 0.02 + GALLERY.bench.depth;

/** The bench's slanted top, in the plane across it: from the lip up and back to under the panel. */
export const BENCH_SLOPE = (() => {
  const rise = GALLERY.bench.back - GALLERY.bench.lip;
  const run = GALLERY.bench.slope;
  return { rise, run, angle: Math.atan2(rise, run), length: Math.hypot(rise, run), topZ: BENCH_FRONT - run } as const;
})();

/** A small picture with its number under it, up the slope: how tall, and how far up from the lip it starts. */
export const THUMB = { tall: GALLERY.thumb.height * 1.2, from: 0.03, proud: 0.012 } as const;

/**
 * The four corners of one of the bench's small pictures (with its number), y over the floor:
 * lower left, lower right, upper left, upper right. It lies on the slanted top, a hair proud of it.
 */
export function thumbCorners(index: number): [number, number, number][] {
  const { angle } = BENCH_SLOPE;
  const x = thumbX(index);
  const hw = GALLERY.thumb.width / 2;
  // Up the slope by `along`, and out of it by `proud` (along its normal: up and towards the hall).
  const at = (along: number): [number, number] => [
    GALLERY.bench.lip + Math.sin(angle) * along + Math.cos(angle) * THUMB.proud,
    BENCH_FRONT - Math.cos(angle) * along + Math.sin(angle) * THUMB.proud,
  ];
  const [y0, z0] = at(THUMB.from);
  const [y1, z1] = at(THUMB.from + THUMB.tall);
  return [
    [x - hw, y0, z0],
    [x + hw, y0, z0],
    [x - hw, y1, z1],
    [x + hw, y1, z1],
  ];
}

/**
 * The copper from the bench to the pit's rim, as the points of a line on the floor: out of the
 * bench under the black hole's picture — the one experiment made at the pit (HOLE_PIECE) — along
 * the bench's foot, then across to the rim. The other five pictures have no line: they go nowhere.
 */
export function conduit(): { x: number; z: number }[] {
  const x = thumbX(HOLE_CHANNEL);
  const bus = BENCH_FRONT + 0.42;
  const rim = { x: PIT.x + Math.cos(GALLERY.meets) * (PIT.rim + 0.05), z: PIT.z + Math.sin(GALLERY.meets) * (PIT.rim + 0.05) };
  const turn = { x: rim.x - 0.9, z: bus };
  return [{ x, z: BENCH_FRONT }, { x, z: bus }, turn, rim];
}

/** Where the black hole is asked for from: at the command post, on the line from the lifts. */
export const CORE_STAND = { x: PIT.x + PIT.rim + 0.95, z: PIT.z } as const;

/**
 * The accelerator in the mouth of the pit: four housings of wound copper, one to a quadrant,
 * round the line a beam would run on. Measured in the pit's free radius: the line at 0.76 of it,
 * the housings 0.17 of it across, each an arc of sixty degrees — which leaves a gap on each of
 * the hall's axes, where the line itself is seen (and through the one that faces the lifts, the
 * rock behind the sight). Angles go round the pit: 0 points at the lifts, +z is positive.
 */
export const RING = {
  radius: 0.76 * PIT.edge,
  /** The line's height over the floor: the housings stand in the pit's mouth, their tops under the railing's bar. */
  y: 0.45,
  /** The winding's radius about the line, and the steel bands' over it. */
  tube: 0.36,
  band: 0.42,
  arc: Math.PI / 3,
  middles: [Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, -Math.PI / 4],
} as const;

/**
 * The six lights of the experiments, inside the track: one channel for each piece of the Lab, in
 * the catalogue's order (the gallery's, on its bench), going round from the lifts. The four
 * housings are the machine's; these six are what "Tecnologias da casa" and the gallery light.
 */
export const CHANNELS = { count: 6, radius: 2.98, y: 0.2, arc: (44 * Math.PI) / 180 } as const;

/** The middle of a channel's arc, round the pit. */
export function channelAngle(index: number): number {
  return Math.PI / 6 + (index * Math.PI) / 3;
}

/**
 * The machine as something to be seen whole, in a picture of the given shape: a drum on the pit that
 * holds the ring, the two arms to their elbows, and over them the core at rest (neural/plan.ts) — how
 * high its top is over the floor, and how much nearer than the pit's middle that is (`crown`). The
 * camera that arrives on the floor is composed on it (camera/compose.ts).
 */
export function coreVolume(aspect = 16 / 9): { x: number; z: number; radius: number; top: number; crown: number } {
  // A phone held upright has no room for the two arms from anywhere in the hall: there it is the core
  // itself, whole, and the arms go out of the picture's sides.
  return { x: PIT.x, z: PIT.z, radius: aspect < UPRIGHT ? CORE_ROUND + 0.4 : ELBOWS, top: CORE_TOP, crown: 0.7 };
}
/** The core at rest: the radius of the round it turns in and how high it reaches (metres; neural/plan.ts, tests/unit/neural.test.ts). */
export const CORE_ROUND = 3;
export const CORE_TOP = 6.15;
/** How far from the pit's middle the arms' elbows are as they wait on it. */
const ELBOWS = 5.35;

/** A picture narrower than this, width over height, is a phone held upright. */
export const UPRIGHT = 0.7;

/**
 * The one point of the machine: where the two arms aim, where the particles converge, and where
 * the black hole a visitor makes with a line of Python hangs (lab/Hole.ts) — over the pit's
 * middle, over the ring, over every head. `metresPerKm` is how big the hole is in the hall for
 * each kilometre of its horizon, the same for every mass: the heaviest the exercise takes (30
 * Suns, 88.5 km) is a horizon of half a metre here, whose disc ends short of the two arms drawn
 * back, with air under it over the far coils.
 */
export const HOLE_LARGEST = 0.5;
export const HOLE = { x: PIT.x, y: 3.3, z: PIT.z, metresPerKm: HOLE_LARGEST / 88.5 } as const;
/** The sight is that same point. */
export const SIGHT = HOLE;
/**
 * A run of the exercise, in seconds from Python's answer (the Neural Core's brief of 24 Dec 2026): the
 * pulse from the post and the four coils lit in turn, the arms beginning to draw back; the core's
 * cloud coming undone from one side to the other, its points on their way into orbit; the middle
 * going dark, and the disc born as the orbits close; and when the result is shown. `grow` is from
 * one mass to another. The scene, the interface and the sound keep the same time, and so does the
 * cloud (neural/plan.ts, FALL).
 */
export const FORMING = { pulse: 0.3, converge: 1.2, dark: 1.2, born: 1.85, result: 1.9, grow: 1.6 } as const;
/** The channel of the six that is the black hole's own (the fourth experiment): it lights while one is made at the pit. */
export const HOLE_CHANNEL = 3;
/**
 * The experiment that is made at the pit: the black hole, and it alone. Rick, 20 Dec 2026, seeing
 * a pulse run the copper to the pit for whichever experiment he chose at the gallery: "porque os
 * outros projetos vão para nucleo sendo apenas o buraco negro tem como fazer no nucleo".
 * The other five are shown at the gallery and nowhere else: nothing of them goes to the pit.
 */
export const HOLE_PIECE = "buraco-negro";
/** True for the one experiment that is made at the pit. */
export function madeAtPit(slug: string | null | undefined): boolean {
  return slug === HOLE_PIECE;
}
/**
 * What the copper between the bench and the pit does when an experiment is told at the gallery:
 * nothing, unless it is the one made at the pit — then a pulse runs it, to the pit when it was
 * chosen at the bench (or its way to the core was asked for there), to the bench when the visitor
 * was brought to the gallery from somewhere else.
 */
export function copperRun(slug: string, from: "bench" | "core"): "to-pit" | "to-bench" | null {
  if (!madeAtPit(slug)) return null;
  return from === "core" ? "to-bench" : "to-pit";
}

/**
 * The two arms, standing on the floor outside the railing either side of the pit: the right one
 * (from the lifts) seats the calibration piece on a coil, the left one holds the sight. `reach`
 * is how far from the pit's middle a base stands, `foot` the radius of its flange on the floor,
 * `top` how high the highest of their joints and hoses ever is. A little towards the lifts from
 * the hall's cross axis: the way to the gallery passes behind the right one, with room for two.
 */
export const ARMS = {
  reach: 6.25,
  foot: 0.82,
  top: 5,
  /** How high their joints and hoses are as they wait on the sight: what a picture of the machine at rest has to hold. */
  rest: 4.1,
  placer: { angle: -1.152 },
  checker: { angle: 1.152 },
} as const;

/** Where an arm's base stands, from its angle round the pit (0 points at the lifts, +z is positive). */
export function armBase(angle: number): { x: number; z: number } {
  return { x: PIT.x + Math.cos(angle) * ARMS.reach, z: PIT.z + Math.sin(angle) * ARMS.reach };
}

/**
 * The command post: a small pedestal of graphite at the railing, where the pair of copper lines
 * arrives, its screen tilted to whoever comes from the lifts. The exercise is asked for near it.
 */
export const POST = { x: PIT.x + PIT.rim + 0.3, z: PIT.z, width: 0.46, depth: 0.38, height: 1.1, tilt: 0.62 } as const;

/**
 * Where the visitor's character stands while the line is written: at the railing, to the left of
 * the post (from the lifts), a hand from its screen — beside it, so that whoever looks from
 * behind sees the post and not a back. `heading` turns it to the sight (0 looks along +z).
 */
export const POST_STAND = (() => {
  const x = POST.x + 0.4;
  const z = POST.z + 0.64;
  return { x, z, heading: Math.atan2(PIT.x - x, PIT.z - z) } as const;
})();

/**
 * The technical station: an instrument panel on the railing, hung on its inner side over the
 * machined ring, its face turned to whoever stands at the railing — on the floor, outside it.
 * Round from the left arm, clear of its base. `reach` is how far from the pit's middle they stand.
 */
export const STATION = { angle: 1.95, reach: PIT.rim + 0.56, width: 0.78, depth: 0.42, low: RAIL.height + 0.02, high: RAIL.height + 0.26 } as const;

/** Where whoever works at the station stands, and the middle of its face (y over the floor). */
export function stationStand(): { x: number; z: number; face: { x: number; y: number; z: number } } {
  const cos = Math.cos(STATION.angle);
  const sin = Math.sin(STATION.angle);
  const middle = PIT.rim - 0.04 - STATION.depth / 2;
  return {
    x: PIT.x + cos * STATION.reach,
    z: PIT.z + sin * STATION.reach,
    face: { x: PIT.x + cos * middle, y: (STATION.low + STATION.high) / 2, z: PIT.z + sin * middle },
  };
}

/**
 * Where somebody of the floor stands to present the gallery: at its west end, beside the bench
 * and in front of the fins — in the picture of whoever looks at the panel, at its left edge,
 * and never between them and the panel or its six small pictures.
 */
export const GALLERY_SIDE: readonly { x: number; z: number }[] = [
  { x: GALLERY.x - GALLERY.bench.width / 2 - 0.45, z: BENCH_FRONT - 0.2 },
  { x: GALLERY.x - GALLERY.bench.width / 2 - 0.5, z: BENCH_FRONT - 0.43 },
];

/**
 * How high a person reaches, and a hand over their head: under it, nothing of the cavern's rock
 * or crystal is over the floor that is walked on, and nothing of them goes through its slab.
 */
export const HEADROOM = 2.4;
/** How far beyond the front railing's line (z 0) a crystal's body stays, under that height. */
export const CRYSTAL_CLEAR = 0.2;

/** A crystal: a six-sided column with a point, standing in the rock under the floor's level and leaning towards the hall. */
export interface Crystal {
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly radius: number;
  /** Its lean towards the hall (about x; negative is towards -z), its turn on itself (about y) and its roll sideways (about z), in that order. */
  readonly lean: number;
  readonly turn: number;
  readonly roll: number;
  /** How much wider its foot is than its shoulder. */
  readonly flare: number;
  /** How far under the floor's level its foot is. */
  readonly sink: number;
}

/**
 * The crystals on the left, against the rock and beyond the floor's edge: where, how tall, how
 * they lean. Rick, 20 Dec 2026: "o personagem estão passando dentro das pedras" — four of them
 * (the third, the sixth, the ninth and the tenth) came up through the floor's front strip and
 * its railing, where the floor's people walk and the visitor too, and nothing stopped a body at
 * them. They stand further out now, with the first and the fourth: under HEADROOM every one of
 * them is beyond the railing (tests/unit/lab-stones.test.ts), and over it the tall ones still
 * lean in over the hall. Roll, flare and sink were drawn from a seeded random as the mesh was
 * built; they are written out here, the same numbers, so that the plan knows where each one is.
 */
export const CRYSTALS: readonly Crystal[] = [
  { x: 1.5, z: 3.3, height: 11.5, radius: 0.95, lean: -0.32, turn: 0.4, roll: -0.0369, flare: 1.136, sink: 3.2847 },
  { x: -1.4, z: 4.6, height: 13.5, radius: 1.2, lean: -0.22, turn: 1.1, roll: -0.1053, flare: 1.1568, sink: 3.1232 },
  { x: 4.2, z: 3.8, height: 8.5, radius: 0.75, lean: -0.42, turn: 2.0, roll: -0.0036, flare: 1.1142, sink: 3.9319 },
  { x: -4.6, z: 3.45, height: 9.8, radius: 0.85, lean: -0.36, turn: 0.2, roll: -0.0651, flare: 1.0876, sink: 3.4096 },
  { x: 6.6, z: 3.8, height: 7.0, radius: 0.6, lean: -0.18, turn: 2.6, roll: 0.0114, flare: 1.1296, sink: 2.9743 },
  { x: -0.2, z: 3.25, height: 6.2, radius: 0.55, lean: -0.5, turn: 3.1, roll: 0.0627, flare: 1.1995, sink: 3.9923 },
  { x: 3.1, z: 5.6, height: 9.0, radius: 0.8, lean: -0.12, turn: 1.7, roll: 0.0463, flare: 1.1082, sink: 2.6948 },
  { x: -7.2, z: 5.2, height: 11.0, radius: 1.0, lean: -0.28, turn: 0.9, roll: -0.0626, flare: 1.1729, sink: 3.6437 },
  { x: 8.6, z: 2.75, height: 4.6, radius: 0.42, lean: -0.55, turn: 0.6, roll: -0.0251, flare: 1.1732, sink: 3.783 },
  { x: -2.8, z: 2.5, height: 4.2, radius: 0.4, lean: -0.62, turn: 2.2, roll: 0.0765, flare: 1.1269, sink: 3.0244 },
  { x: -10.2, z: 3.4, height: 7.6, radius: 0.7, lean: -0.3, turn: 1.4, roll: -0.1002, flare: 1.1317, sink: 3.0734 },
  { x: 10.6, z: 4.4, height: 6.0, radius: 0.55, lean: -0.24, turn: 2.9, roll: 0.0895, flare: 1.0936, sink: 2.5414 },
];

/** How much of a crystal's height is its column; the rest is its point. */
export const CRYSTAL_SHAFT = 0.82;

/** The way a crystal's column points, from its foot to its tip: +y turned by its lean, its turn and its roll. */
export function crystalAxis(crystal: Crystal): { x: number; y: number; z: number } {
  const { lean, turn, roll } = crystal;
  return {
    x: -Math.sin(roll) * Math.cos(turn),
    y: Math.cos(roll) * Math.cos(lean) - Math.sin(roll) * Math.sin(turn) * Math.sin(lean),
    z: Math.cos(roll) * Math.sin(lean) + Math.sin(roll) * Math.sin(turn) * Math.cos(lean),
  };
}

/**
 * How near the hall a crystal comes at a body's height: the least z of its surface between the
 * underside of the floor's slab and `top` (Infinity when none of it is there). Its six sides are
 * taken as a round column of the same radius, which is never less than they are.
 */
export function crystalReach(crystal: Crystal, top: number = HEADROOM): number {
  const axis = crystalAxis(crystal);
  // Two directions across the column.
  const across = Math.hypot(axis.y, axis.x);
  const e1 = { x: axis.y / across, y: -axis.x / across, z: 0 };
  const e2 = { x: axis.y * e1.z - axis.z * e1.y, y: axis.z * e1.x - axis.x * e1.z, z: axis.x * e1.y - axis.y * e1.x };
  const shaft = crystal.height * CRYSTAL_SHAFT;
  let least = Infinity;
  for (let step = 0; step <= 400; step += 1) {
    const along = (crystal.height * step) / 400;
    const radius = along <= shaft ? crystal.radius * (crystal.flare + (1 - crystal.flare) * (along / shaft)) : crystal.radius * (1 - (along - shaft) / (crystal.height - shaft));
    for (let side = 0; side < 48; side += 1) {
      const angle = (side / 48) * Math.PI * 2;
      const c = Math.cos(angle) * radius;
      const s = Math.sin(angle) * radius;
      const y = -crystal.sink + axis.y * along + c * e1.y + s * e2.y;
      if (y < -DECK.thickness || y > top) continue;
      least = Math.min(least, crystal.z + axis.z * along + c * e1.z + s * e2.z);
    }
  }
  return least;
}

/**
 * Project Genesis (Rick's brief of 20 Dec 2026, "A descoberta do Genesis", and its two pictures):
 * a passage through the rock beyond the floor's back edge, just east of the workshop's end with
 * the 04 — a door left open in a face of rock, a short way in, a wall that turns it to the right,
 * and behind that wall a room with the chamber of the concept: a figure of points in a tube of
 * glass, its plate on the wall, a reading stand beside it. It is a concept being planned, shown
 * as one: nothing in it runs, listens or answers.
 *
 * Beyond the back edge there was no floor — the dark the cavern falls away into, and two masses
 * of rock standing in it (Cavern.ts) — so the passage brings its own: a slab on the same level as
 * the hall's, with walls, a roof and the rock's face over them. From the lifts, the gallery's
 * front and the railing of the pit, the way in shows its sign and the light on its floor, never
 * what the room holds (tests/unit/lab-genesis.test.ts).
 */
export const GENESIS = {
  /** The whole of it on the plan: from the workshop's end to under the vault on the lifts' side. */
  x0: -3.0,
  x1: 7.7,
  z0: -23.4,
  z1: -17.1,
  /** Its walls, and the face to the hall (deeper: the door is set back in it). */
  wall: 0.4,
  face: 0.5,
  /** Floor to ceiling inside, and the roof over that. */
  height: 4.4,
  roof: 0.6,
  /** The door: open, 1.7 times a person's height, wide enough for three of them abreast. On one of the floor's joints. */
  door: { x0: -2.4, x1: 0.0, height: 3.0, frame: 0.16 },
  /** The way in, from the door to the room: as wide as the door and a little more. */
  entry: { x0: -2.6, x1: 0.4 },
  /** The short wall that turns the way to the right: the way in's east side, carried on into the room. */
  buttress: { x0: 0.4, x1: 0.8, z0: -20.5 },
  /** The room, west to east: the camera's room to stand back in at its west end, the chamber at its east. */
  room: { z0: -23.0, z1: -19.8 },
  /**
   * The chamber: two of a person's heights to its lid, one across its glass. `plinth` is the
   * radius of its foot on the floor; `base` and `lid` the heights the glass runs between.
   */
  chamber: { x: 5.6, z: -21.4, glass: 0.8, drum: 0.95, plinth: 1.12, base: 0.62, lid: 2.98, top: 3.52 },
  /** Where the figure stands in it: its feet over the base, its head under the lid. */
  figure: { feet: 1.02, height: 1.7 },
  /**
   * The plate, on the room's south wall (on the left of whoever comes round the wall and faces the
   * chamber: east, whose left is south), west of the chamber and over a person's eyes.
   */
  plaque: { x: 2.8, width: 1.55, y0: 1.95, y1: 3.0 },
  /** The reading stand: between the plate and the chamber, against the south wall, out of the way through. */
  stand: { x: 4.05, z: -22.42, width: 0.5, depth: 0.42, height: 1.08 },
  /** Where one stands to read it, and how near is near enough. */
  reader: { x: 3.55, z: -21.55, reach: 1.15 },
  /**
   * The door's frame (Genesis 07): a pillar of graphite either side, standing out of the rock into
   * the hall by `proud`, and a head over the door that houses the leaves' rail; the sign and the
   * amber band of caution over that; the reader on the right of whoever goes in (east), at a hand's
   * height, with its plate "in planning" over it.
   */
  frame: { pillar: 0.34, proud: 0.13, head: 0.32 },
  card: { x: 0.66, z: -16.86, height: 1.12 },
  /**
   * The room's furniture after the brief "Acesso ao Genesis 07": the plate turned from the south
   * wall to whoever comes round the wall (`turn`, about its east end), the plan of the project on
   * the north wall turned the same way, two narrow racks of servers in the far corners.
   */
  plate: { turn: -0.5 },
  plan: { x: 3.35, width: 1.3, y0: 1.5, y1: 2.42, turn: 0.4 },
  racks: { width: 0.5, depth: 0.55, height: 2.25 },
} as const;

/** The sign over the door: the concept's name and its number, never the floor's (the 04 says that). */
export const GENESIS_NUMBER = "07";

/** How high the crown of rock over the passage's roof rises at the most (Genesis.ts): the camera stops under it too. */
export const GENESIS_CROWN = 2.0;

/** True on the floor inside the passage: the threshold, the way in, the room — less the chamber and the stand. */
export function inGenesis(x: number, z: number, margin = 0): boolean {
  const { door, entry, buttress, room, chamber, stand } = GENESIS;
  const inside = GENESIS.z1 - GENESIS.face;
  // The door's depth, and the step of the hall's floor in front of it (that much of the hall is walked on whatever the margin).
  const threshold = x >= door.x0 + margin && x <= door.x1 - margin && z <= GENESIS.z1 + 0.6 && z >= inside - margin;
  const way = x >= entry.x0 + margin && x <= entry.x1 - margin && z <= inside - margin && z >= room.z0 + margin;
  // The room: west of the buttress it runs from the way in; east of it, south of the buttress's end.
  const hall = z <= room.z1 - margin && z >= room.z0 + margin && x >= entry.x0 + margin && x <= GENESIS.x1 - GENESIS.wall - margin;
  const turn = x > buttress.x0 - margin && x < buttress.x1 + margin && z > buttress.z0 - margin;
  if (!threshold && !way && !(hall && !turn)) return false;
  if (Math.hypot(x - chamber.x, z - chamber.z) < chamber.plinth + margin) return false;
  if (Math.abs(x - stand.x) < stand.width / 2 + margin && Math.abs(z - stand.z) < stand.depth / 2 + margin) return false;
  for (const rack of rackSpots()) if (Math.abs(x - rack.x) < GENESIS.racks.depth / 2 + margin && Math.abs(z - rack.z) < GENESIS.racks.width / 2 + margin) return false;
  return true;
}

/** Where the two racks of servers stand (their middles): in the room's far corners, either side of the chamber. */
export function rackSpots(): { x: number; z: number }[] {
  const { racks, room, x1, wall } = GENESIS;
  const x = x1 - wall - racks.depth / 2 - 0.03;
  return [
    { x, z: room.z1 - racks.width / 2 - 0.03 },
    { x, z: room.z0 + racks.width / 2 + 0.03 },
  ];
}

/** The solids of the passage: its walls, the face over the door, the roof, the slab it stands on, the chamber's foot, the stand. */
export function genesisBoxes(): LabBox[] {
  const { x0, x1, z0, z1, wall, face, height, roof, door, buttress, room, chamber, stand } = GENESIS;
  const top = height + roof;
  const inside = z1 - face;
  const boxes: LabBox[] = [
    { id: "genesis-face-west", kind: "solid", x0, x1: door.x0, y0: 0, y1: top, z0: inside, z1 },
    { id: "genesis-face-east", kind: "solid", x0: door.x1, x1, y0: 0, y1: top, z0: inside, z1 },
    { id: "genesis-lintel", kind: "solid", x0: door.x0, x1: door.x1, y0: door.height, y1: top, z0: inside, z1 },
    { id: "genesis-west", kind: "solid", x0, x1: x0 + wall, y0: 0, y1: top, z0, z1 },
    { id: "genesis-east", kind: "solid", x0: x1 - wall, x1, y0: 0, y1: top, z0, z1 },
    { id: "genesis-south", kind: "solid", x0, x1, y0: 0, y1: top, z0, z1: z0 + wall },
    // The rock between the hall and the room, east of the way in: the buttress's far side.
    { id: "genesis-rock", kind: "solid", x0: buttress.x1, x1: x1 - wall, y0: 0, y1: top, z0: room.z1, z1: inside },
    { id: "genesis-buttress", kind: "solid", x0: buttress.x0, x1: buttress.x1, y0: 0, y1: top, z0: buttress.z0, z1: inside },
    // The roof and the crown of rock over it: the camera is stopped by all of it.
    { id: "genesis-roof", kind: "solid", x0, x1, y0: height, y1: top + GENESIS_CROWN, z0, z1 },
    { id: "genesis-slab", kind: "solid", x0, x1, y0: -1, y1: 0, z0, z1 },
    { id: "genesis-stand", kind: "solid", x0: stand.x - stand.width / 2, x1: stand.x + stand.width / 2, y0: 0, y1: stand.height, z0: stand.z - stand.depth / 2, z1: stand.z + stand.depth / 2 },
    // The door's two pillars, standing out of the rock into the hall; the reader on its post.
    { id: "genesis-pillar-west", kind: "solid", x0: door.x0 - GENESIS.frame.pillar, x1: door.x0, y0: 0, y1: door.height + GENESIS.frame.head, z0: z1, z1: z1 + GENESIS.frame.proud },
    { id: "genesis-pillar-east", kind: "solid", x0: door.x1, x1: door.x1 + GENESIS.frame.pillar, y0: 0, y1: door.height + GENESIS.frame.head, z0: z1, z1: z1 + GENESIS.frame.proud },
    { id: "genesis-card", kind: "solid", x0: GENESIS.card.x - 0.14, x1: GENESIS.card.x + 0.14, y0: 0, y1: GENESIS.card.height, z0: GENESIS.card.z - 0.1, z1: GENESIS.card.z + 0.1 },
    // The plan's panel, standing out of the north wall at a person's height.
    {
      id: "genesis-plan",
      kind: "solid",
      x0: GENESIS.plan.x - GENESIS.plan.width / 2,
      x1: GENESIS.plan.x - GENESIS.plan.width / 2 + GENESIS.plan.width * Math.cos(GENESIS.plan.turn),
      y0: GENESIS.plan.y0 - 0.05,
      y1: GENESIS.plan.y1 + 0.05,
      z0: room.z1 - GENESIS.plan.width * Math.sin(GENESIS.plan.turn) - 0.06,
      z1: room.z1,
    },
    // The two racks of servers in the room's far corners.
    ...rackSpots().map((rack, index) => ({ id: `genesis-rack-${index}`, kind: "solid" as const, x0: rack.x - GENESIS.racks.depth / 2, x1: rack.x + GENESIS.racks.depth / 2, y0: 0, y1: GENESIS.racks.height, z0: rack.z - GENESIS.racks.width / 2, z1: rack.z + GENESIS.racks.width / 2 })),
  ];
  // The chamber's foot, in strips like an arm's base: a body stops at it, the camera too, up to its lid.
  const slices = 6;
  for (let i = 0; i < slices; i += 1) {
    const s0 = chamber.z - chamber.plinth + (2 * chamber.plinth * i) / slices;
    const s1 = chamber.z - chamber.plinth + (2 * chamber.plinth * (i + 1)) / slices;
    const near = Math.min(Math.abs(s0 - chamber.z), Math.abs(s1 - chamber.z));
    const half = Math.sqrt(Math.max(0, chamber.plinth * chamber.plinth - near * near));
    boxes.push({ id: `genesis-chamber-${i}`, kind: "solid", x0: chamber.x - half, x1: chamber.x + half, y0: 0, y1: chamber.top, z0: s0, z1: s1 });
  }
  return boxes;
}

/**
 * The branch of copper to the passage: one thin line out of the pair that runs to the command
 * post, along the floor's joints — south, west behind the pit's far arm, in at the door, round the
 * turn — to where the stand is read from. Its corners, in order.
 */
export function genesisCopper(): { x: number; z: number }[] {
  const plate = DECK.plate;
  const out = 7 * plate;
  const along = -13 * plate;
  const middle = (GENESIS.door.x0 + GENESIS.door.x1) / 2;
  const turn = -18 * plate;
  return [
    { x: out, z: COPPER.z - COPPER.apart / 2 },
    { x: out, z: along },
    { x: middle, z: along },
    { x: middle, z: turn },
    // On to the chamber's ring of caution: the line on the floor that leads to it.
    { x: GENESIS.chamber.x - GENESIS.chamber.plinth - 0.25, z: turn },
  ];
}

/**
 * Where the visitor stands when the lift's doors open on the Lab: out on the hall's floor in
 * front of the cabin, not in it (20 Dec 2026, the brief of the Genesis passage). In the cabin the
 * camera had its back to the cabin's wall, 0.84 m from the visitor, and the character was drawn
 * thinned out to nothing (camera/follow.ts, closeUpOpacity) — and walking out, a stipple, and the
 * hall seen through the doorway. Here the camera has room behind them in the hall.
 *
 * `nearest` is how near the visitor the camera may be put to have the Neural Core whole in that first
 * picture (camera/compose.ts): where it follows from, the wall of the lifts is 35 cm short of it.
 */
export const ARRIVAL = { x: 9.2, pitch: 0.24, nearest: 4.7 } as const;

/**
 * Between which distances of the camera the visitor's character thins out on the Lab (20 Dec 2026,
 * the stipple in Rick's print). Everywhere else it begins at 1.6 m — and the character, in a
 * stipple, filled the picture whenever the camera stood with its back to something: in the lift's
 * cabin, at the arms' columns, at the west wall of the Genesis room as one turns the corner. At
 * 0.8 m the camera is still well out of the head; nearer than that the stipple is what lets it see.
 */
export const CLOSE_FADE = { gone: 0.38, whole: 0.8 } as const;

/**
 * The camera's local touch by the Genesis door and in its room (camera/follow.ts, CameraLocal; the
 * brief "Acesso ao Genesis 07"). In front of the door, looked at from the hall, the camera behind the
 * visitor hangs over the pit: the railing filled the foot of the picture and the far arm stood across
 * the door. It stands a metre to the west, 2.6 m up and 4.2 m back (over the pit), looking down
 * some 6 degrees: the sign over the door (its top at 4.1 m), the floor's two lines and the visitor
 * down to the ankles are in the picture, the railing passes under its foot and the arm keeps to its
 * right edge. Not higher: the arm reaches over the pit toward the core about 3 m up, and at 3.5 m the
 * camera stood in it. The pit leaves only 3.2 m of floor before the door, so the reference's level
 * view from further back would look through the railing. In the room, looking
 * east at the chamber, it stands a little to the south: the visitor to the right of the picture, the
 * figure and the plate clear of them.
 */
export const GENESIS_CAMERA = {
  door: { side: -1.0, lift: 0.72, cap: 4.36, pitch: 0.267 },
  /** On an upright screen the picture is narrow: a metre aside would leave the door's east half out of it. */
  doorUpright: { side: -0.2, lift: 0.72, cap: 4.36, pitch: 0.267 },
  room: { side: -0.55, lift: 0.3, cap: 9, pitch: 0.1 },
} as const;

/** Where the director of the Lab receives: left of the way in, by the crystals, looking at the lifts. */
export const LEON = { x: 8.6, z: -4.6, looks: { x: 13.4, z: -6.9 } } as const;

/** A box that stops bodies (and, `solid`, the camera too), with y up from the floor. */
export interface LabBox {
  readonly id: string;
  readonly kind: "solid" | "bounds";
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;
}

/**
 * What stops a body in the cavern: the pit, closed by its railing (strips that fill the disc of
 * the rim — what is inside it is never walked on), the workshop's front, the two arms' bases and
 * the command post. The pit's stop bodies only: the camera may lean over the railing and look down.
 */
export function labBoxes(): LabBox[] {
  const boxes: LabBox[] = [];
  // The disc inside the railing, in strips along x: each as long as the disc is at its edge
  // nearest the middle, so that together they cover it. Thin ones: fourteen of them left corners
  // standing two feet out of the railing where the circle turns, and a visitor stopped at nothing.
  const strips = 40;
  const r = PIT.rim + 0.06;
  for (let i = 0; i < strips; i += 1) {
    const z0 = PIT.z - r + (2 * r * i) / strips;
    const z1 = PIT.z - r + (2 * r * (i + 1)) / strips;
    const near = Math.min(Math.abs(z0 - PIT.z), Math.abs(z1 - PIT.z));
    const half = Math.sqrt(Math.max(0, r * r - near * near));
    boxes.push({ id: `pit-${i}`, kind: "bounds", x0: PIT.x - half, x1: PIT.x + half, y0: -0.2, y1: 2, z0, z1 });
  }
  // The gallery's bench, under the panel: a body stops at it, the camera too.
  const half = GALLERY.bench.width / 2;
  boxes.push({ id: "gallery-bench", kind: "solid", x0: GALLERY.x - half, x1: GALLERY.x + half, y0: 0, y1: GALLERY.bench.back, z0: WORKSHOP.z, z1: BENCH_FRONT });
  // The workshop's front of glass: a body stops at it, the camera too. It is solid as deep as the
  // workshop goes: a slab only as thick as the glass left a body's width between its back and the
  // room's own back wall, and a visitor who hugged that wall from the east walked in behind the gallery.
  boxes.push({ id: "workshop-front", kind: "solid", x0: WORKSHOP.x0, x1: WORKSHOP.x1, y0: 0, y1: WORKSHOP.storey * WORKSHOP.storeys, z0: WORKSHOP.z - WORKSHOP.depth, z1: WORKSHOP.z });
  // An arm's base: a round flange on the floor, in strips like the pit's; its column stops the camera too.
  for (const [name, arm] of [["placer", ARMS.placer], ["checker", ARMS.checker]] as const) {
    const base = armBase(arm.angle);
    const slices = 6;
    for (let i = 0; i < slices; i += 1) {
      const z0 = base.z - ARMS.foot + (2 * ARMS.foot * i) / slices;
      const z1 = base.z - ARMS.foot + (2 * ARMS.foot * (i + 1)) / slices;
      const near = Math.min(Math.abs(z0 - base.z), Math.abs(z1 - base.z));
      const half = Math.sqrt(Math.max(0, ARMS.foot * ARMS.foot - near * near));
      boxes.push({ id: `arm-${name}-${i}`, kind: "bounds", x0: base.x - half, x1: base.x + half, y0: 0, y1: 2, z0, z1 });
    }
    boxes.push({ id: `arm-${name}-column`, kind: "solid", x0: base.x - 0.55, x1: base.x + 0.55, y0: 0, y1: 2.4, z0: base.z - 0.55, z1: base.z + 0.55 });
  }
  // The command post, outside the railing.
  boxes.push({ id: "post", kind: "solid", x0: POST.x - POST.depth / 2, x1: POST.x + POST.depth / 2, y0: 0, y1: POST.height, z0: POST.z - POST.width / 2, z1: POST.z + POST.width / 2 });
  // The passage to Project Genesis, in the rock beyond the back edge.
  boxes.push(...genesisBoxes());
  return boxes;
}

/** True when a point of the plan is on the floor a visitor walks on (not in the pit, not in the workshop, inside the room or the passage to Genesis). */
export function walkable(x: number, z: number, margin = 0): boolean {
  if (inGenesis(x, z, margin)) return true;
  if (x < DECK.west + margin || x > DECK.east - margin || z < DECK.back + margin || z > DECK.front - margin) return false;
  if (Math.hypot(x - PIT.x, z - PIT.z) < PIT.rim + margin) return false;
  if (x >= WORKSHOP.x0 - margin && x <= WORKSHOP.x1 + margin && z <= WORKSHOP.z + margin) return false;
  const half = GALLERY.bench.width / 2;
  if (x >= GALLERY.x - half - margin && x <= GALLERY.x + half + margin && z <= BENCH_FRONT + margin) return false;
  for (const arm of [ARMS.placer, ARMS.checker]) {
    const base = armBase(arm.angle);
    if (Math.hypot(x - base.x, z - base.z) < ARMS.foot + margin) return false;
  }
  if (Math.abs(x - POST.x) < POST.depth / 2 + margin && Math.abs(z - POST.z) < POST.width / 2 + margin) return false;
  return true;
}
