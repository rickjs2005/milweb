"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState } from "react";
import { MathUtils, type PerspectiveCamera } from "three";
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
import { ARRIVAL_PITCH } from "@/game/camera/follow";
import { coreView, guideView, projectView, studyView } from "./floors/study";
import { holeCover, holeLink, holeView, inHolePicture } from "./floors/lab/holeView";
import { galleryView, inGalleryPicture } from "./floors/lab/galleryView";
import { ARRIVAL, CLOSE_FADE, CORE_STAND, coreVolume, GALLERY, GALLERY_SIDE, GENESIS, GENESIS_CAMERA, inGenesis, POST_STAND } from "./floors/lab/plan";
import { genesisLink } from "./floors/lab/genesisDoor";
import { audio } from "@/game/audio/AudioEngine";
import { GENESIS_GAZE, GENESIS_SIDE, genesisView, inGenesisPicture } from "./floors/lab/genesisView";
import { HQ } from "./layout";
import { worksOf } from "@/data/portfolio";
import { aquariumView } from "./office/aquarium/frame";
import { cabinSpot, floorById, LIFT_HEADING, ROOM, type PlaceId } from "./places";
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

/** The picture composed at the Lab's command post: how much of it is kept under the visitor's feet for the hint, and how high the camera may stand. */
const POST_PICTURE = { foot: 0.2, pitches: [0.24, 0.2, 0.14, 0.09] } as const;
/** How far in from the lifts (the plan's x) a visitor is given the nearest thing to the hall composed, when it has not been had whole. */
const LAST_CHANCE = 7;
/** How near the railing of the Lab's pit the visitor is (metres from where they stand at it) when the Lab's Python is begun. */
const PYTHON_NEAR = 5.5;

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
  // Whether the Lab's command post was within reach on the last frame.
  const atPost = useRef(false);

  // The receptionist waves; the interface says her hello.
  useEffect(() => {
    stage.greeter.listen(() => useWorld.getState().hail());
    return () => stage.greeter.listen(() => {});
  }, [stage]);
  useEffect(() => stage.floors.setFilm(film), [film, stage]);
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
    },
    [places, stage, scene],
  );

  // Leaving the game — to choose somebody else, or for the tour — always ends on the ground.
  // The phase changes behind the curtain, so nobody sees the floor go.
  useEffect(() => {
    if (phase === "playing") return;
    useInteraction.getState().reset();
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
      useInteraction.getState().close();
      stage.lifts.lock(true);
      await until(() => stage.lifts.shut, 1600);
      await curtain.close(dipSeconds(reduced, 0.5));
      if (signal.aborted) return;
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
          if (isGuideFloor(travel.to) && GUIDES[travel.to].id === id) useWorld.getState().hail("guide");
        });
        if (travel.from === "media") useInteraction.getState().stopFilm();
        const cavernTo = travel.to !== "ground" && floorById(travel.to).cavern === true;
        const cabin = cabinSpot(travel.to, travel.cabin);
        // On the Lab the doors open on the visitor already out on the hall's floor, the camera with
        // room behind them and a little higher (lab/plan.ts, ARRIVAL); every other floor, in the cabin.
        const spot: typeof cabin = cavernTo ? [ARRIVAL.x, cabin[1], cabin[2]] : cabin;
        stage.player.place(spot, LIFT_HEADING, true);
        playerLink.cameraSnapPitch = cavernTo ? ARRIVAL.pitch : ARRIVAL_PITCH;
        // The Lab's intelligence is not straight out of either cabin: the camera is put a little
        // round the visitor, so that the doorway frames it whole — both arms, not one and a half.
        if (travel.to !== "ground" && floorById(travel.to).cavern) {
          playerLink.cameraSnapTurn = turnTowards(coreVolume(), { x: spot[0], z: spot[2] }, LIFT_HEADING) * DOORWAY_TURN;
          composed.current = false;
          tried.current = { x: Infinity, z: Infinity };
        }
        playerLink.cameraSnap = true;
        arrived = true;
      } catch (error) {
        if (signal.aborted) return;
        console.error("[hq] the lift could not reach the floor:", error);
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

  useFrame((_, delta) => {
    const playing = useExperience.getState().phase === "playing";
    const world = useWorld.getState();
    const interaction = useInteraction.getState();
    const onStage = playing && playerLink.onStage;

    // Somewhere asked for — a project chosen in the index, or what a floor's guide offers: up in
    // the lift if the visitor is elsewhere, then — once the ride is quite over, its curtain open —
    // behind a short dip, stood facing it and it opened. The request stays until the middle of
    // the dip: a dip cut short (by another curtain) is tried again.
    const visit = interaction.visit;
    if (visit && onStage && !world.travel && !riding.current && !visitDip.current?.isActive()) {
      if (world.place !== visit.place) {
        interaction.close();
        world.requestTravel(visit.place, 0);
      } else {
        const things = interactablesAt(visit.place);
        // An experiment of the Lab is shown at its gallery: it is chosen there, and the gallery opened.
        const experiment = visit.place === "lab" && worksOf("lab").some((work) => work.slug === visit.match);
        const item = things.find((thing) => thing.id === visit.match || (thing.kind === "exhibit" && thing.slug === visit.match)) ?? (experiment ? things.find((thing) => thing.kind === "showcase") : undefined);
        if (!item) interaction.clearVisit();
        else {
          const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          interaction.close();
          visitDip.current = curtain.dip(() => {
            const now = useInteraction.getState();
            now.clearVisit();
            // Stood where the prompt for it comes up, facing it.
            stage.player.place(item.position, facingOf(item, LIFT_HEADING), true);
            playerLink.cameraSnap = true;
            // Chosen from somewhere else (the technologies' panel, somebody of the floor, the index). Only the black hole runs the copper, pit to bench: lab/plan.ts, copperRun.
            if (item.kind === "showcase") now.chooseExperiment(visit.match, "core");
            now.use(item);
            // Brought there by somebody of the floor, they come along and present it — the gallery
            // from its end, out of the picture of whoever looks at its panel.
            if (visit.escort && item.kind === "showcase") {
              stage.floors.crew?.present(visit.escort, { x: item.position[0], z: item.position[2] }, { x: GALLERY.x, y: GALLERY.bottom + GALLERY.height * 0.45, z: GALLERY.z }, GALLERY_SIDE);
            } else if (visit.escort && item.looks) {
              const [tx, tz] = item.looks;
              stage.floors.crew?.present(visit.escort, { x: item.position[0], z: item.position[2] }, { x: tx, y: 1.45, z: tz });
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
    if (world.place === "ground") stage.greeter.update(delta, visitor);
    else {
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
          const joined = interaction.panel?.kind === "hole" ? cameraSeat.view : null;
          if (joined) {
            const eye = { x: joined.position[0], z: joined.position[2] };
            crew.keepClear((x, z) => inHolePicture(eye, x, z));
          } else crew.keepClear(null);
          shownTo.current = null;
        }
      }
      stage.floors.stepStaff(delta, visitor, talkingWith, interaction.panel !== null && talkingWith === null, camera.position);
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
      const reached = cavern === true && interaction.target?.kind === "hole";
      const arrived = reached && !atPost.current && !cameraCompose.touched;
      atPost.current = reached;
      if (free && (asked || due || arrived)) {
        tried.current = feet;
        const ask = {
          feet,
          yaw: playerLink.cameraYaw,
          distance: playerLink.cameraWanted,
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
    // The poster of the cinema's foyer the visitor stands at: it plays its film for them.
    const poster = onStage && !world.travel && !interaction.panel && interaction.target?.kind === "clip" ? (interaction.target.slug ?? null) : null;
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
      playerLink.cameraLocal = free && atDoor && Math.abs(yaw) < 0.8 ? doorTouch : free && inRoom && east ? GENESIS_CAMERA.room : null;
    }
    const making = onStage && !world.travel && interaction.panel?.kind === "hole" && inCavern;
    {
      const { radius, runs } = interaction.hole;
      stage.floors.make({ active: making, radius, runs });
      // While the line is written the character stands beside the post, a step from where it was.
      stage.player.stand(making ? POST_STAND : null);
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
    interaction.setHosted(stage.floors.tick(delta, visitor, conversing, looking, reading, interaction.frame, interaction.tech, poster, lookingIn));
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
    interaction.setCinema(showing.lights, showing.poster);
    // The cinema of the media floor: while somebody watches, their character sits in its seat in
    // the rows and the camera sits behind it, the screen and the boards before them.
    const cinema = world.place === "ground" ? null : floorById(world.place).cinema;
    const watching = onStage && !world.travel && (interaction.panel?.kind === "clip" || interaction.panel?.kind === "cinema");
    if (watching && cinema) {
      const level = playerLink.position.y;
      // A phone held upright has the bar along the lower half of its picture: the screen goes above it.
      const { position, target, fov } = (camera as PerspectiveCamera).aspect < 1 ? cinema.upright : cinema.camera;
      cameraSeat.view = { position: [position[0], level + position[1], position[2]], target: [target[0], level + target[1], target[2]], fov };
      stage.player.sit({ position: [cinema.seat.x, level, cinema.seat.z], heading: cinema.heading, fit: cinema.fit });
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
      // A project of the Projects floor, open: the camera steps up to its station (the featured
      // one with its plate), and the character steps out of the picture, as in the sketch room.
      const project = reading && world.place === "projects" && interaction.panel ? projectView(world.place, interaction.panel.index) : null;
      // The Lab's core asked about — from its panel, or a technology of a piece's sheet — is
      // shown whole: the camera steps back to it, and the character steps out of the picture.
      const asking = interaction.panel?.kind === "tech" || ((interaction.panel?.kind === "exhibit" || interaction.panel?.kind === "showcase") && interaction.tech !== null);
      const core = onStage && !world.travel && asking && world.place !== "ground" ? coreView(world.place) : null;
      // Somebody of the floor spoken to: the camera steps in front of them, their panel on the right —
      // by the lifts, the director's own view; elsewhere, one worked out from where they stand.
      const guide = onStage && !world.travel && world.place !== "ground" ? conversationView(world.place) : null;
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
      const joining = making && floor ? holeView((camera as PerspectiveCamera).aspect, floor.y, holeCover.foot) : null;
      const view = reviewSeat.view ?? study ?? project ?? core ?? aquarium ?? showcase ?? concept ?? joining ?? guide;
      cameraSeat.view = view;
      stage.player.sit(null);
      stage.player.stepAside(view !== null && view !== joining && view !== reviewSeat.view);
    }

    // The tokens of the floor on stage: they turn whether or not anybody is pointing.
    const marks = stage.floors.tokens;
    const opened = interaction.opened?.count ?? 0;
    if (!onStage || world.travel || interaction.panel) {
      interaction.setTarget(null);
      interaction.setPointed(null);
      social.rest(marks, gl.domElement, opened, delta);
      playerInput.takeInteract();
      return;
    }
    const { x, z } = playerLink.position;
    const level = world.place === "ground" ? 0 : floorById(world.place).y;
    const reached = withinReach(world.place, x, z, interaction.target, people.update(world.place === "ground" ? null : stage.floors.crew, level));
    // The Genesis door's prompt: only while it is shut (or shutting) and the visitor looks at it — from
    // the hall, within reach; a visitor walking by on their way to something else is offered nothing.
    const looksAtDoor = Math.abs(Math.atan2(Math.sin(playerLink.cameraYaw), Math.cos(playerLink.cameraYaw))) < 0.85;
    const target = reached?.kind === "genesisDoor" && !((genesisLink.state === "closed" || genesisLink.state === "closing") && looksAtDoor) ? null : reached;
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
      else interaction.use(used);
    }
  }, DIRECTOR_PRIORITY);

  return null;
}
