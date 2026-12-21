"use client";

import { useEffect, useState } from "react";
import { firstName, GUIDES, HOST, isGuideFloor, RECEPTIONIST, SPECIALISTS, staffById } from "@/data/characters";
import { isNetworkId, socialUrl } from "@/data/social";
import { playerInput } from "@/game/input/InputState";
import { interactableById, type Interactable } from "@/game/interaction/interactables";
import { staffOf } from "@/game/staff/reach";
import { useDictionary } from "@/i18n/LocaleProvider";
import { type DeskAnswer, useInteraction } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";

/** How long a hello stays on screen, in seconds: time to read it walking. */
const HELLO_SECONDS = 7;
/** The receptionist's hello asks something: it stays longer, time to answer. */
const ASK_SECONDS = 14;

/** The answers to her question, in the order of their keys. */
const DESK_ANSWERS: readonly DeskAnswer[] = ["tour", "hurry"];
const DESK_KEYS: Readonly<Partial<Record<string, DeskAnswer>>> = { Digit1: "tour", Numpad1: "tour", Digit2: "hurry", Numpad2: "hurry" };

/** The visitor answers her from where they are: the desk opens on the part they asked for. */
function answerDesk(answer: DeskAnswer) {
  const desk = interactableById("reception");
  if (desk) useInteraction.getState().askDesk(answer, desk);
}

/**
 * What somebody of the house says when they wave — the receptionist in the lobby, the host in
 * the office: their name over one line, for a few seconds. It is said again whenever they greet
 * again (the visitor went away and came back). The receptionist asks a question with hers (does
 * the visitor want to see the building, or are they in a hurry?), and its two answers are right
 * there: a click, a tap, or the keys 1 and 2 open the desk on the part asked for. Nothing waits
 * for it: whoever walks on, walks on.
 */
function Hello({ touch }: { touch: boolean }) {
  const hails = useWorld((state) => state.hails);
  const hailer = useWorld((state) => state.hailer);
  const place = useWorld((state) => state.place);
  const visitor = useSettings((state) => state.visitorName).trim();
  const { reception, host, guides, genesis } = useDictionary();
  // Greetings made before this interface was on screen are not news, and one that has had its
  // time is over.
  const [before] = useState(() => useWorld.getState().hails);
  const [over, setOver] = useState(0);

  const seconds = hailer === "receptionist" ? ASK_SECONDS : HELLO_SECONDS;
  useEffect(() => {
    if (hails === 0) return;
    const timer = window.setTimeout(() => setOver(hails), seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [hails, seconds]);

  const saying = hails > before && hails !== over;
  // Her question can be answered from the keyboard while it is on screen, not from a field.
  const asking = saying && hailer === "receptionist";
  useEffect(() => {
    if (!asking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const field = event.target as HTMLElement | null;
      if (field && (field.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName))) return;
      const answer = DESK_KEYS[event.code];
      if (!answer) return;
      event.preventDefault();
      answerDesk(answer);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking]);

  if (!saying) return null;
  // The guide of the floor the visitor is on: its name and what it is, over what it says.
  if (hailer === "guide") {
    if (!isGuideFloor(place)) return null;
    return (
      <p
        key={hails}
        className="hq-over-scene max-w-md text-center text-base leading-snug text-paper motion-safe:animate-[hq-rise_0.45s_ease-out]"
        data-testid="guide-hello"
        data-floor={place}
      >
        <span className="hq-label mb-1.5 block text-signal">
          {GUIDES[place].name} · {guides.kind}
        </span>
        {guides.hello(place, visitor)}
      </p>
    );
  }
  // Iara, once a visit, as the visitor first comes round the wall of the Genesis room.
  if (hailer === "genesis") {
    return (
      <p
        key={hails}
        className="hq-over-scene max-w-md text-center text-base leading-snug text-paper motion-safe:animate-[hq-rise_0.45s_ease-out]"
        data-testid="genesis-says"
      >
        <span className="hq-label mb-1.5 block text-signal">
          {SPECIALISTS.lab.name} · {guides.kind}
        </span>
        {genesis.says}
      </p>
    );
  }
  if (hailer === "host") {
    return (
      <p
        key={hails}
        className="hq-over-scene max-w-md text-center text-base leading-snug text-paper motion-safe:animate-[hq-rise_0.45s_ease-out]"
        data-testid="host-hello"
      >
        <span className="hq-label mb-1.5 block text-signal">{HOST.name}</span>
        {host.hello(visitor)}
      </p>
    );
  }
  return (
    <div key={hails} className="flex flex-col items-center motion-safe:animate-[hq-rise_0.45s_ease-out]" data-testid="greeter-hello">
      <p className="hq-over-scene max-w-md text-center text-base leading-snug text-paper">
        <span className="hq-label mb-1.5 block text-signal">{RECEPTIONIST.name}</span>
        {reception.hello(firstName(RECEPTIONIST.name), visitor)}
      </p>
      <div className="pointer-events-auto mt-3 flex flex-wrap justify-center gap-2" data-testid="greeter-answers">
        {DESK_ANSWERS.map((answer, index) => (
          <button
            key={answer}
            type="button"
            className="inline-flex min-h-11 items-center gap-3 border border-line-strong bg-ink/70 px-4 text-sm text-paper backdrop-blur-sm transition-colors hover:border-signal focus-visible:border-signal"
            onClick={() => answerDesk(answer)}
            data-testid={`greeter-${answer}`}
          >
            {!touch && <kbd className="border border-signal-deep px-2 py-0.5 font-mono text-xs text-signal">{index + 1}</kbd>}
            <span>{reception[answer]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Where a thing of the room leads: the network's name, what one does there, and the way out. It
 * comes up when the visitor is by the thing or points at it, and goes when they move on. The way
 * out is a real link — a click, a tap, Tab and Enter all follow it — and, when `keyed`, the key
 * does the same (it is not when something else is within reach: the key is that thing's).
 * A thing whose address is not known yet says so, and leads nowhere.
 */
function SocialCard({ target, keyed, touch }: { target: Interactable; keyed: boolean; touch: boolean }) {
  const { social, interact, contact } = useDictionary();
  const visitor = useSettings((state) => state.visitorName).trim();
  if (!isNetworkId(target.slug)) return null;
  const words = social.networks[target.slug];
  const url = socialUrl(target.slug, contact.message(visitor));

  return (
    <div
      className="pointer-events-auto w-full max-w-xs border border-line-strong border-l-signal bg-ink/75 px-5 py-4 text-left backdrop-blur-sm motion-safe:animate-[hq-rise_0.35s_ease-out]"
      data-social-card=""
      data-testid="social-card"
      data-network={target.slug}
    >
      <p className="hq-label text-signal">{words.name}</p>
      <p className="mt-2 font-display text-lg font-semibold leading-snug tracking-tight text-paper">{words.lead}</p>
      <p className="mt-1 text-sm leading-relaxed text-ash">{words.line}</p>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="hq-label mt-3 inline-flex min-h-11 items-center gap-3 text-paper transition-colors hover:text-signal focus-visible:text-signal"
          onClick={() => useInteraction.getState().markOpened(target)}
          data-testid="social-open"
        >
          {keyed && !touch && (
            <kbd className="border border-signal-deep px-2 py-1 font-mono text-xs text-signal">{interact.key}</kbd>
          )}
          <span>
            {words.action} <span aria-hidden="true">↗</span>
            <span className="sr-only"> ({social.newTab})</span>
          </span>
        </a>
      ) : (
        <p className="hq-label mt-3 text-smoke" data-testid="social-soon">
          {social.soon}
        </p>
      )}
    </div>
  );
}

/**
 * What the key would do right now, said in one line at the foot of the screen: there is at most
 * one thing within reach. With a keyboard it names the key; on a touch screen it is the button.
 * Clicking it works everywhere.
 */
export function InteractPrompt({ touch }: { touch: boolean }) {
  const target = useInteraction((state) => state.target);
  const pointed = useInteraction((state) => state.pointed);
  const open = useInteraction((state) => state.panel !== null);
  const { interact, guides } = useDictionary();

  // A thing that leads to a network has a card of its own, in place of the one-line prompt:
  // the one pointed at, and the one within reach (they are the same thing, most of the time).
  // The key is for what is within reach first.
  const within = target?.kind === "social" ? target : null;
  // By the network, not by the spot: a thing within reach from two places is still one thing.
  const cards = [pointed, within].filter(
    (card, index, all): card is Interactable => card !== null && all.findIndex((other) => other?.slug === card.slug) === index,
  );
  const keyed = target ?? pointed;
  // A project of the Projects floor is entered: its presentation fills the screen.
  const label = target
    ? target.kind === "exhibit" && target.place === "projects"
      ? interact.enter
      : target.kind === "guide" && isGuideFloor(target.place)
        ? // The director by name, or the specialist.
          staffById(staffOf(target) ?? "")?.rank === "specialist"
          ? guides.specialists[target.place].talk
          : guides.talk[target.place]
        : interact.prompts[target.kind]
    : null;

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center gap-3 px-6 ${touch ? "bottom-44" : "bottom-24"}`}
      aria-live="polite"
    >
      {!open && <Hello touch={touch} />}
      {!open &&
        cards.map((card) => (
          <SocialCard key={card.slug} target={card} keyed={keyed?.kind === "social" && keyed.slug === card.slug} touch={touch} />
        ))}
      {label && target && !open && !within && (
        <button
          type="button"
          className="pointer-events-auto inline-flex min-h-12 items-center gap-4 border border-line-strong bg-ink/70 px-5 text-sm text-paper backdrop-blur-sm transition-colors hover:border-signal focus-visible:border-signal"
          onClick={() => playerInput.pressInteract()}
          data-testid="interact-prompt"
          data-kind={target.kind}
          data-target={target.id}
        >
          {touch ? (
            <span className="hq-label text-signal">{interact.button}</span>
          ) : (
            <kbd className="border border-signal-deep px-2 py-1 font-mono text-xs text-signal">{interact.key}</kbd>
          )}
          <span>{label}</span>
        </button>
      )}
    </div>
  );
}
