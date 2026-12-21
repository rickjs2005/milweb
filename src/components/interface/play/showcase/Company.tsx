"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { deskAt, OFFICE, paintOffice } from "@/game/world/floors/lab/covers";
import { NO_TASK, ROUTE, routeAt, task, type RouteMoment, type Task } from "@/game/world/floors/lab/experiments";
import { Arrow, Head, HowLink, Painted, type ExperimentProps } from "./shared";

/** The office at rest: nobody working, nothing on its way. */
const AT_REST: RouteMoment = { lit: -1, done: 0, envelope: 0, delivered: false };
const HANDED_IN: RouteMoment = { lit: -1, done: ROUTE.length, envelope: ROUTE.length - 1, delivered: true };

/**
 * My Company AI: a request sent across an office in pixel art, from the desk that takes it to
 * the one that reviews it. A local simulation, and it says so: no agent is called, and what is
 * handed in at the end is a text written here, which goes nowhere.
 */
export function Company({ head, words, active, reduced, onHow }: ExperimentProps) {
  const text = words.company;
  const [state, setState] = useState<Task>(NO_TASK);
  // What of the request the words follow: which desk has it, and how many have done their part.
  const [shown, setShown] = useState({ lit: -1, done: 0 });
  const moment = useRef<RouteMoment>(AT_REST);
  const elapsed = useRef(0);

  const running = state.phase === "running";
  useEffect(() => {
    if (!running || !active) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // A tab that was away comes back to where it was, not to the end.
      elapsed.current += Math.min(0.1, (now - last) / 1000);
      last = now;
      const next = routeAt(elapsed.current);
      moment.current = next;
      setShown((before) => (before.lit === next.lit && before.done === next.done ? before : { lit: next.lit, done: next.done }));
      if (next.delivered) setState((before) => task(before, "arrive"));
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, active]);

  const begin = (event: "send" | "repeat") => {
    const next = task(state, event);
    if (next === state) return;
    elapsed.current = 0;
    if (reduced) {
      // Less motion: the request is handed in at once, and the four posts say they have done their part.
      moment.current = HANDED_IN;
      setShown({ lit: -1, done: ROUTE.length });
      setState(task(next, "arrive"));
      return;
    }
    moment.current = routeAt(0);
    setShown({ lit: 0, done: 0 });
    setState(next);
  };

  const draw = useCallback((ctx: CanvasRenderingContext2D, _w: number, _h: number, t: number) => {
    const now = moment.current;
    paintOffice(ctx, { lit: now.lit, done: now.done, envelope: now === AT_REST ? null : now.envelope, t });
  }, []);

  const handedIn = state.phase === "delivered" || state.phase === "revised";
  // The post the words are about: the one working, or the one the request is on its way to.
  const post = ROUTE[Math.min(ROUTE.length - 1, shown.lit >= 0 ? shown.lit : shown.done)]!;
  const primary =
    state.phase === "delivered"
      ? { label: text.revise, press: () => setState((before) => task(before, "revise")) }
      : state.phase === "revised"
        ? { label: text.repeat, press: () => begin("repeat") }
        : { label: head.action, press: () => begin("send") };

  return (
    <section className="gx-piece" hidden={!active} data-testid="showcase-experiment" data-phase={state.phase} data-sent={state.sent} data-done={shown.done}>
      <div className="gx-visual">
        <div className="gx-office">
          <Painted draw={draw} moving={active && !reduced} version={`${state.phase}:${shown.done}`} fixed={OFFICE} className="" />
          <ol className="gx-desks" aria-label={text.label}>
            {ROUTE.map((role, index) => {
              const at = deskAt(index);
              return (
                <li
                  key={role}
                  className="gx-desk"
                  style={{ left: `${at.u * 100}%`, top: `${at.v * 100}%` }}
                  data-state={index === shown.lit ? "on" : index < shown.done ? "done" : "idle"}
                  aria-current={index === shown.lit ? "step" : undefined}
                >
                  {text.roles[role]}
                </li>
              );
            })}
          </ol>
        </div>
        <p className="gx-tag">{text.label}</p>
      </div>
      {handedIn && (
        <div className="gx-delivery" data-testid="showcase-delivery">
          <h4>{state.phase === "revised" ? text.revisedLabel : text.delivered}</h4>
          <p>{state.phase === "revised" ? text.revised : text.draft}</p>
        </div>
      )}
      <div className="gx-words">
        <Head head={head}>
          <p className="gx-line">{head.line}</p>
        </Head>
        <div className="gx-actions">
          <button
            type="button"
            className="gx-action"
            aria-disabled={running}
            onClick={() => {
              if (!running) primary.press();
            }}
            data-autofocus=""
            data-testid="showcase-action"
          >
            {primary.label} <Arrow />
          </button>
          {state.phase === "delivered" && (
            <button type="button" className="gx-ghost" onClick={() => begin("repeat")} data-testid="showcase-repeat">
              {text.repeat}
            </button>
          )}
          <HowLink words={words} onHow={onHow} />
        </div>
        <p className="gx-status" aria-live="polite" data-testid="showcase-status">
          {state.phase === "idle" ? (
            <>
              <b>{text.taskLabel}:</b> {text.task}
            </>
          ) : running ? (
            <>
              <b>
                {text.roles[post]} · {Math.min(ROUTE.length, shown.done + 1)}/{ROUTE.length}
              </b>{" "}
              {text.doing[post]}
            </>
          ) : (
            <>
              <b>{state.phase === "revised" ? text.revisedLabel : text.delivered}.</b> {text.nothing}
            </>
          )}
        </p>
      </div>
    </section>
  );
}
