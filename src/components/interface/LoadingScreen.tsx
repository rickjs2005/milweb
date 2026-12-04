"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";
import { LoadingInterface } from "@/components/interface/LoadingInterface";
import { useShownProgress } from "@/components/interface/loading/useShownProgress";
import { isOnStage, useExperience } from "@/store/experience";
import { audio } from "@/game/audio/AudioEngine";
import { useIntro } from "@/store/intro";
import { isTextIndexOpen } from "@/lib/text-index";

gsap.registerPlugin(useGSAP);

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The loading screen, as far as React is concerned: it covers the world until the visitor
 * goes in, and shows the real progress of the download as a drawing of the building. There is
 * no film in front of the headquarters any more: when the loading ends, so does this.
 */
export function LoadingScreen() {
  const phase = useExperience((state) => state.phase);
  const activity = useExperience((state) => state.activity);
  const progress = useExperience((state) => state.progress);
  const enter = useExperience((state) => state.enter);

  const root = useRef<HTMLDivElement>(null);
  const enterButton = useRef<HTMLButtonElement>(null);
  const [dismissed, setDismissed] = useState(false);
  const [going, setGoing] = useState(false);
  const [instant] = useState(() => typeof window !== "undefined" && reducedMotion());

  const ready = phase === "ready";
  // Past "ready" the screen lifts off whatever came next (normally the character selection).
  const leaving = isOnStage(phase);
  const shown = useShownProgress(ready || leaving ? 1 : progress, instant);

  // The world behind is completely covered: it need not draw until this screen starts to lift.
  useEffect(() => {
    useIntro.getState().reset();
  }, []);

  useEffect(() => {
    // Not out of the page of text, if the visitor is reading it: the way in waits for them.
    if (ready && !isTextIndexOpen()) enterButton.current?.focus({ preventScroll: true });
  }, [ready]);

  const goIn = useCallback(() => {
    if (going) return;
    setGoing(true);
    // Going in is the gesture the sound was waiting for, and has a sound of its own.
    audio.unlock();
    audio.arrive();
    enter();
  }, [going, enter]);

  useGSAP(
    () => {
      if (!leaving) return;
      // The scene underneath has to be drawing before this screen starts to thin.
      useIntro.getState().set({ covering: false });
      const reduced = reducedMotion();
      gsap
        .timeline({ onComplete: () => setDismissed(true) })
        .to("[data-leave]", { opacity: 0, duration: reduced ? 0.01 : 0.35, ease: "power2.in" })
        .to(root.current, { opacity: 0, duration: reduced ? 0.25 : 0.9, ease: "power2.inOut" }, reduced ? 0 : 0.1);
    },
    { dependencies: [leaving], scope: root },
  );

  if (phase === "error" || phase === "unsupported" || dismissed) return null;

  return (
    <div
      ref={root}
      className="absolute inset-0 z-30 overflow-hidden bg-ink"
      data-testid="loading-screen"
      style={leaving ? { pointerEvents: "none" } : undefined}
    >
      <LoadingInterface
        ready={ready}
        progress={shown}
        activity={activity}
        leaving={leaving || going}
        enterButton={enterButton}
        onEnter={goIn}
      />
    </div>
  );
}
