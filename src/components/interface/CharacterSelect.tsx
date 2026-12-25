"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CornerMenu } from "@/components/interface/CornerMenu";
import { GraphicsOptions } from "@/components/interface/GraphicsOptions";
import { SoundToggle } from "@/components/interface/SoundToggle";
import { useKeyboard } from "@/components/interface/useKeyboard";
import { Wordmark } from "@/components/ui/Wordmark";
import { CHARACTERS, type CharacterId } from "@/data/characters";
import { VISITOR_NAME_MAX } from "@/data/visitor";
import { curtain, dipSeconds } from "@/game/camera/curtain";
import { CHARACTER_ASSETS } from "@/game/characters/contract";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useExperience } from "@/store/experience";
import { useSettings } from "@/store/settings";

const pad = (value: number) => String(value).padStart(2, "0");
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Choosing who walks in. The person on the stairs behind this panel is the choice itself:
 * picking another name puts that person there on the spot.
 */
export function CharacterSelect() {
  const active = useExperience((state) => state.phase === "select");
  // Mounted afresh on every visit to this screen, so its state starts clean each time.
  return active ? <CharacterSelectPanel /> : null;
}

function CharacterSelectPanel() {
  const dictionary = useDictionary();
  const words = dictionary.select;
  const character = useSettings((state) => state.character);
  const setCharacter = useSettings((state) => state.setCharacter);
  const visitorName = useSettings((state) => state.visitorName);
  const setVisitorName = useSettings((state) => state.setVisitorName);
  const [leaving, setLeaving] = useState(false);
  const confirm = useRef<HTMLButtonElement>(null);
  const keyboard = useKeyboard();
  /** With a phone's keyboard up there is room for whom one goes as, over it, and on it for the name and the way in: nothing else. */
  const typing = keyboard > 0;

  const provisional = CHARACTERS.some((entry) => CHARACTER_ASSETS[entry.model].provisional);

  useEffect(() => {
    confirm.current?.focus({ preventScroll: true });
  }, []);

  const step = useCallback(
    (delta: number) => {
      const index = CHARACTERS.findIndex((entry) => entry.id === useSettings.getState().character);
      const next = CHARACTERS[(index + delta + CHARACTERS.length) % CHARACTERS.length]!;
      setCharacter(next.id);
    },
    [setCharacter],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      // Inside the list the radios handle the arrows themselves.
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") step(1);
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") step(-1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  // Both ways out change what stands on stage, so both happen behind the curtain.
  const leave = (commit: () => void) => {
    if (leaving) return;
    setLeaving(true);
    curtain.dip(commit, dipSeconds(reducedMotion()));
  };

  return (
    <div
      className="hq-over-scene pointer-events-none absolute inset-0 z-20 flex flex-col justify-between px-6 py-7 sm:px-10 sm:py-9"
      style={typing ? { paddingBottom: keyboard } : undefined}
      data-testid="character-select"
      data-character={character}
      data-typing={typing}
    >
      <div
        className="pointer-events-none absolute inset-y-0 left-0 -z-10 hidden w-[40rem] bg-linear-to-r from-ink/95 via-ink/75 to-transparent sm:block"
        data-scrim
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[31rem] bg-linear-to-t from-ink/95 from-30% via-ink/75 via-80% to-transparent sm:hidden"
        data-scrim
      />
      {/* Upright, the header lies over the lit concrete above the portal. */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-36 bg-linear-to-b from-ink/85 via-ink/55 to-transparent sm:hidden"
        data-scrim
      />

      <header className="flex items-start justify-between gap-6">
        <div>
          <Wordmark />
          {/* Who this is and what they do, in a sentence: until 24 Dec 2026 the version of a prototype was written here. */}
          <p className="mt-3 max-w-[15rem] text-sm leading-relaxed text-paper/80 sm:max-w-[19rem]" data-testid="select-promise">
            {words.promise}
          </p>
        </div>
        <div className="pointer-events-auto -mt-3">
          <CornerMenu label={dictionary.graphics.open} testId="graphics">
            <GraphicsOptions />
            <div className="mt-4 border-t border-line pt-3">
              <SoundToggle />
            </div>
          </CornerMenu>
        </div>
      </header>

      <section
        className={`pointer-events-auto ${typing ? "-ml-6 w-[calc(100%+3rem)] bg-ink/90 px-6 pb-3 pt-4 sm:ml-0 sm:w-[26rem]" : "w-full sm:max-w-sm"}`}
        aria-labelledby="hq-select-title"
      >
        <p className={typing ? "sr-only" : "hq-label text-paper"} id="hq-select-title">
          {words.title}
        </p>

        <div className={`mt-4 sm:mt-6 ${typing ? "hidden" : ""}`} role="radiogroup" aria-labelledby="hq-select-title">
          {CHARACTERS.map((entry, index) => {
            const chosen = entry.id === character;
            return (
              <label
                key={entry.id}
                className={`flex cursor-pointer items-baseline gap-4 border-l py-2.5 pl-4 transition-colors sm:py-3.5 ${
                  chosen ? "border-signal" : "border-line"
                }`}
                data-testid={`character-${entry.id}`}
              >
                <input
                  type="radio"
                  name="hq-character"
                  value={entry.id}
                  checked={chosen}
                  onChange={() => setCharacter(entry.id as CharacterId)}
                  className="peer sr-only"
                />
                <span className={`hq-label tabular-nums ${chosen ? "text-signal" : "text-smoke"}`}>
                  {pad(index + 1)}
                </span>
                <span className="peer-focus-visible:underline">
                  <span
                    className={`block font-display text-xl font-semibold tracking-tight transition-colors sm:text-2xl ${
                      chosen ? "text-paper" : "text-ash"
                    }`}
                  >
                    {entry.name}
                  </span>
                  <span className={`mt-0.5 block text-sm ${chosen ? "text-ash" : "hidden text-smoke sm:block"}`}>
                    {dictionary.characters[entry.id].line}
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        {/* What to be called: the receptionist says it, and the office's message starts with it.
            Optional, and kept in this browser only. Enter walks in, as on the button. */}
        <form
          className={typing ? "" : "mt-5 sm:mt-7"}
          onSubmit={(event) => {
            event.preventDefault();
            leave(() => useExperience.getState().startPlaying());
          }}
        >
          <label className="hq-label block text-paper" htmlFor="hq-visitor-name">
            {words.name.label}
          </label>
          <input
            id="hq-visitor-name"
            type="text"
            name="given-name"
            value={visitorName}
            onChange={(event) => setVisitorName(event.target.value)}
            placeholder={words.name.placeholder}
            maxLength={VISITOR_NAME_MAX}
            autoComplete="given-name"
            autoCapitalize="words"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            disabled={leaving}
            aria-describedby="hq-visitor-name-hint"
            className="mt-2.5 block h-11 w-full max-w-[17rem] border-b border-line-strong bg-transparent font-display text-lg font-semibold tracking-tight text-paper placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-smoke focus:border-signal focus:outline-none"
            data-testid="visitor-name"
          />
          <p className={`mt-2 max-w-xs text-xs leading-relaxed text-smoke ${typing ? "sr-only" : ""}`} id="hq-visitor-name-hint">
            {words.name.hint}
          </p>
        </form>

        <div className={`flex flex-wrap items-center gap-x-8 gap-y-3 ${typing ? "mt-4" : "mt-6 sm:mt-8"}`}>
          <button
            ref={confirm}
            type="button"
            className="hq-action"
            style={{ textShadow: "none" }}
            disabled={leaving}
            onClick={() => leave(() => useExperience.getState().startPlaying())}
            data-testid="start-playing"
          >
            {words.start}
            <span aria-hidden="true">→</span>
          </button>
          <button
            type="button"
            className={`hq-label hq-link min-h-11 items-center ${typing ? "hidden" : "inline-flex"}`}
            disabled={leaving}
            onClick={() => leave(() => useExperience.getState().openTour())}
            data-testid="open-tour"
          >
            {words.tour}
          </button>
        </div>

        {provisional && (
          <p className="mt-5 max-w-xs text-xs leading-relaxed text-smoke sm:mt-7" data-testid="provisional-note">
            {words.provisional}
          </p>
        )}
      </section>
    </div>
  );
}
