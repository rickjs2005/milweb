"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useState } from "react";
import { Color, DirectionalLight, LinearSRGBColorSpace, Object3D, PointLight, Vector3, type Camera } from "three";
import { CASTING_SPOT } from "@/game/camera/shots";
import { playerLink } from "@/game/player/link";
import { HQ } from "@/game/world/layout";
import { FLOORS } from "@/game/world/places";
import { staffLink } from "@/game/staff/link";
import { receptionLink } from "@/game/world/lobby/link";
import { MODEL } from "@/game/world/lobby/plan";
import { SET_SEAT } from "@/game/world/floors/studio/views";
import { useCrew } from "@/store/crew";
import { useShow } from "@/store/show";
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

  update(on: boolean, posing: boolean): void {
    this.light.intensity = on ? (posing ? SET_LAMP.glow : COMPANION_GLOW) : 0;
    // On the media floor's set the character is on its stool, wherever its body waits: the lamp goes with what is seen, from the camera's side.
    if (posing) this.light.position.set(SET_SEAT.position[0] + SET_LAMP.front, playerLink.position.y + SET_LAMP.height, SET_SEAT.position[2] + SET_LAMP.aside);
    else this.light.position.set(playerLink.position.x - 0.6, playerLink.position.y + COMPANION_HEIGHT, playerLink.position.z);
  }
}

/** Where that lamp is while a scene is directed: before whoever sits on the stool, over them, a little to one side. */
const SET_LAMP = { front: 1.35, height: 2.55, aside: 0.7, glow: 19 } as const;

/** The floor somebody keeps, and where the lamp over them hangs. */
const KEPT = FLOORS.find((floor) => floor.host !== null) ?? null;
/** The floor with an editing desk (the media floor), and the edge of light on whoever works at it: high, from the archive's side, warm. */
const EDITED = FLOORS.find((floor) => floor.studio !== null) ?? null;
const DESK_LAMP = { back: 0.5, height: 2.8, aside: 2.1, color: [1, 0.6, 0.3] as const, glow: 44 };

/**
 * The lamp of a floor's host. Always there, like the others (a light that came and went would
 * recompile every lit material), and dark except while the visitor is on that floor.
 */
class HostLamp {
  readonly light = new PointLight(color(manifest.lightColor.light_line), 0, 0, 2);
  private readonly plain = color(manifest.lightColor.light_line);

  constructor() {
    if (KEPT?.host) this.light.position.set(KEPT.host.x, KEPT.y + HOST_LAMP.height, KEPT.host.z - HOST_LAMP.towardRoom);
  }

  /** Off the office it is the lamp of the exhibition's bench. */
  lendToBench(): void {
    if (!STAGED?.show) return;
    const { bench } = STAGED.show;
    this.light.position.set((bench.x0 + bench.x1) / 2 + BENCH_LAMP.aside, STAGED.y + BENCH_LAMP.height, bench.z1 + BENCH_LAMP.out);
    this.light.color.copy(this.plain);
    this.light.intensity = BENCH_LAMP.glow;
  }

  update(on: boolean, desk: boolean): void {
    if (desk && EDITED?.guide) {
      // The media floor's desk borrows it: a warm lamp behind and over Andre, for the edge of light on him.
      const { x, z } = EDITED.guide;
      this.light.position.set(x + DESK_LAMP.back, EDITED.y + DESK_LAMP.height, z + DESK_LAMP.aside);
      this.light.color.setRGB(...DESK_LAMP.color);
      this.light.intensity = DESK_LAMP.glow;
      return;
    }
    if (on && KEPT?.host) {
      this.light.position.set(KEPT.host.x, KEPT.y + HOST_LAMP.height, KEPT.host.z - HOST_LAMP.towardRoom);
      this.light.color.copy(this.plain);
    }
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

  private readonly home = new Vector3();

  update(on: boolean): void {
    if (this.lent) {
      this.light.position.copy(this.home);
      this.light.distance = ALCOVE_LAMP.reach;
      this.lent = false;
    }
    this.light.intensity = on ? ALCOVE_GLOW : 0;
  }

  /** Off the office it is the key light of the exhibition's stage: over the plinth's front, on whatever stands there. */
  lendToStage(): void {
    if (!STAGED?.show) return;
    if (!this.lent) this.home.copy(this.light.position);
    this.lent = true;
    const { plinth } = STAGED.show;
    this.light.position.set(plinth.x1 + STAGE_LAMP.out, STAGED.y + STAGE_LAMP.height, (plinth.z0 + plinth.z1) / 2 + STAGE_LAMP.aside);
    this.light.distance = STAGE_LAMP.reach;
    this.light.intensity = STAGE_LAMP.glow;
  }
  private lent = false;

  /** On the ground it hangs over the lobby's miniature of the building, and lights nothing else. */
  lendToModel(looked: boolean): void {
    if (!this.lent) this.home.copy(this.light.position);
    this.lent = true;
    this.light.position.set(MODEL.origin.x + MODEL_LAMP.out, MODEL.top + MODEL_LAMP.height, MODEL.origin.z + MODEL_LAMP.aside);
    this.light.distance = MODEL_LAMP.reach;
    this.light.intensity = looked ? MODEL_LAMP.looked : MODEL_LAMP.glow;
  }
}

/** The floor with a stage (the Projects floor), and the lamp over it: before the plinth, high, a little to one side. */
const STAGED = FLOORS.find((floor) => floor.show !== null) ?? null;
const STAGE_LAMP = { out: 1.5, height: 3.3, aside: 0.9, reach: 8, glow: 13 } as const;
/** And the one over Caio's bench: his, and the screens' stands. */
const BENCH_LAMP = { height: 3.0, out: 1.5, aside: -0.7, glow: 22 } as const;

/** The floor whose networks float over a table, and the lamp that hangs over them. */
const NETWORKED = FLOORS.find((floor) => floor.icons.length > 0) ?? null;
/**
 * The lamp of the tokens: like the trophies, they are metal the bake knows nothing of. It hangs
 * over the middle of their row, a step towards the room, so that it falls on the faces a visitor
 * sees; and it reaches no further than their table.
 */
const TOKEN_GLOW = 20;
const TOKEN_LAMP = { over: 1.9, towardRoom: 1.3, reach: 6.5 };

const KEEPER_LAMP = { towardLifts: 1.0, height: 2.6, towardRoom: 1.1, glow: 24 } as const;

class TokenLamp {
  readonly light = new PointLight(color(manifest.lightColor.light_line), 0, TOKEN_LAMP.reach, 2);
  private readonly home = new Vector3();

  constructor() {
    const icons = NETWORKED?.icons ?? [];
    const first = icons[0];
    if (NETWORKED && first) {
      const middle = icons.reduce((sum, icon) => sum + icon.x, 0) / icons.length;
      this.light.position.set(middle, NETWORKED.y + first.y + TOKEN_LAMP.over, first.z - TOKEN_LAMP.towardRoom);
      this.home.copy(this.light.position);
    }
  }

  update(on: boolean): void {
    if (on) this.light.position.copy(this.home);
    this.light.intensity = on ? TOKEN_GLOW : 0;
  }

  /** Off the office it is lent to the media floor: over whoever keeps the set, wherever they are, so that they are seen from the lifts. */
  lend(to: { readonly x: number; readonly y: number; readonly z: number }, lamp: typeof KEEPER_LAMP | typeof RECEPTION_LAMP = KEEPER_LAMP): void {
    this.light.position.set(to.x + lamp.towardLifts, to.y + lamp.height, to.z + lamp.towardRoom);
    this.light.intensity = lamp.glow;
  }
}

/** Over whoever receives in the lobby, from the doors' side: her face is what a visitor looks for as they come in. */
const RECEPTION_LAMP = { towardLifts: 0.75, height: 2.45, towardRoom: 1.35, glow: 15 } as const;
/** And over the miniature, a little before it: brighter while somebody looks into it. */
const MODEL_LAMP = { out: 1.5, height: 2.15, aside: 0.7, reach: 5, glow: 6.5, looked: 9 } as const;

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
    const directed = playing && place === "media" && useCrew.getState().take !== null;
    companion.update(playing && (place !== "ground" || zone === "lift"), directed);
    if (playing && STAGED !== null && place === STAGED.id) hostLamp.lendToBench();
    else hostLamp.update(playing && KEPT !== null && place === KEPT.id, playing && EDITED !== null && place === EDITED.id);
    const lobby = place === "ground" && receptionLink.on;
    if (playing && STAGED !== null && place === STAGED.id) alcoveLamp.lendToStage();
    else if (lobby) alcoveLamp.lendToModel(receptionLink.model);
    else alcoveLamp.update(playing && SHOWN !== null && place === SHOWN.id);
    // Whoever has the word in the exhibition has it over them too: Sofia, or Caio when he is asked over.
    const { turn } = useShow.getState();
    const keeper = place === "media" ? staffLink.bodies[1] : place === "projects" ? staffLink.bodies[turn.voice === "caio" && turn.phase === "demo" ? 1 : 0] : undefined;
    if (playing && keeper?.on) tokenLamp.lend(keeper);
    else if (lobby) tokenLamp.lend({ x: receptionLink.x, y: podium.height, z: receptionLink.z }, RECEPTION_LAMP);
    else tokenLamp.update(playing && NETWORKED !== null && place === NETWORKED.id);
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
