"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { CharacterSelect } from "@/components/interface/CharacterSelect";
import { LoadingScreen } from "@/components/interface/LoadingScreen";
import { PlayHud } from "@/components/interface/PlayHud";
import { SceneCurtain } from "@/components/interface/SceneCurtain";
import { SceneError } from "@/components/interface/SceneError";
import { StaticFallback } from "@/components/interface/StaticFallback";
import { TourOverlay } from "@/components/interface/TourOverlay";
import { audio } from "@/game/audio/AudioEngine";
import { curtain } from "@/game/camera/curtain";
import { SHOTS } from "@/game/camera/shots";
import { classifyGpu, parseQualityParam, resolveTier } from "@/game/quality/detect";
import { preloadExterior } from "@/game/world/exterior/preload";
import { readReviewSeat } from "@/game/camera/seatView";
import { cameBack, LIGHT_PATH, rememberedExperience, rememberExperience } from "@/lib/experience-mode";
import { probeWebGL } from "@/lib/webgl";
import { useCamera } from "@/store/camera";
import { isOnStage, useExperience } from "@/store/experience";
import { DICTIONARIES } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { closeTextIndex, TEXT_INDEX_ID } from "@/lib/text-index";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";

// three.js, R3F and the whole world live in this chunk; nothing 3D is in the first load.
const ExperienceCanvas = dynamic(() => import("./ExperienceCanvas"), { ssr: false });

/**
 * @param children the building as a page of text (SiteIndex), written by the server. While the
 *   scene runs it is there for whoever reads the page instead of seeing it; where there is no
 *   3D it is what the fallback shows.
 */
export function Experience({ locale, children }: { locale: Locale; children?: ReactNode }) {
  const phase = useExperience((state) => state.phase);
  const attempt = useExperience((state) => state.attempt);
  const activeTier = useSettings((state) => state.activeTier);
  const gpu = useExperience((state) => state.device?.gpu);
  const entranceOpen = useWorld((state) => state.entranceOpen);
  const surface = useRef<HTMLElement>(null);
  const sound = useSettings((state) => state.sound);
  const music = useSettings((state) => state.music);
  const audioState = useSyncExternalStore(
    audio.subscribe,
    () => audio.state,
    () => "locked" as const,
  );

  // The sound follows the visitor's switch, goes quiet with the tab, and starts with the first
  // thing the visitor does: a browser lets a page be heard for nothing less than a gesture.
  useEffect(() => {
    audio.setEnabled(sound);
  }, [sound]);
  useEffect(() => {
    audio.setMusicEnabled(music);
  }, [music]);
  useEffect(() => {
    const onVisibility = () => audio.setHidden(document.hidden);
    const onSwitch = (target: EventTarget | null) => target instanceof Element && target.closest('[data-testid="sound-toggle"]') !== null;
    // A finger going down is not a gesture for a browser; a finger coming up is. The switch
    // itself is left alone here: it unlocks the sound, or not, by its own rules.
    const onPointerUp = (event: PointerEvent) => {
      if (!onSwitch(event.target)) audio.unlock();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const typing =
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName));
      // M is the sound, everywhere: a page that makes a sound owes a key that stops it.
      if (event.code === "KeyM" && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const next = !useSettings.getState().sound;
        useSettings.getState().setSound(next);
        audio.setEnabled(next);
        if (next) audio.unlock();
        return;
      }
      if (!onSwitch(event.target)) audio.unlock();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      audio.dispose();
    };
  }, []);

  useEffect(() => {
    // Whoever chose the Light version last time is taken to it before anything of the building
    // is asked for. Its own link back says "immersive" first, so this never sends them round.
    // Come back to with the browser's own button, the building is what they want now.
    if (rememberedExperience() === "light") {
      if (!cameBack()) {
        window.location.replace(LIGHT_PATH[locale]);
        return;
      }
      rememberExperience("immersive");
    }
    const report = probeWebGL();
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;

    // ?quality=high and ?shot=signage: one-visit overrides for review and testing.
    const params = new URLSearchParams(window.location.search);
    useSettings.getState().setTierOverride(parseQualityParam(params.get("quality")));
    const requestedShot = SHOTS.find((shot) => shot.id === params.get("shot"));
    if (requestedShot) useCamera.getState().setShot(requestedShot.id);
    // #look=…: a camera placed by hand on a floor, for the same purposes (camera/seatView.ts).
    const look = () => readReviewSeat(window.location.hash);
    look();
    window.addEventListener("hashchange", look);
    const forget = () => window.removeEventListener("hashchange", look);

    const device = {
      gpu: classifyGpu(report.renderer),
      coarsePointer: window.matchMedia("(pointer: coarse)").matches,
      deviceMemory: memory,
    };
    useExperience.getState().begin({ supported: report.supported, device });
    // The building's files set off now, while the scene's script is still on its way: the same
    // tier the canvas will pick when it mounts (see ExperienceCanvas), so the same files.
    if (report.supported) {
      const { tierOverride, quality } = useSettings.getState();
      preloadExterior(tierOverride ?? resolveTier(quality, device));
    }
    return forget;
    // The page's language never changes while it is open: this runs once.
  }, [locale]);

  // An error can strike mid-dip: never leave the stage black behind the error screen.
  useEffect(() => {
    if (phase === "error" || phase === "loading") curtain.clear();
  }, [phase]);

  const sceneMounted = phase === "loading" || phase === "ready" || isOnStage(phase);

  return (
    <LocaleProvider locale={locale}>
      <main
        ref={surface}
        className="fixed inset-0 touch-none overflow-hidden bg-ink"
        data-phase={phase}
        data-tier={activeTier ?? undefined}
        data-gpu={gpu}
        data-entrance={entranceOpen ? "open" : "closed"}
        data-audio={audioState}
      >
        {sceneMounted && <ExperienceCanvas key={attempt} />}
        <SceneCurtain />
        <CharacterSelect />
        <TourOverlay />
        <PlayHud surface={surface} />
        <LoadingScreen key={`loading-${attempt}`} />
        <SceneError />
        <StaticFallback>{children}</StaticFallback>
        {/* Last in the page's order: the keyboard reaches the building's own controls first. It
          shows itself while the focus is in it; the "text version" links put the focus there. */}
        {phase !== "unsupported" && (
          <div
            className="hq-index"
            id={TEXT_INDEX_ID}
            tabIndex={-1}
            role="region"
            aria-label={DICTIONARIES[locale].index.open}
            data-testid="text-index"
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              closeTextIndex();
            }}
          >
            {/* Pinned over the text, its ground covering the page's top margin too (the 2.5rem of
                `.hq-index:focus-within`), so nothing reads through above it. Without JavaScript
                there is no building to go back to: HomePage's <noscript> hides it. */}
            <div className="hq-index-bar sticky -top-10 z-10 -mt-10 flex w-full justify-end bg-ink pt-8 pb-2">
              <div className="mx-auto flex w-full max-w-3xl justify-end">
                <button
                  type="button"
                  className="hq-label hq-link inline-flex min-h-11 items-center"
                  onClick={closeTextIndex}
                  data-testid="index-close"
                >
                  {DICTIONARIES[locale].index.close} <span aria-hidden="true">&nbsp;×</span>
                </button>
              </div>
            </div>
            {children}
          </div>
        )}
      </main>
    </LocaleProvider>
  );
}
