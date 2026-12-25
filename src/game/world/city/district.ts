/**
 * The city the headquarters stands in: a fictional business district, in the manner of the
 * avenues of São Paulo's south-west, laid out on a plain street grid. It is scenery — nobody
 * walks there — so all it has to do is read as a metropolis from the air and as a skyline
 * from the plaza.
 *
 * Axes are the building's: x right, z towards the plaza, metres.
 */
export const DISTRICT = {
  /** Street to street. */
  cell: 60,
  /** Kerb to kerb. */
  street: 18,
  /** How far the grid goes from the headquarters. */
  reach: 1080,
  /**
   * The headquarters' own block: its plaza and the dark ground around it. No towers here.
   * The building's asphalt is cut to this rectangle, so the streets start at its kerb.
   */
  compound: { west: -90, east: 90, south: -80, north: 160 },
  /** Half the width of the boulevard that leads to the plaza, on the building's axis. */
  boulevard: 30,
  /** The avenue the boulevard crosses: the district's spine, along x. */
  avenueZ: 160,
  /** Towers nearer the avenue than this are the tall glass ones. */
  spine: 420,
} as const;

/**
 * What the city turns into with distance, scene-linear: the glow of its own lights in the
 * air. The sky has the same colour along the horizon, so the district has no edge.
 */
export const CITY_HAZE: readonly [number, number, number] = [0.02, 0.018, 0.017];
/** How fast it gets there, per metre (the exponent of the haze). */
export const CITY_HAZE_DENSITY = 0.00085;

export interface Tower {
  /** Centre of the footprint. */
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  /** 0..1, different for every tower: its windows, its glass, its habits. */
  readonly seed: number;
  /** A glass tower of the spine, as opposed to the ordinary city behind it. */
  readonly glass: boolean;
}

/** Chance that comes out the same every time, from a number to begin with. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Centres of the blocks along one axis: streets run on the half-cells. */
function blockCentres(): number[] {
  const { cell, reach } = DISTRICT;
  const centres: number[] = [];
  for (let at = -Math.floor(reach / cell) * cell; at <= reach; at += cell) centres.push(at);
  return centres;
}

/** True where the grid keeps clear: the headquarters' block and the boulevard up to it. */
export function keptClear(x: number, z: number): boolean {
  const { compound, boulevard } = DISTRICT;
  const inCompound = x > compound.west && x < compound.east && z > compound.south && z < compound.north;
  const onBoulevard = Math.abs(x) < boulevard && z >= compound.north;
  return inCompound || onBoulevard;
}

/**
 * Every tower of the district, the same for everybody. Along the avenue they are tall and
 * slender; further out the city gets lower and broader, the way one does.
 */
export function buildDistrict(seed = 1554): Tower[] {
  const random = mulberry32(seed);
  const { cell, street, avenueZ, spine, reach } = DISTRICT;
  const lot = cell - street;
  const towers: Tower[] = [];

  for (const x of blockCentres()) {
    // Blocks are offset half a cell along z, so the avenue is a street and not a row of lots.
    for (const centre of blockCentres()) {
      const z = centre + avenueZ - Math.round(avenueZ / cell) * cell + cell / 2;
      if (keptClear(x, z)) continue;
      const fromSpine = Math.hypot(x * 0.55, z - avenueZ);
      const fromCentre = Math.hypot(x, z - 60);
      if (fromCentre > reach) continue;
      const glass = fromSpine < spine;
      // A few lots are left empty: car parks, low sheds, the gaps every skyline has.
      if (random() < (glass ? 0.07 : 0.16)) continue;

      const nearness = Math.max(0, 1 - fromSpine / spine);
      const width = lot * (glass ? 0.46 + random() * 0.3 : 0.55 + random() * 0.4);
      const depth = lot * (glass ? 0.46 + random() * 0.3 : 0.55 + random() * 0.4);
      const height = glass
        ? 64 + nearness * 62 + random() ** 1.6 * 78
        : Math.max(14, 20 + random() ** 2 * 82 * (1 - (fromCentre / reach) * 0.55));
      towers.push({
        x: x + (random() - 0.5) * (lot - width) * 0.8,
        z: z + (random() - 0.5) * (lot - depth) * 0.8,
        width,
        depth,
        height,
        seed: random(),
        glass,
      });
    }
  }
  return towers;
}

/**
 * How the city's windows are lit (24 Dec 2026, Rick's brief for the ground floor). Until then each window was drawn by
 * itself — lit or not, as bright as it pleased, one in four with a blind half down — and from the plaza every tower was the
 * same noise. But people sit in offices: two to five windows side by side are lit as one, by one of three lamps, and more
 * than half of the floors have gone home. All of it together gives the light it gave before.
 *
 * One set of numbers, for the shader that draws the windows (CityDistrict.ts) and for `windowLight`, which counts them.
 */
export const WINDOWS = {
  /** Floor to floor, and from one window to the next: the ordinary city has masonry between them, glass towers hardly any. */
  storey: 3.7,
  bay: { plain: 2.9, glass: 1.55 },
  /** How busy a tower is, from the quietest to the busiest, and what being an ordinary one or a glass one does to it. */
  busy: { least: 0.05, most: 0.3, plain: 0.85, glass: 1.2 },
  /** The share of its floors that is dark from end to end: the busier, the fewer. */
  dark: { most: 0.66, less: 0.95 },
  /** The share at work from end to end, for how busy it is; and of the offices of such a floor, how many are lit. */
  work: { share: 0.42, lit: 0.88 },
  /** Of the offices of any other floor, how many are lit: the busier, the more. */
  open: { least: 0.28, more: 0.75 },
  /** The windows there are to an office, a dark one after it included: these, or one or two more, by the glass tower. */
  office: { least: 4, kinds: 3 },
  /** The brightest lamp. The second is half of it and the third a quarter: where in the draw each of them begins. */
  lamp: 0.52,
  half: 0.46,
  quarter: 0.8,
  /** How often the window at one end of an office is a lamp down from the others. */
  odd: 0.7,
  /** Desks, sills, whatever stands before the lower third of a window. */
  sill: { height: 0.36, light: 0.62 },
  /** The ground floor is a lobby, and it is lit from end to end. */
  lobby: 0.72,
} as const;

const fract = (value: number) => value - Math.floor(value);

/** The shader's own lots (CityDistrict.ts): one drawn with two numbers. */
function draw(a: number, b: number): number {
  let [x, y, z] = [fract(a * 0.1031), fract(b * 0.1031), fract(a * 0.1031)];
  const mixed = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  [x, y, z] = [x + mixed, y + mixed, z + mixed];
  return fract((x + y) * z);
}

/** And three, for the price of one. */
function draws(a: number, b: number): readonly [number, number, number] {
  let [x, y, z] = [fract(a * 0.1031), fract(b * 0.103), fract(a * 0.0973)];
  const mixed = x * (y + 33.33) + y * (x + 33.33) + z * (z + 33.33);
  [x, y, z] = [x + mixed, y + mixed, z + mixed];
  return [fract((x + y) * z), fract((x + z) * y), fract((y + z) * x)];
}

/** What a tower's people do at night: in a floor's draw, where its dark floors end and where those at work begin; how many offices are lit on the others; and the windows there are to an office. */
export function habitsOf({ seed, glass }: Pick<Tower, "seed" | "glass">): { readonly dark: number; readonly work: number; readonly open: number; readonly office: number } {
  const { busy, dark, work, open, office } = WINDOWS;
  const people = (busy.least + (busy.most - busy.least) * draw(seed * 13.1, 7)) * (glass ? busy.glass : busy.plain);
  return {
    dark: dark.most - dark.less * people,
    work: 1 - work.share * people,
    open: open.least + open.more * people,
    office: office.least + (glass ? Math.floor(office.kinds * fract(seed * 41.3)) : 0),
  };
}

/** The four walls of a tower, by the number the shader tells them apart with. */
export const WALLS = { west: 1, south: 2, east: 5, north: 6 } as const;

/**
 * How bright a window over the ground floor is: 0, or one of the few lights there are. The shader works out the same, the
 * same way; this is for whoever has to count them. (The three windows of a wall that keep their own hours are not in it.)
 */
export function windowLight(tower: Pick<Tower, "seed" | "glass">, wall: number, storey: number, bay: number): number {
  const { work, lamp, half, quarter, odd } = WINDOWS;
  const habits = habitsOf(tower);
  const floor = draws(storey, tower.seed * 91.7 + wall);
  const working = floor[0] >= habits.work;
  const lit = floor[0] < habits.dark ? 0 : working ? work.lit : habits.open;
  const along = bay + Math.floor(floor[1] * habits.office);
  const office = Math.floor((along + 0.5) / habits.office);
  const at = along - office * habits.office;
  const own = draws(office + tower.seed * 57, storey + wall * 13.7);
  const run = working ? habits.office - 1 : 2 + Math.floor(own[1] * (habits.office - 2));
  const first = Math.floor(fract(own[1] * 8) * (habits.office - run));
  const last = first + run - 1;
  if (own[0] < 1 - lit || at < first || at > last) return 0;
  const down = at === (fract(own[2] * 8) < 0.5 ? first : last) && fract(own[2] * 16) < odd;
  return lamp * (own[2] < half ? 1 : own[2] < quarter ? 0.5 : 0.25) * (down ? 0.5 : 1);
}
