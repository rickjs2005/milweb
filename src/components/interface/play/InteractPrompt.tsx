"use client";

import { useEffect, useState } from "react";
import { firstName, GUIDES, HOST, isGuideFloor, RECEPTIONIST, SPECIALISTS, staffById } from "@/data/characters";
import { isNetworkId, socialUrl } from "@/data/social";
import { worksOf } from "@/data/portfolio";
import { playerInput } from "@/game/input/InputState";
import type { Interactable } from "@/game/interaction/interactables";
import { sideOf } from "@/game/world/lobby/plan";
import { staffOf } from "@/game/staff/reach";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { stageOf } from "@/data/stage";
import { useCrew } from "@/store/crew";
import { useShow } from "@/store/show";
import { useInteraction } from "@/store/interaction";
import { useLobby } from "@/store/lobby";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";
import { memberOf, usePost } from "./CrewParts";
import { LobbyCaption, useStops } from "./LobbyPanels";

/** How long a hello stays on screen, in seconds: time to read it walking. */
const HELLO_SECONDS = 7;

/**
 * What somebody of the house says when they wave — the host in the office, the guide of a floor:
 * their name over one line, for a few seconds. It is said again whenever they greet again (the
 * visitor went away and came back). The receptionist is not among them: she waves and says nothing,
 * and talks to whoever comes to talk to her (LobbyPanels.tsx).
 */
function Hello() {
  const hails = useWorld((state) => state.hails);
  const hailer = useWorld((state) => state.hailer);
  const place = useWorld((state) => state.place);
  const visitor = useSettings((state) => state.visitorName).trim();
  const { host, guides, genesis, neural } = useDictionary();
  // Greetings made before this interface was on screen are not news, and one that has had its
  // time is over.
  const [before] = useState(() => useWorld.getState().hails);
  const [over, setOver] = useState(0);

  useEffect(() => {
    if (hails === 0) return;
    const timer = window.setTimeout(() => setOver(hails), HELLO_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, [hails]);

  if (hails <= before || hails === over) return null;
  // The guide of the floor the visitor is on: its name and what it is, over what it says.
  if (hailer === "guide") {
    // The media floor's people have a conversation of their own (CrewParts.tsx).
    if (!isGuideFloor(place) || place === "media" || place === "projects") return null;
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
  // Leon, once a visit, to whoever comes to the post of the Lab's core.
  if (hailer === "core") {
    return (
      <p
        key={hails}
        className="hq-over-scene max-w-md text-center text-base leading-snug text-paper motion-safe:animate-[hq-rise_0.45s_ease-out]"
        data-testid="core-says"
      >
        <span className="hq-label mb-1.5 block text-signal">
          {GUIDES.lab.name} · {guides.kind}
        </span>
        {neural.leon}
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

/**
 * At the panel between the lifts: the way to choose a floor there, or another one. It is the second thing to do at it, after
 * calling the lift: a click, a tap, or the key 2, said beside it.
 */
function OtherFloor({ target, touch, label }: { target: Interactable; touch: boolean; label: string }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code !== "Digit2" && event.code !== "Numpad2") return;
      event.preventDefault();
      useInteraction.getState().use(target);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target]);
  return (
    <button
      type="button"
      className="pointer-events-auto inline-flex min-h-11 items-center gap-3 border border-line bg-ink/60 px-4 text-sm text-ash backdrop-blur-sm transition-colors hover:border-signal hover:text-paper focus-visible:border-signal"
      onClick={() => useInteraction.getState().use(target)}
      data-testid="lift-other"
    >
      {!touch && <kbd className="border border-line-strong px-2 py-0.5 font-mono text-xs">2</kbd>}
      <span>{label}</span>
    </button>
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
  // Nor is anything offered on a ride: from the moment it is asked for, the cabin has nothing written over it.
  const open = useInteraction((state) => state.panel !== null);
  const riding = useWorld((state) => state.travel !== null);
  const { interact, guides, studio, stage, lobby } = useDictionary();
  const stop = useStops();
  // On a phone held on its side the lobby's prompt goes to the foot of the screen, beside the stick: over the middle it would cover whoever it is about.
  const ground = useWorld((state) => state.place === "ground");
  // At the lifts, the floor decided on in the lobby; which lift has been called, and whether it is there.
  const destination = useLobby((state) => (target?.place === "ground" ? state.destination : null));
  const call = useLobby((state) => state.call);
  const locale = useLocale();
  const staged = useShow((state) => state.slug);
  const exploring = useInteraction((state) => state.exploring);
  const near = useCrew((state) => state.near);
  const saying = useCrew((state) => state.cue?.who ?? null);
  const post = usePost();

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
    ? target.kind === "stage"
      ? (stageOf(target.slug ?? staged)?.explore?.[locale] ?? stage.explore(worksOf("projects").find((work) => work.slug === (target.slug ?? staged))?.title ?? ""))
      : target.kind === "exhibit" && target.place === "projects"
      ? interact.enter
      : target.kind === "draft"
        ? // A sheet of the atelier's benches: the action, and the sketch's name.
          `${interact.prompts.draft} · ${worksOf("sketches").find((work) => work.slug === target.slug)?.title ?? ""}`
      : target.kind === "guide" && isGuideFloor(target.place)
        ? // The director by name, or the specialist.
          staffById(staffOf(target) ?? "")?.rank === "specialist"
          ? guides.specialists[target.place].talk
          : guides.talk[target.place]
        : target.kind === "walk" && exploring
          ? // Going through the film: the key watches it from where one is.
            studio.walk.here
          : target.kind === "reception"
            ? lobby.talk(firstName(RECEPTIONIST.name))
            : target.kind === "call"
              ? destination
                ? lobby.lift.callFor(stop(destination))
                : lobby.lift.call
              : target.kind === "lift" && ground
                ? lobby.lift.choose
        : interact.prompts[target.kind]
    : null;
  // Called, the lift is not called again: what is said is which one to wait for, and then which to step into. In a cabin with
  // a floor decided on, stepping in was the ride: nothing is asked there.
  const answered = ground && call !== null && (target === null || target.kind === "call") && !open;
  const taken = target?.kind === "lift" && destination !== null;

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center gap-3 px-6 ${touch ? (ground ? "bottom-44 [@media(max-height:500px)]:bottom-7" : "bottom-44") : "bottom-24"}`}
      aria-live="polite"
    >
      {!open && !riding && <Hello />}
      {!open && !riding && <LobbyCaption />}
      {!open &&
        !riding &&
        cards.map((card) => (
          <SocialCard key={card.slug} target={card} keyed={keyed?.kind === "social" && keyed.slug === card.slug} touch={touch} />
        ))}
      {/* Who it is, what they do here and what they were at, before they are spoken to. */}
      {near && target?.kind === "guide" && target.place === "media" && !open && saying !== near.who && (
        <p className="hq-over-scene text-center text-sm leading-snug text-paper" data-testid="crew-near" data-who={near.who} data-doing={near.doing}>
          <span className="hq-label mb-1 block text-signal">
            {memberOf(near.who).definition.name} · {post(near.who)}
          </span>
          {studio.crew.doing[near.doing]}
        </p>
      )}
      {answered && !riding && (
        <p
          className={`inline-flex min-h-12 items-center border bg-ink/75 px-5 text-sm text-paper ${call.ready && destination ? "border-signal" : "border-line-strong"}`}
          data-testid="lift-says"
          data-cabin={call.cabin}
          data-ready={call.ready}
        >
          {(call.ready ? lobby.lift.enter : lobby.lift.wait)[sideOf(call.cabin)]}
        </p>
      )}
      {label && target && !open && !within && !riding && !taken && !(answered && target.kind === "call") && (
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
      {target?.kind === "call" && !open && !riding && <OtherFloor target={target} touch={touch} label={destination ? lobby.lift.change : lobby.lift.choose} />}
    </div>
  );
}
