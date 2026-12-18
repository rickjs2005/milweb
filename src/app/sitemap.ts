import type { MetadataRoute } from "next";
import { SITE } from "@/data/site";
import { HTML_LANG, LOCALES, type Locale } from "@/i18n/config";
import { IMMERSIVE_PATH, LIGHT_PATH } from "@/lib/experience-mode";

/**
 * The building's three versions, each naming the other two, then the Light version's three
 * (lib/experience-mode) the same way. A sitemap is made of absolute addresses: until the site
 * has one (NEXT_PUBLIC_SITE_URL) it is empty, rather than wrong.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE.url;
  if (!base) return [];
  const pages = (paths: Record<Locale, string>, priority: (locale: Locale) => number): MetadataRoute.Sitemap => {
    const address = (locale: Locale) => `${base}${paths[locale]}`;
    const languages = { ...Object.fromEntries(LOCALES.map((locale) => [HTML_LANG[locale], address(locale)])), "x-default": address("pt") };
    return LOCALES.map((locale) => ({
      url: address(locale),
      changeFrequency: "monthly",
      priority: priority(locale),
      alternates: { languages },
    }));
  };
  return [...pages(IMMERSIVE_PATH, (locale) => (locale === "pt" ? 1 : 0.8)), ...pages(LIGHT_PATH, (locale) => (locale === "pt" ? 0.7 : 0.6))];
}
