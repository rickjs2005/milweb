"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { firstName, GUIDES, isGuideFloor, RECEPTIONIST } from "@/data/characters";
import { OFFICE } from "@/data/portfolio";
import { SOCIAL } from "@/data/social";
import { playerLink } from "@/game/player/link";
import { REFLECTIONS, type ReflectionId } from "@/game/world/lobby/sentences";
import { CABIN_ON_THE_LEFT, type Origin } from "@/game/world/lobby/plan";
import { FLOORS, levelNumber, type FloorId } from "@/game/world/places";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { LIGHT_PATH } from "@/lib/experience-mode";
import { useInteraction } from "@/store/interaction";
import { LEADS, REQUESTS, useLobby, type LineId } from "@/store/lobby";
import { useSettings } from "@/store/settings";
import { PanelShell } from "./PanelShell";

/*
 * The reception, as it is read and answered (23 Dec 2026, Rick's brief "Recepção 01"): what Stephany says, one sentence at
 * a time, and the answers to it; the directory of the floors, the same at the miniature, with her and at the panel by
 * the lifts; the way that is lit, in words; and the four sentences kept by the waiting area. Everything here only ever
 * writes to store/lobby.ts: the scene shows it (the miniature, the line in the floor, the plate), and nobody is moved.
 */

const two = (value: number) => String(value).padStart(2, "0");
/** A floor as it is named everywhere: its number and its name. */
export function useStops(): (floor: FloorId) => string {
  const { floors } = useDictionary();
  return (floor) => `${two(levelNumber(floor))} · ${floors[floor].name}`;
}

/** Where the visitor is: the line in the floor lights from there. */
const here = () => ({ x: playerLink.position.x, z: playerLink.position.z });

const CHOICE =
  "group inline-flex min-h-12 w-full items-center gap-3 border px-4 py-2.5 text-left text-[0.9375rem] leading-snug text-paper transition-colors hover:border-signal focus-visible:border-signal";
const PLAIN = "border-line-strong bg-ink/40";
const FIRST = "border-signal bg-signal/10";
const QUIET = "hq-label hq-link inline-flex min-h-11 items-center";

interface Answer {
  readonly id: string;
  readonly label: string;
  readonly act?: () => void;
  /** An address, opened in another tab: only ever from the visitor's own click. */
  readonly href?: string;
}

/* ------------------------------------------------------------------ the directory */

/**
 * The floors that can be visited. Pointing at one, or tapping it, shows what it is, here and on the miniature's strip;
 * deciding on it is another press (a click, Enter, or the button a finger is given). Looking never decides.
 */
export function Directory({ from, onChosen, children }: { from: Origin; onChosen: (floor: FloorId) => void; /** What goes beside what is said of a floor that has been decided on. */ children?: ReactNode }) {
  const { floors, lobby, guides } = useDictionary();
  const stop = useStops();
  const preview = useLobby((state) => state.preview);
  const destination = useLobby((state) => state.destination);
  const last = useLobby((state) => state.last);
  const lost = useLobby((state) => state.lost);
  const { look, confirm } = useLobby.getState();
  const pressed = useRef("");
  const shown = preview ?? destination;
  const looking = preview !== null && preview !== destination;
  // At the miniature nobody says it: it is written.
  const said = from === "model" ? lobby.lines.route : null;
  // Where it opens: on the last floor decided on, or on the first there is.
  const [opens] = useState<FloorId>(() => last ?? FLOORS[0]!.id);

  const decide = (floor: FloorId) => {
    confirm(floor, from, here());
    onChosen(floor);
  };

  // A preview is this directory's: it goes with it.
  useEffect(() => () => useLobby.getState().look(null), []);

  return (
    <div data-testid="lobby-directory" data-preview={looking ? preview : ""} data-destination={destination ?? ""}>
      <ul
        className="grid grid-cols-1 border border-line sm:grid-cols-5"
        onPointerLeave={(event) => event.pointerType === "mouse" && look(null)}
      >
        {FLOORS.map((floor, index) => {
          const chosen = destination === floor.id;
          const on = shown === floor.id;
          return (
            <li key={floor.id} className={index === 0 ? "" : "border-t border-line sm:border-t-0 sm:border-l"}>
              <button
                type="button"
                className={`flex h-full min-h-12 w-full items-baseline gap-3 px-4 py-3 text-left transition-colors sm:min-h-[4.5rem] sm:flex-col sm:gap-1.5 [@media(max-height:500px)]:sm:min-h-[3.25rem] [@media(max-height:500px)]:sm:gap-0.5 [@media(max-height:500px)]:sm:px-3 [@media(max-height:500px)]:sm:py-1.5 ${on ? "bg-signal/12" : "hover:bg-paper/5"} ${chosen ? "shadow-[inset_0_-2px_0_var(--color-signal)]" : ""}`}
                aria-current={chosen ? "true" : undefined}
                onPointerDown={(event) => {
                  pressed.current = event.pointerType;
                }}
                onPointerEnter={(event) => event.pointerType === "mouse" && look(floor.id)}
                onFocus={(event) => event.currentTarget.matches(":focus-visible") && look(floor.id)}
                onClick={(event) => {
                  // A finger has nothing to point with: its first tap looks, and the button under the list decides.
                  const finger = pressed.current === "touch" && event.detail > 0;
                  pressed.current = "";
                  if (finger && preview !== floor.id) look(floor.id);
                  else decide(floor.id);
                }}
                data-autofocus={floor.id === opens ? "" : undefined}
                data-testid={`floor-${floor.id}`}
              >
                <span className={`w-7 shrink-0 font-mono text-sm tabular-nums ${on || chosen ? "text-signal" : "text-ash"}`} aria-hidden="true">
                  {two(floor.level)}
                </span>
                <span className="text-[0.9375rem] font-semibold leading-tight text-paper [@media(max-height:500px)]:sm:text-sm">{floors[floor.id].name}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex min-h-[4.25rem] flex-col-reverse justify-end gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8 [@media(max-height:500px)]:sm:mt-2" data-testid="floor-about">
        {shown ? (
          <p className="max-w-xl text-sm leading-relaxed text-ash [@media(max-height:500px)]:sm:leading-snug" aria-live="polite">
            <span className={`hq-label mb-1 block ${looking ? "text-ash" : "text-signal"}`}>
              {looking ? lobby.directory.preview : lobby.directory.destination} · {stop(shown)}
            </span>
            {/* Decided on: the way there. Looked at: what it is, and who receives there. */}
            {looking || !said ? floors[shown].line : said}
            {looking && isGuideFloor(shown) && <span className="text-smoke"> {GUIDES[shown].name}, {guides.roles[shown].toLowerCase()}.</span>}
            {lost === shown && <span className="mt-1 block text-danger">{lobby.directory.lost}</span>}
          </p>
        ) : (
          <p className="text-sm text-smoke">{lobby.directory.hint}</p>
        )}
        {looking && (
          <button type="button" className="hq-action w-full shrink-0 justify-center sm:w-auto" onClick={() => decide(preview!)} data-testid="floor-confirm">
            {lobby.directory.confirm(stop(preview!))}
          </button>
        )}
        {!looking && destination && children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the miniature */

/** At the miniature: its floors, over the foot of the screen, the building in the picture. Nobody has to be spoken to. */
export function ModelPanel() {
  const { lobby } = useDictionary();
  const close = useInteraction((state) => state.close);
  const chosen = useLobby((state) => state.chosen.count);
  // Decided on a floor here: the way to it has the focus, and so the next key follows the line.
  const [before, setBefore] = useState(chosen);
  const follow = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (chosen !== before) follow.current?.focus({ preventScroll: true });
  }, [chosen, before]);

  return (
    <PanelShell label={lobby.signs.idle} title={lobby.directory.title} testId="model-panel" layout="talk" bare scene>
      <p className="mb-3 pr-12 text-[0.9375rem] [@media(max-height:500px)]:sm:mb-2" aria-hidden="true">
        <span className="font-semibold text-signal">{lobby.signs.idle}</span>
        <span className="text-ash"> · {lobby.directory.title}</span>
      </p>
      <Directory from="model" onChosen={() => setBefore(-1)}>
        <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1">
          <button ref={follow} type="button" className="hq-action" onClick={close} data-testid="model-follow">
            {lobby.directory.follow}
          </button>
          <button type="button" className={QUIET} onClick={() => useLobby.getState().cancel()} data-testid="model-cancel">
            {lobby.directory.cancel}
          </button>
        </div>
      </Directory>
    </PanelShell>
  );
}

/* ------------------------------------------------------------------ Stephany */

/** The three ways to begin, in the order of their keys. */
const STARTS: Readonly<Partial<Record<string, 0 | 1 | 2>>> = { Digit1: 0, Numpad1: 0, Digit2: 1, Numpad2: 1, Digit3: 2, Numpad3: 2 };
/** A finger that taps twice to open the conversation has not answered it: its second tap, this soon after, is nobody's (milliseconds). */
const SECOND_TAP = 320;

/**
 * Talking to her: who she is, what she says, and what can be answered. The words are the dictionary's and what each
 * leads to is here; no answer is read out, sent or guessed. Rick's channels are links, opened by whoever wants one.
 */
export function ReceptionPanel() {
  const { lobby, light } = useDictionary();
  const locale = useLocale();
  const line = useLobby((state) => state.line);
  const turn = useLobby((state) => state.turn);
  const destination = useLobby((state) => state.destination);
  const visitor = useSettings((state) => state.visitorName).trim();
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const close = useInteraction((state) => state.close);
  const stop = useStops();
  const body = useRef<HTMLDivElement>(null);
  const { say, confirm, cancel, leaveAlone, accompany } = useLobby.getState();
  const { answers } = lobby;
  // The press that opened this is not an answer to it: a click counts when it began here, and a key when it is not held down.
  const opened = useRef(0);
  const begun = useRef(false);
  useEffect(() => {
    opened.current = performance.now();
  }, []);

  // A new sentence, and the first of its answers has the focus (the panel's own opening sees to the first).
  const began = useRef(turn);
  useEffect(() => {
    if (began.current === turn) return;
    began.current = turn;
    const next = body.current?.querySelector<HTMLElement>("[data-autofocus]") ?? body.current?.querySelector<HTMLElement>("button, a[href]");
    next?.focus({ preventScroll: true });
    body.current?.closest('[role="dialog"]')?.scrollTo({ top: 0 });
  }, [turn]);

  const go = (floor: FloorId) => {
    confirm(floor, "guide", here());
    say("route");
  };
  const alone = () => {
    leaveAlone();
    close();
  };
  const root = line === "open" || line === "again";
  const starts: readonly Answer[] = [
    { id: "tour", label: answers.tour, act: () => say("model") },
    { id: "floor", label: answers.floor, act: () => say("floors") },
    { id: "alone", label: answers.alone, act: alone },
  ];

  // The keys of the three answers, while they are what is asked, and never from a field.
  const startsNow = useRef(starts);
  useEffect(() => {
    startsNow.current = starts;
  });
  useEffect(() => {
    if (!root) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const field = event.target as HTMLElement | null;
      if (field && (field.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName))) return;
      const index = STARTS[event.code];
      if (index === undefined) return;
      event.preventDefault();
      startsNow.current[index]?.act?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [root]);

  const lead = LEADS[line];
  const later: Answer = { id: "later", label: answers.later, act: () => say("again") };
  const byLine: Readonly<Partial<Record<LineId, readonly Answer[]>>> = {
    open: starts,
    again: starts,
    model: [
      { id: "directory", label: answers.directory, act: () => say("floors") },
      {
        id: "walk",
        label: answers.walk,
        act: () => {
          accompany();
          close();
        },
      },
    ],
    route: [
      { id: "follow", label: lobby.directory.follow, act: close },
      { id: "change", label: lobby.lift.change, act: () => say("floors") },
      {
        id: "cancel",
        label: lobby.directory.cancel,
        act: () => {
          cancel();
          say("again");
        },
      },
    ],
    recommend: [
      { id: "ready", label: answers.ready, act: () => go("projects") },
      { id: "trying", label: answers.trying, act: () => go("lab") },
      later,
    ],
    recruiting: [
      { id: "background", label: answers.background, href: `${LIGHT_PATH[locale]}#${light.anchors.about}` },
      { id: "projects", label: answers.projects, act: () => go("projects") },
      later,
    ],
    quote: [
      { id: "contact", label: answers.contact, act: () => say("contacts") },
      { id: "similar", label: answers.similar, act: () => go("projects") },
      later,
    ],
    exit: [{ id: "done", label: answers.done, act: close }],
    unavailable: [
      { id: "directory", label: answers.directory, act: () => say("floors") },
      { id: "alone", label: answers.alone, act: alone },
    ],
    ...(lead ? { [line]: [{ id: "yes", label: answers.yes, act: () => go(lead) }, later] } : {}),
  };
  const offered = byLine[line] ?? [];
  const first = firstName(RECEPTIONIST.name);

  return (
    <PanelShell label={lobby.kind} title={RECEPTIONIST.name} testId="reception-panel" layout="talk" bare scene>
      <div
        ref={body}
        data-line={line}
        data-turn={turn}
        data-testid="reception-body"
        onPointerDownCapture={(event) => {
          begun.current = event.pointerType !== "touch" || performance.now() - opened.current > SECOND_TAP;
        }}
        onClickCapture={(event) => {
          if (event.detail === 0 || begun.current) return;
          event.preventDefault();
          event.stopPropagation();
        }}
        onKeyDownCapture={(event) => {
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        }}
      >
        <p className="pr-12 text-center sm:text-left" data-testid="reception-who">
          <span className="text-base font-semibold text-signal sm:text-[0.9375rem]">{RECEPTIONIST.name}</span>
          <span className="hidden text-ash sm:inline"> · </span>
          <span className="block text-sm text-ash sm:inline sm:text-[0.9375rem]">{lobby.kind}</span>
        </p>
        <p className="mt-3 text-balance text-center font-display text-xl font-semibold leading-snug tracking-tight text-paper break-words sm:mt-1.5 sm:pr-12 sm:text-left sm:text-[1.375rem]" aria-live="polite" data-testid="reception-says">
          {line === "open" ? lobby.open(first, visitor) : lobby.lines[line]}
        </p>

        {offered.length > 0 && (
          <div className={`mt-5 grid grid-cols-1 gap-2.5 sm:mt-4 ${offered.length === 1 ? "sm:max-w-xs" : offered.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`} data-testid="reception-answers">
            {offered.map(({ id, label, act, href }, index) =>
              href ? (
                <a key={id} href={href} target="_blank" rel="noopener noreferrer" className={`${CHOICE} ${index === 0 ? FIRST : PLAIN}`} data-autofocus={index === 0 ? "" : undefined} data-testid={`say-${id}`}>
                  <span className="flex-1 text-center sm:text-left">
                    {label} <span aria-hidden="true">↗</span>
                  </span>
                </a>
              ) : (
                <button
                  key={id}
                  type="button"
                  className={`${CHOICE} ${index === 0 ? FIRST : PLAIN}`}
                  onClick={act}
                  data-autofocus={index === 0 ? "" : undefined}
                  data-testid={`say-${id}`}
                >
                  {root && !touch && <kbd className="border border-signal-deep px-2 py-0.5 font-mono text-xs text-signal">{index + 1}</kbd>}
                  <span className="flex-1 text-center sm:text-left">{label}</span>
                </button>
              ),
            )}
          </div>
        )}

        {line === "requests" && (
          <ul className="mt-5 grid grid-cols-1 gap-2 sm:mt-4 sm:grid-cols-3" data-testid="reception-requests">
            {REQUESTS.map((id, index) => (
              <li key={id}>
                <button type="button" className={`${CHOICE} ${PLAIN} !min-h-11 !text-sm`} onClick={() => say(id)} data-autofocus={index === 0 ? "" : undefined} data-testid={`ask-${id}`}>
                  {lobby.requests[id]}
                </button>
              </li>
            ))}
          </ul>
        )}
        {line === "floors" && (
          <div className="mt-5 sm:mt-4">
            <Directory from="guide" onChosen={() => say("route")} />
          </div>
        )}
        {line === "hurry" && <QuickWay />}
        {line === "contacts" && <Channels />}

        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 sm:justify-start">
          {root && (
            <button type="button" className={QUIET} onClick={() => say("requests")} data-testid="say-request">
              {answers.request}
            </button>
          )}
          {root && destination && (
            <button type="button" className={QUIET} onClick={() => say("route")} data-testid="say-route">
              {lobby.directory.destination}: {stop(destination)}
            </button>
          )}
          {/* What "in a hurry" used to open is still one step from the floors. */}
          {line === "floors" && (
            <button type="button" className={QUIET} onClick={() => say("hurry")} data-testid="say-hurry">
              {lobby.requests.hurry}
            </button>
          )}
          {!root && (
            <button type="button" className={QUIET} onClick={() => say("again")} data-testid="say-back">
              {answers.back}
            </button>
          )}
        </div>
      </div>
    </PanelShell>
  );
}

/** The ways to talk to Rick: the ones the building already publishes, each opened by whoever chooses it. */
function Channels() {
  const { contact, social, reception } = useDictionary();
  const visitor = useSettings((state) => state.visitorName).trim();
  // The message starts with who is writing, if they said: it goes nowhere unless they send it.
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(contact.message(visitor))}`;
  return (
    <div className="mt-4" data-testid="reception-channels">
      <h3 className="sr-only">{reception.channels}</h3>
      <div className="flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap sm:gap-x-7">
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-action" data-autofocus="" data-testid="reception-whatsapp">
          {contact.whatsapp} <span aria-hidden="true">↗</span>
        </a>
        <a href={`mailto:${OFFICE.email}`} className={QUIET} data-testid="reception-email">
          {contact.email} · {OFFICE.email}
        </a>
        {SOCIAL.instagram && (
          <a href={SOCIAL.instagram} target="_blank" rel="noopener noreferrer" className={QUIET} data-testid="reception-instagram">
            {social.networks.instagram.name} ↗
          </a>
        )}
        <a href={OFFICE.linkedin} target="_blank" rel="noopener noreferrer" className={QUIET} data-testid="reception-linkedin">
          {contact.linkedin} ↗
        </a>
      </div>
    </div>
  );
}

/** For a visitor in a hurry: how Rick works, in his own words, and the ways to talk to him. */
function QuickWay() {
  const { reception } = useDictionary();
  const locale = useLocale();
  const { answers } = OFFICE;
  // His words only: a topic he has not answered is left out, not filled in.
  const topics = [
    ["process", OFFICE.process.length ? OFFICE.process.map((step) => step.title[locale]).join(" → ") : null],
    ["time", answers.time?.[locale] ?? null],
    ["budget", answers.payment?.[locale] ?? null],
    ["support", answers.support?.[locale] ?? null],
  ] as const;
  return (
    <div data-testid="reception-quick">
      <dl className="mt-4 grid gap-x-8 border-t border-line sm:grid-cols-2">
        {topics.map(([topic, said]) =>
          said ? (
            <div key={topic} className="border-b border-line py-3" data-topic={topic}>
              <dt className="hq-label text-signal">{reception.topics[topic]}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-ash">{said}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <Channels />
    </div>
  );
}

/* ------------------------------------------------------------------ the sentences */

/**
 * The four sentences the lobby keeps, one at a time: what was said, by whom, where and when, and what was actually
 * said where this is a translation. Nothing turns by itself: the two buttons, or the arrows.
 */
export function ReflectionsPanel() {
  const { memorial, sentences, lobby } = useDictionary();
  const [at, setAt] = useState(0);
  const count = REFLECTIONS.length;
  const id: ReflectionId = REFLECTIONS[at]!;
  const words = id === "jobs" ? memorial : sentences[id];
  const titleId = useId();
  const turn = (step: number) => setAt((now) => (now + step + count) % count);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        setAt((now) => (now + (event.key === "ArrowRight" ? 1 : -1) + count) % count);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count]);

  return (
    <PanelShell label={lobby.reflections.label} title={lobby.reflections.title} testId="memorial-panel">
      <article aria-labelledby={titleId} aria-live="polite" data-sentence={id}>
        <blockquote className="border-l border-signal pl-5">
          <p className="text-lg leading-relaxed text-paper">“{words.quote}”</p>
          {words.original && (
            <p className="mt-4 text-sm italic leading-relaxed text-ash" lang="en">
              “{words.original}”
            </p>
          )}
          <footer className="hq-label mt-5 leading-relaxed text-signal">
            <cite className="not-italic" id={titleId}>
              {words.author} · {words.source}
            </cite>
          </footer>
        </blockquote>
        <p className="mt-7 text-sm leading-relaxed text-ash">{words.note}</p>
      </article>
      <nav className="mt-8 flex items-center justify-between gap-4 border-t border-line pt-4" aria-label={lobby.reflections.title}>
        <button type="button" className={QUIET} onClick={() => turn(-1)} data-testid="reflection-previous">
          ← {lobby.reflections.previous}
        </button>
        <span className="font-mono text-xs tabular-nums text-ash" data-testid="reflection-at">
          {lobby.reflections.position(at + 1, count)}
        </span>
        <button type="button" className={QUIET} onClick={() => turn(1)} data-autofocus="" data-testid="reflection-next">
          {lobby.reflections.next} →
        </button>
      </nav>
    </PanelShell>
  );
}

/* ------------------------------------------------------------------ out in the room */

/**
 * The way that is lit, in words, for as long as a floor is decided on: where to go now, said only of what is so — the
 * panel between the lifts, and, once one of them has answered, which. And the way out of it.
 */
export function WayNote() {
  const { lobby } = useDictionary();
  const stop = useStops();
  const destination = useLobby((state) => state.destination);
  const cabin = useLobby((state) => state.call?.cabin ?? null);
  if (!destination) return null;
  const name = stop(destination);
  return (
    <div
      className="pointer-events-auto mt-4 flex w-fit max-w-[min(26rem,72vw)] items-stretch border border-line-strong border-l-signal bg-ink/75"
      data-testid="lobby-way"
      data-destination={destination}
      data-cabin={cabin ?? ""}
    >
      <p className="px-3 py-2 text-[0.8125rem] leading-snug text-paper" aria-live="polite">
        {cabin === null ? lobby.way.panel(name) : lobby.way.enter(name, cabin === CABIN_ON_THE_LEFT ? lobby.way.left : lobby.way.right)}
      </p>
      <button
        type="button"
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border-l border-line text-ash transition-colors hover:text-signal focus-visible:text-signal"
        onClick={() => useLobby.getState().cancel()}
        aria-label={lobby.directory.cancel}
        title={lobby.directory.cancel}
        data-testid="lobby-way-cancel"
      >
        ✕
      </button>
    </div>
  );
}

/** How long a sentence said out in the room stays (milliseconds). */
const CAPTION = 4600;

/** What she says with nothing open: only ever in answer to something the visitor has just asked for. It asks nothing back. */
export function LobbyCaption() {
  const { lobby } = useDictionary();
  const caption = useLobby((state) => state.caption);
  const turn = caption?.turn;
  useEffect(() => {
    if (turn === undefined) return;
    const timer = window.setTimeout(() => {
      if (useLobby.getState().caption?.turn === turn) useLobby.getState().hush();
    }, CAPTION);
    return () => window.clearTimeout(timer);
  }, [turn]);
  if (!caption) return null;
  return (
    <p key={caption.turn} className="hq-over-scene max-w-md text-center text-base leading-snug text-paper motion-safe:animate-[hq-rise_0.45s_ease-out]" data-testid="lobby-says" data-caption={caption.id}>
      <span className="hq-label mb-1.5 block text-signal">
        {RECEPTIONIST.name} · {lobby.kind}
      </span>
      {lobby.captions[caption.id]}
    </p>
  );
}
