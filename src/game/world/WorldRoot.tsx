"use client";

import { FILM_SECTIONS, worksOf } from "@/data/portfolio";
import { TECH } from "@/data/tech";
import { useFrame, useThree } from "@react-three/fiber";
import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { Mesh, MeshBasicMaterial, Object3D, PlaneGeometry } from "three";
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
import { useCrew } from "@/store/crew";
import { useInteraction } from "@/store/interaction";
import { LiftDoors } from "./lifts/LiftDoors";
import { NightWatch } from "./night/NightWatch";
import { LiftSigns, type LiftStop } from "./lifts/LiftSigns";
import { Greeter } from "./lobby/Greeter";
import { createMemorial, disposeMemorial } from "./lobby/Memorial";
import { Fittings, type FittingWords } from "./lobby/fittings";
import { FloorWay } from "./lobby/floorWay";
import { LOBBY_LAYER } from "./lobby/layer";
import { LabWave } from "./lobby/labWave";
import { Miniature } from "./lobby/Miniature";
import { Furnishings } from "./lobby/Furnishings";
import { OpenBook } from "./lobby/OpenBook";
import { Sculpture } from "./lobby/Sculpture";
import { ArrivalLight } from "./exterior/ArrivalLight";
import { Grasses } from "./exterior/Grasses";
import { FLOORS, type CategoryId, type FloorId } from "./places";
import { PlaceStage } from "./PlaceStage";
import { fontsReady, siteFonts, type Fonts } from "./text";
import { WorldDirector } from "./WorldDirector";

/** A word for each category of film, in the archive's order. */
const mapCategories = (word: (id: CategoryId) => string): Record<CategoryId, string> =>
  Object.fromEntries(FILM_SECTIONS.map((id) => [id, word(id)])) as Record<CategoryId, string>;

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
  /** The lobby's miniature of the building; null when it could not be made: its pedestal, its strip and its directory are there without it. */
  miniature: Miniature | null;
  fittings: Fittings;
  way: FloorWay;
  /** The wave of points over the miniature when the Lab is decided on; null without a miniature. */
  wave: LabWave | null;
  /** What else the lobby has that is not stone: five blades over the desk, the lamps and the small things, the notebook on the reading table. */
  sculpture: Sculpture;
  furnishings: Furnishings;
  book: OpenBook;
  /** The plaza: the light that goes ahead of the first step, and the grasses. */
  arrival: ArrivalLight;
  grasses: Grasses;
  /** All of these that are on the lobby's layer: the screen draws them, and no other pass. */
  apart: readonly Object3D[];
}

interface WorldRootProps {
  profile: QualityProfile;
  /** The visitor's language: the words on the building's walls are painted in it. */
  locale: Locale;
}

/** What each floor's walls say, from the dictionary of a language. */
function floorWords(locale: Locale): Record<FloorId, FloorWords> {
  const { floors, lift, walls, office, technologies, lab, stations, studio, guides, showcase, genesis, atelier, stage } = DICTIONARIES[locale];
  const core = technologies.total(TECH.pieces.length, TECH.techs.length);
  return Object.fromEntries(
    FLOORS.map((floor) => {
      const words: FloorWords = {
        ...floors[floor.id],
        level: lift.level(String(floor.level).padStart(2, "0")),
        ...walls,
        ...office,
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
        atelier: { inscription: atelier.inscription, open: atelier.book.open, benches: atelier.benches, every: atelier.every(String(worksOf("sketches").length)) },
        stations,
        show: { archive: stage.archive, works: stage.works, hint: stage.hint, collections: stage.collections, natures: stage.natures, devices: stage.devices, bench: stage.bench.title, first: stage.duet.first },
        studio: {
          monitor: studio.monitor,
          archive: { ...studio.archive, names: mapCategories((id) => studio.categories[id].name), count: studio.count },
          skill: { flow: studio.flow, tools: studio.tools },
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

/** The lobby's miniature is there to be recognised, and nothing waits for it: a device that cannot make it opens the building without. */
function makeMiniature(fonts: Fonts, plain: boolean): Miniature | null {
  try {
    return new Miniature(fonts, plain);
  } catch (error) {
    console.warn("[hq] the lobby's miniature could not be made:", error);
    return null;
  }
}

/** What the lobby's fittings say, from the dictionary of a language. */
function fittingWords(locale: Locale): FittingWords {
  const { signs, directory } = DICTIONARIES[locale].lobby;
  return {
    lifts: signs.lifts,
    idle: signs.idle,
    floors: signs.floors(FLOORS.length),
    preview: directory.preview,
    destination: directory.destination,
    choose: signs.choose,
    wait: signs.wait,
    enter: signs.enter,
  };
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
  // So is how much of the lobby's miniature is drawn: on a small device, without its thin things.
  const [tier] = useState(() => profile.tier);
  const plain = tier === "low";
  const lens = useThree((state) => state.camera);
  useEffect(() => {
    lens.layers.enable(LOBBY_LAYER);
    return () => lens.layers.disable(LOBBY_LAYER);
  }, [lens]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const report = useExperience.getState().reportProgress;
    let exteriorAssets: ExteriorAssets | null = null;
    let characterModels: CharacterModel[] = [];
    let built: (Stage & { apart: Object3D[] }) | null = null;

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
        const fittings = new Fittings(fittingWords(locale), Object.fromEntries(liftStops(locale).slice(1).map((stop, index) => [FLOORS[index]!.id, stop])), fonts);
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
            // Held at its start, and said so in its bar: nothing pretends to be playing.
            onFilmRefused: () => {
              useCrew.getState().setBlocked(true);
              useInteraction.getState().setPaused(true);
            },
            mirror,
          }),
          greeter: new Greeter(models),
          memorial: createMemorial(DICTIONARIES[locale].lobby.signs, fonts),
          miniature: makeMiniature(fonts, plain),
          wave: null,
          fittings,
          way: new FloorWay(),
          sculpture: new Sculpture(),
          furnishings: new Furnishings(fittings.metals, plain),
          book: new OpenBook(),
          arrival: new ArrivalLight(),
          grasses: new Grasses(tier),
          apart: [],
        };
        if (built.miniature) built.wave = new LabWave(plain);
        // The lobby's small things, and what is low on the plaza, are not drawn again in the plaza's mirror: nobody sees them there.
        const { greeter, memorial, miniature, way, wave, sculpture, furnishings, book, arrival, grasses } = built;
        for (const root of [greeter.root, memorial, miniature?.root, built.fittings.root, way.root, wave?.root, sculpture.root, furnishings.root, book.root, arrival.root, grasses.root]) {
          if (!root) continue;
          root.traverse((object) => object.layers.set(LOBBY_LAYER));
          built.apart.push(root);
        }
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
      built?.miniature?.dispose();
      built?.fittings.dispose();
      built?.way.dispose();
      built?.wave?.dispose();
      built?.sculpture.dispose();
      built?.furnishings.dispose();
      built?.book.dispose();
      built?.arrival.dispose();
      built?.grasses.dispose();
      built?.exterior.dispose();
      built?.mirror.dispose();
      exteriorAssets?.dispose();
      for (const model of characterModels) model.dispose();
    };
    // The probe size is read once, like the lightmap's: a floor already in memory keeps its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightmapSize, locale, tier]);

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
        <NightWatch tier={profile.tier} />
      </group>
      {/* What is only on the ground. On a floor none of it can be seen, so none of it is drawn. */}
      <group ref={attachGround}>
        <Facade />
        {stage && <ExteriorEnvironment runtime={stage.exterior} profile={profile} apart={stage.apart} onReady={pictureReady} />}
        {stage && <primitive object={stage.greeter.root} />}
        {stage && <primitive object={stage.memorial} />}
        {stage?.miniature && <primitive object={stage.miniature.root} />}
        {stage && <primitive object={stage.fittings.root} />}
        {stage && <primitive object={stage.way.root} />}
        {stage?.wave && <primitive object={stage.wave.root} />}
        {stage && <primitive object={stage.sculpture.root} />}
        {stage && <primitive object={stage.furnishings.root} />}
        {stage && <primitive object={stage.book.root} />}
        {stage && <primitive object={stage.arrival.root} />}
        {stage && <primitive object={stage.grasses.root} />}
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
