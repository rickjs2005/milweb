/**
 * What a film's place and measures are, in numbers and words: shared by the room and the interface, and
 * with nothing of three.js in it (the interface's first bundle reads this file).
 */

/**
 * Where the film on the big screen is, for whoever shows it elsewhere (the bar of the visitor
 * sitting in the cinema): the room writes it every frame; the bar may ask it to go to a moment.
 * Shared like the camera's seat: no React, nothing to subscribe to.
 */
export const filmClock = {
  slug: null as string | null,
  time: 0,
  duration: 0,
  /** A moment the film is asked to go to (seconds), or null. The room clears it once done. */
  seek: null as number | null,
  /** The stretch of it that is played over and over (the editing desk's excerpt), or null for the whole of it. */
  loop: null as { readonly from: number; readonly to: number } | null,
  /** The editing desk's own switch: the film without its sound, whatever the visitor's is at. */
  mute: false,
};

/** Asks the film on the big screen to go to a moment (seconds). */
export function seekFilm(time: number): void {
  filmClock.seek = time;
}

/** The editing desk's switch: the film heard, or not, whatever the visitor's own is at. */
export function muteFilm(mute: boolean): void {
  filmClock.mute = mute;
}

/** "01:05": minutes and seconds, as a cinema's counter writes them. */
export function timecode(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}

/** The frame on screen at `time`: counted from 1, and never past the film's last. */
export function frameAt(time: number, fps: number, frames: number): number {
  return Math.min(frames, Math.max(1, Math.floor(Math.max(0, time) * fps) + 1));
}

/** A frame's number with as many figures as the film's last has: "0412" of 1800. */
export function frameNumber(frame: number, frames: number): string {
  return String(frame).padStart(String(frames).length, "0");
}

/** A level a moment later, on its way to `wanted`: up at one rate, down at another (levels a second). */
export function approach(now: number, wanted: number, delta: number, up: number, down: number): number {
  if (now === wanted) return now;
  return now < wanted ? Math.min(wanted, now + up * delta) : Math.max(wanted, now - down * delta);
}

/** How long a film is, short: "0:30", "0:58". */
export const runtime = (seconds: number | null): string =>
  seconds === null ? "" : `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;

/** A film's loudness at a column of its wave, 0 to 1 ("" or past its end: 0). */
export function loudness(wave: string, column: number): number {
  const figure = wave[column];
  return figure === undefined ? 0 : parseInt(figure, 36) / 35;
}
