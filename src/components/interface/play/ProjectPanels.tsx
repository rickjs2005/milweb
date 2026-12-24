"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CASE_LABELS, clipBySlug, OFFICE, worksOf, type Clip, type Work } from "@/data/portfolio";
import { sealsOf, type Seal } from "@/data/seals";
import { interactablesAt, type Interactable } from "@/game/interaction/interactables";
import { runtime } from "@/game/world/floors/Cinema";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useShow } from "@/store/show";
import { COLLECTIONS, NATURES, natureOf, NO_FILTER, searchWorks, stageOf, type ArchiveFilter } from "@/data/stage";
import { useSettings } from "@/store/settings";
import { Devices, Seals } from "./CaseParts";
import { natureLine } from "./ShowPanels";
import { PanelShell } from "./PanelShell";

/*
 * The 3D Projects Experience (15 Dec 2026, the pilot Rick approved after the audit and the
 * pictures of TERRAL): a project of the Projects floor, opened at its station, is presented over
 * the whole screen in chapters — the project, its challenge and solution, the experience (its
 * film, its screens, each device), how it was made, its live site and the way to a project of
 * one's own —, with the station seen dimly behind (the camera has stepped up to it). The way to
 * a project of one's own is always on screen. The previous and next projects are a click away,
 * and the index of all of them is in the menu. Every word and picture is the piece's own data:
 * nothing commercial is written here.
 */

const two = (value: number) => String(value).padStart(2, "0");

const CHAPTER_IDS = ["overview", "challenge", "experience", "making", "contact"] as const;
type ChapterId = (typeof CHAPTER_IDS)[number];

/** The chapters a piece has: the ones its data can fill, the first and the last always. */
export function chaptersOf(work: Work): ChapterId[] {
  const has: Record<ChapterId, boolean> = {
    overview: true,
    challenge: Boolean(work.problem || work.result),
    experience: work.films.length > 0 || work.gallery.length > 0 || work.devices !== null,
    making: work.highlights.length > 0 || work.stack.length > 0,
    contact: true,
  };
  return CHAPTER_IDS.filter((id) => has[id]);
}

/** The piece's place in the floor's list, `step` away, round again at the ends. */
function neighbour(index: number, step: number): Interactable | undefined {
  const works = worksOf("projects");
  const at = (index + step + works.length) % works.length;
  return interactablesAt("projects").find((item) => item.kind === "exhibit" && item.index === at);
}

/** What a seal looks like: online and work for a client in the one colour, the rest in outline. */
function SealList({ seals, small = false }: { seals: readonly Seal[]; small?: boolean }) {
  return (
    <ul className="flex flex-wrap gap-2" data-testid="project-seals">
      {seals.map((seal) => (
        <li
          key={seal.text}
          className={`hq-label border px-2 ${small ? "py-0.5 text-[10px]" : "py-1"} ${
            seal.tone === "client" ? "border-signal bg-signal text-ink" : seal.tone === "live" ? "border-signal text-signal" : "border-line-strong text-ash"
          }`}
        >
          {seal.text}
        </li>
      ))}
    </ul>
  );
}

/** A picture or a film of the piece, as the left of the presentation shows it, with a line under it. */
type Shot = { kind: "film"; clip: Clip } | { kind: "picture"; src: string; caption: string | null };

function ShotView({ shot, title, number, calm }: { shot: Shot; title: string; number: string; calm: boolean }) {
  const { project } = useDictionary();
  const locale = useLocale();
  const caption = shot.kind === "film" ? `${project.film} · ${runtime(shot.clip.duration)}` : (shot.caption ?? "");
  return (
    <figure className="flex flex-col border border-line bg-coal/90 p-3 md:min-h-0 shadow-[0_40px_120px_rgba(0,0,0,0.7)] sm:p-5" data-testid="project-shot" data-shot={shot.kind === "film" ? shot.clip.slug : shot.src}>
      <div className="relative bg-black md:min-h-0">
        {shot.kind === "film" ? (
          <video
            key={shot.clip.slug}
            src={shot.clip.video ?? undefined}
            poster={shot.clip.image ?? undefined}
            muted
            loop
            autoPlay={!calm}
            playsInline
            controls
            preload="metadata"
            className="block aspect-video max-h-[58vh] w-full bg-black object-contain"
            aria-label={`${project.film}: ${shot.clip.title[locale]}`}
            data-testid="project-film"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.src} alt={shot.caption ?? title} width={960} height={600} className="block aspect-[16/10] max-h-[58vh] w-full object-cover" loading="eager" />
        )}
      </div>
      <figcaption className="mt-3 flex items-baseline gap-3">
        <span className="font-mono text-sm text-signal">{number}</span>
        <span className="font-display text-xl font-semibold tracking-tight text-paper sm:text-2xl">{title}</span>
        <span className="hq-label ml-auto truncate pl-4 text-smoke">{caption}</span>
      </figcaption>
    </figure>
  );
}

/**
 * A project of the Projects floor, open: its presentation. `target` is its screen's interactable
 * (its place in the floor's list is `index`).
 */
export function ProjectExperience({ target, work }: { target: Interactable; work: Work }) {
  const words = useDictionary();
  const { project, exhibit, walls, quote } = words;
  const locale = useLocale();
  // From one sheet to the next: the stage behind follows (store/show.ts).
  const turnTo = useShow((state) => state.turnTo);
  const visitor = useSettings((state) => state.visitorName).trim();
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(exhibit.message(visitor, work.title))}`;
  const works = worksOf("projects");
  const chapters = useMemo(() => chaptersOf(work), [work]);
  const [chapter, setChapter] = useState(0);
  const [picked, setPicked] = useState(0);
  // A panel opens in play, in the browser: a visitor who asked for less motion gets a film that waits to be played.
  const [calm] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const at = target.index;
  const theme = stageOf(work.slug)?.collection;
  const position = project.position(theme ? words.stage.collections[theme] : words.floors.projects.name, two(at + 1), two(works.length));
  const previous = neighbour(at, -1);
  const next = neighbour(at, 1);
  const previousWork = previous ? works[previous.index] : undefined;
  const nextWork = next ? works[next.index] : undefined;
  const seals = sealsOf(work, locale, { client: walls.client, concept: walls.concept });
  const films = work.films.flatMap((slug) => clipBySlug(slug) ?? []);
  const id = chapters[Math.min(chapter, chapters.length - 1)]!;
  const go = (index: number) => setChapter(Math.max(0, Math.min(chapters.length - 1, index)));

  // What the left shows in each chapter: the site's film where there is one, else its pictures.
  const shots: Shot[] = [
    ...films.map((clip): Shot => ({ kind: "film", clip })),
    ...work.gallery.map((shot): Shot => ({ kind: "picture", src: shot.image, caption: shot.alt[locale] })),
  ];
  const cover: Shot | null = work.image ? { kind: "picture", src: work.image, caption: null } : null;
  const pictureAt = (index: number): Shot | null => {
    const shot = work.gallery[index];
    return shot ? { kind: "picture", src: shot.image, caption: shot.alt[locale] } : null;
  };
  const host = work.live ? new URL(work.live).host : null;
  const shown: Shot | null =
    id === "overview"
      ? (shots.find((shot) => shot.kind === "film") ?? cover)
      : id === "challenge"
        ? (pictureAt(0) ?? cover)
        : id === "experience"
          ? (shots[Math.min(picked, shots.length - 1)] ?? cover)
          : id === "making"
            ? (pictureAt(1) ?? pictureAt(0) ?? cover)
            : work.devices?.desktop
              ? { kind: "picture", src: work.devices.desktop, caption: host }
              : cover;

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const element = event.target as HTMLElement;
    if (element.tagName === "VIDEO" || element.tagName === "INPUT") return;
    if (event.key === "ArrowRight") go(chapter + 1);
    else if (event.key === "ArrowLeft") go(chapter - 1);
    else return;
    event.preventDefault();
  };

  const live = (testId: string) =>
    work.live ? (
      <a href={work.live} target="_blank" rel="noopener noreferrer" className="hq-action" data-testid={testId}>
        {exhibit.visit} <span aria-hidden="true">↗</span>
        {host && <span className="ml-3 normal-case tracking-normal text-ash">{host}</span>}
      </a>
    ) : null;

  return (
    <PanelShell label={position} title={work.title} testId="exhibit-panel" layout="experience" bare>
      <div className="flex min-h-0 flex-1 flex-col" data-slug={work.slug} data-chapter={id} onKeyDown={onKey}>
        {/* Where the project is, and the ones on either side of it. */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pr-12">
          <p className="hq-label text-ash" data-testid="project-position">
            {position}
          </p>
          <div className="flex gap-2">
            {previous && previousWork && (
              <button type="button" className="hq-label hq-link min-h-10 border border-line px-3" onClick={() => turnTo(previousWork.slug)} aria-label={`${project.previous}: ${previousWork.title}`} data-testid="project-previous">
                ‹ {two(previous.index + 1)} <span className="hidden sm:inline">{previousWork.title}</span>
              </button>
            )}
            {next && nextWork && (
              <button type="button" className="hq-label hq-link min-h-10 border border-line px-3" onClick={() => turnTo(nextWork.slug)} aria-label={`${project.next}: ${nextWork.title}`} data-testid="project-next">
                {two(next.index + 1)} <span className="hidden sm:inline">{nextWork.title}</span> ›
              </button>
            )}
          </div>
        </div>

        {/* On a phone one column that scrolls; from a tablet up, the picture beside the chapter. */}
        <div className="mt-4 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto md:grid md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] md:gap-12 md:overflow-hidden">
          {/* The left: what the chapter shows. */}
          <div className="flex shrink-0 flex-col gap-3 md:min-h-0 md:justify-center">
            {shown && <ShotView shot={shown} title={work.title} number={two(at + 1)} calm={calm} />}
            {id === "experience" && shots.length > 1 && (
              <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6" aria-label={project.screens}>
                {shots.map((shot, index) => (
                  <li key={shot.kind === "film" ? shot.clip.slug : shot.src}>
                    <button
                      type="button"
                      aria-pressed={index === picked}
                      onClick={() => setPicked(index)}
                      className={`relative block w-full border ${index === picked ? "border-signal" : "border-line hover:border-ash"}`}
                      data-testid={`project-shot-${index}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={shot.kind === "film" ? (shot.clip.image ?? "") : shot.src} alt="" className="block aspect-video w-full object-cover" loading="lazy" />
                      {shot.kind === "film" && <span className="hq-label absolute left-1 top-1 bg-ink/80 px-1 text-paper">▶</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* The right: the chapter. */}
          <div key={id} className="shrink-0 pb-4 md:min-h-0 md:overflow-y-auto md:pr-2">
            <p className="hq-label hq-reveal text-signal">
              {two(chapters.indexOf(id) + 1)} · {project.chapters[id]}
            </p>

            {id === "overview" && (
              <>
                <h3 className="hq-reveal mt-4 font-display text-5xl font-semibold leading-[0.95] tracking-tight text-paper sm:text-7xl">{work.title}</h3>
                <div className="hq-reveal mt-5" data-testid="exhibit-status">
                  <SealList seals={seals} />
                </div>
                <p className="hq-label hq-reveal mt-4 text-ash">
                  {work.client && work.client !== true ? `${exhibit.client(work.client)} · ` : ""}
                  {work.kind ?? ""}
                  {work.year ? ` · ${work.year}` : ""}
                </p>
                <p className="hq-reveal mt-3 text-xl leading-snug text-paper sm:text-2xl">{work.tagline[locale]}</p>
                {work.metric && (
                  <p className="hq-reveal mt-4 font-mono text-sm text-signal" data-testid="exhibit-metric">
                    {work.metric[locale]}
                  </p>
                )}
                {work.unofficial && !work.note && <p className="hq-reveal mt-4 border-l border-signal-deep pl-4 text-sm text-ash">{exhibit.concept}</p>}
                {work.note && (
                  <p className="hq-reveal mt-4 border-l border-signal-deep pl-4 text-sm text-ash" data-testid="exhibit-note">
                    {work.note[locale]}
                  </p>
                )}
                {work.summary && (
                  <p className="hq-reveal mt-4 text-sm leading-relaxed text-ash" data-testid="exhibit-summary">
                    {work.summary[locale]}
                  </p>
                )}
                {chapters.length > 2 && (
                  <>
                    <h4 className="hq-label hq-reveal mt-8 text-smoke">{project.contents}</h4>
                    <ol className="hq-reveal mt-2 border-t border-line">
                      {chapters.slice(1).map((chapterId, index) => (
                        <li key={chapterId} className="border-b border-line">
                          <button type="button" className="flex min-h-11 w-full items-center justify-between text-left text-sm text-paper hover:text-signal" onClick={() => go(index + 1)}>
                            <span>{project.chapters[chapterId]}</span>
                            <span className="font-mono text-xs text-smoke">{two(index + 2)}</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
                {work.live && <div className="hq-reveal mt-6">{live("exhibit-live")}</div>}
              </>
            )}

            {id === "challenge" && (
              <>
                {work.problem && (
                  <>
                    <h3 className="hq-label hq-reveal mt-6 text-smoke">{exhibit.problem}</h3>
                    <p className="hq-reveal mt-3 text-2xl font-semibold leading-snug text-paper sm:text-3xl" data-testid="project-problem">
                      {work.problem[locale]}
                    </p>
                  </>
                )}
                {work.result && (
                  <>
                    <h3 className="hq-label hq-reveal mt-7 text-smoke">{exhibit.result}</h3>
                    <p className="hq-reveal mt-3 text-base leading-relaxed text-ash" data-testid="project-result">
                      {work.result[locale]}
                    </p>
                  </>
                )}
              </>
            )}

            {id === "experience" && (
              <>
                {work.gallery.length > 0 && (
                  <>
                    <h3 className="hq-label hq-reveal mt-6 text-smoke">{CASE_LABELS.more[locale]}</h3>
                    <ul className="hq-reveal mt-3 grid grid-cols-3 gap-3" data-testid="exhibit-gallery">
                      {work.gallery.map((shot, index) => (
                        <li key={shot.image}>
                          <button type="button" onClick={() => setPicked(films.length + index)} className="block w-full text-left">
                            <figure>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={shot.image}
                                alt=""
                                width={960}
                                height={600}
                                className={`block h-auto w-full border ${picked === films.length + index ? "border-signal" : "border-line"}`}
                                loading="lazy"
                              />
                              <figcaption className="mt-2 text-xs leading-snug text-ash">{shot.alt[locale].split(":")[0]}</figcaption>
                            </figure>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {work.devices && <Devices devices={work.devices} title={work.title} />}
              </>
            )}

            {id === "making" && (
              <>
                {work.highlights.length > 0 && (
                  <ul className="hq-reveal mt-5 border-t border-line" data-testid="exhibit-highlights">
                    {work.highlights.map((item) => (
                      <li key={item.label.en} className="border-b border-line py-4">
                        <p className="font-display text-lg font-semibold tracking-tight text-paper">{item.label[locale]}</p>
                        <p className="mt-1 text-sm leading-relaxed text-ash">{item.detail[locale]}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {work.stack.length > 0 && (
                  <>
                    <h3 className="hq-label hq-reveal mt-7 text-smoke">{exhibit.stack}</h3>
                    <ul className="hq-reveal mt-3 flex flex-wrap gap-2" data-testid="project-stack">
                      {work.stack.map((item) => (
                        <li key={item} className="border border-line px-2.5 py-1.5 font-mono text-xs text-paper">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}

            {id === "contact" && (
              <>
                <h3 className="hq-reveal mt-4 font-display text-4xl font-semibold leading-tight tracking-tight text-paper sm:text-6xl">{quote.title}</h3>
                <div className="hq-reveal mt-7 flex flex-col items-start gap-3">
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-action border-signal bg-signal text-ink" data-testid="exhibit-quote-end">
                    {exhibit.quote} <span aria-hidden="true">↗</span>
                  </a>
                  {live("exhibit-live-end")}
                </div>
                <div className="hq-reveal mt-7">
                  <Seals />
                </div>
                {next && nextWork && (
                  <button type="button" onClick={() => turnTo(nextWork.slug)} className="hq-reveal group mt-8 flex w-full items-center gap-4 border border-line p-3 text-left hover:border-ash" data-testid="project-up-next">
                    {nextWork.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={nextWork.image} alt="" className="aspect-[16/10] w-36 shrink-0 object-cover" loading="lazy" />
                    )}
                    <span>
                      <span className="hq-label block text-smoke">{project.upNext} →</span>
                      <span className="mt-1 block font-display text-xl font-semibold text-paper group-hover:text-signal">
                        {two(next.index + 1)} {nextWork.title}
                      </span>
                      <span className="mt-2 block">
                        <SealList seals={sealsOf(nextWork, locale, { client: walls.client, concept: walls.concept }).slice(0, 2)} small />
                      </span>
                    </span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* The chapters, and the way to a project of one's own: always on screen. */}
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 md:flex-row md:items-center md:gap-8">
          <ol className="flex min-w-0 flex-1 gap-1 overflow-x-auto" aria-label={work.title}>
            {chapters.map((chapterId, index) => (
              <li key={chapterId} className="min-w-[6.5rem] flex-1">
                <button
                  type="button"
                  onClick={() => go(index)}
                  aria-current={chapterId === id ? "step" : undefined}
                  className={`block min-h-11 w-full border-t-2 pt-2 text-left ${chapterId === id ? "border-signal text-paper" : index < chapters.indexOf(id) ? "border-signal/40 text-ash" : "border-transparent text-smoke hover:text-paper"}`}
                  data-testid={`project-chapter-${chapterId}`}
                >
                  <span className={`block font-mono text-xs ${chapterId === id ? "text-signal" : ""}`}>{two(index + 1)}</span>
                  <span className="block truncate text-sm">{project.chapters[chapterId]}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="flex items-center gap-4">
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-action shrink-0 border-signal bg-signal text-ink" data-autofocus="" data-testid="exhibit-quote">
              {exhibit.quote} <span aria-hidden="true">↗</span>
            </a>
            <p className="hq-label hidden max-w-[14rem] text-smoke lg:block">{project.quoteHint}</p>
          </div>
        </div>
        <p className="hq-label mt-2 hidden text-smoke sm:block">{project.keys}</p>
      </div>
    </PanelShell>
  );
}

/**
 * The archive of the Projects floor, at its board by the lifts, from the bar of the floor and from the menu anywhere
 * in the building: every project, found by what is written (accents or none), by theme and by nature — the two asked
 * apart, each with how many there are, counted from the catalogue. Choosing one takes the visitor to the stage with it.
 */
export function ProjectIndex() {
  const { project, floors, stage } = useDictionary();
  const locale = useLocale();
  // As it was left: a work opened from it, or its site in another tab, gives back the same list at the same place.
  const filter = useShow((state) => state.archive.filter);
  const { keepArchive } = useShow.getState();
  const setFilter = (asked: ArchiveFilter) => keepArchive({ filter: asked, scroll: 0 });
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (list.current) list.current.scrollTop = useShow.getState().archive.scroll;
  }, []);
  const works = worksOf("projects");
  const found = searchWorks(filter);
  const at = new Map(works.map((work, index) => [work.slug, index]));
  // How many each choice would leave, with the rest of what is asked as it is.
  const count = (part: Partial<ArchiveFilter>) => searchWorks({ ...filter, ...part }).length;
  const natures = NATURES.filter((nature) => works.some((work) => natureOf(work) === nature));
  const themes = COLLECTIONS.filter((theme) => works.some((work) => stageOf(work.slug)?.collection === theme));
  const asked = filter.text.trim() !== "" || filter.collection !== null || filter.nature !== null;
  const chip = (on: boolean) => `inline-flex min-h-10 items-center gap-2 border px-3 text-sm ${on ? "border-signal bg-signal/12 text-paper" : "border-line-strong text-ash hover:border-ash hover:text-paper"}`;

  return (
    <PanelShell label={floors.projects.name} title={stage.find.title} testId="project-index" layout="stage" scene>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-col gap-3 border-b border-line pb-4">
          <label className="block max-w-xl">
            <span className="sr-only">{stage.find.search}</span>
            <input
              type="search"
              value={filter.text}
              onChange={(event) => setFilter({ ...filter, text: event.target.value })}
              placeholder={stage.find.placeholder}
              aria-label={stage.find.search}
              autoComplete="off"
              spellCheck={false}
              className="min-h-11 w-full border border-line-strong bg-ink px-4 text-base text-paper placeholder:text-smoke focus-visible:border-signal focus-visible:outline-none"
              data-testid="archive-search"
            />
          </label>
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            {[
              { id: "collection" as const, label: stage.find.collection, all: themes, name: (value: string) => stage.collections[value as (typeof themes)[number]] },
              { id: "nature" as const, label: stage.find.nature, all: natures, name: (value: string) => stage.natures[value as (typeof natures)[number]] },
            ].map((group) => (
              <div key={group.id} role="group" aria-label={group.label} className="flex flex-wrap items-center gap-2" data-testid={`archive-${group.id}`}>
                <span className="hq-label mr-1 text-smoke">{group.label}</span>
                <button type="button" className={chip(filter[group.id] === null)} aria-pressed={filter[group.id] === null} onClick={() => setFilter({ ...filter, [group.id]: null })}>
                  {stage.find.every} <span className="font-mono text-xs text-smoke">{count({ [group.id]: null })}</span>
                </button>
                {group.all.map((value) => (
                  <button key={value} type="button" disabled={filter[group.id] !== value && count({ [group.id]: value }) === 0} className={`${chip(filter[group.id] === value)} disabled:pointer-events-none disabled:opacity-35`} aria-pressed={filter[group.id] === value} onClick={() => setFilter({ ...filter, [group.id]: filter[group.id] === value ? null : value })} data-testid={`archive-${group.id}-${value}`}>
                    {group.name(value)} <span className="font-mono text-xs text-smoke">{count({ [group.id]: value })}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
          <p className="flex min-h-6 items-center gap-5 text-sm text-paper">
            <span aria-live="polite" data-testid="archive-count" data-count={found.length}>
              {stage.find.found(found.length)}
            </span>
            {asked && (
              <button type="button" className="hq-label hq-link min-h-10" onClick={() => setFilter(NO_FILTER)} data-testid="archive-clear">
                {stage.find.clear}
              </button>
            )}
          </p>
        </div>
        {found.length === 0 ? (
          <p className="mt-8 text-lg text-ash" data-testid="archive-none">
            {stage.find.none}
          </p>
        ) : (
          <ul className="mt-5 grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-x-5 gap-y-7 overflow-y-auto pb-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" ref={list} onScroll={(event) => keepArchive({ scroll: event.currentTarget.scrollTop })} data-testid="archive-list">
            {found.map((work, order) => {
              const index = at.get(work.slug)!;
              return (
                <li key={work.slug}>
                  <button type="button" onClick={() => useShow.getState().open(work.slug)} className="group block w-full text-left" data-autofocus={order === 0 ? "" : undefined} data-testid={`index-${work.slug}`}>
                    {work.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={work.image} alt="" width={960} height={600} className="block aspect-[16/10] w-full border border-line object-cover object-top brightness-90 group-hover:border-signal group-hover:brightness-100 group-focus-visible:border-signal" loading="lazy" />
                    )}
                    <span className="mt-2 flex items-baseline gap-2 text-sm font-semibold text-paper group-hover:text-signal group-focus-visible:text-signal">
                      <span className="font-mono text-xs text-signal">{two(index + 1)}</span>
                      <span className="min-w-0">{work.title}</span>
                    </span>
                    <span className="mt-1 block text-xs leading-snug text-ash">
                      {natureLine(work, stage, locale)}
                    </span>
                    <span className="mt-1.5 flex items-center gap-2">
                      <span className="hq-label text-smoke">
                        {work.films.length > 0 && <span title={project.index.film}>▶ </span>}
                        {work.live && <span title={project.index.live}>↗</span>}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PanelShell>
  );
}
