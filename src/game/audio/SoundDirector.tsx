"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { playerLink } from "@/game/player/link";
import { ENTRANCE, HQ } from "@/game/world/layout";
import type { LiftDoors } from "@/game/world/lifts/LiftDoors";
import { FORMING } from "@/game/world/floors/lab/plan";
import { CABINS, levelNumber, type PlaceId } from "@/game/world/places";
import { useExperience } from "@/store/experience";
import { useInteraction } from "@/store/interaction";
import { useLobby } from "@/store/lobby";
import { useNeural } from "@/store/neural";
import { useSettings } from "@/store/settings";
import { useWorld } from "@/store/world";
import { audio } from "./AudioEngine";
import { FORECOURT, lineNearness, panOf, sceneFor, SILENCE, tankNearness } from "./soundscape";
import { Footfalls } from "./steps";

/** After the player and the director have had this frame: the sound is of what just happened. */
const SOUND_PRIORITY = -1;
/** A door this far away is not heard, in metres. */
const DOOR_REACH = 26;
/** The lift's machine is heard once its doors have met. */
const MOTOR_DELAY = 950;

/** How long the entrance's leaves take to part or to meet, in seconds: the door's own pace. */
const ENTRANCE_SECONDS = 0.9;

const nearness = (distance: number, reach = DOOR_REACH) => Math.max(0, 1 - distance / reach) ** 1.5;
/** In twentieths: a bed is retuned twenty times in a door's travel, not on every frame. */
const coarse = (value: number) => Math.round(value * 20) / 20;
/** Where a point of the building is heard from where the visitor's camera looks. */
const panTo = (x: number, z: number) => panOf(playerLink.position.x, playerLink.position.z, playerLink.cameraYaw, x, z);

/**
 * What changes from one frame to the next and has a sound: feet landing, the leaves of the
 * lifts starting to move. A plain object, so the component that hosts it mutates nothing.
 */
class FrameListener {
  private readonly feet = new Footfalls();
  private readonly openness: number[] = Array.from({ length: CABINS }, () => 0);
  /** The entrance as the ear follows it: the store says open or shut, the leaves take a moment. */
  private entrance = 0;

  frame(lifts: LiftDoors, delta: number): void {
    const { phase } = useExperience.getState();
    const playing = phase === "playing" && playerLink.onStage;
    const { place, zone, travel, entranceOpen } = useWorld.getState();
    const { x, y, z } = playerLink.position;
    const pace = Math.min(0.1, Math.max(0, delta)) / ENTRANCE_SECONDS;
    this.entrance = Math.min(1, Math.max(0, this.entrance + (entranceOpen ? pace : -pace)));

    // The lab's lines hum from close by, and the office's aquarium is heard by its glass; in steps
    // of a twentieth, so the bed is not retuned on every frame of a walk.
    const near = place === "lab" && zone === "lab" ? coarse(lineNearness(z)) : place === "office" && zone === "office" ? coarse(tankNearness(x, z)) : 0;
    // The door that stands between the visitor and the other side: the cabin's own, in a lift
    // (the nearer one, by where they stand); the entrance, on the ground.
    const [first, second] = HQ.lifts.centersZ;
    const nearer = Math.abs(z - first!) <= Math.abs(z - second!) ? 0 : 1;
    const open = zone === "lift" ? lifts.opennessOf(nearer) : place === "ground" ? this.entrance : 0;
    if (playing) audio.setScene(sceneFor(place, zone, near, coarse(open)));
    else audio.setScene(phase === "select" || phase === "tour" ? FORECOURT : SILENCE);

    // Feet. In a lift that is moving nobody walks, whatever the animation was doing.
    const walking = playing && playerLink.grounded && !travel ? playerLink.strideGait : null;
    const landed = this.feet.advance(walking, playerLink.stridePhase);
    for (let i = 0; i < landed && walking; i += 1) audio.step(walking);

    // The lifts' doors: a sound when a pair starts to part, another when it starts to meet.
    const sameStorey = playing && Math.abs(y - lifts.floor) < 3;
    for (let cabin = 0; cabin < CABINS; cabin += 1) {
      const before = this.openness[cabin]!;
      const now = lifts.opennessOf(cabin);
      this.openness[cabin] = now;
      const opening = before <= 0.001 && now > 0.001;
      const closing = before >= 0.999 && now < 0.999;
      if (!sameStorey || (!opening && !closing)) continue;
      const distance = Math.hypot(x - HQ.lifts.wallX, z - HQ.lifts.centersZ[cabin]!);
      audio.door("lift", opening, nearness(distance, 16), panTo(HQ.lifts.wallX, HQ.lifts.centersZ[cabin]!));
    }

    audio.update();
  }
}

/**
 * React host of the building's sound: tells the engine what the stores and the stage say is
 * happening. Nothing here makes a sound itself, and nothing else in the world knows there is
 * any — the interface only owns the switch (see SoundToggle) and the gesture that unlocks it.
 */
export function SoundDirector({ lifts }: { lifts: LiftDoors }) {
  const [listener] = useState(() => new FrameListener());
  const phase = useExperience((state) => state.phase);
  const entranceOpen = useWorld((state) => state.entranceOpen);
  const ride = useWorld((state) => (state.travel ? `${state.travel.from}>${state.travel.to}` : null));
  const film = useInteraction((state) => state.film);
  const panel = useInteraction((state) => state.panel?.kind ?? null);
  const target = useInteraction((state) => state.target?.id ?? null);
  const opened = useInteraction((state) => state.opened?.count ?? 0);
  const holeRuns = useInteraction((state) => state.hole.runs);
  const character = useSettings((state) => state.character);

  // The entrance: heard from wherever the visitor is, fainter with distance. The composed
  // views have no visitor; there the camera is the listener, and it is always a walk away.
  const entranceWas = useRef(entranceOpen);
  useEffect(() => {
    // Only a change is a sound: mounting (twice, in development) is not the doors moving.
    if (entranceWas.current === entranceOpen) return;
    entranceWas.current = entranceOpen;
    const walking = useExperience.getState().phase === "playing";
    const distance = Math.hypot(playerLink.position.x - ENTRANCE[0], playerLink.position.z - ENTRANCE[2]);
    audio.door("entrance", entranceOpen, walking ? nearness(distance) : 0.35, walking ? panTo(ENTRANCE[0], ENTRANCE[2]) : 0);
  }, [entranceOpen]);

  // A ride: the machine starts once the doors have met, and stops where the lift stops.
  const riding = useRef<PlaceId | null>(null);
  useEffect(() => {
    const travel = useWorld.getState().travel;
    if (travel) {
      const up = levelNumber(travel.to) > levelNumber(travel.from);
      riding.current = travel.to;
      const timer = window.setTimeout(() => audio.startRide(up), MOTOR_DELAY);
      return () => window.clearTimeout(timer);
    }
    const destination = riding.current;
    riding.current = null;
    // Arrived: the note of that stop. Sent back: the machine stops and says nothing.
    if (destination) audio.endRide(useWorld.getState().place === destination, levelNumber(destination));
  }, [ride]);

  // The machine's pitch is how far the ride has got.
  const progress = useWorld((state) => state.travel?.progress ?? 0);
  useEffect(() => {
    audio.rideProgress(progress);
  }, [progress]);

  // A film has the room to itself.
  useEffect(() => {
    audio.duck(film !== null);
  }, [film]);

  // The interface's small sounds, heard from here so that no component has to make them.
  // Panels open and close in silence — except the one where the visit becomes a conversation.
  useEffect(() => {
    if (panel === "contact") audio.ui("contact");
  }, [panel]);
  useEffect(() => {
    if (target) audio.ui("tick");
  }, [target]);
  // Something that leads out of the building was opened: a decision, like stepping in was.
  useEffect(() => {
    if (opened > 0) audio.ui("confirm");
  }, [opened]);
  // A floor decided on in the lobby, and a lift called for it: each a decision, and each heard once.
  const decided = useLobby((state) => state.chosen.count);
  useEffect(() => {
    if (decided > 0) audio.ui("confirm");
  }, [decided]);
  const called = useLobby((state) => state.call?.count ?? 0);
  useEffect(() => {
    if (called > 0) audio.ui("choice");
  }, [called]);
  // The Lab's core asked for another of its forms: the small sound of a choice, once for each.
  const formed = useNeural((state) => state.chosen);
  useEffect(() => {
    if (formed > 0) audio.ui("choice");
  }, [formed]);
  // A black hole made at the Lab's pit: a short confirmation as the line runs and the arms'
  // fingers open, the coils' hum rising while the points leave the ring, a moment of nothing as
  // they close on the sight, and a low, short swell as its disc forms (the swell alone, at once,
  // for somebody who asked for less movement: nothing forms, it is there) — and the air of the
  // hall held down while it hangs there. Leaving lets all of it go.
  useEffect(() => {
    if (panel !== "hole" || holeRuns === 0) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) audio.forming(0);
    else audio.forming(FORMING.pulse, FORMING.converge - FORMING.pulse, FORMING.dark - FORMING.converge);
  }, [panel, holeRuns]);
  useEffect(() => {
    audio.hush(panel === "hole" && holeRuns > 0);
    if (panel !== "hole") audio.unform();
  }, [panel, holeRuns]);
  const cast = useRef(character);
  useEffect(() => {
    if (cast.current === character) return;
    cast.current = character;
    if (phase === "select") audio.ui("choice");
  }, [character, phase]);
  const stage = useRef(phase);
  useEffect(() => {
    const from = stage.current;
    stage.current = phase;
    // Stepping from the selection into the game, or into the composed views, is a decision.
    if (from === "select" && (phase === "playing" || phase === "tour")) audio.ui("confirm");
  }, [phase]);

  useFrame((_, delta) => listener.frame(lifts, delta), SOUND_PRIORITY);

  return null;
}
