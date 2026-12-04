"use client";

import { useEffect, useRef, useState } from "react";
import { OFFICE } from "@/data/portfolio";
import { isAnswered, LOUNGE_ANSWERS, LOUNGE_QUESTIONS, LOUNGE_UNANSWERED, type LoungeQuestion } from "@/data/lounge";
import { HOST } from "@/data/characters";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { PanelShell } from "./PanelShell";

/** If the host has not sat down after this long (his file did not come, say), the talk begins anyway. */
const WAIT_FOR_HOST = 9000;

/**
 * The conversation in the office's lounge: Rick sits down across from the visitor, and the
 * visitor asks. Not a chat: a short list of the questions people ask before hiring, each with
 * the answer Rick has already written (src/data/lounge.ts), a way back to the list, a way out,
 * and — last, when there is nothing left to find out — WhatsApp, to ask for a quote.
 */
export function LoungePanel() {
  const { lounge, contact, social } = useDictionary();
  const locale = useLocale();
  const close = useInteraction((state) => state.close);
  const seated = useInteraction((state) => state.hosted);
  const visitor = useSettings((state) => state.visitorName);
  const [asked, setAsked] = useState<LoungeQuestion | null>(null);
  const [waited, setWaited] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), WAIT_FOR_HOST);
    return () => window.clearTimeout(timer);
  }, []);
  const ready = seated || waited;

  // Whoever reads with the keyboard is taken to what has just appeared: the answer, or the list again.
  useEffect(() => {
    if (!ready) return;
    if (asked) heading.current?.focus({ preventScroll: true });
    else list.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [asked, ready]);

  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(contact.message(visitor))}`;
  const quote = (
    <a
      href={whatsapp}
      target="_blank"
      rel="noopener noreferrer"
      className="hq-action"
      data-testid="lounge-quote"
    >
      {lounge.quote} <span aria-hidden="true">↗</span>
      <span className="sr-only"> ({social.newTab})</span>
    </a>
  );

  const answer = asked ? LOUNGE_ANSWERS[asked] : null;
  return (
    <PanelShell label={lounge.label} title={lounge.title(HOST.name)} testId="lounge-panel" scene>
      {!ready ? (
        <p className="text-base leading-relaxed text-ash" role="status" data-testid="lounge-coming">
          {lounge.coming(HOST.name)}
        </p>
      ) : asked && answer ? (
        <div data-testid="lounge-answer" data-question={asked}>
          <p className="hq-label text-smoke">{lounge.asked}</p>
          <h3 ref={heading} tabIndex={-1} className="mt-3 font-display text-xl font-semibold leading-snug text-paper outline-none">
            {lounge.questions[asked]}
          </h3>
          {answer.text && (
            <p className="mt-5 text-base leading-relaxed text-paper" data-testid="lounge-answer-text">
              {answer.text[locale]}
            </p>
          )}
          {answer.steps.length > 0 && (
            <ol className="mt-5 space-y-4" data-testid="lounge-answer-steps">
              {answer.steps.map((step) => (
                <li key={step.n} className="grid grid-cols-[2.25rem_1fr] gap-x-2">
                  <span className="hq-label pt-1 text-signal">{step.n}</span>
                  <span>
                    <span className="block font-display text-base font-semibold text-paper">{step.title[locale]}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-ash">{step.description[locale]}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          {!isAnswered(asked) && (
            <p className="mt-5 text-base leading-relaxed text-ash" data-testid="lounge-unanswered">
              {LOUNGE_UNANSWERED[locale]}
            </p>
          )}
          <div className="mt-8 flex flex-col items-start gap-3">
            <button type="button" className="hq-action" onClick={() => setAsked(null)} data-testid="lounge-back">
              <span aria-hidden="true">←</span> {lounge.back}
            </button>
            {quote}
          </div>
        </div>
      ) : (
        <div data-testid="lounge-questions">
          <p className="text-base leading-relaxed text-ash">{lounge.lead}</p>
          <ul ref={list} className="mt-6 border-t border-line">
            {LOUNGE_QUESTIONS.map((question, index) => (
              <li key={question} className="border-b border-line">
                <button
                  type="button"
                  className="group grid min-h-12 w-full grid-cols-[2.25rem_1fr_auto] items-center gap-x-2 py-3 text-left"
                  onClick={() => setAsked(question)}
                  data-testid={`lounge-ask-${question}`}
                  {...(index === 0 ? { "data-autofocus": "" } : {})}
                >
                  <span className="hq-label text-smoke">{String(index + 1).padStart(2, "0")}</span>
                  <span className="text-base leading-snug text-paper group-hover:text-signal group-focus-visible:text-signal">
                    {lounge.questions[question]}
                  </span>
                  <span aria-hidden="true" className="hq-label text-smoke group-hover:text-signal">
                    →
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-col items-start gap-3">
            {quote}
            <button type="button" className="hq-label hq-link inline-flex min-h-11 items-center" onClick={close} data-testid="lounge-end">
              {lounge.end}
            </button>
          </div>
        </div>
      )}
    </PanelShell>
  );
}
