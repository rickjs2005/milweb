import type { Locale } from "@/i18n/config";

/** The building from the corner of the plaza, cut for a share card (public/og.jpg). */
export const SHARE_IMAGE = { url: "/og.jpg", width: 1200, height: 630 } as const;

/** Open Graph's own names for the three languages (Spanish is Latin American, as on the site). */
export const OG_LOCALE: Record<Locale, string> = { pt: "pt_BR", en: "en_US", es: "es_419" };
