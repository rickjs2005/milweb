"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import type { Work } from "@/data/portfolio";
import type { PanelHead } from "@/game/world/floors/lab/galleryWords";
import type { Dictionary } from "@/i18n/types";

/** What each of the six experiments is given by the gallery's panel. */
export interface ExperimentProps {
  readonly work: Work;
  /** What the head of the panel says of it: the same words the hall's own panel is painted with. */
  readonly head: PanelHead;
  readonly words: Dictionary["showcase"];
  /** Laid on the scene's panel, or a stage over the whole screen (a narrow one). */
  readonly mode: "panel" | "stage";
  /** False while "how I built it" has the panel: the experiment waits as it is, nothing of it moving. */
  readonly active: boolean;
  /** The visitor asked for less motion: states change at once, and what moved is said in words. */
  readonly reduced: boolean;
  readonly onHow: () => void;
}

const QUERY = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (notify: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

/** Whether the visitor asked their system for less motion. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

const loaded = new Map<string, HTMLImageElement>();
const waiting = new Map<string, Set<() => void>>();
/** The pictures that did not come. One is asked for again the next time something wants it. */
const missing = new Set<string>();

function subscribeImage(src: string | null, notify: () => void): () => void {
  if (!src || loaded.has(src)) return () => {};
  let listeners = waiting.get(src);
  if (!listeners) {
    listeners = new Set();
    waiting.set(src, listeners);
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      loaded.set(src, image);
      missing.delete(src);
      for (const listener of waiting.get(src) ?? []) listener();
      waiting.delete(src);
    };
    // A picture that does not come stays null, and is known not to have come: whoever draws
    // from it draws a plate that says so (covers.ts, paintMissing).
    image.onerror = () => {
      missing.add(src);
      for (const listener of waiting.get(src) ?? []) listener();
      waiting.delete(src);
    };
    image.src = src;
  }
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** A picture of the site, loaded once for everything that draws from it; null until it is there. */
export function useImage(src: string | null): HTMLImageElement | null {
  const subscribe = useCallback((notify: () => void) => subscribeImage(src, notify), [src]);
  return useSyncExternalStore(
    subscribe,
    () => (src ? (loaded.get(src) ?? null) : null),
    () => null,
  );
}

/** Whether a picture was asked for and did not come. */
export function useImageMissing(src: string | null): boolean {
  const subscribe = useCallback((notify: () => void) => subscribeImage(src, notify), [src]);
  return useSyncExternalStore(
    subscribe,
    () => (src ? missing.has(src) && !loaded.has(src) : false),
    () => false,
  );
}

/** Asks for pictures before they are needed: whoever draws from one then has it at its first drawing, and shows no empty frame meanwhile. */
export function preloadImages(sources: readonly string[]): void {
  for (const src of sources) if (!loaded.has(src)) subscribeImage(src, () => {})();
}

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => void;

interface PaintedProps {
  /** Draws the picture: the canvas's own pixels, and the seconds since it was first drawn. */
  readonly draw: Draw;
  /** Drawn again about thirty times a second (it is a drawing, not the scene); otherwise once, and whenever `version` or its size changes. */
  readonly moving?: boolean;
  /** What a still picture is drawn from, as a value: it is drawn again when this changes. */
  readonly version?: string | number;
  /** A canvas of its own size in pixels, whatever its box (the office, drawn small and shown enlarged). */
  readonly fixed?: { readonly width: number; readonly height: number };
  readonly className?: string;
}

/** A canvas that fills its box, drawn by one of the gallery's painters (lab/covers.ts). It is a picture: what it shows is said in words beside it. */
export function Painted({ draw, moving = false, version = 0, fixed, className = "gx-canvas" }: PaintedProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(draw);
  const paint = useRef<(() => void) | null>(null);
  const fixedWidth = fixed?.width ?? 0;
  const fixedHeight = fixed?.height ?? 0;
  useEffect(() => {
    drawing.current = draw;
  }, [draw]);

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    const began = performance.now();
    let frame = 0;
    let last = 0;
    const once = () => {
      if (fixedWidth > 0) {
        if (element.width !== fixedWidth || element.height !== fixedHeight) {
          element.width = fixedWidth;
          element.height = fixedHeight;
        }
      } else {
        const box = element.getBoundingClientRect();
        const ratio = Math.min(1.5, window.devicePixelRatio || 1);
        const width = Math.max(1, Math.round(box.width * ratio));
        const height = Math.max(1, Math.round(box.height * ratio));
        if (element.width !== width || element.height !== height) {
          element.width = width;
          element.height = height;
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, element.width, element.height);
      drawing.current(ctx, element.width, element.height, (performance.now() - began) / 1000);
    };
    paint.current = once;
    once();
    const observer = new ResizeObserver(once);
    observer.observe(element);
    if (moving) {
      const tick = (now: number) => {
        frame = requestAnimationFrame(tick);
        if (now - last < 32) return;
        last = now;
        once();
      };
      frame = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      paint.current = null;
    };
  }, [moving, fixedWidth, fixedHeight]);

  // A still picture, when what it is drawn from changes.
  useEffect(() => {
    if (!moving) paint.current?.();
  }, [moving, version, draw]);

  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}

/** The head of an experiment: which of how many, its name, and what is done with it. */
export function Head({ head, variant, children }: { head: PanelHead; variant?: "question" | "serif"; children?: ReactNode }) {
  return (
    <>
      <p className="gx-label">{head.label}</p>
      <h3 className={`gx-title${variant ? ` gx-title--${variant}` : ""}`} lang={variant === "question" ? "en" : undefined} data-testid="showcase-title">
        {head.title}
      </h3>
      {head.subtitle && <p className="gx-subtitle">{head.subtitle}</p>}
      {children}
    </>
  );
}

/** Under an experiment's actions, always in the same place: how it was made. */
export function HowLink({ words, onHow }: Pick<ExperimentProps, "words" | "onHow">) {
  return (
    <span className="gx-how-row">
      <button type="button" className="gx-how-link" onClick={onHow} data-testid="showcase-how">
        {words.how}
      </button>
    </span>
  );
}

/** An arrow after a button's words. */
export function Arrow() {
  return <span aria-hidden="true">→</span>;
}
