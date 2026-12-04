import { Experience } from "@/components/experience/Experience";
import { SiteIndex } from "@/components/experience/SiteIndex";
import { structuredData } from "@/components/experience/structuredData";
import { SITE } from "@/data/site";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES, PREFIX, type Locale } from "@/i18n/config";
import type { Metadata } from "next";

/** The one page there is, in one of its three languages. */
export function HomePage({ locale }: { locale: Locale }) {
  const words = DICTIONARIES[locale].noscript;
  const light = `${SITE.classicUrl}${PREFIX[locale]}`;
  return (
    <>
      <Experience locale={locale}>
        <SiteIndex locale={locale} />
      </Experience>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData(locale) }} />
      <noscript>
        {/* Without JavaScript there is no scene to wait for: the page of text is the page. */}
        <style>
          {
            ".hq-index{position:fixed;inset:0;z-index:45;width:auto;height:auto;margin:0;overflow-y:auto;clip-path:none;white-space:normal;padding:2.5rem 1.5rem 9rem}.hq-index-bar{display:none}"
          }
        </style>
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-ink p-6">
          <p className="max-w-xl text-ash">
            {words.before}{" "}
            <a className="text-signal underline" href={light}>
              milweb.com.br
            </a>
            {words.after}
          </p>
        </div>
      </noscript>
    </>
  );
}

/** The building from the corner of the plaza, cut for a share card (public/og.jpg). */
export const SHARE_IMAGE = { url: "/og.jpg", width: 1200, height: 630 } as const;

/** Open Graph's own names for the three languages (Spanish is Latin American, as on the site). */
const OG_LOCALE: Record<Locale, string> = { pt: "pt_BR", en: "en_US", es: "es_419" };

/** Title, description and the links between the three versions of the page. */
export function homeMetadata(locale: Locale): Metadata {
  const words = DICTIONARIES[locale].meta;
  return {
    title: { absolute: words.title },
    description: words.description,
    alternates: {
      canonical: PREFIX[locale] || "/",
      // Each version names the other two, and the root answers whoever matches none of them.
      languages: { ...Object.fromEntries(LOCALES.map((code) => [HTML_LANG[code], PREFIX[code] || "/"])), "x-default": "/" },
    },
    // Search results may show the building's picture large and quote as much of the text as they need.
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
    },
    // What a link to this page looks like when it is shared. The picture needs an absolute
    // address, so it is only offered once the site has one.
    openGraph: {
      type: "website",
      siteName: SITE.name,
      title: words.title,
      description: words.description,
      locale: OG_LOCALE[locale],
      ...(SITE.url
        ? {
            url: PREFIX[locale] || "/",
            images: [{ url: SHARE_IMAGE.url, width: SHARE_IMAGE.width, height: SHARE_IMAGE.height, alt: words.title }],
          }
        : {}),
    },
    twitter: {
      card: SITE.url ? "summary_large_image" : "summary",
      title: words.title,
      description: words.description,
      ...(SITE.url ? { images: [SHARE_IMAGE.url] } : {}),
    },
  };
}
