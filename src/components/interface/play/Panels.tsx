"use client";

import { RECEPTIONIST } from "@/data/characters";
import { isGallery, OFFICE, worksOf, type Work } from "@/data/portfolio";
import { SOCIAL } from "@/data/social";
import type { Interactable } from "@/game/interaction/interactables";
import { isSentenceId } from "@/game/world/lobby/sentences";
import { FLOORS, isFloorId, levelNumber, PLACES, type PlaceId } from "@/game/world/places";
import { PREFIX } from "@/i18n/config";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { SITE } from "@/data/site";
import { useInteraction } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";
import { PanelShell } from "./PanelShell";

const two = (value: number) => String(value).padStart(2, "0");

/** Whatever the visitor has opened: one panel at a time, or nothing. */
export function Panels() {
  const panel = useInteraction((state) => state.panel);
  if (!panel) return null;
  switch (panel.kind) {
    case "lift":
      return <LiftPanel cabin={panel.index} />;
    case "exhibit":
      return <ExhibitPanel target={panel} />;
    case "reception":
      return <ReceptionPanel />;
    case "memorial":
      return <MemorialPanel sentence={panel.slug} />;
    case "contact":
      return <ContactPanel />;
    default:
      return null;
  }
}

/** The stops of the lifts, top floor first, as the buttons of a cabin are. */
const STOPS: readonly PlaceId[] = [...PLACES].reverse();

function LiftPanel({ cabin }: { cabin: number }) {
  const { lift, floors } = useDictionary();
  const place = useWorld((state) => state.place);
  const failed = useWorld((state) => state.travelFailed);
  const requestTravel = useWorld((state) => state.requestTravel);

  // Up and down move between the buttons, as they would on the real panel.
  const onKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not([disabled])")];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = buttons[(at + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length];
    next?.focus();
    event.preventDefault();
  };

  return (
    <PanelShell label={place === "ground" ? lift.ground : lift.level(two(levelNumber(place)))} title={lift.title} testId="lift-panel" layout="card">
      {failed && (
        <p className="mb-5 border border-danger/50 px-4 py-3 text-sm text-danger" role="alert" data-testid="lift-failed">
          {lift.failed}
        </p>
      )}
      <ul className="border-t border-line" onKeyDown={onKeyDown}>
        {STOPS.map((stop, index) => {
          const here = stop === place;
          const name = stop === "ground" ? lift.ground : floors[stop].name;
          const line = stop === "ground" ? lift.groundLine : floors[stop].line;
          return (
            <li key={stop} className="border-b border-line">
              <button
                type="button"
                className="group flex min-h-16 w-full items-center gap-5 px-1 py-3 text-left disabled:cursor-default"
                onClick={() => requestTravel(stop, cabin)}
                disabled={here}
                aria-current={here ? "location" : undefined}
                data-autofocus={!here && (index === 0 || STOPS[index - 1] === place) ? "" : undefined}
                data-testid={`lift-stop-${stop}`}
              >
                <span
                  className={`w-9 shrink-0 font-mono text-lg tabular-nums ${here ? "text-smoke" : "text-signal"}`}
                  aria-hidden="true"
                >
                  {stop === "ground" ? lift.groundMark : two(levelNumber(stop))}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block font-display text-lg font-semibold tracking-tight ${
                      here ? "text-smoke" : "text-paper group-hover:text-signal group-focus-visible:text-signal"
                    }`}
                  >
                    {name}
                  </span>
                  <span className="mt-1 block text-sm text-ash">{line}</span>
                  {here && <span className="hq-label mt-2.5 block text-smoke">{lift.here}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </PanelShell>
  );
}

function findWork(target: Interactable): Work | undefined {
  if (!isFloorId(target.place) || !isGallery(target.place)) return undefined;
  return worksOf(target.place).find((work) => work.slug === target.slug);
}

function ExhibitPanel({ target }: { target: Interactable }) {
  const { exhibit, floors, walls } = useDictionary();
  const locale = useLocale();
  const work = findWork(target);
  if (!work || !isFloorId(target.place)) return null;

  const concept = target.place === "sketches";
  const about = concept
    ? walls.concept
    : work.client === true
      ? exhibit.unnamedClient
      : work.client
        ? exhibit.client(work.client)
        : (work.kind ?? floors[target.place].name);

  return (
    <PanelShell label={`${two(target.index + 1)} · ${floors[target.place].name}`} title={work.title} testId="exhibit-panel">
      <div data-slug={work.slug}>
        {work.image && (
          // The same picture the wall shows; a plain <img>, because it is already the right size.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={work.image} alt="" width={960} height={600} className="block h-auto w-full border border-line" loading="eager" />
        )}
        <p className="hq-label mt-5 text-ash">
          {about}
          {work.year ? ` · ${work.year}` : ""}
        </p>
        <p className="mt-3 text-base text-paper">{work.tagline[locale]}</p>
        {concept && <p className="mt-4 border-l border-signal-deep pl-4 text-sm text-ash">{exhibit.concept}</p>}

        <h3 className="hq-label mt-7 text-smoke">{exhibit.problem}</h3>
        <p className="mt-3 text-sm leading-relaxed text-ash">{work.problem[locale]}</p>
        <h3 className="hq-label mt-6 text-smoke">{exhibit.result}</h3>
        <p className="mt-3 text-sm leading-relaxed text-ash">{work.result[locale]}</p>

        <h3 className="hq-label mt-6 text-smoke">{exhibit.stack}</h3>
        <ul className="mt-3 flex flex-wrap gap-2">
          {work.stack.map((item) => (
            <li key={item} className="border border-line px-2 py-1 font-mono text-xs text-paper">
              {item}
            </li>
          ))}
        </ul>

        <div className="mt-8 flex flex-col items-start gap-4 pb-2">
          {work.live && (
            <a href={work.live} target="_blank" rel="noopener noreferrer" className="hq-action" data-autofocus="" data-testid="exhibit-live">
              {exhibit.visit} <span aria-hidden="true">↗</span>
            </a>
          )}
          <a
            href={`${SITE.classicUrl}${PREFIX[locale]}/work/${work.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hq-label hq-link inline-flex min-h-11 items-center"
            data-testid="exhibit-case"
          >
            {exhibit.caseStudy} ↗
          </a>
        </div>
      </div>
    </PanelShell>
  );
}

function ReceptionPanel() {
  const { reception, floors, lift, brand } = useDictionary();
  const visitor = useSettings((state) => state.visitorName).trim();

  return (
    <PanelShell label={`${brand.place} · ${reception.title}`} title={RECEPTIONIST.name} testId="reception-panel">
      <p className="text-base leading-relaxed text-paper" data-testid="reception-greeting">
        {reception.greeting(RECEPTIONIST.name, visitor)}
      </p>
      <p className="mt-4 text-sm leading-relaxed text-ash">{reception.way}</p>

      <h3 className="hq-label mt-8 text-smoke">{reception.directory}</h3>
      <ol className="mt-4 border-t border-line">
        {[...FLOORS].reverse().map((floor) => (
          <li key={floor.id} className="flex gap-5 border-b border-line py-4">
            <span className="w-9 shrink-0 font-mono text-lg tabular-nums text-signal" aria-hidden="true">
              {two(floor.level)}
            </span>
            <span>
              <span className="block font-display text-lg font-semibold tracking-tight text-paper">
                <span className="sr-only">{lift.level(two(floor.level))}: </span>
                {floors[floor.id].name}
              </span>
              <span className="mt-1 block text-sm text-ash">{floors[floor.id].line}</span>
            </span>
          </li>
        ))}
      </ol>
    </PanelShell>
  );
}

/** A sentence from one of the lobby's walls: the memorial's own, or one of the three others. */
function MemorialPanel({ sentence }: { sentence?: string }) {
  const { memorial, sentences } = useDictionary();
  const words = isSentenceId(sentence) ? sentences[sentence] : memorial;
  return (
    <PanelShell label={memorial.title} title={words.author} testId="memorial-panel">
      <blockquote className="border-l border-signal pl-5" data-sentence={isSentenceId(sentence) ? sentence : "jobs"}>
        <p className="text-lg leading-relaxed text-paper">“{words.quote}”</p>
        {words.original && (
          <p className="mt-4 text-sm italic leading-relaxed text-ash" lang="en">
            “{words.original}”
          </p>
        )}
        <footer className="hq-label mt-5 leading-relaxed text-signal">
          <cite className="not-italic">
            {words.author} — {words.source}
          </cite>
        </footer>
      </blockquote>
      <p className="mt-7 text-sm leading-relaxed text-ash">{words.note}</p>
    </PanelShell>
  );
}

function ContactPanel() {
  const { contact, floors, social } = useDictionary();
  const locale = useLocale();
  // The message starts with who is writing, if they said: it goes nowhere unless they send it.
  const visitor = useSettings((state) => state.visitorName).trim();
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(contact.message(visitor))}`;

  return (
    <PanelShell label={floors.office.name} title={contact.title} testId="contact-panel">
      <div className="flex items-center gap-4">
        {OFFICE.avatar && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={OFFICE.avatar} alt={SITE.person} width={64} height={64} className="h-16 w-16 border border-line object-cover" />
        )}
        <div>
          <p className="font-display text-lg font-semibold tracking-tight text-paper">{SITE.person}</p>
          <p className="hq-label mt-2 text-ash">{OFFICE.location[locale]}</p>
        </div>
      </div>
      <p className="mt-6 text-base leading-relaxed text-paper">{contact.lead}</p>

      <div className="mt-7 flex flex-col items-start gap-3">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-action" data-autofocus="" data-testid="contact-whatsapp">
          {contact.whatsapp} <span aria-hidden="true">↗</span>
        </a>
        <a href={`mailto:${OFFICE.email}`} className="hq-label hq-link inline-flex min-h-11 items-center" data-testid="contact-email">
          {contact.email} · {OFFICE.email}
        </a>
        <div className="flex flex-wrap gap-x-6">
          <a href={OFFICE.linkedin} target="_blank" rel="noopener noreferrer" className="hq-label hq-link inline-flex min-h-11 items-center">
            {contact.linkedin} ↗
          </a>
          <a href={OFFICE.github} target="_blank" rel="noopener noreferrer" className="hq-label hq-link inline-flex min-h-11 items-center">
            {contact.github} ↗
          </a>
          {(["instagram", "youtube"] as const).map((id) =>
            SOCIAL[id] ? (
              <a
                key={id}
                href={SOCIAL[id]}
                target="_blank"
                rel="noopener noreferrer"
                className="hq-label hq-link inline-flex min-h-11 items-center"
                data-testid={`contact-${id}`}
              >
                {social.networks[id].name} ↗
              </a>
            ) : null,
          )}
        </div>
      </div>

      <h3 className="hq-label mt-8 text-smoke">{contact.delivers}</h3>
      <ul className="mt-4 border-t border-line">
        {OFFICE.deliverables.map((item) => (
          <li key={item.title.en} className="border-b border-line py-4">
            <p className="font-display text-base font-semibold tracking-tight text-paper">{item.title[locale]}</p>
            <p className="mt-1 text-sm leading-relaxed text-ash">{item.description[locale]}</p>
          </li>
        ))}
      </ul>
    </PanelShell>
  );
}
