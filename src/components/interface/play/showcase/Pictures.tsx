"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GUIDES } from "@/data/characters";
import { COVER_IMAGES, cover, hasCover, paintCover, paintHero, paintMissing } from "@/game/world/floors/lab/covers";
import { useInteraction } from "@/store/interaction";
import { Arrow, Head, HowLink, Painted, useImage, useImageMissing, type ExperimentProps } from "./shared";

/** How long the pulse has the copper to itself before the visitor is taken to the pit (seconds). */
const PULSE_LEAD = 0.9;

/**
 * The black hole: the way to the Lab's core, where its mass is changed with a line of Python.
 * Laid on the scene's panel there is no picture here: the panel's own shows through — its ray
 * tracer, or its capture where this computer is not given the tracer — and nothing else is
 * simulated. On a stage (a narrow screen) the capture stands for it, still.
 */
export function BlackHole({ work, head, words, mode, active, reduced, onHow }: ExperimentProps) {
  const image = useImage(COVER_IMAGES[work.slug] ?? null);
  const gone = useImageMissing(COVER_IMAGES[work.slug] ?? null);
  const pulse = useInteraction((state) => state.pulseExperiment);
  const visit = useInteraction((state) => state.requestVisit);
  const [going, setGoing] = useState(false);
  const leaving = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (leaving.current !== null) window.clearTimeout(leaving.current);
    },
    [],
  );

  const go = () => {
    if (going) return;
    setGoing(true);
    // A pulse runs the copper from the bench to the pit; then the floor's own way there: the
    // visitor is stood at the command post, facing the pit, and the exercise opens. Whoever keeps
    // the floor comes along.
    pulse();
    const leave = () => visit("hole:lab", "lab", GUIDES.lab.id);
    if (reduced) leave();
    else leaving.current = window.setTimeout(leave, PULSE_LEAD * 1000);
  };

  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (!paintHero(ctx, work.slug, 0, 0, w, h, image) && gone) paintMissing(ctx, 0, 0, w, h);
    },
    [work.slug, image, gone],
  );

  return (
    <section className="gx-piece" hidden={!active} data-testid="showcase-experiment" data-going={going}>
      <div className={`gx-visual${mode === "panel" ? " gx-visual--through" : ""}`}>
        {mode === "stage" && <Painted draw={draw} version={image ? 1 : gone ? 2 : 0} />}
        <p className="gx-note">{mode === "stage" && gone ? words.missing : words.hole.note}</p>
      </div>
      <div className="gx-words">
        <Head head={head}>
          <p className="gx-line">{head.line}</p>
        </Head>
        <div className="gx-actions">
          <button
            type="button"
            className="gx-action"
            aria-disabled={going}
            onClick={go}
            data-autofocus=""
            data-testid="showcase-action"
          >
            {head.action} <Arrow />
          </button>
          <HowLink words={words} onHow={onHow} />
        </div>
        <p className="gx-status" aria-live="polite" data-testid="showcase-status">
          {going ? words.hole.going : ""}
        </p>
      </div>
    </section>
  );
}

/**
 * The film: a small cinema. A frame of the film itself, in black and white, its name set as a
 * film's is, and one way in — the film's own address, in another tab (and it says so). The
 * frame is a conceptual image and says so too. No bar, no chapters: the catalogue has no data
 * for them, and none are made up.
 */
export function Film({ work, head, words, active, onHow }: ExperimentProps) {
  const image = useImage(COVER_IMAGES[work.slug] ?? null);
  const gone = useImageMissing(COVER_IMAGES[work.slug] ?? null);
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (!paintHero(ctx, work.slug, 0, 0, w, h, image) && gone) paintMissing(ctx, 0, 0, w, h);
      // One accent: a thin line of the house's orange along the frame's foot.
      ctx.fillStyle = "#ff4f00";
      ctx.fillRect(w * 0.3, h - Math.max(2, h * 0.008), w * 0.7, Math.max(2, h * 0.008));
    },
    [work.slug, image, gone],
  );
  return (
    <section className="gx-piece" hidden={!active} data-testid="showcase-experiment" data-missing={gone}>
      <div className="gx-visual">
        <Painted draw={draw} version={image ? 1 : gone ? 2 : 0} />
        <p className="gx-note">{gone ? words.missing : words.film.note}</p>
      </div>
      <div className="gx-words">
        <Head head={head} variant="serif">
          <p className="gx-line">{head.line}</p>
        </Head>
        <div className="gx-actions">
          {work.live && (
            <a href={work.live} target="_blank" rel="noopener noreferrer" className="gx-action" data-autofocus="" data-testid="showcase-action">
              {head.action} <span aria-hidden="true">↗</span>
              <span className="sr-only">({words.newTab})</span>
            </a>
          )}
          <HowLink words={words} onHow={onHow} />
        </div>
        {work.live && (
          <p className="gx-status" aria-hidden="true" data-testid="showcase-status">
            ↗ {words.newTab}
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * A piece the gallery has no experience for (one the catalogue gained since): its own capture,
 * what the catalogue says of it, its address where it has one, and how it was made.
 */
export function Plain({ work, head, words, active, onHow }: ExperimentProps) {
  const image = useImage(work.image);
  const gone = useImageMissing(work.image);
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (image) cover(ctx, image, [0, 0, 1, 1], 0, 0, w, h);
      else if (gone) paintMissing(ctx, 0, 0, w, h);
    },
    [image, gone],
  );
  return (
    <section className="gx-piece" hidden={!active} data-testid="showcase-experiment">
      <div className="gx-visual">
        <Painted draw={draw} version={image ? 1 : gone ? 2 : 0} />
        {gone && <p className="gx-note">{words.missing}</p>}
      </div>
      <div className="gx-words">
        <Head head={head}>
          <p className="gx-line">{head.line}</p>
        </Head>
        <div className="gx-actions">
          {work.live && (
            <a href={work.live} target="_blank" rel="noopener noreferrer" className="gx-action" data-autofocus="" data-testid="showcase-action">
              {work.title} <span aria-hidden="true">↗</span>
              <span className="sr-only">({words.newTab})</span>
            </a>
          )}
          <HowLink words={words} onHow={onHow} />
        </div>
      </div>
    </section>
  );
}

/** An experiment's small picture, as the bench has it: for the six buttons of a stage, and beside how it was made. */
export function Cover({ slug, fallback }: { slug: string; fallback: string | null }) {
  const own = COVER_IMAGES[slug] ?? null;
  const image = useImage(own);
  const other = useImage(hasCover(slug) ? null : fallback);
  const ownGone = useImageMissing(own);
  const otherGone = useImageMissing(hasCover(slug) ? null : fallback);
  const gone = ownGone || otherGone;
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (paintCover(ctx, slug, 0, 0, w, h, image)) return;
      if (other) cover(ctx, other, [0, 0, 1, 1], 0, 0, w, h);
      else if (gone) paintMissing(ctx, 0, 0, w, h);
    },
    [slug, image, other, gone],
  );
  return <Painted draw={draw} version={`${image ? 1 : 0}${other ? 1 : 0}${gone ? 1 : 0}`} />;
}
