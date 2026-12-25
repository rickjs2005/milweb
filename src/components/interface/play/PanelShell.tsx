"use client";

import { useEffect, useId, useRef, type ReactNode, type PointerEvent as ReactPointerEvent } from "react";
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
   * (browsing a gallery: what it holds is pictures, and they want the room). Or a small box in
   * the screen's bottom left corner (doing an exercise about the scene: the middle of the
   * picture stays free; on a phone it is the foot of the screen, the scene over it). Or a
   * surface: the whole screen, with nothing of the shell's own drawn — what is inside lays itself
   * on a thing of the scene (the Lab's gallery on its long panel) and has its own way out. Or a
   * compact card on the right of a picture that has been framed for it (the Lab's Genesis chamber,
   * on the left): on a phone, a sheet along the foot of the screen, the scene over it. Or a talk: a low
   * panel over the foot of the picture, which stays free for whoever is spoken to and what they speak of;
   * on a phone, the lower half of the screen, one answer under another. Or a guide: a small card in the bottom left corner,
   * beside somebody who stands on the right of the picture with their hands and feet in it (24 Dec 2026: the low panel
   * across the foot covered both); on a phone, the foot of the screen, under their face and hands.
   */
  layout?: "sheet" | "card" | "bar" | "stage" | "experience" | "corner" | "surface" | "aside" | "talk" | "guide";
  /** Escape asks this first: true when it was taken (a player going back to its gallery), and the panel stays open. */
  onEscape?: () => boolean;
  /** What the panel's own button does in place of closing it (a sheet that goes back to what it was opened from). */
  onClose?: () => void;
  /**
   * A bar with nothing blurred behind it: for one that stays up over a scene that keeps moving,
   * where the browser would blur every frame of it (measured under the Lab's gallery on an
   * Intel UHD: 60 → 51 frames a second).
   */
  plain?: boolean;
  /**
   * The panel draws its own head (a project's presentation): the label and the title are there
   * for a screen reader only, and the close button sits alone in the corner.
   */
  bare?: boolean;
  /** The scene behind is part of what the panel is about (a conversation): it is not dimmed. */
  scene?: boolean;
  /** A guide's card with more to choose from than usual: wider on a wide screen, so that it is read in columns and not scrolled. */
  wide?: boolean;
  /** How far the panel is lifted from the foot of the screen, in pixels: the height of a phone's keyboard over it. */
  raise?: number;
  /**
   * The scene beside the panel is the thing it controls: a press on it is told here (and followed while it is
   * held), and ends nothing. Without it, a press on the scene closes the panel.
   */
  onScene?: (event: ReactPointerEvent<HTMLDivElement>) => void;
  children: ReactNode;
}

/** How tall the strip at the top of the screen is that the menu is in (pixels). */
const HEAD = 76;

/** On the ground floor, the second press of a double click on what opened a panel is not a goodbye to it (milliseconds). */
const SECOND_PRESS = 320;

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** What Tab stops at: the same, and a panel's fields. (The first focus is never a field by itself: on a phone that would open the keyboard unasked.) */
const STOPS = `${FOCUSABLE}, input:not([disabled]), textarea:not([disabled]), select:not([disabled])`;

/**
 * The frame every panel of the game opens in: a dialog over the scene. It takes the keyboard
 * while it is open (the character stands still: see PlayWorld), closes on Escape, on its
 * button and on a click outside it, keeps Tab inside itself and gives the focus back to the
 * page when it goes.
 */
export function PanelShell({ label, title, testId, layout = "sheet", scene = false, onEscape, onClose, plain = false, bare = false, wide = false, raise = 0, onScene, children }: PanelShellProps) {
  const close = useInteraction((state) => state.close);
  const words = useDictionary().interact;
  const box = useRef<HTMLDivElement>(null);
  const opened = useRef(0);
  const titleId = useId();
  useEffect(() => {
    opened.current = performance.now();
  }, []);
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
      // The menu is open over this one (on the ground floor it can be): the keys are the menu's until it closes.
      const { menu, panel } = useInteraction.getState();
      const ground = panel?.place === "ground";
      if (menu && ground) return;
      // A key held down is one press: what it opened is not answered by it too.
      if (ground && event.repeat && (event.key === "Enter" || event.key === " ") && !(event.target instanceof HTMLElement && event.target.matches("input, textarea"))) event.preventDefault();
      if (event.key === "Escape") {
        event.stopPropagation();
        if (escape.current?.()) return;
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const stops = [...element.querySelectorAll<HTMLElement>(STOPS)];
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
      // Opened from the menu, what was pressed is gone with it: the keyboard goes back to the menu's own button.
      if (before && !before.isConnected) document.querySelector<HTMLElement>('[data-testid="menu-toggle"]')?.focus({ preventScroll: true });
      else before?.focus?.({ preventScroll: true });
    };
  }, [close]);

  const sheet = layout === "sheet";
  const bar = layout === "bar";
  const stage = layout === "stage";
  // A project's presentation: the whole screen, the station it is about seen dimly through it.
  // No blur over the scene: the browser would have to blur every frame of it (measured: 60 → 50 qps).
  // On a phone it is opaque: the interface under it (the name, the touch guide) would show through.
  const experience = layout === "experience";
  // An exercise about the scene: a click on the scene does not end it, as under a bar.
  const corner = layout === "corner";
  // Laid on a thing of the scene: nothing dimmed, nothing framed, and a click beside it ends nothing.
  const surface = layout === "surface";
  // A card beside what the camera has framed for it; a click on the scene ends it, as a sheet's does.
  const aside = layout === "aside";
  // Over the foot of a picture of two people talking; a click on the scene ends it, as a sheet's does.
  const talk = layout === "talk";
  const guide = layout === "guide";
  return (
    <div
      className={`pointer-events-auto absolute inset-0 z-30 flex ${scene || experience || surface ? "" : "bg-ink/55"} ${sheet ? "justify-end" : guide ? "items-end justify-start" : talk ? "items-end justify-center" : aside ? "items-end sm:items-center sm:justify-end" : bar || stage || experience || corner || surface ? "items-end" : "items-center justify-center p-4"}`}
      style={raise > 0 ? { paddingBottom: raise } : undefined}
      onPointerDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const { menu, panel } = useInteraction.getState();
        if (panel?.place === "ground" && (menu || performance.now() - opened.current < SECOND_PRESS)) return;
        // Up where the name of the place and the menu are, a press is for them: the panel gives way, as any does.
        if (onScene && event.clientY > HEAD) onScene(event);
        else if (onScene) close();
        else if (!bar && !corner && !surface) close();
      }}
      onPointerMove={onScene && ((event) => event.target === event.currentTarget && onScene(event))}
      onPointerUp={onScene && ((event) => event.target === event.currentTarget && onScene(event))}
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
            : guide
              ? `relative flex max-h-[56%] w-full flex-col overflow-y-auto [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin] border-t border-line-strong bg-coal/[0.985] px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-4 sm:mb-9 sm:ml-10 sm:max-h-[calc(100%-9.5rem)] ${wide ? "sm:w-[min(45rem,57vw)]" : "sm:w-[29rem]"} sm:border sm:px-6 sm:pb-3 sm:pt-5 [@media(max-height:500px)]:sm:mb-3 [@media(max-height:500px)]:sm:ml-4 [@media(max-height:500px)]:sm:max-h-[calc(100%-1.5rem)] ${wide ? "" : "[@media(max-height:500px)]:sm:w-[25rem]"} [@media(max-height:500px)]:sm:pt-3`
            : talk
              ? "relative flex max-h-[60%] w-full flex-col overflow-y-auto [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin] border-t border-line-strong bg-coal/96 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-5 sm:mb-7 sm:max-h-[calc(100%-8rem)] sm:w-[min(58rem,calc(100%-4rem))] sm:border sm:px-7 sm:pb-4 sm:pt-4 [@media(max-height:500px)]:mb-0 [@media(max-height:500px)]:max-h-[64%]"
            : aside
              ? "relative flex max-h-[52%] w-full flex-col overflow-y-auto [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin] border-t border-line-strong bg-coal/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:mr-10 sm:max-h-[calc(100%-6rem)] sm:w-[400px] sm:border sm:px-7 sm:py-7"
            : surface
              ? "relative h-full w-full"
            : experience
              ? "relative flex h-full w-full flex-col overflow-hidden bg-ink px-4 pb-3 pt-3 sm:bg-ink/88 sm:px-10 sm:pb-5 sm:pt-5"
              : stage
              ? "flex h-full w-full flex-col overflow-hidden border-t border-line bg-coal px-4 pb-3 pt-4 sm:h-[calc(100%-5.5rem)] sm:bg-coal/97 sm:px-8 sm:pt-6"
              : corner
              ? "relative flex max-h-[78%] w-full flex-col overflow-y-auto border-t border-line-strong bg-graphite/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-1.5 sm:m-6 sm:max-h-[calc(100%-3rem)] sm:w-[372px] sm:border sm:px-5 sm:pb-3.5"
              : bar
              ? `flex max-h-[58%] w-full flex-col overflow-y-auto border-t border-line px-5 pb-5 pt-4 sm:px-8 sm:pb-6 ${plain ? "bg-coal/95" : "bg-coal/90 backdrop-blur-sm"}`
              : "flex max-h-full w-full max-w-md flex-col overflow-y-auto border border-line bg-coal/97 px-6 py-7 sm:px-8"
        }
        data-testid={testId}
      >
        {surface ? (
          <h2 id={titleId} className="sr-only">
            {label} · {title}
          </h2>
        ) : bare ? (
          <>
            <h2 id={titleId} className="sr-only">
              {label} · {title}
            </h2>
            {/* In a card that is scrolled, the way out stays in its corner. */}
            <div className={guide || aside ? "sticky top-0 z-10 h-0 w-full" : "contents"}>
              <button
                type="button"
                className={`hq-label hq-link absolute z-10 inline-flex min-h-11 min-w-11 items-center justify-center ${corner ? "right-1 top-0" : guide || aside ? "-right-3 -top-2 bg-coal sm:-right-4 sm:-top-3 sm:bg-transparent" : "right-2 top-1.5 sm:right-5 sm:top-3"}`}
                onClick={onClose ?? close}
                aria-label={words.close}
                data-testid="panel-close"
              >
                ✕
              </button>
            </div>
          </>
        ) : (
          <header className="flex items-start justify-between gap-6">
            <div>
              <p className="hq-label text-signal">{label}</p>
              <h2
                id={titleId}
                className={`font-display font-semibold leading-tight tracking-tight text-paper ${bar || stage ? "mt-2 text-xl sm:text-2xl" : talk ? "mt-1 text-lg sm:text-xl" : "mt-4 text-2xl sm:text-3xl"}`}
              >
                {title}
              </h2>
            </div>
            <button
              type="button"
              className="hq-label hq-link -mr-2 -mt-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center"
              onClick={onClose ?? close}
              aria-label={words.close}
              data-testid="panel-close"
            >
              ✕
            </button>
          </header>
        )}
        <div className={surface ? "absolute inset-0" : experience ? "flex min-h-0 flex-1 flex-col" : stage ? "mt-3 flex min-h-0 flex-1 flex-col" : corner ? "flex-1" : talk || guide ? (bare ? "flex-1" : "mt-3 flex-1") : bar ? "mt-3 flex-1" : aside ? "mt-4 flex-1" : "mt-6 flex-1"}>{children}</div>
      </div>
    </div>
  );
}
