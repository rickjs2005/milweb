import type { ReactNode } from "react";
import { ExperienceLink } from "@/components/ui/ExperienceLink";
import { SERVICES, servicePath } from "@/data/services";
import { SITE } from "@/data/site";
import { SOCIAL } from "@/data/social";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES, type Locale } from "@/i18n/config";
import { IMMERSIVE_PATH, LIGHT_PATH, LIGHT_SECTIONS } from "@/lib/experience-mode";
import { BUTTON, LABEL, PAPER } from "./style";

interface LightChromeProps {
  locale: Locale;
  /** This page in each language: where the language links lead. */
  alternates: Record<Locale, string>;
  /** Whether this is the Light page itself (its menu then leads within it) or one of its service pages. */
  onLight: boolean;
  /** What leaves from WhatsApp in the corner: a service page's own message, else the studio's. */
  whatsappMessage?: string;
  children: ReactNode;
}

/**
 * What every Light page shares (the Light page and the service pages): the paper, the way past
 * the menu, the bar at the top — the name, the menu, the languages, the way back to the building
 * and the call to WhatsApp — and the foot of the page, which links every service page. The
 * content goes in `children`, inside the page's one main.
 */
export function LightChrome({ locale, alternates, onLight, whatsappMessage, children }: LightChromeProps) {
  const { light, contact } = DICTIONARIES[locale];
  const base = onLight ? "" : LIGHT_PATH[locale];
  const message = whatsappMessage ?? contact.message("");
  const whatsapp = SOCIAL.whatsapp ? `${SOCIAL.whatsapp}?text=${encodeURIComponent(message)}` : null;

  const languages = (
    <ul className="flex items-center gap-3" aria-label={light.languages}>
      {LOCALES.map((code) => (
        <li key={code}>
          <a
            href={alternates[code]}
            hrefLang={HTML_LANG[code]}
            lang={HTML_LANG[code]}
            aria-current={code === locale ? "page" : undefined}
            className={`${LABEL} inline-flex min-h-11 items-center border-b ${code === locale ? "border-[#ff4f00] text-[#100f0e]" : "border-transparent text-[#100f0e]/50 hover:text-[#100f0e]"}`}
          >
            {code}
          </a>
        </li>
      ))}
    </ul>
  );

  const menu = (
    <ul className="flex flex-col gap-1 lg:flex-row lg:gap-7">
      {LIGHT_SECTIONS.map((section) => (
        <li key={section}>
          <a href={`${base}#${light.anchors[section]}`} className="inline-flex min-h-11 items-center text-sm font-medium text-[#100f0e]/70 transition-colors hover:text-[#100f0e]">
            {light.sections[section]}
          </a>
        </li>
      ))}
    </ul>
  );

  const back = (className: string, testId: string) => (
    <ExperienceLink to="immersive" href={IMMERSIVE_PATH[locale]} className={className} testId={testId}>
      <span aria-hidden="true">←</span> {light.back}
    </ExperienceLink>
  );

  return (
    <div className="min-h-screen bg-[#f6f3ee] text-[#100f0e]" data-testid="light-page">
      {/* The page is paper from edge to edge, scrolled past the end included. */}
      <style>{`html{background:${PAPER};color-scheme:light}`}</style>
      <a
        href="#conteudo"
        className="sr-only bg-[#100f0e] px-4 py-3 text-sm font-semibold text-[#f6f3ee] focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        {light.skip}
      </a>

      <header className="sticky top-0 z-40 border-b border-[#100f0e]/10 bg-[#f6f3ee]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
          <a href={onLight ? "#topo" : LIGHT_PATH[locale]} className="hq-wordmark text-[1.15rem] text-[#100f0e]" aria-label={`${SITE.studio} · ${light.name}`}>
            MilWeb
          </a>
          <nav aria-label={light.menu} className="hidden lg:block">
            {menu}
          </nav>
          <div className="hidden items-center gap-5 lg:flex">
            {languages}
            {/* The way back to the building, always in sight. */}
            {back(
              "inline-flex min-h-10 items-center gap-2 border border-[#100f0e]/25 px-4 text-sm font-semibold whitespace-nowrap text-[#100f0e] transition-colors hover:border-[#100f0e]",
              "light-back",
            )}
            {whatsapp && (
              <a href={whatsapp} className={`${BUTTON} min-h-10 px-5`}>
                {light.talk}
              </a>
            )}
          </div>
          {/* On a phone the menu folds into one button; it needs no script to open. */}
          <details className="group relative lg:hidden">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              {light.menu}
              <span aria-hidden="true" className="text-[#ff4f00] transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <div className="absolute right-0 mt-3 w-[min(18rem,calc(100vw-2.5rem))] border border-[#100f0e]/10 bg-white p-5 shadow-[0_20px_40px_-20px_rgb(16_15_14/0.35)]">
              {back("mb-3 flex min-h-11 items-center gap-2 border-b border-[#100f0e]/10 pb-3 text-sm font-semibold text-[#100f0e]", "light-back-menu")}
              <nav aria-label={light.menu}>{menu}</nav>
              <div className="mt-3 border-t border-[#100f0e]/10 pt-2">{languages}</div>
              {whatsapp && (
                <a href={whatsapp} className={`${BUTTON} mt-3 w-full justify-center`}>
                  {light.talk}
                </a>
              )}
            </div>
          </details>
        </div>
      </header>

      <main id="conteudo" tabIndex={-1} className="outline-none">
        {children}
      </main>

      <footer className="border-t border-[#100f0e]/10">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
          {/* Every service page, from every page: the way a reader and a search engine find them. */}
          <nav aria-label={light.sections.services} className="border-b border-[#100f0e]/10 pb-8">
            <p className={`${LABEL} text-[#100f0e]/50`}>{light.sections.services}</p>
            <ul className="mt-4 flex flex-wrap gap-x-7 gap-y-1">
              {SERVICES.map((service) => (
                <li key={service.slug}>
                  <a href={servicePath(service, locale)} className="inline-flex min-h-11 items-center text-sm font-medium text-[#100f0e]/70 hover:text-[#100f0e]">
                    {service.label[locale]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-baseline gap-3">
              <span className="hq-wordmark text-base">MilWeb</span>
              <span className={`${LABEL} text-[#100f0e]/50`}>{light.name}</span>
            </p>
            <div className="flex flex-wrap items-center gap-x-7 gap-y-1">
              {languages}
              <ExperienceLink to="immersive" href={IMMERSIVE_PATH[locale]} className={`${LABEL} inline-flex min-h-11 items-center text-[#100f0e]/70 hover:text-[#100f0e]`} testId="light-immersive">
                {light.immersive} ↗
              </ExperienceLink>
              <a href="#topo" className={`${LABEL} inline-flex min-h-11 items-center text-[#100f0e]/70 hover:text-[#100f0e]`}>
                {light.top} ↑
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
