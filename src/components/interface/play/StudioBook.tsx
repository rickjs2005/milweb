"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { playerLink } from "@/game/player/link";
import { elevation, frame, opened, volume, type Part, type Stroke } from "@/game/world/layout/drawing";
import { REFLECTIONS, type ReflectionId } from "@/game/world/lobby/sentences";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { useLobby } from "@/store/lobby";
import { pathOf, type Point } from "../loading/outline";
import { PanelShell } from "./PanelShell";
import "./studio-book.css";

/*
 * The studio's notebook, read (24 Dec 2026, Rick's brief "Fachada e térreo", 07): the book that lies open on the table of
 * the waiting area (world/lobby/OpenBook.ts), on the whole screen. It has two parts, and both are a press away from
 * anywhere in it: how the building was drawn, three pages of it, and the four sentences the lobby keeps. It is of the
 * family of the sketch room's notebooks (globals.css, .nb), on the lobby's stone in place of their wood. Nothing in it
 * turns by itself, and the way out is always in sight, over the page and outside of what scrolls.
 */

/** What each page has drawn on it, in the order of the dictionary's (`book.pages`). */
const DRAWINGS = [elevation, volume, opened] as const;
/** The leaves of the notebook, one after another: the three pages, and then the sentences. */
export const LEAVES = [1, 2, 3, "reflections"] as const;
export type Leaf = (typeof LEAVES)[number];

/** Units of a drawing on the screen to a metre of the building. */
const UNITS = 10;
/** How far the arrows move a page that is taller than the screen, at each press (pixels). */
const STEP = 90;

/** The lines of a drawing as few paths: one for each thing that is drawn, and each weight it is drawn with. */
function pathsOf(strokes: readonly Stroke[]): { readonly name: Part; readonly weight: number; readonly d: string }[] {
  const { x0, y1 } = frame();
  const paths = new Map<string, { name: Part; weight: number; d: string }>();
  for (const { name, weight, points } of strokes) {
    const d = pathOf(points.map(([x, y]): Point => [(x - x0) * UNITS, (y1 - y) * UNITS]));
    const path = paths.get(`${name}:${weight}`);
    if (path) path.d += ` ${d}`;
    else paths.set(`${name}:${weight}`, { name, weight, d });
  }
  return [...paths.values()];
}

/** One of the three drawings. They share a frame: the building does not move as the page is turned. */
function Study({ page }: { page: number }) {
  const { book } = useDictionary();
  const id = useId();
  const paths = useMemo(() => pathsOf(DRAWINGS[page]!()), [page]);
  const { x0, x1, y0, y1 } = frame();
  const { name, description } = book.pages[page]!.drawing;
  return (
    <svg viewBox={`0 0 ${Math.round((x1 - x0) * UNITS)} ${Math.round((y1 - y0) * UNITS)}`} className="sb-study" role="img" aria-labelledby={`${id}-name`} aria-describedby={`${id}-what`} data-testid="book-drawing">
      <title id={`${id}-name`}>{name}</title>
      <desc id={`${id}-what`}>{description}</desc>
      {/* The outline is one line from foot to foot, and is drawn as one (studio-book.css): its length is 1, whatever it is. */}
      {paths.map(({ name: part, weight, d }) => (
        <path key={`${part}:${weight}`} d={d} data-part={part} pathLength={part === "outline" ? 1 : undefined} style={{ "--weight": weight } as CSSProperties} />
      ))}
    </svg>
  );
}

/**
 * A sentence the lobby keeps: what was said, by whom, where and when; a note on it; and, where this is a translation, what
 * was actually said, under the note, which is where the note says it is.
 */
function Sentence({ id }: { id: ReflectionId }) {
  const { memorial, sentences } = useDictionary();
  const words = id === "jobs" ? memorial : sentences[id];
  return (
    <article className="sb-sentence" data-sentence={id}>
      <blockquote>
        <p className="sb-quote">“{words.quote}”</p>
        <footer className="sb-source">
          <cite>
            {words.author} · {words.source}
          </cite>
        </footer>
      </blockquote>
      <p className="nb-note">{words.note}</p>
      {words.original && (
        <p className="sb-original" lang="en">
          “{words.original}”
        </p>
      )}
    </article>
  );
}

/** One leaf of the notebook, open: a study and what it is a study of, or the sentences. */
export function BookLeaf({ leaf, onTrace }: { leaf: Leaf; onTrace: () => void }) {
  const { book, floors, lobby } = useDictionary();
  const { reflections } = lobby;
  if (leaf === "reflections") {
    return (
      <div className="nb-book sb-book" data-testid="book-page" data-page={leaf}>
        <section className="nb-page nb-left">
          <p className="nb-number">{reflections.label}</p>
          <h3 className="nb-title">{reflections.title}</h3>
          {REFLECTIONS.slice(0, 2).map((id) => (
            <Sentence key={id} id={id} />
          ))}
        </section>
        <section className="nb-page nb-right">
          {REFLECTIONS.slice(2).map((id) => (
            <Sentence key={id} id={id} />
          ))}
        </section>
        <span className="nb-ribbon sb-ribbon" aria-hidden="true" />
      </div>
    );
  }
  const { title, lines } = book.pages[leaf - 1]!;
  return (
    <div className="nb-book sb-book" data-testid="book-page" data-page={leaf}>
      <section className="nb-page nb-left">
        <p className="nb-number">
          {book.study} {reflections.position(leaf, DRAWINGS.length)}
        </p>
        <figure className="sb-figure">
          <Study page={leaf - 1} />
          <figcaption className="nb-note">{book.made}</figcaption>
        </figure>
      </section>
      <section className="nb-page nb-right sb-words">
        <p className="nb-number">{book.title}</p>
        <h3 className="nb-title">{title}</h3>
        {lines.map((line) => (
          <p key={line} className="sb-line">
            {line}
          </p>
        ))}
        {leaf === DRAWINGS.length && (
          <div className="sb-way">
            <p className="nb-question">{book.question}</p>
            <button type="button" onClick={onTrace} className="nb-tape" data-testid="book-route">
              {book.route(floors.projects.name)} <span aria-hidden="true">→</span>
            </button>
          </div>
        )}
      </section>
      <span className="nb-ribbon sb-ribbon" aria-hidden="true" />
    </div>
  );
}

export function StudioBookPanel() {
  const { book, lobby, reception } = useDictionary();
  const { reflections } = lobby;
  const close = useInteraction((state) => state.close);
  const [leaf, setLeaf] = useState<Leaf>(1);
  const desk = useRef<HTMLDivElement>(null);
  const page = leaf === "reflections" ? null : book.pages[leaf - 1]!;

  const turn = useCallback((by: 1 | -1) => setLeaf((now) => LEAVES[LEAVES.indexOf(now) + by] ?? now), []);

  // The arrows turn the pages, and move one that is taller than the screen: the game keeps them from scrolling anything by
  // themselves. A key still held down from before the notebook was opened (walking up to it, or the press that opened it)
  // says nothing to it, and one held down here turns one page and not all of them.
  useEffect(() => {
    const pressed = new Set<string>();
    const onKey = (event: KeyboardEvent) => {
      if (!event.repeat) pressed.add(event.code);
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.key === "Enter" || event.key === " ") {
        if (event.repeat) event.preventDefault();
      } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        if (!event.repeat) turn(event.key === "ArrowRight" ? 1 : -1);
      } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && pressed.has(event.code)) {
        desk.current?.scrollBy({ top: event.key === "ArrowDown" ? STEP : -STEP });
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [turn]);

  // Another leaf is read from its head.
  useEffect(() => {
    desk.current?.scrollTo({ top: 0 });
  }, [leaf]);

  /** The floor where ideas are projects: the line in the floor lights from where the visitor stands, and they have the room again. */
  const trace = () => {
    useLobby.getState().confirm("projects", "guide", { x: playerLink.position.x, z: playerLink.position.z });
    close();
  };

  return (
    <PanelShell label={reception.title} title={book.title} testId="book-panel" layout="surface" scene>
      <div className="nb sb">
        <button type="button" onClick={close} className="nb-way sb-close" data-testid="book-close">
          <span aria-hidden="true">✕</span> {book.close}
        </button>
        <nav className="sb-parts" aria-label={book.parts}>
          <button type="button" onClick={() => setLeaf(1)} className="nb-way" aria-current={page ? "true" : undefined} data-testid="book-building">
            {book.building}
          </button>
          <button type="button" onClick={() => setLeaf("reflections")} className="nb-way" aria-current={page ? undefined : "true"} data-testid="book-reflections">
            {reflections.title}
          </button>
        </nav>
        {/* At either end the button stays, and says so: gone or dead, it would take the keyboard's place with it. */}
        <nav className="sb-turn" aria-label={book.turn}>
          <button type="button" onClick={() => turn(-1)} className="nb-way" aria-disabled={leaf === LEAVES[0]} data-testid="book-previous">
            <span aria-hidden="true">←</span> {reflections.previous}
          </button>
          <p className="sb-at" aria-live="polite" data-testid="book-at">
            {page && <span className="sr-only">{page.title}, </span>}
            {leaf === "reflections" ? reflections.title : reflections.position(leaf, DRAWINGS.length)}
          </p>
          <button type="button" onClick={() => turn(1)} className="nb-way" aria-disabled={leaf === LEAVES.at(-1)} data-autofocus="" data-testid="book-next">
            {reflections.next} <span aria-hidden="true">→</span>
          </button>
        </nav>
        {/* What scrolls when a page is taller than the screen: it takes the keyboard, so that whoever has no mouse can read it all. */}
        <div ref={desk} className="nb-desk sb-desk" role="region" aria-label={page?.title ?? reflections.title} tabIndex={0}>
          <BookLeaf key={leaf} leaf={leaf} onTrace={trace} />
        </div>
      </div>
    </PanelShell>
  );
}
