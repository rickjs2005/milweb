"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { CLIPS, worksOf, type Work } from "@/data/portfolio";
import { BENCH_IDS, draftAction, PRESENTATION, titleParts } from "@/data/atelier";
import { interactablesAt, type Interactable } from "@/game/interaction/interactables";
import { atelierLink, type IndexTab, type ScreenRect } from "@/game/world/floors/atelier/link";
import { STAGE_REST } from "@/game/world/floors/atelier/Macaw";
import { COFFEE_BOOK, PAPER_CITY } from "@/game/world/floors/atelier/plan";
import { drawArt, loadArt } from "@/game/world/floors/atelier/art";
import { paintDrawing } from "@/game/world/floors/atelier/sheets";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { useWorld } from "@/store/world";
import { PanelShell } from "./PanelShell";
import { ModelCredit } from "../ModelCredit";

/**
 * The atelier's panels (the sketch room, "O Ateliê do Impossível", 20 Dec 2026): what the visitor
 * holds while they look into one of its things. Each takes the hand for itself — a drag over the
 * scene, the arrows, a touch — so that the same gesture never also walks or turns the camera; each
 * has a way back in sight, and Escape. What they do to the scene goes through atelierLink.
 */

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** A layer over the whole scene that tells the scene where the pointer is (and keeps it from walking). */
function PointerLayer({ onDrag, testId }: { onDrag?: (dx: number, phase: "start" | "move" | "end") => void; testId: string }) {
  const start = useRef<number | null>(null);
  useEffect(() => {
    atelierLink.pointer = { ...atelierLink.pointer, active: true };
    return () => {
      atelierLink.pointer = { x: 0, y: 0, down: false, active: false };
    };
  }, []);
  const at = (event: PointerEvent<HTMLDivElement>, down: boolean) => {
    atelierLink.pointer = { x: (event.clientX / window.innerWidth) * 2 - 1, y: 1 - (event.clientY / window.innerHeight) * 2, down, active: true };
  };
  return (
    <div
      className="fixed inset-0"
      style={{ touchAction: "none" }}
      data-testid={testId}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = event.clientX;
        at(event, true);
        onDrag?.(0, "start");
      }}
      onPointerMove={(event) => {
        at(event, start.current !== null);
        if (start.current !== null) onDrag?.((event.clientX - start.current) / Math.max(320, window.innerWidth), "move");
      }}
      onPointerUp={(event) => {
        start.current = null;
        at(event, false);
        onDrag?.(0, "end");
      }}
      onPointerCancel={(event) => {
        start.current = null;
        at(event, false);
        onDrag?.(0, "end");
      }}
    />
  );
}

/** The macaw given life: a drag sideways, a swipe or the arrows take it from the drawing to the feathers and back. */
export function MacawPanel() {
  const { atelier, floors } = useDictionary();
  const close = useInteraction((state) => state.close);
  const [stage, setStage] = useState(STAGE_REST);
  const from = useRef(STAGE_REST);
  useEffect(() => {
    atelierLink.stage = stage;
  }, [stage]);
  // Let go, it goes back to the drawing it was at rest.
  useEffect(
    () => () => {
      atelierLink.stage = null;
    },
    [],
  );
  const step = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight" || event.key === "ArrowUp") setStage((value) => clamp(value + 0.08));
    else if (event.key === "ArrowLeft" || event.key === "ArrowDown") setStage((value) => clamp(value - 0.08));
    else return;
    event.preventDefault();
  };
  const [drawing, folded, feathers] = atelier.macaw.stages;
  return (
    <PanelShell label={floors.sketches.name} title={atelier.macaw.title} testId="macaw-panel" layout="corner" scene plain>
      <PointerLayer
        testId="macaw-drag"
        onDrag={(dx, phase) => {
          if (phase === "start") from.current = stage;
          else if (phase === "move") setStage(clamp(from.current + dx * 1.6));
        }}
      />
      <div className="relative" onKeyDown={step}>
        <p className="text-sm leading-relaxed text-ash" data-testid="macaw-hint">
          {atelier.macaw.hint}
        </p>
        <label className="mt-4 block">
          <span className="sr-only">{atelier.macaw.slider}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(stage * 100)}
            onChange={(event) => setStage(Number(event.target.value) / 100)}
            className="h-11 w-full cursor-pointer accent-[#ff4f00]"
            aria-valuetext={stage < 0.34 ? drawing : stage < 0.67 ? folded : feathers}
            data-testid="macaw-stage"
            data-autofocus=""
          />
        </label>
        <div className="hq-label mt-1 flex justify-between text-smoke" aria-hidden="true">
          <span className={stage < 0.34 ? "text-signal" : ""}>{drawing}</span>
          <span className={stage >= 0.34 && stage < 0.67 ? "text-signal" : ""}>{folded}</span>
          <span className={stage >= 0.67 ? "text-signal" : ""}>{feathers}</span>
        </div>
        <button type="button" onClick={close} className="hq-label hq-link mt-4 inline-flex min-h-11 items-center" data-testid="macaw-back">
          ← {atelier.back}
        </button>
        <ModelCredit words={atelier.macaw.credit} className="mt-2 text-[11px] leading-snug text-smoke" testId="macaw-credit" />
      </div>
    </PanelShell>
  );
}

/** Polls where the scene says the book's "open project" is on the screen. */
function useMarker(): ScreenRect | null {
  const [rect, setRect] = useState<ScreenRect | null>(null);
  useEffect(() => {
    let frame = 0;
    let last = "";
    const look = () => {
      const now = atelierLink.marker;
      const key = now ? `${Math.round(now.x)},${Math.round(now.y)},${Math.round(now.width)},${Math.round(now.height)}` : "";
      if (key !== last) {
        last = key;
        setRect(now ? { ...now } : null);
      }
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, []);
  return rect;
}

const two = (value: number) => String(value).padStart(2, "0");

/** A sketch's notebook as a thing to open: its bench's own (within reach before its sheet), or one for the notebook alone. */
export function draftTarget(slug: string): Interactable | null {
  const index = worksOf("sketches").findIndex((work) => work.slug === slug);
  if (index < 0) return null;
  return interactablesAt("sketches").find((thing) => thing.kind === "draft" && thing.slug === slug) ?? { id: `draft:sketches:${slug}`, place: "sketches", kind: "draft", position: [0, 0, 0], radius: 0, index, slug };
}

/** Opens a panel over the one open now: closing it goes back to this one (atelier/link.ts, trail). */
function useOpenOver(): (next: Interactable) => void {
  const open = useInteraction((state) => state.use);
  return (next) => {
    const now = useInteraction.getState().panel;
    if (now) atelierLink.trail.push(now);
    open(next);
  };
}

/** To a sketch's notebook from one of its own things (its book, its city): back to the one it was opened from, or a new one. */
function useToDraft(): (slug: string) => void {
  const openOver = useOpenOver();
  const close = useInteraction((state) => state.close);
  return (slug) => {
    const below = atelierLink.trail.at(-1);
    if (below?.kind === "draft" && below.slug === slug) close();
    else {
      const target = draftTarget(slug);
      if (target) openOver(target);
    }
  };
}

/**
 * The coffee farm's book, looked into from close (the second reference): its left page has the
 * piece's name, a drawing of the coffee plant and "open project" on an orange tab, painted on the
 * page; the tab is a button laid exactly over it. The pointer turns the view a little.
 */
export function BookPanel({ target }: { target: Interactable }) {
  const { atelier, floors } = useDictionary();
  const close = useInteraction((state) => state.close);
  const toDraft = useToDraft();
  const marker = useMarker();
  const work = worksOf("sketches").find((each) => each.slug === (target.slug ?? COFFEE_BOOK.slug));
  if (!work) return null;
  return (
    <PanelShell label={floors.sketches.name} title={work.title} testId="book-panel" layout="surface" scene>
      <PointerLayer testId="book-look" />
      <button type="button" onClick={close} className="hq-label hq-link absolute left-4 top-16 z-10 inline-flex min-h-11 items-center gap-2 text-paper sm:left-8 sm:top-20" data-testid="book-back">
        <span aria-hidden="true">←</span> {atelier.back}
      </button>
      {marker ? (
        <button
          type="button"
          onClick={() => toDraft(work.slug)}
          className="absolute z-10 rounded-sm outline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff4f00]"
          style={{ left: marker.x, top: marker.y, width: marker.width, height: marker.height }}
          aria-label={`${atelier.book.open}: ${work.title}`}
          data-testid="book-open"
          data-autofocus=""
        />
      ) : (
        <button type="button" onClick={() => toDraft(work.slug)} className="hq-action absolute bottom-24 left-1/2 z-10 -translate-x-1/2" data-testid="book-open" data-autofocus="">
          {atelier.book.open} <span aria-hidden="true">↗</span>
        </button>
      )}
      <p className="hq-label pointer-events-none absolute bottom-8 left-1/2 z-10 w-[min(90vw,34rem)] -translate-x-1/2 text-center text-ash" data-testid="book-hint">
        {atelier.book.hint}
      </p>
    </PanelShell>
  );
}

/** The wave of wooden balls: a drag on a ball, or a push from here; and once it has moved, how it is made. */
export function WavePanel() {
  const { atelier, floors } = useDictionary();
  const close = useInteraction((state) => state.close);
  const [tried, setTried] = useState(false);
  return (
    <PanelShell label={floors.sketches.name} title={atelier.wave.title} testId="wave-panel" layout="corner" scene plain>
      <PointerLayer testId="wave-drag" onDrag={(_, phase) => phase === "end" && setTried(true)} />
      <div className="relative">
        <p className="text-sm leading-relaxed text-ash" data-testid="wave-hint">
          {atelier.wave.hint}
        </p>
        <button
          type="button"
          onClick={() => {
            atelierLink.pushes += 1;
            setTried(true);
          }}
          className="hq-action mt-4"
          data-testid="wave-push"
          data-autofocus=""
        >
          {atelier.wave.push}
        </button>
        {tried && (
          <p className="mt-4 border-l border-signal-deep pl-3 text-xs leading-relaxed text-ash" data-testid="wave-how">
            {atelier.wave.how}
          </p>
        )}
        <button type="button" onClick={close} className="hq-label hq-link mt-3 inline-flex min-h-11 items-center" data-testid="wave-back">
          ← {atelier.back}
        </button>
      </div>
    </PanelShell>
  );
}

/** The paper city of a piece: its folded map rises into a block of paper while this is open; the piece's own sheet from here. */
export function CityPanel({ target }: { target: Interactable }) {
  const { atelier } = useDictionary();
  const locale = useLocale();
  const close = useInteraction((state) => state.close);
  const toDraft = useToDraft();
  const work = worksOf("sketches").find((each) => each.slug === (target.slug ?? PAPER_CITY.slug));
  if (!work) return null;
  return (
    <PanelShell label={work.status?.[locale] ?? work.kind ?? ""} title={work.title} testId="city-panel" layout="aside" scene plain>
      <p className="text-base text-paper">{work.tagline[locale]}</p>
      <p className="mt-3 text-sm text-ash" data-testid="city-hint">
        {atelier.city.hint}
      </p>
      <div className="mt-6 flex flex-col items-start gap-2">
        <button type="button" onClick={() => toDraft(work.slug)} className="hq-action" data-testid="city-open" data-autofocus="">
          {atelier.book.open} <span aria-hidden="true">↗</span>
        </button>
        <button type="button" onClick={close} className="hq-label hq-link inline-flex min-h-11 items-center" data-testid="city-back">
          ← {atelier.back}
        </button>
      </div>
    </PanelShell>
  );
}

/**
 * The notebook of every sketch (Rick's brief of 21 Dec 2026): at the lectern by the lifts, by the
 * notebook under the macaw, and from the menu anywhere. Every sketch of the catalogue by its title,
 * a tab for all of them and one for each bench; a title opens its notebook in one gesture, and
 * closing that comes back here, on the same tab. Nothing is said of a piece the catalogue does not say.
 */
export function SketchIndexPanel() {
  const { atelier, walls } = useDictionary();
  const locale = useLocale();
  const openOver = useOpenOver();
  const works = worksOf("sketches");
  const tabs: { id: IndexTab; name: string; slugs: string[] }[] = [
    { id: "all" as IndexTab, name: atelier.index.all, slugs: works.map((work) => work.slug) },
    ...BENCH_IDS.map((bench) => ({ id: bench as IndexTab, name: atelier.benches[bench], slugs: works.filter((work) => PRESENTATION[work.slug]?.bench === bench).map((work) => work.slug) })),
  ].filter((tab) => tab.slugs.length > 0);
  const [tab, setTab] = useState<IndexTab>(() => (tabs.some((each) => each.id === atelierLink.indexTab) ? atelierLink.indexTab : "all"));
  const [last] = useState(() => atelierLink.indexFocus);
  const shown = tabs.find((each) => each.id === tab) ?? tabs[0]!;
  // The tab chosen is kept for the next time the notebook opens (coming back from a sketch).
  useEffect(() => {
    atelierLink.indexTab = tab;
  }, [tab]);
  const choose = (id: IndexTab) => setTab(id);
  return (
    <PanelShell label={atelier.every(String(works.length))} title={atelier.index.title} testId="index-panel" layout="card">
      {/* The notebook's cover: the macaw that leaves its page, on its paper. */}
      <div className="nb-cover">
        <span className="nb-cover-art" aria-hidden="true" />
        <p>{atelier.index.intro}</p>
      </div>
      <div role="tablist" aria-label={atelier.index.title} className="mt-4 flex flex-wrap gap-2">
        {tabs.map((each) => (
          <button
            key={each.id}
            type="button"
            role="tab"
            aria-selected={each.id === shown.id}
            onClick={() => choose(each.id)}
            className={`hq-label inline-flex min-h-11 items-center border px-3 ${each.id === shown.id ? "border-signal text-signal" : "border-line text-ash hover:text-paper"}`}
            data-testid={`index-tab-${each.id}`}
          >
            {each.name} · {each.slugs.length}
          </button>
        ))}
      </div>
      <p className="hq-label mt-4 text-smoke" data-testid="index-count">
        {atelier.index.count(String(shown.slugs.length))}
      </p>
      <ul className="mt-2 border-t border-line" role="tabpanel" data-testid="index-list" data-tab={shown.id}>
        {shown.slugs.map((slug) => {
          const work = works.find((each) => each.slug === slug)!;
          const bench = PRESENTATION[slug]?.bench;
          return (
            <li key={slug} className="border-b border-line">
              <button
                type="button"
                onClick={() => {
                  const target = draftTarget(slug);
                  if (!target) return;
                  atelierLink.indexFocus = slug;
                  openOver(target);
                }}
                className="group flex min-h-14 w-full items-baseline gap-4 py-3 text-left"
                data-testid="index-item"
                data-slug={slug}
                data-autofocus={slug === (last ?? shown.slugs[0]) ? "" : undefined}
              >
                <span className="w-7 shrink-0 font-mono text-xs text-signal">{two(works.indexOf(work) + 1)}</span>
                <span className="flex-1">
                  <span className="block font-display text-lg font-semibold leading-tight text-paper group-hover:text-signal group-focus-visible:text-signal">{work.title}</span>
                  <span className="mt-1 block text-xs text-smoke">
                    {shown.id === "all" && bench ? `${atelier.benches[bench]} · ` : ""}
                    {work.unofficial ? walls.concept : (work.status?.[locale] ?? work.tagline[locale])}
                  </span>
                </span>
                <span aria-hidden="true" className="text-ash group-hover:text-signal">
                  →
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </PanelShell>
  );
}

/**
 * A sketch's illustration, as its sheet has it (art.ts), on a canvas of the page's own: its white
 * goes by multiplication over the paper under it. The room's own drawing (sheets.ts) takes its place
 * when it does not come, or when the sketch has none. What comes after the page has been turned is
 * let go.
 */
function DraftDrawing({ slug, seed }: { slug: string; seed: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [shown, setShown] = useState<"" | "art" | "drawing">("");
  const drawing = PRESENTATION[slug]?.drawing ?? "print";
  const art = PRESENTATION[slug]?.art;
  const picture = worksOf("sketches").find((work) => work.slug === slug)?.image ?? null;
  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    let gone = false;
    const paint = (image: HTMLImageElement | null) => {
      if (gone) return;
      ctx.clearRect(0, 0, element.width, element.height);
      paintDrawing(ctx, element.width, element.height, drawing, seed, image);
      setShown("drawing");
    };
    const fallback = () => {
      if (gone) return;
      if (drawing === "print" && picture) {
        const image = new Image();
        image.onload = () => paint(image);
        image.onerror = () => paint(null);
        image.src = picture;
      } else paint(null);
    };
    if (art) {
      loadArt(art)
        .then((ready) => {
          if (gone) return;
          ctx.clearRect(0, 0, element.width, element.height);
          drawArt(ctx, ready, 0, 0, element.width, false);
          setShown("art");
        })
        .catch(fallback);
    } else fallback();
    return () => {
      gone = true;
    };
  }, [art, drawing, seed, picture]);
  // Never a target of the hand: the game takes a press on a canvas for a press on the scene (it would take the mouse for its camera).
  return <canvas ref={canvas} width={512} height={512} className="nb-drawing" aria-hidden="true" data-testid="draft-drawing" data-drawing={drawing} data-art={art ?? ""} data-shown={shown} />;
}

/** Seconds as a clock says them: 6.2 is "0:06". */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${two(Math.floor(seconds % 60))}`;

/** How far aside the tracing paper lies when a notebook is opened: the result is seen, and there is paper left to drag. */
const VELLUM_REST = 0.79;

/**
 * A sketch's notebook, opened on its bench (Rick's briefs of 21 Dec 2026; redrawn on the 22nd after
 * his reference): on a desk of dark wood, on the left page its number, its bench, its name, its
 * illustration and the short question it set out to answer; on the right one its real film (or
 * picture) in its own proportions, a sheet of tracing paper drawn half aside over it, what can be
 * done with it on a strip of tape right under it, and three frames of the film, each a way into it.
 * The ways back, before and after stay over the book however far it is read. On a phone the pages
 * follow one another. The pieces' own gestures (the coffee farm's book, the paper city) are offered
 * from here while the visitor is in the atelier; the piece's whole record is always a link away.
 */
export function DraftPanel({ target }: { target: Interactable }) {
  const { atelier, floors } = useDictionary();
  const close = useInteraction((state) => state.close);
  const open = useInteraction((state) => state.use);
  const works = worksOf("sketches");
  const at = works.findIndex((each) => each.slug === target.slug);
  const work = works[at];
  const [fromIndex] = useState(() => atelierLink.trail.at(-1)?.kind === "sketchIndex");
  if (!work) return null;
  // To the one before or after it, round from the last to the first: another page of the same
  // notebook, so what this one was opened from is still where closing it goes.
  const turn = (by: 1 | -1) => {
    const next = draftTarget(works[(at + by + works.length) % works.length]!.slug);
    if (next) open(next);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.key !== "ArrowRight" && event.key !== "ArrowLeft") || event.altKey || event.ctrlKey || event.metaKey) return;
    // A film's own keys are the film's.
    if ((event.target as HTMLElement).tagName === "VIDEO") return;
    event.preventDefault();
    turn(event.key === "ArrowRight" ? 1 : -1);
  };
  return (
    <PanelShell label={`${atelier.draft.of(two(at + 1), two(works.length))} · ${floors.sketches.name}`} title={work.title} testId="draft-panel" layout="surface" scene>
      <div className="nb" onKeyDown={onKeyDown}>
        <div className="nb-bar">
          <button type="button" onClick={close} className="nb-way" data-testid="draft-back">
            <span aria-hidden="true">←</span> {fromIndex ? atelier.draft.toIndex : atelier.draft.toRoom}
          </button>
          <nav className="nb-turn" aria-label={atelier.draft.turn}>
            <button type="button" onClick={() => turn(-1)} className="nb-way" data-testid="draft-previous">
              {atelier.draft.previous}
            </button>
            <span aria-hidden="true">/</span>
            <button type="button" onClick={() => turn(1)} className="nb-way" data-testid="draft-next">
              {atelier.draft.next} <span aria-hidden="true">→</span>
            </button>
          </nav>
          <p className="sr-only" aria-live="polite">
            {atelier.draft.of(two(at + 1), two(works.length))}: {work.title}
          </p>
        </div>
        <DraftSpread key={work.slug} work={work} number={at + 1} of={works.length} />
      </div>
    </PanelShell>
  );
}

/** The two pages open at one sketch. Everything done to them — the paper drawn aside, the film — is that sketch's: another's begins anew. */
function DraftSpread({ work, number, of }: { work: Work; number: number; of: number }) {
  const { atelier, walls } = useDictionary();
  const locale = useLocale();
  const openOver = useOpenOver();
  const inAtelier = useWorld((state) => state.place === "sketches");
  const [lifted, setLifted] = useState(VELLUM_REST);
  const [calm] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  // The hand's drag: where the paper was, how far the hand has gone (summed from each move: the game may
  // hold the mouse for its camera, and then the pointer's place on the screen stands still), how wide the picture is.
  const drag = useRef<{ moved: number; from: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const presentation = PRESENTATION[work.slug];
  const action = draftAction(work, presentation);
  // A film that shows it, as the media floor has it (the catalogue's own file).
  const clip = CLIPS.find((each) => work.films.includes(each.slug) && each.video);
  const [name, rest] = titleParts(work.title);
  const play = (from?: number) => {
    setLifted(1);
    const film = video.current;
    if (!film) return;
    if (from !== undefined) film.currentTime = from;
    void film.play().catch(() => undefined);
  };
  const study = () => openOver({ id: `exhibit:sketches:${work.slug}`, place: "sketches", kind: "exhibit", position: [0, 0, 0], radius: 0, index: number - 1, slug: work.slug });
  const gesture =
    inAtelier && work.slug === COFFEE_BOOK.slug
      ? { label: atelier.draft.farm, open: () => openOver({ id: "book:sketches", place: "sketches", kind: "book", position: [0, 0, 0], radius: 0, index: number - 1, slug: work.slug }) }
      : inAtelier && work.slug === PAPER_CITY.slug
        ? { label: atelier.draft.city, open: () => openOver({ id: "city:sketches", place: "sketches", kind: "city", position: [0, 0, 0], radius: 0, index: number - 1, slug: work.slug }) }
        : null;
  // Said once in the notebook: that it is nobody's official piece, or what it is. The whole caveat is in its record.
  const status = work.unofficial ? walls.concept : (work.status?.[locale] ?? null);
  const note = work.note?.[locale] ?? null;
  const seed = 501 + (number - 1) * 37 + 7;
  const drop = () => {
    drag.current = null;
    setDragging(false);
  };
  return (
    <div className="nb-desk" data-slug={work.slug} data-action={action ?? ""} data-lifted={lifted >= 1 ? "1" : "0"}>
      <div className="nb-book">
        {/* The left page: number, bench, name, illustration, question. */}
        <section className="nb-page nb-left" data-testid="draft-left">
          <p className="nb-number">
            <span data-testid="draft-number">{atelier.draft.of(two(number), two(of))}</span>
            {presentation && <span>{atelier.benches[presentation.bench]}</span>}
          </p>
          <h3 className="nb-title" data-testid="draft-title">
            {name}
            {rest && (
              <>
                <span className="sr-only">: </span>
                <span className="nb-subtitle">{rest}</span>
              </>
            )}
          </h3>
          <div className="nb-art">
            <DraftDrawing slug={work.slug} seed={seed} />
          </div>
          {presentation ? (
            <p className="nb-question" data-testid="draft-question">
              {presentation.question[locale]}
            </p>
          ) : (
            <p className="nb-note">{work.tagline[locale]}</p>
          )}
        </section>
        {/* The right page: the real film or picture under the tracing paper, what can be done with it right under it. */}
        <section className="nb-page nb-right" data-testid="draft-right">
          <p className="nb-head">
            <span>{atelier.draft.result}</span>
            {status && <span data-testid="draft-status">{status}</span>}
          </p>
          <figure
            className="nb-result"
            data-film={clip ? "1" : "0"}
            onPointerDown={(event) => {
              if (lifted >= 1 && clip) return;
              // Held by the hand while it drags (a pointer the browser no longer has cannot be held: it drags all the same).
              try {
                event.currentTarget.setPointerCapture(event.pointerId);
              } catch {
                /* nothing to hold */
              }
              drag.current = { moved: 0, from: lifted, width: event.currentTarget.clientWidth };
              setDragging(true);
            }}
            onPointerMove={(event) => {
              const held = drag.current;
              if (!held) return;
              held.moved += event.movementX;
              setLifted(clamp(held.from + held.moved / Math.max(120, held.width * 0.8)));
            }}
            onPointerUp={() => {
              const held = drag.current;
              drop();
              if (!held) return;
              // A press that went nowhere is a press on the film.
              if (Math.abs(held.moved) < 4 && clip) play();
              else setLifted((value) => (value > 0.88 ? 1 : value < 0.08 ? 0 : value));
            }}
            onPointerCancel={drop}
            data-testid="draft-result"
          >
            {clip ? (
              <video ref={video} src={clip.video!} poster={clip.image ?? work.image ?? undefined} controls={lifted >= 1} preload="none" playsInline aria-label={clip.title[locale]} data-testid="draft-film" />
            ) : work.image ? (
              // The piece's own picture, only now that its notebook is open.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={work.image} alt={work.gallery[0]?.alt[locale] ?? work.title} width={960} height={600} loading="eager" draggable={false} data-testid="draft-image" />
            ) : (
              <p className="nb-none">{atelier.draft.none}</p>
            )}
            {/* The tracing paper, the illustration faint through it: dragged aside to the right, or lifted by a button. */}
            <div
              className="nb-vellum"
              style={{ transform: `translateX(${(lifted * 102).toFixed(1)}%)`, transition: dragging || calm ? "none" : undefined }}
              aria-hidden="true"
              data-testid="draft-vellum"
            >
              <DraftDrawing slug={work.slug} seed={seed} />
              <p>{atelier.draft.vellum}</p>
            </div>
          </figure>
          <div className="nb-do" data-testid="draft-actions">
            {(action === "play" || action === "open") && work.live && (
              <a href={work.live} target="_blank" rel="noopener noreferrer" className="nb-tape" data-testid="draft-action" data-autofocus="">
                {atelier.draft.actions[action]} <span aria-hidden="true">↗</span>
                <span className="sr-only"> ({atelier.draft.newTab})</span>
              </a>
            )}
            {clip && (
              <button type="button" onClick={() => play()} className={action === "demo" ? "nb-tape" : "nb-link"} data-testid={action === "demo" ? "draft-action" : "draft-demo"} data-autofocus={action === "demo" ? "" : undefined}>
                <span aria-hidden="true">▶</span> {atelier.draft.actions.demo}
              </button>
            )}
            {action === "study" && (
              <button type="button" onClick={study} className="nb-tape" data-testid="draft-action" data-autofocus="">
                {atelier.draft.actions.study} <span aria-hidden="true">→</span>
              </button>
            )}
            {action === null && <p className="nb-note">{atelier.draft.none}</p>}
            {lifted < 1 && !clip && (
              <button type="button" onClick={() => setLifted(1)} className="nb-link" data-testid="draft-reveal">
                {atelier.draft.reveal} <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
          {clip?.moments && (
            <ol className="nb-moments" aria-label={atelier.draft.moments} data-testid="draft-moments">
              {clip.moments.map((moment) => (
                <li key={moment.at}>
                  <button type="button" onClick={() => play(moment.at)} aria-label={atelier.draft.from(clock(moment.at))} data-testid="draft-moment">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={moment.image} alt="" width={384} height={216} loading="eager" draggable={false} />
                    <span aria-hidden="true">{clock(moment.at)}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div className="nb-foot">
            {note && <p className="nb-note">{note}</p>}
            <p className="nb-links">
              {gesture && (
                <button type="button" onClick={gesture.open} className="nb-link" data-testid="draft-gesture">
                  {gesture.label} <span aria-hidden="true">→</span>
                </button>
              )}
              {action !== "study" && (work.image || work.gallery.length > 0) && (
                <button type="button" onClick={study} className="nb-link" data-testid="draft-study">
                  {atelier.draft.actions.study} <span aria-hidden="true">→</span>
                </button>
              )}
            </p>
          </div>
        </section>
        <span className="nb-ribbon" aria-hidden="true" />
        <span className="nb-clip nb-clip-right" aria-hidden="true" />
        <span className="nb-clip nb-clip-left" aria-hidden="true" />
      </div>
    </div>
  );
}
