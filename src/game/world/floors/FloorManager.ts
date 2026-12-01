import { Group, PMREMGenerator, Vector3, type Camera, type Scene, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { HOST } from "@/data/characters";
import { loadCharacterModel } from "@/game/characters/assets";
import type { LightmapSize } from "@/game/world/exterior/assets";
import type { PlanarReflection } from "@/game/world/exterior/planarReflection";
import { floorById, ROOM, type FloorId, type PlaceId } from "@/game/world/places";
import type { Fonts } from "@/game/world/text";
import { fontsReady, siteFonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import { loadFloor } from "./assets";
import type { Host } from "@/game/world/office/Host";
import type { SocialMarks } from "@/game/world/social/SocialMarks";
import { FloorRuntime, type FilmRoute, type FloorWords } from "./FloorRuntime";

export interface FloorManagerOptions {
  readonly lightmap: LightmapSize;
  readonly locale: Locale;
  /** The words of each floor's walls, in the visitor's language. */
  readonly words: Readonly<Record<FloorId, FloorWords>>;
  /** Edge of the reflection probe captured in each room, in pixels. */
  readonly probeSize: number;
  /** Where a film's sound goes (the building's own sound engine). */
  readonly routeFilm?: FilmRoute;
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
  private sound = true;
  /** Fraction of the drawing buffer the mirror pass is drawn at; null when the quality has none. */
  private mirrorScale: number | null = null;

  constructor(private readonly options: FloorManagerOptions) {
    this.root.name = "Floors";
  }

  /** The floor that is on stage, if any. */
  get floor(): FloorId | null {
    return this.current?.id ?? null;
  }

  /** The marks of the social objects of the floor on stage, or null. */
  get marks(): SocialMarks | null {
    return this.current?.marks ?? null;
  }

  /** Whoever receives on the floor on stage, or null. */
  get host(): Host | null {
    return this.current?.host ?? null;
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
    let assets;
    try {
      [assets] = await Promise.all([
        loadFloor(place, this.options.lightmap, signal, (fraction) => onProgress(fraction * 0.6)),
        fontsReady(this.fonts),
      ]);
      signal.throwIfAborted();
    } catch (error) {
      void hostFile?.then((model) => model?.dispose());
      throw error;
    }
    const host = await hostFile;
    if (signal.aborted) {
      host?.dispose();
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
        routeFilm: this.options.routeFilm,
      },
      host,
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
    next.setFilm(this.film);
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
      pmrem.dispose();
    }
    onProgress(0.92);
    await gl.compileAsync(scene, camera);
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
  setFilm(slug: string | null): void {
    this.film = slug;
    this.current?.setFilm(slug);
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
