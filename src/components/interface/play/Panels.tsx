"use client";

import { useEffect, useRef, useState } from "react";
import { GUIDES, isGuideFloor, RECEPTIONIST } from "@/data/characters";
import { CASE_LABELS, isGallery, OFFICE, worksOf, type Work } from "@/data/portfolio";
import { pieceBySlug, TECH, techByName, techId } from "@/data/tech";
import { SOCIAL } from "@/data/social";
import type { Interactable } from "@/game/interaction/interactables";
import { isSentenceId } from "@/game/world/lobby/sentences";
import { FLOORS, isFloorId, levelNumber, PLACES, type PlaceId } from "@/game/world/places";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { SITE } from "@/data/site";
import { type DeskAnswer, useInteraction } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";
import { CinemaPanel } from "./CinemaPanel";
import { LoungePanel } from "./LoungePanel";
import { Devices, Seals } from "./CaseParts";
import { ProjectExperience, ProjectIndex } from "./ProjectPanels";
import { PanelShell } from "./PanelShell";
import { CategoryPanel, SkillPanel } from "./StudioPanels";
import { GuidePanel } from "./GuidePanel";
import { HolePanel } from "./HolePanel";
import { GenesisPanel } from "./GenesisPanel";
import { ShowcasePanel } from "./ShowcasePanel";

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
    case "lounge":
      return <LoungePanel />;
    case "quote":
      return <QuotePanel />;
    case "tech":
      return <TechPanel />;
    case "clip":
    case "cinema":
      return <CinemaPanel />;
    case "category":
      return <CategoryPanel target={panel} />;
    case "skill":
      return <SkillPanel />;
    case "projects":
      return <ProjectIndex />;
    case "guide":
      return <GuidePanel target={panel} />;
    case "aquarium":
      return <AquariumPanel />;
    case "showcase":
      return <ShowcasePanel />;
    case "hole":
      return <HolePanel />;
    case "genesis":
      return <GenesisPanel />;
    default:
      return null;
  }
}

/**
 * Looking into the office's reef tank: a bar along the foot of the screen, the tank itself over
 * it — what it is, and who lives in it. Nothing to choose: Escape, the button or a click away
 * from the bar takes the visitor back.
 */
function AquariumPanel() {
  const { aquarium } = useDictionary();
  return (
    <PanelShell label={aquarium.label} title={aquarium.title} testId="aquarium-panel" layout="bar" scene>
      <p className="max-w-3xl text-sm leading-relaxed text-ash">{aquarium.line}</p>
    </PanelShell>
  );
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

/** How long after the block before it a block of a sheet comes in. */
const reveal = (order: number) => ({ animationDelay: `${order * 80}ms` });

/**
 * A piece of the sketch room, open. The camera has stepped up to its screen on the wall and the
 * marks round it are being drawn: this sheet is what one does there. It picks which of the
 * piece's screens the wall shows, says what the piece is (a fan's concept, his own project) and
 * what was tried in it, and leads to it. Nothing here sells: no guarantees, no quote first —
 * a sketch is shown, and whoever wants one like it can still say so at the foot.
 */
function SketchSheet({ work, index, whatsapp, room }: { work: Work; index: number; whatsapp: string; room: "sketches" | "lab" }) {
  const { exhibit, floors, walls, technologies } = useDictionary();
  const lab = room === "lab";
  // In the Lab a technology of the piece can be asked about: the core lights where else it is.
  const tech = useInteraction((state) => state.tech);
  const setTech = useInteraction((state) => state.setTech);
  const made = pieceBySlug(work.slug)?.techs ?? [];
  const locale = useLocale();
  const picked = useInteraction((state) => state.frame);
  // While nothing has been picked the wall goes through the screens by itself: the sheet follows it.
  const onWall = useInteraction((state) => state.screen);
  const setFrame = useInteraction((state) => state.setFrame);
  const frames = [...(work.image ? [{ image: work.image, alt: null }] : []), ...work.gallery];
  const shown = Math.max(0, Math.min(picked ?? onWall, frames.length - 1));
  const caption = frames[shown]?.alt;
  const kind = work.unofficial ? walls.concept : (work.status?.[locale] ?? floors[room].name);
  const choosing = frames.length > 1;

  return (
    <PanelShell label={`${lab ? walls.experiment : walls.sketch} ${two(index + 1)} · ${floors[room].name}`} title={work.title} testId="exhibit-panel" scene>
      <div data-slug={work.slug} data-sheet={lab ? "lab" : "sketch"} data-tech={tech ?? ""}>
        <p className="hq-label hq-reveal text-signal" style={reveal(0)}>
          {kind}
          {work.year ? ` · ${work.year}` : ""}
        </p>
        <p className="hq-reveal mt-3 text-base text-paper" style={reveal(1)}>
          {work.tagline[locale]}
        </p>
        {/* Said once: the light site's own caveat where it wrote one, the wall's otherwise. */}
        {work.unofficial && !work.note && (
          <p className="hq-reveal mt-4 border-l border-signal-deep pl-4 text-sm text-ash" style={reveal(2)}>
            {exhibit.concept}
          </p>
        )}
        {work.note && (
          <p className="hq-reveal mt-4 border-l border-signal-deep pl-4 text-sm text-ash" style={reveal(2)} data-testid="exhibit-note">
            {work.note[locale]}
          </p>
        )}
        {work.summary && (
          <p className="hq-reveal mt-4 text-sm leading-relaxed text-ash" style={reveal(2)} data-testid="exhibit-summary">
            {work.summary[locale]}
          </p>
        )}

        {/* The piece's screens: the one picked here is the one the wall shows. */}
        {choosing && (
          <section className="hq-reveal mt-7" style={reveal(3)} data-testid="exhibit-frames" data-frame={shown}>
            <h3 className="hq-label text-smoke">{CASE_LABELS.more[locale]}</h3>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {frames.map((item, at) => (
                <button
                  key={item.image}
                  type="button"
                  aria-pressed={at === shown}
                  aria-label={exhibit.frame(two(at + 1))}
                  onClick={() => setFrame(at)}
                  className={`relative border transition-colors ${at === shown ? "border-signal" : "border-line hover:border-ash focus-visible:border-ash"}`}
                  data-autofocus={at === 0 ? "" : undefined}
                  data-testid={`exhibit-frame-${at}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.image} alt="" width={960} height={600} className="block h-auto w-full" loading="lazy" />
                  <span className={`hq-label absolute bottom-0 left-0 bg-ink/85 px-1.5 py-0.5 ${at === shown ? "text-signal" : "text-ash"}`}>{two(at + 1)}</span>
                </button>
              ))}
            </div>
            {caption && <p className="mt-3 text-xs leading-relaxed text-smoke">{caption[locale]}</p>}
          </section>
        )}

        {/* In the Lab: what it was made with, each as a module that says how much of the house uses it. */}
        {lab && made.length > 0 && (
          <section className="hq-reveal mt-7" style={reveal(3)} data-testid="exhibit-modules">
            <h3 className="hq-label text-smoke">{exhibit.stack}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {made.map((name) => {
                const node = techByName(name);
                const on = tech === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setTech(on ? null : name)}
                    className={`border px-3 py-2.5 text-left transition-colors ${on ? "border-signal" : "border-line hover:border-ash focus-visible:border-ash"}`}
                    data-autofocus={!choosing && made[0] === name ? "" : undefined}
                    data-testid={`exhibit-module-${techId(name)}`}
                  >
                    <span className={`block font-mono text-sm ${on ? "text-signal" : "text-paper"}`}>{name}</span>
                    {node && <span className="hq-label mt-1 block text-smoke">{technologies.used(node.count)}</span>}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {work.devices && <Devices devices={work.devices} title={work.title} />}

        {work.highlights.length > 0 && (
          <>
            <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(4)}>
              {CASE_LABELS.built[locale]}
            </h3>
            <ul className="mt-3 border-t border-line" data-testid="exhibit-highlights">
              {work.highlights.map((item, at) => (
                <li key={item.label.en} className="hq-reveal border-b border-line py-3" style={reveal(5 + at)}>
                  <p className="font-display text-sm font-semibold tracking-tight text-paper">{item.label[locale]}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ash">{item.detail[locale]}</p>
                </li>
              ))}
            </ul>
          </>
        )}

        {!lab && (
          <ul className="hq-reveal mt-6 flex flex-wrap gap-2" style={reveal(6)}>
            {work.stack.map((item) => (
              <li key={item} className="border border-line px-2 py-1 font-mono text-xs text-paper">
                {item}
              </li>
            ))}
          </ul>
        )}

        <div className="hq-reveal mt-8 flex flex-col items-start gap-1 pb-2" style={reveal(7)}>
          {work.live && (
            <a href={work.live} target="_blank" rel="noopener noreferrer" className="hq-action mb-3" data-autofocus={choosing || (lab && made.length > 0) ? undefined : ""} data-testid="exhibit-live">
              {exhibit.visit} <span aria-hidden="true">↗</span>
            </a>
          )}
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-label hq-link inline-flex min-h-11 items-center" data-testid="exhibit-quote">
            {exhibit.quote} ↗
          </a>
        </div>
      </div>
    </PanelShell>
  );
}

/**
 * By the core of the Lab: every technology the building's pieces were made with, the most used
 * first, and how many use it. One asked about is lit in the core with every piece made with it,
 * and the pieces are named here; asked again, the core goes back to going round by itself.
 */
function TechPanel() {
  const { technologies, floors, showcase } = useDictionary();
  const tech = useInteraction((state) => state.tech);
  const setTech = useInteraction((state) => state.setTech);
  const requestVisit = useInteraction((state) => state.requestVisit);
  const title = (slug: string) => pieceBySlug(slug);
  // The Lab's own pieces are on this floor, in its gallery: from here, each goes there.
  const experiments = worksOf("lab").map((work) => work.slug);

  return (
    <PanelShell label={floors.lab.name} title={technologies.title} testId="tech-panel" scene>
      <div data-tech={tech ?? ""}>
        <p className="hq-label hq-reveal text-signal" style={reveal(0)} data-testid="tech-total">
          {technologies.total(TECH.pieces.length, TECH.techs.length)}
        </p>
        <p className="hq-reveal mt-3 text-base leading-relaxed text-ash" style={reveal(1)}>
          {technologies.lead}
        </p>
        <ul className="mt-6 border-t border-line" data-testid="tech-list">
          {TECH.techs.map((node, at) => {
            const on = tech === node.name;
            return (
              <li key={node.name} className="hq-reveal border-b border-line" style={reveal(2 + Math.min(at, 10))}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-expanded={on}
                  onClick={() => setTech(on ? null : node.name)}
                  className="group grid min-h-12 w-full grid-cols-[1fr_auto] items-center gap-x-3 py-3 text-left"
                  data-autofocus={at === 0 ? "" : undefined}
                  data-testid={`tech-${techId(node.name)}`}
                >
                  <span className={`font-display text-base ${on ? "text-signal" : "text-paper group-hover:text-signal group-focus-visible:text-signal"}`}>
                    {node.name}
                  </span>
                  <span className="hq-label text-smoke">{technologies.used(node.count)}</span>
                </button>
                {on && (
                  <ul className="flex flex-wrap gap-2 pb-4" data-testid="tech-pieces">
                    {node.pieces.map((slug) => {
                      const piece = title(slug);
                      if (!piece) return null;
                      const at = experiments.indexOf(slug);
                      // An experiment of this floor is a way to it: the gallery opens on it, chosen from the intelligence.
                      return at >= 0 ? (
                        <li key={slug} className="border border-signal-deep text-xs text-ash">
                          <button
                            type="button"
                            onClick={() => requestVisit(slug, "lab")}
                            aria-label={showcase.item(two(at + 1), piece.title)}
                            className="flex min-h-11 items-center gap-2 px-3 py-1 text-left transition-colors hover:text-signal focus-visible:text-signal"
                            data-testid={`tech-piece-${slug}`}
                          >
                            <span>
                              {piece.title} <span className="text-smoke">· {floors[piece.floor].name}</span>
                            </span>
                            <span aria-hidden="true" className="text-signal">
                              →
                            </span>
                          </button>
                        </li>
                      ) : (
                        <li key={slug} className="border border-line px-2 py-1 text-xs text-ash">
                          {piece.title} <span className="text-smoke">· {floors[piece.floor].name}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </PanelShell>
  );
}

function ExhibitPanel({ target }: { target: Interactable }) {
  const { exhibit, floors, walls } = useDictionary();
  const locale = useLocale();
  // The message starts with who is writing, if they said: it goes nowhere unless they send it.
  const visitor = useSettings((state) => state.visitorName).trim();
  const work = findWork(target);
  if (!work || !isFloorId(target.place)) return null;
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(exhibit.message(visitor, work.title))}`;
  // In the sketch room a piece is a sheet of work in progress, in the Lab an experiment: neither is a case made to sell.
  if (target.place === "sketches" || target.place === "lab") return <SketchSheet work={work} index={target.index} whatsapp={whatsapp} room={target.place} />;
  // On the Projects floor a project is presented over the whole screen, in chapters (the 3D Projects Experience).
  if (target.place === "projects") return <ProjectExperience key={work.slug} target={target} work={work} />;

  // A fan's or an independent concept about somebody else's brand says so, wherever it hangs.
  const concept = work.unofficial;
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
        {/* What the light site says the piece is: delivered, a proposal, a demo, a study. */}
        {work.status && (
          <p className="hq-label mt-2 text-smoke" data-testid="exhibit-status">
            {work.status[locale]}
          </p>
        )}
        <p className="mt-3 text-base text-paper">{work.tagline[locale]}</p>
        {work.metric && (
          <p className="mt-3 font-mono text-sm text-signal" data-testid="exhibit-metric">
            {work.metric[locale]}
          </p>
        )}
        {concept && <p className="mt-4 border-l border-signal-deep pl-4 text-sm text-ash">{exhibit.concept}</p>}
        {work.note && (
          <p className="mt-4 border-l border-signal-deep pl-4 text-sm text-ash" data-testid="exhibit-note">
            {work.note[locale]}
          </p>
        )}
        {/* A piece the light site has no page for: what its repository says of it, and no more. */}
        {work.summary && (
          <p className="mt-4 text-sm leading-relaxed text-ash" data-testid="exhibit-summary">
            {work.summary[locale]}
          </p>
        )}

        {/* What the room is for comes before the reading: somebody who likes a piece asks for one of their own. */}
        <div className="mt-7 flex flex-col items-start gap-4">
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-action" data-autofocus="" data-testid="exhibit-quote">
            {exhibit.quote} <span aria-hidden="true">↗</span>
          </a>
          {work.live && (
            <a href={work.live} target="_blank" rel="noopener noreferrer" className="hq-action" data-testid="exhibit-live">
              {exhibit.visit} <span aria-hidden="true">↗</span>
            </a>
          )}
        </div>
        <div className="mt-5">
          <Seals />
        </div>

        {work.devices && <Devices devices={work.devices} title={work.title} />}

        {work.problem && (
          <>
            <h3 className="hq-label mt-8 text-smoke">{exhibit.problem}</h3>
            <p className="mt-3 text-sm leading-relaxed text-ash">{work.problem[locale]}</p>
          </>
        )}
        {work.result && (
          <>
            <h3 className="hq-label mt-6 text-smoke">{exhibit.result}</h3>
            <p className="mt-3 text-sm leading-relaxed text-ash">{work.result[locale]}</p>
          </>
        )}

        {work.highlights.length > 0 && (
          <>
            <h3 className="hq-label mt-6 text-smoke">{CASE_LABELS.built[locale]}</h3>
            <ul className="mt-3 border-t border-line" data-testid="exhibit-highlights">
              {work.highlights.map((item) => (
                <li key={item.label.en} className="border-b border-line py-3">
                  <p className="font-display text-sm font-semibold tracking-tight text-paper">{item.label[locale]}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ash">{item.detail[locale]}</p>
                </li>
              ))}
            </ul>
          </>
        )}

        {work.gallery.length > 0 && (
          <>
            <h3 className="hq-label mt-6 text-smoke">{CASE_LABELS.more[locale]}</h3>
            <ul className="mt-3 space-y-5" data-testid="exhibit-gallery">
              {work.gallery.map((shot) => (
                <li key={shot.image}>
                  <figure>
                    {/* Fetched when it is scrolled to: the wall's own picture is the only one a panel waits for. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={shot.image} alt="" width={960} height={600} className="block h-auto w-full border border-line" loading="lazy" />
                    <figcaption className="mt-2 text-xs leading-relaxed text-smoke">{shot.alt[locale]}</figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className="hq-label mt-6 text-smoke">{exhibit.stack}</h3>
        <ul className="mt-3 flex flex-wrap gap-2">
          {work.stack.map((item) => (
            <li key={item} className="border border-line px-2 py-1 font-mono text-xs text-paper">
              {item}
            </li>
          ))}
        </ul>

        <div className="mt-8 flex flex-col items-start gap-1 pb-2">
          {/* And again for whoever read to the end. */}
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-label hq-link inline-flex min-h-11 items-center" data-testid="exhibit-quote-end">
            {exhibit.quote} ↗
          </a>
        </div>
      </div>
    </PanelShell>
  );
}

/**
 * The counter of the Projects floor: asking for a quote, and how a project then goes. Every
 * sentence about the work itself is the light site's (its headline, the line it puts where
 * somebody decides, the guarantees it lists there, its steps, what it answers about the quote
 * and the payment, who is being hired); the counter adds a way to WhatsApp and to e-mail.
 */
function QuotePanel() {
  const { quote, contact, floors, lounge } = useDictionary();
  const locale = useLocale();
  const visitor = useSettings((state) => state.visitorName).trim();
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(contact.message(visitor))}`;
  const answers = [
    { id: "budget", asked: lounge.questions.budget, said: OFFICE.answers.budget },
    { id: "payment", asked: lounge.questions.payment, said: OFFICE.answers.payment },
  ] as const;

  return (
    <PanelShell label={floors.projects.name} title={quote.title} testId="quote-panel">
      {OFFICE.headline && (
        <p className="font-display text-lg font-semibold leading-snug tracking-tight text-paper" data-testid="quote-headline">
          {OFFICE.headline[locale]}
        </p>
      )}
      {/* The light site's own line where somebody decides: his, in the first person. */}
      <p className="mt-4 text-base leading-relaxed text-ash" data-testid="quote-lead">
        {OFFICE.call.sub[locale]}
      </p>

      <div className="mt-7 flex flex-col items-start gap-3">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-action" data-autofocus="" data-testid="quote-whatsapp">
          {lounge.quote} <span aria-hidden="true">↗</span>
        </a>
        <a href={`mailto:${OFFICE.email}`} className="hq-label hq-link inline-flex min-h-11 items-center" data-testid="quote-email">
          {contact.email} · {OFFICE.email}
        </a>
      </div>
      <div className="mt-4">
        <Seals />
      </div>

      <h3 className="hq-label mt-8 text-smoke">{quote.process}</h3>
      <ol className="mt-4 space-y-4" data-testid="quote-process">
        {OFFICE.process.map((step) => (
          <li key={step.n} className="grid grid-cols-[2.25rem_1fr] gap-x-2">
            <span className="hq-label pt-1 text-signal">{step.n}</span>
            <span>
              <span className="block font-display text-base font-semibold text-paper">{step.title[locale]}</span>
              <span className="mt-1 block text-sm leading-relaxed text-ash">{step.description[locale]}</span>
            </span>
          </li>
        ))}
      </ol>

      {answers.map(({ id, asked, said }) =>
        said ? (
          <div key={id} data-testid={`quote-${id}`}>
            <h3 className="hq-label mt-8 text-smoke">{asked}</h3>
            <p className="mt-3 text-sm leading-relaxed text-ash">{said[locale]}</p>
          </div>
        ) : null,
      )}

      {/* Who they would be hiring. */}
      <div data-testid="quote-about">
        <h3 className="hq-label mt-8 text-smoke">{OFFICE.about.title[locale]}</h3>
        <p className="mt-3 text-sm leading-relaxed text-ash">{OFFICE.about.body[locale]}</p>
      </div>

      <p className="mt-8 border-l border-signal-deep pb-1 pl-4 text-sm leading-relaxed text-ash">{quote.office}</p>
    </PanelShell>
  );
}

/**
 * The desk. The receptionist asks first: does the visitor want to see the building, or are they
 * in a hurry? (Rick, 18 Dec 2026.) Seeing the building, she says what is on each floor and who
 * receives there; in a hurry, she says in a few lines how Rick works — his own words, the ones he
 * answers with in the office's lounge — and where to talk to him, for the visitor to choose. The
 * answer may have been given from her hello already (`desk`); either way the other one is a click
 * away.
 */
function ReceptionPanel() {
  const { reception, floors, lift, brand, guides } = useDictionary();
  const visitor = useSettings((state) => state.visitorName).trim();
  const given = useInteraction((state) => state.desk);
  const [answer, setAnswer] = useState<DeskAnswer | null>(given);
  const body = useRef<HTMLDivElement>(null);
  // Answered here, in the panel: the part it opens has the focus, as the question had.
  const answeredHere = useRef(false);
  useEffect(() => {
    if (!answeredHere.current) return;
    body.current?.querySelector<HTMLElement>("[data-desk-focus]")?.focus({ preventScroll: true });
  }, [answer]);
  const choose = (next: DeskAnswer) => {
    answeredHere.current = true;
    setAnswer(next);
  };

  return (
    <PanelShell label={`${brand.place} · ${reception.title}`} title={RECEPTIONIST.name} testId="reception-panel">
      <div ref={body} data-answer={answer ?? "ask"} data-testid="reception-body">
        <p className="text-base leading-relaxed text-paper" data-testid="reception-greeting">
          {reception.greeting(RECEPTIONIST.name, visitor)}
        </p>

        {answer === null && (
          <>
            <p className="mt-6 font-display text-lg font-semibold tracking-tight text-paper" data-testid="reception-ask">
              {reception.ask}
            </p>
            <div className="mt-5 flex flex-col items-start gap-3 sm:flex-row">
              <button type="button" className="hq-action" data-autofocus="" onClick={() => choose("tour")} data-testid="reception-tour">
                {reception.tour}
              </button>
              <button type="button" className="hq-action" onClick={() => choose("hurry")} data-testid="reception-hurry">
                {reception.hurry}
              </button>
            </div>
          </>
        )}

        {answer === "tour" && (
          <>
            <p className="mt-4 text-sm leading-relaxed text-ash">{reception.way}</p>

            <h3 className="hq-label mt-8 text-smoke">{reception.directory}</h3>
            <ol className="mt-4 border-t border-line" data-testid="reception-directory">
              {[...FLOORS].reverse().map((floor, index) => (
                <li key={floor.id} className="flex gap-5 border-b border-line py-4">
                  <span className="w-9 shrink-0 font-mono text-lg tabular-nums text-signal" aria-hidden="true">
                    {two(floor.level)}
                  </span>
                  <span>
                    <span
                      className="block font-display text-lg font-semibold tracking-tight text-paper outline-none"
                      tabIndex={index === 0 ? -1 : undefined}
                      {...(index === 0 ? { "data-desk-focus": "" } : {})}
                    >
                      <span className="sr-only">{lift.level(two(floor.level))}: </span>
                      {floors[floor.id].name}
                    </span>
                    <span className="mt-1 block text-sm text-ash">{floors[floor.id].line}</span>
                    {/* Who receives there: each department has its guide. */}
                    {isGuideFloor(floor.id) && (
                      <span className="hq-label mt-2 block text-signal" data-testid={`reception-guide-${floor.id}`}>
                        {GUIDES[floor.id].name} · {guides.roles[floor.id]}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
            <button type="button" className="hq-label hq-link mt-6 inline-flex min-h-11 items-center" onClick={() => choose("hurry")} data-testid="reception-switch-hurry">
              {reception.hurry} →
            </button>
          </>
        )}

        {answer === "hurry" && (
          <>
            <QuickWay />
            <button type="button" className="hq-label hq-link mt-6 inline-flex min-h-11 items-center" onClick={() => choose("tour")} data-testid="reception-switch-tour">
              {reception.tour} →
            </button>
          </>
        )}
      </div>
    </PanelShell>
  );
}

/** For a visitor in a hurry: how Rick works, in his own words, and the ways to talk to him. */
function QuickWay() {
  const { reception, contact, social } = useDictionary();
  const locale = useLocale();
  const visitor = useSettings((state) => state.visitorName).trim();
  // The message starts with who is writing, if they said: it goes nowhere unless they send it.
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(contact.message(visitor))}`;
  const { answers } = OFFICE;
  // His words only: a topic he has not answered is left out, not filled in.
  const topics = [
    ["process", OFFICE.process.length ? OFFICE.process.map((step) => step.title[locale]).join(" → ") : null],
    ["time", answers.time?.[locale] ?? null],
    ["budget", answers.payment?.[locale] ?? null],
    ["support", answers.support?.[locale] ?? null],
  ] as const;

  return (
    <div data-testid="reception-quick">
      <p className="mt-6 text-base leading-relaxed text-paper">{reception.hurryLead}</p>
      <dl className="mt-4 border-t border-line">
        {topics.map(([topic, said]) =>
          said ? (
            <div key={topic} className="border-b border-line py-4" data-topic={topic}>
              <dt className="hq-label text-signal">{reception.topics[topic]}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-ash">{said}</dd>
            </div>
          ) : null,
        )}
      </dl>

      <h3 className="hq-label mt-8 text-smoke">{reception.channels}</h3>
      <div className="mt-4 flex flex-col items-start gap-3">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-action" data-desk-focus="" data-testid="reception-whatsapp">
          {contact.whatsapp} <span aria-hidden="true">↗</span>
        </a>
        <a href={`mailto:${OFFICE.email}`} className="hq-label hq-link inline-flex min-h-11 items-center" data-testid="reception-email">
          {contact.email} · {OFFICE.email}
        </a>
        <div className="flex flex-wrap gap-x-6">
          {SOCIAL.instagram && (
            <a href={SOCIAL.instagram} target="_blank" rel="noopener noreferrer" className="hq-label hq-link inline-flex min-h-11 items-center" data-testid="reception-instagram">
              {social.networks.instagram.name} ↗
            </a>
          )}
          <a href={OFFICE.linkedin} target="_blank" rel="noopener noreferrer" className="hq-label hq-link inline-flex min-h-11 items-center" data-testid="reception-linkedin">
            {contact.linkedin} ↗
          </a>
        </div>
      </div>
    </div>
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
