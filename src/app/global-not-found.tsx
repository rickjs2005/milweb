import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/ui/Wordmark";
import { SITE } from "@/data/site";
import { DICTIONARIES } from "@/i18n";
import { DEFAULT_LOCALE, HTML_LANG, LOCALES, PREFIX } from "@/i18n/config";
import { FONT_CLASS } from "@/lib/fonts";
import "./globals.css";

/*
 * One route answers every address that does not exist, in whatever language it was typed: it
 * cannot know which. So it speaks the language of the root, Portuguese, and says the same thing
 * in the other two right below, each with its own way back in.
 *
 * Next.js adds <meta name="robots" content="noindex"> to every 404 by itself; a robots entry
 * here would only write the tag a second time.
 *
 * It is the global not-found page (next.config: experimental.globalNotFound): the site has one
 * root layout per language and none above them, so no layout wraps this page. It writes its own
 * document, with the styles and the typefaces every other page gets from its layout.
 */
const { notFound: words, brand, index } = DICTIONARIES[DEFAULT_LOCALE];
const OTHER_LOCALES = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);

export const metadata: Metadata = {
  title: { absolute: `${words.title} — ${index.name}` },
  description: words.message,
};

export default function GlobalNotFound() {
  return (
    <html lang={HTML_LANG[DEFAULT_LOCALE]} className={`${FONT_CLASS} h-full`}>
      <body className="min-h-full bg-ink text-paper">
        <main className="flex min-h-dvh flex-col justify-between bg-ink px-6 py-7 sm:px-10 sm:py-9">
          <header>
            <Link href="/" aria-label={words.home}>
              <Wordmark />
            </Link>
          </header>

          <section className="py-16">
            <p className="hq-label text-signal">{words.label}</p>
            <h1 className="hq-wordmark mt-6 text-[clamp(5rem,26vw,22rem)] text-paper">404</h1>
            <div className="mt-8 h-px w-full bg-line" />
            <p className="mt-8 max-w-md text-lg text-ash">{words.message}</p>
            <div className="mt-10 flex flex-wrap items-center gap-x-10 gap-y-5">
              <Link href="/" className="hq-action">
                {words.back}
              </Link>
              <a href={SITE.classicUrl} className="hq-label hq-link">
                {brand.lightSite} ↗
              </a>
            </div>

            {/* The same message for whoever arrived in English or in Spanish. */}
            <div className="mt-12 max-w-md space-y-6 border-l border-line pl-4 text-sm text-ash">
              {OTHER_LOCALES.map((locale) => {
                const other = DICTIONARIES[locale].notFound;
                return (
                  <div key={locale} lang={HTML_LANG[locale]}>
                    <p>{other.message}</p>
                    <Link
                      href={PREFIX[locale]}
                      hrefLang={HTML_LANG[locale]}
                      className="hq-label hq-link inline-flex min-h-11 items-center gap-2"
                    >
                      {other.back}
                      <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>

          <footer className="hq-label text-smoke">{words.studio}</footer>
        </main>
      </body>
    </html>
  );
}
