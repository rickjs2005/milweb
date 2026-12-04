import { CLIPS, type Clip } from "./portfolio";
import { SOCIAL } from "./social";
import type { ChannelId } from "@/game/world/places";

/**
 * Rick's channels, as the Media Studio's Creator Station shows them (3 Dec 2026, night). Each
 * one's address is the building's (`social.ts`: the light site's, or the one Rick gave); one with
 * no address has none here either, and says so — TikTok's is not written anywhere in his
 * projects (milweb-conteudos/equipe/destinos.md: "Conta: não informada", the network paused).
 * No followers, views or other numbers: none is known here, and none is made up.
 *
 * What each card shows of the room's films is the films in that channel's shape and of the kind
 * his own plans give it (destinos.md): YouTube, his channel, for the long talks made wide;
 * Instagram (@milweb01, MilWeb's) for MilWeb's reels — projects, process, demonstrations; TikTok,
 * whose editorial profile there is Gojinho Dev's, for the channel's upright films and the songs
 * typed as code. It says "in the room, in the channel's shape", never that a film was posted there.
 */
export interface Channel {
  readonly id: ChannelId;
  /** The network's own name. */
  readonly name: string;
  readonly url: string | null;
  /** "@handle", from the address; null without one. */
  readonly handle: string | null;
  /** The shape its films are: wide (16:9) or upright (9:16). */
  readonly wide: boolean;
  readonly films: readonly Clip[];
}

/** The handle an address ends with: "@rickjs2000" of youtube.com/@rickjs2000, "@milweb01" of instagram.com/milweb01/. */
export function handleOf(url: string | null): string | null {
  if (!url) return null;
  const last = new URL(url).pathname.split("/").filter(Boolean).pop();
  if (!last) return null;
  return last.startsWith("@") ? last : `@${last}`;
}

const NAMES: Record<ChannelId, string> = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok" };

function filmsOf(id: ChannelId): Clip[] {
  if (id === "youtube") return CLIPS.filter((clip) => clip.section === "gojinho" && clip.wide);
  if (id === "instagram") return CLIPS.filter((clip) => clip.section === "milweb" && !clip.wide);
  return CLIPS.filter((clip) => (clip.section === "gojinho" || clip.section === "music") && !clip.wide);
}

function channel(id: ChannelId): Channel {
  const url = id === "tiktok" ? null : SOCIAL[id];
  return { id, name: NAMES[id], url, handle: handleOf(url), wide: id === "youtube", films: filmsOf(id) };
}

export const CHANNELS: Readonly<Record<ChannelId, Channel>> = {
  youtube: channel("youtube"),
  instagram: channel("instagram"),
  tiktok: channel("tiktok"),
};
