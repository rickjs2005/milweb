"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type gsap from "gsap";
import { cameraCompose, composeClearOf, turnTowards } from "@/game/camera/compose";
import { curtain, dipSeconds } from "@/game/camera/curtain";
import { cameraSeat, reviewSeat, type SeatView } from "@/game/camera/seatView";
import { FOLLOW_CAMERA } from "@/game/camera/follow";
import { FOLLOW_FOV } from "@/game/camera/rig";
import { playerInput } from "@/game/input/InputState";
import { GUIDES, isGuideFloor } from "@/data/characters";
import { facingOf, interactablesAt, withinReach } from "@/game/interaction/interactables";
import { staffLink } from "@/game/staff/link";
import { StaffReach, staffOf } from "@/game/staff/reach";
import { talkView } from "@/game/staff/talkView";
import { SocialPointer } from "@/game/interaction/SocialPointer";
import { playerLink } from "@/game/player/link";
import type { PlayerSystem } from "@/game/player/PlayerSystem";
import { useExperience } from "@/store/experience";
import { python } from "@/game/python/runtime";
import { useInteraction } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";
import type { ExteriorRuntime } from "./exterior/runtime";
import type { FloorManager } from "./floors/FloorManager";
import type { LiftDoors } from "./lifts/LiftDoors";
import type { LiftSigns } from "./lifts/LiftSigns";
import type { Greeter } from "./lobby/Greeter";
import type { Fittings } from "./lobby/fittings";
import type { FloorWay } from "./lobby/floorWay";
import type { LabWave } from "./lobby/labWave";
import type { Miniature } from "./lobby/Miniature";
import { callReception } from "./lobby/call";
import { LobbyConduct } from "./lobby/conduct";
import type { ArrivalLight } from "./exterior/ArrivalLight";
import type { Furnishings } from "./lobby/Furnishings";
import type { OpenBook } from "./lobby/OpenBook";
import type { Sculpture } from "./lobby/Sculpture";
import { receptionLink } from "./lobby/link";
import { cabinFor, doorwayReach } from "./lobby/plan";
import { useLobby } from "@/store/lobby";
import { ARRIVAL_PITCH } from "@/game/camera/follow";
import { coreView, guideView, studyView } from "./floors/study";
import { ShowConduct } from "./floors/projects/conduct";
import { APPROACH, approaching, benchView as showBenchView, duetView, inBenchPicture, inDuetPicture, inStagePicture, SHOW_ARRIVAL, STAGE_STAND, stageView } from "./floors/projects/views";
import { holeCover, holeLink, holeView, inHolePicture } from "./floors/lab/holeView";
import { galleryView, inGalleryPicture } from "./floors/lab/galleryView";
import { corePieces, madeWith, TECHNOLOGIES } from "./floors/lab/neural/catalog";
import { handled, neuralLink } from "./floors/lab/neural/link";
import { neuralCover, neuralView } from "./floors/lab/neural/neuralView";
import { CORE, REST_SHAPE } from "./floors/lab/neural/plan";
import { ARRIVAL, CLOSE_FADE, CORE_STAND, coreVolume, GALLERY, GALLERY_SIDE, GENESIS, GENESIS_CAMERA, inGenesis, POST_STAND } from "./floors/lab/plan";
import { ARRIVAL as ATELIER_ARRIVAL, collection, MACAW } from "./floors/atelier/plan";
import type { BenchId } from "@/data/atelier";
import { atelierLink } from "./floors/atelier/link";
import { atelierView, benchView, pencilView, type AtelierThing } from "./floors/atelier/views";
import { genesisLink } from "./floors/lab/genesisDoor";
import { audio } from "@/game/audio/AudioEngine";
import { useNeural } from "@/store/neural";
import { GENESIS_GAZE, GENESIS_SIDE, genesisView, inGenesisPicture } from "./floors/lab/genesisView";
import { HQ, STAIRS_BOTTOM_Z } from "./layout";
import { worksOf } from "@/data/portfolio";
import { MEDIA_ARRIVAL, onStrip, sees, SET_DOOR, STRIP } from "./floors/studio/plan";
import { speakerLink, walkLink } from "./floors/studio/link";
import { StudioConduct } from "./floors/studio/conduct";
import { NO_SCENE, type SceneAsk } from "./floors/studio/Studio";
import { boardView, CROWN, deskView, handoffView, inSetPicture, offerView, resultView, setView, SET_SEAT } from "./floors/studio/views";
import { stepsShown } from "@/data/recommend";
import { useCrew } from "@/store/crew";
import { useShow } from "@/store/show";
import { aquariumView } from "./office/aquarium/frame";
import { cabinSpot, floorById, levelNumber, LIFT_HEADING, ROOM, type PlaceId } from "./places";
import type { PlaceStage } from "./PlaceStage";

/** After the player has moved for this frame, before the camera looks at it. */
const DIRECTOR_PRIORITY = -3;
/** A ride is never shorter than this: a lift that arrives at once is a cut, not a ride. */
const SHORTEST_RIDE = 1100;


export interface DirectedStage {
  readonly exterior: ExteriorRuntime;
  readonly player: PlayerSystem;
  readonly lifts: LiftDoors;
  readonly signs: LiftSigns;
  readonly floors: FloorManager;
  readonly greeter: Greeter;
  /** The lobby's miniature of the building, its fittings and the way lit in its floor. */
  readonly miniature: Miniature | null;
  readonly fittings: Fittings;
  readonly way: FloorWay;
  readonly wave: LabWave | null;
  readonly sculpture: Sculpture;
  readonly furnishings: Furnishings;
  readonly book: OpenBook;
  /** The light that goes ahead of the visitor's first step on the plaza. */
  readonly arrival: ArrivalLight;
}

interface Props {
  stage: DirectedStage;
  /** Which groups of the scene can be seen from where. */
  places: PlaceStage;
}

/**
 * How much further than onto the line from the Lab's intelligence the camera is turned in the
 * cabin: the doorway is nearer than the intelligence, and turning moves it in the picture too —
 * this much puts the one in the middle of the other.
 */
const DOORWAY_TURN = 1.6;

/** The picture composed at the Lab's command post: how much of it is kept under the visitor's feet for the hint, how near the camera may come and how high it may stand. */
const POST_PICTURE = { foot: 0.165, nearest: 4.6, pitches: [0.24, 0.2, 0.14, 0.09] } as const;
/** How far from where they stand at it the visitor has to be to have left the command post (metres): come back to, the picture is composed again. */
const POST_LEFT = 2.4;
/** How far in from the lifts (the plan's x) a visitor is given the nearest thing to the hall composed, when it has not been had whole. */
const LAST_CHANCE = 7;
/** From how far off the Lab's core knows of the visitor (metres from the command post), and how long after anybody has spoken there Leon says his line at it (seconds). */
const CORE_NEAR = 6.5;
const CORE_SAID = { after: 7.4, standing: 0.7 } as const;
/** The six projects as the scene needs them: what each was made with. No language is asked for. */
const PIECES = corePieces("pt", { pieces: {} });
/** How near the railing of the Lab's pit the visitor is (metres from where they stand at it) when the Lab's Python is begun. */
const PYTHON_NEAR = 5.5;

/** Whether a camera still in a lift's cabin sees a point of the floor through its doorway; one out of it always may. */
function outOfTheLift(eye: { readonly x: number; readonly z: number }, to: { readonly x: number; readonly z: number }): boolean {
  const { wallX, centersZ, doorWidth } = HQ.lifts;
  if (eye.x <= wallX) return true;
  const z = eye.z + ((to.z - eye.z) * (wallX - eye.x)) / (to.x - eye.x);
  return centersZ.some((middle) => Math.abs(z - middle) < doorWidth / 2 - 0.15);
}

/** Where a head is on the visitor's screen: worked out in place. */
const HEAD = new Vector3();

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const pause = (milliseconds: number) => new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));

/** Waits, a frame at a time, for something to become true; gives up after `limit` milliseconds. */
async function until(condition: () => boolean, limit: number): Promise<void> {
  const deadline = performance.now() + limit;
  while (!condition() && performance.now() < deadline) await frame();
}

/**
 * Runs what happens between the visitor and the building once they are inside it: what is
 * within reach, the doors of the lifts, the rides between floors, who is at the desk.
 * It owns no object of its own; it tells the stage's systems what the stores say.
 */
export function WorldDirector({ stage, places }: Props) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const sceneOf = scene;
  const camera = useThree((state) => state.camera);
  const phase = useExperience((state) => state.phase);
  const film = useInteraction((state) => state.film);
  const paused = useInteraction((state) => state.paused);
  const sound = useSettings((state) => state.sound);
  const ride = useWorld((state) => (state.travel ? `${state.travel.from}>${state.travel.to}:${state.travel.cabin}` : null));
  // Which social object is pointed at, its mark and its cursor: kept by an object of its own.
  const [social] = useState(() => new SocialPointer(useInteraction.getState().opened?.count ?? 0));
  // The people of the floor on stage, as things within reach, where they stand this frame.
  const [people] = useState(() => new StaffReach());
  // The camera of a conversation away from the lifts: worked out when it begins, kept while it lasts.
  const talk = useRef<{ key: string; view: ReturnType<typeof talkView> } | null>(null);
  const reported = useRef(0);
  // The Lab's gallery: the view the camera is in while it is looked at (it goes from one to the
  // next over a moment), and the last choice of an experiment the scene was told of.
  const gallery = useRef<SeatView | null>(null);
  // How far its panel has given way to the interface laid on it (0 to 1).
  const inspected = useRef(0);
  const told = useRef(useInteraction.getState().chosen.count);
  // Whether the camera has been composed on the Lab's intelligence since the visitor arrived there.
  const composed = useRef(true);
  // The gallery looked at: the count of choices its presenter was last told of (null while it is not).
  const shownTo = useRef<number | null>(null);
  /** Project Genesis's sheet was open last frame: whoever keeps the floor's experiments is asked over once each time it opens. */
  const conceptOpen = useRef(false);
  /** The visitor is in the passage to Project Genesis, and whoever keeps the experiments has been asked to come along. */
  const escorting = useRef(false);
  /** Iara has said what Genesis is, this visit: she says it once. */
  const saidGenesis = useRef(false);
  // Where the visitor stood when it was last tried.
  const tried = useRef({ x: Infinity, z: Infinity });
  /** What a sketch's sheet in the atelier was opened from (the coffee book, the paper city, the index), to go back to it. */
  /** Whether a panel was open last frame: closing one goes back to what it was opened from (atelier/link.ts, trail). */
  const hadPanel = useRef(false);
  // The media floor: who speaks and when, and how high the visitor's head is on the set's stool (measured there), with the framing last put on the camera's little screen.
  const [conduct] = useState(() => new StudioConduct());
  // The exhibition of the Projects floor: who speaks there, and when.
  const [showing_] = useState(() => new ShowConduct());
  const onSet = useRef<{ crown: number | null; framed: string | null }>({ crown: null, framed: null });
  /** Lara is leading the visitor to the set, and the camera has been turned to its door: from which way, to be put back if the scene is opened from where they stand. */
  const led = useRef(false);
  const turnedFrom = useRef<{ yaw: number; pitch: number } | null>(null);
  // Whether the Lab's command post was within reach on the last frame.
  const atPost = useRef(false);
  /** The Lab's core: whether Leon has said what can be done with it (once a visit), how long since anybody spoke on the floor, and how long the visitor has been at the post. */
  const saidCore = useRef(false);
  const sinceSaid = useRef(0);
  const standing = useRef(0);
  /** The projects made with the technology asked about on the helix: worked out when it changes. */
  const madeOf = useRef<{ readonly name: string | null; readonly made: { readonly technology: number; readonly projects: readonly number[] } | null }>({ name: null, made: null });
  // The lobby: whoever receives there, the miniature, and the way to the lifts.
  const [reception] = useState(() => new LobbyConduct());
  // Asked once and read every frame: it follows the setting by itself.
  const [calm] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));

  useEffect(() => {
    // Where it starts was said by whoever put it on (the strip, the desk); otherwise at its start.
    const from = walkLink.start ?? 0;
    walkLink.start = null;
    stage.floors.setFilm(film, from);
  }, [film, stage]);
  useEffect(() => stage.floors.setPaused(paused), [paused, stage]);
  useEffect(() => stage.floors.setSound(sound), [sound, stage]);

  /** Shows what can be seen from a place and hides the rest. Only ever called in the dark. */
  const stageFor = useCallback(
    (place: PlaceId) => {
      const onGround = place === "ground";
      places.show(place);
      stage.exterior.setActive(onGround);
      stage.lifts.moveTo(place);
      stage.signs.moveTo(place);
      if (onGround) stage.exterior.restoreEnvironment(scene);
      // A ride asked for in the first second of the visit: what was running on the plaza does not finish on the way back.
      else stage.arrival.reset();
    },
    [places, stage, scene],
  );

  // Leaving the game — to choose somebody else, or for the tour — always ends on the ground.
  // The phase changes behind the curtain, so nobody sees the floor go.
  const arrived = useRef(false);
  useEffect(() => {
    if (phase === "playing") return;
    arrived.current = false;
    stage.arrival.reset();
    // The exhibition first: closing what was opened over its stage would give the stage back.
    useShow.getState().leave();
    useInteraction.getState().reset();
    useCrew.getState().leave();
    useLobby.getState().leave();
    useNeural.getState().leave();
    const world = useWorld.getState();
    if (world.place === "ground" && !world.travel && stage.floors.floor === null) return;
    void stage.floors.show("ground", gl, scene, camera, new AbortController().signal, () => {});
    stageFor("ground");
    stage.lifts.lock(false);
    world.resetPlace();
  }, [phase, stage, gl, scene, camera, stageFor]);

  // A ride: doors shut, dark, the destination brought in, the visitor stood in the same cabin
  // there, light, doors open. If the destination does not load, the ride ends where it began.
  const riding = useRef<AbortController | null>(null);
  // The dip of a visit from the index, while it runs: one at a time.
  const visitDip = useRef<gsap.core.Timeline | null>(null);
  /** The atelier's artist drawing the way to a bench: the visit waits for her line (until, in ms). */
  const guiding = useRef<{ match: string; until: number; from: { x: number; z: number }; to: { x: number; z: number } } | null>(null);
  useEffect(() => {
    if (!ride || riding.current) return;
    const travel = useWorld.getState().travel;
    if (!travel) return;
    const controller = new AbortController();
    riding.current = controller;
    const { signal } = controller;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    void (async () => {
      const world = useWorld.getState;
      if (travel.from === "projects") useShow.getState().leave();
      useInteraction.getState().close();
      useInteraction.getState().setExploring(false);
      // Off the media floor nothing of its conversation goes on, nor comes back late. Nor off the ground: the way that was lit is done.
      useCrew.getState().leave();
      useLobby.getState().depart();
      useNeural.getState().leave();
      stage.lifts.lock(true);
      await until(() => stage.lifts.shut, 1600);
      await curtain.close(dipSeconds(reduced, 0.5));
      if (signal.aborted) return;
      world().darken();
      const started = performance.now();
      let arrived = false;
      let fallback: PlaceId = travel.from;
      try {
        stageFor(travel.to);
        await stage.floors.show(travel.to, gl, scene, camera, signal, (fraction) => world().reportTravel(fraction));
        // Whoever keeps the floor waves as the receptionist does; the interface says the hello.
        stage.floors.host?.listen(() => useWorld.getState().hail("host"));
        // On a floor nobody receives on, its director waves a step out of the lifts; the interface says the hello.
        stage.floors.crew?.listen((id) => {
          // On the media floor the words are the conversation's own (floors/studio/conduct.ts): one line at a time, by whoever it is for.
          // So in the exhibition of the Projects floor (floors/projects/conduct.ts).
          if (travel.to !== "media" && travel.to !== "projects" && isGuideFloor(travel.to) && GUIDES[travel.to].id === id) {
            sinceSaid.current = 0;
            useWorld.getState().hail("guide");
          }
        });
        if (travel.from === "media") useInteraction.getState().stopFilm();
        const cavernTo = travel.to !== "ground" && floorById(travel.to).cavern === true;
        const atelierTo = travel.to !== "ground" && floorById(travel.to).atelier === true;
        const cabin = cabinSpot(travel.to, travel.cabin);
        // On the Lab the doors open on the visitor already out on the hall's floor, the camera with
        // room behind them and a little higher (lab/plan.ts, ARRIVAL); so in the atelier, where the
        // first picture is the macaw over its table (atelier/plan.ts, ARRIVAL); and on the media floor, where it
        // is the room at work (studio/plan.ts, MEDIA_ARRIVAL); on the Projects floor, the work on its stage; every other floor, in the cabin.
        const spot: typeof cabin = cavernTo ? [ARRIVAL.x, cabin[1], cabin[2]] : atelierTo ? [ATELIER_ARRIVAL.x, cabin[1], cabin[2]] : travel.to === "media" ? [MEDIA_ARRIVAL.x, cabin[1], cabin[2]] : travel.to === "projects" ? [SHOW_ARRIVAL, cabin[1], cabin[2]] : cabin;
        stage.player.place(spot, LIFT_HEADING, true);
        playerLink.cameraSnapPitch = cavernTo ? ARRIVAL.pitch : atelierTo ? ATELIER_ARRIVAL.pitch : ARRIVAL_PITCH;
        // Out of either cabin the camera is turned to the macaw: its wings across the picture.
        if (atelierTo) playerLink.cameraSnapTurn = turnTowards({ x: MACAW.x, z: MACAW.z, radius: 0, top: 0 }, { x: spot[0], z: spot[2] }, LIFT_HEADING);
        // Out of either cabin the work on the stage is ahead: the way forward goes to it.
        if (travel.to === "projects") playerLink.cameraSnapTurn = turnTowards({ x: STAGE_STAND.x, z: floorById("projects").show!.stand.z, radius: 0, top: 0 }, { x: spot[0], z: spot[2] }, LIFT_HEADING);
        // The Lab's intelligence is not straight out of either cabin: the camera is put a little
        // round the visitor, so that the doorway frames it whole — both arms, not one and a half.
        if (travel.to !== "ground" && floorById(travel.to).cavern) {
          playerLink.cameraSnapTurn = turnTowards(coreVolume(), { x: spot[0], z: spot[2] }, LIFT_HEADING) * DOORWAY_TURN;
          composed.current = false;
          tried.current = { x: Infinity, z: Infinity };
        }
        playerLink.cameraSnap = true;
        arrived = true;
        if (travel.to !== "ground") useLobby.getState().visit(travel.to);
      } catch (error) {
        if (signal.aborted) return;
        console.error("[hq] the lift could not reach the floor:", error);
        useLobby.getState().miss(travel.to);
        // A ride that fails ends where it began — if that is still on stage. A failure that comes
        // after the old floor has been let go (the new one would not go to the GPU) has nowhere
        // to go back to: it ends in the lobby, which is always there.
        const stillThere = stage.floors.floor === (travel.from === "ground" ? null : travel.from);
        if (!stillThere) {
          fallback = "ground";
          await stage.floors.show("ground", gl, scene, camera, signal, () => {});
          useInteraction.getState().stopFilm();
          stage.player.place(cabinSpot("ground", travel.cabin), LIFT_HEADING, true);
          playerLink.cameraSnapPitch = ARRIVAL_PITCH;
          playerLink.cameraSnap = true;
        }
        stageFor(fallback);
      }
      if (!reduced) await pause(Math.max(0, SHORTEST_RIDE - (performance.now() - started)));
      if (signal.aborted) return;
      world().endTravel(arrived, fallback);
      // Two frames: the character and the camera are where they will be when the light returns.
      await frame();
      await frame();
      stage.lifts.lock(false);
      await curtain.open(dipSeconds(reduced, 0.75));
    })().finally(() => {
      if (riding.current === controller) riding.current = null;
    });
  }, [ride, stage, gl, scene, camera, stageFor]);

  // The scene is being torn down: a ride under way must not finish on a stage that is gone.
  useEffect(
    () => () => {
      riding.current?.abort();
      riding.current = null;
      curtain.clear();
    },
    [],
  );

  /** The camera of a conversation with somebody of the floor, or null when nobody is being talked to. */
  const conversationView = (place: Exclude<PlaceId, "ground">) => {
    const panel = useInteraction.getState().panel;
    const who = panel ? staffOf(panel) : null;
    const brain = who ? stage.floors.crew?.brainOf(who) : null;
    if (!who || !brain || !isGuideFloor(place)) {
      talk.current = null;
      return null;
    }
    if (brain.rank === "director" && brain.atPost) return guideView(place);
    const key = `${who}:${panel?.id}`;
    if (talk.current?.key !== key) talk.current = { key, view: talkView(place, brain.where, brain.facingForTalk) };
    return talk.current.view;
  };

  useFrame((state, delta) => {
    const playing = useExperience.getState().phase === "playing";
    const world = useWorld.getState();
    const interaction = useInteraction.getState();
    const onStage = playing && playerLink.onStage;

    // Somewhere asked for — a project chosen in the index, or what a floor's guide offers: up in
    // the lift if the visitor is elsewhere, then — once the ride is quite over, its curtain open —
    // behind a short dip, stood facing it and it opened. The request stays until the middle of
    // the dip: a dip cut short (by another curtain) is tried again.
    const visit = interaction.visit;
    // A visit given up (or done) takes the artist's line's camera with it.
    if (!visit && !visitDip.current?.isActive()) guiding.current = null;
    if (visit && onStage && !world.travel && !riding.current && !visitDip.current?.isActive()) {
      if (world.place !== visit.place) {
        interaction.close();
        world.requestTravel(visit.place, 0);
      } else {
        const things = interactablesAt(visit.place);
        // An experiment of the Lab is shown at its gallery: it is chosen there, and the gallery opened.
        const experiment = visit.place === "lab" && worksOf("lab").some((work) => work.slug === visit.match);
        const item =
          things.find((thing) => thing.id === visit.match || ((thing.kind === "exhibit" || thing.kind === "draft") && thing.slug === visit.match)) ??
          (experiment ? things.find((thing) => thing.kind === "showcase") : undefined);
        // Taken somewhere, the visitor leaves behind whatever the atelier's panels were opened from.
        atelierLink.trail = [];
        // The atelier's artist draws the way first (the brief of 20 Dec 2026): the visitor turns to the
        // bench she sends them to, her pencil line runs there along the floor, and then they are taken.
        const atelier = stage.floors.atelier;
        let waiting = false;
        if (item && atelier && visit.place === "sketches" && visit.escort && (item.kind === "draft" || item.kind === "wave")) {
          const now = performance.now();
          if (guiding.current?.match !== visit.match) {
            interaction.close();
            const from = { x: playerLink.position.x, z: playerLink.position.z };
            // They turn to it; the camera rises and looks along the floor (atelier/views.ts, pencilView).
            stage.player.place([from.x, playerLink.position.y, from.z], Math.atan2(item.position[0] - from.x, item.position[2] - from.z), true);
            const to = { x: item.position[0], z: item.position[2] };
            guiding.current = { match: visit.match, until: now + atelier.guide(from, to) * 1000 + 450, from, to };
          }
          waiting = now < guiding.current!.until;
        }
        if (!item) interaction.clearVisit();
        else if (!waiting) {
          const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          interaction.close();
          visitDip.current = curtain.dip(() => {
            const now = useInteraction.getState();
            now.clearVisit();
            guiding.current = null;
            // Stood where the prompt for it comes up, facing it — or, for a work of the Projects floor, before the stage it goes up on.
            const staged = visit.place === "projects" && item.kind === "exhibit" ? things.find((thing) => thing.kind === "stage" && !thing.slug) : undefined;
            stage.player.place((staged ?? item).position, facingOf(staged ?? item, LIFT_HEADING), true);
            playerLink.cameraSnap = true;
            // Chosen from somewhere else (the technologies' panel, somebody of the floor, the index). Only the black hole runs the copper, pit to bench: lab/plan.ts, copperRun.
            if (item.kind === "showcase") now.chooseExperiment(visit.match, "core");
            // The strip opens nothing: whoever is taken to it goes through the film from its start.
            if (item.kind === "walk") now.setExploring(true);
            // The core opens as it is at rest, or as it was left for the gallery.
            else if (item.kind === "neural") useNeural.getState().open();
            // The way to the Genesis room leads to its door, which is asked to open there.
            else if (item.kind === "genesisDoor") now.setTarget(null);
            else now.use(item);
            // Brought there by somebody of the floor, they come along and present it — the gallery
            // from its end, out of the picture of whoever looks at its panel.
            if (visit.escort && item.kind === "showcase") {
              stage.floors.crew?.present(visit.escort, { x: item.position[0], z: item.position[2] }, { x: GALLERY.x, y: GALLERY.bottom + GALLERY.height * 0.45, z: GALLERY.z }, GALLERY_SIDE);
            } else if (visit.escort && item.looks && visit.place !== "projects") {
              const [tx, tz] = item.looks;
              // A sheet of the atelier's benches hangs higher than a screen's middle: shown where it is.
              const high = item.kind === "draft" && item.slug ? stage.floors.atelier?.sheetAt(item.slug)?.y : undefined;
              stage.floors.crew?.present(visit.escort, { x: item.position[0], z: item.position[2] }, { x: tx, y: high ?? 1.45, z: tz });
            }
          }, dipSeconds(reduced, 0.35));
        }
      }
    }

    stage.lifts.update(delta, onStage ? playerLink.position : null);
    stage.lifts.reflect(stage.exterior.lobbyEnvironment);
    // She notices a visitor who is walking about her lobby: not the tour's camera, not a ride.
    // Upstairs, whoever keeps the floor does the same.
    const visitor = onStage && !world.travel ? playerLink.position : null;
    if (world.place === "ground") {
      const lobby = stage.exterior.lobbyEnvironment;
      stage.miniature?.reflect(lobby);
      stage.fittings.reflect(lobby);
      stage.sculpture.reflect(lobby);
      stage.furnishings.reflect(lobby);
      stage.book.reflect(lobby);
      // The first step of the visit, by whatever control: the light goes ahead of it to the stairs. Once for each time one comes in.
      if (visitor && !arrived.current && visitor.z > STAIRS_BOTTOM_Z && playerLink.speed > 0.4) {
        arrived.current = true;
        stage.arrival.begin(visitor.z, calm.matches);
      }
      stage.arrival.update(delta);
      reception.update(delta, stage, {
        visitor,
        camera: camera as PerspectiveCamera,
        panel: interaction.panel,
        target: interaction.target,
        calm: calm.matches,
        width: state.size.width,
        height: state.size.height,
      });
    } else {
      reception.leave(stage);
      stage.floors.host?.update(delta, visitor);
      // The people of the floor: whoever the visitor has a panel open with talks with them; the
      // others go on with their work. Somebody called over by a colleague comes to the visitor.
      const crew = stage.floors.crew;
      if (crew && interaction.called) {
        crew.summon(interaction.called, { x: playerLink.position.x, z: playerLink.position.z });
        interaction.clearCall();
      }
      const talkingWith = interaction.panel ? staffOf(interaction.panel) : null;
      // The Lab's gallery looked at: its picture is kept clear of the floor's people, and whoever
      // is near enough presents it from its end — showing it again each time another experiment
      // is chosen.
      if (interaction.panel?.kind !== "genesis") conceptOpen.current = false;
      if (crew) {
        // In at the door to Project Genesis: whoever keeps the floor's experiments comes along, if free,
        // by the way round the wall, to beside its plate — there by the time the stand is read, or soon
        // after. Out again without reading it: back to the day.
        const feet = playerLink.position;
        const inPassage = floorById(world.place).cavern === true && feet.z < GENESIS.z1 - 0.3 && inGenesis(feet.x, feet.z);
        if (inPassage && !escorting.current) {
          escorting.current = true;
          if (crew.presenter === null && !interaction.panel) {
            crew.keepClear(null);
            crew.present(crew.specialist.id, { x: GENESIS.reader.x, z: GENESIS.reader.z }, GENESIS_GAZE, GENESIS_SIDE);
          }
        } else if (!inPassage && escorting.current) {
          escorting.current = false;
          const presenter = crew.presenter;
          if (presenter && presenter.id === crew.specialist.id && interaction.panel?.kind !== "genesis") presenter.release();
        }
        // Round the wall, once a visit: if she is there and nothing else is being said or read, Iara
        // points at the chamber and says what Genesis is — the floor's own way of speaking (the
        // greeting line), never over a panel, never again on the next step.
        const roundTheWall = inPassage && (feet.x > GENESIS.entry.x1 || feet.z < GENESIS.buttress.z0);
        if (roundTheWall && !saidGenesis.current && !interaction.panel) {
          const iara = crew.specialist;
          const there = iara.state === "presenting" || (Math.hypot(iara.where.x - feet.x, iara.where.z - feet.z) < 4.5 && iara.where.z < GENESIS.z1);
          if (there) {
            saidGenesis.current = true;
            if (iara.state === "presenting") crew.indicate();
            useWorld.getState().hail("genesis");
          }
        }
        const view = interaction.panel?.kind === "showcase" ? gallery.current : null;
        if (view) {
          const eye = { x: view.position[0], z: view.position[2] };
          crew.keepClear((x, z) => inGalleryPicture(eye, x, z));
          const count = interaction.chosen.count;
          if (shownTo.current !== count) {
            const first = shownTo.current === null;
            shownTo.current = count;
            const stand = interaction.panel!;
            const presents =
              crew.presenter !== null ||
              crew.present(crew.specialist.id, { x: stand.position[0], z: stand.position[2] }, { x: GALLERY.x - GALLERY.width * 0.25, y: GALLERY.bottom + GALLERY.height * 0.5, z: GALLERY.z }, GALLERY_SIDE);
            if (presents && !first) crew.indicate();
          }
        } else if (interaction.panel?.kind === "genesis") {
          // Project Genesis's sheet: nobody of the floor between the camera and the chamber; and
          // whoever keeps the floor's experiments comes over, if free, and presents it from beside the plate.
          if (!conceptOpen.current) {
            conceptOpen.current = true;
            const stand = interaction.panel;
            // Every way from the door to the plate's side crosses that picture once (the camera stands
            // between the two): she is let through it on her way; it is kept clear of whoever stands in it.
            crew.keepClear(null);
            if (crew.presenter === null) crew.present(crew.specialist.id, { x: stand.position[0], z: stand.position[2] }, GENESIS_GAZE, GENESIS_SIDE);
          }
          crew.keepClear(inGenesisPicture);
          shownTo.current = null;
        } else {
          // A black hole being made: nobody of the floor stands between its camera and the pit.
          // So while the core is looked into.
          const joined = interaction.panel?.kind === "hole" || interaction.panel?.kind === "neural" ? cameraSeat.view : null;
          if (joined) {
            const eye = { x: joined.position[0], z: joined.position[2] };
            crew.keepClear((x, z) => inHolePicture(eye, x, z));
          } else if (world.place === "projects" && interaction.panel) crew.keepClear(interaction.panel.kind === "inspect" ? inBenchPicture : interaction.panel.kind === "duet" ? inDuetPicture : interaction.panel.kind === "exhibit" || interaction.panel.kind === "dossier" ? inStagePicture : null);
          else crew.keepClear(interaction.panel?.kind === "set" && useCrew.getState().take?.stage === "frame" ? inSetPicture : null);
          shownTo.current = null;
        }
      }
      // Andre called from across the room turns to where one comes to speak to him, and the camera stands there.
      const desk = talkingWith === GUIDES.media.id && world.place === "media" ? (floorById("media").guide?.stand ?? null) : null;
      stage.floors.stepStaff(delta, visitor, talkingWith, interaction.panel !== null && talkingWith === null, camera.position, desk);
    }
    // Their bodies, for the physics: the visitor walks into them, not through them.
    {
      const crew = world.place === "ground" ? null : stage.floors.crew;
      const level = world.place === "ground" ? 0 : floorById(world.place).y;
      staffLink.bodies.forEach((body, index) => {
        const brain = crew?.brains[index];
        body.on = brain !== undefined && !world.travel;
        if (brain) {
          body.x = brain.where.x;
          body.y = level;
          body.z = brain.where.z;
        }
      });
      // In the lobby, whoever receives: she stands on the visitors' side of her desk, and is walked round.
      const her = staffLink.bodies[0]!;
      if (receptionLink.on && !world.travel) {
        her.on = true;
        her.x = receptionLink.x;
        her.y = HQ.podium.height;
        her.z = receptionLink.z;
      }
      // The lobby's doorway counts for the camera, on the ground and nowhere else.
      playerLink.passage = world.place === "ground" ? doorwayReach : null;
      // What they are doing, for tests and tools: a few times a second is enough.
      reported.current += delta;
      if (reported.current > 0.2) {
        reported.current = 0;
        staffLink.report = crew
          ? crew.brains.map((brain) => `${brain.id}:${brain.state}:${brain.where.x.toFixed(2)},${brain.where.z.toFixed(2)}:${brain.seat.toFixed(2)}`).join(";")
          : "";
      }
    }
    // The conversation in a floor's lounge: while its panel is open the host comes and sits, the
    // visitor's character is shown in the other armchair, and the camera sits down beside them.
    const lounge = world.place === "ground" ? null : floorById(world.place).lounge;
    const conversing = onStage && !world.travel && lounge !== null && interaction.panel?.kind === "lounge";
    // The piece whose screen the visitor stands at, or has open: that screen shows more of it.
    const looked = interaction.panel ?? interaction.target;
    const looking = onStage && !world.travel && looked?.kind === "exhibit" && looked.place === world.place ? (looked.slug ?? null) : null;
    // The Lab's gallery shows the experiment that is chosen, wherever it was chosen from; a floor
    // that has just come up is told of it unseen (it comes up on its first).
    const shown = stage.floors.experiment;
    if (shown !== "" && !world.travel) {
      const count = interaction.chosen.count;
      if (shown !== interaction.experiment || told.current !== count) stage.floors.showExperiment(interaction.experiment, interaction.chosen.from, told.current === count);
      told.current = count;
    }
    // The camera composed on the Lab's intelligence (camera/compose.ts): once, when the visitor
    // has come out of the lift far enough for the camera to be out of it too — unless they have
    // taken the camera themselves by then; and whenever they ask for it with the key.
    {
      const cavern = world.place !== "ground" && floorById(world.place).cavern;
      const asked = playerInput.takeReframe();
      const free = onStage && !world.travel && cavern && !interaction.panel && cameraSeat.view === null;
      const feet = { x: playerLink.position.x, z: playerLink.position.z };
      const out = feet.x < HQ.lifts.wallX - 1 && playerLink.cameraDistance > playerLink.cameraWanted - 0.25;
      // Arriving, it is tried every few steps until the camera has room in the hall to show it whole.
      const due = !composed.current && !cameraCompose.touched && out && Math.hypot(feet.x - tried.current.x, feet.z - tried.current.z) > 0.3;
      // Come to the command post with the camera still as it was given: the machine is put in
      // the middle, whole, over the visitor — the picture the exercise is asked for from.
      const reached = cavern === true && interaction.target?.kind === "neural";
      const arrived = reached && !atPost.current && !cameraCompose.touched;
      // Still there while something is open over it: closed, the camera goes back to where it was, and is not composed anew.
      if (reached) atPost.current = true;
      else if (!cavern || Math.hypot(feet.x - CORE_STAND.x, feet.z - CORE_STAND.z) > POST_LEFT) atPost.current = false;
      if (free && (asked || due || arrived)) {
        tried.current = feet;
        const ask = {
          feet,
          yaw: playerLink.cameraYaw,
          // At the post it may come nearer than it was: the core is to be large in it. So it may at the
          // lifts, where the wall behind it is what kept the core's crown out of the first picture.
          distance: arrived ? Math.min(playerLink.cameraWanted, POST_PICTURE.nearest) : due ? Math.min(playerLink.cameraWanted, ARRIVAL.nearest) : playerLink.cameraWanted,
          aspect: (camera as PerspectiveCamera).aspect,
          fov: FOLLOW_FOV,
          pivot: FOLLOW_CAMERA.pivotHeight,
          centre: asked || arrived,
          // At the post the hint of the key is written under the visitor: their feet stay over it,
          // and the camera stands a little higher, the mouth of the pit open under the ring.
          ...(arrived ? { foot: POST_PICTURE.foot, pitches: POST_PICTURE.pitches } : {}),
        };
        // The camera stays in the hall: left in the lift, it would look at it through the doorway.
        const inHall = (x: number, z: number) => x < HQ.lifts.wallX - 0.5 && x > ROOM.west + 0.5 && z < ROOM.front - 0.5 && z > ROOM.back + 0.5;
        // Asked for with somebody of the floor between the camera and the visitor (their head
        // across the corner of the picture), the camera goes a little to one side of them where it can.
        const crew = asked ? stage.floors.crew : null;
        const made = composeClearOf(coreVolume(ask.aspect), { ...ask, keep: inHall }, crew ? [crew.director.where, crew.specialist.where] : []);
        // Asked for where it cannot be had whole, or walked as far in as it will ever be had
        // (a phone held upright never has it whole: the hall is not that deep): the nearest to it.
        if (made.whole || asked || arrived || feet.x < LAST_CHANCE) {
          cameraCompose.request = made;
          composed.current = true;
        }
      }
      // Taken by the visitor: it is left alone.
      if (cameraCompose.touched) composed.current = true;
    }
    // Whether that piece's panel is open, and not just its screen stood at.
    const reading = looking !== null && interaction.panel !== null;
    // The media floor's strip: gone through with the feet until they step off it, or open something.
    const studio = world.place === "ground" ? null : floorById(world.place).studio;
    if (interaction.exploring && (!onStage || world.travel || !studio || interaction.panel || !onStrip(playerLink.position, STRIP.leave))) interaction.setExploring(false);
    const exploring = useInteraction.getState().exploring;
    stage.floors.setDims(interaction.panel?.kind === "clip" || interaction.panel?.kind === "cinema");
    // Who speaks there, and when; and what the conversation asks of the room.
    let scene: SceneAsk = NO_SCENE;
    if (world.place === "media") {
      const staff = stage.floors.crew;
      const lara = staff?.specialist ?? null;
      const about = onStage && !world.travel ? { x: playerLink.position.x, z: playerLink.position.z } : null;
      const level = floorById("media").y;
      const cue = useCrew.getState().cue;
      const speaker = cue ? staff?.brainOf(cue.who) : lara;
      if (speaker) {
        // Over their head, where it is on the visitor's screen.
        HEAD.set(speaker.where.x, level + speaker.eyes + 0.42, speaker.where.z).project(camera);
        speakerLink.on = HEAD.z < 1 && Math.abs(HEAD.x) < 0.96 && Math.abs(HEAD.y) < 0.9;
        speakerLink.x = (HEAD.x * 0.5 + 0.5) * gl.domElement.clientWidth;
        speakerLink.y = (0.5 - HEAD.y * 0.5) * gl.domElement.clientHeight;
      } else speakerLink.on = false;
      const upright = (camera as PerspectiveCamera).aspect < 1;
      conduct.tick(
        delta,
        {
          at: about,
          speed: playerLink.speed,
          panel: interaction.panel?.kind ?? null,
          film: interaction.film,
          paused: interaction.paused,
          exploring: useInteraction.getState().exploring,
          onStrip: about !== null && onStrip(about),
          // A phone held upright sees a slice of the room: there, near and not hidden is enough.
          inSight: about !== null && lara !== null && (speakerLink.on || upright) && outOfTheLift(camera.position, lara.where) && Math.hypot(lara.where.x - about.x, lara.where.z - about.z) < 15 && sees(about, lara.where),
        },
        staff,
      );
      const now = useCrew.getState();
      // Taken up on it, the visitor is turned to the lit door: it is seen, and the key to go forward goes there. Once; the camera stays theirs.
      if (now.guiding && !led.current && about && now.cue?.id === "way") {
        turnedFrom.current = { yaw: playerLink.cameraYaw, pitch: playerLink.cameraPitch };
        cameraCompose.touched = false;
        cameraCompose.request = { yaw: Math.atan2(about.x - SET_DOOR.x, about.z - (SET_DOOR.z0 + SET_DOOR.z1) / 2), pitch: playerLink.cameraPitch, distance: playerLink.cameraWanted, lift: 0, whole: true };
      }
      led.current = now.guiding;
      if (turnedFrom.current && !now.guiding) {
        // Opened from here, with the camera as it was put: behind the scene's own view it goes back to how they had it.
        if (now.take && !cameraCompose.touched && playerLink.speed < 0.1) cameraCompose.request = { ...turnedFrom.current, distance: playerLink.cameraWanted, lift: 0, whole: true };
        turnedFrom.current = null;
      } else if (turnedFrom.current && playerLink.speed > 0.5) turnedFrom.current = null;
      // The set photographed, once the visitor's character sits there whole: the same instant, both ways.
      const { take } = now;
      if (take && interaction.panel?.kind === "set") {
        if (stage.player.seated) onSet.current.crown ??= stage.player.crown() - level;
        const crown = onSet.current.crown;
        if (take.stills === "none" && !stage.floors.photographs) now.stillsTaken(false);
        else if (take.stills === "asked" && crown !== null) now.stillsTaken(stage.floors.takeScene(gl, sceneOf, crown));
        else if (take.stage === "frame" && take.shot && crown !== null && onSet.current.framed !== take.shot) {
          onSet.current.framed = take.shot;
          stage.floors.previewScene(gl, sceneOf, take.shot, crown);
        }
      } else onSet.current = { crown: null, framed: null };
      const after = useCrew.getState();
      const { making } = after;
      scene = {
        pick: after.pick,
        door: after.guiding || after.cue?.id === "way",
        rolling: after.take !== null,
        shown: after.take?.stills === "ready" && (after.take.stage === "result" || after.take.stage === "compare") ? after.take.shown : null,
        steps: making ? (making.what === "edition" ? stepsShown(making.slug) : null) : null,
      };
    }
    // The exhibition of the Projects floor: who speaks there and when, and what the visitor does on its stage and its bench.
    if (world.place === "projects") {
      const staff = stage.floors.crew;
      const about = onStage && !world.travel ? { x: playerLink.position.x, z: playerLink.position.z } : null;
      const show = useShow.getState();
      const speaker = staff?.brainOf(show.cue?.who ?? "sofia") ?? null;
      if (speaker) {
        HEAD.set(speaker.where.x, floorById("projects").y + speaker.eyes + 0.42, speaker.where.z).project(camera);
        speakerLink.on = HEAD.z < 1 && Math.abs(HEAD.x) < 0.96 && Math.abs(HEAD.y) < 0.9;
        speakerLink.x = (HEAD.x * 0.5 + 0.5) * gl.domElement.clientWidth;
        speakerLink.y = (0.5 - HEAD.y * 0.5) * gl.domElement.clientHeight;
      } else speakerLink.on = false;
      const kind = interaction.panel?.place === "projects" ? interaction.panel.kind : null;
      const sofia = staff?.director.where ?? null;
      const upright = (camera as PerspectiveCamera).aspect < 1;
      const paired = onStage && kind === "duet";
      if (paired && stage.floors.duetLost.length !== show.duet.lost.length) show.reportDuet(stage.floors.duetLost);
      const ready = paired ? stage.floors.duetReady(show.duet.device) : show.applied !== "";
      showing_.tick(delta, { at: about, speed: playerLink.speed, panel: interaction.panel?.kind ?? null, ready, inSight: about !== null && sofia !== null && (speakerLink.on || upright) && outOfTheLift(camera.position, sofia) }, staff);
      stage.floors.develop(gl);
      stage.floors.exhibit(delta, {
        slug: show.slug,
        step: show.step,
        progress: show.progress,
        sim: show.sim,
        plan: show.plan,
        part: show.part,
        open: onStage && (kind === "exhibit" || kind === "dossier"),
        atBench: onStage && kind === "inspect",
        bench: show.bench,
        device: show.device,
        spread: show.spread,
        paints: show.paints,
        duet: { open: paired, at: show.duet.at, device: show.duet.device, upright },
        lead: about !== null && !interaction.panel ? (show.lead?.to ?? show.hint) : null,
      });
      // What is really up, told back: a choice is done when its picture is there, and undone if it never comes.
      const up = stage.floors.exhibited;
      if (up && up.slug === show.slug) {
        const lost = up.lost.has(`step:${show.step}`) ? `step:${show.step}` : null;
        if (up.showing !== show.applied || lost) show.report(up.showing, lost);
      }
    }
    // Somebody looking into the office's aquarium: the fish come to see them.
    const tank = world.place === "ground" ? null : floorById(world.place).aquarium;
    const lookingIn = onStage && !world.travel && tank !== null && interaction.panel?.kind === "aquarium";
    // A black hole made at the Lab's pit with a line of Python: the radius Python returned for
    // the mass last run, and how many runs there have been. The scene forms it, and says what it has.
    const inCavern = world.place !== "ground" && floorById(world.place).cavern === true;
    // On the Lab the character stays whole until the camera is really at it (lab/plan.ts, CLOSE_FADE).
    playerLink.closeFade = inCavern ? CLOSE_FADE : null;
    // By the Genesis door, looking at it from the hall, and in its room, looking at the chamber: the
    // camera's local touch (plan.ts, GENESIS_CAMERA) — never anywhere else, never when looking elsewhere.
    {
      const feet = playerLink.position;
      const yaw = Math.atan2(Math.sin(playerLink.cameraYaw), Math.cos(playerLink.cameraYaw));
      const free = inCavern && onStage && !world.travel && !interaction.panel;
      const atDoor = feet.x > GENESIS.door.x0 - 0.6 && feet.x < GENESIS.door.x1 + 0.3 && feet.z < -14.4 && feet.z > GENESIS.z1 - 0.3;
      const inRoom = feet.z < GENESIS.z1 - GENESIS.face && inGenesis(feet.x, feet.z) && (feet.x > GENESIS.entry.x1 || feet.z < GENESIS.buttress.z0 + 0.3);
      const east = Math.abs(Math.atan2(Math.sin(yaw + Math.PI / 2), Math.cos(yaw + Math.PI / 2))) < 0.9;
      const doorTouch = (camera as PerspectiveCamera).aspect < 1 ? GENESIS_CAMERA.doorUpright : GENESIS_CAMERA.door;
      // Coming up to the exhibition's stage, the character goes to the picture's left and the work has its middle.
      const coming = world.place === "projects" && onStage && !world.travel && !interaction.panel && (camera as PerspectiveCamera).aspect >= 1 && approaching(feet.x, feet.z, yaw);
      // In the lobby, looking at whoever receives: a step to one side, so that the visitor's own head is not over hers.
      // (For somebody who asked for less movement, so it stays while they talk: the camera goes nowhere for that.)
      const facing = !interaction.panel || (calm.matches && interaction.panel.kind === "reception");
      const hall = world.place === "ground" && onStage && !world.travel && facing && world.zone === "reception" ? reception.beside((camera as PerspectiveCamera).aspect < 1) : null;
      playerLink.cameraLocal = hall ? hall : coming ? APPROACH : free && atDoor && Math.abs(yaw) < 0.8 ? doorTouch : free && inRoom && east ? GENESIS_CAMERA.room : null;
    }
    const making = onStage && !world.travel && interaction.panel?.kind === "hole" && inCavern;
    // The Neural Core over the same pit: what it is asked to be, how the hand has it turned, and what of it is asked about.
    const thinking = onStage && !world.travel && interaction.panel?.kind === "neural" && inCavern;
    if (inCavern) {
      const core = useNeural.getState();
      // Nobody at it, on their way back to it, or in the gallery it sent them to: it is at rest, a brain as it stands.
      const sent = core.away !== null && interaction.panel?.kind === "showcase";
      const left = core.shape !== REST_SHAPE || core.behind || core.picked !== null || core.layer !== null || core.away !== null || handled();
      if (left && !thinking && !making && !visit && !sent) core.leave();
      if (madeOf.current.name !== core.technology) madeOf.current = { name: core.technology, made: core.technology ? { technology: TECHNOLOGIES.indexOf(core.technology), projects: madeWith(PIECES, core.technology) } : null };
      const far = onStage && !world.travel ? Math.hypot(playerLink.position.x - CORE_STAND.x, playerLink.position.z - CORE_STAND.z) : Infinity;
      const here = interaction.target?.kind === "neural";
      stage.floors.think({
        shape: core.shape,
        falling: false,
        hole: 0,
        open: thinking || (making && core.behind),
        yaw: neuralLink.yaw,
        pitch: neuralLink.pitch,
        picked: core.picked ? PIECES.findIndex((piece) => piece.id === core.picked) : -1,
        made: madeOf.current.made,
        storey: core.storey ? levelNumber(core.storey) : null,
        near: thinking || making ? 1 : Math.max(0, Math.min(1, 1 - (far - 0.8) / CORE_NEAR)),
        atPost: here || thinking,
      });
      neuralLink.report = stage.floors.neural;
      // Come to the post, once a visit and never over what somebody else is saying: Leon says what can be done with it.
      sinceSaid.current += delta;
      standing.current = here && !interaction.panel ? standing.current + delta : 0;
      if (!saidCore.current && standing.current > CORE_SAID.standing && sinceSaid.current > CORE_SAID.after) {
        saidCore.current = true;
        world.hail("core");
      }
    }
    {
      const { radius, runs } = interaction.hole;
      stage.floors.make({ active: making, radius, runs });
      // While the line is written the character stands beside the post, a step from where it was.
      // So does it before the exhibition's stage while a work is open: at the picture's left.
      const staged = onStage && !world.travel && world.place === "projects" && (interaction.panel?.kind === "exhibit" || interaction.panel?.kind === "dossier");
      stage.player.stand(making ? POST_STAND : staged ? STAGE_STAND : null);
      const report = stage.floors.hole;
      holeLink.presence = report.presence;
      holeLink.drawn = report.drawn;
      holeLink.formations = report.formations;
      holeLink.forming = report.forming;
      holeLink.ready = report.ready;
      holeLink.settled = report.settled;
      // The Lab's Python is begun when the visitor comes near the railing it is used at, and let go
      // when the floor is left: none of it is fetched by anybody who never comes here.
      if (onStage && !world.travel && inCavern) {
        if (python.status === "idle" && Math.hypot(playerLink.position.x - CORE_STAND.x, playerLink.position.z - CORE_STAND.z) < PYTHON_NEAR) python.warm();
      } else if (python.status !== "idle" && !inCavern) python.release();
    }
    // Whoever watches a film, or compares cuts, is in the desk's second chair: it is turned as they are.
    const seated = onStage && !world.travel && (interaction.panel?.kind === "clip" || interaction.panel?.kind === "cinema" || interaction.panel?.kind === "compare");
    interaction.setHosted(stage.floors.tick(delta, visitor, conversing, looking, reading, interaction.frame, interaction.tech, lookingIn, studio ? { slug: interaction.walk, exploring, seat: seated ? (floorById("media").cinema?.heading ?? null) : null, scene } : null));
    // The Genesis door: the latch as its reader grants access, the leaves as they part or meet — as
    // near as the visitor is to it, and not at all with the sound off (the engine keeps to that).
    {
      const event = stage.floors.takeGenesisEvent();
      if (event) {
        const middle = (GENESIS.door.x0 + GENESIS.door.x1) / 2;
        const near = Math.max(0, 1 - Math.hypot(playerLink.position.x - middle, playerLink.position.z - GENESIS.z1) / 16);
        if (event === "granted") audio.latch(near);
        else if (event === "opening" || event === "closing") audio.door("entrance", event === "opening", near * 0.75);
      }
    }
    interaction.setCore(stage.floors.coreFocus);
    interaction.setStation(stage.floors.station);
    interaction.setScreen(stage.floors.screening.frame);
    const showing = stage.floors.cinema;
    interaction.setCinema(showing.lights);
    // The big screen of the media floor: while somebody watches, their character sits in the desk's
    // second chair and the camera sits behind it, the whole screen before them.
    const cinema = world.place === "ground" ? null : floorById(world.place).cinema;
    const watching = onStage && !world.travel && (interaction.panel?.kind === "clip" || interaction.panel?.kind === "cinema");
    if (watching && cinema) {
      const level = playerLink.position.y;
      // A phone held upright has the bar along the lower half of its picture: the screen goes above it.
      const { position, target, fov } = (camera as PerspectiveCamera).aspect < 1 ? cinema.upright : cinema.camera;
      cameraSeat.view = { position: [position[0], level + position[1], position[2]], target: [target[0], level + target[1], target[2]], fov };
      stage.player.sit({ position: [cinema.seat.x, level, cinema.seat.z], heading: cinema.heading, fit: cinema.fit });
      stage.player.stepAside(false);
    } else if (seated && cinema) {
      // At the editing desk: the same chair, and the camera between the two, the monitor before the big screen.
      const level = playerLink.position.y;
      cameraSeat.view = deskView((camera as PerspectiveCamera).aspect);
      stage.player.sit({ position: [cinema.seat.x, level, cinema.seat.z], heading: cinema.heading, fit: cinema.fit });
      stage.player.stepAside(false);
    } else if (onStage && !world.travel && studio && interaction.panel?.kind === "set") {
      // Before the set's camera: the visitor's character on the stool, seen through the lens.
      const level = playerLink.position.y;
      const { take } = useCrew.getState();
      const aspect = (camera as PerspectiveCamera).aspect;
      const crown = onSet.current.crown ?? CROWN;
      const lara = stage.floors.crew?.specialist.where;
      // Framed through the lens; handed over with whoever directs it in the picture; then the big screen, Andre before it.
      // Without pictures the two framings are compared through the lens itself.
      if (!take || take.stage === "frame" || take.stills === "unavailable") cameraSeat.view = setView(take?.stage === "compare" ? take.shown : (take?.shot ?? "middle"), aspect, crown);
      else if (take.stage === "handoff" && take.speaking === "lara" && lara) cameraSeat.view = handoffView(lara, aspect);
      else cameraSeat.view = resultView(aspect);
      stage.player.sit({ position: [SET_SEAT.position[0], level, SET_SEAT.position[2]], heading: SET_SEAT.heading, fit: SET_SEAT.fit });
      stage.player.stepAside(false);
    } else if (conversing && lounge) {
      const level = playerLink.position.y;
      const { position, target, fov } = lounge.camera;
      cameraSeat.view = { position: [position[0], level + position[1], position[2]], target: [target[0], level + target[1], target[2]], fov };
      stage.player.sit({ position: [lounge.guest.stand.x, level, lounge.guest.stand.z], heading: lounge.guest.heading, fit: lounge.fit });
      stage.player.stepAside(false);
    } else {
      // A piece of the sketch room, open: the camera steps up to its screen, and the visitor's
      // character steps out of the picture — it is the visitor who looks.
      const study = reading && world.place === "sketches" && interaction.panel ? studyView(world.place, interaction.panel.index) : null;
      // A work of the Projects floor, open: the camera stands before the stage, the character at its
      // left; brought to Caio's bench, before the bench, and the character steps out of the picture.
      const shown = onStage && !world.travel && world.place === "projects" ? (interaction.panel?.kind ?? null) : null;
      const lensAspect = (camera as PerspectiveCamera).aspect;
      const project = shown === "exhibit" || shown === "dossier" ? stageView(lensAspect) : shown === "inspect" ? showBenchView(lensAspect) : shown === "duet" ? duetView(lensAspect) : null;
      // The Lab's core asked about — from its panel, or a technology of a piece's sheet — is
      // shown whole: the camera steps back to it, and the character steps out of the picture.
      const asking = interaction.panel?.kind === "tech" || ((interaction.panel?.kind === "exhibit" || interaction.panel?.kind === "showcase") && interaction.tech !== null);
      const core = onStage && !world.travel && asking && world.place !== "ground" ? coreView(world.place) : null;
      // Somebody of the floor spoken to: the camera steps in front of them, their panel on the right —
      // by the lifts, the director's own view; elsewhere, one worked out from where they stand.
      // On the media floor, Andre putting a film forward: the room behind him, the film on its screen and lit on the wall.
      const forward = onStage && !world.travel && interaction.panel?.kind === "guide" && interaction.panel.place === "media" && useCrew.getState().pick !== null;
      const board = onStage && !world.travel && interaction.panel?.kind === "skill" && useCrew.getState().making !== null ? boardView() : null;
      const guide = forward ? offerView((camera as PerspectiveCamera).aspect) : onStage && !world.travel && world.place !== "ground" ? conversationView(world.place) : null;
      // The aquarium looked into: the camera goes down to the water, square to the glass, and the
      // character steps out of the picture — the visitor is the one at the glass.
      const floor = world.place === "ground" ? null : floorById(world.place);
      const aquarium = lookingIn && tank && floor ? aquariumView(tank, floor.y, floor.ceiling, (camera as PerspectiveCamera).aspect < 1) : null;
      // The Lab's gallery looked at: the camera stands square before its panel, the installation
      // whole in the picture (lab/galleryView.ts), and the character steps out of it. Once it is
      // there the interface is laid on the panel, whose own painting gives way to it; it does
      // not move again for anything done on the panel — only for a window that changes shape.
      let showcase: SeatView | null = null;
      if (onStage && !world.travel && interaction.panel?.kind === "showcase" && floor?.cavern) showcase = galleryView((camera as PerspectiveCamera).aspect, floor.y);
      gallery.current = showcase;
      // Project Genesis's sheet open: the camera stands back in its room, the chamber whole on the
      // left of the picture, the sheet on the right; the character steps out of the picture.
      const concept = onStage && !world.travel && interaction.panel?.kind === "genesis" && floor?.cavern ? genesisView((camera as PerspectiveCamera).aspect, floor.y) : null;
      // The atelier: the thing looked into has its own view (atelier/views.ts) — the macaw, the coffee
      // farm's book (the pointer turns it a little), the wave, the paper city; a sketch's notebook (and
      // its sheet of record) is opened on its bench, the camera before the sheet on the wall.
      const opened = interaction.panel?.kind;
      const thing: AtelierThing | null = opened === "macaw" || opened === "book" || opened === "wave" || opened === "city" ? opened : null;
      const sketch = (opened === "draft" || opened === "exhibit") && interaction.panel?.place === "sketches" ? (interaction.panel.slug ?? null) : null;
      const pinned = floor?.atelier && sketch ? (stage.floors.atelier?.sheetAt(sketch) ?? null) : null;
      const atelierSeat =
        onStage && !world.travel && floor?.atelier
          ? thing
            ? atelierView(thing, (camera as PerspectiveCamera).aspect, floor.y, atelierLink.pointer)
            : pinned
              ? benchView(pinned, (camera as PerspectiveCamera).aspect, floor.y)
              : guiding.current
                ? pencilView(guiding.current.from, guiding.current.to, (camera as PerspectiveCamera).aspect, floor.y)
                : null
          : null;
      {
        const lens = camera as PerspectiveCamera;
        const there =
          showcase !== null &&
          Math.hypot(lens.position.x - showcase.position[0], lens.position.y - showcase.position[1], lens.position.z - showcase.position[2]) < 0.01 &&
          Math.abs(lens.fov - showcase.fov) < 0.05;
        interaction.setSurface(there);
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        inspected.current = reduced ? (there ? 1 : 0) : MathUtils.damp(inspected.current, there ? 1 : 0, there ? 16 : 9, delta);
        stage.floors.inspectGallery(inspected.current, interaction.covered && interaction.panel?.kind === "showcase");
      }
      // A black hole being made: the camera goes back over the hall on the lifts' side, behind the
      // command post and the visitor at it, the ring between the two arms in front of it, and stays
      // there from one run to the next. The character stays in the picture: nobody is taken out of it.
      const joining = making && floor ? { ...holeView((camera as PerspectiveCamera).aspect, floor.y, holeCover.foot), ...(useNeural.getState().behind ? { seconds: 0.8 } : {}) } : null;
      // The core looked into: the camera comes over the post, square to the machine, and the character steps out of its way.
      const core04 = thinking && floor ? neuralView((camera as PerspectiveCamera).aspect, floor.y, neuralCover, neuralLink.zoom) : null;
      // In the lobby: whoever receives, talking with the visitor, or the miniature looked into.
      const lobby = onStage && !world.travel && world.place === "ground" ? reception.view : null;
      const view = reviewSeat.view ?? lobby ?? study ?? project ?? core ?? aquarium ?? showcase ?? concept ?? atelierSeat ?? core04 ?? joining ?? board ?? guide;
      cameraSeat.view = view;
      stage.player.sit(null);
      stage.player.stepAside(view !== null && view !== joining && view !== reviewSeat.view && !(view === project && shown !== "inspect" && shown !== "duet"), view === lobby);
    }

    // The atelier is told what the visitor has open and with what camera, before its frame, and which
    // sheet to light: the one whose notebook is open, or the one within reach.
    {
      const atelier = onStage && !world.travel ? stage.floors.atelier : null;
      const panel = interaction.panel;
      const kind = panel?.kind ?? null;
      const lit = (kind === "draft" || kind === "exhibit") && panel?.place === "sketches" ? (panel.slug ?? null) : interaction.target?.kind === "draft" ? (interaction.target.slug ?? null) : null;
      atelier?.interact({ panel: kind, camera: camera as PerspectiveCamera, width: gl.domElement.clientWidth, height: gl.domElement.clientHeight, lit });
      // The first arrival of the visit: the pencil drawing the floor's line is heard (with the sound on).
      if (atelier?.takePresentationStart()) audio.pencil(2.4);
    }
    // A bench's page turned: the scene shows its next page of sheets, and nothing stays open.
    if (interaction.panel?.kind === "leaf" && interaction.panel.slug) {
      const bench = interaction.panel.slug as BenchId;
      const pages = Math.max(1, collection(worksOf("sketches")).pages[bench] ?? 1);
      atelierLink.pages = { ...atelierLink.pages, [bench]: ((atelierLink.pages[bench] ?? 0) + 1) % pages };
      interaction.close();
    }
    // A panel of the atelier closed goes back to what it was opened from (the notebook of every sketch,
    // a sketch's notebook...), unless the visitor is being taken somewhere or rides the lift.
    {
      if (world.travel || interaction.visit) {
        if (atelierLink.trail.length > 0) atelierLink.trail = [];
      } else if (!interaction.panel && hadPanel.current && atelierLink.trail.length > 0) {
        interaction.use(atelierLink.trail.pop()!);
      }
      hadPanel.current = useInteraction.getState().panel !== null;
    }

    // The tokens of the floor on stage: they turn whether or not anybody is pointing.
    const marks = stage.floors.tokens;
    const opened = interaction.opened?.count ?? 0;
    if (!onStage || world.travel || interaction.panel || (interaction.menu && world.place === "ground")) {
      interaction.setTarget(null);
      interaction.setPointed(null);
      social.rest(marks, gl.domElement, opened, delta);
      playerInput.takeInteract();
      return;
    }
    const { x, z } = playerLink.position;
    const level = world.place === "ground" ? 0 : floorById(world.place).y;
    const onGround = world.place === "ground";
    const reached = withinReach(
      world.place,
      x,
      z,
      interaction.target,
      onGround ? reception.people(interaction.target) : people.update(stage.floors.crew, level),
      onGround ? (item) => reception.offers(item) : undefined,
    );
    // The Genesis door's prompt: only while it is shut (or shutting) and the visitor looks at it — from
    // the hall, within reach; a visitor walking by on their way to something else is offered nothing.
    const looksAtDoor = Math.abs(Math.atan2(Math.sin(playerLink.cameraYaw), Math.cos(playerLink.cameraYaw))) < 0.85;
    // Whom the visitor is by on the media floor, and what they were at: said over the way to talk to them.
    if (world.place === "media") {
      const by = reached?.kind === "guide" ? staffOf(reached) : null;
      const brain = by ? stage.floors.crew?.brainOf(by) : null;
      const spot = brain?.spot?.id;
      useCrew
        .getState()
        .setNear(
          brain && (by === "lara" || by === "andre") ? by : null,
          brain?.state === "walking" ? "walking" : brain?.engaged ? "with" : spot === "door" || spot === "set" || spot === "light" || spot === "desk" ? spot : "with",
        );
    }
    // So the core's: only to whoever looks towards it from the post.
    const looksAtCore = reached?.kind === "neural" && Math.cos(playerLink.cameraYaw - Math.atan2(x - CORE.x, z - CORE.z)) > 0.35;
    const refused = (reached?.kind === "genesisDoor" && !((genesisLink.state === "closed" || genesisLink.state === "closing") && looksAtDoor)) || (reached?.kind === "neural" && !looksAtCore);
    const target = refused ? null : reached;
    interaction.setTarget(target);
    // What leads to one of Rick's networks can also be pointed at, from where one stands. The
    // token that is pointed at answers; otherwise the one within reach does.
    const pointed = social.resolve(world.place, camera, playerLink.position, interaction.pointed, delta);
    interaction.setPointed(pointed);
    const marked = pointed ?? (target?.kind === "social" ? target : null);
    if (social.show(marks, gl.domElement, marked, pointed, opened, interaction.opened?.target ?? null, delta)) {
      stage.player.reach();
    }
    // The key uses what is within reach, as it always has; with nothing within reach, what is
    // pointed at. A social object is opened by the key's own event, not here (see
    // bindPointing): a browser opens a tab only from the visitor's gesture itself.
    const used = target ?? pointed;
    if (playerInput.takeInteract() && used && used.kind !== "social") {
      stage.player.reach();
      // The Genesis door opens no panel: it is asked to open, once — the key is taken here and the
      // next press waits for the key to be let go (InputState), so it never also opens the chamber's sheet.
      if (used.kind === "genesisDoor") stage.floors.askGenesisDoor();
      // The core opens as it is at rest.
      else if (used.kind === "neural") useNeural.getState().open();
      // Whoever receives is spoken to: what she says first is worked out as it opens.
      else if (used.kind === "reception") callReception();
      // The panel between the lifts calls one, whether or not a floor has been decided on; pressed again, it is the same call.
      else if (used.kind === "call") {
        stage.fittings.press();
        if (!useLobby.getState().call) useLobby.getState().callLift(cabinFor({ x, z }));
      } else if (used.kind === "lift" && onGround && useLobby.getState().destination) world.requestTravel(useLobby.getState().destination!, used.index);
      // The strip opens no panel either: it is gone through with the feet; and, while it is, watched from there.
      else if (used.kind === "walk") {
        if (interaction.exploring) interaction.watchWalk();
        else interaction.setExploring(true);
      }
      // The stage opens the work that stands on it; a work's own screen on the wall puts that work there.
      else if (used.kind === "stage") useShow.getState().open(used.slug ?? useShow.getState().slug);
      else if (used.kind === "exhibit" && used.place === "projects" && used.slug) useShow.getState().open(used.slug);
      // The bench walked to for Kavita's two pages opens them, and not the stage's own work.
      else if (used.kind === "inspect" && useShow.getState().awaits === "duet") useShow.getState().toDuet();
      else interaction.use(used);
    }
  }, DIRECTOR_PRIORITY);

  return null;
}
