"use client";

import { TECH } from "@/data/tech";
import { useFrame } from "@react-three/fiber";
import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry } from "three";
import { CAST_MODELS, characterById, GUIDES, isGuideFloor, SPECIALISTS } from "@/data/characters";
import { AssetLoadError, createByteProgress } from "@/game/assets/download";
import { audio } from "@/game/audio/AudioEngine";
import { SoundDirector } from "@/game/audio/SoundDirector";
import { CameraRig } from "@/game/camera/CameraRig";
import { characterBytes, loadCharacterModel, type CharacterModel } from "@/game/characters/assets";
import type { CharacterModelId } from "@/game/characters/contract";
import { PlayerSystem } from "@/game/player/PlayerSystem";
import type { QualityProfile } from "@/game/quality/profiles";
import { useExperience } from "@/store/experience";
import { useSettings } from "@/store/settings";
import { Atmosphere } from "./Atmosphere";
import { CharacterLights } from "./CharacterLights";
import { activity, DICTIONARIES } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { City } from "./city/City";
import { exteriorBytes, loadExterior, type ExteriorAssets, type LightmapSize } from "./exterior/assets";
import { lightmapFor } from "./exterior/preload";
import { ExteriorEnvironment } from "./exterior/ExteriorEnvironment";
import { PlanarReflection } from "./exterior/planarReflection";
import { ExteriorRuntime } from "./exterior/runtime";
import { Facade } from "./facade/Facade";
import { FloorManager } from "./floors/FloorManager";
import type { FloorWords } from "./floors/FloorRuntime";
import { useInteraction } from "@/store/interaction";
import { LiftDoors } from "./lifts/LiftDoors";
import { LiftSigns, type LiftStop } from "./lifts/LiftSigns";
import { Greeter } from "./lobby/Greeter";
import { createMemorial, disposeMemorial } from "./lobby/Memorial";
import { createSentences, disposeSentences } from "./lobby/sentences";
import { CATEGORY_WALL, FLOORS, type CategoryId, type FloorId } from "./places";
import { PlaceStage } from "./PlaceStage";
import { fontsReady, siteFonts } from "./text";
import { WorldDirector } from "./WorldDirector";

/** A word for each category of film, in the Central Audiovisual's order. */
const mapCategories = (word: (id: CategoryId) => string): Record<CategoryId, string> =>
  Object.fromEntries(CATEGORY_WALL.categories.map((id) => [id, word(id)])) as Record<CategoryId, string>;

// The physics engine and everything that needs it: fetched alongside the assets, mounted
// once they are in.
const importPlayWorld = () => import("@/game/play/PlayWorld");
const PlayWorld = lazy(importPlayWorld);

interface Stage {
  /** The one mirror pass: the plaza draws with it on the ground, a floor that shines up there. */
  mirror: PlanarReflection;
  exterior: ExteriorRuntime;
  player: PlayerSystem;
  lifts: LiftDoors;
  signs: LiftSigns;
  floors: FloorManager;
  greeter: Greeter;
  memorial: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** The three other sentences on the lobby's walls. */
  sentences: Group;
}

interface WorldRootProps {
  profile: QualityProfile;
  /** The visitor's language: the words on the building's walls are painted in it. */
  locale: Locale;
}

/** What each floor's walls say, from the dictionary of a language. */
function floorWords(locale: Locale): Record<FloorId, FloorWords> {
  const { floors, lift, walls, office, contact, technologies, film, lab, stations, studio, guides, showcase, genesis } = DICTIONARIES[locale];
  const core = technologies.total(TECH.pieces.length, TECH.techs.length);
  return Object.fromEntries(
    FLOORS.map((floor) => {
      const words: FloorWords = {
        ...floors[floor.id],
        level: lift.level(String(floor.level).padStart(2, "0")),
        ...walls,
        ...office,
        delivers: contact.delivers,
        guide: isGuideFloor(floor.id)
          ? {
              kind: guides.kind,
              roles: { [GUIDES[floor.id].id]: guides.roles[floor.id], [SPECIALISTS[floor.id].id]: guides.specialists[floor.id].role },
            }
          : null,
        core,
        showcase,
        lab,
        genesis: { number: genesis.number, name: genesis.name, status: genesis.status, sign: genesis.sign, caution: genesis.caution, granted: genesis.granted, plan: genesis.plan },
        stations,
        studio: {
          suite: studio.suite,
          panels: {
            names: mapCategories((id) => studio.categories[id].name),
            lines: mapCategories((id) => studio.categories[id].line),
            count: studio.count,
          },
          skill: { flow: studio.flow, tools: studio.tools },
        },
        film: {
          onNow: film.onNow,
          frame: film.frame,
          count: film.count,
          silent: film.silent,
          sections: film.sections,
          skill: film.skill,
          room: film.room,
          timeline: film.timeline,
          cuts: film.cuts,
        },
      };
      return [floor.id, words];
    }),
  ) as Record<FloorId, FloorWords>;
}

/** How the lifts name each stop, the lobby first, from the dictionary of a language. */
function liftStops(locale: Locale): LiftStop[] {
  const { floors, lift } = DICTIONARIES[locale];
  return [
    { mark: lift.groundMark, name: lift.ground },
    ...FLOORS.map((floor) => ({ mark: String(floor.level).padStart(2, "0"), name: floors[floor.id].name })),
  ];
}

/** Everything inside the canvas: loads the building and the character, then stages them. */
function WorldScene({ profile, locale }: WorldRootProps) {
  const [stage, setStage] = useState<Stage | null>(null);
  const [places] = useState(() => new PlaceStage());
  // The two groups that are only sometimes on stage hand themselves to whoever switches them.
  const attachGround = useCallback((group: Object3D | null) => places.attachGround(group), [places]);
  const attachSky = useCallback((group: Object3D | null) => places.attachSky(group), [places]);
  const probeSize = profile.probe.size;
  // Decided once per mount: a later quality change keeps the atlas that is already loaded.
  const [lightmapSize] = useState<LightmapSize>(() => lightmapFor(profile.tier));

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const report = useExperience.getState().reportProgress;
    let exteriorAssets: ExteriorAssets | null = null;
    let characterModels: CharacterModel[] = [];
    let built: Stage | null = null;

    // Downloads take the bar to 86%; the physics engine, decoding and the GPU warm-up share the rest.
    // Everyone on the roster is fetched up front: the selection swaps them on the spot. So is
    // the receptionist: she is seen through the glass from the plaza.
    const sizes: Record<string, number> = { ...exteriorBytes(lightmapSize) };
    for (const id of CAST_MODELS) sizes[`character:${id}`] = characterBytes(id);
    const bytes = createByteProgress(sizes, (received, total) =>
      report((received / total) * 0.86, activity.download(received, total)),
    );

    const fonts = siteFonts();
    Promise.all([
      loadExterior({ lightmap: lightmapSize, onModelBytes: bytes.model!, onAtlasBytes: bytes.atlas!, signal }),
      Promise.all(CAST_MODELS.map((id) => loadCharacterModel(id, bytes[`character:${id}`]!, signal))),
      importPlayWorld(),
      // The words on the walls are painted on a canvas, which does not wait for web fonts.
      fontsReady(fonts),
    ])
      .then(([exterior, characters]) => {
        exteriorAssets = exterior;
        characterModels = characters;
        if (signal.aborted) return;
        report(0.9, activity.raise);
        const models = Object.fromEntries(characters.map((model) => [model.id, model])) as Record<
          CharacterModelId,
          CharacterModel
        >;
        // Built here, exactly once per loaded scene: binding swaps the scene's materials, so
        // it must never run inside a render (React may call those twice).
        const mirror = new PlanarReflection();
        built = {
          mirror,
          exterior: new ExteriorRuntime(exterior, mirror),
          player: new PlayerSystem(models, characterById(useSettings.getState().character)),
          lifts: new LiftDoors(),
          signs: new LiftSigns(liftStops(locale), fonts),
          floors: new FloorManager({
            lightmap: lightmapSize,
            locale,
            words: floorWords(locale),
            probeSize,
            routeFilm: (video) => audio.routeFilm(video),
            // The programme goes on: the film that ends hands the screen to the next.
            onFilmEnd: () => useInteraction.getState().nextFilm(1),
            mirror,
          }),
          greeter: new Greeter(models),
          memorial: createMemorial(DICTIONARIES[locale].memorial, fonts),
          sentences: createSentences(DICTIONARIES[locale].sentences, fonts),
        };
        setStage(built);
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        console.error("[hq] the world failed to load:", error);
        const known = error instanceof AssetLoadError;
        useExperience.getState().fail({
          kind: "asset",
          message: known ? error.message : "The world could not be put together.",
          detail: known ? error.detail : error instanceof Error ? error.message : String(error),
        });
      });

    return () => {
      controller.abort();
      built?.player.dispose();
      built?.greeter.dispose();
      built?.floors.dispose();
      built?.lifts.dispose();
      built?.signs.dispose();
      if (built) disposeMemorial(built.memorial);
      if (built) disposeSentences(built.sentences);
      built?.exterior.dispose();
      built?.mirror.dispose();
      exteriorAssets?.dispose();
      for (const model of characterModels) model.dispose();
    };
    // The probe size is read once, like the lightmap's: a floor already in memory keeps its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightmapSize, locale]);

  // The floors that shine draw their mirror image at the quality's scale, after the camera has
  // moved for the frame (this runs at the default priority; the camera's is before it).
  const mirrorScale = profile.planarReflection?.scale ?? null;
  useEffect(() => stage?.floors.setMirrorScale(mirrorScale), [stage, mirrorScale]);
  // What draws more or less of itself by the quality (the office's aquarium) follows it.
  useEffect(() => stage?.floors.setTier(profile.tier), [stage, profile.tier]);
  useFrame((state) => stage?.floors.update(state.gl, state.scene, state.camera));

  // The loading screen lets the visitor in only when both the picture and the physics are up.
  const up = useRef({ picture: false, physics: false });
  const settle = useCallback(() => {
    if (!up.current.picture || !up.current.physics) return;
    const experience = useExperience.getState();
    experience.reportProgress(1);
    experience.markReady();
  }, []);
  const pictureReady = useCallback(() => {
    up.current.picture = true;
    settle();
  }, [settle]);
  const physicsReady = useCallback(() => {
    up.current.physics = true;
    settle();
  }, [settle]);

  return (
    <>
      {/* The sky and the city: on the ground, and in the window of the office. */}
      <group ref={attachSky}>
        <Atmosphere />
        <City />
      </group>
      {/* What is only on the ground. On a floor none of it can be seen, so none of it is drawn. */}
      <group ref={attachGround}>
        <Facade />
        {stage && <ExteriorEnvironment runtime={stage.exterior} profile={profile} onReady={pictureReady} />}
        {stage && <primitive object={stage.greeter.root} />}
        {stage && <primitive object={stage.memorial} />}
        {stage && <primitive object={stage.sentences} />}
      </group>
      <CharacterLights />
      <CameraRig />
      {stage && <primitive object={stage.floors.root} />}
      {stage && <primitive object={stage.lifts.root} />}
      {stage && <primitive object={stage.signs.root} />}
      {stage && <WorldDirector stage={stage} places={places} />}
      {stage && <SoundDirector lifts={stage.lifts} />}
      {stage && (
        <Suspense fallback={null}>
          <PlayWorld exterior={stage.exterior} player={stage.player} lifts={stage.lifts} onReady={physicsReady} />
        </Suspense>
      )}
    </>
  );
}

/**
 * The canvas renders again each time its pixel ratio changes (the quality governor moves it while
 * the device struggles); the world, physics included, has nothing to do with that, and its props
 * (a profile from a fixed table, a locale) stay the same, so it is not rendered again with it.
 */
export const WorldRoot = memo(WorldScene);
