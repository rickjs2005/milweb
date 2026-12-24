import type { BenchId } from "@/data/atelier";
import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector2,
  type Vector3,
  type Camera,
  type InstancedMesh,
  type Material,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three";
import { COMMITS, STACK } from "@/data/office";
import { CLIPS, isGallery, worksOf, type Work } from "@/data/portfolio";
import { SITE } from "@/data/site";
import type { CharacterModel } from "@/game/characters/assets";
import type { ExteriorAssets } from "@/game/world/exterior/assets";
import { GLASS, isLightRole, isSurface, METAL } from "@/game/world/exterior/contract";
import { createExteriorMaterials, type ExteriorMaterials } from "@/game/world/exterior/materials";
import { floorTreeSpots, Trees } from "@/game/world/facade/Trees";
import type { PlanarReflection } from "@/game/world/exterior/planarReflection";
import { Host, hostSpot } from "@/game/world/office/Host";
import { crewOf, isGuideFloor, type StaffId } from "@/data/characters";
import type { StaffBrain } from "@/game/staff/brain";
import { Crew } from "@/game/staff/crew";
import { routineOf } from "@/game/staff/routines";
import { StaffFigure } from "./Guide";
import { galleryPieces, type GalleryWords } from "./lab/galleryWords";
import { CommitWall, type CommitWords } from "@/game/world/office/CommitWall";
import { HoloDesk } from "@/game/world/office/HoloDesk";
import { Aquarium } from "@/game/world/office/aquarium/Aquarium";
import type { QualityTier } from "@/game/quality/profiles";
import { NetworkTokens, Trophies, type TokenSet } from "@/game/world/office/Tokens";
import {
  faceVector,
  ROOM,
  screenAt,
  type BayId,
  type ExhibitSpot,
  type FloorId,
  type FloorPane,
  type FloorSpec,
  type ScreenSpec,
  type StationId,
  type WallPatch,
} from "@/game/world/places";
import {
  body,
  disposeWallText,
  fit,
  heading,
  INK,
  label,
  paintedTexture,
  track,
  wallText,
  wrap,
  type Fonts,
} from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import { loadPicture } from "./assets";
import { approach, BigScreen, CINEMA, ScreenSpill, type FilmRoute } from "./Cinema";
import manifest from "./manifest.json";
import { ScreenShow } from "./ScreenShow";
import { SketchMarks } from "./SketchMarks";
import { NO_SCENE, Studio, type SceneAsk, type StudioWords } from "./studio/Studio";
import type { Shot } from "@/store/crew";
import { walkLink } from "./studio/link";
import { Exhibition, type ExhibitionAsk, type ExhibitionWords } from "./projects/Exhibition";
import { applyMood, GalleryStations, MOODS, paleWalls } from "./Gallery";
import { Stations, type StationWords } from "./Research";
import { coreFocus, nearness, TechCore } from "./TechCore";
import type { HoleState } from "./lab/Hole";
import { keepOnlyTheLifts, LabCavern } from "./lab/LabCavern";
import { Atelier } from "./atelier/Atelier";
import { loadMacawModel } from "./atelier/SculptedMacaw";
import { GENESIS, HOLE_CHANNEL, madeAtPit } from "./lab/plan";
import type { DoorEvent } from "./lab/genesisDoor";
import type { GenesisWords } from "./lab/Genesis";
import { FIGURE_URL, parseFigure, type FigureData } from "./lab/genesisFigure";
import { loadBrain, type BrainData } from "./lab/neural/brainFile";
import { foldedBrain } from "./lab/neural/foldedBrain";
import type { CoreAsk } from "./lab/neural/NeuralCore";
import { POINTS } from "./lab/neural/plan";
import { HQ } from "@/game/world/layout";
import { BenchScreens, RackLights } from "./Workshop";
import { TECH, techGraph, type TechGraph } from "@/data/tech";

/** The words a floor's walls carry, in the visitor's language (dictionary: `floors`, `walls`). */
export interface FloorWords {
  readonly name: string;
  readonly line: string;
  /** Over the name on the mural: "Floor 03". */
  readonly level: string;
  /** Under a study nobody ordered: says so. */
  readonly concept: string;
  /** The plates over the people of a guide floor: what they are (agents of AI), and each one's post; null elsewhere. */
  readonly guide: { readonly kind: string; readonly roles: Readonly<Partial<Record<StaffId, string>>> } | null;
  /** Under work that was ordered and delivered. */
  readonly client: string;
  /** Rick's sentence, on the steel of the office's alcove. */
  readonly statement: string;
  /** What is written on the office's wall of commits. */
  readonly commits: CommitWords;
  /** The name over each bay of the gallery of projects. */
  readonly bays: Readonly<Record<BayId, string>>;
  /** What a sheet of the sketch room is called: "Sketch", before its number. */
  readonly sketch: string;
  /** What a piece of the Lab is called: "Experiment", before its number. */
  readonly experiment: string;
  /** Under the Lab's core: how many pieces and technologies it holds. */
  readonly core: string;
  /** What the long panel of the Lab's gallery says of each experiment (dictionary: `showcase`). */
  readonly showcase: GalleryWords;
  /** The Research Lab's core's name (dictionary: `lab`). */
  readonly lab: { readonly core: string };
  /** What Project Genesis's plate and the sign over its door say (dictionary: `genesis`). */
  readonly genesis: GenesisWords;
  /** What the sketch room as an atelier writes in itself (dictionary: `atelier`). */
  readonly atelier: { readonly inscription: string; readonly open: string; readonly benches: Readonly<Record<BenchId, string>>; readonly every: string };
  /** The stations' names and what each does (the Lab's, the Media Studio's; dictionary: `stations`). */
  readonly stations: Readonly<Record<StationId, StationWords>>;
  /** The media floor's studio: its monitor, its archive, the skill's board (dictionary: `studio`). */
  readonly studio: StudioWords;
  /** The exhibition of the Projects floor: its plate, its archive's board, its bench (dictionary: `stage`). */
  readonly show: ExhibitionWords;
}

export type { FilmRoute } from "./Cinema";

/** Project Genesis's figure, from its file; null if it could not be had (the chamber then stands empty, and nothing else changes). */
async function loadFigure(): Promise<FigureData | null> {
  try {
    const response = await fetch(FIGURE_URL);
    if (!response.ok) return null;
    return parseFigure(await response.arrayBuffer());
  } catch (error) {
    console.warn("[hq] the Genesis figure could not be had:", error);
    return null;
  }
}

/** The Neural Core's brain, sampled from a real one; if its file could not be had, one drawn from numbers: the core is there either way, and the projects and the exercise with it. */
async function brainOf(tier: QualityTier): Promise<BrainData> {
  try {
    return await loadBrain(POINTS[tier]);
  } catch (error) {
    console.warn("[hq] the core's brain could not be had, and one is drawn in its place:", error);
    return foldedBrain(POINTS[tier]);
  }
}

/** What the visitor does on the media floor: the film the strip carries, whether they go through it, which way they look seated at the desk, and what the conversation asks of the room. */
export interface StudioAsk {
  readonly slug: string;
  readonly exploring: boolean;
  readonly seat: number | null;
  readonly scene: SceneAsk;
}

export interface FloorOptions {
  readonly locale: Locale;
  readonly words: FloorWords;
  readonly fonts: Fonts;
  /** The quality the visitor's machine runs at, for what is fetched more or less of by it (the Neural Core's points). */
  readonly tier?: QualityTier;
  /** Where a film's sound goes. Left out, the film plays through the page as any video does. */
  readonly routeFilm?: FilmRoute;
  /** A film on the big screen has played to its end: whoever keeps the programme puts the next on. */
  readonly onFilmEnd?: () => void;
  /** The browser would not play a film at all, with its sound or without. */
  readonly onFilmRefused?: () => void;
}

/** How far a screen stands off its panel, so the two never fight for the same depth. */
const STAND_OFF = 0.012;
/**
 * The strip of words under a screen: as wide as the screen, on the panel's lower margin, and as
 * tall as that margin lets it be (four fifths of it, its middle three fifths of it under the
 * screen: 0.36 m and 0.27 m under the building's own screens).
 */
const CAPTION_PIXELS = 500;
function captionOf(screen: ScreenSpec): { width: number; height: number; drop: number } {
  const margin = (screen.panelHeight - screen.height) / 2;
  return { width: screen.width, height: margin * 0.8, drop: margin * 0.6 };
}
/** A screen is a lamp, but not a floodlight: a little under full white. */
const SCREEN_LEVEL = 0.9;
const DARK = new Color(0.012, 0.011, 0.011);

/** How far what is written stands off the face the bake gave it. */
const PICTURE_OFF = 0.008;

/** The surface a room's floor is laid in: the one that mirrors, in the rooms that do. */
const FLOOR_SURFACE = "terrace";

/**
 * Swaps the file's placeholder materials for the runtime ones; nothing in a floor's room moves.
 * @returns the meshes of the floor itself
 */
function bind(root: Group, materials: ExteriorMaterials): Mesh[] {
  const floor: Mesh[] = [];
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as Material).name;
    if (isSurface(name)) {
      mesh.material = materials.surfaces[name];
      if (name === FLOOR_SURFACE) floor.push(mesh);
    } else if (isLightRole(name)) mesh.material = materials.lights[name];
    else if (name === METAL) mesh.material = materials.metal;
    else if (name === GLASS) {
      mesh.material = materials.glass;
      mesh.renderOrder = 2;
    } else throw new Error(`Floor asset uses an unknown material "${name}".`);
  });
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    object.matrixAutoUpdate = false;
  });
  return floor;
}

/** Stands a flat thing on a wall: `out` metres off the plane the spot is on, facing the room. */
function stand(mesh: Mesh, spot: ExhibitSpot, y: number, out: number): void {
  const [nx, nz] = faceVector(spot.face);
  mesh.position.set(spot.x + nx * out, y, spot.z + nz * out);
  mesh.rotation.y = Math.atan2(nx, nz);
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
}

/**
 * The line under a screen: its number, the name of the piece, and what kind of thing it is.
 * One line, set large: it is read from the middle of the room, nine metres away, as signage.
 * What the piece is about is in its panel, not on the wall.
 */
function captionTexture(strip: { width: number; height: number }, number: string, title: string, tag: string, fonts: Fonts) {
  const width = Math.round(strip.width * CAPTION_PIXELS);
  const height = Math.round(strip.height * CAPTION_PIXELS);
  const baseline = Math.round(height * 0.7);
  // Everything on it was drawn for the building's own strip, 0.36 m tall: a smaller screen's is the same, smaller.
  const k = strip.height / 0.36;
  const px = (size: number) => Math.round(size * k);
  return paintedTexture(width, height, (ctx) => {
    ctx.fillStyle = INK.signal;
    ctx.font = label(px(46), fonts);
    track(ctx, px(6));
    ctx.fillText(number, 0, baseline);
    const indent = ctx.measureText(number).width + px(40);

    // The tag on the right first: the name takes what is left.
    ctx.font = label(px(30), fonts);
    track(ctx, px(6));
    const tagWidth = tag ? ctx.measureText(tag).width : 0;
    ctx.fillStyle = INK.ash;
    if (tag) ctx.fillText(tag, width - tagWidth, baseline - px(6));

    ctx.fillStyle = INK.paper;
    track(ctx, -2.5 * k);
    // A long name under a narrow (upright) screen comes down further rather than run off the strip.
    fit(ctx, title, width - indent - tagWidth - (tag ? px(56) : 0), px(96), px(30), (size) => heading(size, fonts));
    ctx.fillText(title, indent, baseline + px(4));
  });
}

function muralTexture(field: { width: number; height: number }, number: string, words: FloorWords, fonts: Fonts, onPale: boolean) {
  const scale = 200;
  const width = Math.round(field.width * scale);
  const height = Math.round(field.height * scale);
  return paintedTexture(width, height, (ctx) => {
    ctx.fillStyle = INK.signal;
    ctx.font = label(34, fonts);
    track(ctx, 9);
    ctx.fillText(words.level.toUpperCase(), 6, 92);

    ctx.font = heading(250, fonts);
    track(ctx, -8);
    ctx.fillText(number, 0, 330);
    const indent = ctx.measureText(number).width + 80;

    // Ink on pale stone, paper on dark: the wall decides.
    ctx.fillStyle = onPale ? INK.ink : INK.paper;
    track(ctx, -5);
    fit(ctx, words.name, width - indent - 20, 190, 80, (size) => heading(size, fonts));
    ctx.fillText(words.name, indent, 300);

    ctx.fillStyle = onPale ? INK.graphite : INK.ash;
    ctx.font = body(46, fonts);
    track(ctx, 0);
    wrap(ctx, words.line, width - indent - 20, 2).forEach((text, index) => ctx.fillText(text, indent, 392 + index * 62));
  });
}

/** Where things are on the steel of the alcove, in metres: from its edges, and how large. */
const STATEMENT = {
  pixelsPerMetre: 512,
  margin: 0.34,
  /**
   * How far the sentence stops short of the end of the steel nearer the lifts. The steel is set
   * back in the shelving: from the lifts' doors the upright at that end stands in front of it,
   * and hides the more of it the further along the wall one looks from.
   */
  away: 1.05,
  /** Whose words they are: small capitals, their baseline this far under the top. */
  person: { size: 0.07, drop: 0.27 },
  /** The sentence: from this far under the top, in no more than `lines` lines. */
  sentence: { top: 0.44, largest: 0.46, smallest: 0.07, leading: 1.14, lines: 3 },
  /** The names of the tools: their baseline this far over the tops of the trophies. */
  names: { size: 0.06, over: 0.1 },
} as const;

/**
 * The steel at the back of the alcove: whose words they are, the sentence itself — as large as
 * lets it stand in three lines, whatever the language — and, low, over each plinth, the name of
 * the tool that stands on it. `names` says where each name is centred, from the panel's left
 * edge; `trophies` is how high the trophies reach over the panel's foot.
 */
function statementTexture(
  panel: FloorPane,
  sentence: string,
  person: string,
  names: readonly { name: string; x: number }[],
  trophies: number,
  fonts: Fonts,
) {
  const S = STATEMENT;
  const px = (metres: number) => Math.round(metres * S.pixelsPerMetre);
  const width = px(panel.x1 - panel.x0);
  const height = px(panel.y1 - panel.y0);
  return paintedTexture(width, height, (ctx) => {
    const margin = px(S.margin);
    ctx.fillStyle = INK.signal;
    ctx.font = label(px(S.person.size), fonts);
    track(ctx, 7);
    ctx.fillText(person.toUpperCase(), margin, px(S.person.drop));

    const namesAt = height - px(trophies + S.names.over);
    // From the largest size down, until the sentence stands in its lines above the names.
    const room = namesAt - px(S.names.size) - px(0.16) - px(S.sentence.top);
    ctx.fillStyle = INK.paper;
    track(ctx, -2);
    let size = px(S.sentence.largest);
    let lines: string[] = [];
    for (; size >= px(S.sentence.smallest); size -= 2) {
      ctx.font = heading(size, fonts);
      lines = wrap(ctx, sentence, width - margin - px(S.away));
      if (lines.length <= S.sentence.lines && lines.length * size * S.sentence.leading <= room) break;
    }
    lines.forEach((text, index) => ctx.fillText(text, margin, px(S.sentence.top) + Math.round(size * (0.84 + index * S.sentence.leading))));

    ctx.fillStyle = INK.ash;
    ctx.font = label(px(S.names.size), fonts);
    track(ctx, 3);
    ctx.textAlign = "center";
    for (const { name, x } of names) ctx.fillText(name.toUpperCase(), px(x), namesAt);
  });
}

/**
 * Over a bay's wall: the numbers of the pieces that hang in it, in the one colour, and what
 * they have in common. One line, in the labels' capitals, centred: read from the nave.
 */
function bayTexture(patch: { width: number; height: number }, range: string, name: string, fonts: Fonts, onPale: boolean) {
  const scale = 256;
  const width = Math.round(patch.width * scale);
  const height = Math.round(patch.height * scale);
  return paintedTexture(width, height, (ctx) => {
    const size = Math.round(height * 0.52);
    const baseline = Math.round(height * 0.7);
    ctx.font = label(size, fonts);
    track(ctx, Math.round(size * 0.22));
    const text = name.toUpperCase();
    const gap = Math.round(size * 0.9);
    const numbers = range ? ctx.measureText(range).width + gap : 0;
    let x = Math.round((width - numbers - ctx.measureText(text).width) / 2);
    if (range) {
      ctx.fillStyle = INK.signal;
      ctx.fillText(range, x, baseline);
      x += numbers;
    }
    ctx.fillStyle = onPale ? INK.ink : INK.paper;
    ctx.fillText(text, x, baseline);
  });
}

/** Nothing made at the Lab's pit, and nobody at the exercise. */
const NOTHING_MADE: HoleState = { active: false, radius: null, runs: 0 };
/** What the scene says of the black hole when there is no Lab on stage. */
const NO_HOLE = { presence: 0, drawn: 0, formations: 0, forming: false, ready: false, settled: 0 } as const;

/**
 * One floor, running: its baked room, the screens on its walls with what the portfolio says
 * they show, the words under them and the floor's name on the wall opposite the lifts.
 * Independent of React; whoever owns it adds `root` to the scene.
 */
export class FloorRuntime {
  readonly root = new Group();
  readonly id: FloorId;
  /** Every texture the room shows, so they can be sent to the GPU before the doors open. */
  readonly textures: Texture[] = [];

  private readonly materials: ExteriorMaterials;
  private readonly owned: (() => void)[] = [];
  /** The big screen of the media floor, its light on the floor, and the studio before it: the strip, the desk, the archive. */
  private screenWall: BigScreen | null = null;
  private spill: ScreenSpill | null = null;
  private studio: Studio | null = null;
  /** Whether the lights go down for the film that plays (somebody watches it; at the desk they stay up). */
  private dims = true;
  /** The Projects floor's stage, bench and archive board: null on a floor without them. */
  private exhibition: Exhibition | null = null;
  /** A darkened floor's stations, lit as works in a gallery (the Projects floor). */
  private stationsLit: GalleryStations | null = null;
  /** How much of its own light the room has (1 as baked): it goes down while a film plays. */
  private light = 1;
  /** Whoever receives on this floor (the office): null on a floor nobody keeps. */
  private keeper: Host | null = null;
  /** The people who work on the floor (a guide floor), what each decides, and each as seen; null elsewhere. */
  private people: { crew: Crew; figures: { figure: StaffFigure; brain: StaffBrain }[] } | null = null;
  /** The tokens of Rick's networks (the office): null on a floor that has none, or whose file did not come. */
  private networks: NetworkTokens | null = null;
  /** The console of light on the desk (the office): null on a floor that has none. */
  private holo: HoloDesk | null = null;
  /** The wall of commits (the office): likewise. */
  private commitWall: CommitWall | null = null;
  /** The trophies in the shelving: likewise. */
  private cups: Trophies | null = null;
  /** The reef tank behind the sofa (the office): likewise. */
  private aquarium: Aquarium | null = null;
  /** What the mirror pass leaves out: the room's own floor, and what is too fine to show in it. */
  private unmirrored: Object3D[] = [];
  /** The screens that have more of their piece to show to whoever stops at them (the galleries). */
  private show: ScreenShow | null = null;
  /** The pencil marks round each screen of the sketch room: null on every other floor. */
  private marks: SketchMarks | null = null;
  /** The core of technologies (the Lab): null on every other floor. */
  private atlas: TechCore | null = null;
  /** The monitors on the Lab's benches, and the lights of its racks: null elsewhere. */
  private benches: BenchScreens | null = null;
  private rackLights: RackLights | null = null;
  /** The stations of the Research Lab (the Lab): null elsewhere. */
  private stations: Stations | null = null;
  /** The Lab as a cavern: the hall in the rock, the intelligence over its pit, the arms (null elsewhere). */
  private lab: LabCavern | null = null;
  /** The sketch room as an atelier: the macaw, the benches, the books (null elsewhere). */
  private atelier: Atelier | null = null;
  /** What the cavern's intelligence lights because somebody asked, as the core says it ("piece:…", "tech:…", ""). */
  private labFocus = "";
  /** The black hole the visitor has made at the pit, and whether they are at the exercise: said every frame (see `make`). */
  private made: HoleState = NOTHING_MADE;
  private labGraph: TechGraph | null = null;
  /** Where the Lab's core is on the plan, for how near the visitor is to it. */
  private coreAt: { x: number; z: number } | null = null;
  /** The pieces on the walls, in their spots' order. */
  private onWalls: readonly Work[] = [];
  private elapsed = 0;
  /** The floor's own stone: taken out of the picture while its mirror image is drawn. */
  private readonly stone: Mesh[];
  private pass: PlanarReflection | null = null;
  private readonly buffer = new Vector2();

  private constructor(
    private readonly spec: FloorSpec,
    private readonly assets: ExteriorAssets,
    private readonly hostModel: CharacterModel | null,
    private readonly tokenSet: TokenSet | null,
    /** The files of the people who work on the floor, which came with it on the ride: the floor's to free. */
    private readonly staffModels: ReadonlyMap<StaffId, CharacterModel>,
  ) {
    this.id = spec.id;
    this.root.name = `Floor:${spec.id}`;
    this.materials = createExteriorMaterials(assets.lightmap, {
      mirrors: spec.mirror ? [FLOOR_SURFACE] : [],
      // The studio's floor shines softly — light, not a picture of the room — and its set stands behind smoked glass.
      ...(spec.studio ? { finish: { terrace: { roughness: 0.4, reflections: 0.62 } }, smoke: 0.3 } : {}),
      // So does the exhibition's: volume and light on it, and nothing one could read.
      ...(spec.show ? { finish: { concrete: { roughness: 0.42, reflections: 0.55 }, terrace: { roughness: 0.42, reflections: 0.55 } } } : {}),
    });
    // A floor with a mood of its own (the Projects floor: a dark gallery with lines of orange light).
    const mood = MOODS[spec.id];
    if (mood) applyMood(this.materials, mood);
    this.stone = bind(assets.scene, this.materials);
    // The Lab's cavern keeps of the baked box only the lifts: their wall of stone and the cabins; so does the atelier.
    if (spec.cavern || spec.atelier) {
      const { lifts, podium } = HQ;
      keepOnlyTheLifts(assets.scene, spec.y, lifts.wallX, lifts.cladNearZ, lifts.cladFarZ, lifts.cladTop - podium.height);
    }
    this.unmirrored = [...this.stone];
    this.root.add(assets.scene);
  }

  /**
   * Builds the floor with everything on its walls. A picture that fails leaves a dark screen.
   * `host` is the file of whoever receives there, when the floor has a host and the file came;
   * `tokens` the logos the floor shows as pieces of metal, likewise. The floor owns both from
   * here on.
   */
  static async create(
    spec: FloorSpec,
    assets: ExteriorAssets,
    options: FloorOptions,
    host: CharacterModel | null = null,
    tokens: TokenSet | null = null,
    staff: ReadonlyMap<StaffId, CharacterModel> = new Map(),
  ): Promise<FloorRuntime> {
    const floor = new FloorRuntime(spec, assets, host, tokens, staff);
    try {
      await floor.furnish(options);
    } catch (error) {
      floor.dispose();
      throw error;
    }
    return floor;
  }

  private async furnish({ locale, words, fonts, tier = "medium", routeFilm, onFilmEnd, onFilmRefused }: FloorOptions): Promise<void> {
    const { spec } = this;
    const SCREEN = spec.screen;
    const number = String(spec.level).padStart(2, "0");

    if (spec.mural) {
      const written = { width: spec.mural.text ?? spec.mural.width, height: spec.mural.height };
      const mural = wallText(
        muralTexture(written, number, words, fonts, paleWalls(spec.id, spec.walls)),
        written.width,
        written.height,
      );
      stand(mural, { x: ROOM.west, z: spec.mural.z, face: "+x" }, spec.y + spec.mural.centre, 0.02);
      this.keep(mural, () => disposeWallText(mural));
    }

    const pieces: readonly Work[] = isGallery(spec.id) ? worksOf(spec.id) : [];
    this.onWalls = pieces;
    const pictures = await Promise.all(
      spec.exhibits.map((_, index) => {
        const url = pieces[index]?.image;
        return url ? loadPicture(url).catch(() => null) : null;
      }),
    );

    // A visitor who asked for less motion gets walls that stay as they are.
    const calm = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const show = new ScreenShow(loadPicture, calm);
    this.show = show;
    // The sketch room is a drawing board, not a gallery: its walls are marked round each screen.
    const marks = spec.id === "sketches" ? new SketchMarks(SCREEN, fonts, calm) : null;
    this.marks = marks;
    spec.exhibits.forEach((spot, index) => {
      const piece = pieces[index];
      if (!piece) return;
      const picture = pictures[index] ?? null;
      // Upright, or — a spot of the Content Wall that is wide — turned on its side.
      const S = screenAt(SCREEN, spot);
      const material = new MeshBasicMaterial({
        map: picture,
        color: picture ? new Color(SCREEN_LEVEL, SCREEN_LEVEL, SCREEN_LEVEL) : DARK,
        toneMapped: false,
      });
      const screen = new Mesh(new PlaneGeometry(S.width, S.height), material);
      screen.name = `Screen:${piece.slug}`;
      stand(screen, spot, spec.y + S.centre, S.proud + STAND_OFF);
      const strip = captionOf(S);
      this.keep(screen, () => {
        picture?.dispose();
        material.dispose();
        screen.geometry.dispose();
      });
      // A piece of work has more screens than the one on the wall: whoever stops here sees them.
      show.add(piece.slug, screen, picture, piece.gallery.map((shot) => shot.image), SCREEN_LEVEL);

      const ordinal = String(index + 1).padStart(2, "0");
      if (marks) {
        this.root.add(
          marks.add(piece.slug, spot, spec.y, {
            sheet: `${words.sketch} ${ordinal}`,
            kind: piece.unofficial ? words.concept : (piece.status?.[locale] ?? ""),
            notes: piece.stack.slice(0, 4),
          }),
        );
      }
      const texture = captionTexture(
        strip,
        ordinal,
        piece.title,
        // What it is: a fan's or an independent concept says so, work for a client says so;
        // anything else needs no tag.
        (piece.unofficial ? words.concept : piece.client ? words.client : "").toUpperCase(),
        fonts,
      );
      const caption = wallText(texture, strip.width, strip.height);
      stand(caption, spot, spec.y + S.centre - S.height / 2 - strip.drop, S.proud + STAND_OFF);
      this.keep(caption, () => disposeWallText(caption));
    });

    // A darkened floor (the Projects floor): each station lit as a work in a gallery.
    if (MOODS[spec.id] && spec.exhibits.length > 0) {
      const lit = new GalleryStations(spec.exhibits, SCREEN, spec.y);
      this.root.add(lit.root);
      this.stationsLit = lit;
      this.owned.push(() => lit.dispose());
    }

    if (marks) this.textures.push(...marks.textures);

    // The Projects floor as an exhibition: its stage opposite the lifts, its bench, its archive's board.
    if (spec.show) {
      const covers = new Map(pieces.flatMap((piece, index) => (pictures[index] ? [[piece.slug, pictures[index]!] as const] : [])));
      const exhibition = new Exhibition(spec.show, spec.y, pieces, covers, fonts, locale, words.show, loadPicture, calm);
      this.root.add(exhibition.root);
      this.textures.push(...exhibition.textures);
      this.unmirrored.push(...exhibition.unmirrored);
      this.exhibition = exhibition;
    }

    // The Lab's core: what every piece in the building was made with, in light, over its plinth.
    if (spec.core && !spec.cavern) {
      const hang = spec.core.hung ? { ceiling: spec.ceiling, name: words.lab.core } : null;
      const atlas = new TechCore(spec.core, spec.y, TECH, words.core, fonts, calm, hang);
      this.root.add(atlas.root);
      this.textures.push(...atlas.textures);
      this.atlas = atlas;
      this.coreAt = { x: spec.core.x, z: spec.core.z };
    }

    // The Lab as a cavern: the hall in the rock, the intelligence over the pit, the arms that finish it.
    if (spec.cavern) {
      // Its gallery shows the Lab's pieces as they are in the catalogue: nothing is said of one that the catalogue
      // does not say. It comes up on the first; whoever directs the floor sets the one the visitor left it at.
      const gallery = galleryPieces(worksOf("lab"), words.showcase, words.experiment, locale);
      // Project Genesis's figure and the Neural Core's brain: two small files of points, fetched with the floor.
      const [figure, brain] = await Promise.all([loadFigure(), brainOf(tier)]);
      const lab = new LabCavern(spec.y, fonts, number, calm, { pieces: gallery, first: gallery[0]?.slug ?? "" }, { words: words.genesis, figure }, brain, tier);
      this.root.add(lab.root);
      this.textures.push(...lab.textures);
      this.lab = lab;
    }

    // The sketch room as an atelier: the room of double height, the macaw over its table, its benches.
    if (spec.atelier) {
      // The macaw's model (CC BY 4.0): fetched with the floor; without it the room draws its own bird.
      const macaw = await loadMacawModel();
      const atelier = new Atelier(spec.y, fonts, { name: words.atelier.inscription, open: words.atelier.open, benches: words.atelier.benches, every: words.atelier.every }, calm, macaw);
      this.root.add(atelier.root);
      this.textures.push(...atelier.textures);
      this.atelier = atelier;
    }

    // The room's trees, in the planters the bake left for them: what is green in a room of stone.
    const spots = floorTreeSpots(spec);
    if (spots.length > 0) {
      const trees = new Trees(manifest.lightColor.light_cove as [number, number, number], spots);
      trees.mesh.name = `Trees:${spec.id}`;
      this.root.add(trees.mesh);
      this.owned.push(() => trees.dispose());
    }

    // A screen on the furniture shows work going on, not a white lamp: the picture covers the
    // whole face, a hair in front of the lamp the bake lit the desk with. The stations (a
    // Research Lab's) light up for whoever comes to one, and their monitors show the kind of
    // work done there. And the machines in the racks blink.
    if (spec.stations.length > 0) {
      const stations = new Stations(spec.stations, spec.furniture.screens, spec.y, spec.ceiling, words.stations, fonts, calm);
      this.root.add(stations.root);
      this.textures.push(...stations.textures);
      this.stations = stations;
    }
    if (spec.stations.length === 0 && !spec.studio && spec.furniture.screens.length > 0) {
      const benches = new BenchScreens(spec.furniture.screens, spec.y, calm);
      for (const mesh of benches.meshes) this.root.add(mesh);
      this.textures.push(...benches.textures);
      this.benches = benches;
    }
    if (spec.racks.length > 0) {
      const lights = new RackLights(spec.racks, spec.y, calm);
      this.root.add(lights.mesh);
      this.rackLights = lights;
    }

    // The reef tank behind the office's sofa: its stand is the bake's, the rest is put together
    // here, a step at a time, while the lift is on its way.
    if (spec.aquarium) {
      const tank = await Aquarium.create(spec.aquarium, spec.y, spec.ceiling, calm);
      this.root.add(tank.root);
      this.textures.push(...tank.textures);
      this.unmirrored.push(...tank.unmirrored);
      this.aquarium = tank;
    }
    this.outfit(locale, words, fonts);
    this.gallery(locale, words, fonts);

    const spot = hostSpot(spec);
    if (spot && this.hostModel) {
      const keeper = new Host(this.hostModel, spot, spec.lounge);
      this.root.add(keeper.root);
      this.keeper = keeper;
    }
    // A floor nobody receives on has its people: its director, by the lifts when the visitor comes
    // up, and its specialist, at work. Whoever's file did not come is not there; the other still is.
    if (spec.guide && words.guide && isGuideFloor(spec.id) && this.staffModels.size > 0) {
      const floor = spec.id;
      const spots = routineOf(floor).spots;
      const figures = new Map<StaffId, StaffFigure>();
      for (const member of crewOf(floor)) {
        const { definition, rank } = member;
        const model = this.staffModels.get(definition.id);
        if (!model) continue;
        // The seat their places have, if any: they learn to sit on it.
        const seat = spots.find((spot) => spot.sits && (spot.who[definition.id] ?? 0) > 0)?.sits ?? null;
        const role = words.guide.roles[definition.id] ?? "";
        const figure = new StaffFigure(model, definition, rank, spec.y, { kind: words.guide.kind, name: definition.name, role }, fonts, seat);
        // In the atelier the plates over Theo and Maya are kept small far off: they would cover the sheets; in the studio, the archive.
        figure.setCompact(spec.atelier || spec.studio !== null || spec.show !== null, spec.show !== null);
        this.root.add(figure.root);
        figures.set(definition.id, figure);
      }
      const crew = new Crew(floor, { canSit: (id) => figures.get(id)?.canSit ?? false });
      this.people = {
        crew,
        figures: crew.brains.flatMap((brain) => {
          const figure = figures.get(brain.id);
          return figure ? [{ figure, brain }] : [];
        }),
      };
    }

    if (spec.bigScreen && spec.studio) await this.openStudio(spec.bigScreen, locale, words, fonts, calm, routeFilm, onFilmEnd, onFilmRefused);
  }

  /**
   * The media floor's studio (studio/Studio.ts) and its big screen (Cinema.ts), on the wall opposite
   * the lifts: a black field the whole of it, the picture on that in its own shape, and its light on
   * the floor before it.
   */
  private async openStudio(
    field: NonNullable<FloorSpec["bigScreen"]>,
    locale: Locale,
    words: FloorWords,
    fonts: Fonts,
    calm: boolean,
    routeFilm: FilmRoute | undefined,
    onFilmEnd: (() => void) | undefined,
    onFilmRefused: (() => void) | undefined,
  ): Promise<void> {
    const { spec } = this;
    const wall = new BigScreen(field, routeFilm, () => onFilmEnd?.(), () => onFilmRefused?.());
    this.screenWall = wall;
    const out = 0.18 + STAND_OFF;
    const spot = { x: ROOM.west, z: field.z, face: "+x" } as const;
    const back = new Mesh(new PlaneGeometry(field.width, field.height), new MeshBasicMaterial({ color: 0x030303, toneMapped: false }));
    back.name = "BigScreen:field";
    stand(back, spot, spec.y + field.centre, out);
    stand(wall.mesh, spot, spec.y + field.centre, out + 0.006);
    this.root.add(back, wall.mesh);
    this.owned.push(() => {
      back.geometry.dispose();
      back.material.dispose();
    });
    const spill = new ScreenSpill(ROOM.west + out, field.z, spec.y, 7.5, field.height * 2.6);
    this.root.add(spill.mesh);
    this.spill = spill;
    this.unmirrored.push(spill.mesh);
    const studio = await Studio.create(wall, fonts, locale, words.studio, loadPicture, calm);
    this.studio = studio;
    this.root.add(studio.root);
    this.textures.push(...studio.textures);
    this.unmirrored.push(...studio.unmirrored);
  }

  /**
   * What the office has beyond its furniture. The room and its light are the bake's; these are
   * put on here: his year on GitHub on the field of steel over the bench, Rick's sentence on
   * the steel of the alcove with the names of the tools under it, the console of light on his
   * desk — and, if their file came, the tools themselves as trophies on the plinths, and the
   * tokens of his networks turning over their table.
   */
  private outfit(locale: Locale, words: FloorWords, fonts: Fonts): void {
    const { spec } = this;

    /** Words standing on a pane. */
    const write = (pane: FloorPane, texture: ReturnType<typeof paintedTexture>, name: string) => {
      const words = wallText(texture, pane.x1 - pane.x0, pane.y1 - pane.y0);
      words.name = name;
      stand(words, { x: (pane.x0 + pane.x1) / 2, z: pane.z, face: "+z" }, spec.y + (pane.y0 + pane.y1) / 2, PICTURE_OFF);
      this.keep(words, () => disposeWallText(words));
    };

    if (spec.alcove) {
      const { panel } = spec.alcove;
      const names = spec.trophies.map((spot, index) => ({ name: STACK[index]?.name ?? "", x: spot.x - panel.x0 }));
      const reach = Math.max(0, ...spec.trophies.map((spot) => spot.y + spot.size - panel.y0));
      write(panel, statementTexture(panel, words.statement, SITE.person, names, reach, fonts), "Statement");
    }

    // A visitor who asked for less motion gets a room in which nothing moves by itself.
    const still = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (spec.commits) {
      const wall = new CommitWall(spec.commits, spec.y, COMMITS, words.commits, locale, fonts, still);
      this.root.add(wall.root);
      this.textures.push(...wall.textures);
      this.commitWall = wall;
    }
    if (spec.console) {
      const holo = new HoloDesk(spec.console, spec.y, still);
      this.root.add(holo.root);
      this.textures.push(...holo.textures);
      this.holo = holo;
    }

    if (!this.tokenSet) return;
    if (spec.trophies.length > 0) {
      const cups = new Trophies(
        spec.trophies,
        spec.y,
        STACK.map((tool) => tool.id),
        this.tokenSet,
      );
      this.root.add(cups.mesh);
      this.cups = cups;
    }
    if (spec.icons.length > 0) {
      const networks = new NetworkTokens(spec.icons, spec.y, this.tokenSet, still);
      this.root.add(networks.root);
      this.networks = networks;
    }
  }

  /**
   * What a gallery of bays has beyond its screens (the Projects floor): over each bay's wall, what
   * the pieces that hang in it have in common. The light site's offer, which was on the walls of
   * the bay by the lifts until 22 Dec 2026, is asked for ("Seu projeto") or read in the text version.
   */
  private gallery(locale: Locale, words: FloorWords, fonts: Fonts): void {
    const { spec } = this;
    const pale = paleWalls(spec.id, spec.walls);
    const put = (patch: WallPatch, texture: ReturnType<typeof paintedTexture>, name: string, out: number) => {
      const written = wallText(texture, patch.width, patch.height);
      written.name = name;
      stand(written, patch.spot, spec.y + patch.centre, out);
      this.keep(written, () => disposeWallText(written));
    };
    const two = (value: number) => String(value).padStart(2, "0");
    for (const bay of spec.bays) {
      // On the exhibition's floor the archive is found by its board and its search, not by numbers.
      const range = bay.pieces > 0 && !spec.show ? `${two(bay.first + 1)}–${two(bay.first + bay.pieces)}` : "";
      put(bay.label, bayTexture(bay.label, range, bay.id === "quote" && spec.show ? words.show.bench : words.bays[bay.id], fonts, pale), `Bay:${bay.id}`, 0.02);
    }
  }

  /** One frame of the exhibition: what the visitor does on its stage and its bench (store/show.ts). Nothing on any other floor. */
  exhibit(delta: number, ask: ExhibitionAsk): void {
    this.exhibition?.update(delta, ask);
  }

  /** What of the exhibition only a renderer can make, if anything is waiting. */
  develop(gl: WebGLRenderer): void {
    this.exhibition?.develop(gl);
  }

  get duetLost(): readonly string[] {
    return this.exhibition?.duetLost ?? [];
  }
  duetReady(device: "desktop" | "phone"): boolean {
    return this.exhibition?.duetReady(device) ?? false;
  }

  /** What the stage has up, or null: tests and tools read it. */
  get exhibited(): Exhibition["report"] | null {
    return this.exhibition?.report ?? null;
  }

  /** The tokens of Rick's networks on this floor, or null. */
  get tokens(): NetworkTokens | null {
    return this.networks;
  }

  /**
   * One frame of what moves by itself in the room, beyond the tokens (which whoever watches the
   * pointer turns): the console's model, and the wall of commits lighting up for whoever has
   * just come in. `visitor` is where the visitor stands, or null — a token that is pointed at
   * turns to face them. `conversing` is whether the visitor has asked to sit down in the lounge.
   * `looking` is the piece whose screen they stand at, or have open, or null: that screen goes
   * through the piece's other screens. `opened` is whether its panel is open, and `chosen` the
   * picture picked there for the screen to show (or null: it goes through them by itself).
   * @returns true once the host is seated across from them (or at once, where nobody can be)
   */
  tick(
    delta: number,
    visitor: { x: number; z: number } | null,
    conversing = false,
    looking: string | null = null,
    opened = false,
    chosen: number | null = null,
    tech: string | null = null,
    watching = false,
    walk: StudioAsk | null = null,
  ): boolean {
    this.show?.update(delta, looking, opened ? chosen : null);
    // On a darkened floor, the station stood at lights up.
    this.stationsLit?.update(delta, looking === null ? -1 : this.onWalls.findIndex((piece) => piece.slug === looking));
    this.runStudio(delta, visitor, walk);
    this.marks?.update(delta, looking, opened);
    // The Lab's core answers whoever comes near it.
    const near = visitor && this.coreAt ? nearness(Math.hypot(visitor.x - this.coreAt.x, visitor.z - this.coreAt.z)) : 0;
    this.atlas?.update(delta, looking, tech, near);
    // The cavern's machine lights the channel of the black hole while the gallery shows it — the
    // one experiment made at the pit (lab/plan.ts, HOLE_PIECE): the other five are the gallery's
    // alone and leave the ring as it is — or, a technology asked about at "Tecnologias da casa",
    // the channel of every experiment made with it; and it says so as the core did.
    if (this.lab) {
      this.labGraph ??= techGraph();
      const chosen = looking ?? (this.lab.experiment || null);
      const shown = madeAtPit(chosen) ? chosen : null;
      const lit = coreFocus(this.labGraph, shown, tech).pieces;
      const focused = this.onWalls.flatMap((piece, index) => (lit.has(piece.slug) ? [index] : []));
      if (shown) {
        const at = this.onWalls.findIndex((piece) => piece.slug === shown);
        if (at >= 0) {
          const already = focused.indexOf(at);
          if (already >= 0) focused.splice(already, 1);
          focused.unshift(at);
        }
      }
      this.labFocus = tech && lit.size > 0 ? `tech:${tech}` : shown ? `piece:${shown}` : "";
      // Somebody making a black hole at the pit: the channel of the black hole's own experiment is the one lit.
      const made = this.made;
      // The floor's people, as the Genesis door senses them: on their way into the passage when where they present from is in it.
      const agents = (this.people?.crew.brains ?? []).map((brain) => ({ x: brain.where.x, z: brain.where.z, bound: brain.presentingAt !== null && brain.presentingAt.z < GENESIS.z1 }));
      this.lab.update(delta, visitor, made.active ? [HOLE_CHANNEL] : focused, made, agents);
    }
    this.atelier?.update(delta);
    this.elapsed += delta;
    this.benches?.update(delta);
    this.stations?.update(delta, visitor);
    this.rackLights?.update(this.elapsed);
    this.holo?.update(delta);
    this.commitWall?.update(delta, visitor !== null);
    this.aquarium?.update(delta, visitor, watching);
    this.networks?.face(visitor);
    // The conversation in the lounge: whoever keeps the floor is asked to come and sit, or let go.
    this.keeper?.attend(conversing);
    // A floor whose host did not come, or cannot sit, does not keep the visitor waiting for one.
    return conversing && (this.keeper?.sits ? this.keeper.seated : true);
  }

  /**
   * One frame of the studio: the lights go down while somebody watches a film and come up when it
   * ends, the screen's light falls on the floor in the colour of what is on, and the strip, the
   * desk's monitor and the screen are kept at one moment (studio/Studio.ts). `walk` is what the
   * visitor does there: the film the strip carries, whether they go through it with their feet, and
   * which way they look seated at the desk.
   */
  private runStudio(delta: number, visitor: { x: number; z: number } | null, walk: StudioAsk | null): void {
    const wall = this.screenWall;
    if (!wall) return;
    const dark = wall.playing !== null && this.dims;
    const light = approach(this.light, dark ? CINEMA.dark : 1, delta, CINEMA.up, CINEMA.down);
    if (light !== this.light) {
      this.light = light;
      this.materials.setPower(light, ["light_ground"]);
    }
    const down = (1 - light) / (1 - CINEMA.dark);
    const room = CINEMA.pictures + (1 - CINEMA.pictures) * (1 - down);
    // The strip and the desk first: they say which moment the screen shows.
    const director = this.people?.crew.director ?? null;
    this.studio?.update(delta, { at: visitor, slug: walk?.slug ?? walkLink.slug, exploring: walk?.exploring ?? false, andre: director && director.seat > 0.4 ? director.heading : null, guest: walk?.seat ?? null, scene: walk?.scene ?? NO_SCENE }, room);
    wall.update(delta);
    this.spill?.update(wall.tint, CINEMA.spill.rest + (CINEMA.spill.dark - CINEMA.spill.rest) * down);
  }

  /** What the big screen is doing (the media floor): the film on it, whether the lights are down for it. Tests and tools read it. */
  get cinemaState(): { film: string | null; lights: "up" | "down" | "going" } {
    const film = this.screenWall?.playing ?? null;
    const lights = this.light === 1 ? "up" : this.light === CINEMA.dark ? "down" : "going";
    return { film, lights };
  }

  /** Whoever receives on this floor, or null. */
  get host(): Host | null {
    return this.keeper;
  }

  /** The people who work on the floor, or null. */
  get crew(): Crew | null {
    return this.people?.crew ?? null;
  }

  /** Each of them as seen (tests and tools read them). */
  get staff(): readonly StaffFigure[] {
    return this.people?.figures.map((each) => each.figure) ?? [];
  }

  /**
   * One frame of the people of the floor: what each decides, then each as seen. `visitor` is where
   * the visitor's feet are, or null; `talkingWith`, who the visitor has a panel open with; `busy`,
   * whether they have something else open; `eye`, where the camera is.
   */
  stepStaff(delta: number, visitor: { x: number; y: number; z: number } | null, talkingWith: StaffId | null, busy: boolean, eye: Vector3 | null, from: { x: number; z: number } | null = null): void {
    // The Lab's Genesis room is drawn only from inside it: it is told where the camera is.
    this.lab?.seen(eye);
    const people = this.people;
    if (!people) return;
    people.crew.update(delta, visitor, talkingWith, busy, from);
    // While a black hole is made at the Lab's pit the picture is the pit's: no names across it; nor
    // in the Genesis room, where one over somebody beside the plate would cover the plate.
    // Nor in the studio with something open: its cameras stand beside whoever works there.
    const unnamed = this.made.active || (this.lab?.looked ?? false) || (this.lab?.inGenesis ?? false) || ((this.studio !== null || this.exhibition !== null) && busy);
    for (const { figure, brain } of people.figures) figure.update(delta, brain, eye, unnamed);
  }

  /** Hides what the room's reflection probe needs not see while it is photographed. @returns what shows it again */
  hideForProbe(): () => void {
    return this.atelier?.hideForProbe() ?? (() => {});
  }

  /** The sketch room as an atelier, when it is this floor (null elsewhere): WorldDirector tells it what the visitor has open. */
  get atelierScene(): Atelier | null {
    return this.atelier;
  }

  /** The station of the Research Lab the visitor is at, or "": tests and tools read it. */
  get station(): string {
    return this.stations?.at ?? "";
  }

  /** What the Lab's core is lighting because somebody asked, or "": tests and tools read it. */
  get coreFocus(): string {
    return this.atlas?.focus ?? this.labFocus;
  }

  /** The black hole the visitor has made at the Lab's pit, for the frame to come; nothing on any other floor. */
  make(state: HoleState): void {
    this.made = state;
  }

  /** What the visitor asks of the Lab's Neural Core, for the frame to come; nothing on any other floor. */
  think(ask: CoreAsk): void {
    this.lab?.think(ask);
  }

  /** The Neural Core as the scene has it (see LabCavern.coreReport), or "". */
  get neural(): string {
    return this.lab?.coreReport ?? "";
  }

  /** The black hole as the scene has it (see LabCavern.holeReport); nothing of it on any other floor. */
  get hole(): { presence: number; drawn: number; formations: number; forming: boolean; ready: boolean; settled: number } {
    return this.lab?.holeReport ?? NO_HOLE;
  }

  /** The Lab's gallery shows another experiment (see LabCavern.showExperiment); nothing on any other floor. */
  showExperiment(slug: string, from: "bench" | "core", quiet = false): void {
    this.lab?.showExperiment(slug, from, quiet);
  }

  /** The Lab's gallery is looked at (see LabCavern.inspectGallery); nothing on any other floor. */
  /** The visitor asks the Lab's Genesis door to open. @returns whether it was taken */
  askGenesisDoor(): boolean {
    return this.lab?.askDoor() ?? false;
  }

  /** What the Lab's Genesis door did since this was last asked, once (null on any other floor). */
  takeGenesisEvent(): DoorEvent {
    return this.lab?.takeDoorEvent() ?? null;
  }

  inspectGallery(amount: number, covered: boolean): void {
    this.lab?.inspectGallery(amount, covered);
  }

  /** The experiment the Lab's gallery shows, or "". */
  get experiment(): string {
    return this.lab?.experiment ?? "";
  }

  /** The screen somebody stands at and which of its pictures is up (0 is its own): tests and tools read it. */
  get screening(): { slug: string | null; frame: number } {
    return this.show?.showing ?? { slug: null, frame: 0 };
  }

  private keep(mesh: Mesh<PlaneGeometry, MeshBasicMaterial>, release: () => void): void {
    this.root.add(mesh);
    if (mesh.material.map) this.textures.push(mesh.material.map);
    this.owned.push(release);
  }

  /**
   * Lends the room the building's mirror pass, or takes it back with null: a floor that shines
   * (the layout says which) then shows what stands on it. Changing it recompiles the floor's
   * shader, so it is done behind the curtain, before the room's programs are linked.
   */
  setMirror(pass: PlanarReflection | null): void {
    const mine = this.spec.mirror ? pass : null;
    // A room that does not shine leaves the pass unused while it is on stage: its picture is
    // given back (whoever draws with it next sizes it again before drawing).
    if (pass && !mine) pass.release();
    this.pass = mine;
    this.materials.planar.texture.value = mine ? mine.target.texture : null;
    this.materials.planar.mix.value = 0;
    this.materials.setPlanarEnabled(mine !== null);
  }

  /** One frame of the mirror pass, at `scale` of the drawing buffer. Nothing, on a floor without one. */
  drawMirror(gl: WebGLRenderer, scene: Scene, camera: Camera, scale: number): void {
    if (!this.pass) return;
    gl.getDrawingBufferSize(this.buffer);
    this.pass.setSize(this.buffer.x * scale, this.buffer.y * scale);
    // Under this floor there is a city (and, in the office, it is on stage): the pass is cut
    // at the floor, or the towers below would stand in the reflection.
    this.pass.render(gl, scene, camera, this.unmirrored, this.spec.y, true);
    this.materials.planar.matrix.value.copy(this.pass.matrix);
    this.materials.planar.mix.value = 1;
  }

  /** The quality the visitor's machine runs at, for what draws more or less of itself by it (the aquarium). */
  setTier(tier: QualityTier): void {
    this.aquarium?.setTier(tier);
    this.lab?.setTier(tier);
    this.atelier?.setTier(tier);
  }

  /**
   * Plays a film on the big screen (the media floor), or stops it with null. It starts at the moment
   * the strip is at when it is the strip's film and somebody has been through it (`from`); from its
   * start otherwise. Stopped, the screen keeps the moment it was left at.
   */
  setFilm(slug: string | null, from = 0): void {
    const wall = this.screenWall;
    if (!wall) return;
    const clip = slug ? CLIPS.find((candidate) => candidate.slug === slug) : undefined;
    if (clip) wall.play(clip, from);
    else wall.stop(this.studio?.leaving(wall.playing) ?? null);
  }

  /** Whether the lights go down while a film plays (at the editing desk they do not). */
  setDims(dims: boolean): void {
    this.dims = dims;
  }

  /** The set as its camera frames it, both ways, for the big screen (studio/Studio.ts). @returns whether the device took them */
  takeScene(gl: WebGLRenderer, scene: Scene, crown: number): boolean {
    return this.studio?.takeScene(gl, scene, crown) ?? false;
  }

  /** The framing just chosen, on the camera's own little screen. */
  previewScene(gl: WebGLRenderer, scene: Scene, shot: Shot, crown: number): void {
    this.studio?.previewScene(gl, scene, shot, crown);
  }

  /** The room is up and lit, with nobody in it: what is to be photographed of it is, once (the set, for its camera's little screen). */
  photograph(gl: WebGLRenderer, scene: Scene): void {
    this.studio?.shoot(gl, scene);
  }

  /** Holds the film on the big screen where it is, or lets it go on. */
  setPaused(paused: boolean): void {
    this.screenWall?.hold(paused);
  }

  /** Whether a film may be heard as well as seen. */
  setSound(on: boolean): void {
    this.screenWall?.setSilent(!on);
  }

  dispose(): void {
    // Where each of the things drawn many at a time stands is the mesh's own, and does not go with its
    // geometry: a visit to the Lab left seven of these lists on the card.
    this.root.traverse((object) => {
      if ((object as InstancedMesh).isInstancedMesh) (object as InstancedMesh).dispose();
    });
    // Before the screens go: each is put back on its own picture, and the others are let go.
    this.show?.dispose();
    this.show = null;
    this.marks?.dispose();
    this.marks = null;
    this.atlas?.dispose();
    this.atlas = null;
    this.lab?.dispose();
    this.lab = null;
    this.atelier?.dispose();
    this.atelier = null;
    this.benches?.dispose();
    this.benches = null;
    this.rackLights?.dispose();
    this.rackLights = null;
    this.stations?.dispose();
    this.stations = null;
    this.onWalls = [];
    this.coreAt = null;
    this.exhibition?.dispose();
    this.exhibition = null;
    this.stationsLit = null;
    this.studio?.dispose();
    this.studio = null;
    this.screenWall?.dispose();
    this.screenWall = null;
    this.spill?.dispose();
    this.spill = null;
    this.keeper?.dispose();
    this.keeper = null;
    for (const { figure } of this.people?.figures ?? []) figure.dispose();
    this.people = null;
    for (const model of this.staffModels.values()) model.dispose();
    this.hostModel?.dispose();
    this.networks?.dispose();
    this.networks = null;
    this.holo?.dispose();
    this.holo = null;
    this.commitWall?.dispose();
    this.aquarium?.dispose();
    this.commitWall = null;
    this.cups?.dispose();
    this.cups = null;
    this.tokenSet?.dispose();
    for (const release of this.owned) release();
    this.owned.length = 0;
    this.textures.length = 0;
    this.pass = null;
    this.materials.planar.texture.value = null;
    this.materials.dispose();
    this.assets.dispose();
    this.root.clear();
  }
}
