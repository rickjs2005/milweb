"use client";

import { useEffect, useRef } from "react";
import { categoryById } from "@/data/categories";
import { runtime } from "@/game/world/floors/film";
import { interactableById } from "@/game/interaction/interactables";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useCrew, SHOTS, type Shot } from "@/store/crew";
import { useExperience } from "@/store/experience";
import { useInteraction, watching } from "@/store/interaction";
import { Answers, Saying, type Answer } from "./CrewParts";
import { PanelShell } from "./PanelShell";

/** The corners of the finder, over the part of the picture the panel leaves: what is framed, said as a camera says it. */
function Finder({ label, low }: { label: string; /** The sheet is low (a phone): a framing is chosen. */ low: boolean }) {
  const corner = "absolute h-6 w-6 border-paper/70";
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute ${low ? "bottom-[38%]" : "bottom-[calc(52%+1rem)]"} left-5 right-5 top-24 z-30 sm:bottom-10 sm:left-10 sm:right-[470px]`} data-testid="scene-finder">
      <span className={`${corner} left-0 top-0 border-l border-t`} />
      <span className={`${corner} right-0 top-0 border-r border-t`} />
      <span className={`${corner} bottom-0 left-0 border-b border-l`} />
      <span className={`${corner} bottom-0 right-0 border-b border-r`} />
      <span className="hq-label hq-over-scene absolute left-3 top-2.5 text-paper">{label}</span>
    </div>
  );
}

/**
 * "You direct" (Rick's brief of 22 Dec 2026): the visitor's own character on the set's stool, framed two
 * ways, and the one chosen sent to the big screen. Lara asks, Andre shows. On a device that takes no
 * pictures the two are compared through the set's lens, and nobody promises the screen. The real making-of
 * films keep their place under it. No camera and no microphone of the visitor's is ever asked for.
 */
export function ScenePanel() {
  const { crew: words, set } = useDictionary().studio;
  const locale = useLocale();
  const take = useCrew((state) => state.take);
  const touch = useExperience((state) => state.device?.coarsePointer ?? false);
  const use = useInteraction((state) => state.use);
  const close = useInteraction((state) => state.close);
  const inside = useRef<HTMLDivElement>(null);
  const step = take ? `${take.stage}:${take.stage === "frame" ? (take.shot ?? "") : ""}:${take.stills === "unavailable"}` : "";

  // Another step: the keyboard is on its first answer, not on one that is gone.
  const before = useRef(step);
  useEffect(() => {
    if (before.current === step) return;
    before.current = step;
    inside.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
  }, [step]);

  if (!take) return null;
  const crew = useCrew.getState();
  const { lines, options, scene } = words;
  const { films } = categoryById("bastidores");
  // The making-of films, the longest first: the one that tells the whole of it.
  const real = [...films].filter((film) => film.brand === "milweb" || film.slug.startsWith("sede")).sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0));
  const all = interactableById("category:bastidores");
  const lone = take.stills === "unavailable";
  const comparing = take.stage === "compare";
  const shotName: Record<Shot, string> = { wide: options.wide, close: options.close };

  const leave: Answer = { id: "leave", label: options.leave, onChoose: close };
  const frame = (shot: Shot): Answer => ({ id: shot, label: shotName[shot], onChoose: () => crew.frame(shot) });
  const answers: Answer[] =
    take.stage === "frame"
      ? take.shot === null
        ? [frame("wide"), frame("close"), leave]
        : [
            lone ? { id: "here", label: options.compareHere, onChoose: () => crew.compare() } : { id: "send", label: options.send, onChoose: crew.send },
            { id: "swap", label: options.swap, onChoose: () => crew.frame(take.shot === "wide" ? "close" : "wide") },
            leave,
          ]
      : take.stage === "handoff"
        ? [leave]
        : take.stage === "result"
          ? [
              { id: "compare", label: options.compare, onChoose: () => crew.compare() },
              { id: "repeat", label: options.repeat, onChoose: crew.repeat },
              { id: "finish", label: options.finish, onChoose: crew.finish },
            ]
          : [
              { id: "finish", label: options.finish, onChoose: crew.finish },
              { id: "repeat", label: options.repeat, onChoose: crew.repeat },
            ];
  const line =
    take.stage === "frame"
      ? take.shot === null
        ? take.direct
          ? lines.straight
          : lines.frame
        : lone
          ? lines.directly
          : lines.framed[take.shot]
      : take.stage === "handoff"
        ? take.speaking === "lara"
          ? lines.send
          : lines.doing
        : comparing
          ? lines.comparing
          : lines.result[take.shot ?? "wide"];
  const who = take.stage === "result" || (comparing && !lone) ? "andre" : take.speaking;

  return (
    <>
      {(take.stage === "frame" || lone) && <Finder low={take.shot !== null} label={`${scene.finder}${take.shot ? ` · ${shotName[comparing ? take.shown : take.shot]}` : ""}`} />}
      <PanelShell label={scene.label} title={scene.title} testId="scene-panel" layout="aside" scene>
        <div ref={inside} data-testid="scene" data-stage={take.stage} data-shot={take.shot ?? ""} data-shown={take.shown} data-stills={take.stills}>
          <Saying who={who} testId="scene-line">
            {line}
          </Saying>
          {comparing && (
            <div className="mt-4" role="group" aria-label={lone ? scene.finder : scene.onScreen}>
              <p className="hq-label text-smoke">{lone ? scene.finder : scene.onScreen}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {SHOTS.map((shot) => (
                  <button
                    key={shot}
                    type="button"
                    className="min-h-11 border border-line-strong px-3 text-sm text-ash transition-colors hover:border-signal hover:text-paper focus-visible:border-signal aria-pressed:border-signal aria-pressed:bg-signal/15 aria-pressed:text-paper"
                    aria-pressed={take.shown === shot}
                    onClick={() => crew.compare(shot)}
                    data-testid={`scene-show-${shot}`}
                  >
                    {shotName[shot]}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="mt-4">
            <Answers key={step} answers={answers} autoFocus touch={touch} testId="scene" />
          </div>
          {take.stage === "frame" && take.shot === null && (
            <>
              <p className="mt-4 text-xs leading-relaxed text-ash" data-testid="scene-note">
                {scene.note}
              </p>
              <details className="mt-3 border-t border-line">
                <summary className="hq-label hq-link flex min-h-11 cursor-pointer items-center" data-testid="scene-films-toggle">
                  {scene.films(real.length)}
                </summary>
                <ul data-testid="set-films">
                  {real.map((film) => (
                    <li key={film.slug} className="border-t border-line">
                      <button
                        type="button"
                        className="flex min-h-11 w-full items-center gap-3 py-2 text-left transition-colors hover:text-signal focus-visible:text-signal"
                        onClick={() => use(watching(film.slug))}
                        data-testid={`set-film-${film.slug}`}
                      >
                        <span aria-hidden="true" className="text-signal">
                          ▶
                        </span>
                        <span className="min-w-0 flex-1 text-sm font-semibold leading-snug">{film.title[locale]}</span>
                        <span className="font-mono text-xs text-smoke">{runtime(film.duration)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {all && (
                  <button type="button" className="hq-label hq-link min-h-11" onClick={() => use(all)} data-testid="set-all">
                    {set.all} →
                  </button>
                )}
              </details>
            </>
          )}
        </div>
      </PanelShell>
    </>
  );
}
