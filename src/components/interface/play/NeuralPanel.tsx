"use client";

import { useEffect, useId, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent } from "react";
import { BRAIN_MODEL } from "@/data/models";
import { corePieces, coreTechnologies, madeWith, type CorePiece } from "@/game/world/floors/lab/neural/catalog";
import { hand as onCore, handled, neuralLink, resetHand } from "@/game/world/floors/lab/neural/link";
import { neuralCover } from "@/game/world/floors/lab/neural/neuralView";
import { FORMS, HAND, isForm, marked, type FormId } from "@/game/world/floors/lab/neural/plan";
import { levelNumber, PLACES, type PlaceId } from "@/game/world/places";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { useNeural } from "@/store/neural";
import { useWorld } from "@/store/world";
import { ModelCredit } from "../ModelCredit";
import { PanelShell } from "./PanelShell";

const two = (value: number) => String(value).padStart(2, "0");
/** Narrower than this, or no taller than that, what is said of the core is a sheet along the foot of the screen (the interface's own breakpoint). */
const NARROW = 860;
/** The stops of the lifts, top floor first, as everywhere they are listed. */
const STOPS: readonly PlaceId[] = [...PLACES].reverse();

const Arrow = ({ back = false }: { back?: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d={back ? "M15 4 7 12l8 8" : "m9 4 8 8-8 8"} />
  </svg>
);

/**
 * The form the core is in, between two arrows: the line under it on a wide screen, over the sheet on a
 * phone. The exercise carries it too when it was gone to from the core, so that the black hole is one
 * of the six and not a way out of them.
 */
export function FormLine() {
  const words = useDictionary().neural;
  const form = useNeural((state) => state.form);
  const step = useNeural((state) => state.step);
  return (
    <div className="nc-line" role="group" aria-label={words.choose} data-testid="neural-line" data-form={form} data-still="">
      <button type="button" className="nc-arrow" onClick={() => step(-1)} aria-label={words.previous} data-testid="neural-previous">
        <Arrow back />
      </button>
      <span className="nc-name" data-testid="neural-form">
        {words.forms[form].name}
      </span>
      <button type="button" className="nc-arrow" onClick={() => step(1)} aria-label={words.next} data-testid="neural-next">
        <Arrow />
      </button>
    </div>
  );
}

/** The arrows of the keyboard go through the forms, unless what has the focus uses them itself. */
export function useFormKeys(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [data-arrows]")) return;
      event.preventDefault();
      useNeural.getState().step(event.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);
}

/**
 * The Neural Core, looked into (game/world/floors/lab/neural): the camera has come over the command
 * post, square to it. The scene is what is shown; this is laid round it. A hand turns the core by
 * dragging it, brings it nearer with the wheel or two fingers, and picks a project by its light — six
 * targets of their own, laid on the lights as each picture is drawn, never the cloud itself. Under
 * it, one line: the form between its arrows, the six by name, the projects as a list for whoever
 * would rather not aim, and the exercise that makes a black hole of it.
 *
 * Escape goes back one thing at a time — a list, a sheet, what is picked — and only then out of the
 * core, to the hall as it was left. Nothing opens by itself, and nothing here is asked of a server.
 */
export function NeuralPanel() {
  const { neural: words, showcase } = useDictionary();
  const locale = useLocale();
  const close = useInteraction((state) => state.close);
  const form = useNeural((state) => state.form);
  const picked = useNeural((state) => state.picked);
  const layer = useNeural((state) => state.layer);
  const pick = useNeural((state) => state.pick);
  const show = useNeural((state) => state.show);
  const choose = useNeural((state) => state.choose);
  const pieces = useMemo(() => corePieces(locale, showcase), [locale, showcase]);
  const lit = form !== "hole" && marked(form);

  const root = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const marks = useRef<(HTMLButtonElement | null)[]>([]);
  const chooser = useRef<HTMLButtonElement>(null);
  const lister = useRef<HTMLButtonElement>(null);
  const [narrow, setNarrow] = useState(false);
  /** Whether the hand has moved it from how it stands; and whether it has ever been used here: what can be done is said until then. */
  const [turned, setTurned] = useState(() => handled());
  const [told, setTold] = useState(() => neuralLink.used || picked !== null);
  const learnt = () => {
    onCore.learnt();
    setTold(true);
  };
  const hintId = useId();
  useFormKeys(true);

  // Where the lights are, as each picture is drawn: the targets go with them, with no frame of their own.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let width = element.clientWidth;
    let height = element.clientHeight;
    const measure = () => {
      width = element.clientWidth;
      height = element.clientHeight;
      const low = width < NARROW || height < 500;
      setNarrow(low);
      // What is covered of the picture, for the camera (neural/neuralView.ts): a sheet at its foot, or a card at its side.
      const sheet = foot.current?.getBoundingClientRect();
      const card = element.querySelector<HTMLElement>(".nc-card")?.getBoundingClientRect();
      const across = width > height * 1.35 && height < 500;
      neuralCover.foot = low && !across && sheet && height > 0 ? Math.min(0.6, sheet.height / height) : 0;
      neuralCover.side = (!low || across) && card && width > 0 ? Math.min(0.5, (width - card.left) / width) : 0;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (foot.current) observer.observe(foot.current);
    const watcher = new MutationObserver(measure);
    if (foot.current) watcher.observe(foot.current, { childList: true, subtree: true });
    // Written only when it has moved by a tenth of a pixel: standing still, it costs the page nothing.
    const laid = Array.from({ length: marks.current.length }, () => ({ mark: null as HTMLButtonElement | null, x: NaN, y: NaN, over: NaN }));
    neuralLink.onPicture = (seen) => {
      for (let i = 0; i < seen.length; i += 1) {
        const mark = marks.current[i] ?? null;
        const place = seen[i]!;
        const was = (laid[i] ??= { mark: null, x: NaN, y: NaN, over: NaN });
        if (!mark) continue;
        const [x, y] = [Math.round(place.x * width * 10) / 10, Math.round(place.y * height * 10) / 10];
        // The nearer goes over the further, where two fall together.
        const over = Math.max(1, 1000 - Math.round(place.depth * 20));
        const same = was.mark === mark;
        if (!same || was.x !== x || was.y !== y) mark.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
        if (!same || was.over !== over) mark.style.zIndex = String(over);
        was.mark = mark;
        was.x = x;
        was.y = y;
        was.over = over;
        const there = place.shown > 0.35 ? "1" : "0";
        if (mark.dataset.shown !== there) mark.dataset.shown = there;
      }
    };
    return () => {
      observer.disconnect();
      watcher.disconnect();
      neuralLink.onPicture = null;
      neuralCover.foot = 0;
      neuralCover.side = 0;
    };
  }, []);

  /* ---------------------------------------------------------------- the hand */

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const hand = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const pinch = useRef<{ far: number; zoom: number } | null>(null);
  /** The click that ends a drag is not a click. */
  const dragged = useRef(false);

  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest("[data-still]") || (event.pointerType === "mouse" && event.button !== 0)) return;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    dragged.current = false;
    if (fingers.current.size === 2) {
      pinch.current = { far: Math.max(1, spread()), zoom: neuralLink.zoom };
      hand.current = null;
      dragged.current = true;
    } else if (fingers.current.size === 1) hand.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  };
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!fingers.current.has(event.pointerId)) return;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch.current && fingers.current.size >= 2) {
      onCore.bring((pinch.current.zoom * spread()) / pinch.current.far);
      return;
    }
    const held = hand.current;
    if (!held || held.id !== event.pointerId) return;
    const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
    if (!held.moved) {
      // Less than a slip of the finger is a tap yet.
      if (Math.hypot(dx, dy) < HAND.slip) return;
      held.moved = true;
      dragged.current = true;
      root.current?.setPointerCapture(event.pointerId);
      root.current?.setAttribute("data-held", "1");
    }
    held.x = event.clientX;
    held.y = event.clientY;
    onCore.turn(dx, dy);
  };
  const onUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const held = hand.current;
    fingers.current.delete(event.pointerId);
    if (fingers.current.size < 2) pinch.current = null;
    root.current?.removeAttribute("data-held");
    if (held?.id === event.pointerId) hand.current = null;
    if (dragged.current) {
      setTurned(handled());
      learnt();
      return;
    }
    // A tap on nothing puts away what is open.
    if (event.type === "pointerup" && held && !(event.target as Element).closest("button")) {
      const state = useNeural.getState();
      if (state.layer || state.picked) state.back();
    }
  };
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (event.ctrlKey || (event.target as Element).closest("[data-still]")) return;
    onCore.nearer(Math.exp(-event.deltaY * 0.0011));
    setTurned(handled());
  };
  const straighten = () => {
    resetHand();
    setTurned(false);
    root.current?.querySelector<HTMLElement>('[data-testid="neural-next"]')?.focus({ preventScroll: true });
  };

  /** A light on the far side is brought round to the visitor: by the least turn that shows it. */
  const face = (index: number) => {
    const yaw = neuralLink.turnFor?.(index) ?? null;
    if (yaw === null) return;
    onCore.face(yaw);
    setTurned(handled());
  };
  const select = (piece: CorePiece, index: number) => {
    learnt();
    pick(piece.id);
    face(index);
  };

  /** What a list was opened from has the focus again when it goes. */
  const was = useRef(layer);
  useEffect(() => {
    const from = was.current;
    was.current = layer;
    if (from === layer) return;
    if (layer) root.current?.querySelector<HTMLElement>('[data-testid="neural-layer"] [aria-pressed="true"], [data-testid="neural-layer"] button')?.focus({ preventScroll: true });
    else if (from && (!document.activeElement || document.activeElement === document.body)) (from === "forms" ? chooser : lister).current?.focus({ preventScroll: true });
  }, [layer]);

  const words04 = words.forms[form];
  return (
    <PanelShell
      label={words.place}
      title={words.title}
      testId="neural-panel"
      layout="surface"
      scene
      onEscape={() => useNeural.getState().back()}
    >
      <div
        ref={root}
        className="nc"
        // The first focus is the picture itself: nothing of it is lit before a key asks where one is.
        tabIndex={-1}
        data-autofocus=""
        data-form={form}
        data-layer={layer ?? ""}
        data-picked={picked ?? ""}
        data-narrow={narrow}
        data-testid="neural-surface"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
      >
        <p className="sr-only" role="status" data-testid="neural-alt">
          {words04.name}. {words04.alt}
        </p>
        <button type="button" className="nc-exit" onClick={close} aria-label={words.close} data-testid="neural-close" data-still="">
          <kbd aria-hidden="true">Esc</kbd>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M5 5l14 14M19 5 5 19" />
          </svg>
        </button>

        {/* The six lights: a target of its own on each, as large as a finger. */}
        <div role="group" aria-label={words.lights} aria-describedby={hintId} hidden={!lit} data-testid="neural-marks">
          {lit &&
            pieces.map((piece, index) => (
              <button
                key={piece.id}
                ref={(element) => {
                  marks.current[index] = element;
                }}
                type="button"
                className="nc-mark"
                data-shown="0"
                aria-pressed={picked === piece.id}
                aria-label={words.light(two(index + 1), nameOf(piece))}
                onClick={() => {
                  if (!dragged.current) select(piece, index);
                }}
                onFocus={() => face(index)}
                data-testid={`neural-mark-${piece.id}`}
              >
                <span className="nc-mark-name">
                  <b>{two(index + 1)}</b> {piece.title}
                </span>
              </button>
            ))}
        </div>

        <div ref={foot} className="nc-foot" data-still="">
          <p id={hintId} className={told || layer || (narrow && picked) ? "sr-only" : "nc-hint"}>
            {lit ? words.hint : words.turn}
          </p>
          <FormLine />
          <div className="nc-tools">
            <button ref={chooser} type="button" className="nc-tool" aria-expanded={layer === "forms"} onClick={() => show("forms")} data-testid="neural-forms">
              {words.choose}
            </button>
            <button ref={lister} type="button" className="nc-tool" aria-expanded={layer === "projects"} onClick={() => show("projects")} data-testid="neural-list">
              {words.list}
            </button>
          </div>
          <div className="nc-more">
            <button type="button" className="nc-tool nc-python" onClick={() => choose("hole")} data-testid="neural-python">
              {words.python}
            </button>
            {turned && (
              <button type="button" className="nc-tool nc-turn" onClick={straighten} aria-label={words.reset} title={words.reset} data-testid="neural-reset">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5" />
                </svg>
              </button>
            )}
          </div>
          {layer === "forms" && <Forms />}
          {layer === "projects" && (
            <Layer title={words.list}>
              <ul className="nc-list">
                {pieces.map((piece, index) => (
                  <li key={piece.id}>
                    <button
                      type="button"
                      className="nc-row"
                      aria-pressed={picked === piece.id}
                      onClick={() => {
                        // A form with no lights of theirs gives way to the one at rest, where they are.
                        if (!lit) choose("brain");
                        select(piece, index);
                        requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[data-testid="neural-gallery"]')?.focus({ preventScroll: true }));
                      }}
                      data-testid={`neural-item-${piece.id}`}
                    >
                      <b>{two(index + 1)}</b>
                      <span>
                        {nameOf(piece)}
                        <small>{piece.line}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Layer>
          )}
          {!layer && <Card form={form} pieces={pieces} onPick={select} />}
        </div>
      </div>
    </PanelShell>
  );
}

const nameOf = (piece: CorePiece): string => (piece.subtitle ? `${piece.title}: ${piece.subtitle}` : piece.title);

/** What is open over the core: a list, with its name for a screen reader. */
function Layer({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="nc-card" aria-label={title} data-testid="neural-layer" data-arrows="">
      <p className="nc-over">{title}</p>
      {children}
    </section>
  );
}

/** The six forms by name: any of them, in any order. */
function Forms() {
  const words = useDictionary().neural;
  const form = useNeural((state) => state.form);
  const choose = useNeural((state) => state.choose);
  return (
    <Layer title={words.choose}>
      <ul className="nc-list">
        {FORMS.map((id) => (
          <li key={id}>
            <button type="button" className="nc-row" aria-pressed={id === form} onClick={() => choose(id)} data-testid={`neural-form-${id}`}>
              <span>
                {words.forms[id].name}
                <small>{words.forms[id].line}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <ModelCredit words={words.credit} model={BRAIN_MODEL} className="nc-credit" testId="neural-credit" />
    </Layer>
  );
}

/** What there is to say of the form the core is in: nothing, until something of it is asked about — except where the form itself is a list of things. */
function Card({ form, pieces, onPick }: { form: FormId; pieces: readonly CorePiece[]; onPick: (piece: CorePiece, index: number) => void }) {
  const picked = useNeural((state) => state.picked);
  const index = pieces.findIndex((piece) => piece.id === picked);
  const piece = pieces[index];
  if (!isForm(form)) return null;
  if (piece && form !== "house" && form !== "genesis") return <Project key={piece.id} piece={piece} index={index} total={pieces.length} form={form} />;
  if (form === "dna") return <Strands pieces={pieces} onPick={onPick} />;
  if (form === "house") return <Storeys />;
  if (form === "genesis") return <Concept />;
  return null;
}

/** A project, by its light: its number, its name, one sentence of it, and the way to its place in the gallery. */
function Project({ piece, index, total, form }: { piece: CorePiece; index: number; total: number; form: FormId }) {
  const words = useDictionary().neural;
  const pick = useNeural((state) => state.pick);
  const ask = useNeural((state) => state.ask);
  const toGallery = useNeural((state) => state.toGallery);
  return (
    <section className="nc-card" aria-live="polite" data-testid="neural-card" data-piece={piece.id}>
      <p className="nc-over">{words.position(two(index + 1), two(total))}</p>
      <h3 className="nc-title">{piece.title}</h3>
      {piece.subtitle && <p className="nc-subtitle">{piece.subtitle}</p>}
      <p className="nc-text">{piece.line}</p>
      {form === "dna" && (
        <>
          <p className="nc-small">{words.madeOf}</p>
          <ul className="nc-chips">
            {piece.technologies.map((technology) => (
              <li key={technology}>
                <button type="button" className="nc-chip" onClick={() => ask(technology)}>
                  {technology}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="nc-ways">
        <button type="button" className="nc-main" onClick={() => toGallery(piece.id)} data-testid="neural-gallery">
          {words.gallery}
          <span aria-hidden="true">→</span>
        </button>
        <button type="button" className="nc-quiet" onClick={() => pick(null)} data-testid="neural-unpick">
          {form === "dna" ? words.backTo.dna : form === "galaxy" ? words.backTo.galaxy : words.backTo.brain}
        </button>
      </div>
    </section>
  );
}

/** The helix with nothing picked: the technologies of the second strand, and what was made with the one asked about. */
function Strands({ pieces, onPick }: { pieces: readonly CorePiece[]; onPick: (piece: CorePiece, index: number) => void }) {
  const words = useDictionary().neural;
  const technology = useNeural((state) => state.technology);
  const ask = useNeural((state) => state.ask);
  const technologies = useMemo(() => coreTechnologies(pieces), [pieces]);
  if (technology) {
    return (
      <section className="nc-card" aria-live="polite" data-testid="neural-card" data-technology={technology}>
        <p className="nc-over">{words.madeWith(technology)}</p>
        <ul className="nc-list">
          {madeWith(pieces, technology).map((index) => {
            const piece = pieces[index]!;
            return (
              <li key={piece.id}>
                <button type="button" className="nc-row" onClick={() => onPick(piece, index)} data-testid={`neural-made-${piece.id}`}>
                  <b>{two(index + 1)}</b>
                  <span>{nameOf(piece)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="nc-ways">
          <button type="button" className="nc-quiet" onClick={() => ask(null)} data-testid="neural-clear">
            {words.clear}
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className="nc-card nc-card-short" data-testid="neural-card">
      <p className="nc-over">{words.technologies}</p>
      <ul className="nc-chips" data-testid="neural-technologies">
        {technologies.map((name) => (
          <li key={name}>
            <button type="button" className="nc-chip" onClick={() => ask(name)} data-technology={name}>
              {name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The headquarters: its floors, one of them lit; and the way there, by the lift that already takes anybody anywhere. */
function Storeys() {
  const { neural: words, floors, lift } = useDictionary();
  const storey = useNeural((state) => state.storey);
  const light = useNeural((state) => state.light);
  const place = useWorld((state) => state.place);
  const go = (stop: PlaceId) => {
    useInteraction.getState().close();
    useWorld.getState().requestTravel(stop, 0);
  };
  const name = (stop: PlaceId) => (stop === "ground" ? lift.ground : floors[stop].name);
  return (
    <section className="nc-card nc-card-short" data-testid="neural-card" data-storey={storey ?? ""}>
      <p className="nc-over">{words.storeys}</p>
      <ul className="nc-list nc-storeys">
        {STOPS.map((stop) => (
          <li key={stop}>
            <button
              type="button"
              className="nc-row"
              aria-pressed={storey === stop}
              aria-label={`${name(stop)}. ${storey === stop ? words.hide : words.show}${stop === place ? `. ${words.here}` : ""}`}
              onClick={() => light(storey === stop ? null : stop)}
              data-testid={`neural-storey-${stop}`}
            >
              <b>{stop === "ground" ? lift.groundMark : two(levelNumber(stop))}</b>
              <span>{name(stop)}</span>
              {stop === place && <i>{words.here}</i>}
            </button>
          </li>
        ))}
      </ul>
      {storey && (
        <div className="nc-ways" aria-live="polite">
          <p className="nc-text">{storey === "ground" ? lift.groundLine : floors[storey].line}</p>
          {storey !== place && (
            <button type="button" className="nc-main" onClick={() => go(storey)} data-testid="neural-go">
              {words.go}
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** The Genesis: an idea being planned, said as one. What it is about opens here; its room is through its own door. */
function Concept() {
  const { neural: words, genesis } = useDictionary();
  const open = useNeural((state) => state.concept);
  const explain = useNeural((state) => state.explain);
  const toGenesis = useNeural((state) => state.toGenesis);
  return (
    <section className="nc-card" data-testid="neural-card" data-concept={open}>
      <p className="nc-over">{genesis.status}</p>
      <h3 className="nc-title">{genesis.name}</h3>
      <p className="nc-text">{genesis.question}</p>
      {open && (
        <div aria-live="polite" data-testid="neural-concept">
          <p className="nc-text">{genesis.body}</p>
          <p className="nc-small">{genesis.themesTitle}</p>
          <p className="nc-text">{genesis.themes}</p>
        </div>
      )}
      <div className="nc-ways">
        <button type="button" className="nc-main" aria-expanded={open} onClick={() => explain(!open)} data-testid="neural-explain">
          {open ? words.fold : words.concept}
        </button>
        <button type="button" className="nc-quiet" onClick={toGenesis} data-testid="neural-door">
          {words.door}
        </button>
      </div>
    </section>
  );
}
