import type { MetadataRoute } from "next";
import { SITE } from "@/data/site";

/**
 * Everything may be read, by every crawler — search engines and the answer engines alike. The
 * sitemap is named only once the site has an address to give. (No "Host": Google ignores it.)
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    ...(SITE.url ? { sitemap: `${SITE.url}/sitemap.xml` } : {}),
  };
}
