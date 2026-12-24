"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import { GUIDES } from "@/data/characters";
import { formatNumber, KM_PER_SUN, MASS, nextMass, readMass, type MassReading } from "@/game/python/mass";
import { python, type PythonStatus } from "@/game/python/runtime";
import { coverFor, holeCover } from "@/game/world/floors/lab/holeView";
import { FORMING } from "@/game/world/floors/lab/plan";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { useNeural } from "@/store/neural";
import { FormLine, useFormKeys } from "./NeuralPanel";
import { PanelShell } from "./PanelShell";

/** The file the exercise is, and the experiment of the gallery that is a black hole too: the same in every language, as the code is. */
const FILE = "buraco_negro.py";
const GALLERY_PIECE = "buraco-negro";
/** A phone is a screen narrower than this (the interface's own breakpoint): there the exercise is the foot of the screen. */
const NARROW = 640;

type Problem = Extract<MassReading, { ok: false }>["reason"];

const serverStatus = (): PythonStatus => "idle";

/**
 * The exercise at the railing of the Lab's pit (4 · Lab): one line of Python to finish with a
 * number, and a black hole is made over the pit (lab/Hole.ts).
 *
 *   massa = [ 10 ]
 *   raio_km = 2.95 * massa
 *
 * A small terminal in the corner — the middle of the picture is the scene's —, and on a phone
 * the foot of the screen: the file's name and a button to close it, what to type, the two
 * lines, the button that runs them. When the hole is there the terminal folds away and the
 * result is written in its place, over the floor: the mass, the radius, what the picture is. The number is read here and nowhere else (game/python/mass.ts): the
 * whole of what was typed has to be a whole number from 5 to 30, or it is refused with a
 * sentence, and nothing of it goes anywhere. A number that passes is handed to Python — a real
 * interpreter in a worker (game/python/runtime.ts) — as an argument of a function that is always
 * the same; what Python returns is what is written here and what the scene is given. Nothing
 * typed is ever run, and nothing is sent to a server.
 *
 * It is come to from the core over the pit (NeuralPanel.tsx), whose cloud is what falls into the hole
 * when Python answers — and only then —, or straight, from the gallery or by whoever of the floor is
 * asked. From the result one goes back to the core, which comes out of the hole as what it was.
 *
 * Enter and the button are the same form. Enter held down is one Enter. Enter before Python has
 * loaded waits for it, one request at a time. Leaving drops whatever was waiting: an answer that
 * comes after is nobody's (the store refuses it too).
 */
export function HolePanel() {
  const words = useDictionary().hole;
  const locale = useLocale();
  const close = useInteraction((state) => state.close);
  const formHole = useInteraction((state) => state.formHole);
  const requestVisit = useInteraction((state) => state.requestVisit);
  const hole = useInteraction((state) => state.hole);
  const status = useSyncExternalStore(python.subscribe, () => python.status, serverStatus);
  // Gone to from the Neural Core, it is one of the core's six forms: its line of forms is under it, and closing it goes back there.
  const behind = useNeural((state) => state.behind);
  const fromHole = useNeural((state) => state.fromHole);
  const toCore = () => fromHole();
  useFormKeys(behind);

  // A field that takes the keyboard by itself is right with a mouse; with a finger it would open the keyboard unasked.
  const [fine] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches);
  const [calm] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  /** A mass has been handed to Python and its answer has not come. */
  const [waiting, setWaiting] = useState(false);
  /** The terminal; the terminal folded away, the result in its place; or Python not to be had. */
  const [view, setView] = useState<"terminal" | "result" | "failed">("terminal");
  /** The line has just run: it is lit, and what it did is said, until the terminal folds. */
  const [ran, setRan] = useState(false);
  /** How high a phone's keyboard stands over the foot of the screen, in pixels. */
  const [lift, setLift] = useState(0);
  /** What Leon was saying when the line was run: it stays said until the result is there. */
  const [asked, setAsked] = useState<string | null>(null);

  const field = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const head = useRef<HTMLParagraphElement>(null);
  /** Each request has a number: only the last one's answer is acted on. */
  const tickets = useRef(0);
  /** The mass last asked of Python: what "try again" asks again. */
  const wanted = useRef<number | null>(null);
  const fold = useRef<number | null>(null);
  const alive = useRef(false);
  const fieldId = useId();
  const hintId = useId();
  const problemId = useId();

  // Python is begun by opening the exercise, if coming near the railing has not begun it
  // already. Leaving drops the request that is waiting, and the fold that was to come.
  useEffect(() => {
    alive.current = true;
    python.warm();
    return () => {
      alive.current = false;
      python.cancel();
      if (fold.current !== null) window.clearTimeout(fold.current);
      fold.current = null;
    };
  }, []);

  // What the exercise covers of the picture's foot, for the camera (lab/holeView.ts): nothing on
  // a wide screen, where it is a corner; on a phone its own height and the keyboard's. And how
  // high the keyboard stands, so that the exercise stands on it and not under it.
  useEffect(() => {
    const box = body.current?.closest<HTMLElement>('[role="dialog"]');
    if (!box) return;
    const view = window.visualViewport;
    const measure = () => {
      const tall = window.innerHeight;
      if (tall <= 0) return;
      const keyboard = view ? Math.max(0, tall - view.height - view.offsetTop) : 0;
      const raised = keyboard > 60 ? Math.round(keyboard) : 0;
      setLift(raised);
      // It stands on the keyboard: what is covered is the two of them. A line more or less of text
      // does not aim the camera again (holeView.ts): it is the same from one hole to the next.
      const high = box.getBoundingClientRect().height;
      box.style.setProperty("--hole-tall", `${Math.round(high)}px`);
      holeCover.foot = coverFor(holeCover.foot, window.innerWidth < NARROW ? Math.min(1, (raised + high) / tall) : 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    window.addEventListener("resize", measure);
    view?.addEventListener("resize", measure);
    view?.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      view?.removeEventListener("resize", measure);
      view?.removeEventListener("scroll", measure);
      holeCover.foot = 0;
    };
  }, []);

  // Python not to be had is said as soon as it is known, asked or not.
  const showing = status === "failed" ? "failed" : view;
  const { mass, radius, before } = hole;
  const made = mass !== null && radius !== null;
  // What is said over the line: what to type (to a keyboard, to a finger); then, of the mass that
  // was run, Leon's question — whether to double it or to compare it with ten. He asks once the
  // result is there to be read — not over the line that is still running.
  const question = !made ? (fine ? words.invite : words.inviteTouch) : nextMass(mass).doubled ? words.double : words.compare;
  const leon = showing === "terminal" && (ran || waiting) && asked !== null ? asked : question;

  /** Hands a mass that has been read to Python, and does what comes of it. */
  const ask = (wanting: number) => {
    tickets.current += 1;
    const ticket = tickets.current;
    wanted.current = wanting;
    if (fold.current !== null) window.clearTimeout(fold.current);
    fold.current = null;
    setProblem(null);
    setRan(false);
    setWaiting(true);
    setView("terminal");
    // What Leon was saying when the line was run stays said while it runs.
    setAsked(leon);
    void python.run(wanting).then((outcome) => {
      // Left since, or asked again since: this answer is nobody's.
      if (!alive.current || ticket !== tickets.current || outcome.kind === "dropped") return;
      setWaiting(false);
      if (outcome.kind === "failed") {
        setView("failed");
        return;
      }
      if (outcome.kind === "refused") {
        setProblem("invalid");
        return;
      }
      // Python's own number: it is what is written, and what the scene is given.
      // A hole of another mass standing there grows or shrinks to this one; otherwise it is formed.
      const standing = useInteraction.getState().hole.mass;
      const grows = standing !== null && standing !== outcome.mass;
      formHole(outcome.mass, outcome.radius);
      setRan(true);
      if (calm) setView("result");
      else
        fold.current = window.setTimeout(() => {
          fold.current = null;
          if (alive.current) setView("result");
        }, (grows ? FORMING.grow + 0.4 : FORMING.result) * 1000);
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const reading = readMass(text);
    if (reading.ok) {
      // A finger's keyboard goes down as the line is run: the picture is the scene's again, and
      // the camera is aimed for it before the hole is there (what is covered is measured again).
      if (!fine) field.current?.blur();
      ask(reading.mass);
      return;
    }
    // What is in the field is not a mass: whatever was waiting was for a number it no longer has.
    tickets.current += 1;
    python.cancel();
    setWaiting(false);
    setRan(false);
    setProblem(reading.reason);
    // With a keyboard the fault is one keystroke away. With a finger the sentence is enough: the
    // field is not given the focus, which would open the keyboard unasked.
    if (fine) field.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter held down is one Enter.
    if (event.key === "Enter" && event.repeat) event.preventDefault();
    // What is typed here is the field's: the building's keys (walking, the sound, the camera) do
    // not hear it. Escape and Tab are the panel's, and go on to it.
    if (event.key !== "Escape" && event.key !== "Tab") event.stopPropagation();
  };

  const edit = () => {
    if (fold.current !== null) window.clearTimeout(fold.current);
    fold.current = null;
    setAsked(null);
    setRan(false);
    setProblem(null);
    setView("terminal");
  };
  // What had the focus goes away with the view it was in: the focus goes to what can be done
  // next. The terminal opened again to change the mass is asked for: the field has the keyboard,
  // the mass that was run selected in it.
  const shown = useRef(showing);
  useEffect(() => {
    const from = shown.current;
    shown.current = showing;
    if (from === showing) return;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (showing === "terminal" && from === "result") {
      field.current?.focus({ preventScroll: true });
      field.current?.select();
    } else if (lost) (showing === "result" ? change.current : showing === "failed" ? again.current : fine ? field.current : head.current)?.focus({ preventScroll: true });
  }, [showing, fine]);

  const retry = () => {
    python.retry();
    setView("terminal");
    if (wanted.current !== null) ask(wanted.current);
  };

  const toGallery = () => {
    close();
    requestVisit(GALLERY_PIECE, "lab");
  };

  const number = (value: number) => formatNumber(value, locale);
  const suns = !made ? "" : before ? words.sunsCompared(number(before.mass), number(mass)) : words.suns(number(mass));
  const reach = !made ? "" : before ? words.radiusCompared(number(before.radius), number(radius)) : words.radius(number(radius));
  const hint = ran ? words.multiply : words.assign;
  const message = problem === "empty" ? words.empty : problem === "invalid" ? words.invalid : "";
  const preparing = waiting && status !== "ready";
  // Leon's name is on what he asks; what to type is nobody's line.
  const said = (
    <p className="hole-said" data-testid="hole-leon">
      {(leon === words.double || leon === words.compare) && <span className="hq-label mr-2 text-[#e0a06a]">{GUIDES.lab.name}</span>}
      {leon}
    </p>
  );

  return (
    <PanelShell label={words.label} title={words.title} testId="hole-panel" layout="corner" scene plain bare raise={lift} {...(behind ? { onClose: toCore, onEscape: () => (toCore(), true) } : {})}>
      {behind && lift === 0 && (
        <div className="hole-forms">
          <FormLine />
        </div>
      )}
      <div ref={body} className="hole-panel text-paper" data-view={showing} data-python={status} data-waiting={waiting ? "1" : "0"} data-behind={behind} data-testid="hole-body">
        <p ref={head} className="hole-file outline-none" tabIndex={-1} title={words.engine} data-testid="hole-file" {...(fine ? {} : { "data-autofocus": true })}>
          <svg aria-hidden="true" viewBox="0 0 16 20" width="13" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0 text-signal">
            <path d="M1 1h9l5 5v13H1z M10 1v5h5 M4.5 11h7 M4.5 14.5h7" />
          </svg>
          {FILE}
        </p>
        <p className="sr-only">{words.engine}</p>

        {showing === "failed" ? (
          <div className="mt-3" data-testid="hole-failed">
            <p className="font-sans text-sm text-paper" role="alert">
              {words.failed}
            </p>
            <div className="hole-keys mt-3">
              <button ref={again} type="button" className="hole-run" onClick={retry} data-testid="hole-retry" {...(fine ? { "data-autofocus": true } : {})}>
                {words.retry}
              </button>
              <button type="button" className="hole-key" onClick={behind ? toCore : close} data-testid="hole-back">
                {behind ? words.toCore : words.back}
              </button>
            </div>
            <button type="button" className="hq-link mt-3 block min-h-11 text-left font-sans text-xs underline underline-offset-4" onClick={toGallery} data-testid="hole-gallery">
              {words.gallery}
            </button>
          </div>
        ) : (
          showing === "terminal" && (
            <>
              {said}
              <form className="mt-2" onSubmit={submit} noValidate data-testid="hole-form">
                <div className="hole-code">
                  <p className="flex items-center gap-[1ch] whitespace-pre">
                    <span>
                      massa <span className="text-ash">=</span>
                    </span>
                    <label htmlFor={fieldId} className="sr-only">
                      {words.mass}
                    </label>
                    <input
                      ref={field}
                      id={fieldId}
                      className="hole-field"
                      type="text"
                      inputMode="numeric"
                      enterKeyHint="go"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      maxLength={8}
                      placeholder={String(MASS.suggested)}
                      value={text}
                      onChange={(event) => {
                        setText(event.target.value);
                        if (problem) setProblem(null);
                      }}
                      onKeyDown={onKeyDown}
                      aria-describedby={`${hintId}${message ? ` ${problemId}` : ""}`}
                      aria-invalid={message ? true : undefined}
                      {...(fine ? { "data-autofocus": true } : {})}
                      data-testid="hole-mass"
                    />
                  </p>
                  <p className="hole-line whitespace-pre" data-lit={ran ? "1" : "0"} data-testid="hole-line">
                    raio_km <span className="text-ash">=</span> <span className="text-[#f0b47c]">{KM_PER_SUN.toFixed(2)}</span> <span className="text-ash">*</span> massa
                  </p>
                </div>

                {/* One line under the code at a time: what is wrong with the number, or what the line does. */}
                <p id={hintId} className={`mt-1.5 font-sans text-xs leading-snug text-ash ${message ? "sr-only" : ""}`} data-testid="hole-hint">
                  {hint}
                </p>
                <p id={problemId} className={message ? "mt-1.5 font-sans text-xs leading-snug text-[#ff9d7a]" : "sr-only"} role="alert" data-testid="hole-problem">
                  {message}
                </p>

                <div className="hole-keys mt-2.5">
                  <button type="submit" className="hole-run" data-testid="hole-run">
                    {words.run}
                  </button>
                  <span className="font-sans text-xs text-ash" role="status" data-testid="hole-status">
                    {preparing ? words.preparing : ""}
                  </span>
                </div>
              </form>
            </>
          )
        )}

        {/* What Python returned: said once to a screen reader when it comes, and seen when the terminal has folded away. */}
        <div className={showing === "result" ? "mt-3" : "sr-only"} aria-live="polite" data-testid="hole-result" data-mass={mass ?? ""} data-radius={radius ?? ""}>
          {made && showing !== "failed" && (ran || showing === "result") && (
            <>
              <p className="hq-label text-[#f0b47c]" data-testid="hole-suns">
                {suns}
              </p>
              <p className="hole-radius" data-testid="hole-radius">
                {reach}
              </p>
              <p className="mt-1 font-sans text-xs text-ash" data-testid="hole-note">
                {words.note}
              </p>
            </>
          )}
        </div>

        {showing === "result" && (
          <>
            {said}
            <div className="hole-keys hole-keys-pair mt-3">
              <button ref={change} type="button" className="hole-run" onClick={edit} data-testid="hole-change">
                {words.change}
              </button>
              <button type="button" className="hole-key" onClick={toCore} data-testid="hole-back">
                {words.toCore}
              </button>
            </div>
          </>
        )}
      </div>
    </PanelShell>
  );
}
