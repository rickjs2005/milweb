"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useState } from "react";
import { Color, DirectionalLight, LinearSRGBColorSpace, Object3D, PointLight, type Camera } from "three";
import { CASTING_SPOT } from "@/game/camera/shots";
import { playerLink } from "@/game/player/link";
import { HQ } from "@/game/world/layout";
import { FLOORS } from "@/game/world/places";
import { useExperience } from "@/store/experience";
import { useWorld } from "@/store/world";
import manifest from "./exterior/manifest.json";

const color = (rgb: readonly number[]) =>
  new Color().setRGB(rgb[0] ?? 1, rgb[1] ?? 1, rgb[2] ?? 1, LinearSRGBColorSpace);

/** Neutral fill from over the camera's shoulder: keeps the player readable out in the dark. */
const FILL_COLOR: readonly number[] = [0.94, 0.96, 1];
const FILL_INTENSITY = 0.42;

/**
 * Candelas, tuned on people: skin and a pale T-shirt reflect five times what the building's
 * dark stone does, and burn out under lights that suit it.
 */
const CANOPY_GLOW = 95;
const RECEPTION_GLOW = 55;
const CASTING_SPOT_POWER = 105;
/** The lamp that goes with the visitor on the floors and in the lifts, from over their head. */
const COMPANION_GLOW = 30;
const COMPANION_HEIGHT = 2.7;
/**
 * The lamp over whoever keeps a floor (the host of the office): where the bar of light over his
 * desk hangs, a little towards the room, so that it falls on the side of him a visitor sees.
 */
const HOST_GLOW = 46;
const HOST_LAMP = { height: 3.3, towardRoom: 1.4 };

/** A faint directional light that always comes from behind the camera, aimed at the player. */
class CameraFill {
  readonly light = new DirectionalLight(color(FILL_COLOR), 0);
  readonly target = new Object3D();

  constructor() {
    this.light.target = this.target;
  }

  update(camera: Camera, on: boolean): void {
    this.light.intensity = on ? FILL_INTENSITY : 0;
    this.light.position.copy(camera.position);
    this.light.position.y += 1.5;
    this.target.position.copy(playerLink.position);
    this.target.position.y += 1;
    this.target.updateMatrixWorld();
  }
}

/**
 * The lamp that goes with the visitor where the lobby's lights do not reach. The floors are
 * lit by their lightmaps, like the lobby; a character there needs a light of its own, and one
 * that follows it serves every room.
 */
class Companion {
  readonly light = new PointLight(color(manifest.lightColor.light_interior), 0, 0, 2);

  update(on: boolean): void {
    this.light.intensity = on ? COMPANION_GLOW : 0;
    this.light.position.set(playerLink.position.x - 0.6, playerLink.position.y + COMPANION_HEIGHT, playerLink.position.z);
  }
}

/** The floor somebody keeps, and where the lamp over them hangs. */
const KEPT = FLOORS.find((floor) => floor.host !== null) ?? null;

/**
 * The lamp of a floor's host. Always there, like the others (a light that came and went would
 * recompile every lit material), and dark except while the visitor is on that floor.
 */
class HostLamp {
  readonly light = new PointLight(color(manifest.lightColor.light_line), 0, 0, 2);

  constructor() {
    if (KEPT?.host) this.light.position.set(KEPT.host.x, KEPT.y + HOST_LAMP.height, KEPT.host.z - HOST_LAMP.towardRoom);
  }

  update(on: boolean): void {
    this.light.intensity = on ? HOST_GLOW : 0;
  }
}

/** The floor whose shelving has an alcove, and the lamp that hangs in it. */
const SHOWN = FLOORS.find((floor) => floor.alcove !== null && floor.trophies.length > 0) ?? null;
/**
 * The alcove's own line of light, for the trophies that stand in it: they are metal the bake
 * knows nothing of, and without a lamp they would show only what the room reflects. It hangs
 * where the baked line does, a little out into the room, and reaches no further than the alcove.
 */
const ALCOVE_GLOW = 9;
const ALCOVE_LAMP = { under: 0.12, out: 0.55, reach: 4.5 };

class AlcoveLamp {
  readonly light = new PointLight(color(manifest.lightColor.light_line), 0, ALCOVE_LAMP.reach, 2);

  constructor() {
    const opening = SHOWN?.alcove?.opening;
    if (SHOWN && opening) {
      this.light.position.set((opening.x0 + opening.x1) / 2, SHOWN.y + opening.y1 - ALCOVE_LAMP.under, opening.z1 + ALCOVE_LAMP.out);
    }
  }

  update(on: boolean): void {
    this.light.intensity = on ? ALCOVE_GLOW : 0;
  }
}

/** The floor whose networks float over a table, and the lamp that hangs over them. */
const NETWORKED = FLOORS.find((floor) => floor.icons.length > 0) ?? null;
/**
 * The lamp of the tokens: like the trophies, they are metal the bake knows nothing of. It hangs
 * over the middle of their row, a step towards the room, so that it falls on the faces a visitor
 * sees; and it reaches no further than their table.
 */
const TOKEN_GLOW = 20;
const TOKEN_LAMP = { over: 1.9, towardRoom: 1.3, reach: 6.5 };

class TokenLamp {
  readonly light = new PointLight(color(manifest.lightColor.light_line), 0, TOKEN_LAMP.reach, 2);

  constructor() {
    const icons = NETWORKED?.icons ?? [];
    const first = icons[0];
    if (NETWORKED && first) {
      const middle = icons.reduce((sum, icon) => sum + icon.x, 0) / icons.length;
      this.light.position.set(middle, NETWORKED.y + first.y + TOKEN_LAMP.over, first.z - TOKEN_LAMP.towardRoom);
    }
  }

  update(on: boolean): void {
    this.light.intensity = on ? TOKEN_GLOW : 0;
  }
}

/** Where the casting spot aims: chest height on the mark. */
function castingAim(): Object3D {
  const aim = new Object3D();
  aim.position.set(CASTING_SPOT[0], CASTING_SPOT[1] + 1.1, CASTING_SPOT[2]);
  aim.updateMatrixWorld();
  return aim;
}

/**
 * Real-time lights for things that move. The building is lit by its lightmap and ignores
 * these entirely (see archShader.ts); characters cannot be baked, so a few lights stand in
 * for what would reach them: the glow under the cantilever, the reception, a spot that only
 * shines on the casting mark while a character is being chosen, and a faint fill that
 * follows the camera so the player is never a black cut-out against the plaza. The office's
 * tokens — metal that turns, or was put in after the bake — are lit by the same lamps.
 *
 * Point lights fall off with distance, so a character is bright under the cantilever and a
 * dim figure out on the plaza — as the baked building around it says it should be.
 */
export function CharacterLights() {
  const phase = useExperience((state) => state.phase);
  const { arch, portal, reception, podium } = HQ;

  const cove = useMemo(() => color(manifest.lightColor.light_cove), []);
  const interior = useMemo(() => color(manifest.lightColor.light_interior), []);
  const [aim] = useState(castingAim);
  const [fill] = useState(() => new CameraFill());
  // Always mounted, like the casting spot: a light that came and went would recompile materials.
  const [companion] = useState(() => new Companion());
  const [hostLamp] = useState(() => new HostLamp());
  const [alcoveLamp] = useState(() => new AlcoveLamp());
  const [tokenLamp] = useState(() => new TokenLamp());

  const casting = phase === "select";
  const playing = phase === "playing";
  // After the camera has moved for this frame (priority -1 sits between it and the world).
  useFrame(({ camera }) => {
    fill.update(camera, playing);
    const { place, zone } = useWorld.getState();
    companion.update(playing && (place !== "ground" || zone === "lift"));
    hostLamp.update(playing && KEPT !== null && place === KEPT.id);
    alcoveLamp.update(playing && SHOWN !== null && place === SHOWN.id);
    tokenLamp.update(playing && NETWORKED !== null && place === NETWORKED.id);
  }, -1);

  return (
    <>
      <pointLight
        position={[0, portal.top + 2.7, arch.frontZ + 1.35]}
        color={cove}
        intensity={CANOPY_GLOW}
        decay={2}
      />
      <pointLight
        position={[0, portal.top + 0.9, (reception.backZ - portal.depth) / 2]}
        color={interior}
        intensity={RECEPTION_GLOW}
        decay={2}
      />
      <primitive object={aim} />
      {/* Always mounted: toggling a light on and off would recompile every lit material. */}
      <spotLight
        position={[2.4, podium.height + 4.6, 10.5]}
        target={aim}
        color={cove}
        intensity={casting ? CASTING_SPOT_POWER : 0}
        angle={0.32}
        penumbra={0.9}
        decay={2}
      />
      <primitive object={fill.target} />
      <primitive object={fill.light} />
      <primitive object={companion.light} />
      <primitive object={hostLamp.light} />
      <primitive object={alcoveLamp.light} />
      <primitive object={tokenLamp.light} />
    </>
  );
}
