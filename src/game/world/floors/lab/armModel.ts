import { ARM_BUILT as ARM, ARM_SIZE } from "./armPoses";
import { at, band, box, chamfered, link, rod, type Kit, type Strung } from "./hardware";
import { ARMS } from "./plan";
import { TONE } from "./shading";

/**
 * What an arm is made of (the brief's close-up, picture 05): a wide base of dark steel with a
 * flange, bolts in pairs and slits of amber light; a turntable and a yoke in satin ivory; two
 * tapered fairings with a safety stripe let into each side, turning on round joints of graphite;
 * a ribbed wrist; two fingers. Black hoses run up its back with slack over the shoulder and the
 * elbow, held at points of the parts they join; a piston each side of the shoulder runs between
 * a lug on the turntable and a lug on the main segment.
 *
 * Each rigid part is built in its own frame — its joint at the origin, the part reaching along
 * +x, the arm's upright plane being x–y — and tagged with its number; the shader puts each in
 * place with that part's matrix (lab/Arms.ts), so the whole arm is one draw.
 */
export const PART = { base: 0, turret: 1, upper: 2, fore: 3, hand: 4, fingerUp: 5, fingerDown: 6 } as const;
export const PARTS = 7;

/** Where the hoses and pistons are held, in their part's frame: kept here so that the tests can measure the pistons' travel. */
export const PISTON = {
  /** The lug on the turntable and the one on the main segment (x, y in each part's frame), and how far out to each side. */
  turret: [0.42, 0.2] as const,
  upper: [1.3, -0.2] as const,
  out: 0.64,
  /** The barrel, measured from the turntable's lug, and the rod, measured back from the main segment's. */
  barrel: 1.15,
  rod: 1.2,
} as const;

const HOSES = [-0.11, 0, 0.11] as const;
/** The flange on the floor, at the size the arm is modelled at (the plan has it as it stands in the hall). */
const FOOT = ARMS.foot / ARM_SIZE;

/**
 * Adds one arm's rigid parts to `kit` and what hangs between them to `strung`; `first` is the
 * number of its base among all the parts drawn together. `fine` adds only the small things
 * (bolts, clamps, plates), so that they can come last in the geometry and be left undrawn.
 */
export function buildArm(kit: Kit, strung: Strung | null, first: number, fine: boolean): void {
  const p = (part: number) => first + part;
  const { ivory, graphite, darkSteel, steel, orange, amber, rubber } = TONE;
  const mirror = [-1, 1] as const;

  if (fine) {
    // The base: bolts in pairs round the flange, and dashes of the safety colour on its lip.
    for (let group = 0; group < 8; group += 1) {
      for (const offset of [-0.07, 0.07]) {
        const a = (group / 8) * Math.PI * 2 + offset;
        kit.add(rod(0.03, 0.05, "y", 6), steel, { part: p(PART.base), place: at(Math.cos(a) * 0.91, 0.105, Math.sin(a) * 0.91) });
      }
    }
    for (let dash = 0; dash < 5; dash += 1) {
      const a = Math.PI + (dash - 2) * 0.085;
      kit.add(box(0.05, 0.012, 0.05), orange, { part: p(PART.base), place: at(Math.cos(a) * 0.8, 0.146, Math.sin(a) * 0.8, 0, -a, 0) });
    }
    // The joints' bolts: a ring of eight on each face of the shoulder and of the elbow.
    for (const side of mirror) {
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        kit.add(rod(0.022, 0.03, "z", 6), steel, {
          part: p(PART.turret),
          place: at(ARM.shoulder.forward + Math.cos(a) * 0.27, ARM.shoulder.up + Math.sin(a) * 0.27, side * 0.525),
        });
        kit.add(rod(0.02, 0.03, "z", 6), steel, { part: p(PART.upper), place: at(ARM.upper + Math.cos(a) * 0.235, Math.sin(a) * 0.235, side * 0.305) });
      }
      // A plate with the unit's markings on each side of both fairings.
      kit.add(box(0.24, 0.12, 0.01), graphite, { part: p(PART.upper), place: at(0.72, -0.14, side * 0.234) });
      kit.add(box(0.16, 0.08, 0.01), graphite, { part: p(PART.fore), place: at(0.5, -0.08, side * 0.183) });
    }
    // The clamps that hold the hoses to the fairings.
    for (const x of [1.05, 2.25]) {
      kit.add(chamfered(0.07, 0.13, 0.36, 0.015), steel, { part: p(PART.upper), place: at(x, 0.47, 0) });
      kit.add(box(0.05, 0.12, 0.26), graphite, { part: p(PART.upper), place: at(x, 0.4, 0) });
    }
    for (const x of [0.62, 1.3]) kit.add(chamfered(0.06, 0.11, 0.32, 0.014), steel, { part: p(PART.fore), place: at(x, 0.3, 0) });
    return;
  }

  // ── The base: fixed to the floor ─────────────────────────────────────────────────────────────
  kit.add(rod(FOOT, 0.09, "y", 44), darkSteel, { part: p(PART.base), place: at(0, 0.045, 0) });
  kit.add(rod(FOOT, 0.05, "y", 44, 0.9), darkSteel, { part: p(PART.base), place: at(0, 0.115, 0) });
  kit.add(rod(0.88, 0.26, "y", 44, 0.7), darkSteel, { part: p(PART.base), place: at(0, 0.27, 0) });
  kit.add(rod(0.66, 0.12, "y", 40), graphite, { part: p(PART.base), place: at(0, 0.46, 0) });
  // Four slits of amber light round it.
  for (let i = 0; i < 4; i += 1) {
    kit.add(band(0.782, 0.035, 8, Math.PI / 4 + (i * Math.PI) / 2 - 0.26, 0.52, 0.758), amber, { part: p(PART.base), place: at(0, 0.3, 0) });
  }
  // A grille of slats low on its back.
  for (let slat = 0; slat < 5; slat += 1) {
    const a = Math.PI + 0.62 + (slat - 2) * 0.07;
    kit.add(box(0.025, 0.11, 0.035), graphite, { part: p(PART.base), place: at(Math.cos(a) * 0.815, 0.25, Math.sin(a) * 0.815, 0, -a, 0) });
  }

  // ── The turntable and its yoke ───────────────────────────────────────────────────────────────
  const sx = ARM.shoulder.forward;
  const sy = ARM.shoulder.up;
  kit.add(rod(0.62, 0.05, "y", 40), graphite, { part: p(PART.turret), place: at(0, 0.025, 0) });
  kit.add(rod(0.6, 0.32, "y", 40), ivory, { part: p(PART.turret), place: at(0, 0.21, 0) });
  kit.add(rod(0.6, 0.06, "y", 40, 0.53), ivory, { part: p(PART.turret), place: at(0, 0.4, 0) });
  kit.add(band(0.606, 0.03, 10, Math.PI / 2 - 0.4, 0.8), amber, { part: p(PART.turret), place: at(0, 0.2, 0) });
  kit.add(band(0.606, 0.03, 10, -Math.PI / 2 - 0.4, 0.8), amber, { part: p(PART.turret), place: at(0, 0.2, 0) });
  for (const side of mirror) {
    // A cheek each side of the shoulder, round at the joint, running down into the drum.
    kit.add(link(0.36, 0.3, 0.66, 0.13, 0.025), ivory, { part: p(PART.turret), place: at(sx, sy, side * 0.36, 0, 0, -1.78) });
    kit.add(rod(0.32, 0.1, "z", 30), graphite, { part: p(PART.turret), place: at(sx, sy, side * 0.47) });
    kit.add(rod(0.19, 0.04, "z", 22), darkSteel, { part: p(PART.turret), place: at(sx, sy, side * 0.535) });
    // The lug the piston's barrel turns on.
    kit.add(chamfered(0.22, 0.18, 0.36, 0.025), graphite, { part: p(PART.turret), place: at(PISTON.turret[0], PISTON.turret[1], side * 0.56) });
    kit.add(rod(0.07, 0.2, "z", 14), steel, { part: p(PART.turret), place: at(PISTON.turret[0], PISTON.turret[1], side * PISTON.out) });
  }
  // The drive at its back, and the three sockets the hoses leave from.
  kit.add(chamfered(0.46, 0.44, 0.5, 0.04), graphite, { part: p(PART.turret), place: at(-0.36, 0.63, 0) });
  kit.add(chamfered(0.2, 0.3, 0.42, 0.03), ivory, { part: p(PART.turret), place: at(-0.1, 0.6, 0) });
  for (const z of HOSES) kit.add(rod(0.068, 0.14, "x", 12), steel, { part: p(PART.turret), place: at(-0.62, 0.52, z * 1.2) });

  // ── The main segment: shoulder to elbow ──────────────────────────────────────────────────────
  kit.add(link(0.42, 0.33, ARM.upper, 0.46, 0.035), ivory, { part: p(PART.upper) });
  kit.add(rod(0.3, 0.585, "z", 30), graphite, { part: p(PART.upper) });
  kit.add(rod(0.305, 0.6, "z", 30), graphite, { part: p(PART.upper), place: at(ARM.upper, 0, 0) });
  kit.add(rod(0.17, 0.66, "z", 22), darkSteel, { part: p(PART.upper), place: at(ARM.upper, 0, 0) });
  for (const side of mirror) {
    // The safety stripe, let into a dark channel.
    kit.add(box(1.56, 0.12, 0.008), graphite, { part: p(PART.upper), place: at(1.42, 0.1, side * 0.231) });
    kit.add(box(1.48, 0.07, 0.012), orange, { part: p(PART.upper), place: at(1.42, 0.1, side * 0.234) });
    // The lug the piston's rod is pinned to.
    kit.add(chamfered(0.2, 0.18, 0.5, 0.025), graphite, { part: p(PART.upper), place: at(PISTON.upper[0], PISTON.upper[1], side * 0.45) });
    kit.add(rod(0.06, 0.2, "z", 14), steel, { part: p(PART.upper), place: at(PISTON.upper[0], PISTON.upper[1], side * PISTON.out) });
  }
  // Seams across the fairing, near each joint.
  for (const x of [0.52, 2.42]) kit.add(box(0.016, 0.6, 0.468), graphite, { part: p(PART.upper), place: at(x, 0, 0) });
  // The hoses along its back.
  for (const z of HOSES) kit.add(rod(0.05, 1.7, "x", 8), rubber, { part: p(PART.upper), place: at(1.65, 0.47, z), ridge: (x) => x * 16 });

  // ── The forearm: elbow to wrist ──────────────────────────────────────────────────────────────
  const fairing = ARM.fore - 0.44;
  kit.add(link(0.3, 0.2, fairing, 0.36, 0.03), ivory, { part: p(PART.fore) });
  for (const side of mirror) {
    kit.add(box(0.96, 0.1, 0.008), graphite, { part: p(PART.fore), place: at(0.9, 0.05, side * 0.181) });
    kit.add(box(0.9, 0.055, 0.012), orange, { part: p(PART.fore), place: at(0.9, 0.05, side * 0.184) });
    kit.add(box(0.11, 0.022, 0.02), amber, { part: p(PART.fore), place: at(fairing + 0.14, 0, side * 0.202) });
  }
  // The wrist's housing: dark, ribbed in steel, with its lights.
  kit.add(rod(0.2, 0.44, "x", 22), graphite, { part: p(PART.fore), place: at(fairing + 0.22, 0, 0) });
  for (const x of [0.06, 0.22, 0.38]) kit.add(rod(0.214, 0.035, "x", 22), steel, { part: p(PART.fore), place: at(fairing + x, 0, 0) });
  kit.add(box(0.11, 0.02, 0.022), amber, { part: p(PART.fore), place: at(fairing + 0.14, 0.202, 0) });
  for (const z of HOSES) kit.add(rod(0.045, 1.0, "x", 8), rubber, { part: p(PART.fore), place: at(0.95, 0.3, z * 0.9), ridge: (x) => x * 16 });

  // ── The hand and its two fingers ─────────────────────────────────────────────────────────────
  kit.add(rod(0.19, 0.34, "z", 24), graphite, { part: p(PART.hand) });
  kit.add(rod(0.11, 0.38, "z", 18), darkSteel, { part: p(PART.hand) });
  kit.add(chamfered(0.3, 0.24, 0.26, 0.03), ivory, { part: p(PART.hand), place: at(0.2, 0, 0) });
  kit.add(chamfered(0.12, 0.34, 0.22, 0.02), graphite, { part: p(PART.hand), place: at(ARM.knuckle.along - 0.02, 0, 0) });
  kit.add(box(0.06, 0.018, 0.02), amber, { part: p(PART.hand), place: at(0.2, 0.125, 0) });
  for (const side of mirror) kit.add(rod(0.034, 0.09, "x", 10), steel, { part: p(PART.hand), place: at(0.1, 0.15, side * 0.07) });
  for (const [part, up] of [[PART.fingerUp, 1], [PART.fingerDown, -1]] as const) {
    kit.add(rod(0.05, 0.16, "z", 14), darkSteel, { part: p(part) });
    kit.add(chamfered(0.17, 0.075, 0.13, 0.015), steel, { part: p(part), place: at(0.085, up * 0.012, 0) });
    kit.add(link(0.042, 0.026, 0.3, 0.1, 0.01), steel, { part: p(part), place: at(0.12, up * 0.02, 0) });
    kit.add(box(0.1, 0.016, 0.105), graphite, { part: p(part), place: at(0.37, -up * 0.012, 0) });
  }

  if (!strung) return;
  // ── What hangs between the parts ─────────────────────────────────────────────────────────────
  for (const z of HOSES) {
    // From the sockets at the turntable's back, up behind the shoulder, to the run on the main segment.
    strung.hose({ part: p(PART.turret), at: [-0.69, 0.52, z * 1.2] }, [-0.7, 0.55, 0], { part: p(PART.upper), at: [0.8, 0.47, z] }, [-0.8, 0.55, 0], 0.05, rubber, 0, 16);
    // Over the elbow, from one run to the other.
    strung.hose({ part: p(PART.upper), at: [2.5, 0.47, z] }, [0.7, 0.32, 0], { part: p(PART.fore), at: [0.45, 0.3, z * 0.9] }, [-0.62, 0.5, 0], 0.046, rubber, 0, 14);
  }
  for (const side of mirror) {
    // Two thin lines from the forearm to the hand.
    strung.hose({ part: p(PART.fore), at: [1.45, 0.3, side * 0.07] }, [0.4, 0.14, 0], { part: p(PART.hand), at: [0.1, 0.19, side * 0.07] }, [-0.28, 0.22, 0], 0.026, rubber, 0, 10, 6);
    // A piston each side of the shoulder: its barrel on the turntable's lug, its rod on the main segment's.
    const low = { part: p(PART.turret), at: [PISTON.turret[0], PISTON.turret[1], side * PISTON.out] as const };
    const high = { part: p(PART.upper), at: [PISTON.upper[0], PISTON.upper[1], side * PISTON.out] as const };
    strung.rod(low, high, 0.02, PISTON.barrel, 0.075, graphite);
    strung.rod(low, high, PISTON.barrel - 0.05, PISTON.barrel, 0.086, steel);
    strung.rod(low, high, 0.02, PISTON.rod, 0.032, steel, true);
  }
}
