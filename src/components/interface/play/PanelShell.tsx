"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";

interface PanelShellProps {
  /** The small line over the title: what kind of thing this is. */
  label: string;
  title: string;
  testId: string;
  /**
   * A sheet down the right-hand side (reading), a card in the middle (choosing), a bar along
   * the foot of the screen (watching: the scene above it is what the panel is about, and a click
   * on it does not end anything), or a stage over the whole screen under the name of the place
   * (browsing a gallery: what it holds is pictures, and they want the room).
   */
  layout?: "sheet" | "card" | "bar" | "stage" | "experience";
  /** Escape asks this first: true when it was taken (a player going back to its gallery), and the panel stays open. */
  onEscape?: () => boolean;
  /**
   * The panel draws its own head (a project's presentation): the label and the title are there
   * for a screen reader only, and the close button sits alone in the corner.
   */
  bare?: boolean;
  /** The scene behind is part of what the panel is about (a conversation): it is not dimmed. */
  scene?: boolean;
  children: ReactNode;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The frame every panel of the game opens in: a dialog over the scene. It takes the keyboard
 * while it is open (the character stands still: see PlayWorld), closes on Escape, on its
 * button and on a click outside it, keeps Tab inside itself and gives the focus back to the
 * page when it goes.
 */
export function PanelShell({ label, title, testId, layout = "sheet", scene = false, onEscape, bare = false, children }: PanelShellProps) {
  const close = useInteraction((state) => state.close);
  const words = useDictionary().interact;
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const escape = useRef(onEscape);
  useEffect(() => {
    escape.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const before = document.activeElement as HTMLElement | null;
    // The first thing worth doing, not the close button: that one is always a Tab back.
    const first = element.querySelector<HTMLElement>("[data-autofocus]") ?? element.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        if (escape.current?.()) return;
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const stops = [...element.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (stops.length === 0) return;
      const head = stops[0]!;
      const tail = stops[stops.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === head || !element.contains(active))) {
        event.preventDefault();
        tail.focus();
      } else if (!event.shiftKey && (active === tail || !element.contains(active))) {
        event.preventDefault();
        head.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      before?.focus?.({ preventScroll: true });
    };
  }, [close]);

  const sheet = layout === "sheet";
  const bar = layout === "bar";
  const stage = layout === "stage";
  // A project's presentation: the whole screen, the station it is about seen dimly through it.
  // No blur over the scene: the browser would have to blur every frame of it (measured: 60 → 50 qps).
  // On a phone it is opaque: the interface under it (the name, the touch guide) would show through.
  const experience = layout === "experience";
  return (
    <div
      className={`pointer-events-auto absolute inset-0 z-30 flex ${scene || experience ? "" : "bg-ink/55"} ${sheet ? "justify-end" : bar || stage || experience ? "items-end" : "items-center justify-center p-4"}`}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !bar) close();
      }}
      data-testid="panel-backdrop"
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={
          sheet
            ? "flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-line bg-coal/97 px-6 py-7 sm:px-8 sm:py-9"
            : experience
              ? "relative flex h-full w-full flex-col overflow-hidden bg-ink px-4 pb-3 pt-3 sm:bg-ink/88 sm:px-10 sm:pb-5 sm:pt-5"
              : stage
              ? "flex h-full w-full flex-col overflow-hidden border-t border-line bg-coal px-4 pb-3 pt-4 sm:h-[calc(100%-5.5rem)] sm:bg-coal/97 sm:px-8 sm:pt-6"
              : bar
              ? "flex max-h-[58%] w-full flex-col overflow-y-auto border-t border-line bg-coal/90 px-5 pb-5 pt-4 backdrop-blur-sm sm:px-8 sm:pb-6"
              : "flex max-h-full w-full max-w-md flex-col overflow-y-auto border border-line bg-coal/97 px-6 py-7 sm:px-8"
        }
        data-testid={testId}
      >
        {bare ? (
          <>
            <h2 id={titleId} className="sr-only">
              {label} · {title}
            </h2>
            <button
              type="button"
              className="hq-label hq-link absolute right-2 top-1.5 z-10 inline-flex min-h-11 min-w-11 items-center justify-center sm:right-5 sm:top-3"
              onClick={close}
              aria-label={words.close}
              data-testid="panel-close"
            >
              ✕
            </button>
          </>
        ) : (
          <header className="flex items-start justify-between gap-6">
            <div>
              <p className="hq-label text-signal">{label}</p>
              <h2
                id={titleId}
                className={`font-display font-semibold leading-tight tracking-tight text-paper ${bar || stage ? "mt-2 text-xl sm:text-2xl" : "mt-4 text-2xl sm:text-3xl"}`}
              >
                {title}
              </h2>
            </div>
            <button
              type="button"
              className="hq-label hq-link -mr-2 -mt-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center"
              onClick={close}
              aria-label={words.close}
              data-testid="panel-close"
            >
              ✕
            </button>
          </header>
        )}
        <div className={experience ? "flex min-h-0 flex-1 flex-col" : stage ? "mt-3 flex min-h-0 flex-1 flex-col" : bar ? "mt-3 flex-1" : "mt-6 flex-1"}>{children}</div>
      </div>
    </div>
  );
}
