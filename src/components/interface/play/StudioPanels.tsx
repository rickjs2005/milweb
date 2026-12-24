"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CATEGORIES, categoryById, isCategoryId, type CategoryId } from "@/data/categories";
import { CLIPS, clipBySlug, FILMS, walkBySlug, type Clip } from "@/data/portfolio";
import { editionOf, stepsShown } from "@/data/recommend";
import { audio } from "@/game/audio/AudioEngine";
import type { Interactable } from "@/game/interaction/interactables";
import { runtime, timecode } from "@/game/world/floors/film";
import type { Locale } from "@/i18n/config";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useCrew } from "@/store/crew";
import { useInteraction, watching } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { PanelShell } from "./PanelShell";

const reveal = (order: number) => ({ animationDelay: `${order * 80}ms` });

/**
 * A film taken off the page lets its file go: a video element out of the document keeps what it has
 * fetched, and its connection, until somebody collects it. (Asked a moment later: only one that is
 * really gone is let go.)
 */
function letGo(video: HTMLVideoElement | null) {
  if (!video) return;
  return () => {
    window.setTimeout(() => {
      if (video.isConnected) return;
      video.pause();
      video.removeAttribute("src");
      video.load();
    }, 0);
  };
}

/** What the gallery shows: a category, or every film of the room in the order of the five. */
type Shelf = CategoryId | "all";
const SHELVES: readonly Shelf[] = ["all", ...CATEGORIES.map((category) => category.id)];
const filmsOf = (shelf: Shelf): readonly Clip[] => (shelf === "all" ? CLIPS : categoryById(shelf).films);

/** A day of the calendar ("2026-12-13") as the visitor's language writes it: "13 de dez. de 2026". */
function day(date: string, locale: Locale): string {
  const tag = locale === "pt" ? "pt-BR" : locale;
  return new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

/**
 * The archive of the media floor, open: a category of film as a gallery — or, from the archive's end
 * and from the floor's own bar, every film there is — (its name, what it holds, the categories to go
 * between, and its films — picture, shape, length,
 * title, what it is for, what it was made for) and, a film chosen, a player with what is known of
 * it: what it is for, its shape and sound, what it was made for, where it was posted (only where
 * a record says so), whose it is, what it was made with, its day. Back from the player, the
 * gallery is where it was left. A film can also go on the room's big screen; and one that has an
 * excerpt to walk through, onto the strip on the floor.
 */
export function CategoryPanel({ target }: { target: Interactable }) {
  const words = useDictionary();
  const { studio, stations, walls } = words;
  const locale = useLocale();
  const use = useInteraction((state) => state.use);
  const sound = useSettings((state) => state.sound);
  const chooseWalk = useInteraction((state) => state.chooseWalk);
  const close = useInteraction((state) => state.close);
  const strip = useInteraction((state) => state.walk);
  const [id, setId] = useState<Shelf>(isCategoryId(target.slug) ? target.slug : "all");
  // Which film of each category was last chosen: the gallery comes back to it.
  const [chosen, setChosen] = useState<Partial<Record<Shelf, number>>>({});
  const [playing, setPlaying] = useState<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const films = filmsOf(id);
  const said = id === "all" ? studio.everything : studio.categories[id];
  const at = Math.min(chosen[id] ?? 0, films.length - 1);
  const clip = playing === null ? null : films[playing] ?? null;

  // A film playing here has the room to itself, as one on the big screen does (unless the big
  // screen has just taken it over: the cinema keeps the room quiet then).
  const open_ = clip !== null;
  useEffect(() => {
    if (!open_) return;
    audio.duck(true);
    return () => {
      if (useInteraction.getState().film === null) audio.duck(false);
    };
  }, [open_]);

  // On a phone the tabs are a row that scrolls: the open category's tab is brought into it.
  const tabs = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const tab = tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    const row = tabs.current;
    if (tab && row && row.scrollWidth > row.clientWidth) row.scrollLeft = tab.offsetLeft - row.offsetLeft - 8;
  }, [id]);

  // A film opened from the gallery: the way back has the focus (the card it came from is hidden).
  const player = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open_) player.current?.querySelector<HTMLElement>('[data-testid="category-back"]')?.focus({ preventScroll: true });
  }, [open_]);

  // Back in the gallery, the film last chosen has the focus, in view.
  useEffect(() => {
    if (playing !== null) return;
    const card = grid.current?.querySelector<HTMLElement>(`[data-index="${at}"]`);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  }, [playing, at, id]);

  const choose = useCallback((index: number) => setChosen((before) => ({ ...before, [id]: index })), [id]);
  const open = (index: number) => {
    choose(index);
    setPlaying(index);
  };
  const back = useCallback(() => {
    if (playing === null) return false;
    setPlaying(null);
    return true;
  }, [playing]);
  const step = (by: number) => {
    if (playing === null) return;
    const next = (playing + by + films.length) % films.length;
    choose(next);
    setPlaying(next);
  };

  // Arrows go through the films, as in the cinema; Home and End to either end.
  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    let next: number | null = null;
    if (event.key in moves) next = (at + moves[event.key]! + films.length) % films.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = films.length - 1;
    if (next === null) return;
    event.preventDefault();
    choose(next);
    const card = grid.current?.querySelector<HTMLElement>(`[data-index="${next}"]`);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  };
  const onPlayerKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).tagName === "VIDEO") return;
    if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
    else return;
    event.preventDefault();
  };

  const platforms = (list: readonly Clip["madeFor"][number][]) => list.map((on) => studio.platforms[on]).join(" · ");
  const shape = (film: Clip) => (film.wide ? "16:9" : "9:16");
  const name = said.name;
  /** What heads a shelf: its category's number; for every film, how many there are. */
  const numberOf = (shelf: Shelf) => (shelf === "all" ? String(CLIPS.length) : categoryById(shelf).number);
  const facts = useMemo(() => {
    if (!clip) return [];
    const list: { key: string; label: string; value: string }[] = [
      { key: "objective", label: studio.facts.objective, value: clip.objective[locale] },
      { key: "format", label: studio.facts.format, value: `${shape(clip)} · ${runtime(clip.duration)} · ${clip.sound ? studio.sound.on : studio.sound.off}` },
    ];
    if (clip.madeFor.length > 0) list.push({ key: "made-for", label: studio.facts.madeFor, value: platforms(clip.madeFor) });
    if (clip.posted.length > 0) list.push({ key: "posted", label: studio.facts.posted, value: clip.posted.map((post) => `${studio.platforms[post.on]} ${post.account} · ${day(post.date, locale)}`).join(" · ") });
    if (clip.brand) list.push({ key: "brand", label: studio.facts.brand, value: studio.brands[clip.brand] });
    if (clip.tags.length > 0) list.push({ key: "made-with", label: studio.facts.madeWith, value: clip.tags.map((tag) => tag[locale]).join(" · ") });
    if (clip.date) list.push({ key: "date", label: studio.facts.date, value: day(clip.date, locale) });
    return list;
    // `platforms` and `shape` read only `studio`, which is in the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip, locale, studio]);

  return (
    <PanelShell label={stations.creator.name} title={name} testId="category-panel" layout="stage" onEscape={back}>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row" data-category={id} data-view={clip ? "player" : "gallery"}>
        {/* The category, what it holds, and the five to go between. */}
        <aside className={`shrink-0 md:w-72 md:border-r md:border-line md:pr-7 ${clip ? "hidden md:block" : ""}`}>
          <p className="font-display text-5xl font-semibold leading-none text-signal" aria-hidden="true">
            {numberOf(id)}
          </p>
          <p className="mt-4 hidden text-sm leading-relaxed text-ash md:block" data-testid="category-about">
            {said.about}
          </p>
          <ul ref={tabs} className="mt-4 flex gap-2 overflow-x-auto border-line pb-2 md:mt-7 md:block md:border-t md:pb-0" role="tablist" aria-label={stations.creator.name} data-testid="category-tabs">
            {SHELVES.map((item) => (
              <li key={item} className="shrink-0 md:border-b md:border-line">
                <button
                  type="button"
                  role="tab"
                  aria-selected={item === id}
                  onClick={() => {
                    setPlaying(null);
                    setId(item);
                  }}
                  className={`hq-label flex min-h-11 w-full items-center justify-between gap-4 whitespace-nowrap border border-line px-3 text-left md:border-0 md:px-0 ${item === id ? "text-signal" : "text-smoke hover:text-paper"}`}
                  data-testid={`category-tab-${item}`}
                >
                  <span className="min-w-0 truncate py-1 leading-normal">
                    {item === "all" ? studio.everything.name : `${numberOf(item)} ${studio.categories[item].name}`}
                  </span>
                  <span className="shrink-0">{filmsOf(item).length}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* The gallery: kept while a film plays, so that it is where it was left. */}
        <div
          ref={grid}
          className={`mt-3 min-h-0 flex-1 overflow-y-auto md:mt-0 md:pl-7 ${clip ? "hidden" : ""}`}
          onKeyDown={onGridKey}
          data-testid="category-gallery"
        >
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 pb-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {films.map((film, index) => (
              <li key={film.slug}>
                <button
                  type="button"
                  onClick={() => open(index)}
                  onFocus={() => choose(index)}
                  className="group block w-full text-left"
                  aria-label={`${studio.watch}: ${film.title[locale]}`}
                  data-index={index}
                  data-autofocus={index === at ? "" : undefined}
                  data-testid={`category-film-${film.slug}`}
                >
                  <span className={`relative block aspect-[9/14] overflow-hidden bg-ink ${index === at ? "outline outline-2 outline-offset-2 outline-signal" : ""}`}>
                    {film.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={film.image} alt="" loading="lazy" className={`h-full w-full ${film.wide ? "object-contain" : "object-cover"} transition-transform duration-300 group-hover:scale-[1.03]`} />
                    )}
                    <span className="hq-label absolute left-2 top-2 bg-ink/75 px-1.5 py-0.5 text-paper">{shape(film)}</span>
                    <span className="hq-label absolute bottom-2 right-2 bg-ink/75 px-1.5 py-0.5 text-paper">{runtime(film.duration)}</span>
                    {film.posted.length > 0 && <span className="hq-label absolute bottom-2 left-2 bg-signal px-1.5 py-0.5 text-ink">{studio.facts.posted}</span>}
                  </span>
                  <span className={`mt-2.5 block text-sm font-semibold leading-snug ${index === at ? "text-signal" : "text-paper"} group-hover:text-signal`}>{film.title[locale]}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-ash">{film.objective[locale]}</span>
                  {film.madeFor.length > 0 && (
                    <span className="hq-label mt-1.5 block text-smoke">
                      {studio.facts.madeFor} {platforms(film.madeFor)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* The player: the film in its own shape, and what is known of it. */}
        {clip && (
          <div ref={player} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto md:flex-row md:pl-7" onKeyDown={onPlayerKey} data-testid="category-player" data-film={clip.slug}>
            {/* On a phone the way back is over the film, where the thumb is (there is no Escape key). */}
            <button type="button" className="hq-label hq-link -mb-2 min-h-11 self-start text-signal md:hidden" onClick={() => back()} data-testid="category-back-top">
              <span aria-hidden="true">←</span> {studio.back}
            </button>
            <div className="flex shrink-0 items-center justify-center bg-ink md:h-full md:flex-1">
              <video
                key={clip.slug}
                ref={letGo}
                src={clip.video ?? undefined}
                poster={clip.image ?? undefined}
                controls
                autoPlay
                playsInline
                muted={!sound}
                preload="metadata"
                className={clip.wide ? "aspect-video max-h-full w-full" : "aspect-[9/16] max-h-[52vh] md:max-h-full"}
                data-testid="category-video"
              />
            </div>
            <div className="md:w-[26rem] md:shrink-0">
              <p className="hq-label text-signal" data-testid="category-position">
                {categoryById(clip.section).number} · {studio.categories[clip.section].name} · {studio.position(playing! + 1, films.length)}
              </p>
              <h3 className="mt-3 font-display text-2xl font-semibold leading-tight text-paper" data-testid="category-title">
                {clip.title[locale]}
              </h3>
              {clip.unofficial && <p className="hq-label mt-2 text-signal">{walls.concept}</p>}
              <p className="mt-3 text-sm leading-relaxed text-ash">{clip.description[locale]}</p>
              <dl className="mt-5 border-t border-line" data-testid="category-facts">
                {facts.map((fact) => (
                  <div key={fact.key} className="grid grid-cols-[8.5rem_1fr] gap-3 border-b border-line py-2.5 text-sm" data-fact={fact.key}>
                    <dt className="hq-label pt-0.5 text-smoke">{fact.label}</dt>
                    <dd className="text-paper">{fact.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex flex-wrap gap-3">
                <button type="button" className="hq-action" onClick={() => back()} data-autofocus="" data-testid="category-back">
                  <span aria-hidden="true">←</span> {studio.back}
                </button>
                <button type="button" className="hq-action" onClick={() => use(watching(clip.slug))} data-testid="category-big">
                  {studio.big}
                </button>
                {walkBySlug(clip.slug) && (
                  <button
                    type="button"
                    className="hq-action disabled:opacity-60"
                    disabled={strip === clip.slug}
                    onClick={() => {
                      chooseWalk(clip.slug);
                      close();
                    }}
                    data-testid="category-strip"
                  >
                    {strip === clip.slug ? studio.walk.taken : studio.walk.take}
                  </button>
                )}
              </div>
              <div className="mt-4 flex gap-3">
                <button type="button" className="hq-label hq-link min-h-11 px-1" onClick={() => step(-1)} aria-label={studio.previous} data-testid="category-previous">
                  ‹ {studio.previous}
                </button>
                <button type="button" className="hq-label hq-link min-h-11 px-1" onClick={() => step(1)} aria-label={studio.next} data-testid="category-next">
                  {studio.next} ›
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <p className="hq-label mt-2 hidden text-right text-smoke sm:block">{clip ? studio.keys.player : studio.keys.gallery}</p>
    </PanelShell>
  );
}

/**
 * The Media Studio's Editing Technology station, open: the skill the films are made with, as its
 * own repository describes it — what it is, what it does, how it works, the tools it runs or
 * guides, how to install it — and the way to it.
 */
export function SkillPanel() {
  const { studio, stations } = useDictionary();
  const locale = useLocale();
  const skill = FILMS.skill;
  const making = useCrew((state) => state.making);
  const film = making ? clipBySlug(making.slug) : undefined;
  const edition = making?.what === "edition" ? editionOf(making.slug) : null;
  const lit = edition && making ? stepsShown(making.slug) : [];
  const { making: words } = studio.crew;

  return (
    <PanelShell label={stations.technology.name} title={skill.name} testId="skill-panel" scene>
      <div>
        {/* Asked of a film: what has been looked at of it, or that this is how the studio works, and no film's own record. */}
        {making && film && (
          <section className="mb-7 border-l-2 border-signal pl-4" data-testid="making" data-film={film.slug} data-what={making.what}>
            {edition ? (
              <>
                <p className="hq-label text-signal">
                  {words.thisFilm} · {film.title[locale]}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-paper" data-testid="making-edition">
                  {edition.cuts.length === 0
                    ? words.oneTake(timecode(edition.from), timecode(edition.to))
                    : words.cuts(edition.cuts.length, timecode(edition.from), timecode(edition.to), edition.cuts.map((at) => timecode(at)).join(", "))}{" "}
                  {edition.sound ? words.sound : words.silent}
                </p>
                <button
                  type="button"
                  className="hq-action mt-3"
                  onClick={() => useCrew.getState().toDesk(film.slug)}
                  data-testid="making-desk"
                >
                  {words.desk}
                </button>
              </>
            ) : (
              <p className="text-sm leading-relaxed text-paper" data-testid="making-general">
                {words.general}
              </p>
            )}
          </section>
        )}
        <p className="hq-label hq-reveal text-signal" style={reveal(0)} data-testid="skill-version">
          v{skill.version} · {studio.licence(skill.licence)}
        </p>
        <p className="hq-reveal mt-3 text-base leading-relaxed text-ash" style={reveal(1)}>
          {skill.kind[locale]}
        </p>
        <p className="hq-reveal mt-5" style={reveal(2)}>
          <a href={skill.url} target="_blank" rel="noopener noreferrer" className="hq-action" data-testid="skill-github" data-autofocus="">
            {studio.github} <span aria-hidden="true">↗</span>
          </a>
        </p>
        <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(3)}>
          {studio.does}
        </h3>
        <ul className="mt-3 space-y-2" data-testid="skill-does">
          {skill.does.map((line, at) => (
            <li key={line.en} className="hq-reveal border-l border-signal-deep pl-3 text-sm leading-relaxed text-ash" style={reveal(4 + at)}>
              {line[locale]}
            </li>
          ))}
        </ul>
        <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(10)}>
          {studio.flow}
        </h3>
        <ol className="mt-3 flex flex-wrap gap-2" data-testid="skill-flow">
          {skill.flow.map((step, at) => (
            <li key={step.en} className={`hq-label border px-2 py-1 ${lit.includes(at) ? "border-signal bg-signal/15 text-paper" : lit.length > 0 ? "border-line text-smoke" : "border-line text-paper"}`} data-lit={lit.includes(at)}>
              <span className="text-signal">{String(at + 1).padStart(2, "0")}</span> {step[locale]}
            </li>
          ))}
        </ol>
        <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(11)}>
          {studio.tools}
        </h3>
        <p className="mt-3 font-mono text-xs text-paper">{skill.tools.join(" · ")}</p>
        <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(12)}>
          {studio.install}
        </h3>
        <pre className="mt-3 overflow-x-auto border border-line p-3 font-mono text-xs text-paper">
          npx skills add rickjs2005/milweb-video-studio --skill milweb-video-studio -a claude-code -g
        </pre>
      </div>
    </PanelShell>
  );
}
