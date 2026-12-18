"use client";

import type { RefObject } from "react";
import { BuildingTrace } from "@/components/interface/loading/BuildingTrace";
import { SoundToggle } from "@/components/interface/SoundToggle";
import { LOCALE_COOKIE, LOCALES, PREFIX, type Locale } from "@/i18n/config";
import { describeActivity } from "@/i18n";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { ExperienceLink } from "@/components/ui/ExperienceLink";
import { LIGHT_PATH } from "@/lib/experience-mode";
import { useExperience } from "@/store/experience";
import { openTextIndex, TEXT_INDEX_ID } from "@/lib/text-index";

interface Props {
  /** The world can be entered. */
  ready: boolean;
  /** 0..1, as the drawing shows it. */
  progress: number;
  /** What the loader says it is doing right now, as a code. */
  activity: string;
  /** The visitor is on the way in: nothing here answers any more. */
  leaving: boolean;
  enterButton: RefObject<HTMLButtonElement | null>;
  onEnter: () => void;
}

/** Remembers a language chosen by hand, for this site and for the light one. */
function rememberLocale(locale: Locale): void {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * The loading screen: the headquarters drawing itself as it arrives, the name, how much is in,
 * the three languages, the way to the light site, and — when everything is in — the way in.
 */
export function LoadingInterface({ ready, progress, activity, leaving, enterButton, onEnter }: Props) {
  const { loading: words, index, light } = useDictionary();
  const locale = useLocale();
  const percent = Math.round(progress * 100);
  const canEnter = ready || leaving;
  // No graphics card behind the canvas: say so, and point at the site that does not need one.
  const slow = useExperience((state) => state.device?.gpu === "software");

  return (
    <div className="relative flex h-full flex-col px-6 py-7 sm:px-10 sm:py-9">
      <header data-leave className="flex items-start justify-between gap-6">
        <div>
          <p className="hq-wordmark text-2xl text-paper sm:text-[1.7rem]">MilWeb</p>
          <p className="hq-label mt-3 text-smoke">{words.tag}</p>
        </div>
        <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-7">
          <nav aria-label={words.languages} className="flex" data-testid="locale-switch">
            {LOCALES.map((code) => (
              <a
                key={code}
                href={PREFIX[code] || "/"}
                hrefLang={code}
                aria-current={code === locale ? "true" : undefined}
                onClick={() => rememberLocale(code)}
                className={`hq-label inline-flex min-h-11 min-w-9 items-center justify-center border-b ${
                  code === locale ? "border-signal text-paper" : "hq-link border-transparent"
                }`}
              >
                {code}
              </a>
            ))}
          </nav>
          <SoundToggle />
          {/* Everything the building shows, as text, over this screen: no need to wait for it. */}
          <a
            href={`#${TEXT_INDEX_ID}`}
            onClick={(event) => {
              event.preventDefault();
              openTextIndex();
            }}
            className="hq-label hq-link inline-flex min-h-11 items-center"
            data-testid="open-index"
          >
            {index.open}
          </a>
          {/* The whole studio without 3D, as an editorial page of its own. */}
          <ExperienceLink to="light" href={LIGHT_PATH[locale]} className="hq-label hq-link inline-flex min-h-11 items-center" testId="open-light">
            {light.name}
          </ExperienceLink>
        </div>
      </header>

      {/* The building, as much of it as has arrived. */}
      <div data-leave className="min-h-0 flex-1 py-3 sm:px-[6%] sm:py-5">
        <BuildingTrace progress={progress} ready={canEnter} />
      </div>

      <footer data-leave className="flex items-end justify-between gap-6">
        <div aria-live="polite">
          {slow && (
            <p className="mb-4 max-w-sm text-xs leading-relaxed text-ash" data-testid="slow-notice">
              {words.slow}{" "}
              <a
                href={`#${TEXT_INDEX_ID}`}
                onClick={(event) => {
                  event.preventDefault();
                  openTextIndex();
                }}
                className="text-signal underline underline-offset-4"
              >
                {index.open}
              </a>
              {" · "}
              <ExperienceLink to="light" href={LIGHT_PATH[locale]} className="text-signal underline underline-offset-4" testId="slow-light">
                {light.name}
              </ExperienceLink>
            </p>
          )}
          <p className="hq-label text-paper" data-testid="loading-state" data-ready={canEnter}>
            {canEnter ? words.ready : words.loading}
          </p>
          <p className="mt-2.5 min-h-4 text-xs text-smoke" data-testid="loading-activity">
            {canEnter ? words.done : activity ? describeActivity(activity, locale) : words.preparing}
          </p>
          {/* Its place is kept from the start: the building must not move when the way in appears. */}
          <div className="mt-5 flex h-[3.25rem] items-center">
            {canEnter && (
              <button ref={enterButton} type="button" className="hq-action" onClick={onEnter} disabled={leaving} data-testid="enter">
                {words.enter}
                <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        </div>
        <p className="font-mono text-3xl leading-none text-signal tabular-nums sm:text-4xl">
          <span data-testid="loading-percent">{String(percent).padStart(3, "0")}</span>
          <span className="ml-1 text-sm text-smoke">%</span>
        </p>
      </footer>

      <div
        className="sr-only"
        role="progressbar"
        aria-label={words.progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      />
    </div>
  );
}
