import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector2,
  VideoTexture,
  type Camera,
  type Material,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three";
import { CLIPS, isGallery, OFFICE, worksOf, type Clip, type Work } from "@/data/portfolio";
import { SITE } from "@/data/site";
import { PHOTO_WALL_PICTURES, SCREEN_STILL } from "@/data/social";
import type { CharacterModel } from "@/game/characters/assets";
import type { ExteriorAssets } from "@/game/world/exterior/assets";
import { GLASS, isLightRole, isSurface, METAL } from "@/game/world/exterior/contract";
import { createExteriorMaterials, type ExteriorMaterials } from "@/game/world/exterior/materials";
import { floorTreeSpots, Trees } from "@/game/world/facade/Trees";
import type { PlanarReflection } from "@/game/world/exterior/planarReflection";
import { Host, hostSpot } from "@/game/world/office/Host";
import { faceVector, ROOM, SCREEN, type ExhibitSpot, type FloorId, type FloorPane, type FloorSpec } from "@/game/world/places";
import { SocialMarks } from "@/game/world/social/SocialMarks";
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
import manifest from "./manifest.json";

/** The words a floor's walls carry, in the visitor's language (dictionary: `floors`, `walls`). */
export interface FloorWords {
  readonly name: string;
  readonly line: string;
  /** Over the name on the mural: "Floor 03". */
  readonly level: string;
  /** Under a study nobody ordered: says so. */
  readonly concept: string;
  /** Under work that was ordered and delivered. */
  readonly client: string;
  /** On the big screen while nothing plays. */
  readonly idle: string;
}

/** Takes a film's own sound into the building's. @returns how to let it go again */
export type FilmRoute = (video: HTMLMediaElement) => () => void;

export interface FloorOptions {
  readonly locale: Locale;
  readonly words: FloorWords;
  readonly fonts: Fonts;
  /** Where a film's sound goes. Left out, the film plays through the page as any video does. */
  readonly routeFilm?: FilmRoute;
}

/** How far a screen stands off its panel, so the two never fight for the same depth. */
const STAND_OFF = 0.012;
/** The strip of words under a screen: as wide as the screen, on the panel's lower margin. */
const CAPTION = { height: 0.36, drop: 0.27, pixelsPerMetre: 500 };
/** A screen is a lamp, but not a floodlight: a little under full white. */
const SCREEN_LEVEL = 0.9;
const DARK = new Color(0.012, 0.011, 0.011);

/** A photograph on a wall is paper under a lamp, not a lamp: well under a screen's level. */
const PRINT_LEVEL = 0.44;
/** How far a picture stands off the face the bake gave it (a lit rectangle, or a frame). */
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
function captionTexture(number: string, title: string, tag: string, fonts: Fonts) {
  const width = Math.round(SCREEN.width * CAPTION.pixelsPerMetre);
  const height = Math.round(CAPTION.height * CAPTION.pixelsPerMetre);
  const baseline = Math.round(height * 0.7);
  return paintedTexture(width, height, (ctx) => {
    ctx.fillStyle = INK.signal;
    ctx.font = label(46, fonts);
    track(ctx, 6);
    ctx.fillText(number, 0, baseline);
    const indent = ctx.measureText(number).width + 40;

    // The tag on the right first: the name takes what is left.
    ctx.font = label(30, fonts);
    track(ctx, 6);
    const tagWidth = tag ? ctx.measureText(tag).width : 0;
    ctx.fillStyle = INK.ash;
    if (tag) ctx.fillText(tag, width - tagWidth, baseline - 6);

    ctx.fillStyle = INK.paper;
    track(ctx, -2.5);
    fit(ctx, title, width - indent - tagWidth - (tag ? 56 : 0), 96, 44, (size) => heading(size, fonts));
    ctx.fillText(title, indent, baseline + 4);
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

function idleTexture(words: FloorWords, fonts: Fonts) {
  return paintedTexture(1920, 1080, (ctx, width, height) => {
    ctx.fillStyle = "#0b0a0a";
    ctx.fillRect(0, 0, width, height);
    // A play mark, drawn: a triangle of the one colour.
    ctx.strokeStyle = INK.signal;
    ctx.lineWidth = 6;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(width / 2 - 44, height / 2 - 130);
    ctx.lineTo(width / 2 + 56, height / 2 - 70);
    ctx.lineTo(width / 2 - 44, height / 2 - 10);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = INK.ash;
    ctx.font = label(34, fonts);
    track(ctx, 9);
    ctx.textAlign = "center";
    ctx.fillText(words.idle.toUpperCase(), width / 2, height / 2 + 110);
  });
}

/**
 * What is on a screen somebody works at: lines of code, as bars. No words — it is a screen
 * seen across a desk, and whose code it is is nobody's business.
 */
function workTexture() {
  return paintedTexture(640, 360, (ctx, width, height) => {
    ctx.fillStyle = "#0d0c0b";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#1a1816";
    ctx.fillRect(0, 0, width, 26);
    ctx.fillRect(0, 26, 92, height - 26);
    // Each row: how far it is indented, then the lengths of its words. The same every time.
    const rows: readonly (readonly number[])[] = [
      [0, 46, 88, 30], [1, 64, 40], [1, 30, 96, 52], [2, 72, 34, 60], [2, 44, 110], [1, 18], [0, 12], [],
      [0, 58, 70], [1, 36, 84, 28, 44], [2, 90, 38], [2, 26, 62, 48], [1, 18], [0, 12],
    ];
    const inks = [INK.ash, INK.smoke, INK.paper, INK.smoke] as const;
    rows.forEach((row, index) => {
      const y = 44 + index * 21;
      ctx.fillStyle = "#2a2724";
      ctx.fillRect(104, y, 14, 7);
      let x = 132 + (row[0] ?? 0) * 26;
      row.slice(1).forEach((length, word) => {
        // One word in a few is the one colour: a name being defined.
        ctx.fillStyle = (index * 3 + word) % 7 === 0 ? INK.signal : inks[(index + word) % inks.length]!;
        ctx.fillRect(x, y, length, 7);
        x += length + 10;
      });
    });
    ctx.fillStyle = "#2a2724";
    for (let line = 0; line < 9; line += 1) ctx.fillRect(12, 46 + line * 22, 40 + ((line * 37) % 30), 6);
  });
}

/**
 * Shows the middle of a picture in a rectangle of another shape, with nothing stretched: the
 * picture's sides (or its top and bottom) are left out. `keepTop` keeps the top of a picture
 * that has to lose height — a page's capture has its headline there.
 */
function cropTo(texture: Texture, aspect: number, keepTop = false): void {
  const image = texture.image as { width: number; height: number } | undefined;
  if (!image?.width || !image.height) return;
  const own = image.width / image.height;
  if (own > aspect) {
    texture.repeat.set(aspect / own, 1);
    texture.offset.set((1 - aspect / own) / 2, 0);
  } else {
    texture.repeat.set(1, own / aspect);
    texture.offset.set(0, keepTop ? 1 - own / aspect : (1 - own / aspect) / 2);
  }
}

/** Over the still on the office's screen: the mark of something to be played, in the one colour. */
function playTexture() {
  return paintedTexture(512, 512, (ctx, width, height) => {
    const cx = width / 2;
    const cy = height / 2;
    ctx.fillStyle = "rgba(11, 10, 10, 0.5)";
    ctx.beginPath();
    ctx.arc(cx, cy, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK.signal;
    ctx.lineWidth = 9;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, 150, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 44, cy - 68);
    ctx.lineTo(cx + 74, cy);
    ctx.lineTo(cx - 44, cy + 68);
    ctx.closePath();
    ctx.stroke();
  });
}

/**
 * The plate on the office's wall: the studio, the name, what he does. Engraved, so to speak —
 * pale on dark steel, with a short rule of the one colour under it.
 */
function plaqueTexture(pane: FloorPane, studio: string, person: string, role: string, fonts: Fonts) {
  const scale = 1000;
  const width = Math.round((pane.x1 - pane.x0) * scale);
  const height = Math.round((pane.y1 - pane.y0) * scale);
  return paintedTexture(width, height, (ctx) => {
    const margin = Math.round(width * 0.075);
    ctx.fillStyle = INK.ash;
    ctx.font = label(Math.round(height * 0.058), fonts);
    track(ctx, 10);
    ctx.fillText(studio.toUpperCase(), margin, Math.round(height * 0.24));

    ctx.fillStyle = INK.paper;
    track(ctx, -3);
    const size = fit(ctx, person, width - margin * 2, Math.round(height * 0.19), 40, (px) => heading(px, fonts));
    const baseline = Math.round(height * 0.3) + size;
    ctx.fillText(person, margin, baseline);

    ctx.fillStyle = INK.ash;
    track(ctx, 0);
    ctx.font = body(Math.round(height * 0.068), fonts);
    wrap(ctx, role, width - margin * 2, 2).forEach((text, index) =>
      ctx.fillText(text, margin, baseline + Math.round(height * 0.13) + index * Math.round(height * 0.09)),
    );

    ctx.fillStyle = INK.signal;
    ctx.fillRect(margin, height - Math.round(height * 0.13), Math.round(width * 0.11), Math.max(4, Math.round(height * 0.009)));
  });
}

/** The big screen of the media floor: at rest it says what to do; asked, it plays one film. */
class MediaWall {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private video: HTMLVideoElement | null = null;
  private film: VideoTexture | null = null;
  private silent = false;
  private release: (() => void) | null = null;
  playing: string | null = null;

  constructor(
    width: number,
    height: number,
    private readonly idle: Texture,
    private readonly route: FilmRoute | undefined,
  ) {
    this.mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: idle, toneMapped: false }));
  }

  play(clip: Clip): void {
    if (!clip.video || this.playing === clip.slug) return;
    this.stop();
    const video = document.createElement("video");
    video.src = clip.video;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    video.volume = 0.7;
    video.muted = this.silent;
    this.release = this.route?.(video) ?? null;
    // The visitor asked for it with a key or a tap, so sound is allowed; where the browser
    // still says no, the film plays without it rather than not at all.
    video
      .play()
      .catch(() => {
        video.muted = true;
        return video.play();
      })
      .catch(() => {});
    const film = new VideoTexture(video);
    film.colorSpace = SRGBColorSpace;
    this.video = video;
    this.film = film;
    this.playing = clip.slug;
    this.mesh.material.map = film;
    this.mesh.material.needsUpdate = true;
  }

  /** The visitor's sound switch: a film goes on playing, without its sound. */
  setSilent(silent: boolean): void {
    this.silent = silent;
    if (this.video) this.video.muted = silent;
  }

  stop(): void {
    if (!this.video) return;
    this.release?.();
    this.release = null;
    this.video.pause();
    this.video.removeAttribute("src");
    this.video.load();
    this.film?.dispose();
    this.video = null;
    this.film = null;
    this.playing = null;
    this.mesh.material.map = this.idle;
    this.mesh.material.needsUpdate = true;
  }

  dispose(): void {
    this.stop();
    this.idle.dispose();
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
}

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
  private wall: MediaWall | null = null;
  /** Whoever receives on this floor (the office): null on a floor nobody keeps. */
  private keeper: Host | null = null;
  /** The marks of the things that lead to Rick's networks: null on a floor that has none. */
  private signs: SocialMarks | null = null;
  /** The floor's own stone: taken out of the picture while its mirror image is drawn. */
  private readonly stone: Mesh[];
  private pass: PlanarReflection | null = null;
  private readonly buffer = new Vector2();

  private constructor(
    private readonly spec: FloorSpec,
    private readonly assets: ExteriorAssets,
    private readonly hostModel: CharacterModel | null,
  ) {
    this.id = spec.id;
    this.root.name = `Floor:${spec.id}`;
    this.materials = createExteriorMaterials(assets.lightmap, { mirrors: spec.mirror ? [FLOOR_SURFACE] : [] });
    this.stone = bind(assets.scene, this.materials);
    this.root.add(assets.scene);
  }

  /**
   * Builds the floor with everything on its walls. A picture that fails leaves a dark screen.
   * `host` is the file of whoever receives there, when the floor has a host and the file came:
   * the floor owns it from here on.
   */
  static async create(
    spec: FloorSpec,
    assets: ExteriorAssets,
    options: FloorOptions,
    host: CharacterModel | null = null,
  ): Promise<FloorRuntime> {
    const floor = new FloorRuntime(spec, assets, host);
    try {
      await floor.furnish(options);
    } catch (error) {
      floor.dispose();
      throw error;
    }
    return floor;
  }

  private async furnish({ locale, words, fonts, routeFilm }: FloorOptions): Promise<void> {
    const { spec } = this;
    const number = String(spec.level).padStart(2, "0");

    if (spec.mural) {
      const written = { width: spec.mural.text ?? spec.mural.width, height: spec.mural.height };
      const mural = wallText(
        muralTexture(written, number, words, fonts, spec.walls === "concrete"),
        written.width,
        written.height,
      );
      stand(mural, { x: ROOM.west, z: spec.mural.z, face: "+x" }, spec.y + spec.mural.centre, 0.02);
      this.keep(mural, () => disposeWallText(mural));
    }

    const pieces: readonly (Work | Clip)[] = isGallery(spec.id) ? worksOf(spec.id) : spec.id === "media" ? CLIPS : [];
    const pictures = await Promise.all(
      spec.exhibits.map((_, index) => {
        const url = pieces[index]?.image;
        return url ? loadPicture(url).catch(() => null) : null;
      }),
    );

    spec.exhibits.forEach((spot, index) => {
      const piece = pieces[index];
      if (!piece) return;
      const picture = pictures[index] ?? null;
      const material = new MeshBasicMaterial({
        map: picture,
        color: picture ? new Color(SCREEN_LEVEL, SCREEN_LEVEL, SCREEN_LEVEL) : DARK,
        toneMapped: false,
      });
      const screen = new Mesh(new PlaneGeometry(SCREEN.width, SCREEN.height), material);
      screen.name = `Screen:${piece.slug}`;
      stand(screen, spot, spec.y + SCREEN.centre, SCREEN.proud + STAND_OFF);
      this.keep(screen, () => {
        picture?.dispose();
        material.dispose();
        screen.geometry.dispose();
      });

      const ordinal = String(index + 1).padStart(2, "0");
      const texture =
        "tagline" in piece
          ? captionTexture(
              ordinal,
              piece.title,
              // What it is: a study says so, work for a client says so; anything else needs no tag.
              (spec.id === "sketches" ? words.concept : piece.client ? words.client : "").toUpperCase(),
              fonts,
            )
          : captionTexture(ordinal, piece.title[locale], (piece.tags[0]?.[locale] ?? "").toUpperCase(), fonts);
      const caption = wallText(texture, SCREEN.width, CAPTION.height);
      stand(caption, spot, spec.y + SCREEN.centre - SCREEN.height / 2 - CAPTION.drop, SCREEN.proud + STAND_OFF);
      this.keep(caption, () => disposeWallText(caption));
    });

    // The room's trees, in the planters the bake left for them: what is green in a room of stone.
    const spots = floorTreeSpots(spec);
    if (spots.length > 0) {
      const trees = new Trees(manifest.lightColor.light_cove as [number, number, number], spots);
      trees.mesh.name = `Trees:${spec.id}`;
      this.root.add(trees.mesh);
      this.owned.push(() => trees.dispose());
    }

    // A screen on the furniture (the monitor on the desk) shows work, not a white lamp. The
    // picture covers the whole face, a hair in front of the lamp the bake lit the desk with:
    // seen from the side, nothing of that lamp shows round it.
    for (const screen of spec.furniture.screens) {
      const picture = wallText(workTexture(), screen.x1 - screen.x0 - 0.01, screen.y1 - screen.y0 - 0.01);
      picture.name = `Work:${screen.id}`;
      stand(picture, { x: (screen.x0 + screen.x1) / 2, z: screen.z, face: screen.face }, spec.y + (screen.y0 + screen.y1) / 2, 0.008);
      this.keep(picture, () => disposeWallText(picture));
    }

    await this.outfit(locale, fonts);

    const spot = hostSpot(spec);
    if (spot && this.hostModel) {
      const keeper = new Host(this.hostModel, spot);
      this.root.add(keeper.root);
      this.keeper = keeper;
    }

    if (spec.bigScreen) {
      const idle = idleTexture(words, fonts);
      this.textures.push(idle);
      const wall = new MediaWall(spec.bigScreen.width, spec.bigScreen.height, idle, routeFilm);
      stand(wall.mesh, { x: ROOM.west, z: spec.bigScreen.z, face: "+x" }, spec.y + spec.bigScreen.centre, 0.18 + STAND_OFF);
      this.root.add(wall.mesh);
      this.wall = wall;
    }
  }

  /**
   * What the things that lead to Rick's networks show, and their marks. The room and its light
   * are the bake's; the pictures and the words are put on here: a still of a film on the screen
   * in the shelving, photographs of delivered work in the frames, a name on the plate.
   */
  private async outfit(locale: Locale, fonts: Fonts): Promise<void> {
    const { spec } = this;
    if (spec.social.length === 0) return;

    /** A picture standing on a pane, cropped to it; dark where the picture did not come. */
    const hang = async (pane: FloorPane, url: string | null, level: number, name: string, keepTop: boolean) => {
      const picture = url ? await loadPicture(url).catch(() => null) : null;
      const width = pane.x1 - pane.x0;
      const height = pane.y1 - pane.y0;
      if (picture) cropTo(picture, width / height, keepTop);
      // Seen from across the room, a few millimetres are nothing to the depth buffer: the picture
      // is drawn nearer than the lit rectangle behind it (whose own offset is -2), and what is
      // written over it (wallText: -4) nearer still.
      const material = new MeshBasicMaterial({
        map: picture,
        color: picture ? new Color(level, level, level) : DARK,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const mesh = new Mesh(new PlaneGeometry(width, height), material);
      mesh.name = name;
      stand(mesh, { x: (pane.x0 + pane.x1) / 2, z: pane.z, face: "+z" }, spec.y + (pane.y0 + pane.y1) / 2, PICTURE_OFF);
      this.keep(mesh, () => {
        picture?.dispose();
        material.dispose();
        mesh.geometry.dispose();
      });
    };

    const hung: Promise<void>[] = [];
    for (const thing of spec.social) {
      if (thing.network === "youtube") {
        const pane = thing.panes[0];
        if (!pane) continue;
        hung.push(hang(pane, SCREEN_STILL, SCREEN_LEVEL, "Still:youtube", false));
        const side = Math.min(pane.y1 - pane.y0, pane.x1 - pane.x0) * 0.42;
        const play = wallText(playTexture(), side, side);
        play.name = "Play:youtube";
        stand(play, { x: (pane.x0 + pane.x1) / 2, z: pane.z, face: "+z" }, spec.y + (pane.y0 + pane.y1) / 2, PICTURE_OFF * 2);
        this.keep(play, () => disposeWallText(play));
      } else if (thing.network === "instagram") {
        thing.panes.forEach((pane, index) => {
          hung.push(hang(pane, PHOTO_WALL_PICTURES[index] ?? null, PRINT_LEVEL, `Photo:${index + 1}`, true));
        });
      } else if (thing.network === "linkedin") {
        const pane = thing.panes[0];
        if (!pane) continue;
        const words = wallText(plaqueTexture(pane, SITE.studio, SITE.person, OFFICE.role[locale], fonts), pane.x1 - pane.x0, pane.y1 - pane.y0);
        words.name = "Plate:linkedin";
        stand(words, { x: (pane.x0 + pane.x1) / 2, z: pane.z, face: "+z" }, spec.y + (pane.y0 + pane.y1) / 2, PICTURE_OFF);
        this.keep(words, () => disposeWallText(words));
      }
    }
    await Promise.all(hung);

    const signs = new SocialMarks(spec.social, spec.y);
    this.root.add(signs.root);
    this.signs = signs;
  }

  /** The marks of this floor's social objects, or null. */
  get marks(): SocialMarks | null {
    return this.signs;
  }

  /** Whoever receives on this floor, or null. */
  get host(): Host | null {
    return this.keeper;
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
    this.pass.render(gl, scene, camera, this.stone, this.spec.y, true);
    this.materials.planar.matrix.value.copy(this.pass.matrix);
    this.materials.planar.mix.value = 1;
  }

  /** Plays a film on the big screen (the media floor), or stops it with null. */
  setFilm(slug: string | null): void {
    if (!this.wall) return;
    const clip = slug ? CLIPS.find((candidate) => candidate.slug === slug) : undefined;
    if (clip) this.wall.play(clip);
    else this.wall.stop();
  }

  /** Whether a film may be heard as well as seen. */
  setSound(on: boolean): void {
    this.wall?.setSilent(!on);
  }

  dispose(): void {
    this.wall?.dispose();
    this.wall = null;
    this.keeper?.dispose();
    this.keeper = null;
    this.hostModel?.dispose();
    this.signs?.dispose();
    this.signs = null;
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
