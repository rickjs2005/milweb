"use client";

import { useEffect, useRef, useState } from "react";
import { CornerMenu } from "@/components/interface/CornerMenu";
import { GraphicsOptions } from "@/components/interface/GraphicsOptions";
import { InteractPrompt } from "@/components/interface/play/InteractPrompt";
import { CrewCue } from "@/components/interface/play/CrewParts";
import { TogetherNote, WayNote } from "@/components/interface/play/LobbyPanels";
import { FirstSteps } from "@/components/interface/play/FirstSteps";
import { StudioDock } from "@/components/interface/play/StudioDock";
import { ShowCue, ShowDock } from "@/components/interface/play/ShowPanels";
import { MusicToggle } from "@/components/interface/MusicToggle";
import { SoundToggle } from "@/components/interface/SoundToggle";
import { audio } from "@/game/audio/AudioEngine";
import { Panels } from "@/components/interface/play/Panels";
import { TravelOverlay } from "@/components/interface/play/TravelOverlay";
import { TouchControls } from "@/components/interface/TouchControls";
import { Wordmark } from "@/components/ui/Wordmark";
import { characterById, firstName, RECEPTIONIST } from "@/data/characters";
import { OPEN_NETWORKS, socialUrl } from "@/data/social";
import { worksOf } from "@/data/portfolio";
import { curtain, dipSeconds } from "@/game/camera/curtain";
import { CHARACTER_ASSETS } from "@/game/characters/contract";
import { bindKeyboard, bindPointerLook, bindPointing, type PointerLook } from "@/game/input/bindings";
import { playerInput } from "@/game/input/InputState";
import { openSocial } from "@/game/interaction/open";
import { pointing } from "@/game/interaction/pointing";
import { playerLink } from "@/game/player/link";
import { staffLink } from "@/game/staff/link";
import { python } from "@/game/python/runtime";
import { holeLink } from "@/game/world/floors/lab/holeView";
import { genesisLink } from "@/game/world/floors/lab/genesisDoor";
import { neuralLink } from "@/game/world/floors/lab/neural/link";
import { atelierLink } from "@/game/world/floors/atelier/link";
import { speakerLink, walkLink } from "@/game/world/floors/studio/link";
import { HOLE } from "@/game/world/floors/lab/plan";
import { levelNumber, PLACES, type PlaceId } from "@/game/world/places";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import type { ControlId, TouchControlId } from "@/i18n/types";
import { useCrew } from "@/store/crew";
import { useExperience } from "@/store/experience";
import { useInteraction } from "@/store/interaction";
import { useLobby } from "@/store/lobby";
import { useNeural } from "@/store/neural";
import { useSettings } from "@/store/settings";
import { useShow } from "@/store/show";
import { useWorld } from "@/store/world";
import { nightLink } from "@/game/world/night/night";
import { callReception } from "@/game/world/lobby/call";
import { modelLink, receptionLink } from "@/game/world/lobby/link";
import { tankLink } from "@/game/world/office/aquarium/link";
import { openTextIndex } from "@/lib/text-index";
import { ExperienceLink } from "@/components/ui/ExperienceLink";
import { LIGHT_PATH } from "@/lib/experience-mode";

// What the guide explains, in the order it is shown. The words are the dictionary's.
const KEYBOARD_GUIDE: readonly ControlId[] = ["move", "run", "look", "zoom", "use", "sound"];
const TOUCH_GUIDE: readonly TouchControlId[] = ["move", "run", "look", "use"];
/** The stops of the lifts, top floor first, as a cabin's buttons are. */
const STOPS: readonly PlaceId[] = [...PLACES].reverse();
const two = (value: number) => String(value).padStart(2, "0");

/** The game's interface: where you are, the menu, and how to move. Kept to the corners. */
export function PlayHud({ surface }: { surface: React.RefObject<HTMLElement | null> }) {
  const active = useExperience((state) => state.phase === "playing");
  return active ? <PlayPanel surface={surface} /> : null;
}

/** With the menu open, looking at the Moon does not count (world/night), and nothing else hears a key (store/interaction.ts). */
const tellMenu = (open: boolean) => {
  nightLink.menu = open;
  useInteraction.getState().setMenu(open);
};

function PlayPanel({ surface }: { surface: React.RefObject<HTMLElement | null> }) {
  const zone = useWorld((state) => state.zone);
  const entranceOpen = useWorld((state) => state.entranceOpen);
  const place = useWorld((state) => state.place);
  const character = useSettings((state) => state.character);
  const visitorName = useSettings((state) => state.visitorName).trim();
  const touch = useExperience((state) => state.device?.coarsePointer ?? false);
  const [guideVisible, setGuideVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  /** True while the scene holds the mouse: moving it turns the view, and there is no cursor. */
  const [mouseHeld, setMouseHeld] = useState(false);
  const panelOpen = useInteraction((state) => state.panel !== null);
  // In the atelier a thing looked into takes the finger itself (the macaw, the book, the wave, the city, the notebook): no stick then.
  // Nor in the reception, over the foot of the picture: whoever talks, or reads the miniature, stands still.
  const fingerOnAThing = useInteraction((state) => ["macaw", "book", "wave", "city", "sketchIndex", "reception", "model", "neural"].includes(state.panel?.kind ?? ""));
  const overTalk = useInteraction((state) => state.panel?.kind === "reception" || state.panel?.kind === "model");
  // Looking into the Lab's core, or at the exercise gone to from it: the visitor is at the core, and what closes it is where the menu was.
  const atCore = useInteraction((state) => state.panel?.kind === "neural");
  const behindCore = useNeural((state) => state.behind);
  // Which picture of its piece the screen the visitor stands at shows: for tests and tools.
  const screen = useInteraction((state) => state.screen);
  const core = useInteraction((state) => state.core);
  const station = useInteraction((state) => state.station);
  // The experiment the Lab's gallery shows, and whether its sheet is open: for tests and tools.
  const experiment = useInteraction((state) => state.experiment);
  // The Lab's gallery looked at: the scene is not the mouse's to turn, so it is not offered.
  const watching = useInteraction((state) => ["reception", "model", "showcase", "neural", "hole", "compare", "set", "clip", "cinema", ...(state.panel?.place === "media" ? ["guide", "skill"] : []), ...(state.panel?.place === "projects" ? ["exhibit", "inspect", "duet", "dossier"] : [])].includes(state.panel?.kind ?? ""));
  // The black hole made at the Lab's pit: the mass run, the radius Python returned and how many runs. For tests and tools.
  const hole = useInteraction((state) => state.hole);
  const sheet = useInteraction((state) => state.sheet);
  // Whether the Lab's gallery has its interface laid on its panel: for tests and tools.
  const laid = useInteraction((state) => state.surface);
  // The cinema of the media floor: what is on, whether it is held, its lights, the poster playing.
  const film = useInteraction((state) => state.film);
  const paused = useInteraction((state) => state.paused);
  const lights = useInteraction((state) => state.lights);
  const exploring = useInteraction((state) => state.exploring);
  const look = useRef<PointerLook | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const { menu, controls, zones, lift, floors, social, contact, index, light, atelier, studio, stage, guides, lobby, neural } = useDictionary();
  // The Neural Core: the form chosen, the shape asked of the cloud, what of it is asked about, and what is open over it. For tests and tools.
  const coreState = useNeural((state) => `${state.form}:${state.shape}:${state.picked ?? ""}:${state.technology ?? ""}:${state.storey ?? ""}:${state.layer ?? ""}:${state.behind ? 1 : 0}:${state.away ?? ""}`);
  // The reception: the floor decided on and the one looked at, what is being said, whether the visitor would rather be left alone, and the lift that answered. For tests and tools.
  const lobbyState = useLobby((state) => `${state.destination ?? ""}:${state.preview ?? ""}:${state.line}:${state.quiet ? 1 : 0}:${state.call?.cabin ?? ""}:${state.escort ? 1 : 0}:${state.call?.ready ? 1 : 0}`);
  // The media floor's people: whether the visitor would rather they kept quiet; and, for tests and tools, what is being said and directed.
  const quiet = useCrew((state) => state.quiet);
  const cue = useCrew((state) => state.cue?.id ?? "");
  const take = useCrew((state) => (state.take ? `${state.take.stage}:${state.take.shot ?? ""}:${state.take.shown}:${state.take.stills}` : ""));
  const pick = useCrew((state) => state.pick ?? "");
  // The exhibition: the work on the stage, how far it is, what Sofia says and the route under way. For tests and tools.
  const shown = useShow((state) => `${state.slug}:${state.step}:${state.progress.toFixed(2)}:${state.sim.view},${state.sim.count},${state.sim.moved ? 1 : 0}:${state.version}`);
  const showCue = useShow((state) => state.cue?.id ?? "");
  const route = useShow((state) => state.route ?? "");
  const turn = useShow((state) => `${state.turn.phase}:${state.turn.voice ?? ""}:${state.turn.line ?? ""}:${state.turn.passage ?? ""}`);
  const lead = useShow((state) => (state.lead ? `${state.lead.to}:${state.lead.wants}` : ""));
  const locale = useLocale();
  const riding = useWorld((state) => state.travel !== null);
  const requestTravel = useWorld((state) => state.requestTravel);
  const openPanel = useInteraction((state) => state.use);
  /** Somewhere else has been chosen in the menu: what it was opened over is done. */
  const closePanel = useInteraction((state) => state.close);
  // The index of the Projects floor is a panel that no place of the building is: it opens from here.
  const openIndex = () => openPanel({ id: "projects-index", place, kind: "projects", position: [0, 0, 0], radius: 0, index: 0 });

  const definition = characterById(character);
  const provisional = CHARACTER_ASSETS[definition.model].provisional;
  const guide: readonly (readonly [keys: string, action: string])[] = touch
    ? TOUCH_GUIDE.map((id) => [controls.touch[id], controls.actions[id]])
    : [
        ...KEYBOARD_GUIDE.map((id) => [controls.keyboard[id], controls.actions[id]] as const),
        // In the Lab there is something overhead to see whole: the key that composes the camera on it.
        ...(place === "lab" ? [[controls.reframe.key, controls.reframe.action] as const] : []),
      ];

  // Input is live only while this panel is: no walking behind menus of other phases.
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const unbindKeys = bindKeyboard(playerInput);
    // A press on a thing that a click uses is a click on that thing, not a hold of the mouse.
    const pointer = bindPointerLook(playerInput, element, setMouseHeld, () => pointing.hovered !== null);
    // What leads to Rick's networks opens here, inside the visitor's own click or key. A click
    // on a thing opens that thing; the key (and a click with the mouse held) opens what is
    // within reach, or else what is pointed at. Nothing opens over a panel.
    const unbindPointing = bindPointing(element, (pointedAt) => {
      const interaction = useInteraction.getState();
      if (interaction.panel || useWorld.getState().travel) return;
      const thing = pointedAt ?? interaction.target ?? interaction.pointed;
      if (thing?.kind === "social") openSocial(thing, contact.message(useSettings.getState().visitorName.trim()));
    });
    look.current = pointer;
    return () => {
      look.current = null;
      unbindKeys();
      unbindPointing();
      pointer.dispose();
    };
  }, [surface, contact]);

  // A panel needs the cursor: the scene lends it the mouse, and takes it back when it closes.
  useEffect(() => {
    if (panelOpen) look.current?.pause();
    else look.current?.resume();
  }, [panelOpen]);

  // A few times a second, publish where the player is: tests and tools read it from the DOM,
  // and the first steps retire the controls guide.
  useEffect(() => {
    let movedFor = 0;
    const timer = window.setInterval(() => {
      const element = root.current;
      if (!element) return;
      const { position, speed, state, grounded, heading } = playerLink;
      const { cameraYaw, cameraPitch, cameraDistance, cameraWanted } = playerLink;
      element.dataset.position = `${position.x.toFixed(2)},${position.y.toFixed(2)},${position.z.toFixed(2)}`;
      element.dataset.speed = speed.toFixed(2);
      element.dataset.state = state;
      element.dataset.grounded = String(grounded);
      element.dataset.heading = heading.toFixed(2);
      // yaw, pitch, distance from the character, distance asked for.
      element.dataset.camera = [cameraYaw, cameraPitch, cameraDistance, cameraWanted].map((value) => value.toFixed(3)).join(",");
      // How far over the character's shoulders it aims (a floor composed on what is overhead).
      element.dataset.lift = playerLink.cameraLift.toFixed(3);
      // What is being heard, whether the music is playing, and how many feet have landed since the page opened.
      element.dataset.soundscape = audio.sceneKey;
      element.dataset.music = audio.musicPlaying ? "playing" : "silent";
      element.dataset.steps = String(audio.steps);
      // The swell of a black hole's disc forming: how many have been begun, and whether one is still to be heard.
      element.dataset.swell = `${audio.swells}:${audio.swelling ? 1 : 0}`;
      // The people of the floor on stage: who, doing what, where, how far down (tests and tools).
      element.dataset.staff = staffLink.report;
      // The Lab's Genesis door: its state, and whether anybody is by it.
      element.dataset.genesisDoor = `${genesisLink.state}:${genesisLink.occupied ? 1 : 0}:${genesisLink.grants}`;
      // The atelier: the macaw's stage, the wave's energy, how far the paper city has risen, whether the coffee book is looked into,
      // how many sheets of the collection hang.
      const atelier = atelierLink.report;
      element.dataset.atelier = `${atelier.stage.toFixed(2)}:${atelier.wave.toFixed(3)}:${atelier.city.toFixed(2)}:${atelier.book}:${atelier.hung}`;
      // The black hole as the scene has it: how much of itself, its horizon's radius as drawn (in
      // kilometres again), how many runs have begun and whether one is under way. And the Lab's
      // Python: where it is, how many workers there have been and how many there are.
      element.dataset.holeOn = `${holeLink.presence.toFixed(2)}:${(holeLink.drawn / HOLE.metresPerKm).toFixed(3)}:${holeLink.formations}:${holeLink.forming ? 1 : 0}`;
      element.dataset.python = `${python.status}:${python.starts}:${python.alive}`;
      // The Neural Core as the scene has it (neural/link.ts), and how the hand has it turned.
      element.dataset.neural = neuralLink.report;
      element.dataset.neuralHand = `${neuralLink.yaw.toFixed(3)}:${neuralLink.pitch.toFixed(3)}:${neuralLink.zoom.toFixed(3)}`;
      // The media floor's strip: its film, who moved it last, how far along (0 to 1), the moment, and whether the film's own frame is up.
      element.dataset.archive = walkLink.archive;
      // How many photographs of the set are held.
      element.dataset.pictures = String(speakerLink.stills);
      element.dataset.walk = `${walkLink.slug}:${walkLink.source}:${walkLink.progress.toFixed(3)}:${walkLink.time.toFixed(2)}:${walkLink.settled ? 1 : 0}`;
      // The night outside: whether the first falling star has been seen, how many have gone by, whether one is, the look at the Moon so far, how much of it is in sight.
      element.dataset.night = nightLink.report;
      // The reception: what whoever receives is doing, where, how many times she has waved, whether she is looked at; and the way in the floor, how much of it is lit.
      element.dataset.reception = receptionLink.report;
      // The miniature: how far open it is, the tray that is out and how far, the floor its edge is lit for.
      element.dataset.model = modelLink.report;
      // The office's aquarium: somebody by it or looking in, and how many fish came to the glass (tests and tools).
      element.dataset.tank = tankLink.report;
      movedFor = speed > 0.5 ? movedFor + 0.2 : movedFor;
      if (movedFor > 2.4) setGuideVisible(false);
    }, 200);
    return () => window.clearInterval(timer);
  }, []);

  const changeCharacter = () => {
    // Not while a lift is under way: the floor it is bringing would be left on stage behind the selection.
    if (leaving || useWorld.getState().travel) return;
    setLeaving(true);
    closePanel();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    curtain.dip(() => useExperience.getState().changeCharacter(), dipSeconds(reduced));
  };

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-32 bg-linear-to-b from-ink/60 to-transparent" data-scrim />

      <div
        ref={root}
        // Over a conversation, or over the miniature, the menu can be had, and gives them back when it closes.
        className={`hq-over-scene pointer-events-none absolute inset-0 flex flex-col justify-between px-6 py-7 sm:px-10 sm:py-9 ${overTalk ? "z-40" : "z-20"}`}
        data-testid="play-hud"
        data-zone={zone ?? undefined}
        data-place={place}
        data-pointer={mouseHeld ? "held" : "free"}
        data-doors={entranceOpen ? "open" : "closed"}
        data-character={character}
        data-screen={screen}
        data-core={core}
        data-station={station}
        data-experiment={experiment}
        data-hole={`${hole.mass ?? ""}:${hole.radius ?? ""}:${hole.runs}`}
        data-sheet={sheet}
        data-surface={laid}
        data-film={film ?? ""}
        data-paused={paused}
        data-lights={lights}
        data-exploring={exploring}
        data-quiet={quiet}
        data-cue={cue}
        data-take={take}
        data-pick={pick}
        data-stage={shown}
        data-show-cue={showCue}
        data-route={route}
        data-turn={turn}
        data-lead={lead}
        data-lobby={lobbyState}
        data-core04={coreState}
      >
        <header className="flex items-start justify-between gap-6">
          <div>
            <Wordmark />
            <p className="hq-label mt-3 flex items-center gap-2 text-paper" aria-live="polite">
              <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-signal" />
              <span data-testid="zone-label">{atCore || (behindCore && panelOpen) ? neural.place : zone ? zones[zone] : "—"}</span>
            </p>
            {place === "ground" && !panelOpen && !riding && <WayNote />}
            {place === "ground" && !panelOpen && !riding && <TogetherNote />}
          </div>

          <div className={atCore ? "invisible" : "pointer-events-auto -mt-3"}>
            <CornerMenu label={menu.open} testId="menu" onToggle={tellMenu}>
              {(close) => (
                <>
                  <p className="hq-label text-smoke">{menu.character}</p>
                  <p className="mt-3 text-paper [overflow-wrap:anywhere]" data-testid="menu-visitor">
                    {visitorName ? menu.visitor(visitorName, definition.name) : definition.name}
                  </p>
                  {provisional && <p className="mt-1 text-xs leading-relaxed text-smoke">{menu.provisional}</p>}
                  <button
                    type="button"
                    className="hq-label hq-link mt-2 inline-flex min-h-11 items-center"
                    onClick={changeCharacter}
                    disabled={leaving || riding}
                    data-testid="change-character"
                  >
                    {menu.change} →
                  </button>

                  <p className="hq-label mt-4 border-t border-line pt-5 text-smoke">{menu.controls}</p>
                  <dl className="mt-3 space-y-2 text-sm">
                    {guide.map(([keys, action]) => (
                      <div key={keys} className="flex items-baseline justify-between gap-4">
                        <dt className="font-mono text-xs text-paper">{keys}</dt>
                        <dd className="text-ash">{action}</dd>
                      </div>
                    ))}
                  </dl>

                  {/* Whoever receives, called from anywhere in her lobby: looking at her is not needed. */}
                  {place === "ground" && zone === "reception" && (
                    <>
                      <p className="hq-label mt-4 border-t border-line pt-5 text-smoke">{zones.reception}</p>
                      <button
                        type="button"
                        className="hq-label hq-link mt-1 inline-flex min-h-11 items-center"
                        onClick={() => {
                          close();
                          callReception("menu");
                        }}
                        data-testid="menu-reception"
                      >
                        {lobby.talk(firstName(RECEPTIONIST.name))} →
                      </button>
                    </>
                  )}

                  {/* The media floor's people: called, or asked to keep quiet. */}
                  {(place === "media" || place === "projects") && (
                    <>
                      <p className="hq-label mt-4 border-t border-line pt-5 text-smoke">{place === "projects" ? guides.departments.projects : studio.crew.team}</p>
                      <button
                        type="button"
                        className="hq-label hq-link mt-1 inline-flex min-h-11 items-center"
                        onClick={() => {
                          close();
                          if (quiet && place === "projects") {
                            useCrew.setState({ quiet: false });
                            useShow.getState().say({ id: "called", who: "sofia" });
                          } else if (quiet) useCrew.getState().callTeam();
                          else useCrew.getState().stayQuiet();
                        }}
                        data-testid="menu-team"
                        data-quiet={quiet}
                      >
                        {place === "projects" ? (quiet ? stage.team.call : stage.team.quiet) : quiet ? studio.crew.call : studio.crew.quiet} →
                      </button>
                      <p className="text-xs leading-relaxed text-smoke">{place === "projects" ? stage.team.note : studio.crew.quietNote}</p>
                    </>
                  )}

                  {/* The lift, for whoever would rather not walk to it: every stop, from anywhere. */}
                  <p className="hq-label mt-4 border-t border-line pt-5 text-smoke">{menu.floors}</p>
                  <ul className="mt-2" data-testid="directory">
                    {STOPS.map((stop) => (
                      <li key={stop}>
                        <button
                          type="button"
                          className="hq-link flex min-h-10 w-full items-baseline gap-3 text-left text-sm disabled:text-smoke"
                          onClick={() => {
                            close();
                            closePanel();
                            requestTravel(stop, 0);
                          }}
                          disabled={stop === place || riding}
                          aria-current={stop === place ? "location" : undefined}
                          data-testid={`go-${stop}`}
                        >
                          <span className="w-6 shrink-0 font-mono text-xs text-signal" aria-hidden="true">
                            {stop === "ground" ? lift.groundMark : two(levelNumber(stop))}
                          </span>
                          <span>{stop === "ground" ? lift.ground : floors[stop].name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {/* Every project of the Projects floor, from anywhere: choosing one goes to its station. */}
                  <button
                    type="button"
                    className="hq-link mt-2 flex min-h-10 w-full items-baseline gap-3 text-left text-sm disabled:text-smoke"
                    onClick={() => {
                      close();
                      openIndex();
                    }}
                    disabled={riding}
                    data-testid="menu-projects"
                  >
                    <span className="w-6 shrink-0 font-mono text-xs text-signal" aria-hidden="true">
                      ▦
                    </span>
                    <span>{menu.projects}</span>
                  </button>
                  {/* Every sketch of the sketch room, from anywhere: a title opens its notebook. */}
                  <button
                    type="button"
                    className="hq-link mt-1 flex min-h-10 w-full items-baseline gap-3 text-left text-sm disabled:text-smoke"
                    onClick={() => {
                      close();
                      openPanel({ id: "sketchIndex:menu", place, kind: "sketchIndex", position: [0, 0, 0], radius: 0, index: 0 });
                    }}
                    disabled={riding}
                    data-testid="menu-sketches"
                  >
                    <span className="w-6 shrink-0 font-mono text-xs text-signal" aria-hidden="true">
                      ✎
                    </span>
                    <span>{atelier.every(String(worksOf("sketches").length))}</span>
                  </button>

                  {/* Rick's networks, for whoever would rather not look for the things that
                      lead to them: the same addresses, as plain links. */}
                  <p className="hq-label mt-4 border-t border-line pt-5 text-smoke">{menu.networks}</p>
                  <ul className="mt-2" data-testid="networks">
                    {OPEN_NETWORKS.map((id) => (
                      <li key={id}>
                        <a
                          href={socialUrl(id, contact.message("")) ?? undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hq-link flex min-h-10 w-full items-baseline gap-3 text-left text-sm"
                          data-testid={`network-${id}`}
                        >
                          <span className="w-6 shrink-0 font-mono text-xs text-signal" aria-hidden="true">
                            ↗
                          </span>
                          <span>
                            {social.networks[id].name}
                            <span className="sr-only"> ({social.newTab})</span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 border-t border-line pt-3">
                    <SoundToggle />
                    <MusicToggle />
                  </div>

                  {/* The whole building as a page of text, over the scene. */}
                  <div className="border-t border-line pt-1 pb-2">
                    <button
                      type="button"
                      className="hq-label hq-link inline-flex min-h-11 items-center"
                      onClick={() => {
                        close();
                        closePanel();
                        openTextIndex();
                      }}
                      data-testid="menu-index"
                    >
                      {index.open}
                    </button>
                    {/* The whole studio without 3D: an editorial page of its own. */}
                    <ExperienceLink to="light" href={LIGHT_PATH[locale]} className="hq-label hq-link flex min-h-11 items-center" testId="menu-light">
                      {light.name}
                    </ExperienceLink>
                  </div>

                  <div className="border-t border-line pt-5">
                    <GraphicsOptions />
                  </div>
                </>
              )}
            </CornerMenu>
          </div>
        </header>

        {/* On the ground floor one thing is said at a time, and only until it has been done (FirstSteps.tsx). Upstairs the line
            of the keys stays as it was: there, whoever comes has walked already, and it goes with their first steps. */}
        {place === "ground" ? (
          <footer className={touch ? "flex justify-center pb-36" : "-mb-4 flex justify-center"}>
            {!panelOpen && !riding && <FirstSteps touch={touch} />}
          </footer>
        ) : (
          // With a stick on screen the guide stands beside it (the stick owns the bottom-left corner: 8 rem across, plus a
          // gap), as a column when the screen is narrow. On the media floor it keeps to the left: the room's own bar has the
          // right corner (StudioDock.tsx).
          <footer className={touch ? "flex justify-start pb-6 pl-36 sm:pb-0" : `flex flex-col gap-3 ${place === "media" || place === "projects" ? "items-start" : "items-center"}`}>
            {/* Whose the mouse is, said for as long as it is true: a click gives it to the scene
                (the view and the character then turn with it), Esc gives the cursor back. */}
            {!touch && !watching && !riding && (
              <p className="hq-label text-ash" aria-live="polite" data-testid="pointer-hint" data-pointer={mouseHeld ? "held" : "free"}>
                {mouseHeld ? controls.pointer.held : controls.pointer.free}
              </p>
            )}
            <ul
              className={`flex flex-wrap gap-x-6 gap-y-2 text-xs text-ash transition-opacity duration-700 ${
                touch ? "justify-start" : "justify-center"
              } ${guideVisible && !riding && !(watching && (place === "media" || place === "projects")) ? "opacity-100" : "opacity-0"}`}
              aria-hidden={!guideVisible}
              data-testid="controls-guide"
              data-visible={guideVisible}
            >
              {guide.map(([keys, action]) => (
                <li key={keys} className="flex items-baseline gap-2">
                  <span className="border border-line-strong px-1.5 py-0.5 font-mono text-[0.6875rem] text-paper">{keys}</span>
                  <span>{action}</span>
                </li>
              ))}
            </ul>
          </footer>
        )}
      </div>

      <InteractPrompt touch={touch} />
      {place === "media" && !panelOpen && !riding && <StudioDock touch={touch} />}
      {place === "media" && !panelOpen && !riding && <CrewCue touch={touch} />}
      {/* The exhibition of the Projects floor: what can be done without talking to anybody, and the one line Sofia says. */}
      {place === "projects" && !panelOpen && !riding && <ShowDock touch={touch} />}
      {place === "projects" && !panelOpen && !riding && <ShowCue touch={touch} />}
      <TravelOverlay />
      {touch && !fingerOnAThing && <TouchControls />}
      {/* What C does, for a finger: in the Lab, the picture composed on the core again. */}
      {touch && place === "lab" && !panelOpen && (
        <button
          type="button"
          className="hq-over-scene pointer-events-auto absolute bottom-10 right-5 z-20 flex h-12 w-12 items-center justify-center rounded-full border border-line-strong bg-ink/45 text-paper active:border-signal"
          aria-label={controls.reframe.action}
          title={controls.reframe.action}
          onClick={() => playerInput.pressReframe()}
          data-testid="touch-reframe"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            <circle cx="12" cy="12" r="2.4" />
          </svg>
        </button>
      )}
      <Panels />
    </>
  );
}
