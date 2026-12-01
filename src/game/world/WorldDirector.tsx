"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState } from "react";
import { curtain, dipSeconds } from "@/game/camera/curtain";
import { playerInput } from "@/game/input/InputState";
import { withinReach } from "@/game/interaction/interactables";
import { SocialPointer } from "@/game/interaction/SocialPointer";
import { playerLink } from "@/game/player/link";
import type { PlayerSystem } from "@/game/player/PlayerSystem";
import { useExperience } from "@/store/experience";
import { useInteraction } from "@/store/interaction";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";
import type { ExteriorRuntime } from "./exterior/runtime";
import type { FloorManager } from "./floors/FloorManager";
import type { LiftDoors } from "./lifts/LiftDoors";
import type { LiftSigns } from "./lifts/LiftSigns";
import type { Greeter } from "./lobby/Greeter";
import { ARRIVAL_PITCH } from "@/game/camera/follow";
import { cabinSpot, LIFT_HEADING, type PlaceId } from "./places";
import type { PlaceStage } from "./PlaceStage";
import type { SocialMarks } from "./social/SocialMarks";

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
  /** The mark of the reception's phone: the one social object on the ground. */
  readonly phone: SocialMarks;
}

interface Props {
  stage: DirectedStage;
  /** Which groups of the scene can be seen from where. */
  places: PlaceStage;
}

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
  const sound = useSettings((state) => state.sound);
  const ride = useWorld((state) => (state.travel ? `${state.travel.from}>${state.travel.to}:${state.travel.cabin}` : null));
  // Which social object is pointed at, its mark and its cursor: kept by an object of its own.
  const [social] = useState(() => new SocialPointer(useInteraction.getState().opened?.count ?? 0));

  // The receptionist waves; the interface says her hello.
  useEffect(() => {
    stage.greeter.listen(() => useWorld.getState().hail());
    return () => stage.greeter.listen(() => {});
  }, [stage]);
  useEffect(() => stage.floors.setFilm(film), [film, stage]);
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
        if (travel.from === "media") useInteraction.getState().stopFilm();
        stage.player.place(cabinSpot(travel.to, travel.cabin), LIFT_HEADING, true);
        playerLink.cameraSnapPitch = ARRIVAL_PITCH;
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

  useFrame((_, delta) => {
    const playing = useExperience.getState().phase === "playing";
    const world = useWorld.getState();
    const interaction = useInteraction.getState();
    const onStage = playing && playerLink.onStage;

    stage.lifts.update(delta, onStage ? playerLink.position : null);
    stage.lifts.reflect(stage.exterior.lobbyEnvironment);
    // She notices a visitor who is walking about her lobby: not the tour's camera, not a ride.
    // Upstairs, whoever keeps the floor does the same.
    const visitor = onStage && !world.travel ? playerLink.position : null;
    if (world.place === "ground") stage.greeter.update(delta, visitor);
    else stage.floors.host?.update(delta, visitor);

    const marks = world.place === "ground" ? stage.phone : stage.floors.marks;
    const opened = interaction.opened?.count ?? 0;
    if (!onStage || world.travel || interaction.panel) {
      interaction.setTarget(null);
      interaction.setPointed(null);
      social.rest(marks, gl.domElement, opened, delta);
      playerInput.takeInteract();
      return;
    }
    const { x, z } = playerLink.position;
    const target = withinReach(world.place, x, z, interaction.target);
    interaction.setTarget(target);
    // What leads to one of Rick's networks can also be pointed at, from where one stands. Its
    // mark is lit while it is pointed at; otherwise the mark of the one within reach is.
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
      interaction.use(used);
    }
  }, DIRECTOR_PRIORITY);

  return null;
}
