import { Vector3, Vector4 } from "three";

/**
 * The night over the headquarters: one sky, one Moon, one clock. The plaza, the terrace, the city
 * and the office's window are all the same world, so what is here is said once, in the building's
 * own axes (x right, y up, z towards the plaza and the avenue beyond it), and everything that
 * shows the night — the dome, the stone that shines, the towers, the trees — reads it from here.
 *
 * Angles are in degrees, as seen by somebody on the terrace with their back to the doors and the
 * avenue straight ahead: `right` of the avenue's axis, `up` from the horizon.
 */

const RAD = Math.PI / 180;

/** The direction of a point of the sky, from how far right of the avenue and how high it is. */
export function skyDirection(right: number, up: number, out = new Vector3()): Vector3 {
  // Looking along +z, the right hand is towards -x.
  return out.set(-Math.sin(right * RAD) * Math.cos(up * RAD), Math.sin(up * RAD), Math.cos(right * RAD) * Math.cos(up * RAD));
}

/**
 * The Moon. The open sky between the towers of the avenue goes from 5.5° left to 6° right of its
 * axis at this height, seen from the middle of the terrace (4.25° and 4.5° from its two ends): the
 * disc is clear of the towers from any of it. It is low enough to be in the picture before
 * anybody has touched the camera, and in the picture's upper third once they look up a little.
 */
export const MOON = {
  right: -2.6,
  up: 9.9,
  /** Half its apparent size. The disc is then 5.8 % of the picture's height, at the follow camera's lens. */
  radius: 1.42,
  /** Scene-linear light of its bright lands: ivory, and short of where the tone curve would wash its seas out. */
  colour: [0.84, 0.75, 0.6] as const,
  /** How much of its light is round it, at its edge, and how far that goes (in Moon radii). */
  halo: { level: 0.075, reach: 0.95 },
} as const;

export const MOON_DIRECTION: Readonly<Vector3> = skyDirection(MOON.right, MOON.up);

/** Scene-linear radiances of the clear sky, top to bottom: coal, graphite, and the city's warmth. */
export const SKY = {
  zenith: [0.0052, 0.0052, 0.0056] as const,
  middle: [0.0082, 0.008, 0.0079] as const,
  horizon: [0.038, 0.0298, 0.0226] as const,
} as const;

/** What the sky's shader is told. The same objects go to every material that needs them. */
export const nightUniforms = {
  /** Where the Moon is, and how much of it is lit: 0 takes it out of a picture. */
  uMoon: { value: new Vector4(MOON_DIRECTION.x, MOON_DIRECTION.y, MOON_DIRECTION.z, 1) },
  /** Seconds of the night: see NightClock. */
  uNight: { value: 0 },
  /** The falling star: its head, the end of its trail, and how bright it is (0 when there is none). */
  uMeteorHead: { value: new Vector3(0, 1, 0) },
  uMeteorTail: { value: new Vector3(0, 1, 0) },
  uMeteor: { value: 0 },
};

/**
 * How much of the Moon the shining stone at the visitor's feet sees (0 to 1), with its direction:
 * what the plaza, the pools and the terrace draw its light with (archShader.ts). The floors' own
 * materials are not given this, and have no Moon.
 */
export const moonOnStone = { value: new Vector4(MOON_DIRECTION.x, MOON_DIRECTION.y, MOON_DIRECTION.z, 0) };

/** A frame this long is not one: the tab was hidden, or the machine stood still. Its time is dropped. */
export const LOST_TIME = 0.25;

/**
 * The facts the night shares with whoever draws it or asks about it. Written by the frame loop and,
 * for `menu`, by the interface; never drives React.
 */
export const nightLink = {
  /**
   * Seconds the night has been going on, for everything in it that moves: clouds, windows, crowns,
   * traffic. It stands still while the sky is not on stage, while the tab is hidden, and for
   * somebody who asked for less motion.
   */
  seconds: 0,
  /** The system asks for less motion: the night is a still picture. */
  calm: false,
  /** The corner menu is open. */
  menu: false,
  /** For tests and tools: what the sky is doing (see NightWatch). */
  report: "",
};

/** Moves the night's clock on by a frame. */
export function passNight(delta: number): void {
  if (nightLink.calm || delta > LOST_TIME) return;
  nightLink.seconds += delta;
  nightUniforms.uNight.value = nightLink.seconds;
}
