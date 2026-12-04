"use client";

import { CHANNELS } from "@/data/channels";
import { FILMS, type Clip } from "@/data/portfolio";
import { interactablesAt, type Interactable } from "@/game/interaction/interactables";
import { runtime } from "@/game/world/floors/Cinema";
import { CREATOR, floorById, type ChannelId } from "@/game/world/places";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { PanelShell } from "./PanelShell";

const reveal = (order: number) => ({ animationDelay: `${order * 80}ms` });

const isChannelId = (value: unknown): value is ChannelId => (CREATOR.channels as readonly unknown[]).includes(value);

/**
 * A film put on the main screen from a panel: the editing desk's seat takes the visitor, as a
 * poster of the Content Wall does. The film's own poster where it has one on the wall; otherwise
 * the desk itself, starting with this film.
 */
function watching(clip: Clip): Interactable {
  const poster = interactablesAt("media").find((item) => item.kind === "clip" && item.slug === clip.slug);
  if (poster) return poster;
  const cinema = floorById("media").cinema!;
  const level = floorById("media").y;
  return { id: `clip:media:${clip.slug}`, place: "media", kind: "clip", position: [cinema.stand.x, level, cinema.stand.z], radius: cinema.reach, index: 0, slug: clip.slug };
}

/**
 * A card of the Media Studio's Creator Station, open: the channel, its handle and address (or
 * that it has none yet), and the room's films in its shape — one chosen goes on the main screen,
 * the visitor at the editing desk. No numbers about the channel: none is known here.
 */
export function CreatorPanel({ target }: { target: Interactable }) {
  const { studio, stations } = useDictionary();
  const locale = useLocale();
  const use = useInteraction((state) => state.use);
  if (!isChannelId(target.slug)) return null;
  const channel = CHANNELS[target.slug];

  return (
    <PanelShell label={stations.creator.name} title={channel.name} testId="creator-panel" scene>
      <div data-channel={channel.id}>
        <p className={`hq-label hq-reveal ${channel.handle ? "text-signal" : "text-smoke"}`} style={reveal(0)} data-testid="creator-handle">
          {channel.handle ?? studio.noAddress}
        </p>
        <p className="hq-label hq-reveal mt-2 text-ash" style={reveal(1)}>
          {studio.channels[channel.id]}
        </p>
        {channel.url && (
          <p className="hq-reveal mt-5" style={reveal(2)}>
            <a href={channel.url} target="_blank" rel="noopener noreferrer" className="hq-action" data-testid="creator-open" data-autofocus="">
              {studio.open(channel.name)} <span aria-hidden="true">↗</span>
            </a>
          </p>
        )}
        <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(3)}>
          {studio.inRoom}
        </h3>
        <ul className="mt-3 border-t border-line" data-testid="creator-films">
          {channel.films.map((film, at) => (
            <li key={film.slug} className="hq-reveal border-b border-line" style={reveal(4 + Math.min(at, 8))}>
              <button
                type="button"
                onClick={() => use(watching(film))}
                className="group grid min-h-12 w-full grid-cols-[1fr_auto] items-center gap-x-3 py-3 text-left"
                aria-label={`${studio.watch}: ${film.title[locale]}`}
                data-autofocus={!channel.url && at === 0 ? "" : undefined}
                data-testid={`creator-film-${film.slug}`}
              >
                <span className="font-display text-base text-paper group-hover:text-signal group-focus-visible:text-signal">{film.title[locale]}</span>
                <span className="hq-label text-smoke">{runtime(film.duration)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </PanelShell>
  );
}

/**
 * The Media Studio's Editing Technology station, open: the skill the films are made with, as its
 * own repository describes it — what it is, what it does, how it works, the tools it runs or
 * guides, how to install it — and the way to it.
 */
export function SkillPanel() {
  const { studio, stations } = useDictionary();
  const locale = useLocale();
  const skill = FILMS.skill;

  return (
    <PanelShell label={stations.technology.name} title={skill.name} testId="skill-panel" scene>
      <div>
        <p className="hq-label hq-reveal text-signal" style={reveal(0)} data-testid="skill-version">
          v{skill.version} · {studio.licence(skill.licence)}
        </p>
        <p className="hq-reveal mt-3 text-base leading-relaxed text-ash" style={reveal(1)}>
          {skill.kind[locale]}
        </p>
        <p className="hq-reveal mt-5" style={reveal(2)}>
          <a href={skill.url} target="_blank" rel="noopener noreferrer" className="hq-action" data-testid="skill-github" data-autofocus="">
            {studio.github} <span aria-hidden="true">↗</span>
          </a>
        </p>
        <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(3)}>
          {studio.does}
        </h3>
        <ul className="mt-3 space-y-2" data-testid="skill-does">
          {skill.does.map((line, at) => (
            <li key={line.en} className="hq-reveal border-l border-signal-deep pl-3 text-sm leading-relaxed text-ash" style={reveal(4 + at)}>
              {line[locale]}
            </li>
          ))}
        </ul>
        <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(10)}>
          {studio.flow}
        </h3>
        <ol className="mt-3 flex flex-wrap gap-2" data-testid="skill-flow">
          {skill.flow.map((step, at) => (
            <li key={step.en} className="hq-label border border-line px-2 py-1 text-paper">
              <span className="text-signal">{String(at + 1).padStart(2, "0")}</span> {step[locale]}
            </li>
          ))}
        </ol>
        <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(11)}>
          {studio.tools}
        </h3>
        <p className="mt-3 font-mono text-xs text-paper">{skill.tools.join(" · ")}</p>
        <h3 className="hq-label hq-reveal mt-7 text-smoke" style={reveal(12)}>
          {studio.install}
        </h3>
        <pre className="mt-3 overflow-x-auto border border-line p-3 font-mono text-xs text-paper">
          npx skills add rickjs2005/milweb-video-studio --skill milweb-video-studio -a claude-code -g
        </pre>
      </div>
    </PanelShell>
  );
}
