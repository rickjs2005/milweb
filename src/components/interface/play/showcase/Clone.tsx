"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { paintHead, paintWaveform } from "@/game/world/floors/lab/covers";
import { mouthAt, mouthTrack, spokenSeconds, STEP_REST, type Mouth } from "@/game/world/floors/lab/experiments";
import { Head, HowLink, Painted, type ExperimentProps } from "./shared";

const SHUT: Mouth = { open: 0, wide: 0 };

/**
 * Rick Clone: how a spoken question becomes a spoken answer, and how a voice becomes a video —
 * shown as a view of the process, on a neutral head drawn in points whose mouth is moved by the
 * letters of each sentence (lab/experiments.ts). It is nobody's face and nobody's voice: no
 * recording of the real clone is used, nothing is listened to, and no service is called.
 */
export function Clone({ head, words, active, reduced, onHow }: ExperimentProps) {
  const text = words.clone;
  // Which question was asked, the step its answer is at, and whether it has been through them all.
  const [told, setTold] = useState<{ asked: number; step: number; over: boolean } | null>(null);
  const mouth = useRef<Mouth>(SHUT);
  const clock = useRef(0);

  const steps = told ? (text.questions[told.asked]?.steps ?? []) : [];
  const sentence = told && !told.over ? (steps[told.step]?.says ?? "") : "";
  const track = useMemo(() => mouthTrack(sentence), [sentence]);
  const speaking = told !== null && !told.over && active && !reduced;

  useEffect(() => {
    if (!speaking) {
      mouth.current = SHUT;
      return;
    }
    let frame = 0;
    let last = performance.now();
    const length = spokenSeconds(track) + STEP_REST;
    const tick = (now: number) => {
      clock.current += Math.min(0.1, (now - last) / 1000);
      last = now;
      mouth.current = mouthAt(track, clock.current);
      if (clock.current >= length) {
        clock.current = 0;
        setTold((before) => {
          if (!before) return before;
          const count = text.questions[before.asked]?.steps.length ?? 0;
          return before.step + 1 < count ? { ...before, step: before.step + 1 } : { ...before, over: true };
        });
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [speaking, track, text.questions]);

  const ask = (index: number) => {
    clock.current = 0;
    const count = text.questions[index]?.steps.length ?? 0;
    // Less motion: every step is said at once, in words.
    setTold(reduced ? { asked: index, step: Math.max(0, count - 1), over: true } : { asked: index, step: 0, over: false });
  };

  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
      const now = mouth.current;
      // The wave over the words it says, the head beside them, turned to them: its shoulders go out of the picture.
      paintWaveform(ctx, w * 0.12, h * 0.14, w * 0.4, h * 0.2, reduced ? 0.4 : t, 0.42 + now.open * 0.7, 56);
      paintHead(ctx, w * 0.74, h * 0.43, h * 0.56, reduced ? 0 : t, now);
    },
    [reduced],
  );

  return (
    <section className="gx-piece" hidden={!active} data-testid="showcase-experiment" data-asked={told ? told.asked : ""} data-step={told ? told.step : ""} data-over={told ? told.over : ""}>
      <div className="gx-visual">
        <Painted draw={draw} moving={active && !reduced} />
        <p className="gx-tag">{text.label}</p>
      </div>
      {/* What is said: beside the head on the panel, under the picture on a narrow screen. */}
      <div className="gx-talk">
        <p className="gx-caption" aria-live="polite" data-testid="showcase-caption">
          {sentence}
        </p>
        {told && told.over && (
          <ol className="gx-told" data-testid="showcase-told">
            {steps.map((step) => (
              <li key={step.name}>
                <b>{step.name}</b> {step.says}
              </li>
            ))}
          </ol>
        )}
        {told && !told.over && (
          <ol className="gx-steps">
            {steps.map((step, index) => (
              <li key={step.name} data-state={index === told.step ? "on" : index < told.step ? "done" : "idle"} aria-current={index === told.step ? "step" : undefined}>
                {step.name}
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="gx-words">
        <Head head={head}>
          <p className="gx-line">{head.line}</p>
        </Head>
        <div className="gx-actions">
          {text.questions.map((question, index) => (
            <button
              key={question.ask}
              type="button"
              className="gx-ghost"
              aria-pressed={told?.asked === index}
              onClick={() => ask(index)}
              data-autofocus={index === 0 ? "" : undefined}
              data-testid={index === 0 ? "showcase-action" : `showcase-question-${index + 1}`}
            >
              <span className="gx-play" aria-hidden="true">
                ▶
              </span>
              {question.ask}
            </button>
          ))}
          <HowLink words={words} onHow={onHow} />
        </div>
        <p className="gx-status" data-testid="showcase-note">
          {text.note}
        </p>
      </div>
    </section>
  );
}
