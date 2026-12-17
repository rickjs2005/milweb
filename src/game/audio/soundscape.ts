import { floorById, type PlaceId } from "@/game/world/places";
import type { ZoneId } from "@/game/world/zones";

/**
 * What the building sounds like, place by place — as numbers, with no audio in it. The engine
 * turns a scene into gains, filters and reverbs; this file only decides what should be heard
 * where, so it can be read, argued about and tested without a loudspeaker.
 *
 * The palette has three layers, as the picture has three colours. Air: filtered noise, with the
 * ring of each room. Stone: feet and doors. And the signal: one tuned note, kept for what is
 * active (see voices.ts). The beds below are the air.
 *
 *   city    the avenue beyond the plaza: a low bed, and now and then a car going by
 *   wind    air in the trees of an open plaza at night
 *   room    the tone of an enclosed space: air handling, nothing in particular
 *   hum     machines: the lifts, the lab
 *   water   a reef tank close by: the office's aquarium, heard from a couple of metres
 *
 * The pools are still water with a line of light round them: they make no sound.
 */
export const LAYERS = ["city", "wind", "room", "hum", "water"] as const;
export type Layer = (typeof LAYERS)[number];

/** What a foot lands on. */
export type Surface = "wet-stone" | "stone" | "cabin";

/** The size of the space a sound is made in: how long it rings. */
export type Space = "open" | "porch" | "hall" | "room" | "cabin" | "cinema";

/**
 * Whether a space is inside the building: where the music is heard (4 Dec 2026, Rick: "a music
 * when you go into the building, calm and relaxing"). On the plaza and under the portal the air
 * belongs to the city; through the doors, the music comes in.
 */
export const indoors = (space: Space): boolean => space !== "open" && space !== "porch";

export interface SoundScene {
  /** For tools and tests: which scene this is. */
  readonly key: string;
  readonly levels: Readonly<Record<Layer, number>>;
  /**
   * How much stands between the listener and the city, 0..1: in the open air it is heard whole;
   * behind twelve metres of glass only its lowest octaves get through.
   */
  readonly muffle: number;
  readonly space: Space;
  readonly surface: Surface;
}

const scene = (
  key: string,
  space: Space,
  surface: Surface,
  levels: Partial<Record<Layer, number>>,
  muffle = 0,
): SoundScene => ({
  key,
  space,
  surface,
  muffle,
  levels: { city: 0, wind: 0, room: 0, hum: 0, water: 0, ...levels },
});

/** Nothing: before the visitor is in, and wherever the picture is not the building. */
export const SILENCE: SoundScene = scene("silence", "open", "stone", {});

/** The building from outside, with nobody walking: the selection and the composed views. */
export const FORECOURT: SoundScene = scene("forecourt", "open", "wet-stone", { city: 0.8, wind: 0.6 });

/** How far from a line of light in the lab's floor its hum can still be heard, in metres. */
const LINE_REACH = 1.8;

/** 0..1: how near the lines in the lab's floor are to somebody standing at z. */
export function lineNearness(z: number): number {
  let nearest = 0;
  for (const line of floorById("lab").lines) {
    nearest = Math.max(nearest, 1 - Math.abs(z - line.z) / LINE_REACH);
  }
  return Math.max(0, nearest);
}

/** How far from the office's aquarium its water can still be heard, in metres from its glass. */
const TANK_REACH = 3.2;

/** 0..1: how near the office's aquarium is to somebody standing at (x, z) — 1 against its glass. */
export function tankNearness(x: number, z: number): number {
  const tank = floorById("office").aquarium;
  if (!tank) return 0;
  const { stand } = tank;
  const dx = Math.max(stand.x0 - x, 0, x - stand.x1);
  const dz = Math.max(stand.z0 - z, 0, z - stand.z1);
  return Math.max(0, 1 - Math.hypot(dx, dz) / TANK_REACH) ** 1.3;
}

/**
 * Where a sound to one side of the listener sits between the two loudspeakers: -1 is hard left,
 * 1 hard right, and it never goes all the way (a door is heard with both ears). `yaw` is the
 * camera's: at 0 it looks along -z, and its right is +x.
 */
export function panOf(listenerX: number, listenerZ: number, yaw: number, sourceX: number, sourceZ: number): number {
  const dx = sourceX - listenerX;
  const dz = sourceZ - listenerZ;
  const distance = Math.hypot(dx, dz);
  // Standing in the doorway, the door is all round.
  if (!Number.isFinite(distance) || distance < 0.75) return 0;
  const aside = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance;
  return Math.max(-1, Math.min(1, aside)) * 0.7;
}

/**
 * The scene for a visitor standing in a zone of a place. `near` is how close the one thing of
 * that place with a sound of its own is, 0..1: the lines of light in the lab's floor, and the
 * aquarium in the office.
 * `open` is how far the door between the visitor and what lies beyond stands open, 0..1: the
 * entrance, for somebody in the lobby or under the portal; a cabin's own doors, for somebody
 * in a lift. A door that opens lets the other side in, and takes it away again as it shuts.
 */
export function sceneFor(place: PlaceId, zone: ZoneId | null, near = 0, open = 0): SoundScene {
  const gap = Number.isFinite(open) ? Math.min(1, Math.max(0, open)) : 0;
  // A cabin is a cabin at every stop: a small box of steel with a machine behind it — until
  // its doors part and the floor's air comes in over the machine.
  if (zone === "lift") {
    return scene(`${place}:lift`, "cabin", "cabin", { room: 0.35 + 0.2 * gap, hum: 0.5 - 0.15 * gap });
  }

  if (place === "ground") {
    switch (zone) {
      case "reception":
        // The first luxury of the building is how quiet it is inside: the avenue is a rumour
        // on the far side of the glass, twenty decibels down and without its top.
        // While the doors stand open the avenue comes in through them, top and all.
        return scene("ground:reception", "hall", "stone", { city: 0.1 + 0.2 * gap, wind: 0.05 * gap, room: 0.8 }, 0.85 - 0.3 * gap);
      case "portal":
        return scene("ground:portal", "porch", "stone", { city: 0.4 + 0.2 * gap, wind: 0.12 + 0.1 * gap, room: 0.4 }, 0.5 - 0.2 * gap);
      case "terrace":
        // Under the arch: the plaza is still there, the wind less so.
        return scene("ground:terrace", "porch", "stone", { city: 0.85, wind: 0.4 }, 0.1);
      default:
        return scene(`ground:${zone ?? "grounds"}`, "open", "wet-stone", { city: 1, wind: 0.7 });
    }
  }

  switch (place) {
    case "media":
      // A screening room is the deadest room of the building: the film is the sound.
      return scene("media", "cinema", "stone", { room: 0.25 });
    case "lab":
      // The one place where the colour has a sound: the lines in the floor hum, from close by.
      return scene("lab", "room", "stone", { room: 0.45, hum: 0.25 + 0.75 * near });
    case "office":
      // The quietest floor, and the one with a window: the city again, from far above, as
      // nothing but its lowest octaves.
      // By the aquarium, its water.
      return scene("office", "room", "stone", { room: 0.4, city: 0.13, water: near }, 1);
    case "sketches":
      // A workroom: a little closer and drier than a gallery.
      return scene("sketches", "room", "stone", { room: 0.55 });
    default:
      return scene(place, "room", "stone", { room: 0.7 });
  }
}
