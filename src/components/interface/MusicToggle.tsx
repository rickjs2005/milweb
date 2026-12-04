"use client";

import { MUSIC } from "@/data/music";
import { audio } from "@/game/audio/AudioEngine";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useSettings } from "@/store/settings";
import { MusicCredit } from "./MusicCredit";

/**
 * The visitor's switch for the music alone, with the recording's credit under it, as its licence
 * asks. Nothing while there is no music, or while the sound itself is off: then the sound's
 * switch is the one that matters.
 */
export function MusicToggle({ className = "" }: { className?: string }) {
  const sound = useSettings((state) => state.sound);
  const music = useSettings((state) => state.music);
  const setMusic = useSettings((state) => state.setMusic);
  const words = useDictionary().music;

  if (!MUSIC || !sound) return null;

  return (
    <div className={className}>
      <button
        type="button"
        role="switch"
        aria-checked={music}
        aria-label={words.label}
        className="hq-label hq-link inline-flex min-h-11 items-center gap-2.5"
        onClick={() => {
          // Told here and now: the recording may have to start inside this click.
          setMusic(!music);
          audio.setMusicEnabled(!music);
          audio.unlock();
        }}
        data-testid="music-toggle"
        data-music={music ? "on" : "off"}
      >
        <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 ${music ? "bg-signal" : "border border-smoke"}`} />
        <span>{words.label}</span>
        <span className={music ? "text-paper" : "text-smoke"}>{music ? words.on : words.off}</span>
      </button>
      <MusicCredit label={words.credit} className="pb-2 text-xs text-smoke" testId="music-credit" />
    </div>
  );
}
