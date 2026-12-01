import { HQ, type Vec3 } from "./layout";
import rawFloors from "./layout/floors.json";

/**
 * Where a visitor can be: on the ground (plaza, terrace, lobby) or on one of the floors the
 * lifts go to. Every floor is the lobby's footprint again, far above it, with the two lifts
 * where the lobby has them — so a ride changes nothing but the height.
 */
export const FLOOR_IDS = ["projects", "media", "sketches", "lab", "office"] as const;
export type FloorId = (typeof FLOOR_IDS)[number];
export type PlaceId = "ground" | FloorId;

export type WallFace = "+x" | "-x" | "+z" | "-z";

/** A screen on a wall: the centre of the screen on the wall's plane, and the way it looks. */
export interface ExhibitSpot {
  readonly x: number;
  readonly z: number;
  readonly face: WallFace;
}

/** Furniture: something a body walks round. */
export interface FloorBlock {
  readonly id: string;
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly height: number;
}

export interface FloorPylon {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly thickness: number;
  readonly height: number;
}

/** A rectangle on the wall opposite the lifts (x = west): centred on z, `centre` above the floor. */
export interface WallField {
  readonly z: number;
  readonly width: number;
  /**
   * Width of what is written there, when that is narrower than the field (the wash of light
   * keeps the field's width): on a floor with things standing in front of the wall's ends,
   * the words keep to the stretch the lifts' doorways frame.
   */
  readonly text?: number;
  readonly height: number;
  readonly centre: number;
}

/** A plain box of furniture, in the room's own metres: `y0` and `y1` are heights above its floor. */
export interface FloorBox {
  readonly id: string;
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;
}

/** A sofa: its seat, and the side its back is on. */
export interface FloorSofa extends Omit<FloorBlock, "height"> {
  readonly back: WallFace;
}

/** A chair: where it stands and the way whoever sits on it looks. */
export interface FloorChair {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly facing: WallFace;
}

/** A planter with its tree: the block is `size` square, the tree `tree` metres tall. */
export interface FloorPlanter {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly size: number;
  readonly tree: number;
}

/** What a floor is furnished with beyond blocks: a room to sit and talk in (the office). */
export interface FloorFurniture {
  readonly sofa: { readonly seat: number; readonly cushion: number; readonly back: number; readonly backDepth: number };
  readonly sofas: readonly FloorSofa[];
  readonly chair: { readonly width: number; readonly depth: number; readonly back: number; readonly backDepth: number };
  readonly chairs: readonly FloorChair[];
  readonly lamp: { readonly height: number; readonly post: number };
  readonly lamps: readonly { readonly id: string; readonly x: number; readonly z: number }[];
  /** Shelving against the back wall, from x0 to x1, `depth` into the room. */
  readonly shelving: { readonly x0: number; readonly x1: number; readonly depth: number; readonly height: number } | null;
  /** A piece of ceiling hung low: `y` is its underside above the floor. */
  readonly raft: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly y: number; readonly thickness: number } | null;
  readonly planter: { readonly height: number };
  readonly planters: readonly FloorPlanter[];
  /** Lit faces of things on the furniture (a monitor): the runtime puts a picture on each. */
  readonly screens: readonly { readonly id: string; readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z: number; readonly face: WallFace }[];
}

export interface FloorSpec {
  readonly id: FloorId;
  /** The number on the lift's panel: 1 is the first floor above the lobby. */
  readonly level: number;
  /** Height of its floor, in the world. */
  readonly y: number;
  readonly ceiling: number;
  /** What the walls are made of: pale stone, or dark. The words on them are set against it. */
  readonly walls: "concrete" | "blackstone";
  readonly window: boolean;
  readonly exhibits: readonly ExhibitSpot[];
  readonly blocks: readonly FloorBlock[];
  readonly pylons: readonly FloorPylon[];
  /** Furniture that is a box and nothing else (the chair behind the desk): a body walks round it. */
  readonly boxes: readonly FloorBox[];
  /** Lines of light set into the floor (the lab), each running along x at its z. */
  readonly lines: readonly { readonly z: number; readonly x0: number; readonly x1: number }[];
  readonly mural: WallField | null;
  readonly bigScreen: WallField | null;
  /** Where the person who receives you stands (the office). */
  readonly host: { readonly x: number; readonly z: number } | null;
  /** Sofas, chairs, lamps, shelving, a raft, planters: empty on a floor that has none. */
  readonly furniture: FloorFurniture;
  /**
   * Whether the floor of the room mirrors what stands on it (a second drawing of the room, on
   * the qualities that have one). Two rooms do: the one with the big screen, and the one with
   * the city in its window. In a gallery a mirror would double every screen, caption and line.
   */
  readonly mirror: boolean;
}

interface RawFloor {
  id: string;
  level: number;
  ceiling: number;
  walls: string;
  window?: boolean;
  exhibits: { x: number; z: number; face: string }[];
  blocks: FloorBlock[];
  pylons?: FloorPylon[];
  boxes?: FloorBox[];
  floorLines?: { z: number; x0: number; x1: number }[];
  mural?: WallField;
  bigScreen?: WallField;
  host?: { x: number; z: number };
  mirror?: boolean;
  sofa?: FloorFurniture["sofa"];
  sofas?: { id: string; x0: number; x1: number; z0: number; z1: number; back: string }[];
  chair?: FloorFurniture["chair"];
  chairs?: { id: string; x: number; z: number; facing: string }[];
  lamp?: FloorFurniture["lamp"];
  lamps?: { id: string; x: number; z: number }[];
  shelving?: NonNullable<FloorFurniture["shelving"]>;
  raft?: NonNullable<FloorFurniture["raft"]>;
  planter?: FloorFurniture["planter"];
  planters?: FloorPlanter[];
  props?: { id: string; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; screen?: { face: string } }[];
}

function furnitureOf(floor: RawFloor): FloorFurniture {
  const screens = (floor.props ?? []).flatMap((prop) => {
    if (!prop.screen) return [];
    const face = prop.screen.face as WallFace;
    return [{ id: prop.id, x0: prop.x0, x1: prop.x1, y0: prop.y0, y1: prop.y1, z: face === "+z" ? prop.z1 : prop.z0, face }];
  });
  return {
    sofa: floor.sofa ?? { seat: 0, cushion: 0, back: 0, backDepth: 0 },
    sofas: (floor.sofas ?? []) as FloorSofa[],
    chair: floor.chair ?? { width: 0, depth: 0, back: 0, backDepth: 0 },
    chairs: (floor.chairs ?? []) as FloorChair[],
    lamp: floor.lamp ?? { height: 0, post: 0 },
    lamps: floor.lamps ?? [],
    shelving: floor.shelving ?? null,
    raft: floor.raft ?? null,
    planter: floor.planter ?? { height: 0 },
    planters: floor.planters ?? [],
    screens,
  };
}

const layout = rawFloors as unknown as {
  base: number;
  spacing: number;
  room: { west: number; east: number; back: number; front: number };
  screen: { width: number; height: number; centre: number; panelWidth: number; panelHeight: number; proud: number; wash: number };
  floors: RawFloor[];
};

export const ROOM = layout.room;
export const SCREEN = layout.screen;

export const FLOORS: readonly FloorSpec[] = layout.floors.map((floor) => ({
  id: floor.id as FloorId,
  level: floor.level,
  y: layout.base + layout.spacing * (floor.level - 1),
  ceiling: floor.ceiling,
  walls: floor.walls === "blackstone" ? "blackstone" : "concrete",
  window: floor.window ?? false,
  exhibits: floor.exhibits as ExhibitSpot[],
  blocks: floor.blocks,
  pylons: floor.pylons ?? [],
  boxes: floor.boxes ?? [],
  lines: floor.floorLines ?? [],
  mural: floor.mural ?? null,
  bigScreen: floor.bigScreen ?? null,
  host: floor.host ?? null,
  furniture: furnitureOf(floor),
  mirror: floor.mirror ?? false,
}));

/** The footprint of a chair on the floor: its seat and the back behind it. */
export function chairFootprint(chair: FloorChair, size: FloorFurniture["chair"]): { x0: number; x1: number; z0: number; z1: number } {
  const [nx, nz] = faceVector(chair.facing);
  const across = size.width / 2;
  const along = size.depth / 2;
  // Along the way it faces: the seat, and behind the sitter the back.
  const x = nx === 0 ? [chair.x - across, chair.x + across] : [chair.x - along - (nx > 0 ? size.backDepth : 0), chair.x + along + (nx < 0 ? size.backDepth : 0)];
  const z = nz === 0 ? [chair.z - across, chair.z + across] : [chair.z - along - (nz > 0 ? size.backDepth : 0), chair.z + along + (nz < 0 ? size.backDepth : 0)];
  return { x0: x[0]!, x1: x[1]!, z0: z[0]!, z1: z[1]! };
}

/** A sofa with its back: what a body walks round. */
export function sofaFootprint(sofa: FloorSofa, backDepth: number): { x0: number; x1: number; z0: number; z1: number } {
  const [nx, nz] = faceVector(sofa.back);
  return {
    x0: sofa.x0 - (nx < 0 ? backDepth : 0),
    x1: sofa.x1 + (nx > 0 ? backDepth : 0),
    z0: sofa.z0 - (nz < 0 ? backDepth : 0),
    z1: sofa.z1 + (nz > 0 ? backDepth : 0),
  };
}

export const floorById = (id: FloorId): FloorSpec => FLOORS.find((floor) => floor.id === id)!;

export const isFloorId = (value: unknown): value is FloorId => (FLOOR_IDS as readonly unknown[]).includes(value);

/** Every stop of the lifts, from the lobby up. */
export const PLACES: readonly PlaceId[] = ["ground", ...FLOORS.map((floor) => floor.id)];

/** The number a place has on the lift's panel: 0 is the lobby. */
export const levelNumber = (place: PlaceId): number => (place === "ground" ? 0 : floorById(place).level);

/** Height of the floor a body stands on at a place, by the lifts. */
export const floorLevel = (place: PlaceId): number => (place === "ground" ? HQ.podium.height : floorById(place).y);

/** Halfway between the lobby's ceiling and the first floor: above it, a body is on a floor. */
const GROUND_CEILING = layout.base / 2;

/** The place a height belongs to. */
export function placeAt(y: number): PlaceId {
  if (y < GROUND_CEILING) return "ground";
  let nearest = FLOORS[0]!;
  for (const floor of FLOORS) {
    if (Math.abs(y - floor.y) < Math.abs(y - nearest.y)) nearest = floor;
  }
  return nearest.id;
}

/** The direction a character faces when walking out of a lift: 0 is +z, so this is -x. */
export const LIFT_HEADING = -Math.PI / 2;

/** How many cabins the bank has. */
export const CABINS = HQ.lifts.centersZ.length;

/** The middle of a cabin's floor, at a place. */
export function cabinSpot(place: PlaceId, cabin: number): Vec3 {
  const { lifts } = HQ;
  const z = lifts.centersZ[cabin] ?? lifts.centersZ[0]!;
  return [lifts.wallX + lifts.wall + lifts.cabinDepth / 2, floorLevel(place), z];
}

/** The middle of a cabin's doorway, on the room's side of the wall. */
export function doorSpot(place: PlaceId, cabin: number): Vec3 {
  const { lifts } = HQ;
  return [lifts.wallX, floorLevel(place), lifts.centersZ[cabin] ?? lifts.centersZ[0]!];
}

/** The cabin a point of the plan is in, or -1. */
export function cabinAt(x: number, z: number): number {
  const { lifts } = HQ;
  if (x <= lifts.wallX || x >= lifts.wallX + lifts.wall + lifts.cabinDepth) return -1;
  return lifts.centersZ.findIndex((zc) => Math.abs(z - zc) <= lifts.cabinWidth / 2);
}

/** The unit vector a wall face looks along, on the plan. */
export const faceVector = (face: WallFace): readonly [x: number, z: number] =>
  face === "+x" ? [1, 0] : face === "-x" ? [-1, 0] : face === "+z" ? [0, 1] : [0, -1];
