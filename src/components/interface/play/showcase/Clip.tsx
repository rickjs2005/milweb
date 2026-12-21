"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { COVER_IMAGES, paintMissing, paintSourceWithWindow, paintVerticalCut, type Source } from "@/game/world/floors/lab/covers";
import { CLIP, CLIP_MEDIA, clock, cutMoment, FIRST_RANGE, Latest, moveEnd, moveStart, moveWindow, windowUnder, type Range } from "@/game/world/floors/lab/experiments";
import { Arrow, Head, HowLink, Painted, useImage, useImageMissing, type ExperimentProps } from "./shared";

/** Where the window of the cut stands at first: on the one who moves. */
const FIRST_WINDOW = 0.6;
/** How far an arrow moves the window. */
const WINDOW_STEP = 0.05;

type Phase = "marking" | "playing" | "played";

/**
 * MilClip: a cut marked out of a wide film. The window of the vertical cut is dragged over the
 * wide picture (or moved with the arrows), two marks on a strip of its frames say where the cut
 * begins and ends, and "make the cut" plays that stretch alone, upright, beside the original.
 * One film is decoded and both pictures are drawn from it. It is a preview in the browser:
 * nothing is downloaded, uploaded or exported, and the experiment says so. The excerpt is the
 * project's own test film (Big Buck Bunny, © Blender Foundation, CC BY 3.0); it has no speech,
 * so no caption is put on it.
 */
export function Clip({ work, head, words, active, reduced, onHow }: ExperimentProps) {
  const text = words.clip;
  const still = useImage(COVER_IMAGES[work.slug] ?? null);
  const stillGone = useImageMissing(COVER_IMAGES[work.slug] ?? null);
  // The one film both pictures are drawn from: held to be drawn from, and by a handle to be moved and played.
  const film = useRef<HTMLVideoElement | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const attach = useCallback((element: HTMLVideoElement | null) => {
    film.current = element;
    setVideo(element);
  }, []);
  const strip = useRef<HTMLDivElement>(null);
  // Which playing was begun last: one that was interrupted says nothing when it fails late.
  const plays = useRef(new Latest());
  // The film has a frame to draw; it did not come; how many frames it has shown since (a still picture is drawn again for each).
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [stamp, setStamp] = useState(0);
  const [at, setAt] = useState(FIRST_WINDOW);
  const [range, setRange] = useState<Range>(FIRST_RANGE);
  // The mark last moved: the film shows that moment.
  const [peek, setPeek] = useState<"start" | "end">("start");
  const [phase, setPhase] = useState<Phase>("marking");
  // On a stage, which of the two pictures is shown.
  const [show, setShow] = useState<"source" | "cut">("source");
  const usable = ready && !failed;

  // While it is marked, the film stands at the mark last moved.
  useEffect(() => {
    const element = film.current;
    if (!element || !video || !usable || phase === "playing") return;
    const moment = phase === "played" || peek === "start" ? range.start : range.end;
    if (Math.abs(element.currentTime - moment) > 0.02) element.currentTime = Math.min(moment, Math.max(0, (element.duration || CLIP.seconds) - 0.05));
  }, [video, usable, phase, peek, range]);

  // Played: the stretch alone, and it stops at the mark where the cut ends.
  useEffect(() => {
    const element = film.current;
    if (!element || !video || phase !== "playing") return;
    if (!active) {
      element.pause();
      return;
    }
    let frame = 0;
    const latest = plays.current;
    const ticket = latest.begin();
    // A browser that will not play it: the cut is said in words, on its first frame. Not so a
    // playing that was only interrupted (how it was built took the panel, the experiment was left).
    void element.play().catch(() => {
      if (latest.current(ticket)) setPhase("played");
    });
    const watch = () => {
      const now = cutMoment(range, element.currentTime);
      if (now.over || element.ended) {
        element.pause();
        setPhase("played");
        return;
      }
      frame = requestAnimationFrame(watch);
    };
    frame = requestAnimationFrame(watch);
    return () => {
      latest.cancel();
      cancelAnimationFrame(frame);
      element.pause();
    };
  }, [video, phase, active, range]);

  const create = () => {
    setShow("cut");
    // Less motion, or no film: the cut is said in words, on the frame it begins with.
    const element = film.current;
    if (reduced || !usable || !element) {
      setPhase("played");
      return;
    }
    element.currentTime = range.start;
    setPhase("playing");
  };
  const redo = () => {
    film.current?.pause();
    setPeek("start");
    setPhase("marking");
    setShow("source");
  };

  const source: Source | null = usable && video ? video : still;
  // Neither the film nor its still came: the marks still work, on a plate that says so.
  const nothing = failed && stillGone;
  const drawSource = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (source) paintSourceWithWindow(ctx, source, 0, 0, w, h, at, Math.max(2, w * 0.006));
      else if (nothing) paintMissing(ctx, 0, 0, w, h);
    },
    [source, at, nothing],
  );
  const drawCut = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      if (source) paintVerticalCut(ctx, source, 0, 0, w, h, at);
      else if (nothing) paintMissing(ctx, 0, 0, w, h);
    },
    [source, at, nothing],
  );
  const version = `${stamp}:${ready}:${still ? 1 : 0}:${nothing ? 1 : 0}`;
  const failedWords = nothing ? text.failedAll : text.failed;
  const marking = phase === "marking";

  // The window of the cut: dragged, or moved with the arrows.
  const dragWindow = (event: PointerEvent<HTMLDivElement>) => {
    if (!marking) return;
    if (event.type === "pointerdown") event.currentTarget.setPointerCapture(event.pointerId);
    else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) setAt(windowUnder((event.clientX - box.left) / box.width, 16, 9));
  };
  const keyWindow = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!marking) return;
    const by = event.key === "ArrowLeft" ? -WINDOW_STEP : event.key === "ArrowRight" ? WINDOW_STEP : event.key === "Home" ? -1 : event.key === "End" ? 1 : 0;
    if (by === 0) return;
    event.preventDefault();
    setAt((before) => moveWindow(before, by));
  };

  // The two marks: dragged along the strip, or moved with the arrows. The start stays before the end.
  const setMark = (which: "start" | "end", to: number) => {
    setPeek(which);
    setRange((before) => (which === "start" ? moveStart(before, to) : moveEnd(before, to)));
  };
  const dragMark = (which: "start" | "end") => (event: PointerEvent<HTMLDivElement>) => {
    if (!marking) return;
    if (event.type === "pointerdown") event.currentTarget.setPointerCapture(event.pointerId);
    else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = strip.current?.getBoundingClientRect();
    if (box && box.width > 0) setMark(which, ((event.clientX - box.left) / box.width) * CLIP.seconds);
  };
  const keyMark = (which: "start" | "end") => (event: KeyboardEvent<HTMLDivElement>) => {
    if (!marking) return;
    const by = event.key === "ArrowLeft" ? -CLIP.nudge : event.key === "ArrowRight" ? CLIP.nudge : 0;
    if (by === 0) return;
    event.preventDefault();
    setMark(which, range[which] + by);
  };
  const percent = (seconds: number) => `${(seconds / CLIP.seconds) * 100}%`;
  const length = text.length((range.end - range.start).toFixed(1));

  return (
    <section
      className="gx-piece"
      hidden={!active}
      data-testid="showcase-experiment"
      data-phase={phase}
      data-ready={usable}
      data-failed={failed}
      data-window={at.toFixed(3)}
      data-start={range.start.toFixed(2)}
      data-end={range.end.toFixed(2)}
    >
      <div className="gx-visual gx-visual--free">
        <div className="gx-clip" data-show={show}>
          <div className="gx-clip-tabs" role="tablist" aria-label={text.show}>
            <button type="button" role="tab" aria-selected={show === "source"} onClick={() => setShow("source")} data-testid="showcase-show-source">
              {text.original}
            </button>
            <button type="button" role="tab" aria-selected={show === "cut"} onClick={() => setShow("cut")} data-testid="showcase-show-cut">
              {text.vertical}
            </button>
          </div>
          <div className="gx-clip-left">
            <div
              className="gx-clip-source"
              role="slider"
              tabIndex={0}
              aria-label={text.window}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(at * 100)}
              aria-valuetext={text.windowAt(Math.round(at * 100))}
              aria-disabled={!marking}
              data-arrows=""
              onPointerDown={dragWindow}
              onPointerMove={dragWindow}
              onKeyDown={keyWindow}
              data-testid="showcase-window"
            >
              <Painted draw={drawSource} moving={phase === "playing" && active} version={version} />
              <span className="gx-view-tag">{text.original}</span>
            </div>
            <div className="gx-clip-strip" ref={strip} style={{ backgroundImage: `url(${CLIP_MEDIA.strip})` }}>
              <span className="gx-clip-shade" style={{ left: 0, width: percent(range.start) }} />
              <span className="gx-clip-shade" style={{ left: percent(range.end), right: 0 }} />
              <span className="gx-clip-keep" style={{ left: percent(range.start), width: percent(range.end - range.start) }} />
              {(["start", "end"] as const).map((which) => (
                <div
                  key={which}
                  className="gx-clip-mark"
                  style={{ left: percent(range[which]) }}
                  role="slider"
                  tabIndex={0}
                  aria-label={which === "start" ? text.start : text.end}
                  aria-valuemin={which === "start" ? 0 : range.start + CLIP.shortest}
                  aria-valuemax={which === "start" ? range.end - CLIP.shortest : CLIP.seconds}
                  aria-valuenow={range[which]}
                  aria-valuetext={text.moment(clock(range[which]))}
                  aria-disabled={!marking}
                  data-arrows=""
                  onPointerDown={dragMark(which)}
                  onPointerMove={dragMark(which)}
                  onKeyDown={keyMark(which)}
                  data-testid={`showcase-mark-${which}`}
                />
              ))}
            </div>
            <p className="gx-clip-meta">
              <span>
                {clock(range.start)} – {clock(range.end)}
              </span>
              <span>{length}</span>
            </p>
            <p className="gx-clip-credit">
              {text.credit}. {text.silent}
            </p>
          </div>
          <div className="gx-clip-cut" data-testid="showcase-cut">
            <Painted draw={drawCut} moving={phase === "playing" && active} version={version} />
            <span className="gx-view-tag">{phase === "marking" ? text.vertical : phase === "playing" ? text.playing : text.played}</span>
          </div>
          <video
            ref={attach}
            className="gx-clip-video"
            src={CLIP_MEDIA.film}
            muted
            playsInline
            preload="auto"
            tabIndex={-1}
            aria-hidden="true"
            onLoadedData={() => setReady(true)}
            onSeeked={() => setStamp((before) => before + 1)}
            onError={() => setFailed(true)}
          />
        </div>
      </div>
      <div className="gx-words">
        <Head head={head}>
          <p className="gx-line">{head.line}</p>
        </Head>
        <div className="gx-actions">
          <button
            type="button"
            className="gx-action"
            aria-disabled={phase === "playing"}
            onClick={() => {
              if (phase === "marking") create();
              else if (phase === "played") redo();
            }}
            data-autofocus=""
            data-testid="showcase-action"
          >
            {phase === "played" ? text.redo : head.action} <Arrow />
          </button>
          <HowLink words={words} onHow={onHow} />
        </div>
        <p className="gx-status gx-status--long" aria-live="polite" data-testid="showcase-status">
          {phase === "playing" ? (
            <b>{text.playing}</b>
          ) : phase === "played" ? (
            <>
              <b>
                {text.played}: {clock(range.start)} – {clock(range.end)} · {length}.
              </b>{" "}
              {failed ? failedWords : text.preview}
            </>
          ) : failed ? (
            failedWords
          ) : (
            ""
          )}
        </p>
      </div>
    </section>
  );
}
