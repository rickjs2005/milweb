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

function mulberry32(seed: number): () => number {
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
