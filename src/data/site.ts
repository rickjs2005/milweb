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
  /**
   * The studio's address. Since 4 Dec 2026 it is this building itself: Rick had it replace the
   * earlier site at milweb.com.br. The studio's and Rick's identifiers in the structured data stay
   * the ones that site published (`${home}/#milweb`), so a search engine keeps one studio.
   */
  home: "https://milweb.com.br",
  /** This site's own address, or null while it has none. */
  url,
} as const;
