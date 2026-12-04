"use client";

import { audio } from "@/game/audio/AudioEngine";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useSettings } from "@/store/settings";

/**
 * The visitor's switch for the building's sound: on the loading screen, before anything can be
 * heard, and in every menu after it. The choice is remembered. Turning it on is itself the
 * gesture a browser asks for before it lets a page make a sound.
 */
export function SoundToggle({ className = "" }: { className?: string }) {
  const sound = useSettings((state) => state.sound);
  const setSound = useSettings((state) => state.setSound);
  const words = useDictionary().sound;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={sound}
      aria-label={words.label}
      aria-keyshortcuts="M"
      className={`hq-label hq-link inline-flex min-h-11 items-center gap-2.5 ${className}`}
      onClick={() => {
        // The engine is told here and now, not after the next render: the unlock that follows
        // has to happen inside this click.
        setSound(!sound);
        audio.setEnabled(!sound);
        if (!sound) audio.unlock();
      }}
      data-testid="sound-toggle"
      data-sound={sound ? "on" : "off"}
    >
      <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 ${sound ? "bg-signal" : "border border-smoke"}`} />
      <span>{words.label}</span>
      <span className={sound ? "text-paper" : "text-smoke"}>{sound ? words.on : words.off}</span>
    </button>
  );
}
