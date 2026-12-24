import { CLIPS, FILM_SECTIONS, FILMS, OFFICE, worksOf, type Work } from "@/data/portfolio";
import { SITE } from "@/data/site";
import { stageOf } from "@/data/stage";
import { LOUNGE_ANSWERS, LOUNGE_QUESTIONS } from "@/data/lounge";
import { SOCIAL } from "@/data/social";
import { SERVICES, servicePath } from "@/data/services";
import { LIGHT_PATH } from "@/lib/experience-mode";
import { EXAMPLE_LINES } from "@/game/python/mass";
import { FLOORS } from "@/game/world/places";
import { MusicCredit } from "@/components/interface/MusicCredit";
import { ModelCredit } from "@/components/interface/ModelCredit";
import { BRAIN_MODEL } from "@/data/models";
import { DICTIONARIES } from "@/i18n";
import type { Locale } from "@/i18n/config";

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
  const { exhibit, contact, floors, lift, memorial, sentences, index, social, lounge } = words;
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(contact.message(""))}`;

  const piece = (work: Work) => (
    <li key={work.slug} className="border-b border-line py-6">
      <h4 className="font-display text-lg font-semibold tracking-tight text-paper">{work.title}</h4>
      <p className="hq-label mt-2 text-smoke">
        {work.client === true ? exhibit.unnamedClient : work.client ? exhibit.client(work.client) : (work.kind ?? "")}
        {work.year ? ` · ${work.year}` : ""}
        {/* What the light site says the piece is: delivered, a proposal, a demo, a study. */}
        {work.status ? ` · ${work.status[locale]}` : ""}
      </p>
      <p className="mt-3 text-paper">{work.tagline[locale]}</p>
      {work.note && <p className="mt-3 border-l border-signal-deep pl-4 text-sm text-ash">{work.note[locale]}</p>}
      {/* A fan's or an independent concept about somebody else's brand says so, as its screen does. */}
      {work.unofficial && <p className="mt-3 border-l border-signal-deep pl-4 text-sm text-ash">{exhibit.concept}</p>}
      {work.summary && <p className="mt-3 text-sm leading-relaxed">{work.summary[locale]}</p>}
      {/* The decision its stage lets one try (Projects floor), in a sentence. */}
      {stageOf(work.slug) && <p className="mt-3 text-sm leading-relaxed text-paper">{stageOf(work.slug)!.context[locale]}</p>}
      <dl className="mt-4 space-y-3 text-sm leading-relaxed">
        {work.problem && (
          <div>
            <dt className="hq-label text-smoke">{exhibit.problem}</dt>
            <dd className="mt-1">{work.problem[locale]}</dd>
          </div>
        )}
        {work.result && (
          <div>
            <dt className="hq-label text-smoke">{exhibit.result}</dt>
            <dd className="mt-1">{work.result[locale]}</dd>
          </div>
        )}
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
      </p>
    </li>
  );

  return (
    <article className="mx-auto w-full max-w-3xl text-ash" data-testid="site-index">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-paper sm:text-4xl">
        {`${index.name}: ${index.what}`}
      </h1>
      {/* Who, what and where, before anything else: the answer to "who is behind this?". */}
      <p className="mt-4 text-paper" data-testid="index-who">
        <strong className="font-semibold">{SITE.person}</strong> · {OFFICE.role[locale]} · {OFFICE.location[locale]} · {index.founder}
      </p>
      <p className="mt-4 text-lg leading-relaxed">{words.meta.description}</p>
      <p className="mt-3 leading-relaxed">{index.intro}</p>
      {/* The same studio without the 3D, and each service on its own page. */}
      <p className="mt-3 leading-relaxed" data-testid="index-light">
        <a href={LIGHT_PATH[locale]} className="hq-link text-paper underline underline-offset-4">
          {words.light.name}
        </a>
        {SERVICES.map((service) => (
          <span key={service.slug}>
            {" · "}
            <a href={servicePath(service, locale)} className="hq-link underline underline-offset-4">
              {service.label[locale]}
            </a>
          </span>
        ))}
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

          {(floor.id === "projects" || floor.id === "sketches" || floor.id === "lab") && (
            <ul className="mt-2">{worksOf(floor.id).map(piece)}</ul>
          )}

          {/* The Lab's exercise, as it reads with no scene and no interpreter: two lines of code and an example written out. */}
          {floor.id === "lab" && (
            <section className="mt-6" data-index="hole">
              <h4 className="hq-label text-signal">{index.hole.title}</h4>
              <p className="mt-2 text-sm leading-relaxed">{index.hole.line}</p>
              <pre className="mt-3 overflow-x-auto border-l border-signal-deep pl-4 font-mono text-sm text-paper">
                <code>{EXAMPLE_LINES}</code>
              </pre>
              <p className="mt-3 text-sm leading-relaxed">{index.hole.example}</p>
            </section>
          )}

          {/* Project Genesis: a concept in planning, said as one — a note, not a seventh experiment. */}
          {floor.id === "lab" && (
            <p className="mt-6 text-sm leading-relaxed" data-index="genesis">
              {words.genesis.note}
            </p>
          )}
          {floor.id === "lab" && (
            <p className="mt-6 text-sm leading-relaxed" data-index="neural">
              {words.neural.note}
            </p>
          )}

          {floor.id === "media" && (
            <>
              {/* The skill the films are made with, public on GitHub. */}
              <p className="mt-3 text-sm">
                {words.film.skill}{" "}
                <a href={FILMS.skill.url} className="hq-link text-paper">
                  {FILMS.skill.name}
                </a>
                : {FILMS.skill.description[locale]}
              </p>
              {FILM_SECTIONS.map((section) => (
                <section key={section} className="mt-6">
                  <h4 className="hq-label text-signal">{words.film.sections[section]}</h4>
                  <ul className="mt-2">
                    {CLIPS.filter((clip) => clip.section === section).map((clip) => (
                      <li key={clip.slug} className="border-b border-line py-6">
                        <h4 className="font-display text-lg font-semibold tracking-tight text-paper">{clip.title[locale]}</h4>
                        {clip.tags.length > 0 && (
                          <p className="hq-label mt-2 text-smoke">{clip.tags.map((tag) => tag[locale]).join(" · ")}</p>
                        )}
                        <p className="mt-3 text-sm leading-relaxed">{clip.description[locale]}</p>
                        {clip.unofficial && <p className="mt-3 border-l border-signal-deep pl-4 text-sm text-ash">{exhibit.concept}</p>}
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
                </section>
              ))}
            </>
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
              <h4 className="hq-label mt-8 text-smoke">{words.light.sections.services}</h4>
              <ul className="mt-2" data-testid="index-services">
                {SERVICES.map((service) => (
                  <li key={service.slug} className="border-b border-line py-4">
                    <a href={servicePath(service, locale)} className="hq-link font-display font-semibold tracking-tight text-paper">
                      {service.label[locale]}
                    </a>
                    <p className="mt-1 text-sm leading-relaxed">{service.metaDescription[locale]}</p>
                  </li>
                ))}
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

              {/* What the lounge answers, as the light site says it; a question it has not answered
                  is not written here. */}
              <h4 className="hq-label mt-8 text-smoke">{index.questions}</h4>
              <div className="mt-2" data-testid="index-questions">
                {LOUNGE_QUESTIONS.map((question) => {
                  const { text, steps } = LOUNGE_ANSWERS[question];
                  if (!text && steps.length === 0) return null;
                  return (
                    <section key={question} className="border-b border-line py-4" data-question={question}>
                      <h5 className="font-display font-semibold tracking-tight text-paper">{lounge.questions[question]}</h5>
                      {text && <p className="mt-2 text-sm leading-relaxed">{text[locale]}</p>}
                      {steps.length > 0 && (
                        <ol className="mt-2 space-y-2 text-sm leading-relaxed">
                          {steps.map((step) => (
                            <li key={step.n}>
                              <span className="font-mono text-xs text-signal">{step.n}</span>{" "}
                              <span className="text-paper">{step.title[locale]}</span>
                              {" — "}
                              {step.description[locale]}
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      ))}

      <MusicCredit label={words.music.credit} className="mt-12 border-t border-line pt-6 text-xs text-smoke" testId="index-music" />
      <ModelCredit words={words.atelier.macaw.credit} className="mt-2 text-xs text-smoke" testId="index-macaw" />
      <ModelCredit words={words.neural.credit} model={BRAIN_MODEL} className="mt-2 text-xs text-smoke" testId="index-brain" />
    </article>
  );
}
