"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { crewOf, type StaffMember } from "@/data/characters";
import { CLIPS, clipBySlug, walkBySlug } from "@/data/portfolio";
import { editionOf } from "@/data/recommend";
import { interactableById } from "@/game/interaction/interactables";
import { runtime } from "@/game/world/floors/film";
import { speakerLink } from "@/game/world/floors/studio/link";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useCrew, type CrewId, type Cue } from "@/store/crew";
import { useInteraction, watching } from "@/store/interaction";

/**
 * What the people of the media floor say and what can be answered, wherever it is shown: over the scene
 * (`CrewCue`), in the talk with Andre or Lara (CrewPanel.tsx), while a scene is directed (ScenePanel.tsx) and in the
 * bar of whoever watches a film (CinemaPanel.tsx). One line, who says it, and up to three answers.
 */
export interface Answer {
  readonly id: string;
  readonly label: string;
  readonly onChoose: () => void;
}

const [director, specialist] = crewOf("media");
export const memberOf = (who: CrewId): StaffMember => (who === "lara" ? specialist : director);

/** The post of each, as the plates over them have it. */
export function usePost(): (who: CrewId) => string {
  const { guides } = useDictionary();
  return (who) => (who === "lara" ? guides.specialists.media.role : guides.roles.media);
}

const answerButton =
  "inline-flex min-h-11 items-center gap-3 border border-line-strong bg-ink/80 px-4 py-2 text-left text-sm text-paper transition-colors hover:border-signal hover:text-signal focus-visible:border-signal focus-visible:text-signal";

const KEYS: Readonly<Partial<Record<string, number>>> = { Digit1: 0, Numpad1: 0, Digit2: 1, Numpad2: 1, Digit3: 2, Numpad3: 2 };

/**
 * Up to three answers. Each is a button, and the keys 1, 2 and 3 choose them too: with the mouse held by
 * the scene there is no cursor to press one with, and nobody has to let go of it to answer.
 */
export function Answers({ answers, touch = false, autoFocus = false, testId }: { answers: readonly Answer[]; touch?: boolean; autoFocus?: boolean; testId: string }) {
  const now = useRef(answers);
  useEffect(() => {
    now.current = answers;
  }, [answers]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const field = event.target as HTMLElement | null;
      if (field && (field.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName) && (field as HTMLInputElement).type !== "range"))) return;
      const answer = now.current[KEYS[event.code] ?? -1];
      if (!answer) return;
      event.preventDefault();
      answer.onChoose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="flex flex-wrap gap-2" data-testid={`${testId}-answers`}>
      {answers.map((answer, index) => (
        <button key={answer.id} type="button" className={answerButton} onClick={answer.onChoose} data-autofocus={autoFocus && index === 0 ? "" : undefined} data-testid={`${testId}-${answer.id}`}>
          {!touch && <kbd className="border border-signal-deep px-1.5 py-0.5 font-mono text-[0.6875rem] text-signal">{index + 1}</kbd>}
          <span className="min-w-0">{answer.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Who is speaking, and the line. A screen reader hears it as it changes. */
export function Saying({ who, children, testId }: { who: CrewId; children: ReactNode; testId: string }) {
  const post = usePost();
  return (
    <p className="text-base leading-snug text-paper" aria-live="polite" data-testid={testId} data-who={who}>
      <span className="hq-label mb-1.5 block text-signal">
        {memberOf(who).definition.name} · {post(who)}
      </span>
      {children}
    </p>
  );
}

/** The line of a cue and its answers. */
function useCue(cue: Cue | null, touch: boolean): { line: string; answers: Answer[] } | null {
  const { crew: words } = useDictionary().studio;
  const locale = useLocale();
  if (!cue) return null;
  const crew = useCrew.getState();
  const { options, lines } = words;
  switch (cue.id) {
    case "invite":
    case "called":
      return {
        line: lines[cue.id],
        answers: [
          { id: "direct", label: options.direct, onChoose: crew.invited },
          { id: "films", label: options.films, onChoose: () => crew.askAndre() },
          { id: "alone", label: options.alone, onChoose: crew.stayQuiet },
        ],
      };
    case "way":
      return {
        line: lines.way,
        answers: [
          { id: "preview", label: options.preview, onChoose: crew.preview },
          { id: "walk", label: options.walk, onChoose: crew.walkThere },
        ],
      };
    case "strip":
      return { line: touch ? lines.stripTouch : lines.strip, answers: [] };
    case "ended": {
      const next = cue.next ? clipBySlug(cue.next) : undefined;
      return {
        line: lines.ended,
        answers: [
          ...(next ? [{ id: "like", label: options.like(next.title[locale]), onChoose: () => useInteraction.getState().use(watching(next.slug)) }] : []),
          { id: "change", label: options.change, onChoose: () => crew.askAndre() },
          { id: "no", label: options.notNow, onChoose: crew.dismiss },
        ],
      };
    }
    case "after": {
      const film = clipBySlug(cue.slug);
      return {
        line: lines.after,
        answers: [
          ...(film ? [{ id: "see", label: options.see(film.title[locale]), onChoose: () => useInteraction.getState().use(watching(film.slug)) }] : []),
          { id: "films", label: options.films, onChoose: () => crew.askAndre() },
          { id: "no", label: options.notNow, onChoose: crew.dismiss },
        ],
      };
    }
  }
}

/** How far over the head the card stands, and how near the edges of the picture it goes (pixels). */
const CARD = { over: 26, side: 24, top: 92, foot: 150 } as const;

/**
 * The card of what somebody says in the room: by their head, where they are in the picture, and at the foot of it
 * where they are not (and on a phone, always). It stops nobody and takes no cursor: walked on from, it goes.
 */
export function SpeakerCard({ id, who, touch, onDismiss, testId, beside = false, children }: { /** Beside whoever speaks, at their right, and not over them: what is on their left is what they speak of. */ beside?: boolean; id: string; who: string; touch: boolean; onDismiss: () => void; testId: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const tick = useRef<HTMLSpanElement>(null);
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);

  // By whoever speaks, frame by frame, as the room says where their head is: no React in between.
  useEffect(() => {
    if (touch) return;
    let frame = 0;
    const place = () => {
      const card = box.current;
      if (card) {
        const parent = card.offsetParent as HTMLElement | null;
        const [wide, tall] = [parent?.clientWidth ?? window.innerWidth, parent?.clientHeight ?? window.innerHeight];
        const [w, h] = [card.offsetWidth, card.offsetHeight];
        const by = speakerLink.on;
        // Out of the picture: at its left foot, clear of the character in the middle and of the bar on the right.
        const x = by && beside ? Math.min(wide - w - CARD.side, speakerLink.x + 54) : by ? Math.min(wide - w - CARD.side, Math.max(CARD.side, speakerLink.x - w * 0.6)) : CARD.side + 16;
        const y = by && beside ? Math.min(tall - h - CARD.foot, Math.max(CARD.top, speakerLink.y - 24)) : by ? Math.min(tall - h - CARD.foot, Math.max(CARD.top, speakerLink.y - h - CARD.over)) : tall - h - CARD.foot + 40;
        card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        card.style.visibility = "visible";
        card.dataset.by = by ? "speaker" : "foot";
        if (tick.current) {
          const over = by && !beside && speakerLink.y > y + h;
          tick.current.style.opacity = over ? "1" : "0";
          tick.current.style.left = `${Math.min(w - 2, Math.max(0, speakerLink.x - x))}px`;
          tick.current.style.height = `${Math.max(0, Math.min(CARD.over - 6, speakerLink.y - y - h))}px`;
        }
      }
      frame = requestAnimationFrame(place);
    };
    frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
  }, [id, touch, beside]);

  // Escape sends it away, when it is not the browser taking the mouse back from the scene.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.pointerLockElement) dismiss.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id]);

  return (
    <div
      ref={box}
      className={`pointer-events-auto z-20 border border-line-strong border-t-signal bg-ink/78 px-4 pb-3.5 pt-3 ${
        touch ? "absolute inset-x-4 bottom-56" : "absolute left-0 top-0 w-[23rem] will-change-transform"
      }`}
      style={touch ? undefined : { visibility: "hidden" }}
      data-testid={testId}
      data-cue={id}
      data-who={who}
    >
      {children}
      {!touch && <span ref={tick} aria-hidden="true" className="absolute top-full w-px bg-signal" />}
    </div>
  );
}

/** What somebody of the media floor says in the room, and what can be answered. */
export function CrewCue({ touch }: { touch: boolean }) {
  const cue = useCrew((state) => state.cue);
  const said = useCue(cue, touch);
  if (!cue || !said) return null;
  return (
    <SpeakerCard id={cue.id} who={cue.who} touch={touch} onDismiss={() => useCrew.getState().dismiss()} testId="crew-cue">
      <Saying who={cue.who} testId="crew-line">
        {said.line}
      </Saying>
      {said.answers.length > 0 && (
        <div className="mt-3">
          <Answers answers={said.answers} touch={touch} testId="cue" />
        </div>
      )}
    </SpeakerCard>
  );
}

/** Every film of the room: the way out of any question about which. */
export function AllFilms({ className = "" }: { className?: string }) {
  const { walk } = useDictionary().studio;
  const use = useInteraction((state) => state.use);
  return (
    <button
      type="button"
      className={`hq-label hq-link min-h-11 ${className}`}
      onClick={() => {
        const all = interactableById("category:all");
        if (all) use(all);
      }}
      data-testid="talk-all"
    >
      {walk.all(CLIPS.length)} →
    </button>
  );
}

/** What Andre offers of a film, in the words of what it is: watched whole; walked through, where it can be; and how it was made. */
export function useOffer(slug: string): { line: string; answers: Answer[] } | null {
  const { crew: words } = useDictionary().studio;
  const locale = useLocale();
  const clip = clipBySlug(slug);
  if (!clip) return null;
  const crew = useCrew.getState();
  const title = clip.title[locale];
  const walks = walkBySlug(slug) !== undefined;
  return {
    line: walks ? words.lines.offer(title) : words.lines.offerWhole(title),
    answers: [
      { id: "watch", label: words.options.watch(runtime(clip.duration)), onChoose: crew.watchPick },
      ...(walks ? [{ id: "explore", label: words.options.explore, onChoose: crew.walkPick }] : [{ id: "another", label: words.options.another, onChoose: crew.next }]),
      { id: "made", label: words.options.made, onChoose: () => useCrew.setState({ talk: { step: "made", slug } }) },
    ],
  };
}

/** How a film was made, asked: what has been looked at of it, against how the studio works — or, of one nobody has a record of, only the latter. */
export function useMade(slug: string, away: Answer): { line: string; answers: Answer[] } {
  const { crew: words } = useDictionary().studio;
  const crew = useCrew.getState();
  const known = editionOf(slug) !== null;
  return {
    line: known ? words.lines.made : words.lines.madeOnly,
    answers: [
      ...(known ? [{ id: "edition", label: words.options.edition, onChoose: () => crew.showMaking({ slug, what: "edition" as const }) }] : []),
      { id: "process", label: words.options.process, onChoose: () => crew.showMaking({ slug, what: "process" as const }) },
      away,
    ],
  };
}
