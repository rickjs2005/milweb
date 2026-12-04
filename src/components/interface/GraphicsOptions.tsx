"use client";

import { useEffect, useRef } from "react";
import { QUALITY_PREFERENCES } from "@/game/quality/profiles";
import { renderTelemetry } from "@/game/quality/telemetry";
import { HTML_LANG } from "@/i18n/config";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useSettings } from "@/store/settings";

/** Graphics quality, plus the live frame rate so a choice can be judged on the spot. */
export function GraphicsOptions() {
  const quality = useSettings((state) => state.quality);
  const activeTier = useSettings((state) => state.activeTier);
  const override = useSettings((state) => state.tierOverride);
  const setQuality = useSettings((state) => state.setQuality);
  const stats = useRef<HTMLSpanElement>(null);
  const words = useDictionary().graphics;
  const locale = useLocale();

  useEffect(() => {
    const update = () => {
      if (!stats.current) return;
      const fps = renderTelemetry.fps > 0 ? Math.round(renderTelemetry.fps) : null;
      // The number is written the way the language writes it: 1.25 or 1,25.
      const pixelRatio = renderTelemetry.dpr.toLocaleString(HTML_LANG[locale], {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      stats.current.textContent = words.stats(fps, pixelRatio);
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [words, locale]);

  return (
    <>
      <fieldset>
        <legend className="hq-label text-smoke">{words.title}</legend>
        <div className="mt-3">
          {QUALITY_PREFERENCES.map((option) => (
            <label
              key={option}
              className="flex cursor-pointer items-baseline justify-between gap-4 border-t border-line py-3 first:border-t-0"
            >
              <input
                type="radio"
                name="hq-quality"
                value={option}
                checked={!override && quality === option}
                onChange={() => setQuality(option)}
                className="peer sr-only"
              />
              <span className="text-ash transition-colors peer-checked:text-signal peer-focus-visible:underline">
                {words.options[option].label}
              </span>
              <span className="hq-label text-smoke">
                {option === "auto" && quality === "auto" && activeTier
                  ? words.running(words.tiers[activeTier])
                  : words.options[option].note}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className="hq-label mt-2 border-t border-line pt-4 text-smoke">
        {override && <span className="mb-2 block text-signal">{words.override(words.tiers[override])}</span>}
        <span ref={stats} data-testid="render-stats" />
      </p>
    </>
  );
}
