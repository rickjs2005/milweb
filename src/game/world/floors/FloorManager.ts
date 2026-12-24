import { Group, PMREMGenerator, Vector3, type Camera, type Scene, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { crewOf, HOST, isGuideFloor, type StaffId } from "@/data/characters";
import { loadCharacterModel, type CharacterModel } from "@/game/characters/assets";
import type { Crew } from "@/game/staff/crew";
import type { QualityTier } from "@/game/quality/profiles";
import type { LightmapSize } from "@/game/world/exterior/assets";
import type { PlanarReflection } from "@/game/world/exterior/planarReflection";
import { floorById, ROOM, type FloorId, type PlaceId } from "@/game/world/places";
import type { Fonts } from "@/game/world/text";
import { fontsReady, siteFonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import { loadFloor } from "./assets";
import type { HoleState } from "./lab/Hole";
import type { CoreAsk } from "./lab/neural/NeuralCore";
import type { Host } from "@/game/world/office/Host";
import type { StaffFigure } from "./Guide";
import { loadTokens, type NetworkTokens } from "@/game/world/office/Tokens";
import type { Shot } from "@/store/crew";
import { FloorRuntime, type FilmRoute, type FloorWords, type StudioAsk } from "./FloorRuntime";
import type { ExhibitionAsk } from "./projects/Exhibition";
import type { DoorEvent } from "./lab/genesisDoor";

export interface FloorManagerOptions {
  readonly lightmap: LightmapSize;
  readonly locale: Locale;
  /** The words of each floor's walls, in the visitor's language. */
  readonly words: Readonly<Record<FloorId, FloorWords>>;
  /** Edge of the reflection probe captured in each room, in pixels. */
  readonly probeSize: number;
  /** Where a film's sound goes (the building's own sound engine). */
  readonly routeFilm?: FilmRoute;
  /** A film on the big screen has played to its end: whoever keeps the programme puts the next on. */
  readonly onFilmEnd?: () => void;
  /** The browser would not play a film at all: whoever keeps what is on says so. */
  readonly onFilmRefused?: () => void;
  /** The building's one mirror pass: a floor that shines draws with it while it is on stage. */
  readonly mirror: PlanarReflection;
}

/** What the probe sees is blurred a little, as outside: lines of light, not rows of dots. */
const PROBE_BLUR = 0.04;

/**
 * The floors the lifts go to, one at a time: the one the visitor is on is in memory and on the
 * GPU, the others are files on the server. `show` is the whole of a ride's waiting — download,
 * decode, pictures, shaders, reflections — and it never leaves a floor half-shown: the old one
 * goes only when the new one is ready to stand in its place.
 */
export class FloorManager {
  /** Holds the current floor. The host adds it to the scene once. */
  readonly root = new Group();

  private current: FloorRuntime | null = null;
  private probe: WebGLRenderTarget | null = null;
  private fonts: Fonts | null = null;
  private film: string | null = null;
  private paused = false;
  private sound = true;
  private tier: QualityTier = "medium";
  /** Fraction of the drawing buffer the mirror pass is drawn at; null when the quality has none. */
  private mirrorScale: number | null = null;

  constructor(private readonly options: FloorManagerOptions) {
    this.root.name = "Floors";
  }

  /** The floor that is on stage, if any. */
  get floor(): FloorId | null {
    return this.current?.id ?? null;
  }

  /** The tokens of Rick's networks on the floor on stage, or null. */
  get tokens(): NetworkTokens | null {
    return this.current?.tokens ?? null;
  }

  /**
   * One frame of what moves by itself on the floor on stage. `visitor` is where they stand, or
   * null; `conversing` whether they have asked to sit down in its lounge.
   * @returns true once the host of the floor is seated with them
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
    return this.current?.tick(delta, visitor, conversing, looking, opened, chosen, tech, watching, walk) ?? false;
  }

  /** The quality the visitor's machine runs at. Remembered across floors. */
  setTier(tier: QualityTier): void {
    this.tier = tier;
    this.current?.setTier(tier);
  }

  /** On the floor on stage: what its cinema is doing (the media floor; nothing anywhere else). */
  get cinema(): { film: string | null; lights: "up" | "down" | "going" } {
    return this.current?.cinemaState ?? { film: null, lights: "up" };
  }

  /** On the floor on stage: what its core is lighting because somebody asked, or "". */
  get coreFocus(): string {
    return this.current?.coreFocus ?? "";
  }

  /** The black hole the visitor has made at the Lab's pit, for the frame to come (the Lab on stage; nothing elsewhere). */
  make(state: HoleState): void {
    this.current?.make(state);
  }

  /** What the visitor asks of the Lab's Neural Core, for the frame to come (the Lab on stage; nothing elsewhere). */
  think(ask: CoreAsk): void {
    this.current?.think(ask);
  }

  /** The Neural Core as the scene has it, or "": tests and tools read it. */
  get neural(): string {
    return this.current?.neural ?? "";
  }

  /** The black hole as the scene of the floor on stage has it: how much of itself, how big as drawn, how many runs begun. */
  get hole(): { presence: number; drawn: number; formations: number; forming: boolean; ready: boolean; settled: number } {
    return this.current?.hole ?? { presence: 0, drawn: 0, formations: 0, forming: false, ready: false, settled: 0 };
  }

  /** The Lab's gallery shows another experiment, when the Lab is the floor on stage. */
  showExperiment(slug: string, from: "bench" | "core", quiet = false): void {
    this.current?.showExperiment(slug, from, quiet);
  }

  /** The sketch room as an atelier, when it is on stage (null otherwise). */
  get atelier(): import("./atelier/Atelier").Atelier | null {
    return this.current?.atelierScene ?? null;
  }

  /** The visitor asks the Lab's Genesis door to open (the Lab on stage). @returns whether it was taken */
  askGenesisDoor(): boolean {
    return this.current?.askGenesisDoor() ?? false;
  }

  /** What the Lab's Genesis door did since this was last asked, once. */
  takeGenesisEvent(): DoorEvent {
    return this.current?.takeGenesisEvent() ?? null;
  }

  /** The Lab's gallery is looked at, when the Lab is the floor on stage: its panel gives way to the interface. */
  inspectGallery(amount: number, covered: boolean): void {
    this.current?.inspectGallery(amount, covered);
  }

  /** The experiment the gallery of the floor on stage shows, or "". */
  get experiment(): string {
    return this.current?.experiment ?? "";
  }

  /** On the floor on stage: the station of the Research Lab the visitor is at, or "". */
  get station(): string {
    return this.current?.station ?? "";
  }

  /** The people who work on the floor on stage, or null. */
  get crew(): Crew | null {
    return this.current?.crew ?? null;
  }

  /** Each of them as seen (tests and tools read them). */
  get staff(): readonly StaffFigure[] {
    return this.current?.staff ?? [];
  }

  /** One frame of the people of the floor on stage (FloorRuntime.stepStaff). */
  stepStaff(delta: number, visitor: { x: number; y: number; z: number } | null, talkingWith: StaffId | null, busy: boolean, eye: Vector3 | null, from: { x: number; z: number } | null = null): void {
    this.current?.stepStaff(delta, visitor, talkingWith, busy, eye, from);
  }

  /** One frame of the exhibition on the Projects floor (FloorRuntime.exhibit), and what of it only a renderer can make. */
  exhibit(delta: number, ask: ExhibitionAsk): void {
    this.current?.exhibit(delta, ask);
  }
  develop(gl: WebGLRenderer): void {
    this.current?.develop(gl);
  }
  get duetLost(): readonly string[] {
    return this.current?.duetLost ?? [];
  }
  /** The two pages the bench compares are there, on that device. */
  duetReady(device: "desktop" | "phone"): boolean {
    return this.current?.duetReady(device) ?? false;
  }
  /** What its stage has up: tests and tools read it. */
  get exhibited(): FloorRuntime["exhibited"] {
    return this.current?.exhibited ?? null;
  }

  /** Whether pictures are taken of the set on this device: not at its lightest quality, where the two framings are looked at directly. */
  get photographs(): boolean {
    return this.tier !== "low";
  }

  /** The media floor's set, both framings of one instant, for its big screen. @returns whether the device took them */
  takeScene(gl: WebGLRenderer, scene: Scene, crown: number): boolean {
    return this.photographs && (this.current?.takeScene(gl, scene, crown) ?? false);
  }

  /** The framing just chosen, on the set's camera's own little screen. */
  previewScene(gl: WebGLRenderer, scene: Scene, shot: Shot, crown: number): void {
    if (this.photographs) this.current?.previewScene(gl, scene, shot, crown);
  }

  /** Whoever receives on the floor on stage, or null. */
  get host(): Host | null {
    return this.current?.host ?? null;
  }

  /** On the floor on stage: the screen somebody stands at, and which of its pictures is up (0 is its own). */
  get screening(): { slug: string | null; frame: number } {
    return this.current?.screening ?? { slug: null, frame: 0 };
  }

  /**
   * Brings a place's floor on stage ("ground" has none: it only takes the last one away).
   * The caller has already hidden whatever must not be seen from there, so the reflections
   * captured here are the room's own. Rejects if the floor cannot be loaded; the stage is then
   * exactly as it was.
   */
  async show(
    place: PlaceId,
    gl: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    signal: AbortSignal,
    onProgress: (fraction: number) => void,
  ): Promise<void> {
    if (place === "ground") {
      this.clear(scene);
      onProgress(1);
      return;
    }
    if (this.current?.id === place) {
      onProgress(1);
      return;
    }

    const spec = floorById(place);
    this.fonts ??= siteFonts();
    // A floor somebody keeps brings that person's file with it, on the ride: nothing of it is
    // fetched before. The room stands without its host: a file that does not come is not a
    // ride that failed.
    const hostFile = spec.host ? loadCharacterModel(HOST.model, () => {}, signal).catch(() => null) : null;
    // Likewise the people of a floor nobody receives on: its director and its specialist.
    const staffFiles =
      spec.guide && isGuideFloor(place)
        ? Promise.all(
            crewOf(place).map(async ({ definition }) => {
              const model = await loadCharacterModel(definition.model, () => {}, signal).catch(() => null);
              return [definition.id, model] as const;
            }),
          ).then((pairs) => new Map(pairs.filter((pair): pair is readonly [StaffId, CharacterModel] => pair[1] !== null)))
        : null;
    // The same goes for the tokens a floor shows (the logos over the office's table of networks
    // and in its shelving): one file, on the ride, and a room that stands without it.
    const tokenFile =
      spec.icons.length > 0 || spec.trophies.length > 0
        ? loadTokens(signal).catch((error: unknown) => {
            if (!signal.aborted) console.error("[hq] the office's tokens did not come:", error);
            return null;
          })
        : null;
    let assets;
    try {
      [assets] = await Promise.all([
        loadFloor(place, this.options.lightmap, signal, (fraction) => onProgress(fraction * 0.6)),
        fontsReady(this.fonts),
      ]);
      signal.throwIfAborted();
    } catch (error) {
      void hostFile?.then((model) => model?.dispose());
      void staffFiles?.then((models) => models.forEach((model) => model.dispose()));
      void tokenFile?.then((tokens) => tokens?.dispose());
      throw error;
    }
    const [host, tokens, staff] = await Promise.all([hostFile, tokenFile, staffFiles]);
    if (signal.aborted) {
      host?.dispose();
      staff?.forEach((model) => model.dispose());
      tokens?.dispose();
      assets.dispose();
      signal.throwIfAborted();
    }
    const next = await FloorRuntime.create(
      spec,
      assets,
      {
        locale: this.options.locale,
        words: this.options.words[place],
        fonts: this.fonts,
        tier: this.tier,
        routeFilm: this.options.routeFilm,
        onFilmEnd: this.options.onFilmEnd,
        onFilmRefused: this.options.onFilmRefused,
      },
      host,
      tokens,
      staff ?? new Map(),
    );
    if (signal.aborted) {
      next.dispose();
      signal.throwIfAborted();
    }
    onProgress(0.8);

    this.clear(scene);
    this.current = next;
    this.root.add(next.root);
    next.setSound(this.sound);
    next.setTier(this.tier);
    next.setFilm(this.film);
    next.setPaused(this.paused);
    // Before anything is compiled or photographed: the floor's shader is the one it will keep.
    next.setMirror(this.mirrorScale === null ? null : this.options.mirror);

    // Everything the room shows goes to the GPU now, behind the curtain, instead of on the
    // first frame somebody looks at it.
    for (const texture of next.textures) gl.initTexture(texture);
    const pmrem = new PMREMGenerator(gl);
    // The room is photographed with no reflections in it: what was on the scene until now is
    // the plaza's probe (or nothing), and a room must not mirror the street it is not in.
    const before = scene.environment;
    scene.environment = null;
    const show = next.hideForProbe();
    try {
      const probe = pmrem.fromScene(scene, PROBE_BLUR, 0.25, 400, {
        size: this.options.probeSize,
        position: new Vector3((ROOM.west + ROOM.east) / 2, spec.y + 1.8, (ROOM.back + ROOM.front) / 2),
      });
      scene.environment = probe.texture;
      this.probe = probe;
    } catch (error) {
      scene.environment = before;
      throw error;
    } finally {
      show();
      pmrem.dispose();
    }
    onProgress(0.92);
    await gl.compileAsync(scene, camera);
    // Lit, reflecting and still empty of visitors: what the room keeps a photograph of is taken.
    next.photograph(gl, scene);
    onProgress(1);
  }

  /**
   * The quality's mirror pass, as a fraction of the drawing buffer, or null for none. A floor on
   * stage takes it up (or lets it go) at once, which recompiles its floor: a change of quality
   * is the one moment that is allowed to hitch.
   */
  setMirrorScale(scale: number | null): void {
    if (scale === this.mirrorScale) return;
    this.mirrorScale = scale;
    this.current?.setMirror(scale === null ? null : this.options.mirror);
  }

  /** One frame: the mirror image of the room, where its floor shows one. After the camera has moved. */
  update(gl: WebGLRenderer, scene: Scene, camera: Camera): void {
    if (this.mirrorScale !== null) this.current?.drawMirror(gl, scene, camera, this.mirrorScale);
  }

  /** The film the big screen of the media floor plays, or null. Remembered across floors. */
  setFilm(slug: string | null, from = 0): void {
    this.film = slug;
    this.current?.setFilm(slug, from);
  }

  /** Whether the lights of the media floor go down while a film plays: for whoever watches, not at the editing desk. */
  setDims(dims: boolean): void {
    this.current?.setDims(dims);
  }

  /** Holds the film on the big screen where it is, or lets it go on. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.current?.setPaused(paused);
  }

  /** The visitor's sound switch, for the films. Remembered across floors. */
  setSound(on: boolean): void {
    this.sound = on;
    this.current?.setSound(on);
  }

  private clear(scene: Scene): void {
    if (this.probe) {
      if (scene.environment === this.probe.texture) scene.environment = null;
      this.probe.dispose();
      this.probe = null;
    }
    if (this.current) {
      this.root.remove(this.current.root);
      this.current.dispose();
      this.current = null;
    }
  }

  /** Frees everything. The host removes `root` from the scene. */
  dispose(scene?: Scene): void {
    if (scene) this.clear(scene);
    else {
      this.probe?.dispose();
      this.probe = null;
      this.current?.dispose();
      this.current = null;
    }
  }
}
