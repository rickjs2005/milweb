/**
 * Where this site lives, once that is decided: NEXT_PUBLIC_SITE_URL, with no slash at the end.
 * Until it is set there is no address to put in a sitemap or under a share image, and none is
 * invented: those parts simply stay out (see app/sitemap.ts, app/robots.ts, homeMetadata).
 */
const url = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") || null;

/** Facts about the studio that the interface links to. */
export const SITE = {
  name: "MilWeb Headquarters",
  studio: "MilWeb",
  /** Whose work the building shows. A name is not translated. */
  person: "Rick Januário",
  /** The conventional website: the non-3D way to browse the same studio. */
  classicUrl: "https://milweb.com.br",
  /** This site's own address, or null while it has none. */
  url,
} as const;
