"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";

interface PanelShellProps {
  /** The small line over the title: what kind of thing this is. */
  label: string;
  title: string;
  testId: string;
  /** A sheet down the right-hand side (reading), or a card in the middle (choosing). */
  layout?: "sheet" | "card";
  children: ReactNode;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The frame every panel of the game opens in: a dialog over the scene. It takes the keyboard
 * while it is open (the character stands still: see PlayWorld), closes on Escape, on its
 * button and on a click outside it, keeps Tab inside itself and gives the focus back to the
 * page when it goes.
 */
export function PanelShell({ label, title, testId, layout = "sheet", children }: PanelShellProps) {
  const close = useInteraction((state) => state.close);
  const words = useDictionary().interact;
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();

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
  return (
    <div
      className={`pointer-events-auto absolute inset-0 z-30 flex bg-ink/55 ${sheet ? "justify-end" : "items-center justify-center p-4"}`}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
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
            : "flex max-h-full w-full max-w-md flex-col overflow-y-auto border border-line bg-coal/97 px-6 py-7 sm:px-8"
        }
        data-testid={testId}
      >
        <header className="flex items-start justify-between gap-6">
          <div>
            <p className="hq-label text-signal">{label}</p>
            <h2 id={titleId} className="mt-4 font-display text-2xl font-semibold leading-tight tracking-tight text-paper sm:text-3xl">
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
        <div className="mt-6 flex-1">{children}</div>
      </div>
    </div>
  );
}
