import type { MetadataRoute } from "next";
import { SERVICES, servicePath } from "@/data/services";
import { SITE } from "@/data/site";
import { HTML_LANG, LOCALES, type Locale } from "@/i18n/config";
import { IMMERSIVE_PATH, LIGHT_PATH } from "@/lib/experience-mode";

/**
 * Every page in its three languages, each naming the other two: the building, the Light version
 * (lib/experience-mode) and the service pages (src/data/services.ts). A sitemap is made of
 * absolute addresses: until the site has one (NEXT_PUBLIC_SITE_URL) it is empty, rather than
 * wrong. The root is written as its canonical link writes it, with no slash after the domain.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE.url;
  if (!base) return [];
  const pages = (paths: Record<Locale, string>, priority: (locale: Locale) => number): MetadataRoute.Sitemap => {
    const address = (locale: Locale) => (paths[locale] === "/" ? base : `${base}${paths[locale]}`);
    const languages = { ...Object.fromEntries(LOCALES.map((locale) => [HTML_LANG[locale], address(locale)])), "x-default": address("pt") };
    return LOCALES.map((locale) => ({
      url: address(locale),
      changeFrequency: "monthly",
      priority: priority(locale),
      alternates: { languages },
    }));
  };
  const each = (path: (locale: Locale) => string) => Object.fromEntries(LOCALES.map((locale) => [locale, path(locale)])) as Record<Locale, string>;
  return [
    ...pages(IMMERSIVE_PATH, (locale) => (locale === "pt" ? 1 : 0.8)),
    ...pages(LIGHT_PATH, (locale) => (locale === "pt" ? 0.8 : 0.7)),
    ...SERVICES.flatMap((service) => pages(each((locale) => servicePath(service, locale)), (locale) => (locale === "pt" ? 0.7 : 0.6))),
  ];
}
