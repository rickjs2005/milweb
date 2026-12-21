import type { GuideFloor, StaffId } from "@/data/characters";
import type { SeatFit } from "@/game/characters/seat";
import { interactablesAt } from "@/game/interaction/interactables";
import { CRYSTALS, GALLERY, GALLERY_SIDE, stationStand } from "@/game/world/floors/lab/plan";
import { floorById } from "@/game/world/places";
import type { PlanPoint } from "./navigation";

/**
 * What the people of a floor do there when nobody needs them (16 Dec 2026): the places where
 * they work, what they do at each, for how long, and who goes to which. Nothing here moves
 * anybody; StaffBrain (brain.ts) reads it.
 *
 * A place is one of three things to do.
 *   receive   the director's own place, by the lifts: receiving whoever comes up
 *   work      at a desk, a table, a counter, a bench — seated where there is a seat behind them
 *   observe   in front of something the floor shows — a screen, the mural, the core — looking at it
 *
 * Nothing is done with a clip the characters' files do not carry (they have a breath, a walk, a
 * run, a wave and a reach of the hand): working is sitting or standing at the thing with the eyes
 * on it and the hand reaching to it now and then; observing is standing in front of it, looking;
 * the seated pose is worked out from the skeleton, as Rick's is (game/characters/seat.ts).
 */
export type SpotActivity = "receive" | "work" | "observe";

export interface StaffSpot {
  readonly id: string;
  /** Where the feet are while there (metres, on the plan). */
  readonly x: number;
  readonly z: number;
  /** The point the body faces there. */
  readonly faces: PlanPoint;
  /** What the eyes are on there: a point, `y` metres over the floor. */
  readonly looks: { readonly x: number; readonly y: number; readonly z: number };
  readonly activity: SpotActivity;
  /** Sat down on what is behind the feet (a desk's chair, a bench): how high it is, how far back. */
  readonly sits?: SeatFit;
  /**
   * Somewhere the place is reached from, and left by: beside a desk's chair, in front of a bench.
   * The last step between it and the place itself goes where a route cannot (between the chair
   * and the desk).
   */
  readonly via?: PlanPoint;
  /** Other ways out of it (the other side of a chair): the one furthest from the visitor is taken. */
  readonly exits?: readonly PlanPoint[];
  /** Where a colleague who comes to somebody at this place stands. */
  readonly meet?: PlanPoint;
  /**
   * The same on the other side of whoever is here, where the way to the place passes them (a
   * stand on a walk, reached from both ends): a colleague stands at the nearer one to where they
   * come from, and so never has to get past the one they came to.
   */
  readonly meetAlso?: PlanPoint;
  /**
   * Where whoever is at this place steps to when a visitor comes for what it stands beside: of
   * these, the one furthest from the visitor.
   */
  readonly asides?: readonly PlanPoint[];
  /** How long a stay there lasts (seconds). */
  readonly dwell: readonly [number, number];
  /** How long between two reaches of the hand there (seconds), or null for none. */
  readonly gestures: readonly [number, number] | null;
  /** Who goes there, and how often, against the floor's other places. */
  readonly who: Readonly<Partial<Record<StaffId, number>>>;
}

export interface FloorRoutine {
  readonly floor: GuideFloor;
  readonly spots: readonly StaffSpot[];
  /** Corners of open ground a route may go by (the places themselves are among them too). */
  readonly waypoints: readonly PlanPoint[];
  /** Where each of the floor's people is when the floor comes: the director at its place by the lifts. */
  readonly homes: Readonly<Partial<Record<StaffId, string>>>;
}

/** A desk's chair: the seat's top, and how far behind the feet the hips come to rest. */
const DESK_SEAT: SeatFit = { seat: 0.5, back: 0.36 };
/** The benches of the Projects floor's nave. */
const BENCH_SEAT: SeatFit = { seat: 0.45, back: 0.45 };

/** The director's own place: the floor's guide spot, by the lifts, from the layout. */
function post(floor: GuideFloor, who: StaffId, meet: PlanPoint): StaffSpot {
  const guide = floorById(floor).guide;
  if (!guide) throw new Error(`The ${floor} floor has no place for its director.`);
  const ahead = { x: guide.x + Math.sin(guide.heading) * 4, z: guide.z + Math.cos(guide.heading) * 4 };
  return {
    id: "post",
    x: guide.x,
    z: guide.z,
    faces: ahead,
    looks: { x: ahead.x, y: 1.5, z: ahead.z },
    activity: "receive",
    meet,
    dwell: [16, 30],
    gestures: null,
    who: { [who]: 3 },
  };
}

function routine(floor: GuideFloor): FloorRoutine {
  switch (floor) {
    case "projects":
      return {
        floor,
        homes: { sofia: "post", caio: "bench" },
        spots: [
          post("projects", "sofia", { x: 9.6, z: -9.45 }),
          // Behind the counter where a quote is asked for, the blotter under her eyes.
          {
            id: "counter",
            x: 11,
            z: -15.7,
            faces: { x: 11, z: -14 },
            looks: { x: 11, y: 0.95, z: -14.58 },
            activity: "work",
            via: { x: 13, z: -15.7 },
            meet: { x: 12.9, z: -16.2 },
            dwell: [16, 28],
            gestures: [5, 9],
            who: { sofia: 3 },
          },
          // A step back from the featured project's station, its screen on the fin.
          {
            id: "featured",
            x: 9.3,
            z: -6.3,
            faces: { x: 7.61, z: -3.6 },
            looks: { x: 7.61, y: 1.45, z: -3.6 },
            activity: "observe",
            meet: { x: 10.2, z: -6.9 },
            dwell: [10, 18],
            gestures: [8, 14],
            who: { sofia: 2, caio: 1 },
          },
          {
            id: "gallery-back",
            x: 4,
            z: -11.3,
            faces: { x: 7.07, z: -13.5 },
            looks: { x: 7.07, y: 1.45, z: -13.5 },
            activity: "observe",
            meet: { x: 3, z: -10.5 },
            dwell: [10, 16],
            gestures: [9, 15],
            who: { sofia: 1, caio: 2 },
          },
          {
            id: "gallery-front",
            x: 3.7,
            z: -5.7,
            faces: { x: 5.3, z: 0 },
            looks: { x: 5.3, y: 1.45, z: 0 },
            activity: "observe",
            meet: { x: 2.7, z: -6.3 },
            dwell: [10, 16],
            gestures: [9, 15],
            who: { caio: 2, sofia: 1 },
          },
          // Caio's place: the east bench of the nave, the tablet on his knees.
          {
            id: "bench",
            x: 3.66,
            z: -7.85,
            faces: { x: 3.66, z: -3 },
            looks: { x: 3.66, y: 0.55, z: -7.35 },
            activity: "work",
            sits: BENCH_SEAT,
            via: { x: 3.66, z: -7.45 },
            meet: { x: 4.9, z: -7.1 },
            dwell: [20, 34],
            gestures: [10, 16],
            who: { caio: 4 },
          },
        ],
        waypoints: [
          { x: 8.6, z: -6.4 },
          { x: 8.6, z: -10.7 },
          { x: 13, z: -12.6 },
          { x: 6.4, z: -6.6 },
          { x: 6.4, z: -10.6 },
          { x: 0, z: -6.6 },
          { x: 0, z: -10.6 },
        ],
      };
    case "media":
      return {
        floor,
        homes: { andre: "post", lara: "desk" },
        spots: [
          post("media", "andre", { x: 9.6, z: -9.45 }),
          // Lara's place: the technology desk, where the editing skill is shown.
          {
            id: "desk",
            x: -4.85,
            z: -0.94,
            faces: { x: -4.85, z: 0 },
            looks: { x: -4.55, y: 1.03, z: -0.42 },
            activity: "work",
            sits: DESK_SEAT,
            via: { x: -3.85, z: -1.25 },
            exits: [{ x: -5.5, z: -1.15 }],
            meet: { x: -3.7, z: -2 },
            asides: [{ x: -3.2, z: -3 }, { x: -7.6, z: -2.6 }],
            dwell: [22, 38],
            gestures: [5, 9],
            who: { lara: 5 },
          },
          {
            id: "categories",
            x: 7.1,
            z: -4.7,
            faces: { x: 7.1, z: 0 },
            looks: { x: 7.1, y: 1.6, z: 0 },
            activity: "observe",
            meet: { x: 8.2, z: -5.3 },
            dwell: [10, 18],
            gestures: [8, 14],
            who: { andre: 3, lara: 1 },
          },
          {
            id: "posters-east",
            x: 4.5,
            z: -12.6,
            faces: { x: 4.5, z: -17.1 },
            looks: { x: 4.5, y: 1.6, z: -17.1 },
            activity: "observe",
            meet: { x: 5.6, z: -12.1 },
            dwell: [10, 16],
            gestures: [9, 15],
            who: { andre: 2, lara: 1 },
          },
          {
            id: "posters-west",
            x: -1.2,
            z: -12.6,
            faces: { x: -1.2, z: -17.1 },
            looks: { x: -1.2, y: 1.6, z: -17.1 },
            activity: "observe",
            meet: { x: -0.1, z: -12.1 },
            dwell: [10, 16],
            gestures: [9, 15],
            who: { andre: 1, lara: 2 },
          },
          // From behind the cinema's seats and its camera, the screen at the end of the room.
          {
            id: "screen",
            x: -1.6,
            z: -6.2,
            faces: { x: -14.4, z: -8.55 },
            looks: { x: -14.4, y: 3.2, z: -8.55 },
            activity: "observe",
            meet: { x: -0.6, z: -6.8 },
            dwell: [8, 14],
            gestures: null,
            who: { andre: 2 },
          },
        ],
        waypoints: [
          { x: 8, z: -8.55 },
          { x: 0, z: -6.5 },
          { x: 0, z: -10.6 },
          { x: -3, z: -4 },
        ],
      };
    case "lab":
      // The cavern (floors/lab/plan.ts): Leon receives left of the way in, and works at the
      // technical station on the railing, by the arm that checks the plate; Iara keeps the gallery
      // of the experiments, at its west end — beside it, never in front of the panel; both go to
      // the railing to watch the intelligence, and round the pit — never across it.
      return {
        floor,
        homes: { leon: "post", iara: "gallery" },
        spots: [
          post("lab", "leon", { x: 7.4, z: -5.6 }),
          (() => {
            const station = stationStand();
            return {
              id: "station",
              x: station.x,
              z: station.z,
              faces: { x: station.face.x, z: station.face.z },
              // The instrument panel on the railing, under the hand: the eyes are down on it.
              looks: station.face,
              activity: "work" as const,
              // On the walk north of the pit, come to from the lifts' end or from the gallery's.
              meet: { x: station.x + 1.5, z: station.z + 0.5 },
              meetAlso: { x: station.x - 1.5, z: station.z + 0.5 },
              dwell: [18, 30] as const,
              gestures: [4, 8] as const,
              who: { leon: 4 },
            };
          })(),
          {
            id: "core",
            x: 3.9,
            z: -10.3,
            faces: { x: -2.6, z: -8.55 },
            looks: { x: -2.6, y: 3.0, z: -8.55 },
            activity: "observe",
            meet: { x: 4.9, z: -11.3 },
            // Beside where the core is asked about from: given up to a visitor who comes for it.
            asides: [{ x: 5.4, z: -11.9 }, { x: 4.4, z: -12.9 }],
            dwell: [12, 20],
            gestures: [7, 12],
            who: { leon: 3, iara: 1 },
          },
          {
            id: "gallery",
            // At the west end of the gallery's bench, beside it: whoever looks at the panel from
            // in front of it, however far back, has nobody between them and it.
            x: GALLERY_SIDE[0]!.x,
            z: GALLERY_SIDE[0]!.z,
            faces: { x: GALLERY.x - 2.6, z: GALLERY.z },
            looks: { x: GALLERY.x - 2.2, y: 2.35, z: GALLERY.z },
            activity: "work",
            meet: { x: -12.9, z: -12.9 },
            // Away from the bench, along the west wall: never where a visitor stands at it.
            asides: [{ x: -13.6, z: -12.3 }, { x: -12.6, z: -11.4 }],
            dwell: [22, 38],
            gestures: [5, 9],
            who: { iara: 5 },
          },
          {
            id: "crystals",
            x: 2.2,
            z: -1.3,
            // The tall one in front of the railing here.
            faces: { x: CRYSTALS[0]!.x, z: CRYSTALS[0]!.z },
            // Not its top: a head thrown back at the railing reads as somebody leaning over it.
            looks: { x: CRYSTALS[0]!.x, y: 2.7, z: CRYSTALS[0]!.z },
            activity: "observe",
            meet: { x: 3.6, z: -1.8 },
            dwell: [10, 18],
            gestures: [6, 10],
            who: { leon: 1, iara: 2 },
          },
          {
            id: "west",
            x: -10.2,
            z: -8.55,
            faces: { x: -2.6, z: -8.55 },
            looks: { x: -2.6, y: 3.2, z: -8.55 },
            activity: "observe",
            meet: { x: -10.9, z: -7.3 },
            dwell: [10, 18],
            gestures: [6, 10],
            who: { iara: 1, leon: 1 },
          },
        ],
        // Round the pit, never across it (20 Dec 2026: the two arms' bases stand on the floor outside
        // the railing, either side of it). The way goes between each base and the hall's edge, and
        // keeps a body and a half clear of where somebody stands at the railing — the station on the
        // north walk, the west railing: who walks by is not stopped by who works there.
        waypoints: [
          { x: 5.2, z: -8.55 },
          { x: 2.4, z: -3.4 },
          { x: 1.0, z: -2.0 },
          { x: -1.5, z: -1.1 },
          { x: -8.6, z: -1.9 },
          { x: -11.6, z: -3.0 },
          { x: -8.6, z: -8.55 },
          { x: -7.6, z: -13.7 },
          { x: -2.6, z: -14.7 },
          { x: -1.4, z: -15.7 },
          { x: 1.3, z: -15.7 },
          { x: 2.4, z: -13.7 },
          { x: -12.8, z: -13.3 },
          // In at the door to Project Genesis (lab/plan.ts, GENESIS), down the way and round its wall:
          // nobody goes there by themselves — only to present it, when its sheet is opened.
          { x: -1.2, z: -16.2 },
          { x: -1.2, z: -18.6 },
          // Round the wall along the room's south side: never through the picture its sheet frames (lab/genesisView.ts).
          { x: -1.3, z: -22.2 },
          { x: 1.0, z: -22.55 },
        ],
      };
    case "sketches":
      return {
        floor,
        homes: { maya: "post", theo: "table-south" },
        spots: [
          post("sketches", "maya", { x: 9.6, z: -9.45 }),
          {
            id: "table-north",
            x: -4.6,
            z: -7.15,
            faces: { x: -4.6, z: -9 },
            looks: { x: -4.6, y: 0.92, z: -8.2 },
            activity: "work",
            meet: { x: -3.4, z: -6.6 },
            dwell: [14, 26],
            gestures: [4, 7],
            who: { maya: 3, theo: 1 },
          },
          // Theo's place: the far side of the long table.
          {
            id: "table-south",
            x: -1.6,
            z: -9.95,
            faces: { x: -1.6, z: -8 },
            looks: { x: -1.6, y: 0.92, z: -8.9 },
            activity: "work",
            meet: { x: -0.4, z: -10.6 },
            dwell: [20, 34],
            gestures: [4, 7],
            who: { theo: 5 },
          },
          {
            id: "mural",
            x: -3.6,
            z: -4.7,
            faces: { x: -3.6, z: -8.55 },
            looks: { x: -3.6, y: 2.25, z: -8.55 },
            activity: "observe",
            meet: { x: -2.5, z: -5.2 },
            dwell: [10, 16],
            gestures: [8, 14],
            who: { maya: 2, theo: 1 },
          },
          {
            id: "concepts-back",
            x: 4.5,
            z: -12.3,
            faces: { x: 4.5, z: -17.1 },
            looks: { x: 4.5, y: 1.6, z: -17.1 },
            activity: "observe",
            meet: { x: 5.6, z: -11.8 },
            dwell: [10, 16],
            gestures: [9, 15],
            who: { maya: 1, theo: 2 },
          },
          {
            id: "concepts-front",
            x: 6.75,
            z: -4.6,
            faces: { x: 6.75, z: 0 },
            looks: { x: 6.75, y: 1.6, z: 0 },
            activity: "observe",
            meet: { x: 7.8, z: -5.1 },
            dwell: [10, 16],
            gestures: [9, 15],
            who: { maya: 2, theo: 1 },
          },
        ],
        waypoints: [
          { x: 8.6, z: -8.55 },
          { x: 1.2, z: -6.6 },
          { x: 1.2, z: -10.6 },
          { x: -8.6, z: -6.6 },
          { x: -8.6, z: -10.6 },
        ],
      };
  }
}

const ROUTINES = new Map<GuideFloor, FloorRoutine>();

/** What the people of a floor do there: worked out once. */
export function routineOf(floor: GuideFloor): FloorRoutine {
  let found = ROUTINES.get(floor);
  if (!found) {
    found = routine(floor);
    ROUTINES.set(floor, found);
  }
  return found;
}

/** How near to where a visitor stands for something a place has to be, to be in their way (metres). */
export const SHARE_RANGE = 1.9;

/**
 * Where visitors stand for the things of a floor that a place is next to: whoever is there makes
 * way when a visitor comes for one of them. The lifts and the people themselves do not count.
 */
export function sharesOf(floor: GuideFloor, spot: StaffSpot): readonly PlanPoint[] {
  return interactablesAt(floor)
    .filter((item) => item.kind !== "lift" && item.kind !== "guide")
    .map((item) => ({ x: item.position[0], z: item.position[2] }))
    .filter((stand) => Math.hypot(stand.x - spot.x, stand.z - spot.z) < SHARE_RANGE);
}

/** Where somebody walks to, to get to a place: its way in, or the place itself. */
export const approachOf = (spot: StaffSpot): PlanPoint => spot.via ?? { x: spot.x, z: spot.z };
