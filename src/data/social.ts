import { OFFICE } from "./portfolio";

/**
 * Rick's networks, in one place. Everything in the building that leads out to one of them — the
 * tokens that turn over their table in his office, the menu, the page of text — reads its address
 * from here and nowhere else. The order they are listed in is the order the tokens are in, from
 * the left.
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
 * The YouTube channel: the address Rick gave on 1 Dec 2026. The light site does not list the
 * channel yet; when it does (`youtube` in its `src/data/social.ts`, then `npm run content:sync`)
 * its address goes first and this line can go. A network with no address at all is null: its
 * token then says the address is on its way, and the menu and the page of text leave it out.
 */
const YOUTUBE_CHANNEL: string | null = "https://www.youtube.com/@rickjs2000";

/**
 * Each network's own colour, as its owner gives it: what its token takes while somebody points
 * at it, and nothing else in the building does. One colour, or — Instagram's — the run of colours
 * its mark is filled with, from the lower left to the upper right.
 *
 * GitHub's mark is black or white, never a colour; in a dark room it is the white one.
 */
export const BRAND_COLOURS: Readonly<Record<NetworkId, readonly string[]>> = {
  github: ["#ffffff"],
  youtube: ["#ff0000"],
  instagram: ["#feda75", "#fa7e1e", "#d62976", "#962fbf", "#4f5bd5"],
  whatsapp: ["#25d366"],
  linkedin: ["#0a66c2"],
};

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
