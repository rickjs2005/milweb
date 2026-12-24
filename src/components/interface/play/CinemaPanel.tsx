"use client";

import { useEffect, useRef, useState } from "react";
import { CLIPS, clipBySlug, FILM_SECTIONS, FILMS, OFFICE, type Clip } from "@/data/portfolio";
import { filmClock, frameAt, frameNumber, runtime, timecode } from "@/game/world/floors/film";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { useCrew } from "@/store/crew";
import { Answers, Saying } from "./CrewParts";
import { PanelShell } from "./PanelShell";

const two = (value: number) => String(value).padStart(2, "0");

/** A button of the bar: a square of the line's colour, its word for whoever cannot see the mark. */
const control =
  "inline-flex min-h-11 min-w-11 items-center justify-center border border-line px-3 font-mono text-sm text-paper transition-colors hover:border-signal hover:text-signal focus-visible:border-signal focus-visible:text-signal";

/**
 * How far into the film it is: a bar that can be moved, the time, and the frame on screen of all
 * its frames. Kept in step with the screen by the browser's own frames, not by React: it reads
 * the room's clock and writes straight into the page.
 */
function FilmProgress({ clip, seek, frameWord }: { clip: Clip; seek: string; frameWord: string }) {
  const range = useRef<HTMLInputElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const frame = useRef<HTMLSpanElement>(null);
  const holding = useRef(false);

  useEffect(() => {
    let id = 0;
    const tick = () => {
      const duration = filmClock.duration || clip.duration || 0;
      const at = filmClock.slug === clip.slug ? filmClock.time : 0;
      const bar = range.current;
      if (bar && !holding.current) {
        bar.max = String(duration);
        bar.value = String(at);
        bar.style.setProperty("--along", `${duration > 0 ? (at / duration) * 100 : 0}%`);
        bar.dataset.time = at.toFixed(1);
      }
      if (time.current) time.current.textContent = `${timecode(at)} / ${timecode(duration)}`;
      if (frame.current && clip.fps && clip.frames) {
        frame.current.textContent = `${frameWord} ${frameNumber(frameAt(at, clip.fps, clip.frames), clip.frames)} / ${clip.frames} · ${clip.fps} fps`;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [clip, frameWord]);

  return (
    <div>
      <input
        ref={range}
        type="range"
        min={0}
        step={0.05}
        defaultValue={0}
        aria-label={seek}
        className="hq-seek block w-full"
        onPointerDown={() => {
          holding.current = true;
        }}
        onPointerUp={() => {
          holding.current = false;
        }}
        onChange={(event) => {
          filmClock.seek = Number(event.currentTarget.value);
          event.currentTarget.style.setProperty("--along", `${(Number(event.currentTarget.value) / Number(event.currentTarget.max || 1)) * 100}%`);
        }}
        data-testid="film-seek"
      />
      <div className="mt-2 flex flex-wrap justify-between gap-x-4 font-mono text-xs">
        <span ref={time} className="text-paper" data-testid="film-time" />
        <span ref={frame} className="text-smoke" data-testid="film-frame" />
      </div>
    </div>
  );
}

/**
 * The whole programme, by its parts: every film, its number and how long it runs; the one on is
 * marked, and choosing another puts it on. It scrolls within the bar.
 */
function Programme({ current, onChoose, words }: { current: string; onChoose: (slug: string) => void; words: { sections: Record<string, string>; programme: string } }) {
  const locale = useLocale();
  const list = useRef<HTMLDivElement>(null);
  // The film on is in view when the list opens.
  useEffect(() => {
    list.current?.querySelector<HTMLElement>("[aria-current='true']")?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div ref={list} className="max-h-[38vh] overflow-y-auto border-t border-line pt-3 md:max-h-[30vh]" data-testid="film-programme">
      <div className="grid gap-x-6 gap-y-4 md:grid-cols-4">
        {FILM_SECTIONS.map((section) => {
          const films = CLIPS.filter((clip) => clip.section === section);
          if (films.length === 0) return null;
          return (
            <section key={section}>
              <h3 className="hq-label text-signal">
                {words.sections[section]} · {two(films.length)}
              </h3>
              <ul className="mt-2 space-y-1">
                {films.map((clip) => {
                  const on = clip.slug === current;
                  return (
                    <li key={clip.slug}>
                      <button
                        type="button"
                        onClick={() => onChoose(clip.slug)}
                        aria-current={on}
                        className={`flex min-h-9 w-full items-baseline gap-2 text-left text-sm transition-colors hover:text-signal focus-visible:text-signal ${on ? "text-signal" : "text-ash"}`}
                        data-testid={`programme-${clip.slug}`}
                      >
                        <span className="font-mono text-xs text-smoke">{two(CLIPS.indexOf(clip) + 1)}</span>
                        <span className="flex-1 truncate">{clip.title[locale]}</span>
                        <span className="font-mono text-xs text-smoke">{runtime(clip.duration)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/**
 * What Andre has to say over a film that is held, and what is heard of it twice: nothing while it plays.
 * And, where the browser would not play it, that — so that nothing looks as if it were playing.
 */
function FilmTalk() {
  const { crew: words } = useDictionary().studio;
  const hearing = useCrew((state) => state.hearing);
  const test = useCrew((state) => state.test);
  const blocked = useCrew((state) => state.blocked);
  const { startTest, refuseSound, endTest } = useCrew.getState();
  if (blocked)
    return (
      <p className="mb-4 border-l-2 border-signal pl-3 text-sm text-paper" role="status" data-testid="film-blocked">
        {words.blocked}
      </p>
    );
  if (test)
    return (
      <div className="mb-4 flex flex-wrap items-center gap-4 border-l-2 border-signal pl-3" data-testid="sound-test" data-phase={test.phase}>
        <p className="text-base font-semibold text-paper" aria-live="polite">
          {words.test[test.phase]}
        </p>
        <Answers answers={[{ id: "stop", label: words.options.stop, onChoose: endTest }]} testId="sound" />
      </div>
    );
  if (!hearing) return null;
  return (
    <div className="mb-4 flex flex-wrap items-end gap-x-8 gap-y-3 border-l-2 border-signal pl-3" data-testid="sound-offer">
      <Saying who="andre" testId="sound-line">
        {words.lines.sound}
      </Saying>
      <Answers
        answers={[
          { id: "hear", label: words.options.hear, onChoose: startTest },
          { id: "no", label: words.options.notNow, onChoose: refuseSound },
        ]}
        testId="sound"
      />
    </div>
  );
}

/**
 * Whoever sits in the cinema of the media floor: a bar along the foot of the screen, under the
 * big screen and its boards. What is on, and what it is; how far into it, frame by frame; the
 * film before and after, holding it, its sound; and the light site's own call under these films.
 * The programme goes on by itself; Escape gets up.
 */
export function CinemaPanel() {
  const film = useInteraction((state) => state.film);
  const paused = useInteraction((state) => state.paused);
  const nextFilm = useInteraction((state) => state.nextFilm);
  const chooseFilm = useInteraction((state) => state.chooseFilm);
  const [browsing, setBrowsing] = useState(false);
  const setPaused = useInteraction((state) => state.setPaused);
  const sound = useSettings((state) => state.sound);
  const setSound = useSettings((state) => state.setSound);
  const { film: words, sound: soundWords, walls, studio } = useDictionary();
  const testing = useCrew((state) => state.test !== null);
  const locale = useLocale();
  const clip = film ? clipBySlug(film) : undefined;

  // The arrows change the film, the space bar holds it — except where they are a field's own.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement | null;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        if (at?.closest?.("input")) return;
        event.preventDefault();
        nextFilm(event.key === "ArrowRight" ? 1 : -1);
      } else if (event.key === " ") {
        if (at?.closest?.("button, a, input")) return;
        event.preventDefault();
        setPaused(!useInteraction.getState().paused);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nextFilm, setPaused]);

  if (!clip) return null;
  const index = CLIPS.indexOf(clip);
  const whatsapp = `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent(FILMS.call.message[locale])}`;

  return (
    <PanelShell
      label={`${words.onNow} · ${two(index + 1)} / ${two(CLIPS.length)} · ${words.sections[clip.section]}`}
      title={clip.title[locale]}
      testId="cinema-panel"
      layout="bar"
      scene
    >
      <FilmTalk />
      <div
        className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,0.75fr)] md:gap-8"
        data-testid="film-caption"
        data-film={clip.slug}
        data-paused={paused}
      >
        <div>
          {clip.unofficial && (
            <p className="hq-label mb-1 text-signal" data-testid="film-concept">
              {walls.concept}
            </p>
          )}
          <p className="line-clamp-2 text-sm leading-relaxed text-ash md:line-clamp-3">{clip.description[locale]}</p>
          {clip.tags.length > 0 && (
            <p className="hq-label mt-2 text-smoke">
              {FILMS.madeWith[locale]} · <span className="text-paper">{clip.tags.map((tag) => tag[locale]).join(" · ")}</span>
            </p>
          )}
          {!clip.sound && <p className="hq-label mt-1 text-smoke">{words.silent}</p>}
          {/* Whoever works here, over the film: it is held, and goes on from there. */}
          <div className="mt-2 flex flex-wrap gap-x-5">
            <button type="button" className="hq-label hq-link min-h-11" onClick={() => useCrew.getState().askMade(clip.slug)} data-testid="film-made">
              {studio.crew.options.made}
            </button>
            <button type="button" className="hq-label hq-link min-h-11" onClick={() => useCrew.getState().callTeam()} data-testid="film-team">
              {studio.crew.call}
            </button>
          </div>
        </div>

        <div>
          <FilmProgress clip={clip} seek={words.seek} frameWord={words.frame} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className={control} onClick={() => nextFilm(-1)} aria-label={words.previous} data-testid="film-previous">
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              className={control}
              onClick={() => setPaused(!paused)}
              aria-label={paused ? words.play : words.pause}
              data-autofocus=""
              data-testid="film-pause"
            >
              <span aria-hidden="true">{paused ? "▶" : "❚❚"}</span>
            </button>
            <button type="button" className={control} onClick={() => nextFilm(1)} aria-label={words.next} data-testid="film-next">
              <span aria-hidden="true">›</span>
            </button>
            <button
              type="button"
              className={`${control} hq-label`}
              aria-expanded={browsing}
              onClick={() => setBrowsing(!browsing)}
              data-testid="film-programme-toggle"
            >
              {words.programme} · {two(CLIPS.length)}
            </button>
            <button
              type="button"
              className={`${control} hq-label`}
              aria-pressed={sound}
              disabled={testing}
              onClick={() => setSound(!sound)}
              data-testid="film-sound"
            >
              {soundWords.label} · {sound ? soundWords.on : soundWords.off}
            </button>
          </div>
          <p className="hq-label mt-2 hidden text-smoke md:block">{words.keys}</p>
        </div>

        <div className="border-t border-line pt-3 md:border-l md:border-t-0 md:pl-6 md:pt-0">
          <p className="text-sm leading-snug text-paper">{FILMS.call.title[locale]}</p>
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hq-action mt-3" data-testid="cinema-whatsapp">
            {FILMS.call.button[locale]} <span aria-hidden="true">↗</span>
          </a>
          {/* The skill the films are made with, public on GitHub. */}
          <p className="hq-label mt-3 text-smoke">{words.skill}</p>
          <a href={FILMS.skill.url} target="_blank" rel="noopener noreferrer" className="hq-link mt-1 inline-flex min-h-9 items-center text-sm text-paper" data-testid="cinema-skill">
            {FILMS.skill.name} · {words.skillLink} <span aria-hidden="true">&nbsp;↗</span>
          </a>
        </div>
      </div>
      {/* Chosen, the film goes on and the list closes: the screen is what is to be seen. */}
      {browsing && (
        <Programme
          current={clip.slug}
          onChoose={(slug) => {
            chooseFilm(slug);
            setBrowsing(false);
          }}
          words={words}
        />
      )}
    </PanelShell>
  );
}
