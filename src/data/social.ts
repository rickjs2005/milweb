import { CLIPS, OFFICE, PORTFOLIO } from "./portfolio";

/**
 * Rick's networks, in one place. Everything in the building that leads out to one of them — the
 * things in the office, the phone on the reception's desk, the menu, the page of text — reads
 * its address from here and nowhere else.
 *
 * The addresses themselves are the light site's (projetos/milweb: `PROFILE` and
 * `src/data/social.ts`), copied by `npm run content:sync`. One the light site has not got is
 * null here, and what would lead to it says so instead of opening anything: no address is ever
 * made up.
 */
export const NETWORKS = ["github", "youtube", "instagram", "whatsapp", "linkedin"] as const;
export type NetworkId = (typeof NETWORKS)[number];

export const isNetworkId = (value: unknown): value is NetworkId => (NETWORKS as readonly unknown[]).includes(value);

/**
 * PLACEHOLDER — the YouTube channel has no confirmed address yet.
 *
 * To open it: put the channel's address in the light site (`youtube` in its
 * `src/data/social.ts`) and run `npm run content:sync`; or, to try it here first, write it
 * below. While both are empty the screen in the office says the address is on its way, and the
 * menu and the page of text leave YouTube out.
 */
const YOUTUBE_CHANNEL: string | null = null;

/** Digits only, with the country code: what a wa.me address takes. */
const whatsappNumber = /^[1-9]\d{7,14}$/.test(OFFICE.whatsapp) ? OFFICE.whatsapp : null;

/** An address that can be opened, or null. */
const address = (value: string | null | undefined): string | null => (value && /^https:\/\//.test(value) ? value : null);

export const SOCIAL: Readonly<Record<NetworkId, string | null>> = {
  github: address(OFFICE.github),
  youtube: address(OFFICE.youtube) ?? address(YOUTUBE_CHANNEL),
  instagram: address(OFFICE.instagram),
  whatsapp: whatsappNumber ? `https://wa.me/${whatsappNumber}` : null,
  linkedin: address(OFFICE.linkedin),
};

/**
 * Where a network opens, or null when it has no address. `message` is what a WhatsApp
 * conversation starts with (the visitor still has to send it); the others ignore it.
 */
export function socialUrl(id: NetworkId, message = ""): string | null {
  const url = SOCIAL[id];
  if (!url) return null;
  return id === "whatsapp" && message ? `${url}?text=${encodeURIComponent(message)}` : url;
}

/** The networks that have an address, in the order they are listed. */
export const OPEN_NETWORKS: readonly NetworkId[] = NETWORKS.filter((id) => SOCIAL[id] !== null);

/**
 * What hangs on the office's wall of photographs: pictures of work that was ordered and
 * delivered, by the piece's name in the portfolio. Six frames; a name the portfolio no longer
 * has leaves its frame dark.
 */
const PHOTO_WALL = ["kavita-institucional", "atelier-vertex", "mabrouk-zanzibar", "terral", "aurex-timepieces", "kavita-drones"] as const;

export const PHOTO_WALL_PICTURES: readonly (string | null)[] = PHOTO_WALL.map(
  (slug) => PORTFOLIO.floors.projects.find((work) => work.slug === slug)?.image ?? null,
);

/** The still on the office's screen: one of the films made in code, by its name on the media floor. */
export const SCREEN_STILL: string | null = CLIPS.find((clip) => clip.slug === "cosmos")?.image ?? null;
