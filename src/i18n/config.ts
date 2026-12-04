/**
 * The languages of the headquarters. The same rules as milweb.com.br, so the two versions of
 * the site behave as one: Portuguese lives at the root, English and Spanish have a prefix.
 */
export const LOCALES = ["pt", "en", "es"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "pt";

/** Public URL prefix per language ("" is the root). */
export const PREFIX: Record<Locale, string> = { pt: "", en: "/en", es: "/es" };

/** Value of <html lang> and of hreflang (Spanish is Latin American, as on the site). */
export const HTML_LANG: Record<Locale, string> = { pt: "pt-BR", en: "en", es: "es" };

/** The manual language choice, shared with the light site (one year). */
export const LOCALE_COOKIE = "milweb_locale";

export function isLocale(value: string | undefined | null): value is Locale {
  return value === "pt" || value === "en" || value === "es";
}
