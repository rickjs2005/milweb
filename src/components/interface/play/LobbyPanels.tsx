"use client";

import { useEffect, useId, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { firstName, RECEPTIONIST } from "@/data/characters";
import { OFFICE } from "@/data/portfolio";
import { SOCIAL } from "@/data/social";
import { playerLink } from "@/game/player/link";
import { REFLECTIONS, type ReflectionId } from "@/game/world/lobby/sentences";
import { modelLink, receptionLink } from "@/game/world/lobby/link";
import { POST, sideOf, type Origin } from "@/game/world/lobby/plan";
import { FLOORS, levelNumber, type FloorId } from "@/game/world/places";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { LIGHT_PATH, rememberExperience } from "@/lib/experience-mode";
import { useInteraction } from "@/store/interaction";
import { GROUP_IDS, GROUPS, LEADS, ROOTS, useLobby, type LineId } from "@/store/lobby";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";
import { PanelShell } from "./PanelShell";

/*
 * The reception, as it is read and answered (23 Dec 2026, Rick's brief "Recepção 01"; 24 Dec 2026, "Fachada e térreo" and
 * "Stephany Bernardi"): the floors, the same list at the miniature and with her; what she says, one idea at a time, and
 * the answers to it; the way that is lit, in words; and the four sentences kept by the waiting area. Everything here only
 * ever writes to store/lobby.ts: the scene shows it (the miniature, the line in the floor, the plate), and nobody is moved.
 */

const two = (value: number) => String(value).padStart(2, "0");
/** A floor as it is named everywhere: its number and its name. */
export function useStops(): (floor: FloorId) => string {
  const { floors } = useDictionary();
  return (floor) => `${two(levelNumber(floor))} · ${floors[floor].name}`;
}

/** Where the visitor is: the line in the floor lights from there. */
const here = () => ({ x: playerLink.position.x, z: playerLink.position.z });

/** The keyboard's place is a plain pale ring: the fill is what is looked at, and the colour of the house what is decided on. */
const RING = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-paper";
const CHOICE = `group inline-flex min-h-12 w-full items-center gap-3 border px-4 py-2.5 text-left text-[0.9375rem] leading-snug text-paper transition-colors hover:border-signal ${RING}`;
const PLAIN = "border-line-strong bg-ink/40";
const FIRST = "border-signal bg-signal/10";
/** The ways out and the ways on, in words that can be read: not in the small capitals of a label. */
const QUIET = "hq-link inline-flex min-h-11 items-center text-sm underline decoration-line-strong underline-offset-4";

/** Whether she is at her desk: what she says on being left depends on it. */
const receptionistAtDesk = (): boolean => Math.hypot(receptionLink.x - POST.x, receptionLink.z - POST.z) < 1;

interface Answer {
  readonly id: string;
  readonly label: string;
  readonly act?: () => void;
  /** An address, opened in another tab: only ever from the visitor's own click. */
  readonly href?: string;
  /** An address of this site's that takes the place of this page (the version without 3D). */
  readonly leave?: string;
}

/* ------------------------------------------------------------------ the directory */

/** The number keys of the floors, in the order of their list. */
const NUMBERS: Readonly<Partial<Record<string, number>>> = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => [[`Digit${n}`, n - 1], [`Numpad${n}`, n - 1]]));
/** A key pressed for a field, with a modifier, or while the menu is open over the panel, is not for the panel. */
const ofThePanel = (event: KeyboardEvent): boolean => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || useInteraction.getState().menu) return false;
  const field = event.target as HTMLElement | null;
  return !(field && (field.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)));
};

/**
 * A mouse that has pointed at something: it moved. One left lying where a list opens, or under which the list is scrolled by a
 * key, is told by the browser to have come in, and has said nothing; nor has the finger whose tap opened the list.
 */
const points = (event: ReactPointerEvent): boolean => event.pointerType === "mouse" && (event.movementX !== 0 || event.movementY !== 0);

/**
 * The floors that can be visited. To point at one, tap it, put the keyboard on it or press its number is to look at it: its
 * tray comes out of the miniature and its sentence is read, and nothing is decided. Deciding is a button of its own, in the
 * row that is looked at (on a phone, under the list, always in reach). Three things that never pass for one another:
 * where the keyboard is, a pale ring; what is looked at, a fill; and the destination, which is written.
 *
 * The last thing done on purpose is the one that counts: with the keyboard on 01 and the pointer on 04, the name, the tray
 * and the button are those of 04; the arrows go on from there; Enter on 01 brings all three back to 01.
 */
export function Directory({ from, onChosen }: { from: Origin; onChosen: (floor: FloorId) => void }) {
  const { floors, lobby } = useDictionary();
  const stop = useStops();
  const preview = useLobby((state) => state.preview);
  const destination = useLobby((state) => state.destination);
  const last = useLobby((state) => state.last);
  const lost = useLobby((state) => state.lost);
  const { look, confirm } = useLobby.getState();
  const list = useRef<HTMLUListElement>(null);
  /** What was looked at by a click, a tap or a key: what a pointer passing over the list gives way to when it leaves. */
  const kept = useRef<FloorId | null>(null);
  // Where it opens: on the last floor decided on, or on the first there is.
  const [opens] = useState<FloorId>(() => destination ?? last ?? FLOORS[0]!.id);
  const shown = preview ?? destination;
  const at = preview ?? destination ?? opens;

  const keep = (floor: FloorId) => {
    kept.current = floor;
    look(floor);
  };
  const decide = (floor: FloorId) => {
    confirm(floor, from, from === "model" ? null : here());
    onChosen(floor);
  };

  // A preview is this directory's: it goes with it.
  useEffect(() => () => useLobby.getState().look(null), []);

  useEffect(() => {
    const go = (floor: FloorId) => {
      kept.current = floor;
      useLobby.getState().look(floor);
      list.current?.querySelector<HTMLElement>(`[data-floor="${floor}"]`)?.focus({ preventScroll: false });
    };
    const onKey = (event: KeyboardEvent) => {
      const numbered = NUMBERS[event.code];
      if (numbered !== undefined && ofThePanel(event) && FLOORS[numbered]) {
        event.preventDefault();
        go(FLOORS[numbered]!.id);
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") return;
      if (event.ctrlKey || event.metaKey || event.altKey || useInteraction.getState().menu) return;
      event.preventDefault();
      const { preview: looked, destination: decided } = useLobby.getState();
      const now = FLOORS.findIndex((floor) => floor.id === (looked ?? decided));
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = event.key === "Home" ? 0 : event.key === "End" ? FLOORS.length - 1 : now < 0 ? FLOORS.findIndex((floor) => floor.id === opens) : (now + step + FLOORS.length) % FLOORS.length;
      go(FLOORS[next]!.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [opens]);

  return (
    <div data-testid="lobby-directory" data-preview={preview ?? ""} data-destination={destination ?? ""}>
      <ul
        ref={list}
        className="border-y border-line"
        role="radiogroup"
        aria-label={lobby.directory.title}
        onPointerLeave={(event) => event.pointerType === "mouse" && look(kept.current)}
      >
        {FLOORS.map((floor) => {
          const chosen = destination === floor.id;
          const on = shown === floor.id;
          const looked = preview === floor.id;
          return (
            <li
              key={floor.id}
              className={`relative flex items-stretch border-b border-line transition-colors last:border-b-0 ${on ? "bg-paper/10" : ""}`}
              onPointerMove={(event) => points(event) && look(floor.id)}
              data-on={on}
              data-chosen={chosen}
            >
              <button
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={floor.id === at ? 0 : -1}
                className={`flex min-h-12 w-full min-w-0 flex-1 items-baseline gap-3 px-3 py-1.5 text-left sm:min-h-14 sm:py-2 [@media(max-height:500px)]:min-h-11 [@media(max-height:500px)]:py-1 ${RING}`}
                onFocus={(event) => event.currentTarget.matches(":focus-visible") && keep(floor.id)}
                onClick={(event) => {
                  // A second Enter on the same row goes on to its button; it never decides by itself.
                  if (event.detail === 0 && looked) event.currentTarget.parentElement?.querySelector<HTMLElement>("[data-trace]")?.focus({ preventScroll: true });
                  else keep(floor.id);
                }}
                data-floor={floor.id}
                data-autofocus={floor.id === opens ? "" : undefined}
                data-testid={`floor-${floor.id}`}
              >
                <span className={`w-6 shrink-0 font-mono text-sm tabular-nums ${chosen ? "text-signal" : on ? "text-paper" : "text-ash"}`} aria-hidden="true">
                  {two(floor.level)}
                </span>
                {/* The room of the button beside it is kept in every row: pointed at, none of them grows or moves the next. */}
                <span className="min-w-0 flex-1 sm:pr-[8.75rem]">
                  <span className="flex flex-wrap items-baseline gap-x-2.5 text-[0.9375rem] font-semibold leading-tight text-paper">
                    {floors[floor.id].name}
                    {(chosen || looked) && (
                      <span className={`text-xs font-normal ${chosen ? "text-signal" : "text-ash"}`} data-testid={chosen ? "floor-destination" : "floor-preview"}>
                        {chosen ? lobby.directory.destination : lobby.directory.preview}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-[0.8125rem] leading-snug text-ash [@media(max-height:500px)]:mt-0.5">{lobby.floors[floor.id]}</span>
                  {lost === floor.id && <span className="mt-1 block text-xs text-danger">{lobby.directory.lost}</span>}
                </span>
              </button>
              {looked && !chosen && (
                <button
                  type="button"
                  className={`absolute right-2 top-1/2 hidden min-h-11 -translate-y-1/2 items-center border border-signal bg-signal/15 px-3 text-sm font-semibold text-paper transition-colors hover:bg-signal hover:text-ink sm:inline-flex ${RING}`}
                  onClick={() => decide(floor.id)}
                  aria-label={`${lobby.directory.trace}: ${stop(floor.id)}`}
                  data-trace=""
                  data-testid="floor-trace"
                >
                  {lobby.directory.trace}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {/* On a phone the way to decide is not inside the list: it stays in reach however far that is scrolled. */}
      <div className="sticky -bottom-[calc(1rem+env(safe-area-inset-bottom))] -mx-1 mt-2 bg-coal px-1 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-1 sm:hidden" data-testid="floor-foot">
        {preview && preview !== destination ? (
          <button type="button" className={`flex min-h-12 w-full items-center justify-between gap-4 border border-signal bg-signal/15 px-4 text-left text-[0.9375rem] font-semibold text-paper ${RING}`} onClick={() => decide(preview)} data-testid="floor-trace-foot">
            <span>{lobby.directory.trace}</span>
            <span className="text-sm font-normal text-ash">{stop(preview)}</span>
          </button>
        ) : (
          <p className="flex min-h-12 items-center text-sm text-ash">{destination ? lobby.way(stop(destination)) : lobby.directory.hint}</p>
        )}
      </div>
      <span className="sr-only" aria-live="polite">
        {preview ? `${stop(preview)}. ${lobby.floors[preview]}` : ""}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ the miniature */

/**
 * The trays of the miniature and the keys on its pedestal, to be pointed at and tapped where they are in the picture: the same
 * as the rows of the list, which is where the keyboard and a reader find them. The scene says where each is (lobby/link.ts); this only follows it.
 */
function Trays() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const place = () => {
      frame = requestAnimationFrame(place);
      const { trays, keys, up } = modelLink;
      box.current?.childNodes.forEach((node, index) => {
        const tray = index < FLOORS.length ? trays[index] : keys[index - FLOORS.length];
        const element = node as HTMLElement;
        element.style.display = up && tray ? "block" : "none";
        if (up && tray && element.dataset.outline !== tray.outline) {
          element.dataset.outline = tray.outline;
          element.style.cssText = `display:block;left:${tray.x0}px;top:${tray.y0}px;width:${tray.x1 - tray.x0}px;height:${tray.y1 - tray.y0}px;clip-path:${tray.outline}`;
        }
      });
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div ref={box} className="pointer-events-none absolute inset-0 z-30" aria-hidden="true" data-testid="model-trays">
      {["tray", "key"].flatMap((kind) => FLOORS.map((floor) => ({ kind, floor }))).map(({ kind, floor }) => (
        <button
          key={`${kind}-${floor.id}`}
          type="button"
          tabIndex={-1}
          className="pointer-events-auto absolute"
          onPointerMove={(event) => points(event) && useLobby.getState().look(floor.id)}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => document.querySelector<HTMLElement>(`[data-testid="floor-${floor.id}"]`)?.click()}
          data-testid={`${kind}-${floor.id}`}
        />
      ))}
    </div>
  );
}

/** A finger that taps twice to open something has said nothing to it: its second tap, this soon after, is nobody's (milliseconds). */
const SECOND_TAP = 320;

/** For whatever a tap opens: a press counts when it began there. (A key's click, and one asked for by the page, always do.) */
function useOwnPresses() {
  const opened = useRef(0);
  const begun = useRef(false);
  useEffect(() => {
    opened.current = performance.now();
  }, []);
  return {
    onPointerDownCapture: (event: ReactPointerEvent) => {
      begun.current = event.pointerType !== "touch" || performance.now() - opened.current > SECOND_TAP;
    },
    onClickCapture: (event: ReactMouseEvent) => {
      if (event.detail === 0 || begun.current) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

/** A press on the miniature that misses a tray by a hair is not a goodbye to it. */
const ENDS_NOTHING = () => {};

/** At the miniature: its floors beside it, the building open in the picture. Nobody has to be spoken to. */
export function ModelPanel() {
  const { lobby } = useDictionary();
  const close = useInteraction((state) => state.close);
  const destination = useLobby((state) => state.destination);
  const presses = useOwnPresses();
  return (
    <>
      <PanelShell label={lobby.signs.idle} title={lobby.directory.title} testId="model-panel" layout="aside" bare scene onScene={ENDS_NOTHING}>
        <p className="pr-12 text-[0.9375rem]" aria-hidden="true">
          <span className="hidden text-ash sm:block">{lobby.signs.idle}</span>
          <span className="block font-display text-lg font-semibold tracking-tight text-paper sm:mt-0.5 sm:text-xl">{lobby.directory.title}</span>
        </p>
        <div {...presses}>
          <div className="mt-2 sm:mt-5 [@media(max-height:500px)]:mt-2">
            <Directory from="model" onChosen={close} />
          </div>
          {destination && (
            <button type="button" className={`${QUIET} mt-1 sm:mt-3`} onClick={() => useLobby.getState().cancel()} data-testid="model-cancel">
              {lobby.directory.cancel}
            </button>
          )}
        </div>
      </PanelShell>
      <Trays />
    </>
  );
}

/* ------------------------------------------------------------------ Stephany */

/**
 * Talking to her: who she is, what she says, and what can be answered. The words are the dictionary's and what each
 * leads to is here; no answer is read out, sent or guessed. Rick's channels are links, opened by whoever wants one.
 */
export function ReceptionPanel() {
  const { lobby, light, floors, contact } = useDictionary();
  const locale = useLocale();
  const line = useLobby((state) => state.line);
  const turn = useLobby((state) => state.turn);
  const destination = useLobby((state) => state.destination);
  const cabin = useLobby((state) => state.call?.cabin);
  const visitor = useSettings((state) => state.visitorName).trim();
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const close = useInteraction((state) => state.close);
  const requestTravel = useWorld((state) => state.requestTravel);
  const body = useRef<HTMLDivElement>(null);
  const { say, back, confirm, cancel, leaveAlone, accompany, tell } = useLobby.getState();
  const { answers } = lobby;
  // The press that opened this is not an answer to it: a click counts when it began here, and a key when it is not held down.
  const presses = useOwnPresses();

  // A new sentence, and the first of its answers has the focus (the panel's own opening sees to the first).
  const began = useRef(turn);
  useEffect(() => {
    if (began.current === turn) return;
    began.current = turn;
    const next = body.current?.querySelector<HTMLElement>("[data-autofocus]") ?? body.current?.querySelector<HTMLElement>("button, a[href]");
    next?.focus({ preventScroll: true });
    body.current?.closest('[role="dialog"]')?.scrollTo({ top: 0 });
  }, [turn]);

  // The number beside an answer is its key, whatever is being asked; in the list of the floors the numbers are the floors'.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const index = NUMBERS[event.code];
      if (index === undefined || !ofThePanel(event)) return;
      const answer = body.current?.querySelector<HTMLElement>(`[data-answer="${index}"]`);
      if (!answer) return;
      event.preventDefault();
      answer.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const root = ROOTS.includes(line);
  const first = firstName(RECEPTIONIST.name);

  /** Goes there now, as the menu does, with no walk. */
  const open = (floor: FloorId): Answer => ({
    id: "open",
    label: answers.open(floors[floor].name),
    act: () => {
      close();
      requestTravel(floor, 0);
    },
  });
  /** Lights the way there, and gives the visitor back to themselves: there is nothing more to confirm. */
  const trace = (floor: FloorId, label = answers.trace): Answer => ({
    id: "trace",
    label,
    act: () => {
      confirm(floor, "guide", here());
      close();
      tell("follow");
    },
  });
  // The message says where it comes from, and not who writes: the name they gave stays in this browser.
  const whatsapp: Answer = { id: "whatsapp", label: "WhatsApp", href: `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(contact.message(""))}` };
  const email: Answer = { id: "email", label: answers.email, href: `mailto:${OFFICE.email}` };
  const background: Answer = { id: "background", label: answers.background, href: OFFICE.linkedin };
  const works: Answer = { id: "works", label: answers.works, act: () => say("works") };
  const tour: Answer = { id: "tour", label: answers.tour, act: () => say("tour") };
  const talk: Answer = { id: "contact", label: answers.contact, act: () => say("contacts") };
  const choose: Answer = { id: "floor", label: answers.floor, act: () => say("floors") };
  const alone: Answer = {
    id: "alone",
    label: answers.alone,
    act: () => {
      leaveAlone(!receptionistAtDesk());
      close();
    },
  };
  /** Points at something of the room, and lets go. */
  const show = (id: "door" | "book", label: string): Answer => ({
    id,
    label,
    act: () => {
      close();
      tell(id);
    },
  });

  const lead = LEADS[line];
  const byLine: Readonly<Partial<Record<LineId, readonly Answer[]>>> = {
    open: [works, tour, talk],
    called: [works, tour, talk],
    again: [choose, talk, tour],
    returned: [choose, tour, talk],
    unavailable: [choose, talk],
    marked: [{ id: "follow", label: answers.follow, act: close }, { ...choose, label: answers.change }, talk],
    ready: [{ id: "follow", label: answers.goOn, act: close }, { ...choose, label: destination ? answers.change : answers.floor }, talk],
    works: [open("projects"), trace("projects", answers.show)],
    tour: [
      {
        id: "walk",
        label: answers.walk,
        act: () => {
          accompany();
          close();
        },
      },
      choose,
      alone,
    ],
    recommend: [
      { id: "projects", label: floors.projects.name, act: () => say("works") },
      { id: "sketches", label: floors.sketches.name, act: () => say("artistic") },
    ],
    does: [works, talk],
    process: [{ id: "process", label: answers.process, href: `${LIGHT_PATH[locale]}#${light.anchors.process}` }, talk],
    redo: [whatsapp, email],
    quote: [whatsapp, email, works],
    recruiting: [background, works, { id: "about", label: answers.about, href: `${LIGHT_PATH[locale]}#${light.anchors.about}` }],
    hurry: [open("projects"), background, whatsapp],
    book: [show("book", answers.corner)],
    exit: [show("door", answers.door), { id: "light", label: answers.light, leave: LIGHT_PATH[locale] }],
    nature: [talk, { id: "again", label: answers.goOn, act: () => say("again") }],
    ...(lead && line !== "works" ? { [line]: [open(lead), trace(lead)] } : {}),
  };
  const offered = byLine[line] ?? [];
  /** What is one step further from where a conversation begins: read, and not three more buttons. */
  const further: readonly Answer[] = root
    ? [{ id: "more", label: answers.more, act: () => say("more") }, ...(offered.some(({ id }) => id === "floor") ? [] : [choose]), alone]
    : [];

  return (
    <PanelShell label={lobby.kind} title={RECEPTIONIST.name} testId="reception-panel" layout="guide" wide={line === "more"} bare scene>
      <div
        ref={body}
        data-line={line}
        data-turn={turn}
        data-testid="reception-body"
        {...presses}
        onKeyDownCapture={(event) => {
          if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
        }}
      >
        <p className="pr-12 text-sm text-ash" data-testid="reception-who">
          <span className="font-semibold text-paper">{RECEPTIONIST.name}</span> · {lobby.kind}
        </p>
        <p className="mt-2 text-pretty pr-8 font-display text-lg font-semibold leading-snug tracking-tight text-paper [overflow-wrap:anywhere] sm:text-xl [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:sm:text-lg" aria-live="polite" data-testid="reception-says">
          {line === "open" ? lobby.open(first, visitor) : line === "marked" ? lobby.marked(destination ? lobby.to[destination] : "") : line === "ready" ? lobby.ready[sideOf(cabin ?? 0)] : lobby.lines[line]}
        </p>

        {offered.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-2 [@media(max-height:500px)]:mt-2.5 [@media(max-height:500px)]:gap-1.5" data-testid="reception-answers">
            {offered.map(({ id, label, act, href, leave }, index) => {
              const shared = {
                className: `${CHOICE} ${index === 0 ? FIRST : PLAIN} [@media(max-height:500px)]:!min-h-11 [@media(max-height:500px)]:!py-1.5`,
                "data-autofocus": index === 0 ? "" : undefined,
                "data-answer": index,
                "data-testid": `say-${id}`,
              };
              const inside = (
                <>
                  {!touch && (
                    <kbd className="w-6 shrink-0 border border-line-strong py-0.5 text-center font-mono text-xs text-ash" aria-hidden="true">
                      {index + 1}
                    </kbd>
                  )}
                  <span className="flex-1">
                    {label}
                    {(href || leave) && <span aria-hidden="true"> {href ? "↗" : "→"}</span>}
                  </span>
                </>
              );
              return href ? (
                <a key={id} href={href} {...(href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noopener noreferrer" })} {...shared}>
                  {inside}
                </a>
              ) : leave ? (
                <a key={id} href={leave} onClick={() => rememberExperience("light")} {...shared}>
                  {inside}
                </a>
              ) : (
                <button key={id} type="button" onClick={act} {...shared}>
                  {inside}
                </button>
              );
            })}
          </div>
        )}

        {line === "more" && <Requests />}
        {line === "floors" && (
          <div className="mt-4">
            <Directory
              from="guide"
              onChosen={() => {
                close();
                tell("follow");
              }}
            />
          </div>
        )}
        {line === "contacts" && <Channels whatsapp={whatsapp.href!} />}

        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-0">
          {!root && (
            <button type="button" className={QUIET} onClick={back} data-testid="say-back">
              ← {answers.back}
            </button>
          )}
          {further.map(({ id, label, act }) => (
            <button key={id} type="button" className={QUIET} onClick={act} data-testid={`say-${id}`}>
              {label}
            </button>
          ))}
          {(line === "marked" || line === "floors") && destination && (
            <button
              type="button"
              className={QUIET}
              onClick={() => {
                cancel();
                if (line === "marked") say("again");
              }}
              data-testid="say-cancel"
            >
              {lobby.directory.cancel}
            </button>
          )}
        </div>
      </div>
    </PanelShell>
  );
}

/** Everything a visitor may be after, in three short groups: each opens the same answer wherever else it is offered. */
function Requests() {
  const { lobby } = useDictionary();
  return (
    <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-[0.9fr_1.15fr_1fr]" data-testid="reception-requests">
      {GROUP_IDS.map((group, index) => (
        <section key={group} aria-labelledby={`hq-ask-${group}`}>
          <h3 id={`hq-ask-${group}`} className="text-sm text-ash">
            {lobby.groups[group]}
          </h3>
          <ul className="mt-1 border-t border-line">
            {GROUPS[group].map((id, place) => (
              <li key={id} className="border-b border-line">
                <button
                  type="button"
                  className={`flex min-h-11 w-full items-center px-2 py-2 text-left text-[0.9375rem] leading-snug text-paper transition-colors hover:bg-paper/10 sm:text-sm ${RING}`}
                  onClick={() => useLobby.getState().say(id)}
                  data-autofocus={index === 0 && place === 0 ? "" : undefined}
                  data-testid={`ask-${id}`}
                >
                  {lobby.requests[id]}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The ways to talk to Rick: the ones the building already publishes, each opened by whoever chooses it. */
function Channels({ whatsapp }: { whatsapp: string }) {
  const { contact, social, reception } = useDictionary();
  const out = { target: "_blank", rel: "noopener noreferrer" } as const;
  return (
    <div className="mt-4" data-testid="reception-channels">
      <h3 className="sr-only">{reception.channels}</h3>
      <div className="grid gap-2">
        <a href={whatsapp} {...out} className={`${CHOICE} ${FIRST}`} data-autofocus="" data-answer={0} data-testid="reception-whatsapp">
          <span className="flex-1">
            {contact.whatsapp} <span aria-hidden="true">↗</span>
          </span>
        </a>
        <a href={`mailto:${OFFICE.email}`} className={`${CHOICE} ${PLAIN}`} data-answer={1} data-testid="reception-email">
          <span className="min-w-0 flex-1">
            {contact.email}
            <span className="block text-sm text-ash [overflow-wrap:anywhere]">{OFFICE.email}</span>
          </span>
        </a>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-5">
        <a href={OFFICE.linkedin} {...out} className={QUIET} data-testid="reception-linkedin">
          {contact.linkedin} ↗
        </a>
        {SOCIAL.instagram && (
          <a href={SOCIAL.instagram} {...out} className={QUIET} data-testid="reception-instagram">
            {social.networks.instagram.name} ↗
          </a>
        )}
        <a href={OFFICE.github} {...out} className={QUIET} data-testid="reception-github">
          {contact.github} ↗
        </a>
      </div>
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
          <footer className="hq-label mt-5 leading-relaxed text-signal">
            <cite className="not-italic" id={titleId}>
              {words.author} · {words.source}
            </cite>
          </footer>
        </blockquote>
        <p className="mt-7 text-sm leading-relaxed text-ash">{words.note}</p>
        {words.original && (
          <p className="mt-4 text-sm italic leading-relaxed text-ash" lang="en">
            “{words.original}”
          </p>
        )}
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
 * What is decided on, for as long as it is, and the way out of it. Where to go is what the line in the floor says, and which
 * lift, the plate and the foot of the screen: this only names it.
 */
export function WayNote() {
  const { lobby } = useDictionary();
  const stop = useStops();
  const destination = useLobby((state) => state.destination);
  const call = useLobby((state) => state.call);
  if (!destination) return null;
  return (
    <div
      className="pointer-events-auto mt-4 flex w-fit max-w-[min(26rem,72vw)] items-stretch border border-line-strong border-l-signal bg-ink/90"
      data-testid="lobby-way"
      data-destination={destination}
      data-cabin={call?.cabin ?? ""}
    >
      <p className="flex items-center px-3 py-2 text-sm leading-snug text-paper" aria-live="polite">
        {lobby.way(stop(destination))}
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

/** While she walks with the visitor to the miniature: that she does, and the way to go on without her. */
export function TogetherNote() {
  const { lobby } = useDictionary();
  const walking = useLobby((state) => state.escort && !state.arrived);
  if (!walking) return null;
  return (
    <div className="pointer-events-auto mt-4 flex w-fit max-w-[min(28rem,80vw)] flex-wrap items-center gap-x-3 border border-line-strong bg-ink/90 pl-3" data-testid="lobby-together">
      <p className="py-2 text-sm leading-snug text-paper">{lobby.together(firstName(RECEPTIONIST.name))}</p>
      <button type="button" className={`${QUIET} px-3`} onClick={() => useLobby.getState().dismiss()} data-testid="lobby-together-stop">
        {lobby.answers.stop}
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
