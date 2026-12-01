"use client";

import { clipBySlug } from "@/data/portfolio";
import { playerInput } from "@/game/input/InputState";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";

/**
 * What the key would do right now, said in one line at the foot of the screen: there is at most
 * one thing within reach. With a keyboard it names the key; on a touch screen it is the button.
 * Clicking it works everywhere.
 */
export function InteractPrompt({ touch }: { touch: boolean }) {
  const target = useInteraction((state) => state.target);
  const film = useInteraction((state) => state.film);
  const open = useInteraction((state) => state.panel !== null);
  const { interact, film: filmWords } = useDictionary();
  const locale = useLocale();

  const playing = film ? clipBySlug(film) : undefined;
  const label = target
    ? target.kind === "clip" && target.slug === film
      ? interact.stopFilm
      : interact.prompts[target.kind]
    : null;

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center gap-3 px-6 ${touch ? "bottom-44" : "bottom-24"}`}
      aria-live="polite"
    >
      {playing && !open && (
        <p className="hq-label hq-over-scene text-ash" data-testid="film-caption" data-film={playing.slug}>
          {filmWords.playing(playing.title[locale])}
        </p>
      )}
      {label && target && !open && (
        <button
          type="button"
          className="pointer-events-auto inline-flex min-h-12 items-center gap-4 border border-line-strong bg-ink/70 px-5 text-sm text-paper backdrop-blur-sm transition-colors hover:border-signal focus-visible:border-signal"
          onClick={() => playerInput.pressInteract()}
          data-testid="interact-prompt"
          data-kind={target.kind}
          data-target={target.id}
        >
          {touch ? (
            <span className="hq-label text-signal">{interact.button}</span>
          ) : (
            <kbd className="border border-signal-deep px-2 py-1 font-mono text-xs text-signal">{interact.key}</kbd>
          )}
          <span>{label}</span>
        </button>
      )}
    </div>
  );
}
