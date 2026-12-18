import Image from "next/image";
import type { Metadata, Viewport } from "next";
import { ExperienceLink } from "@/components/ui/ExperienceLink";
import { LOUNGE_ANSWERS, LOUNGE_QUESTIONS } from "@/data/lounge";
import { CLIPS, OFFICE, worksOf, type Clip, type Work } from "@/data/portfolio";
import { SITE } from "@/data/site";
import { SOCIAL } from "@/data/social";
import { DICTIONARIES } from "@/i18n";
import { HTML_LANG, LOCALES, type Locale } from "@/i18n/config";
import { IMMERSIVE_PATH, LIGHT_PATH, LIGHT_SECTIONS, type LightSection } from "@/lib/experience-mode";
import { OG_LOCALE, SHARE_IMAGE } from "@/lib/share";

/**
 * MILWEB / LIGHT: a clean portfolio page, with no 3D, of what the studio makes for clients —
 * their sites on a computer and on a phone, the films made with them, what is delivered, how a
 * project goes, who does it, and the way to talk to him. Written by the server from the same
 * data as the building (portfolio.json, src/data) and the same dictionary: nothing here is
 * typed by hand, and nothing loads three.js, a canvas or an animation library. Its only script
 * is the link to the building, which remembers the choice (lib/experience-mode).
 *
 * It is light in both senses: paper and ink, the brand's own colours the other way round from
 * the building's night, with the signal orange kept for what is to be pressed.
 */

/**
 * Work made for a client, as the data says it: a client (named or not), or a status that calls
 * it a commercial proposal, a pre-sale demo or a client won from a demo. The light site writes
 * these statuses in Portuguese first, so that is the one read.
 */
const FOR_CLIENTS = /proposta comercial|pré-venda|cliente/i;
export const isForClients = (work: Work) => work.client !== null || FOR_CLIENTS.test(work.status?.pt ?? "");

/** The projects made for clients, in the order the projects floor hangs them. */
export const CLIENT_WORK: readonly Work[] = worksOf("projects").filter(isForClients);

/** The project the building itself features (it hangs in front of the lifts): the page's spotlight. */
export const FEATURED_WORK: Work | null = worksOf("projects").find((work) => work.featured) ?? null;

/** The films made with those projects (each work names its own), in the programme's order. */
export const CLIENT_FILMS: readonly Clip[] = CLIPS.filter((clip) => CLIENT_WORK.some((work) => work.films.includes(clip.slug)));

/** The project the opening shows on its computer and phone: the one whose demo won the client. */
const OPENING = CLIENT_WORK.find((work) => work.slug === "mabrouk-zanzibar") ?? CLIENT_WORK[0];

/** The page's paper, a little lighter than the building's ivory so that the screenshots stand out. */
const PAPER = "#f6f3ee";

const two = (value: number) => String(value).padStart(2, "0");

/** A label over a heading: mono, small, wide. */
const LABEL = "font-mono text-[0.6875rem] uppercase tracking-[0.2em]";
/** The call to action: ink that turns signal on intent. */
const BUTTON =
  "inline-flex min-h-12 items-center gap-3 bg-[#100f0e] px-6 text-sm font-semibold text-[#f6f3ee] transition-colors duration-300 hover:bg-[#ff4f00] focus-visible:bg-[#ff4f00]";
const QUIET_LINK =
  "inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#100f0e] underline decoration-[#100f0e]/25 underline-offset-[6px] transition-colors hover:decoration-[#ff4f00]";

/** A site as two screens: the computer's, framed, and the phone's over its corner. */
function Screens({ work, desktopAlt, phoneAlt, eager = false }: { work: Work; desktopAlt: string; phoneAlt: string; eager?: boolean }) {
  const desktop = work.devices?.desktop ?? work.image;
  const phone = work.devices?.phone ?? null;
  if (!desktop) return null;
  const loading = eager ? "eager" : "lazy";
  return (
    <div className="relative pr-[9%] pb-[7%]">
      <div className="overflow-hidden rounded-[10px] border border-[#100f0e]/15 bg-white shadow-[0_30px_60px_-30px_rgb(16_15_14/0.45)]">
        <div className="flex h-6 items-center gap-1.5 border-b border-[#100f0e]/10 px-3" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-[#100f0e]/15" />
          <span className="h-2 w-2 rounded-full bg-[#100f0e]/15" />
          <span className="h-2 w-2 rounded-full bg-[#100f0e]/15" />
        </div>
        <Image
          src={desktop}
          alt={desktopAlt}
          width={1200}
          height={750}
          sizes="(min-width: 1024px) 50vw, 100vw"
          unoptimized
          loading={loading}
          fetchPriority={eager ? "high" : undefined}
          className="block h-auto w-full"
        />
      </div>
      {phone && (
        <div className="absolute right-0 bottom-0 w-[24%] overflow-hidden rounded-[18px] border-[5px] border-[#100f0e] bg-[#100f0e] shadow-[0_24px_40px_-18px_rgb(16_15_14/0.55)]">
          <Image src={phone} alt={phoneAlt} width={480} height={1040} sizes="15vw" unoptimized loading={loading} className="block h-auto w-full rounded-[12px]" />
        </div>
      )}
    </div>
  );
}

export function LightPage({ locale }: { locale: Locale }) {
  const words = DICTIONARIES[locale];
  const { light, exhibit, contact, social, index, lounge, quote, studio } = words;
  const id = (section: LightSection) => light.anchors[section];
  const whatsapp = SOCIAL.whatsapp ? `${SOCIAL.whatsapp}?text=${encodeURIComponent(contact.message(""))}` : null;
  const [featured, ...rest] = CLIENT_WORK;
  const featuredFilm = FEATURED_WORK ? CLIPS.find((clip) => FEATURED_WORK.films.includes(clip.slug)) : undefined;

  const languages = (
    <ul className="flex items-center gap-3" aria-label={light.languages}>
      {LOCALES.map((code) => (
        <li key={code}>
          <a
            href={LIGHT_PATH[code]}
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
          <a href={`#${id(section)}`} className="inline-flex min-h-11 items-center text-sm font-medium text-[#100f0e]/70 transition-colors hover:text-[#100f0e]">
            {light.sections[section]}
          </a>
        </li>
      ))}
    </ul>
  );

  const toBuilding = (className: string) => (
    <ExperienceLink to="immersive" href={IMMERSIVE_PATH[locale]} className={className} testId="light-immersive">
      {light.immersive} ↗
    </ExperienceLink>
  );

  /** Whose a piece is, or what kind of job it was, and its year: one short line. */
  const facts = (work: Work) =>
    [
      work.client === true ? exhibit.unnamedClient : work.client ? exhibit.client(work.client) : (work.status?.[locale].split("·")[0]?.trim() ?? null),
      work.year,
    ]
      .filter(Boolean)
      .join(" · ");

  const project = (work: Work, wide = false) => (
    <article key={work.slug} className={wide ? "grid items-center gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16" : ""} data-work={work.slug}>
      <div className="rounded-[14px] bg-[#ebe6dd] p-[6%]">
        <Screens work={work} desktopAlt={light.desktop(work.title)} phoneAlt={light.phone(work.title)} />
      </div>
      <div className={wide ? "" : "mt-6"}>
        <p className={`${LABEL} leading-relaxed text-[#100f0e]/50`}>{facts(work)}</p>
        <h3 className={`mt-3 font-semibold tracking-tight text-[#100f0e] ${wide ? "text-4xl" : "text-2xl"}`}>{work.title}</h3>
        {work.metric && <p className="mt-2 text-sm font-semibold text-[#c23b00]">{work.metric[locale]}</p>}
        <p className="mt-3 max-w-xl leading-relaxed text-[#100f0e]/70">{work.tagline[locale]}</p>
        {wide && work.result && <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#100f0e]/70">{work.result[locale]}</p>}
        {work.note && <p className="mt-3 max-w-xl text-xs leading-relaxed text-[#100f0e]/50">{work.note[locale]}</p>}
        {work.live && (
          <p className="mt-4">
            <a href={work.live} className={QUIET_LINK}>
              {exhibit.visit} <span aria-hidden="true">↗</span>
            </a>
          </p>
        )}
      </div>
    </article>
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
          <a href="#topo" className="hq-wordmark text-[1.15rem] text-[#100f0e]" aria-label={`${SITE.studio} · ${light.name}`}>
            MilWeb
          </a>
          <nav aria-label={light.menu} className="hidden lg:block">
            {menu}
          </nav>
          <div className="hidden items-center gap-6 lg:flex">
            {languages}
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
        {/* The opening: what the studio does for a business, and one of the sites that won a client. */}
        <section
          id="topo"
          className="mx-auto grid max-w-7xl scroll-mt-16 items-center gap-12 px-5 pt-14 pb-20 sm:px-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:gap-16 lg:pt-24 lg:pb-28"
        >
          <div>
            <p className={`${LABEL} text-[#100f0e]/50`}>{light.kicker}</p>
            <h1 className="mt-6 text-[clamp(2.5rem,5.6vw,4.75rem)] leading-[1.02] font-semibold tracking-[-0.03em]">
              {OFFICE.headline?.[locale] ?? words.meta.title}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#100f0e]/70">{OFFICE.subtitle[locale]}</p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              {whatsapp && (
                <a href={whatsapp} className={BUTTON}>
                  {contact.whatsapp} <span aria-hidden="true">↗</span>
                </a>
              )}
              <a href={`#${id("work")}`} className={QUIET_LINK}>
                {light.seeWork} <span aria-hidden="true">↓</span>
              </a>
            </div>
            <ul className="mt-10 grid max-w-xl grid-cols-2 gap-x-6 gap-y-3 text-sm text-[#100f0e]/70">
              {OFFICE.trust.map((item) => (
                <li key={item.en} className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 bg-[#ff4f00]" />
                  {item[locale]}
                </li>
              ))}
            </ul>
          </div>
          {OPENING && (
            <figure>
              <Screens work={OPENING} desktopAlt={light.desktop(OPENING.title)} phoneAlt={light.phone(OPENING.title)} eager />
              <figcaption className={`${LABEL} mt-5 text-[#100f0e]/50`}>
                {OPENING.title}
                {OPENING.metric ? ` · ${OPENING.metric[locale]}` : ""}
              </figcaption>
            </figure>
          )}
        </section>

        {/* The spotlight: the project the building features, on the night of the building's own colours. */}
        {FEATURED_WORK && (
          <section aria-labelledby="destaque" className="bg-[#100f0e] py-20 text-[#f6f3ee] lg:py-28" data-section="featured" data-work={FEATURED_WORK.slug}>
            <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
              <Screens work={FEATURED_WORK} desktopAlt={light.desktop(FEATURED_WORK.title)} phoneAlt={light.phone(FEATURED_WORK.title)} />
              <div>
                <h2 id="destaque" className={`${LABEL} text-[#ff4f00]`}>
                  {light.featured}
                </h2>
                <h3 className="mt-6 text-[clamp(2.6rem,5vw,4.25rem)] leading-[1] font-semibold tracking-[-0.03em]">{FEATURED_WORK.title}</h3>
                {FEATURED_WORK.status && <p className={`${LABEL} mt-4 leading-relaxed text-[#f6f3ee]/50`}>{FEATURED_WORK.status[locale]}</p>}
                {FEATURED_WORK.metric && <p className="mt-5 font-semibold text-[#ff4f00]">{FEATURED_WORK.metric[locale]}</p>}
                <p className="mt-3 text-lg leading-relaxed text-[#f6f3ee]/85">{FEATURED_WORK.tagline[locale]}</p>
                {FEATURED_WORK.result && <p className="mt-4 leading-relaxed text-[#f6f3ee]/65">{FEATURED_WORK.result[locale]}</p>}
                <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
                  {FEATURED_WORK.live && (
                    <a
                      href={FEATURED_WORK.live}
                      className="inline-flex min-h-12 items-center gap-3 bg-[#f6f3ee] px-6 text-sm font-semibold text-[#100f0e] transition-colors hover:bg-[#ff4f00]"
                    >
                      {exhibit.visit} <span aria-hidden="true">↗</span>
                    </a>
                  )}
                  {featuredFilm?.video && (
                    <a
                      href={featuredFilm.video}
                      className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline decoration-[#f6f3ee]/30 underline-offset-[6px] hover:decoration-[#ff4f00]"
                    >
                      {index.watch} <span aria-hidden="true">↗</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* The work made for clients: the first large, the rest two by two. */}
        <section id={id("work")} className="scroll-mt-16 border-t border-[#100f0e]/10 bg-white py-20 lg:py-28" data-section="work">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <header className="max-w-2xl">
              <p className={`${LABEL} text-[#c23b00]`}>{light.sections.work}</p>
              <h2 className="mt-4 text-[clamp(2rem,4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.025em]">{light.work.title}</h2>
              <p className="mt-4 text-lg leading-relaxed text-[#100f0e]/70">{light.work.line}</p>
            </header>
            {featured && <div className="mt-14">{project(featured, true)}</div>}
            <div className="mt-20 grid gap-x-10 gap-y-16 md:grid-cols-2">{rest.map((work) => project(work))}</div>

            {CLIENT_FILMS.length > 0 && (
              <section className="mt-24 border-t border-[#100f0e]/10 pt-14" data-films="clients">
                <h3 className="text-2xl font-semibold tracking-tight">{light.films.title}</h3>
                <p className="mt-2 max-w-2xl text-[#100f0e]/70">{light.films.line}</p>
                <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
                  {CLIENT_FILMS.map((clip) => (
                    <li key={clip.slug} data-clip={clip.slug}>
                      <a href={clip.video ?? undefined} className="group block">
                        {clip.image && (
                          // Upright and wide films side by side: each in the same frame, whole, on black.
                          <span className="relative block aspect-[4/5] overflow-hidden rounded-[10px] bg-[#100f0e]">
                            <Image
                              src={clip.image}
                              alt={light.poster(clip.title[locale])}
                              fill
                              sizes="(min-width: 1024px) 22vw, 45vw"
                              unoptimized
                              className="object-contain transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                            />
                          </span>
                        )}
                        <span className="mt-4 block leading-snug font-semibold">{clip.title[locale]}</span>
                        <span className={`${LABEL} mt-2 block leading-relaxed text-[#100f0e]/50`}>
                          {[clip.duration ? light.duration(clip.duration) : null, clip.sound ? studio.sound.on : studio.sound.off].filter(Boolean).join(" · ")}
                          {" · "}
                          <span className="whitespace-nowrap text-[#100f0e] group-hover:text-[#c23b00]">{studio.watch} ↗</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </section>

        {/* What a business gets. */}
        <section id={id("services")} className="mx-auto max-w-7xl scroll-mt-16 px-5 py-20 sm:px-8 lg:py-28" data-section="services">
          <p className={`${LABEL} text-[#c23b00]`}>{light.sections.services}</p>
          <h2 className="mt-4 max-w-2xl text-[clamp(2rem,4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.025em]">{contact.delivers}</h2>
          <ul className="mt-12 grid border-t border-l border-[#100f0e]/10 sm:grid-cols-2 lg:grid-cols-3">
            {OFFICE.deliverables.map((item, at) => (
              <li key={item.title.en} className="border-r border-b border-[#100f0e]/10 p-7 lg:p-9">
                <span className="font-mono text-xs text-[#c23b00]">{two(at + 1)}</span>
                <p className="mt-4 text-xl font-semibold tracking-tight">{item.title[locale]}</p>
                <p className="mt-2 leading-relaxed text-[#100f0e]/70">{item.description[locale]}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* How a project goes. */}
        <section id={id("process")} className="scroll-mt-16 bg-[#ebe6dd] py-20 lg:py-28" data-section="process">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <p className={`${LABEL} text-[#c23b00]`}>{light.sections.process}</p>
            <h2 className="mt-4 max-w-2xl text-[clamp(2rem,4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.025em]">{quote.process}</h2>
            <ol className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
              {OFFICE.process.map((step) => (
                <li key={step.n} className="border-t-2 border-[#100f0e] pt-5">
                  <span className="font-mono text-sm text-[#c23b00]">{step.n}</span>
                  <p className="mt-3 text-xl font-semibold tracking-tight">{step.title[locale]}</p>
                  <p className="mt-2 leading-relaxed text-[#100f0e]/70">{step.description[locale]}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Who does it, and what he answers before anyone hires him. */}
        <section id={id("about")} className="mx-auto max-w-7xl scroll-mt-16 px-5 py-20 sm:px-8 lg:py-28" data-section="about">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
            <div>
              <p className={`${LABEL} text-[#c23b00]`}>{light.sections.about}</p>
              <h2 className="mt-4 text-[clamp(2rem,4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.025em]">{OFFICE.about.title[locale]}</h2>
              <div className="mt-8 flex items-center gap-5">
                {OFFICE.avatar && (
                  <Image src={OFFICE.avatar} alt={SITE.person} width={256} height={256} unoptimized className="h-20 w-20 rounded-full object-cover" />
                )}
                <div>
                  <p className="text-lg font-semibold">{SITE.person}</p>
                  <p className="text-sm text-[#100f0e]/60">{index.founder}</p>
                  <p className="text-sm text-[#100f0e]/60">{OFFICE.location[locale]}</p>
                </div>
              </div>
              <p className="mt-8 text-lg leading-relaxed text-[#100f0e]/80">{OFFICE.about.body[locale]}</p>
              <p className="mt-8 border-l-2 border-[#ff4f00] pl-4 text-sm leading-relaxed text-[#100f0e]/70">
                {light.immersiveLine} {toBuilding("font-semibold text-[#100f0e] underline decoration-[#ff4f00] underline-offset-4")}
              </p>
            </div>
            <div>
              <h3 className="text-2xl font-semibold tracking-tight">{index.questions}</h3>
              <div className="mt-6 border-t border-[#100f0e]/10">
                {LOUNGE_QUESTIONS.map((question) => {
                  const { text, steps } = LOUNGE_ANSWERS[question];
                  if (!text && steps.length === 0) return null;
                  return (
                    <details key={question} className="group border-b border-[#100f0e]/10" data-question={question}>
                      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                        {lounge.questions[question]}
                        <span aria-hidden="true" className="text-xl leading-none text-[#c23b00] transition-transform group-open:rotate-45">
                          +
                        </span>
                      </summary>
                      <div className="pb-5 text-[#100f0e]/70">
                        {text && <p className="leading-relaxed">{text[locale]}</p>}
                        {steps.length > 0 && (
                          <ol className="space-y-2 leading-relaxed">
                            {steps.map((step) => (
                              <li key={step.n}>
                                <span className="font-mono text-xs text-[#c23b00]">{step.n}</span>{" "}
                                <span className="font-semibold text-[#100f0e]">{step.title[locale]}</span>: {step.description[locale]}
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    </details>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* The way to talk to him: the one dark block of the page. */}
        <section id={id("contact")} className="scroll-mt-16 bg-[#100f0e] py-20 text-[#f6f3ee] lg:py-28" data-section="contact">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <p className={`${LABEL} text-[#ff4f00]`}>{light.sections.contact}</p>
            <h2 className="mt-4 max-w-3xl text-[clamp(2.2rem,5vw,4rem)] leading-[1.02] font-semibold tracking-[-0.03em]">{OFFICE.call.title[locale]}</h2>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[#f6f3ee]/70">{OFFICE.call.sub[locale]}</p>
            <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5" data-testid="light-contact">
              {whatsapp && (
                <a
                  href={whatsapp}
                  className="inline-flex min-h-12 items-center gap-3 bg-[#ff4f00] px-7 text-sm font-semibold text-[#100f0e] transition-colors hover:bg-[#f6f3ee]"
                >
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
            <ul className="mt-12 flex flex-wrap gap-x-8 gap-y-2 border-t border-[#f6f3ee]/15 pt-6">
              {(["linkedin", "github", "instagram", "youtube"] as const).map((network) =>
                SOCIAL[network] ? (
                  <li key={network}>
                    <a href={SOCIAL[network]!} className={`${LABEL} inline-flex min-h-11 items-center text-[#f6f3ee]/70 hover:text-[#ff4f00]`}>
                      {social.networks[network].name} ↗
                    </a>
                  </li>
                ) : null,
              )}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#100f0e]/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className="flex items-baseline gap-3">
            <span className="hq-wordmark text-base">MilWeb</span>
            <span className={`${LABEL} text-[#100f0e]/50`}>{light.name}</span>
          </p>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-1">
            {languages}
            {toBuilding(`${LABEL} inline-flex min-h-11 items-center text-[#100f0e]/70 hover:text-[#100f0e]`)}
            <a href="#topo" className={`${LABEL} inline-flex min-h-11 items-center text-[#100f0e]/70 hover:text-[#100f0e]`}>
              {light.top} ↑
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** The Light version is paper, not night: the browser's own chrome follows it. */
export const lightViewport: Viewport = {
  themeColor: PAPER,
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/** Title, description and the links between the three Light pages. */
export function lightMetadata(locale: Locale): Metadata {
  const words = DICTIONARIES[locale].light.meta;
  return {
    title: { absolute: words.title },
    description: words.description,
    alternates: {
      canonical: LIGHT_PATH[locale],
      languages: { ...Object.fromEntries(LOCALES.map((code) => [HTML_LANG[code], LIGHT_PATH[code]])), "x-default": LIGHT_PATH.pt },
    },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      siteName: SITE.name,
      title: words.title,
      description: words.description,
      locale: OG_LOCALE[locale],
      ...(SITE.url
        ? { url: LIGHT_PATH[locale], images: [{ url: SHARE_IMAGE.url, width: SHARE_IMAGE.width, height: SHARE_IMAGE.height, alt: words.title }] }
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
