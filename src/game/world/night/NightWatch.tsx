"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { playerLink } from "@/game/player/link";
import type { QualityTier } from "@/game/quality/profiles";
import { buildDistrict } from "@/game/world/city/district";
import { useExperience } from "@/store/experience";
import { useInteraction } from "@/store/interaction";
import { useWorld } from "@/store/world";
import { Airliner } from "./Airliner";
import { MeteorWatch, type PathFinder } from "./meteors";
import { LOST_TIME, MOON, MOON_DIRECTION, moonOnStone, nightLink, nightUniforms, passNight } from "./night";
import { SkySight } from "./sight";

/** After the camera has moved for this frame, before anything is drawn. */
const NIGHT_PRIORITY = -1;
/** Slower than this, somebody is standing (metres per second). */
const STANDING = 0.05;
/** This much of the disc in sight is a Moon to look at. */
const MOON_IN_SIGHT = 0.5;
/** Seconds between two looks at what stands before the Moon. */
const SIGHT_EVERY = 0.1;
/**
 * The character is in the middle of the picture, so nobody puts the Moon there: they put it over
 * the character's head. Looking at it is having it between the middle and this far up the upper
 * half of the picture — which goes with the lens, so a phone's taller picture reaches it too.
 */
const GAZE_REACH = 0.42;

const moon = new Vector3();
const eye = new Vector3();
const stone = new Vector3();

/** Degrees between where the visitor is looking and the Moon (see GAZE_REACH). */
export function gazeAtMoon(camera: PerspectiveCamera): number {
  moon.copy(MOON_DIRECTION).transformDirection(camera.matrixWorldInverse);
  if (moon.z >= 0) return 180;
  const right = Math.atan2(moon.x, -moon.z) * MathUtils.RAD2DEG;
  const up = Math.atan2(moon.y, Math.hypot(moon.x, moon.z)) * MathUtils.RAD2DEG;
  return Math.hypot(right, up - MathUtils.clamp(up, 0, (camera.fov / 2) * GAZE_REACH));
}

/** What the night does on its own: its clock, the falling stars, the airliner. One per world. */
class Night {
  readonly plane = new Airliner();
  private readonly watch = new MeteorWatch();
  private readonly sight = new SkySight(buildDistrict());
  private sinceLook = 0;
  private moonSeen = 0;
  private onStone = 0;

  update(delta: number, camera: PerspectiveCamera, tier: QualityTier, pixels: number): void {
    passNight(delta);
    const { place, zone, travel } = useWorld.getState();
    const playing = useExperience.getState().phase === "playing";
    const outside = place === "ground";
    camera.getWorldPosition(eye);
    const body = playing && playerLink.onStage ? playerLink.position : null;

    this.sinceLook += delta;
    if (this.sinceLook >= SIGHT_EVERY) {
      this.sinceLook = 0;
      if (outside) {
        // Where on the ground ahead the Moon is met in the shine: what that point sees of it.
        const ahead = MathUtils.clamp(eye.y / Math.tan(MOON.up * MathUtils.DEG2RAD), 3, 30);
        const flat = Math.hypot(MOON_DIRECTION.x, MOON_DIRECTION.z);
        stone.set(eye.x + (MOON_DIRECTION.x / flat) * ahead, 0.1, eye.z + (MOON_DIRECTION.z / flat) * ahead);
        this.onStone = this.sight.moonFrom(stone);
      }
      if (zone === "terrace") this.moonSeen = this.sight.moonFrom(eye, body);
    }
    // The shine comes and goes with the edge of a tower: it is not switched.
    moonOnStone.value.w = MathUtils.damp(moonOnStone.value.w, outside ? this.onStone : 0, 6, Math.min(delta, 0.1));

    if (nightLink.calm || !playing || !outside || travel !== null) {
      // Elsewhere, or asked to be still: nothing is under way and nothing is owed.
      this.watch.clear();
      if (this.plane.flying) this.plane.clear();
    } else {
      const present = zone === "terrace" && !nightLink.menu && useInteraction.getState().panel === null && !document.hidden;
      const still = playerLink.speed < STANDING && playerLink.state === "idle";
      this.watch.update(delta, { present, still, gaze: gazeAtMoon(camera), moon: this.moonSeen >= MOON_IN_SIGHT }, this.find(camera, body));
      if (tier !== "low" && delta <= LOST_TIME) {
        const expecting = this.watch.flying || this.watch.focused > 0.4 || (this.watch.seen && this.watch.due < 4);
        this.plane.update(delta, !expecting, pixels);
      }
    }
    nightUniforms.uMeteor.value = this.watch.draw(nightUniforms.uMeteorHead.value, nightUniforms.uMeteorTail.value);
    // Whether the first has been seen, how many have gone by, whether one is, the look so far, the Moon in sight.
    nightLink.report = `${this.watch.seen ? 1 : 0}:${this.watch.count}:${this.watch.flying ? 1 : 0}:${this.watch.focused.toFixed(1)}:${this.moonSeen.toFixed(2)}`;
  }

  private find(camera: PerspectiveCamera, body: Vector3 | null): PathFinder {
    return (kind) => {
      this.sight.look(camera);
      return this.sight.path(kind, eye, body, Math.random);
    };
  }

  dispose(): void {
    this.watch.clear();
    nightUniforms.uMeteor.value = 0;
    moonOnStone.value.w = 0;
    this.plane.dispose();
  }
}

/** React host of the night's own life. It belongs with the sky: off stage, it does nothing. */
export function NightWatch({ tier }: { tier: QualityTier }) {
  const [night] = useState(() => new Night());

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => {
      nightLink.calm = query.matches;
    };
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);
  useEffect(() => () => night.dispose(), [night]);

  useFrame((state, delta) => {
    // On a floor without a window the sky is off stage, and so is all of this.
    if (night.plane.points.parent?.visible === false) return;
    night.update(delta, state.camera as PerspectiveCamera, tier, state.size.height * state.viewport.dpr);
  }, NIGHT_PRIORITY);

  return <primitive object={night.plane.points} />;
}
