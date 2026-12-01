"use client";

import { useEffect, useState } from "react";
import { CornerMenu } from "@/components/interface/CornerMenu";
import { GraphicsOptions } from "@/components/interface/GraphicsOptions";
import { SoundToggle } from "@/components/interface/SoundToggle";
import { Wordmark } from "@/components/ui/Wordmark";
import { curtain, dipSeconds } from "@/game/camera/curtain";
import { SHOTS, shotIndex } from "@/game/camera/shots";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useCamera } from "@/store/camera";
import { useExperience } from "@/store/experience";
import { useWorld } from "@/store/world";

const pad = (value: number) => String(value).padStart(2, "0");

/** Composed views of the building, with nobody on stage. Kept to the corners. */
export function TourOverlay() {
  const active = useExperience((state) => state.phase === "tour");
  return active ? <TourPanel /> : null;
}

function TourPanel() {
  const shot = useCamera((state) => state.shot);
  const cycle = useCamera((state) => state.cycle);
  const entranceOpen = useWorld((state) => state.entranceOpen);
  const [leaving, setLeaving] = useState(false);
  const dictionary = useDictionary();
  const words = dictionary.tour;

  const index = shotIndex(shot);
  // The camera knows the shot by its id; what is said about it is the dictionary's.
  const caption = dictionary.shots[shot];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowRight") cycle(1);
      else if (event.key === "ArrowLeft") cycle(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cycle]);

  const back = () => {
    if (leaving) return;
    setLeaving(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    curtain.dip(() => useExperience.getState().closeTour(), dipSeconds(reduced));
  };

  return (
    <>
      {/* Scrims: the captions stay legible whatever the camera is looking at. */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-36 bg-linear-to-b from-ink/70 to-transparent"
        data-scrim
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-56 bg-linear-to-t from-ink/70 to-transparent"
        data-scrim
      />

      <div
        className="hq-over-scene pointer-events-none absolute inset-0 z-20 flex flex-col justify-between px-6 py-7 sm:px-10 sm:py-9"
        data-testid="tour-overlay"
        data-shot={shot}
        data-doors={entranceOpen ? "open" : "closed"}
      >
        <header className="flex items-start justify-between gap-6">
          <div>
            <Wordmark />
            <p className="hq-label mt-3 text-smoke">{words.title}</p>
          </div>
          <div className="pointer-events-auto -mt-3 flex items-center gap-6">
            <button
              type="button"
              className="hq-label hq-link inline-flex min-h-11 items-center"
              onClick={back}
              disabled={leaving}
              data-testid="close-tour"
            >
              ← {words.back}
            </button>
            <CornerMenu label={dictionary.graphics.open} testId="graphics">
              <GraphicsOptions />
              <div className="mt-4 border-t border-line pt-3">
                <SoundToggle />
              </div>
            </CornerMenu>
          </div>
        </header>

        <footer className="flex items-end justify-between gap-6">
          <div aria-live="polite">
            <p className="hq-label text-signal">
              <span className="tabular-nums">{pad(index + 1)}</span>
              <span className="mx-2 text-ash">/</span>
              <span className="tabular-nums text-ash">{pad(SHOTS.length)}</span>
            </p>
            <p className="mt-3 font-display text-2xl font-semibold tracking-tight text-paper sm:text-3xl">
              {caption.title}
            </p>
            <p className="mt-2 max-w-xs text-sm text-ash">{caption.note}</p>
          </div>

          <nav className="pointer-events-auto flex items-center gap-2" aria-label={words.views}>
            <button
              type="button"
              className="hq-label hq-link inline-flex min-h-11 min-w-11 items-center justify-center"
              onClick={() => cycle(-1)}
              aria-label={words.previous}
              data-testid="shot-previous"
            >
              ←
            </button>
            <button
              type="button"
              className="hq-label hq-link inline-flex min-h-11 min-w-11 items-center justify-center"
              onClick={() => cycle(1)}
              aria-label={words.next}
              data-testid="shot-next"
            >
              →
            </button>
          </nav>
        </footer>
      </div>
    </>
  );
}
