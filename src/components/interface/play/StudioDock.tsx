"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CLIPS, walkBySlug, WALKS } from "@/data/portfolio";
import { timecode } from "@/game/world/floors/film";
import { askFor, walkLink } from "@/game/world/floors/studio/link";
import { interactableById } from "@/game/interaction/interactables";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useCrew } from "@/store/crew";
import { useInteraction } from "@/store/interaction";

/** How far one press of an arrow goes, and one of Page Up or Page Down (of the excerpt). */
const STEP = 0.01;
const LEAP = 0.1;

/**
 * The bar of an excerpt: where it is, and a way to go anywhere in it by mouse, finger or arrows. It is
 * the same place the strip on the floor, the desk and the big screen are at: it reads the room's and
 * writes to it, by the browser's own frames and not by React.
 *
 * `onSeek`, at the desk, is told instead where to send a film that is playing.
 */
export function ExcerptBar({ slug, onSeek, testId = "walk-seek", children }: { slug: string; onSeek?: (time: number) => void; testId?: string; /** What stands on the line of the time, after it. */ children?: ReactNode }) {
  const range = useRef<HTMLInputElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const holding = useRef(false);
  const { walk: words } = useDictionary().studio;
  const walk = walkBySlug(slug);

  useEffect(() => {
    if (!walk) return;
    let id = 0;
    const tick = () => {
      const bar = range.current;
      const at = walkLink.slug === walk.slug ? walkLink.progress : 0;
      if (bar && !holding.current) {
        bar.value = String(at);
        bar.style.setProperty("--along", `${at * 100}%`);
      }
      if (time.current) {
        const text = words.at(timecode(walk.from + (walk.to - walk.from) * at), timecode(walk.to));
        if (time.current.textContent !== text) {
          time.current.textContent = text;
          bar?.setAttribute("aria-valuetext", text);
        }
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [walk, words]);

  if (!walk) return null;
  const go = (value: number) => {
    const at = Math.min(1, Math.max(0, value));
    range.current?.style.setProperty("--along", `${at * 100}%`);
    if (onSeek) onSeek(walk.from + (walk.to - walk.from) * at);
    else askFor(at);
  };
  return (
    <div>
      <input
        ref={range}
        type="range"
        min={0}
        max={1}
        step={0.001}
        defaultValue={0}
        aria-label={words.seek}
        className="hq-seek block w-full"
        onPointerDown={() => {
          holding.current = true;
        }}
        onPointerUp={(event) => {
          holding.current = false;
          // The keys go back to the character: a bar that kept them would leave the visitor unable to walk.
          event.currentTarget.blur();
        }}
        onPointerCancel={() => {
          holding.current = false;
        }}
        onKeyDown={(event) => {
          const now = Number(event.currentTarget.value);
          const moves: Record<string, number> = { ArrowRight: now + STEP, ArrowUp: now + STEP, ArrowLeft: now - STEP, ArrowDown: now - STEP, PageUp: now + LEAP, PageDown: now - LEAP, Home: 0, End: 1 };
          if (event.key === "Escape" && !onSeek) {
            event.currentTarget.blur();
            return;
          }
          const next = moves[event.key];
          if (next === undefined) return;
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.value = String(Math.min(1, Math.max(0, next)));
          go(next);
        }}
        onChange={(event) => go(Number(event.currentTarget.value))}
        data-testid={testId}
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span ref={time} className="font-mono text-xs text-paper" data-testid={`${testId}-time`} />
        {children}
      </div>
    </div>
  );
}

const small = "inline-flex min-h-11 items-center justify-center border border-line-strong px-3.5 text-sm text-paper transition-colors hover:border-signal hover:text-signal focus-visible:border-signal focus-visible:text-signal";

/**
 * The media floor without walking it: from the moment the lift opens, "watch", "see all" and "call the
 * team", for a finger, a keyboard, or whoever would rather not move the character — and, a press away, the
 * excerpt's bar. It is small while the visitor is about the room or somebody speaks to them, and whole on
 * the strip, where it says what the strip does while it is walked. It keeps to a corner (on a phone, under
 * the head of the screen: the stick has the foot of it), and steps out of the way of any panel.
 */
export function StudioDock({ touch }: { touch: boolean }) {
  const slug = useInteraction((state) => state.walk);
  const exploring = useInteraction((state) => state.exploring);
  const onStrip = useInteraction((state) => state.target?.kind === "walk");
  const chooseWalk = useInteraction((state) => state.chooseWalk);
  const watchWalk = useInteraction((state) => state.watchWalk);
  const open = useInteraction((state) => state.use);
  const spoken = useCrew((state) => state.cue !== null && state.cue.id !== "strip");
  const [asked, setAsked] = useState(false);
  const { walk: words, crew } = useDictionary().studio;
  const locale = useLocale();
  const walk = walkBySlug(slug);

  if (!walk) return null;
  const whole = exploring || (!spoken && (onStrip || asked));
  const at = WALKS.findIndex((item) => item.slug === slug);
  const step = (by: number) => chooseWalk(WALKS[(at + by + WALKS.length) % WALKS.length]!.slug);
  const everything = () => {
    const all = interactableById("category:all");
    if (all) open(all);
  };
  const arrow = "hq-label inline-flex min-h-11 min-w-9 items-center justify-center text-ash transition-colors hover:text-signal focus-visible:text-signal";

  const actions = (
    <>
      <button type="button" className={`${small} border-signal-deep`} onClick={watchWalk} data-testid="walk-watch">
        {exploring ? words.here : words.watch}
      </button>
      <button type="button" className={small} onClick={everything} data-testid="walk-all">
        {words.all(CLIPS.length)}
      </button>
    </>
  );
  const team = (
    <button type="button" className="hq-label hq-link min-h-11 whitespace-nowrap" onClick={() => useCrew.getState().callTeam()} aria-label={crew.call} data-testid="walk-team">
      {touch ? crew.team : crew.call}
    </button>
  );
  const fold = (
    <button
      type="button"
      className={arrow}
      aria-expanded={whole}
      aria-label={whole ? words.fold : words.open}
      onClick={() => setAsked(!whole)}
      disabled={spoken}
      data-testid="walk-fold"
    >
      <svg aria-hidden="true" viewBox="0 0 12 8" width="12" height="8" fill="none" stroke="currentColor" strokeWidth="1.6" className={spoken ? "opacity-0" : whole ? "rotate-180" : ""}>
        <path d="M1 7l5-5 5 5" />
      </svg>
    </button>
  );

  return (
    <section
      className={`hq-over-scene pointer-events-auto absolute z-20 border border-line-strong bg-ink/72 px-4 pb-3 pt-1.5 ${touch ? "inset-x-4 top-24 sm:left-auto sm:w-80" : `right-10 ${whole ? "w-[21rem]" : "w-[25.5rem]"} max-lg:top-24 lg:bottom-7`}`}
      aria-label={`${words.label} · ${walk.clip.title[locale]}`}
      data-testid="studio-dock"
      data-exploring={exploring}
      data-whole={whole}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-sm font-semibold text-paper">
          <span className="hq-label mr-2 text-signal">{words.label}</span>
          {walk.clip.title[locale]}
        </h2>
        <div className="-mr-2 flex shrink-0">
          {whole && (
            <>
              <button type="button" className={arrow} onClick={() => step(-1)} aria-label={words.previous} data-testid="walk-previous">
                ‹
              </button>
              <button type="button" className={arrow} onClick={() => step(1)} aria-label={words.next} data-testid="walk-next">
                ›
              </button>
            </>
          )}
          {!exploring && !onStrip && fold}
        </div>
      </div>
      {!whole ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {actions}
          <span className="ml-auto">{team}</span>
        </div>
      ) : touch ? (
        // On a phone it is kept low: the big screen is under it. Walking the film, the prompt at the foot of the screen watches it.
        <ExcerptBar slug={slug}>
          {exploring ? (
            <span className="min-w-0 flex-1 text-xs leading-snug text-paper" aria-live="polite" data-testid="walk-hint">
              {words.hint}
            </span>
          ) : (
            <span className="ml-auto flex gap-2">{actions}</span>
          )}
        </ExcerptBar>
      ) : (
        <>
          <ExcerptBar slug={slug} />
          <p className={`mt-1 text-xs leading-snug ${exploring ? "text-paper" : "text-ash"}`} aria-live="polite" data-testid="walk-hint">
            {exploring ? words.hint : words.hintBar}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">{actions}</div>
        </>
      )}
    </section>
  );
}
