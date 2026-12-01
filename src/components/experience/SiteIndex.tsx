import { CLIPS, OFFICE, worksOf, type Work } from "@/data/portfolio";
import { SITE } from "@/data/site";
import { SOCIAL } from "@/data/social";
import { FLOORS } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { PREFIX, type Locale } from "@/i18n/config";

const two = (value: number) => String(value).padStart(2, "0");

/**
 * The building as a page of text, written by the server: every floor, every piece on its walls,
 * and how to reach Rick. The 3D scene shows nothing that is not here. It is what a screen
 * reader and a search engine read, and what is on the screen where there is no 3D at all
 * (see Experience: hidden while the scene runs, shown by StaticFallback and without JavaScript).
 *
 * Nothing here is written by hand: the words are the interface's own, and the works come from
 * portfolio.json, which `npm run content:sync` copies from the light site.
 */
export function SiteIndex({ locale }: { locale: Locale }) {
  const words = DICTIONARIES[locale];
  const { exhibit, contact, floors, lift, memorial, sentences, index, social } = words;
  const light = `${SITE.classicUrl}${PREFIX[locale]}`;
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(contact.message(""))}`;

  const piece = (work: Work) => (
    <li key={work.slug} className="border-b border-line py-6">
      <h4 className="font-display text-lg font-semibold tracking-tight text-paper">{work.title}</h4>
      <p className="hq-label mt-2 text-smoke">
        {work.client === true ? exhibit.unnamedClient : work.client ? exhibit.client(work.client) : (work.kind ?? "")}
        {work.year ? ` · ${work.year}` : ""}
      </p>
      <p className="mt-3 text-paper">{work.tagline[locale]}</p>
      <dl className="mt-4 space-y-3 text-sm leading-relaxed">
        <div>
          <dt className="hq-label text-smoke">{exhibit.problem}</dt>
          <dd className="mt-1">{work.problem[locale]}</dd>
        </div>
        <div>
          <dt className="hq-label text-smoke">{exhibit.result}</dt>
          <dd className="mt-1">{work.result[locale]}</dd>
        </div>
        <div>
          <dt className="hq-label text-smoke">{exhibit.stack}</dt>
          <dd className="mt-1 font-mono text-xs text-paper">{work.stack.join(" · ")}</dd>
        </div>
      </dl>
      <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
        {work.live && (
          <a href={work.live} className="hq-label hq-link inline-flex min-h-11 items-center">
            {exhibit.visit} ↗
          </a>
        )}
        <a href={`${light}/work/${work.slug}`} className="hq-label hq-link inline-flex min-h-11 items-center">
          {exhibit.caseStudy} ↗
        </a>
      </p>
    </li>
  );

  return (
    <article className="mx-auto w-full max-w-3xl text-ash" data-testid="site-index">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-paper sm:text-4xl">{SITE.name}</h1>
      <p className="mt-4 text-lg leading-relaxed">{words.meta.description}</p>
      <p className="mt-3 leading-relaxed">{index.intro}</p>
      <p className="mt-6">
        <a href={light} className="hq-action" data-testid="index-light">
          {index.light} <span aria-hidden="true">↗</span>
        </a>
      </p>

      <h2 className="hq-label mt-12 text-smoke">{index.title}</h2>

      <section className="mt-6 border-t border-line pt-6">
        <h3 className="font-display text-xl font-semibold tracking-tight text-paper">
          <span className="font-mono text-signal">{lift.groundMark}</span> {lift.ground}
        </h3>
        <p className="mt-2">{lift.groundLine}</p>
        {/* The sentences on the lobby's walls, in the order they were said. */}
        {[sentences.turing, memorial, sentences.ng, sentences.huang].map((sentence) => (
          <figure key={sentence.author} className="mt-5 border-l border-signal-deep pl-4" data-sentence={sentence.author}>
            <blockquote className="text-paper">{sentence.quote}</blockquote>
            {sentence.original && (
              <p className="mt-2 text-sm" lang="en">
                {sentence.original}
              </p>
            )}
            <figcaption className="mt-2 text-sm">
              {sentence.author} · {sentence.source}
            </figcaption>
          </figure>
        ))}
      </section>

      {FLOORS.map((floor) => (
        <section key={floor.id} className="mt-10 border-t border-line pt-6" data-floor={floor.id}>
          <h3 className="font-display text-xl font-semibold tracking-tight text-paper">
            <span className="font-mono text-signal" aria-hidden="true">
              {two(floor.level)}
            </span>{" "}
            <span className="sr-only">{lift.level(two(floor.level))}: </span>
            {floors[floor.id].name}
          </h3>
          <p className="mt-2">{floors[floor.id].line}</p>

          {floor.id === "sketches" && <p className="mt-3 text-sm">{exhibit.concept}</p>}
          {(floor.id === "projects" || floor.id === "sketches" || floor.id === "lab") && (
            <ul className="mt-2">{worksOf(floor.id).map(piece)}</ul>
          )}

          {floor.id === "media" && (
            <ul className="mt-2">
              {CLIPS.map((clip) => (
                <li key={clip.slug} className="border-b border-line py-6">
                  <h4 className="font-display text-lg font-semibold tracking-tight text-paper">{clip.title[locale]}</h4>
                  <p className="hq-label mt-2 text-smoke">{clip.tags.map((tag) => tag[locale]).join(" · ")}</p>
                  <p className="mt-3 text-sm leading-relaxed">{clip.description[locale]}</p>
                  {clip.video && (
                    <p className="mt-3">
                      <a href={clip.video} className="hq-label hq-link inline-flex min-h-11 items-center">
                        {index.watch} ↗
                      </a>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {floor.id === "office" && (
            <div className="mt-5" data-testid="index-contact">
              <p className="font-display text-lg font-semibold tracking-tight text-paper">{SITE.person}</p>
              <p className="hq-label mt-2">{OFFICE.location[locale]}</p>
              {OFFICE.headline && <p className="mt-4 text-paper">{OFFICE.headline[locale]}</p>}
              <p className="mt-2 leading-relaxed">{OFFICE.subtitle[locale]}</p>
              <p className="mt-4 leading-relaxed">{contact.lead}</p>
              <ul className="mt-4 flex flex-col items-start">
                <li>
                  <a href={whatsapp} className="hq-label hq-link inline-flex min-h-11 items-center">
                    {contact.whatsapp} ↗
                  </a>
                </li>
                <li>
                  <a href={`mailto:${OFFICE.email}`} className="hq-label hq-link inline-flex min-h-11 items-center">
                    {contact.email} · {OFFICE.email}
                  </a>
                </li>
                <li>
                  <a href={OFFICE.linkedin} className="hq-label hq-link inline-flex min-h-11 items-center">
                    {contact.linkedin} ↗
                  </a>
                </li>
                <li>
                  <a href={OFFICE.github} className="hq-label hq-link inline-flex min-h-11 items-center">
                    {contact.github} ↗
                  </a>
                </li>
                {(["instagram", "youtube"] as const).map((id) =>
                  SOCIAL[id] ? (
                    <li key={id}>
                      <a href={SOCIAL[id]} className="hq-label hq-link inline-flex min-h-11 items-center">
                        {social.networks[id].name} ↗
                      </a>
                    </li>
                  ) : null,
                )}
              </ul>
              <h4 className="hq-label mt-8 text-smoke">{contact.delivers}</h4>
              <ul className="mt-2">
                {OFFICE.deliverables.map((item) => (
                  <li key={item.title.en} className="border-b border-line py-4">
                    <p className="font-display font-semibold tracking-tight text-paper">{item.title[locale]}</p>
                    <p className="mt-1 text-sm leading-relaxed">{item.description[locale]}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ))}
    </article>
  );
}

/**
 * Who is behind the building, as structured data. The address of this site goes in only once
 * it has one; no street address is given, because the studio works remotely and has none.
 */
export function personJsonLd(locale: Locale): string {
  const data = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: SITE.person,
    description: OFFICE.subtitle[locale],
    email: `mailto:${OFFICE.email}`,
    sameAs: [OFFICE.github, OFFICE.linkedin],
    worksFor: { "@type": "Organization", name: SITE.studio, url: SITE.classicUrl },
    ...(SITE.url ? { url: `${SITE.url}${PREFIX[locale]}` } : {}),
  };
  // A "<" inside the JSON must not be able to close the script element it sits in.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
