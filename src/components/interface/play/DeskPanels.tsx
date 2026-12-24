"use client";

import { useEffect, useState } from "react";
import { walkBySlug, WALKS } from "@/data/portfolio";
import { muteFilm, seekFilm } from "@/game/world/floors/film";
import { askFor, walkLink } from "@/game/world/floors/studio/link";
import type { Locale } from "@/i18n/config";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { ExcerptBar } from "./StudioDock";
import { PanelShell } from "./PanelShell";

const button =
  "inline-flex min-h-11 items-center justify-center gap-2 border border-line-strong px-4 text-sm text-paper transition-colors hover:border-signal hover:text-signal focus-visible:border-signal focus-visible:text-signal aria-pressed:border-signal aria-pressed:bg-signal/15 aria-pressed:text-paper";

/** The same, small: a row of them on one line. */
const chip =
  "inline-flex min-h-9 items-center justify-center border border-line-strong px-2.5 font-mono text-xs text-paper transition-colors hover:border-signal hover:text-signal focus-visible:border-signal focus-visible:text-signal aria-pressed:border-signal aria-pressed:bg-signal/15 max-md:min-h-11 max-md:px-3.5";

/** A second of the film with its tenth, as the visitor's language writes it ("00:12,4"): a cut is told from the next by less than a second. */
function moment(seconds: number, locale: Locale): string {
  const rest = (seconds % 60).toFixed(1).padStart(4, "0");
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${locale === "en" ? rest : rest.replace(".", ",")}`;
}

/** How far either side of a cut its two frames are looked at (seconds): the last of one shot, the first of the next. */
const BESIDE = { before: 0.09, after: 0.05 };

/**
 * The editing desk, sat at: comparing what there is of the film on it. With a soundtrack, the same
 * picture at the same moment with it and without; where the excerpt has cuts — looked at one by one,
 * not only measured —, the last frame of a shot and the first of the next. A film that is one take, or
 * was made silent, says so. There is no raw footage of these films here, and that is said too.
 */
export function ComparePanel() {
  const { studio } = useDictionary();
  const { compare: words, walk: walkWords } = studio;
  const locale = useLocale();
  const slug = useInteraction((state) => state.walk);
  const film = useInteraction((state) => state.film);
  const paused = useInteraction((state) => state.paused);
  const setPaused = useInteraction((state) => state.setPaused);
  const chooseWalk = useInteraction((state) => state.chooseWalk);
  const playExcerpt = useInteraction((state) => state.playExcerpt);
  const heard = useInteraction((state) => state.heard);
  const setHeard = useInteraction((state) => state.setHeard);
  const sound = useSettings((state) => state.sound);
  const setSound = useSettings((state) => state.setSound);
  const walk = walkBySlug(slug);
  const playing = film === slug && !paused;
  // The cut being looked at, of the film on the desk, and which side of it (another film's is not carried over).
  const [looked, setLooked] = useState<{ slug: string; cut: number; side: "before" | "after" } | null>(null);

  // Space plays and holds, as in the player.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== " " || (event.target as HTMLElement | null)?.closest?.("button, a, input")) return;
      event.preventDefault();
      const state = useInteraction.getState();
      if (state.film) state.setPaused(!state.paused);
      else state.playExcerpt(walkLink.source === "rest" ? (walkBySlug(state.walk)?.from ?? 0) : walkLink.time, state.heard);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!walk) return null;
  const { clip } = walk;
  const here = () => (walkLink.source === "rest" ? walk.from : walkLink.time);
  const play = () => {
    setLooked(null);
    if (film === slug) setPaused(!paused);
    else playExcerpt(here(), heard && clip.sound);
  };
  // The sound comes in only when asked for; asked for, it is heard, whatever the building's switch was at.
  const listen = (on: boolean) => {
    setHeard(on);
    if (on && !sound) setSound(true);
    if (film === slug) {
      muteFilm(!on);
      if (paused) setPaused(false);
    } else playExcerpt(here(), on);
  };
  const cut = looked?.slug === slug ? looked : null;
  const look = (at: number, side: "before" | "after") => {
    setLooked({ slug, cut: at, side });
    const time = side === "before" ? at - BESIDE.before : at + BESIDE.after;
    if (film === slug) {
      seekFilm(time);
      setPaused(true);
    } else askFor((time - walk.from) / (walk.to - walk.from));
  };

  return (
    <PanelShell label={words.label} title={words.title} testId="compare-panel" layout="bar" scene plain>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)] md:gap-8" data-testid="compare" data-film={slug} data-playing={playing} data-heard={heard && clip.sound}>
        <div>
          <p className="hq-label text-smoke">{words.films}</p>
          <ul className="mt-2 flex flex-wrap gap-2" data-testid="compare-films">
            {WALKS.map((item) => (
              <li key={item.slug}>
                <button type="button" className={button} aria-pressed={item.slug === slug} onClick={() => chooseWalk(item.slug)} data-testid={`compare-film-${item.slug}`}>
                  {item.clip.title[locale]}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="hq-label text-smoke">{walkWords.label}</p>
          <div className="mt-3">
            <ExcerptBar slug={slug} testId="compare-seek" onSeek={film === slug ? seekFilm : undefined} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={button} onClick={play} data-autofocus="" data-testid="compare-play">
              <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span> {playing ? words.hold : words.play}
            </button>
            <button type="button" className={button} onClick={() => useInteraction.getState().watchWalk()} data-testid="compare-watch">
              {words.watch}
            </button>
          </div>
        </div>
        <div className="grid content-start gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <p className="hq-label min-w-16 text-smoke">{words.soundTitle}</p>
            {clip.sound ? (
              <>
                <div className="flex gap-1.5" role="group" aria-label={words.soundTitle}>
                  <button type="button" className={chip} aria-pressed={film === slug && heard} onClick={() => listen(true)} data-testid="compare-with">
                    {words.with}
                  </button>
                  <button type="button" className={chip} aria-pressed={film === slug && !heard} onClick={() => listen(false)} data-testid="compare-without">
                    {words.without}
                  </button>
                </div>
                <p className="w-full text-xs leading-snug text-ash">{words.soundNote}</p>
              </>
            ) : (
              <p className="min-w-0 flex-1 text-xs leading-snug text-ash" data-testid="compare-silent">
                {words.silentNote}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
            <p className="hq-label mr-2.5 min-w-16 text-smoke">{words.cutsTitle}</p>
            {walk.cuts.length > 0 ? (
              <>
                <ul className="flex flex-wrap gap-1.5" data-testid="compare-cuts">
                  {walk.cuts.map((at) => (
                    <li key={at}>
                      <button type="button" className={chip} aria-pressed={cut?.cut === at} aria-label={words.cut(moment(at, locale))} onClick={() => look(at, "before")} data-testid={`compare-cut-${at}`}>
                        {moment(at, locale)}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="flex w-full items-center gap-1.5" role="group" aria-label={cut ? words.cut(moment(cut.cut, locale)) : words.cutsTitle}>
                  {(["before", "after"] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      className={chip}
                      aria-pressed={cut?.side === side}
                      onClick={() => look(cut?.cut ?? walk.cuts[0]!, side)}
                      data-testid={`compare-${side}`}
                    >
                      {words[side]}
                    </button>
                  ))}
                  <span className="ml-2 font-mono text-xs text-ash" aria-live="polite">
                    {cut ? words.cut(moment(cut.cut, locale)) : ""}
                  </span>
                </div>
              </>
            ) : (
              <p className="min-w-0 flex-1 text-xs leading-snug text-ash" data-testid="compare-one-take">
                {words.oneTake}
              </p>
            )}
          </div>
          <p className="text-xs leading-snug text-smoke">{words.raw}</p>
        </div>
      </div>
    </PanelShell>
  );
}
