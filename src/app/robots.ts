import type { MetadataRoute } from "next";
import { SITE } from "@/data/site";

/** Everything may be read. The sitemap is named only once the site has an address to give. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    ...(SITE.url ? { sitemap: `${SITE.url}/sitemap.xml`, host: SITE.url } : {}),
  };
}
