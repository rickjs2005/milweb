import { PREFIX, type Locale } from "@/i18n/config";
import type { Localized } from "./portfolio";
import raw from "./services.json";

/**
 * The studio's service pages, in the light site's words (tools/content/services.mts copies them
 * into services.json, with the address each had in each language). The Light version shows
 * each one again at that same address: criação de sites, catálogo para WhatsApp, landing pages,
 * loja virtual, sistemas sob medida.
 */
export interface Service {
  readonly slug: string;
  /** Its address in each language, without the language's prefix: "criacao-de-sites", "website-development". */
  readonly path: Localized;
  /** Its short name, for links. */
  readonly label: Localized;
  readonly metaTitle: Localized;
  readonly metaDescription: Localized;
  readonly eyebrow: Localized;
  /** The headline, in two parts: "Sites profissionais que" + "vendem de verdade". */
  readonly title: Localized;
  readonly titleHighlight: Localized;
  readonly sub: Localized;
  readonly benefits: readonly { readonly title: Localized; readonly desc: Localized }[];
  readonly steps: readonly { readonly title: Localized; readonly desc: Localized }[];
  readonly faq: readonly { readonly q: Localized; readonly a: Localized }[];
  /** What a WhatsApp conversation about it starts with. */
  readonly ctaWhats: Localized;
}

export const SERVICES: readonly Service[] = raw as unknown as Service[];

export const serviceBySlug = (slug: string): Service | undefined => SERVICES.find((service) => service.slug === slug);

/** A service page's address in a language: "/criacao-de-sites", "/en/website-development". */
export const servicePath = (service: Service, locale: Locale): string => `${PREFIX[locale]}/${service.path[locale]}`;
