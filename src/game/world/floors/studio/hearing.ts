import { clipBySlug, type Clip } from "@/data/portfolio";
import { loudness } from "@/game/world/floors/film";

/** The stretch of a film heard without its sound and then with it (seconds), and how loud its loudest has to be for there to be a difference to hear. */
export const TEST = { length: 4, heard: 0.12 } as const;

export interface Stretch {
  readonly from: number;
  readonly to: number;
}

/**
 * The stretch of a film to hear twice, round the moment it was held at; null where there is nothing
 * to hear: a film made silent, or a quiet part of one that is not.
 */
export function stretchOf(clip: Pick<Clip, "sound" | "duration" | "wave">, at: number): Stretch | null {
  const { duration, wave } = clip;
  if (!clip.sound || !duration || duration < TEST.length + 1) return null;
  const from = Math.min(Math.max(0, at - 0.5), duration - TEST.length - 0.3);
  const to = from + TEST.length;
  // Its wave has a column for each share of it: the loudest of the stretch says whether there is anything in it.
  if (wave.length > 0) {
    const column = (time: number) => Math.min(wave.length - 1, Math.floor((time / duration) * wave.length));
    let most = 0;
    for (let index = column(from); index <= column(to); index += 1) most = Math.max(most, loudness(wave, index));
    if (most < TEST.heard) return null;
  }
  return { from, to };
}

export function soundOffer(slug: string, at: number): Stretch | null {
  const clip = clipBySlug(slug);
  return clip ? stretchOf(clip, at) : null;
}
