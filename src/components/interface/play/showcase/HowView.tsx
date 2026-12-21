"use client";

import { useEffect, useRef } from "react";
import { OFFICE, type Work } from "@/data/portfolio";
import { pieceBySlug, techByName, techId } from "@/data/tech";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useSettings } from "@/store/settings";
import { Cover } from "./Pictures";

/**
 * How an experiment was made: for a while it takes the panel's place — the experiment waits
 * behind it as it was. A picture of it, what was hard, what was decided, and what can be seen
 * of it; under them what it was made with (each technology with the count of pieces of the
 * house that use it, from the data), its address where it has one, and the way to a project of
 * one's own. Nothing here leads to the pit: it is where the black hole is made, and the black
 * hole's own way there is on its panel (Rick, 20 Dec 2026). What was hard and what
 * was decided are written in the dictionary from what the catalogue says; what can be seen is
 * the catalogue's own account, word for word. It scrolls inside itself when it has to, and
 * nowhere else in the gallery does.
 */
export function HowView({ work, name, onBack }: { work: Work; name: string; onBack: () => void }) {
  const { showcase, exhibit, technologies } = useDictionary();
  const locale = useLocale();
  const visitor = useSettings((state) => state.visitorName).trim();
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus({ preventScroll: true });
  }, []);

  const own = showcase.pieces[work.slug];
  const made = pieceBySlug(work.slug)?.techs ?? [];
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(exhibit.message(visitor, work.title))}`;

  return (
    <section className="gx-how" aria-label={`${showcase.how}: ${name}`} data-testid="showcase-how-view" data-slug={work.slug}>
      <header className="gx-how-head">
        <div>
          <p className="gx-label">{showcase.how.toUpperCase()}</p>
          <h3 className="gx-how-title">{name}</h3>
        </div>
        <button type="button" ref={back} className="gx-ghost" onClick={onBack} data-testid="showcase-back">
          <span aria-hidden="true">←</span> {showcase.back}
        </button>
      </header>
      <div className="gx-how-body" tabIndex={0} role="region" aria-label={showcase.how}>
        <div>
          <div className="gx-how-figure">
            <Cover slug={work.slug} fallback={work.image} />
          </div>
          {own && <p className="gx-how-honest">{own.honest}</p>}
        </div>
        <div>
          <h4>{showcase.challenge}</h4>
          <p>{own?.challenge ?? work.tagline[locale]}</p>
        </div>
        <div>
          <h4>{showcase.decision}</h4>
          <p>{own?.decision ?? work.stack.join(" · ")}</p>
        </div>
        <div>
          <h4>{showcase.result}</h4>
          <p data-testid="showcase-summary">{work.summary?.[locale] ?? work.tagline[locale]}</p>
        </div>
        <div className="gx-how-foot">
          {made.length > 0 && (
            <ul className="gx-stack" aria-label={exhibit.stack} data-testid="showcase-modules">
              {made.map((tech) => {
                const node = techByName(tech);
                return (
                  <li key={tech} data-testid={`showcase-module-${techId(tech)}`}>
                    {tech}
                    {node && <span> {technologies.used(node.count)}</span>}
                  </li>
                );
              })}
            </ul>
          )}
          {work.live && (
            <a href={work.live} target="_blank" rel="noopener noreferrer" className="gx-how-link" data-testid="showcase-live">
              {exhibit.visit} <span aria-hidden="true">&nbsp;↗</span>
              <span className="sr-only">({showcase.newTab})</span>
            </a>
          )}
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="gx-how-link" data-testid="showcase-quote">
            {exhibit.quote} <span aria-hidden="true">&nbsp;↗</span>
            <span className="sr-only">({showcase.newTab})</span>
          </a>
        </div>
      </div>
    </section>
  );
}
