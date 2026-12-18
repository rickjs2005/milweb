import type { Metadata } from "next";
import { OFFICE } from "@/data/portfolio";
import { SERVICES, serviceBySlug, servicePath, type Service } from "@/data/services";
import { SITE } from "@/data/site";
import { SOCIAL } from "@/data/social";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES, type Locale } from "@/i18n/config";
import { LIGHT_PATH } from "@/lib/experience-mode";
import { OG_LOCALE, SHARE_IMAGE } from "@/lib/share";
import { LightChrome } from "./LightChrome";
import { serviceStructuredData } from "./structured";
import { BUTTON, HEADING, LABEL, QUIET_LINK, two } from "./style";

export { lightViewport } from "./style";

/**
 * One of the studio's services on a page of its own, at the address the light site gave it
 * ("/criacao-de-sites", "/en/website-development"…): its headline, what comes with it, how it
 * goes, its questions and the way to ask for it on WhatsApp, with a message about it. The words
 * are the light site's (src/data/services.ts); the frame is the Light version's.
 */

const service = (slug: string): Service => {
  const found = serviceBySlug(slug);
  if (!found) throw new Error(`There is no service "${slug}".`);
  return found;
};

/** The service in each language: where the language links lead. */
const alternatesOf = (item: Service) => Object.fromEntries(LOCALES.map((code) => [code, servicePath(item, code)])) as Record<Locale, string>;

export function ServicePage({ slug, locale }: { slug: string; locale: Locale }) {
  const item = service(slug);
  const { light, quote, contact } = DICTIONARIES[locale];
  const whatsapp = SOCIAL.whatsapp ? `${SOCIAL.whatsapp}?text=${encodeURIComponent(item.ctaWhats[locale])}` : null;
  const others = SERVICES.filter((other) => other.slug !== item.slug);

  return (
    <LightChrome locale={locale} alternates={alternatesOf(item)} onLight={false} whatsappMessage={item.ctaWhats[locale]}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serviceStructuredData(item, locale) }} />

      {/* The headline: the service, and what it is for. */}
      <section id="topo" className="mx-auto max-w-7xl scroll-mt-16 px-5 pt-14 pb-20 sm:px-8 lg:pt-24 lg:pb-24" data-service={item.slug}>
        <nav aria-label={light.service.trail} className={`${LABEL} text-[#100f0e]/50`}>
          <a href={LIGHT_PATH[locale]} className="hover:text-[#100f0e]">
            MilWeb
          </a>
          <span aria-hidden="true"> / </span>
          <span aria-current="page">{item.eyebrow[locale]}</span>
        </nav>
        <h1 className="mt-6 max-w-4xl text-[clamp(2.5rem,5.6vw,4.75rem)] leading-[1.02] font-semibold tracking-[-0.03em]">
          {item.title[locale]} <span className="text-[#c23b00]">{item.titleHighlight[locale]}</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#100f0e]/70">{item.sub[locale]}</p>
        <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
          {whatsapp && (
            <a href={whatsapp} className={BUTTON}>
              {contact.whatsapp} <span aria-hidden="true">↗</span>
            </a>
          )}
          <a href={`${LIGHT_PATH[locale]}#${light.anchors.work}`} className={QUIET_LINK}>
            {light.service.work} <span aria-hidden="true">→</span>
          </a>
        </div>
        <ul className="mt-10 grid max-w-xl grid-cols-2 gap-x-6 gap-y-3 text-sm text-[#100f0e]/70">
          {OFFICE.trust.map((trust) => (
            <li key={trust.en} className="flex items-center gap-2.5">
              <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 bg-[#ff4f00]" />
              {trust[locale]}
            </li>
          ))}
        </ul>
      </section>

      {/* What comes with it. */}
      <section className="border-t border-[#100f0e]/10 bg-white py-20 lg:py-24" data-section="benefits">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <h2 className={`${HEADING} max-w-2xl`}>{light.service.benefits}</h2>
          <ul className="mt-12 grid border-t border-l border-[#100f0e]/10 sm:grid-cols-2 lg:grid-cols-3">
            {item.benefits.map((benefit, at) => (
              <li key={benefit.title.en} className="border-r border-b border-[#100f0e]/10 p-7 lg:p-9">
                <span className="font-mono text-xs text-[#c23b00]">{two(at + 1)}</span>
                <h3 className="mt-4 text-xl font-semibold tracking-tight">{benefit.title[locale]}</h3>
                <p className="mt-2 leading-relaxed text-[#100f0e]/70">{benefit.desc[locale]}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* How it goes. */}
      <section className="bg-[#ebe6dd] py-20 lg:py-24" data-section="steps">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <h2 className={`${HEADING} max-w-2xl`}>{quote.process}</h2>
          <ol className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {item.steps.map((step, at) => (
              <li key={step.title.en} className="border-t-2 border-[#100f0e] pt-5">
                <span className="font-mono text-sm text-[#c23b00]">{two(at + 1)}</span>
                <h3 className="mt-3 text-xl font-semibold tracking-tight">{step.title[locale]}</h3>
                <p className="mt-2 leading-relaxed text-[#100f0e]/70">{step.desc[locale]}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Its questions, and the other services. */}
      <section className="mx-auto grid max-w-7xl gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20 lg:py-24" data-section="faq">
        <div>
          <h2 className={HEADING}>{light.service.faq}</h2>
          <div className="mt-8 border-t border-[#100f0e]/10">
            {item.faq.map((pair) => (
              <details key={pair.q.en} className="group border-b border-[#100f0e]/10" data-question={pair.q.en}>
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                  <h3>{pair.q[locale]}</h3>
                  <span aria-hidden="true" className="text-xl leading-none text-[#c23b00] transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="pb-5 leading-relaxed text-[#100f0e]/70">{pair.a[locale]}</p>
              </details>
            ))}
          </div>
        </div>
        <nav aria-label={light.service.others}>
          <h2 className="text-2xl font-semibold tracking-tight">{light.service.others}</h2>
          <ul className="mt-6 border-t border-[#100f0e]/10">
            {others.map((other) => (
              <li key={other.slug}>
                <a
                  href={servicePath(other, locale)}
                  className="group flex min-h-14 items-center justify-between gap-6 border-b border-[#100f0e]/10 py-4 font-semibold transition-colors hover:text-[#c23b00]"
                >
                  {other.label[locale]}
                  <span aria-hidden="true" className="text-[#c23b00] transition-transform group-hover:translate-x-1 motion-reduce:transition-none">
                    →
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </section>

      {/* The way to ask for it. */}
      <section className="bg-[#100f0e] py-20 text-[#f6f3ee] lg:py-24" data-section="contact">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <h2 className="max-w-3xl text-[clamp(2.2rem,5vw,4rem)] leading-[1.02] font-semibold tracking-[-0.03em]">{OFFICE.call.title[locale]}</h2>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[#f6f3ee]/70">{OFFICE.call.sub[locale]}</p>
          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5">
            {whatsapp && (
              <a href={whatsapp} className="inline-flex min-h-12 items-center gap-3 bg-[#ff4f00] px-7 text-sm font-semibold text-[#100f0e] transition-colors hover:bg-[#f6f3ee]">
                {contact.whatsapp} <span aria-hidden="true">↗</span>
              </a>
            )}
            <a
              href={`mailto:${OFFICE.email}`}
              className="inline-flex min-h-11 items-center text-sm font-semibold underline decoration-[#f6f3ee]/30 underline-offset-[6px] hover:decoration-[#ff4f00]"
            >
              {OFFICE.email}
            </a>
          </div>
        </div>
      </section>
    </LightChrome>
  );
}

/** A service page's title, description and its address in each language. */
export function serviceMetadata(slug: string, locale: Locale): Metadata {
  const item = service(slug);
  const title = `${item.metaTitle[locale]} | ${SITE.studio}`;
  const description = item.metaDescription[locale];
  const languages = { ...Object.fromEntries(LOCALES.map((code) => [HTML_LANG[code], servicePath(item, code)])), "x-default": servicePath(item, "pt") };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: servicePath(item, locale), languages },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      siteName: SITE.name,
      title,
      description,
      locale: OG_LOCALE[locale],
      ...(SITE.url
        ? { url: servicePath(item, locale), images: [{ url: SHARE_IMAGE.url, width: SHARE_IMAGE.width, height: SHARE_IMAGE.height, alt: title }] }
        : {}),
    },
    twitter: { card: SITE.url ? "summary_large_image" : "summary", title, description, ...(SITE.url ? { images: [SHARE_IMAGE.url] } : {}) },
  };
}
