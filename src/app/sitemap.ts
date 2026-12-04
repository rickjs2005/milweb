import type { MetadataRoute } from "next";
import { SITE } from "@/data/site";
import { HTML_LANG, LOCALES, PREFIX } from "@/i18n/config";

/**
 * The three versions of the one page, each naming the other two. A sitemap is made of absolute
 * addresses: until the site has one (NEXT_PUBLIC_SITE_URL) it is empty, rather than wrong.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE.url;
  if (!base) return [];
  const address = (locale: (typeof LOCALES)[number]) => `${base}${PREFIX[locale] || "/"}`;
  const languages = { ...Object.fromEntries(LOCALES.map((locale) => [HTML_LANG[locale], address(locale)])), "x-default": address("pt") };
  return LOCALES.map((locale) => ({
    url: address(locale),
    changeFrequency: "monthly",
    priority: locale === "pt" ? 1 : 0.8,
    alternates: { languages },
  }));
}
