import type { FilmSection } from "@/data/portfolio";
import { NETWORKS, type NetworkId } from "@/data/social";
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
  /** Turned on its side: the floor's screen, wide instead of upright (the media floor's Content Wall shows films in the shape they were made in). */
  readonly wide?: boolean;
}

/** Furniture: something a body walks round. */
export interface FloorBlock {
  readonly id: string;
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly height: number;
  /** A row of a cinema's seats (the media floor): how many, facing the big screen. */
  readonly seats?: number;
  /** Only what a body walks round: what is seen of it is built elsewhere in the Blender build (the studio's desk). */
  readonly built?: boolean;
}

/**
 * The cinema of the media floor: where the visitor's character sits to watch (where it stands in
 * front of its seat, the way it then faces — 0 is +z — and how the seat fits it), where the
 * camera sits meanwhile (heights above the floor of the room), and where one asks to sit down.
 */
export interface FloorCinema {
  readonly seat: { readonly x: number; readonly z: number };
  readonly heading: number;
  readonly fit: { readonly seat: number; readonly back: number };
  readonly camera: { readonly position: Vec3; readonly target: Vec3; readonly fov: number };
  /** Where the camera sits instead on a picture taller than it is wide (a phone held upright): the bar of whoever watches takes its lower half. */
  readonly upright: { readonly position: Vec3; readonly target: Vec3; readonly fov: number };
  readonly stand: { readonly x: number; readonly z: number };
  readonly reach: number;
}

/**
 * The media floor as a studio (22 Dec 2026): the measures its Blender build (tools/world/studio.py) and
 * the game share. The strip on the floor, a timeline from the way in (x0) to the foot of the big screen
 * (x1); the editing desk and what stands on it; the archive's field on the left wall; the set behind
 * its glass (its glass at z, its door between two z, the mass that closes the room beyond it up to
 * `fill`) with its stool, camera, softbox and microphone; the board of the skill by the way in.
 */
export interface FloorStudio {
  readonly strip: { readonly x0: number; readonly x1: number; readonly z: number; readonly width: number; readonly lead: number };
  readonly desk: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly height: number; readonly monitor: { readonly z: number } };
  readonly archive: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly line_top: number; readonly line_foot: number };
  readonly set: {
    readonly x0: number;
    readonly x1: number;
    readonly z: number;
    readonly fill: number;
    readonly height: number;
    readonly door: readonly [number, number];
    readonly stool: { readonly x: number; readonly z: number; readonly height: number };
    readonly camera: { readonly x: number; readonly y: number; readonly z: number };
    readonly softbox: { readonly x: number; readonly y: number; readonly z: number };
    readonly mic: { readonly x: number; readonly z: number };
  };
  readonly skill: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };
}

export interface FloorPylon {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly thickness: number;
  readonly height: number;
}

/**
 * The bays of a gallery (the Projects floor), in the order one walks them from the lifts and
 * back: the highlights first, then work by the kind of business it is for, what is left, and
 * last the bay where a visitor asks for a quote.
 */
export const BAY_IDS = ["highlights", "tourism", "shops", "systems", "services", "brands", "more", "quote"] as const;
export type BayId = (typeof BAY_IDS)[number];

/** A rectangle of a wall, or of a fin, that the runtime writes on: where its middle is, and its size. */
export interface WallPatch {
  /** Its middle on the wall's plane, and the way it looks. */
  readonly spot: ExhibitSpot;
  /** Its middle above the floor. */
  readonly centre: number;
  readonly width: number;
  readonly height: number;
}

/** A bay of a gallery: the pieces that hang in it, and where its name is written over its wall. */
export interface FloorBay {
  readonly id: BayId;
  /** `pieces` of the floor's pieces, from the one at `first` of the floor's list (0 is the first). */
  readonly first: number;
  readonly pieces: number;
  /** Which of the floor's pieces hang in it, by their place in its list: those, but for one that has been hung elsewhere (`bays.moved`). */
  readonly works: readonly number[];
  readonly label: WallPatch;
}

/**
 * The bay where a visitor asks for a quote: a sentence on the fin that faces the lifts, what is
 * delivered on the wall behind the counter, and where one stands at the counter to ask.
 */
export interface FloorPitch {
  readonly statement: WallPatch;
  readonly delivers: WallPatch;
  readonly stand: { readonly x: number; readonly z: number };
  readonly reach: number;
}

/**
 * The exhibition of the Projects floor (22 Dec 2026): the stage one work at a time stands on, the bench it
 * is taken apart at, and the archive's board. Metres, heights over the floor; the Blender build reads the same.
 */
export interface FloorShow {
  /** What stands by the fin at the visitor's left as they come out of the lifts, on a stand `side` metres wide: which work it says there is, and where one stands to open it. */
  readonly sight?: { readonly slug: string; readonly x: number; readonly z: number; readonly side: number; readonly height: number; readonly stand: { readonly x: number; readonly z: number }; readonly reach: number };
  readonly panel: { readonly x: number; readonly z: number; readonly width: number; readonly height: number; readonly centre: number };
  readonly plinth: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly height: number; readonly foot: number };
  /** Where one stands before it. */
  readonly stand: { readonly x: number; readonly z: number; readonly reach: number };
  readonly bench: {
    readonly x0: number;
    readonly x1: number;
    readonly z0: number;
    readonly z1: number;
    readonly height: number;
    readonly stand: { readonly x: number; readonly z: number };
    readonly reach: number;
    /** Where whoever keeps it stands, at its end. */
    readonly keeper: { readonly x: number; readonly z: number };
  };
  readonly board: { readonly x: number; readonly z: number; readonly width: number; readonly height: number; readonly centre: number; readonly stand: { readonly x: number; readonly z: number }; readonly reach: number };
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
  /** It turns with whoever sits in it: the runtime draws it, and the bake leaves it out. */
  readonly live?: boolean;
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
  /** Screens on furniture: the box of each (x, height, z), its lit face's plane (`z`, for one that looks along z) and the way it looks. */
  readonly screens: readonly {
    readonly id: string;
    readonly x0: number;
    readonly x1: number;
    readonly y0: number;
    readonly y1: number;
    readonly z0: number;
    readonly z1: number;
    readonly z: number;
    readonly face: WallFace;
  }[];
}

/** A rectangle the runtime paints on a thing: it lies on the plane z, and looks at the room. */
export interface FloorPane {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z: number;
}

/**
 * A token of metal that floats over the office's table of networks and turns there: the logo of
 * one of Rick's networks, held up — so it seems — by the little lamp set into the table under it.
 */
export interface NetworkIcon {
  readonly network: NetworkId;
  /** The middle of the token: on the plan, and above the floor of its room. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The side of the square its logo is drawn in. */
  readonly size: number;
  /** The table's top under it, above the floor, and the side of the lamp set into it there. */
  readonly foot: number;
  readonly lamp: number;
}

/**
 * The console on a floor's desk: light, not things. Three panes stand on the desk between whoever
 * works there and the room — the middle one square to the room, a wing folded towards the worker
 * on each side —, keys are drawn on the desk's top in front of them, and at one end a model
 * turns over its projector.
 */
export interface FloorConsole {
  /** The middle pane: its centre, its size, how wide each wing is and how far it folds (radians). */
  readonly panes: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly width: number;
    readonly height: number;
    readonly wing: number;
    readonly fold: number;
  };
  /** The rectangle of the desk's top the keys are drawn on, and the height of that top. */
  readonly keys: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly y: number };
  /** The model: where its foot is, and how wide it is. */
  readonly model: { readonly x: number; readonly y: number; readonly z: number; readonly size: number };
}

/** Where a trophy stands: the middle of its plinth's top, and the side of the token's square. */
export interface TrophySpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
}

/**
 * The alcove let into a floor's shelving: the opening (from the cabinet under it to the board
 * over it, between two uprights, as deep as the layout says) and the panel of steel at its back.
 */
export interface FloorAlcove {
  readonly opening: FloorBox;
  readonly panel: FloorPane;
}

/**
 * A thing of a room that leads out of the building, to one of Rick's networks: a token over the
 * office's table of networks. What makes it a way out is that it can be pointed at, and that
 * somebody standing by it is told where it leads.
 */
export interface SocialObject {
  readonly network: NetworkId;
  /** The box it turns in, heights above the floor it stands on: pointing at the box is pointing at it. */
  readonly box: FloorBox;
  /** Where one stands to use it, and from how far (on the plan) it is within reach. */
  readonly stand: { readonly x: number; readonly z: number };
  readonly reach: number;
  /** Where else it is within reach from, as near: the far side of the table it floats over. */
  readonly also: readonly { readonly x: number; readonly z: number }[];
}

/** Where somebody sits in a lounge: where they stand in front of their chair, and the way they then face (0 is +z). */
export interface LoungeSeat {
  readonly stand: { readonly x: number; readonly z: number };
  readonly heading: number;
}

/**
 * The lounge of a floor (the office): two armchairs across a small table, where the host sits
 * down with a visitor and answers what is asked before a project.
 */
export interface FloorLounge {
  /** How high the armchairs' seats are, and how far behind the feet the hips come to rest (metres). */
  readonly fit: { readonly seat: number; readonly back: number };
  readonly host: LoungeSeat;
  readonly guest: LoungeSeat;
  /** The way the host walks from his desk to his chair, point by point (his own place and chair not included). */
  readonly walk: readonly { readonly x: number; readonly z: number }[];
  /** Where a visitor asks for the conversation, and from how near. */
  readonly approach: { readonly x: number; readonly z: number; readonly reach: number };
  /** Where the camera sits while it lasts: heights above the floor of the room. */
  readonly camera: { readonly position: Vec3; readonly target: Vec3; readonly fov: number };
}

/**
 * The field of steel a floor's wall of commits is drawn on (the office): where it stands on the
 * back wall, and the measure of the squares — one for every day of a year — that the runtime
 * lays out on it, a column a week.
 */
export interface CommitField {
  readonly pane: FloorPane;
  /** The side of a square, and how far it is from one square's middle to the next. */
  readonly cell: number;
  readonly pitch: number;
  /** The middle of the first row of squares, above the floor. */
  readonly top: number;
}

/**
 * The office's aquarium: a reef tank of glass with no frame, on a stand that is one of the room's
 * blocks (the bake makes the stand; everything over it is the runtime's). How thick the mat
 * under the glass is, how thick the glass, how tall the tank, how far under the glass's top edge
 * the water stands; the light that hangs over it (how far over the glass, how long, wide and
 * thick); where one stands to look into it, from how near; and where the camera then goes — this
 * far out from the glass, this high over the floor, with this field of view.
 */
export interface FloorAquarium {
  /** The block the tank stands on: its footprint is the tank's. */
  readonly stand: FloorBlock;
  readonly mat: number;
  readonly glass: number;
  readonly height: number;
  readonly freeboard: number;
  readonly light: { readonly rise: number; readonly length: number; readonly width: number; readonly thickness: number };
  readonly watch: { readonly x: number; readonly z: number };
  readonly reach: number;
  readonly view: { readonly distance: number; readonly height: number; readonly fov: number };
}

/** How much wider than the token itself the box is that one points at: a small thing, seen from across a room. */
const PICK_MARGIN = 0.05;

/**
 * The core of a floor (the Lab): the map in light of what the building's pieces were made with,
 * over a plinth. Its middle on the plan and above the floor, its radius, how high the plinth is,
 * and where one stands to ask about it, and from how near. A core that is `hung` (the Research
 * Lab's Experimental Core) hangs from the ceiling over a low dais rather than standing over a table.
 */
export interface FloorCore {
  readonly x: number;
  readonly z: number;
  readonly centre: number;
  readonly radius: number;
  readonly plinth: number;
  readonly hung?: boolean;
  readonly stand: { readonly x: number; readonly z: number };
  readonly reach: number;
}

/**
 * The stations of a floor, in the order one meets them from the lifts: the Research Lab's four,
 * then the Media Studio's two on its south wall (the Central Audiovisual, whose id is still
 * "creator", and Editing Technology).
 */
export const STATION_IDS = ["development", "intelligence", "creative", "systems", "creator", "technology"] as const;
export type StationId = (typeof STATION_IDS)[number];

/** A category of the room's films (data/categories.ts): the archive on the media floor's wall has one stretch for each. */
export type CategoryId = FilmSection;

/** How deep a station's fins stand out of their wall (the Blender build's STATION_FIN). */
export const STATION_FIN = 0.45;
/** Where on a station's panel its name is written: over its screens, under its header. */
export const STATION_LABEL = { centre: 3.62, height: 0.46, inset: 0.4 } as const;
/** Where one stands at a station: this far out from its wall, and from how near its middle it lights up. */
export const STATION_STAND = { out: 3.2, reach: 2.9 } as const;

/**
 * A station of the research lab: a stretch of a wall between two fins of steel, the panel its
 * screens are set into, its desk and monitors. Its pieces are the floor's screens on that stretch
 * (`first` of the floor's list, `pieces` of them); its monitors, the screens on furniture in it.
 * Whoever comes within `reach` of its middle in front of it is at it: the station lights up.
 */
export interface FloorStation {
  readonly id: StationId;
  /** Its number, from 1, in the order one meets the stations. */
  readonly number: number;
  readonly face: WallFace;
  /** The wall's plane, and the span between its fins. */
  readonly z: number;
  readonly x0: number;
  readonly x1: number;
  readonly first: number;
  readonly pieces: number;
  /** Where its name is written: on its panel, over its screens. */
  readonly label: WallPatch;
  /** Where one stands at it: the middle of its desk's front, a stride out. */
  readonly stand: { readonly x: number; readonly z: number };
  readonly reach: number;
}

/**
 * A server rack (the Lab): a tall cabinet against a wall, its door to the room. A row of them is
 * laid out from one end (`racks` in floors.json): how many, how wide each, how deep, how tall.
 * The cabinet is the bake's; the lights of the machines in it are the runtime's.
 */
export interface FloorRack {
  readonly id: string;
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly height: number;
  /** The way its door looks: into the room. */
  readonly face: WallFace;
}

/** A floor's screens: the size of the picture, of the dark panel it sits on, and where on the wall. */
export interface ScreenSpec {
  readonly width: number;
  readonly height: number;
  /** The middle of the screen above the floor. */
  readonly centre: number;
  readonly panelWidth: number;
  readonly panelHeight: number;
  /** How far the panel stands off the wall. */
  readonly proud: number;
  /** How far from the wall the line of light in the ceiling is that washes it. */
  readonly wash: number;
}

/** The screen at a spot of a floor: the floor's own, or — a spot that is `wide` — the same turned on its side. */
export function screenAt(screen: ScreenSpec, spot: ExhibitSpot): ScreenSpec {
  if (!spot.wide) return screen;
  return { ...screen, width: screen.height, height: screen.width, panelWidth: screen.panelHeight, panelHeight: screen.panelWidth };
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
  /**
   * The Lab as a cavern (18 Dec 2026): its room is not the baked box but a hall in the rock, built
   * at run time from game/world/floors/lab/plan.ts — which also says what stops a body in it.
   */
  readonly cavern: boolean;
  /**
   * The sketch room as an atelier (20 Dec 2026, "O Ateliê do Impossível"): its room is not the baked
   * box either but an atelier of double height built at run time from game/world/floors/atelier/plan.ts.
   */
  readonly atelier: boolean;
  /** The size of this floor's screens: the building's, unless the floor has its own. */
  readonly screen: ScreenSpec;
  readonly exhibits: readonly ExhibitSpot[];
  readonly blocks: readonly FloorBlock[];
  readonly pylons: readonly FloorPylon[];
  /** Furniture that is a box and nothing else (the chair behind the desk): a body walks round it. */
  readonly boxes: readonly FloorBox[];
  /** Server racks against a wall (the Lab): empty elsewhere. */
  readonly racks: readonly FloorRack[];
  /** Lines of light set into the floor (the lab), each running along x at its z. */
  readonly lines: readonly { readonly z: number; readonly x0: number; readonly x1: number }[];
  readonly mural: WallField | null;
  readonly bigScreen: WallField | null;
  /** Where the person who receives you stands (the office). */
  readonly host: { readonly x: number; readonly z: number } | null;
  /**
   * Where the floor's guide stands, and which way it faces (a heading: 0 is +z): who keeps a floor
   * nobody receives on (game/world/floors/Guide.ts; data/characters.ts, GUIDES), or null.
   */
  readonly guide: { readonly x: number; readonly z: number; readonly heading: number; /** Where a visitor sent to them is stood, for one who sits at a desk: in front of them is the desk. */ readonly stand: { readonly x: number; readonly z: number } | null } | null;
  /** Sofas, chairs, lamps, shelving, a raft, planters: empty on a floor that has none. */
  readonly furniture: FloorFurniture;
  /** The tokens that float over the table of networks, one for each of Rick's (the office): empty elsewhere. */
  readonly icons: readonly NetworkIcon[];
  /** The console of light on the desk (the office), or null. */
  readonly console: FloorConsole | null;
  /** The lounge where the host sits down with a visitor (the office), or null. */
  readonly lounge: FloorLounge | null;
  /** Those tokens as what leads out of the building: what can be pointed at, and from where used. */
  readonly social: readonly SocialObject[];
  /** The alcove in the shelving (the office), or null. */
  readonly alcove: FloorAlcove | null;
  /** Where the trophies stand in it, from the west. */
  readonly trophies: readonly TrophySpot[];
  /** The field of steel the wall of commits is drawn on (the office), or null. */
  readonly commits: CommitField | null;
  /** The reef tank on its stand (the office), or null. */
  readonly aquarium: FloorAquarium | null;
  /** The bays of a gallery (the Projects floor), in the order one walks them: empty elsewhere. */
  readonly bays: readonly FloorBay[];
  /** The bay where a quote is asked for (the Projects floor), or null. */
  readonly pitch: FloorPitch | null;
  /** The stage, the bench and the archive's board (the Projects floor), or null. */
  readonly show: FloorShow | null;
  /** The core of technologies (the Lab), or null. */
  readonly core: FloorCore | null;
  /** The stations of a research lab (the Lab): empty elsewhere. */
  readonly stations: readonly FloorStation[];
  /** Where one sits to watch the big screen (the media floor), or null. */
  readonly cinema: FloorCinema | null;
  /** The floor as a studio (the media floor), or null. */
  readonly studio: FloorStudio | null;
  /**
   * Whether the floor of the room mirrors what stands on it (a second drawing of the room, on
   * the qualities that have one). Two rooms do: the one with the big screen, and the one with
   * the city in its window. In a gallery a mirror would double every screen, caption and line.
   */
  readonly mirror: boolean;
}

interface RawPatch {
  x: number;
  z: number;
  face: string;
  width: number;
  height: number;
  centre: number;
}

interface RawFloor {
  id: string;
  level: number;
  ceiling: number;
  walls: string;
  window?: boolean;
  screen?: Partial<ScreenSpec>;
  exhibits: { x: number; z: number; face: string; wide?: boolean }[];
  blocks: FloorBlock[];
  pylons?: FloorPylon[];
  boxes?: FloorBox[];
  racks?: { x0: number; count: number; width: number; z0: number; z1: number; height: number; face: string };
  floorLines?: { z: number; x0: number; x1: number }[];
  mural?: WallField;
  bigScreen?: WallField;
  studio?: FloorStudio;
  show?: FloorShow;
  cinema?: {
    seat: { x: number; z: number };
    facing: number;
    fit: { seat: number; back: number };
    camera: { position: number[]; target: number[]; fov: number };
    upright?: { position: number[]; target: number[]; fov: number };
    stand: { x: number; z: number };
    reach: number;
  };
  host?: { x: number; z: number };
  guide?: { x: number; z: number; looks: { x: number; z: number }; stand?: { x: number; z: number } };
  mirror?: boolean;
  sofa?: FloorFurniture["sofa"];
  sofas?: { id: string; x0: number; x1: number; z0: number; z1: number; back: string }[];
  chair?: FloorFurniture["chair"];
  chairs?: { id: string; x: number; z: number; facing: string; live?: boolean }[];
  lamp?: FloorFurniture["lamp"];
  lamps?: { id: string; x: number; z: number }[];
  shelving?: NonNullable<FloorFurniture["shelving"]> & {
    base: number;
    bays: number;
    tiers: number;
    upright: number;
    shelf: number;
    alcove?: { bay: number; bays: number; row: number; rows: number; depth: number };
  };
  commits?: { x: number; centre: number; width: number; height: number; proud: number; cell: number; pitch: number; top: number };
  lounge?: {
    seat: number;
    back: number;
    host: { chair: string; stand: { x: number; z: number }; facing: number };
    guest: { chair: string; stand: { x: number; z: number }; facing: number };
    walk: { x: number; z: number }[];
    approach: { x: number; z: number; reach: number };
    camera: { position: number[]; target: number[]; fov: number };
  };
  icons?: {
    count: number;
    table: string;
    spacing: number;
    size: number;
    rise: number;
    base: { size: number };
    stand: number;
    reach: number;
  };
  console?: {
    panes: { x: number; z: number; width: number; height: number; rise: number; wing: number; fold: number };
    keys: { x0: number; x1: number; z0: number; z1: number };
    model: { x: number; z: number; size: number; rise: number };
  };
  trophies?: { count: number; size: number; plinth: { width: number; depth: number; height: number } };
  core?: FloorCore;
  /** The Lab as a cavern of rock over a pit: see game/world/floors/lab/plan.ts. */
  cavern?: boolean;
  /** The sketch room as an atelier: see game/world/floors/atelier/plan.ts. */
  atelier?: boolean;
  aquarium?: Omit<FloorAquarium, "stand"> & { stand: string };
  stations?: { id: string; face: string; x0: number; x1: number }[];
  bays?: {
    label: { centre: number; width: number; height: number };
    list: { id: string; x: number; wall: string; pieces: number }[];
    /** Pieces hung in another bay than their place in the list gives them. */
    moved?: { piece: number; to: string }[];
  };
  pitch?: {
    statement: RawPatch;
    delivers: RawPatch;
    stand: { x: number; z: number };
    reach: number;
  };
  raft?: NonNullable<FloorFurniture["raft"]>;
  planter?: FloorFurniture["planter"];
  planters?: FloorPlanter[];
  props?: { id: string; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; screen?: { face: string } }[];
}

function furnitureOf(floor: RawFloor): FloorFurniture {
  const screens = (floor.props ?? []).flatMap((prop) => {
    if (!prop.screen) return [];
    const face = prop.screen.face as WallFace;
    return [{ id: prop.id, x0: prop.x0, x1: prop.x1, y0: prop.y0, y1: prop.y1, z0: prop.z0, z1: prop.z1, z: face === "+z" ? prop.z1 : prop.z0, face }];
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

/**
 * The alcove in a floor's shelving: the opening it is (between the uprights of the bays it takes,
 * from the cabinet or board under it to the board over it) and the panel at its back. The
 * Blender build cuts the same opening from the same numbers.
 */
function shelvingAlcove(floor: RawFloor, back: number): FloorAlcove | null {
  const shelving = floor.shelving;
  const alcove = shelving?.alcove;
  if (!shelving || !alcove) return null;
  const bay = (shelving.x1 - shelving.x0) / shelving.bays;
  const tier = (shelving.height - shelving.base) / shelving.tiers;
  const x0 = shelving.x0 + alcove.bay * bay + shelving.upright / 2;
  const x1 = shelving.x0 + (alcove.bay + alcove.bays) * bay - shelving.upright / 2;
  const y1 = shelving.height - alcove.row * tier - shelving.shelf;
  const y0 = shelving.height - (alcove.row + alcove.rows) * tier;
  const front = back + shelving.depth;
  const z = front - alcove.depth;
  return { opening: { id: "alcove", x0, x1, y0, y1, z0: z, z1: front }, panel: { x0, x1, y0, y1, z } };
}

/** The plinths in an alcove, from the west: evenly along it, midway into it. */
function trophySpots(floor: RawFloor, alcove: FloorAlcove | null): TrophySpot[] {
  const said = floor.trophies;
  if (!said || !alcove) return [];
  const { opening } = alcove;
  const step = (opening.x1 - opening.x0) / said.count;
  return Array.from({ length: said.count }, (_, index) => ({
    x: opening.x0 + step * (index + 0.5),
    y: opening.y0 + said.plinth.height,
    z: (opening.z0 + opening.z1) / 2,
    size: said.size,
  }));
}

/** The field of steel a floor's wall of commits is drawn on, from what the layout says of it. */
function commitsOf(floor: RawFloor, back: number): CommitField | null {
  const said = floor.commits;
  if (!said) return null;
  const { x, centre, width, height, proud, cell, pitch, top } = said;
  const pane: FloorPane = { x0: x - width / 2, x1: x + width / 2, y0: centre - height / 2, y1: centre + height / 2, z: back + proud };
  return { pane, cell, pitch, top: pane.y1 - top };
}

/** A floor's aquarium, from what the layout says of it: null without one, or without the block it names to stand on. */
function aquariumOf(floor: RawFloor): FloorAquarium | null {
  const said = floor.aquarium;
  if (!said) return null;
  const stand = floor.blocks.find((block) => block.id === said.stand);
  return stand ? { ...said, stand } : null;
}

/** A floor's lounge, from what the layout says of it. */
function loungeOf(floor: RawFloor): FloorLounge | null {
  const said = floor.lounge;
  if (!said) return null;
  const seat = (who: { stand: { x: number; z: number }; facing: number }): LoungeSeat => ({
    stand: who.stand,
    heading: (who.facing * Math.PI) / 180,
  });
  const point = (values: number[]): Vec3 => [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0];
  return {
    fit: { seat: said.seat, back: said.back },
    host: seat(said.host),
    guest: seat(said.guest),
    walk: said.walk,
    approach: said.approach,
    camera: { position: point(said.camera.position), target: point(said.camera.target), fov: said.camera.fov },
  };
}

/**
 * A gallery's bays, from what the layout says of them: each holds the next few pieces of the
 * floor's list, and has its name over the long wall it is on, midway along it.
 */
function baysOf(floor: RawFloor, room: { back: number; front: number }): FloorBay[] {
  const said = floor.bays;
  if (!said) return [];
  let first = 0;
  const moved = new Map((said.moved ?? []).map(({ piece, to }) => [piece, to]));
  return said.list.map((bay) => {
    const front = bay.wall === "front";
    const made: FloorBay = {
      id: bay.id as BayId,
      first,
      pieces: bay.pieces,
      works: floor.exhibits.map((_, index) => index).filter((index) => (moved.get(index) ?? (index >= first && index < first + bay.pieces ? bay.id : null)) === bay.id),
      label: { spot: { x: bay.x, z: front ? room.front : room.back, face: front ? "-z" : "+z" }, ...said.label },
    };
    first += bay.pieces;
    return made;
  });
}

/** The bay where a quote is asked for, from what the layout says of it. */
function pitchOf(floor: RawFloor): FloorPitch | null {
  const said = floor.pitch;
  if (!said) return null;
  const patch = ({ x, z, face, width, height, centre }: RawPatch): WallPatch => ({ spot: { x, z, face: face as WallFace }, centre, width, height });
  return { statement: patch(said.statement), delivers: patch(said.delivers), stand: said.stand, reach: said.reach };
}

const deskOf = (floor: RawFloor): FloorBlock | undefined => floor.blocks.find((block) => block.id === "desk");

/** The table a floor's tokens float over, or undefined. */
const tableOf = (floor: RawFloor): FloorBlock | undefined => floor.blocks.find((block) => block.id === floor.icons?.table);

/**
 * The tokens over a floor's table of networks: one for each network, in the order the networks
 * are listed, in a row along the middle of the table, from the left of whoever faces the table
 * from the room. The room is on the table's -z side, so that left is +x. (The Blender build sets
 * a lamp into the table under each, from the same numbers.)
 */
function networkIcons(floor: RawFloor): NetworkIcon[] {
  const said = floor.icons;
  const table = tableOf(floor);
  if (!said || !table) return [];
  const middle = (table.x0 + table.x1) / 2;
  return NETWORKS.slice(0, said.count).map((network, index) => ({
    network,
    x: middle + ((said.count - 1) / 2 - index) * said.spacing,
    y: table.height + said.rise + said.size / 2,
    z: (table.z0 + table.z1) / 2,
    size: said.size,
    foot: table.height,
    lamp: said.base.size,
  }));
}

/** The things of a floor that lead to Rick's networks: its tokens, as what can be pointed at. */
function socialOf(floor: RawFloor, icons: readonly NetworkIcon[]): SocialObject[] {
  const said = floor.icons;
  const table = tableOf(floor);
  if (!said || !table) return [];
  return icons.map((icon) => {
    // A token turns about its own middle: what it sweeps is as wide one way as the other.
    const half = icon.size / 2 + PICK_MARGIN;
    return {
      network: icon.network,
      box: {
        id: `icon-${icon.network}`,
        x0: icon.x - half,
        x1: icon.x + half,
        y0: icon.y - half,
        y1: icon.y + half,
        z0: icon.z - half,
        z1: icon.z + half,
      },
      // In front of the token, on the room's side of its table; and on the window's side too.
      stand: { x: icon.x, z: table.z0 - said.stand },
      reach: said.reach,
      also: [{ x: icon.x, z: table.z1 + said.stand }],
    };
  });
}

/** The console on a floor's desk, from what the layout says of it. */
function consoleOf(floor: RawFloor): FloorConsole | null {
  const said = floor.console;
  const desk = deskOf(floor);
  if (!said || !desk) return null;
  const { panes, keys, model } = said;
  return {
    panes: {
      x: panes.x,
      y: desk.height + panes.rise + panes.height / 2,
      z: panes.z,
      width: panes.width,
      height: panes.height,
      wing: panes.wing,
      fold: (panes.fold * Math.PI) / 180,
    },
    keys: { ...keys, y: desk.height },
    model: { x: model.x, y: desk.height + model.rise, z: model.z, size: model.size },
  };
}

const layout = rawFloors as unknown as {
  base: number;
  spacing: number;
  room: { west: number; east: number; back: number; front: number };
  screen: ScreenSpec;
  floors: RawFloor[];
};

export const ROOM = layout.room;
export const SCREEN = layout.screen;

export const FLOORS: readonly FloorSpec[] = layout.floors.map((floor) => {
  const icons = networkIcons(floor);
  const alcove = shelvingAlcove(floor, layout.room.back);
  return {
    id: floor.id as FloorId,
    level: floor.level,
    y: layout.base + layout.spacing * (floor.level - 1),
    ceiling: floor.ceiling,
    walls: floor.walls === "blackstone" ? "blackstone" : "concrete",
    window: floor.window ?? false,
    cavern: floor.cavern ?? false,
    atelier: floor.atelier ?? false,
    screen: { ...layout.screen, ...floor.screen },
    exhibits: floor.exhibits as ExhibitSpot[],
    blocks: floor.blocks,
    pylons: floor.pylons ?? [],
    boxes: floor.boxes ?? [],
    racks: racksOf(floor),
    lines: floor.floorLines ?? [],
    mural: floor.mural ?? null,
    bigScreen: floor.bigScreen ?? null,
    host: floor.host ?? null,
    guide: floor.guide ? { x: floor.guide.x, z: floor.guide.z, heading: Math.atan2(floor.guide.looks.x - floor.guide.x, floor.guide.looks.z - floor.guide.z), stand: floor.guide.stand ?? null } : null,
    furniture: furnitureOf(floor),
    icons,
    console: consoleOf(floor),
    lounge: loungeOf(floor),
    social: socialOf(floor, icons),
    alcove,
    trophies: trophySpots(floor, alcove),
    commits: commitsOf(floor, layout.room.back),
    aquarium: aquariumOf(floor),
    bays: baysOf(floor, layout.room),
    core: floor.core ?? null,
    stations: stationsOf(floor, layout.room),
    pitch: pitchOf(floor),
    show: floor.show ?? null,
    cinema: cinemaOf(floor),
    studio: floor.studio ?? null,
    mirror: floor.mirror ?? false,
  };
});


/**
 * A floor's stations (the Research Lab), in the layout's order: each a stretch of wall between
 * its fins; its pieces the floor's screens on that stretch of that wall (they follow each other
 * in the floor's list); its name over its screens; where one stands at it, in the middle of the
 * room in front of it.
 */
function stationsOf(floor: RawFloor, room: { back: number; front: number }): FloorStation[] {
  let first = 0;
  return (floor.stations ?? []).map((station, index) => {
    const face = station.face as WallFace;
    // (faceVector is declared further down, after FLOORS is built: worked out here.)
    const nz = face === "+z" ? 1 : face === "-z" ? -1 : 0;
    const z = nz > 0 ? room.back : room.front;
    const on = floor.exhibits.filter((spot) => spot.face === face && spot.x > station.x0 && spot.x < station.x1);
    const from = floor.exhibits.findIndex((spot) => spot === on[0]);
    const middle = (station.x0 + station.x1) / 2;
    const placed = {
      id: station.id as StationId,
      number: index + 1,
      face,
      z,
      x0: station.x0,
      x1: station.x1,
      first: from < 0 ? first : from,
      pieces: on.length,
      label: {
        spot: { x: middle, z, face },
        centre: STATION_LABEL.centre,
        width: station.x1 - station.x0 - 2 * STATION_LABEL.inset,
        height: STATION_LABEL.height,
      },
      stand: { x: middle, z: z + nz * STATION_STAND.out },
      reach: STATION_STAND.reach,
    };
    first = placed.first + placed.pieces;
    return placed;
  });
}

/** A floor's row of server racks, one by one from the end the layout starts it at (the Blender build lays them out the same way). */
function racksOf(floor: RawFloor): FloorRack[] {
  const row = floor.racks;
  if (!row) return [];
  return Array.from({ length: row.count }, (_, index) => ({
    id: `rack-${index + 1}`,
    x0: row.x0 + index * row.width,
    x1: row.x0 + (index + 1) * row.width,
    z0: row.z0,
    z1: row.z1,
    height: row.height,
    face: row.face as WallFace,
  }));
}

/** A floor's cinema, from what the layout says of it. */
function cinemaOf(floor: RawFloor): FloorCinema | null {
  const said = floor.cinema;
  if (!said) return null;
  const point = (values: number[]): Vec3 => [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0];
  const view = (said: { position: number[]; target: number[]; fov: number }) => ({ position: point(said.position), target: point(said.target), fov: said.fov });
  return {
    seat: said.seat,
    heading: (said.facing * Math.PI) / 180,
    fit: said.fit,
    camera: view(said.camera),
    upright: view(said.upright ?? said.camera),
    stand: said.stand,
    reach: said.reach,
  };
}

/** The things of a place that lead to Rick's networks: all of them are in his office. */
export const socialAt = (place: PlaceId): readonly SocialObject[] =>
  place === "ground" ? [] : (FLOORS.find((floor) => floor.id === place)?.social ?? []);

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
