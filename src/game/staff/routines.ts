import type { GuideFloor, StaffId } from "@/data/characters";
import type { SeatFit } from "@/game/characters/seat";
import { interactablesAt } from "@/game/interaction/interactables";
import { CRYSTALS, GALLERY, GALLERY_SIDE, stationStand } from "@/game/world/floors/lab/plan";
import { CHAIRS, SET_DOOR, STUDIO } from "@/game/world/floors/studio/plan";
import { PLACES as SHOW_PLACES } from "@/game/world/floors/projects/views";
import { floorById, ROOM } from "@/game/world/places";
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
  /** The middle of a chair that turns: seated there, they turn with it, their feet going round it. */
  readonly swivel?: PlanPoint;
  /** A second thing the eyes go to there, now and then: the screen the work is shown on. */
  readonly also?: { readonly x: number; readonly y: number; readonly z: number };
  /** They say hello from here to a visitor this near (metres), without leaving what they do: whoever comes in is seen from the desk. */
  readonly hails?: number;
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
  /** Either side of a narrow place of the floor (the door of the media floor's set): where somebody who meets the visitor in it steps to. */
  readonly refuges?: readonly PlanPoint[];
  /** Where each of the floor's people is when the floor comes: the director at its place by the lifts. */
  readonly homes: Readonly<Partial<Record<StaffId, string>>>;
}

/** A desk's chair: the seat's top, and how far behind the feet the hips come to rest. */
const DESK_SEAT: SeatFit = { seat: 0.5, back: 0.36 };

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
      // The exhibition (floors/projects): Sofia presents from beside the stage, in sight of whoever comes out of the
      // lifts, and goes to the works at her side of it; Caio keeps the bench, and goes little further than its screens.
      // Neither crosses the ground before the stage: that is the visitor's.
      return {
        floor,
        homes: { sofia: "post", caio: "bench" },
        spots: [
          // From there she goes over the caption on the plinth, and looks up at the room again.
          (() => {
            const { panel, plinth } = floorById("projects").show!;
            return { ...post("projects", "sofia", { x: 6.3, z: -12.7 }), dwell: [34, 60], who: { sofia: 6 }, also: { x: plinth.x1, y: 0.57, z: panel.z - 1.6 }, asides: [{ x: 8.6, z: -11.4 }, { x: 3.4, z: -12.4 }] } satisfies StaffSpot;
          })(),
          // Where they are only ever sent, by what the visitor asks for (floors/projects/conduct.ts): `who` is nobody.
          ...(() => {
            const { bench, panel, plinth } = floorById("projects").show!;
            const only = { activity: "observe", dwell: [20, 30], gestures: null, who: {} } as const;
            const desk = { x: (bench.x0 + bench.x1) / 2, z: (bench.z0 + bench.z1) / 2 };
            return [
              { ...only, id: "demo", ...SHOW_PLACES.caioAtStage, faces: { x: 7.4, z: -9.3 }, looks: { x: plinth.x1 - 0.5, y: 1.05, z: panel.z - 0.9 } },
              { ...only, id: "aside", ...SHOW_PLACES.sofiaAside, faces: { x: 4.6, z: -10.4 }, looks: { x: panel.x, y: 1.7, z: panel.z - 1 } },
              { ...only, id: "duet-left", ...SHOW_PLACES.sofiaAtBench, faces: { x: desk.x - 0.1, z: desk.z + 0.6 }, looks: { x: desk.x - 0.9, y: 1.7, z: bench.z0 } },
              { ...only, id: "duet-aside", ...SHOW_PLACES.sofiaAsideBench, faces: { x: desk.x, z: desk.z + 0.3 }, looks: { x: desk.x, y: 1.7, z: bench.z0 } },
              { ...only, id: "duet-right", ...SHOW_PLACES.caioAtBench, faces: { x: desk.x + 0.4, z: desk.z + 0.7 }, looks: { x: desk.x + 0.2, y: 1.0, z: desk.z } },
            ] satisfies StaffSpot[];
          })(),
          (() => {
            const { bench } = floorById("projects").show!;
            return {
              id: "bench",
              x: bench.keeper.x,
              z: bench.keeper.z,
              // At the end of the bench, half turned to whoever comes up to it: the screens under his eyes.
              faces: { x: bench.stand.x, z: bench.stand.z - 0.9 },
              looks: { x: bench.x0 + 0.7, y: 1.15, z: bench.z0 + 0.5 },
              activity: "work",
              hails: 3.4,
              meet: { x: 9.4, z: -14.2 },
              dwell: [50, 80],
              gestures: [6, 11],
              who: { caio: 8 },
            } satisfies StaffSpot;
          })(),
          // The work on the fin by the lifts, whose caption she reads over: Sofia's, when nobody is at the stage.
          {
            id: "pair",
            x: 9.5,
            z: -5.1,
            faces: { x: 7.61, z: -3.6 },
            looks: { x: 7.61, y: 1.45, z: -3.6 },
            activity: "observe",
            meet: { x: 10.4, z: -5.7 },
            asides: [{ x: 11.2, z: -7.4 }, { x: 9.3, z: -8 }],
            dwell: [10, 16],
            gestures: [8, 14],
            who: { sofia: 1 },
          },
          // The board of the archive, on the other side of the same fin: Caio, between two things at the bench.
          {
            id: "board",
            x: 11.1,
            z: -11.2,
            faces: { x: 7.61, z: -14.4 },
            looks: { x: 7.61, y: 1.95, z: -14.4 },
            activity: "observe",
            meet: { x: 12.4, z: -10.6 },
            dwell: [8, 13],
            gestures: [9, 15],
            who: { caio: 1 },
          },
          // A screen of the archive behind the bench, looked over.
          {
            id: "archive",
            x: 5.6,
            z: -15.3,
            faces: { x: 5.3, z: -17.1 },
            looks: { x: 5.3, y: 1.45, z: -17.1 },
            activity: "observe",
            meet: { x: 6.3, z: -14.9 },
            asides: [{ x: 3.65, z: -15.1 }, { x: 3.65, z: -12.3 }],
            dwell: [10, 16],
            gestures: [9, 15],
            who: { caio: 1, sofia: 1 },
          },
        ],
        waypoints: [
          { x: 8.6, z: -6.4 },
          { x: 8.6, z: -11.6 },
          { x: 9.2, z: -12.6 },
          { x: 13, z: -12.2 },
          // Round somebody who stands before the bench, to its other end.
          { x: 11.1, z: -11.4 },
          { x: 13.7, z: -12.25 },
          { x: 6.2, z: -4.8 },
          { x: 6.2, z: -12.6 },
          { x: 1.6, z: -12.4 },
          { x: 1.6, z: -4.8 },
          { x: 0, z: -6.6 },
          { x: 0, z: -10.6 },
        ],
      };
    case "media":
      // The studio (floors/studio/plan.ts): Andre edits at the desk in the middle of the room, his eyes
      // going from the monitor to the big screen, his chair turned to whoever comes to him, and stays at
      // it. Lara directs (Rick's brief of 22 Dec 2026, "Direção dos personagens"): she checks the frame on
      // her tablet at the set's door, in profile to whoever comes out of the lifts, and says hello from
      // there; she sets the camera and the light, and goes nowhere else — never across the strip or
      // before the screen, except to take something to him.
      return {
        floor,
        homes: { andre: "desk", lara: "door" },
        // Along the back of the room, inside the set and out of it: every way in or out goes the other side.
        refuges: [{ x: 6.6, z: -16.2 }, { x: 3.9, z: -16.5 }, { x: 2.7, z: -16.4 }],
        spots: [
          (() => {
            const media = floorById("media");
            const guide = media.guide!;
            const { andre } = CHAIRS;
            const { desk } = STUDIO;
            return {
              id: "desk",
              x: guide.x,
              z: guide.z,
              faces: { x: desk.x0, z: guide.z },
              looks: { x: desk.x0 + 0.34, y: 1.18, z: desk.monitor.z + 0.25 },
              also: { x: ROOM.west, y: media.bigScreen!.centre - 0.6, z: media.bigScreen!.z },
              activity: "work",
              sits: DESK_SEAT,
              swivel: { x: andre.x, z: andre.z },
              via: { x: 2.5, z: -5.32 },
              meet: { x: 3.6, z: -3.6 },
              dwell: [40, 70],
              gestures: [6, 11],
              who: { andre: 5 },
            } satisfies StaffSpot;
          })(),
          {
            id: "door",
            ...SET_DOOR.keeper,
            // At the glass, the tablet under her eyes: seen from the side by whoever comes in.
            faces: { x: SET_DOOR.keeper.x, z: ROOM.back },
            looks: { x: SET_DOOR.keeper.x, y: 1.05, z: SET_DOOR.keeper.z - 0.5 },
            activity: "work",
            hails: 13.5,
            meet: { x: SET_DOOR.keeper.x + 1.1, z: SET_DOOR.keeper.z + 0.5 },
            dwell: [24, 40],
            gestures: [7, 12],
            who: { lara: 5 },
          },
          (() => {
            const { camera, stool } = STUDIO.set;
            return {
              id: "set",
              x: camera.x + 0.85,
              z: camera.z - 0.3,
              faces: { x: stool.x, z: stool.z },
              looks: { x: camera.x + 0.14, y: 1.4, z: camera.z },
              activity: "work",
              hails: 13.5,
              meet: { x: camera.x + 1.9, z: camera.z + 0.4 },
              asides: [{ x: 3.9, z: -16.5 }, { x: 5.6, z: -16.0 }],
              dwell: [18, 30],
              gestures: [5, 9],
              who: { lara: 4 },
            } satisfies StaffSpot;
          })(),
          (() => {
            const { softbox } = STUDIO.set;
            return {
              id: "light",
              x: softbox.x + 1.0,
              z: softbox.z - 0.35,
              faces: { x: softbox.x, z: softbox.z },
              looks: { x: softbox.x + 0.1, y: softbox.y, z: softbox.z },
              activity: "work",
              hails: 13.5,
              dwell: [12, 20],
              gestures: [4, 7],
              who: { lara: 3 },
            } satisfies StaffSpot;
          })(),
        ],
        waypoints: [
          { x: 8, z: -6.3 },
          { x: 6.0, z: -11.6 },
          { x: 5.7, z: -14.5 },
          { x: 3.6, z: -14.5 },
          { x: 1.2, z: -14.4 },
          { x: 4.4, z: -1.8 },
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
      // The atelier (floors/atelier/plan.ts): Maya draws at her bench in the corner, out of the
      // macaw's line of sight, and looks up for whoever comes; Theo works at the bench of concepts, from
      // behind it, under the clothesline. They go and look at the room's things: the coffee farm's
      // book, the wave, the paper city, the macaw.
      return {
        floor,
        homes: { maya: "drawing", theo: "concepts" },
        spots: [
          post("sketches", "maya", { x: -9.6, z: -4.6 }),
          {
            id: "drawing",
            x: -10.8,
            z: -3.6,
            faces: { x: -10.8, z: -2.2 },
            looks: { x: -10.8, y: 1.05, z: -2.6 },
            activity: "work",
            meet: { x: -9.4, z: -4.4 },
            dwell: [24, 40],
            gestures: [4, 7],
            who: { maya: 6 },
          },
          {
            id: "concepts",
            // Behind the bench, under the clothesline, facing the room over his studies: never where a
            // visitor stands to open a sheet, nor on their way to one.
            x: 1.9,
            z: -1.3,
            faces: { x: 1.9, z: -2.6 },
            looks: { x: 1.9, y: 1.0, z: -2.45 },
            activity: "work",
            // In and out by the gap between his bench and the coffee farm's, away from the sheets' places.
            via: { x: 4.85, z: -1.5 },
            meet: { x: 4.85, z: -1.5 },
            dwell: [20, 34],
            gestures: [4, 7],
            who: { theo: 5 },
          },
          {
            id: "coffee",
            x: 9.4,
            z: -4.4,
            faces: { x: 7.6, z: -2.7 },
            looks: { x: 7.2, y: 1.0, z: -2.75 },
            activity: "observe",
            meet: { x: 10.2, z: -5.0 },
            dwell: [10, 16],
            gestures: [9, 15],
            who: { maya: 1, theo: 2 },
          },
          {
            id: "wave",
            x: 8.3,
            z: -13.2,
            faces: { x: 6.6, z: -15 },
            looks: { x: 6.6, y: 1.6, z: -15 },
            activity: "observe",
            meet: { x: 9.0, z: -12.4 },
            dwell: [10, 16],
            gestures: [9, 15],
            who: { maya: 1, theo: 2 },
          },
          {
            // From the middle of the room, the far wall's benches of stories and archives, the paper city's old place.
            id: "far-wall",
            x: -10.2,
            z: -8.7,
            faces: { x: -14.4, z: -8.7 },
            looks: { x: -14.4, y: 2.4, z: -8.7 },
            activity: "observe",
            meet: { x: -9.6, z: -10.0 },
            dwell: [10, 16],
            gestures: [9, 15],
            who: { maya: 2, theo: 1 },
          },
          {
            id: "macaw",
            // A step further from the clothesline than it was: clear of where one stands for its sheets.
            x: 3.0,
            z: -6.5,
            faces: { x: 0.9, z: -9.5 },
            looks: { x: 0.9, y: 4.0, z: -9.5 },
            activity: "observe",
            meet: { x: 3.6, z: -6.4 },
            dwell: [8, 14],
            gestures: [8, 14],
            who: { maya: 1, theo: 1 },
          },
        ],
        waypoints: [
          { x: 8.6, z: -8.55 },
          // Out of the gap between the bench of concepts and the coffee farm's, into the room.
          { x: 5.1, z: -4.9 },
          { x: 4.0, z: -5.0 },
          { x: 4.0, z: -12.2 },
          { x: -4.0, z: -5.0 },
          { x: -4.0, z: -12.2 },
          { x: -8.0, z: -5.0 },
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
  // Somebody at a desk of their own is part of what is there: a visitor who sits beside them does not send them away.
  if (spot.swivel) return [];
  return interactablesAt(floor)
    .filter((item) => item.kind !== "lift" && item.kind !== "guide")
    .map((item) => ({ x: item.position[0], z: item.position[2] }))
    .filter((stand) => Math.hypot(stand.x - spot.x, stand.z - spot.z) < SHARE_RANGE);
}

/** Where somebody walks to, to get to a place: its way in, or the place itself. */
export const approachOf = (spot: StaffSpot): PlanPoint => spot.via ?? { x: spot.x, z: spot.z };
