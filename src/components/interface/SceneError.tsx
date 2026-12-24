"use client";

import { useEffect, useRef } from "react";
import { Wordmark } from "@/components/ui/Wordmark";
import { ExperienceLink } from "@/components/ui/ExperienceLink";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { LIGHT_PATH } from "@/lib/experience-mode";
import { openTextIndex, TEXT_INDEX_ID } from "@/lib/text-index";
import { useExperience } from "@/store/experience";

/**
 * Recoverable failure: says what happened, offers a retry and the building as text. The game
 * reports a kind and a code; the sentences for them are said here, in the page's language.
 */
export function SceneError() {
  const phase = useExperience((state) => state.phase);
  const error = useExperience((state) => state.error);
  const retry = useExperience((state) => state.retry);
  const retryButton = useRef<HTMLButtonElement>(null);
  const { error: words, brand, index, light, stage } = useDictionary();
  const locale = useLocale();

  const visible = phase === "error" && error !== null;

  useEffect(() => {
    if (visible) retryButton.current?.focus({ preventScroll: true });
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className="absolute inset-0 z-40 flex flex-col justify-between bg-ink px-6 py-7 sm:px-10 sm:py-9"
      role="alert"
      data-testid="scene-error"
      data-error-kind={error.kind}
      data-error-code={error.code}
    >
      <Wordmark />

      <div className="max-w-xl">
        <p className="hq-label text-danger">{words.label}</p>
        {/* The page's one <h1> is the building's name, in the page of text (SiteIndex). */}
        <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-paper sm:text-4xl">
          {words.headline[error.kind]}
        </h2>
        <p className="mt-4 text-ash">{words.reason[error.code]}</p>
        {error.detail && (
          <p className="mt-4 border-l border-line pl-4 font-mono text-xs leading-relaxed text-smoke">
            {error.detail}
          </p>
        )}

        <div className="mt-10 flex flex-wrap items-center gap-x-10 gap-y-5">
          <button
            ref={retryButton}
            type="button"
            className="hq-action"
            onClick={retry}
            data-testid="retry"
          >
            {words.retry}
          </button>
          <a
            href={`#${TEXT_INDEX_ID}`}
            onClick={(event) => {
              event.preventDefault();
              openTextIndex("projects");
            }}
            className="hq-label hq-link"
            data-testid="error-projects"
          >
            {stage.lost}
          </a>
          <a
            href={`#${TEXT_INDEX_ID}`}
            onClick={(event) => {
              event.preventDefault();
              openTextIndex();
            }}
            className="hq-label hq-link"
            data-testid="error-index"
          >
            {index.open}
          </a>
          <ExperienceLink to="light" href={LIGHT_PATH[locale]} className="hq-label hq-link" testId="error-light">
            {light.name}
          </ExperienceLink>
        </div>
      </div>

      <p className="hq-label text-smoke">{brand.tag}</p>
    </div>
  );
}
