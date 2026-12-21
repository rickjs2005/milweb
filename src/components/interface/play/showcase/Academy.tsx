"use client";

import { useCallback, useState } from "react";
import { paintMicrophone, paintWaveform } from "@/game/world/floors/lab/covers";
import { correction, INTERVIEW } from "@/game/world/floors/lab/experiments";
import { Arrow, Head, HowLink, Painted, type ExperimentProps } from "./shared";

const WORDS = correction(INTERVIEW.sample, INTERVIEW.corrected);
const ADDED = WORDS.filter((word) => word.added).map((word) => word.text);

/**
 * LLM Interview Academy: the interview's question, a sample answer with a word missing, and the
 * correction — the word put in, marked, and why, in the visitor's language. It is a fixed
 * sample: nothing is listened to and nothing is marked by a model (the voice training is the
 * project itself, a link away). The wave and the microphone are a drawing.
 */
export function Academy({ work, head, words, active, reduced, onHow }: ExperimentProps) {
  const text = words.academy;
  const [corrected, setCorrected] = useState(false);

  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => {
      // The wave runs towards the microphone, which stands at the picture's right.
      paintWaveform(ctx, w * 0.1, h * 0.31, w * 0.58, h * 0.38, reduced ? 0.4 : t * 0.55, 1, 72);
      paintMicrophone(ctx, w * 0.76, h * 0.52, h * 0.9);
    },
    [reduced],
  );

  return (
    <section className="gx-piece" hidden={!active} data-testid="showcase-experiment" data-corrected={corrected}>
      <div className="gx-visual">
        <Painted draw={draw} moving={active && !reduced} />
      </div>
      <div className="gx-words gx-words--wide">
        <Head head={head} variant="question" />
        <div className="gx-answer" aria-live="polite" data-testid="showcase-answer">
          <p className="gx-kicker">{corrected ? text.corrected : text.sample}</p>
          <p className="gx-quote" lang="en">
            “
            {corrected
              ? WORDS.map((word, index) => (
                  <span key={index}>
                    {index > 0 && " "}
                    {word.added ? <ins data-testid="showcase-added">{word.text}</ins> : word.text}
                  </span>
                ))
              : INTERVIEW.sample}
            ”
          </p>
          {corrected && (
            <p className="gx-explain">
              <span className="sr-only">{ADDED.map((word) => text.added(word)).join(" ")} </span>
              {text.explain}
            </p>
          )}
        </div>
        <div className="gx-actions">
          {corrected ? (
            <>
              <button type="button" className="gx-ghost" onClick={() => setCorrected(false)} data-autofocus="" data-testid="showcase-action">
                {text.retry}
              </button>
              {work.live && (
                <a href={work.live} target="_blank" rel="noopener noreferrer" className="gx-action" data-testid="showcase-live">
                  {text.open} <span aria-hidden="true">↗</span>
                  <span className="sr-only">({words.newTab})</span>
                </a>
              )}
            </>
          ) : (
            <button type="button" className="gx-action" onClick={() => setCorrected(true)} data-autofocus="" data-testid="showcase-action">
              {head.action} <Arrow />
            </button>
          )}
          <HowLink words={words} onHow={onHow} />
        </div>
      </div>
    </section>
  );
}
