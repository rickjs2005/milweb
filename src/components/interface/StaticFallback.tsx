"use client";

import { Wordmark } from "@/components/ui/Wordmark";
import { ExperienceLink } from "@/components/ui/ExperienceLink";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { LIGHT_PATH } from "@/lib/experience-mode";
import { TEXT_INDEX_ID } from "@/lib/text-index";
import { useExperience } from "@/store/experience";
import type { ReactNode } from "react";

/**
 * Shown when the device cannot run WebGL 2. The backdrop is a still of the real scene
 * (public/poster-exterior.webp), so the visitor at least sees the building they cannot walk
 * into; under it comes everything the building shows, as a page of text (`children`: the
 * SiteIndex the server wrote), with a link down to it.
 */
export function StaticFallback({ children }: { children?: ReactNode }) {
  const phase = useExperience((state) => state.phase);
  const { fallback: words, brand, light } = useDictionary();
  const locale = useLocale();
  if (phase !== "unsupported") return null;

  return (
    <div
      className="absolute inset-0 z-40 touch-pan-y overflow-y-auto bg-ink bg-cover bg-center bg-fixed px-6 py-7 sm:px-10 sm:py-9"
      style={{
        backgroundImage:
          "linear-gradient(rgb(16 15 14 / 0.72), rgb(16 15 14 / 0.86)), url(/poster-exterior.webp)",
      }}
      data-testid="static-fallback"
    >
      <div className="flex min-h-full flex-col justify-between">
      <p className="hq-label text-smoke">{brand.tag}</p>

      <div className="py-10">
        <Wordmark variant="monument" />
        <div className="mt-10 h-px w-full bg-line" />
        <p className="mt-8 max-w-md text-lg text-ash">{words.message}</p>
        {/* What this device can show: the studio's Light version, or everything as text below. */}
        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
          <ExperienceLink to="light" href={LIGHT_PATH[locale]} className="hq-action" testId="fallback-light">
            {light.name}
            <span aria-hidden="true">↗</span>
          </ExperienceLink>
          <a href={`#${TEXT_INDEX_ID}`} className="hq-label hq-link inline-flex min-h-11 items-center" data-testid="fallback-open">
            {words.open} ↓
          </a>
        </div>
      </div>

      <p className="hq-label text-smoke">{words.tip}</p>
      </div>
      {/* The page of text has this id only here: while the device can run the scene it lives in Experience. */}
      {children && (
        <div id={TEXT_INDEX_ID} className="mt-16 border-t border-line pt-12 pb-10">
          {children}
        </div>
      )}
    </div>
  );
}
