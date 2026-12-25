import raw from "./hq-layout.json";
import { ARCH_LEFT, ARCH_OPENING, ARCH_RIGHT, DEPTH, SLAB, WING, insideOutline } from "./massing";

/**
 * The building's key dimensions (metres; x right, y up, z towards the plaza).
 * The same file drives the Blender build, so geometry and gameplay cannot disagree.
 */
export const HQ = raw;

export type Vec3 = readonly [x: number, y: number, z: number];

/** Where the stairs meet the plaza. */
export const STAIRS_BOTTOM_Z = HQ.podium.frontZ + (HQ.stairs.risers - 1) * HQ.stairs.tread;

/** Centre of the door opening, at terrace level. The automatic doors measure distance from here. */
export const ENTRANCE: Vec3 = [0, HQ.podium.height, HQ.doors.z];

/**
 * The lobby as the reflections know it: one box, with the porch that stands inside it (open to
 * the plaza) cut out, and the point its probe is taken from. A surface inside reflects the
 * lobby; everything else reflects the plaza. Light, sound and reflections change at the same
 * place: the doors, not the glass.
 *
 * The edges are a hair off the walls on purpose. A wall that lay exactly on the box's face
 * would be in and out of it pixel by pixel. The box runs east as far as the back of the lifts'
 * cabins, which are the lobby's while they stand at it.
 */
export const LOBBY_VOLUME = (() => {
  const { podium, portal, reception, lifts } = HQ;
  const slack = 0.05;
  const hair = 0.01;
  return {
    min: [-reception.halfWidth - slack, podium.height - slack, reception.backZ - slack],
    max: [lifts.wallX + lifts.wall + lifts.cabinDepth + slack, reception.ceiling + slack, -hair / 2],
    porchMin: [-portal.halfWidth - hair, podium.height - slack, -portal.depth + hair],
    porchMax: [portal.halfWidth + hair, portal.top + hair, slack],
    probe: [0, podium.height + 4.5, -8.1],
  } as const satisfies Record<string, Vec3>;
})();

/** True for a point of the lobby as the reflections know it. The shaders ask the same, the same way. */
export function inLobbyVolume(point: Vec3): boolean {
  const within = (min: Vec3, max: Vec3) => point.every((value, axis) => value >= min[axis]! && value <= max[axis]!);
  return within(LOBBY_VOLUME.min, LOBBY_VOLUME.max) && !within(LOBBY_VOLUME.porchMin, LOBBY_VOLUME.porchMax);
}

/**
 * Glass, and the frame it sits in, stand in the wall between the lobby and the plaza: neither in
 * nor out. Each face belongs to the side it looks at, so for them the question is asked this far
 * in front of the face (metres). More than the door leaves stand proud of the glazing line (they
 * slide in front of it), and far less than any room is deep.
 */
export const LOBBY_FACE_REACH = 0.12;

/**
 * The floor a sofa of the lobby stands on, its back and all. `along` is the way it runs; its back is on the side of that
 * way that `back` says: past its far edge (1) or before its near one (-1).
 */
export function lobbySofaFootprint(sofa: (typeof HQ.reception.decor.sofas)[number]): { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number } {
  const deep = HQ.reception.decor.sofa.backDepth;
  const { x0, x1, z0, z1, back } = sofa;
  if (sofa.along === "z") return { x0: back < 0 ? x0 - deep : x0, x1: back > 0 ? x1 + deep : x1, z0, z1 };
  return { x0, x1, z0: back < 0 ? z0 - deep : z0, z1: back > 0 ? z1 + deep : z1 };
}

/** Height of a standing visitor's eyes above whatever they stand on. */
export const EYE_HEIGHT = 1.62;

/**
 * True when a point is inside the solid building: one of the three masses, or the fabric behind
 * the glass wall. The vestibule and the lobby are rooms, not mass.
 */
export function insideBuildingMass(point: Vec3): boolean {
  const [x, y, z] = point;
  const { podium, portal, reception } = HQ;
  if (y <= podium.height || z <= podium.backZ) return false;

  // In front of the glass: the two slabs of the arch, the wing's eave and fins, the slab.
  if (z > 0) {
    if (z < DEPTH.archFront && (insideOutline(ARCH_LEFT, x, y) || insideOutline(ARCH_RIGHT, x, y))) return true;
    if (z < DEPTH.wingFront && insideOutline(WING, x, y)) return true;
    return z < DEPTH.slabFront && insideOutline(SLAB, x, y);
  }

  const inVestibule = Math.abs(x) < portal.halfWidth && y < portal.top && z > -portal.depth;
  const inLobby = Math.abs(x) < reception.halfWidth && y < reception.ceiling && z > reception.backZ;
  if (inVestibule || inLobby) return false;
  return insideOutline(WING, x, y) || insideOutline(SLAB, x, y) || insideOutline(ARCH_OPENING, x, y) ||
    insideOutline(ARCH_LEFT, x, y) || insideOutline(ARCH_RIGHT, x, y);
}

/** Height of the walkable ground under (x, z) outside the building: plaza, stairs or terrace. */
export function groundHeight(x: number, z: number): number {
  const { podium, stairs, cheek } = HQ;
  if (z <= podium.frontZ) return Math.abs(x) <= podium.halfWidth ? podium.height : 0;
  const onStairs = Math.abs(x) <= stairs.halfWidth && z < STAIRS_BOTTOM_Z;
  if (onStairs) {
    const step = Math.floor((z - podium.frontZ) / stairs.tread) + 1;
    return Math.max(0, podium.height - step * stairs.rise);
  }
  const onCheek = Math.abs(x) > stairs.halfWidth && Math.abs(x) <= stairs.halfWidth + cheek.width && z < cheek.frontZ;
  return onCheek ? cheek.height : 0;
}
