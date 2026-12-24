import { AdditiveBlending, BoxGeometry, Color, Group, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, SRGBColorSpace, WebGLRenderTarget, type Object3D, type Scene, type Texture, type WebGLRenderer } from "three";
import { CATEGORIES } from "@/data/categories";
import { clipBySlug, FILMS, walkBySlug, WALKS, type Clip, type Walk } from "@/data/portfolio";
import { filmClock, SETTLE, type BigScreen } from "@/game/world/floors/Cinema";
import { disposeWallText, heading, INK, paintedTexture, track, wallText, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import type { Shot } from "@/store/crew";
import { Archive, type ArchiveWords } from "./Archive";
import { SwivelChair } from "./Chair";
import { frameUv } from "./frames";
import { speakerLink, walkLink } from "./link";
import { Monitor, type MonitorWords } from "./Monitor";
import { categoryAt, CHAIRS, frameOf, MEDIA, progressOf, progressOn, SET_DOOR, SKILL_BOARD, STUDIO, timeOf } from "./plan";
import { SET_LENS, shotView } from "./views";
import { Stills } from "./Stills";
import { Strip } from "./Strip";
import { skillBoard, type SkillBoard, type SkillWords } from "./skill";

type Walked = Walk & { readonly clip: Clip };

export interface StudioWords {
  readonly monitor: MonitorWords;
  readonly archive: ArchiveWords;
  readonly skill: SkillWords;
}

/** What the visitor is doing, as the studio needs to know it each frame. */
export interface StudioVisit {
  /** Where their feet are, or null for nobody about. */
  readonly at: { readonly x: number; readonly z: number } | null;
  /** The film the strip carries. */
  readonly slug: string;
  /** They are going through it with their feet. */
  readonly exploring: boolean;
  /** Which way whoever sits in each chair looks, or null for an empty one. */
  readonly andre: number | null;
  readonly guest: number | null;
  readonly scene: SceneAsk;
}

/** What the conversation asks of the room (store/crew.ts). */
export interface SceneAsk {
  /** A film put forward: lit on the archive, its picture on the big screen. */
  readonly pick: string | null;
  /** The set's door lit, for whoever is being led to it. */
  readonly door: boolean;
  /** A scene is being directed: the camera's lamp is on. */
  readonly rolling: boolean;
  /** The picture of the set on the big screen, or null. */
  readonly shown: Shot | null;
  /** The steps of the board to light, or null for all alike. */
  readonly steps: readonly number[] | null;
}

export const NO_SCENE: SceneAsk = { pick: null, door: false, rolling: false, shown: null, steps: null };

/** What the set's camera has taken: the two framings of one instant, and what its own little screen shows meanwhile. */
type StillName = Shot | "finder";
/** The camera's own little screen, in pixels. */
const FINDER = { width: 336, height: 208 } as const;

/** The sheet of an excerpt and the still the big screen rests on. */
interface Reel {
  readonly sheet: Texture | null;
  readonly still: Texture | null;
  /** The sheet again, showing one frame at a time: what the big screen and the monitor share while it is gone through. */
  readonly frame: Texture | null;
}

/**
 * The media floor's studio: what is in it beyond its baked room and its big screen. It keeps one thing
 * true everywhere: the strip on the floor, the desk's monitor and the big screen are at the same moment
 * of the same film — whoever moved it there: the visitor's feet along the strip, the bar of the
 * interface, or the film itself, playing.
 */
export class Studio {
  readonly root = new Group();
  readonly textures: Texture[] = [];
  private readonly strip: Strip;
  private readonly monitor: Monitor;
  private readonly archive: Archive;
  private readonly chairs: { andre: SwivelChair; visitor: SwivelChair };
  private readonly finder: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private photograph: WebGLRenderTarget | null = null;
  private readonly stills = new Stills<StillName>();
  private readonly board: SkillBoard;
  /** The light round the set's door and on the floor before it; the lamp on the camera. */
  private readonly door: { frame: Mesh<BoxGeometry, MeshBasicMaterial>[]; pool: Mesh<PlaneGeometry, MeshBasicMaterial>; lit: number };
  private readonly lamp: Mesh<BoxGeometry, MeshBasicMaterial>;
  private readonly signal = new Color(INK.signal);
  private picked: string | null = null;
  private exhibited: Shot | null = null;
  private readonly owned: (() => void)[] = [];
  private readonly reels = new Map<string, Promise<Reel>>();
  private walk: Walked;
  private reel: Reel = { sheet: null, still: null, frame: null };
  /** The place it is at, how long it has been there, and the last the big screen was told of. */
  private progress = 0;
  private held = 0;
  private told = -1;
  /** Where the feet were when last read: the strip answers to steps, not to standing. */
  private feet: number | null = null;
  private wasPlaying = false;
  private gone = false;

  private constructor(
    private readonly screen: BigScreen,
    private readonly fonts: Fonts,
    locale: Locale,
    words: StudioWords,
    private readonly fetchPicture: (url: string) => Promise<Texture>,
    private readonly calm: boolean,
    atlas: Texture | null,
  ) {
    const level = MEDIA.y;
    this.root.name = "Studio";
    this.walk = walkBySlug(walkLink.slug) ?? WALKS[0]!;
    this.strip = new Strip(level, fonts);
    const display = MEDIA.furniture.screens.find((item) => item.id === "desk-editing-ultrawide")!;
    this.monitor = new Monitor(display, level, fonts, words.monitor, locale);
    const wall = FILMS.wall;
    this.archive = new Archive(level, CATEGORIES, words.archive, locale, fonts, fetchPicture, atlas && wall ? { picture: atlas, columns: wall.columns, rows: wall.rows, frames: wall.frames, films: wall.order.length } : null, this.walk.clip.section);
    this.chairs = { andre: new SwivelChair(CHAIRS.andre, MEDIA.furniture.chair, level), visitor: new SwivelChair(CHAIRS.visitor, MEDIA.furniture.chair, level) };
    this.root.add(this.strip.root, this.monitor.root, this.archive.root, this.chairs.andre.root, this.chairs.visitor.root);
    this.textures.push(this.monitor.texture);
    if (atlas) this.textures.push(atlas);

    // The house's name on the set's walnut, over the slats.
    const { set } = STUDIO;
    const sign = wallText(
      paintedTexture(720, 160, (ctx, w, h) => {
        const size = h * 0.72;
        const baseline = h * 0.76;
        ctx.font = heading(size, fonts);
        track(ctx, -2);
        const wide = size * 1.02 + ctx.measureText("MILWEB").width;
        const x = (w - wide) / 2;
        ctx.fillStyle = INK.signal;
        ctx.fillRect(x, baseline - size * 0.72, size * 0.7, size * 0.7);
        ctx.fillStyle = INK.paper;
        ctx.fillText("MILWEB", x + size * 1.02, baseline);
      }),
      1.44,
      0.32,
    );
    sign.name = "Studio:set-sign";
    sign.position.set(set.x0 + 0.05, level + 2.72, set.stool.z);
    sign.rotation.y = Math.PI / 2;
    this.root.add(sign);
    this.owned.push(() => disposeWallText(sign));

    const board = skillBoard(SKILL_BOARD, level, FILMS.skill, words.skill, locale, fonts);
    this.board = board;
    this.root.add(board.mesh);
    this.owned.push(() => disposeWallText(board.mesh));
    this.textures.push(sign.material.map!, board.mesh.material.map!);

    // The set's door: a line of light round its opening and a pool of it on the floor, for whoever is led there.
    const bar = (name: string, w: number, h: number, d: number, y: number, z: number) => {
      const mesh = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, toneMapped: false }));
      mesh.name = `Studio:door:${name}`;
      mesh.position.set(SET_DOOR.x + 0.055, level + y, z);
      mesh.visible = false;
      this.root.add(mesh);
      return mesh;
    };
    const wide = SET_DOOR.z1 - SET_DOOR.z0;
    const middle = (SET_DOOR.z0 + SET_DOOR.z1) / 2;
    const pool = new Mesh(
      new PlaneGeometry(2.6, wide * 1.7),
      new MeshBasicMaterial({
        map: paintedTexture(128, 128, (ctx, w, h) => {
          const glow = ctx.createRadialGradient(w * 0.12, h / 2, 0, w * 0.12, h / 2, w * 0.85);
          glow.addColorStop(0, "rgba(255,255,255,0.8)");
          glow.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, w, h);
        }),
        color: 0x000000,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    pool.name = "Studio:door:pool";
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(SET_DOOR.x + 1.36, level + 0.007, middle);
    pool.renderOrder = 2;
    pool.visible = false;
    this.root.add(pool);
    this.door = {
      frame: [bar("near", 0.03, SET_DOOR.height, 0.045, SET_DOOR.height / 2, SET_DOOR.z1), bar("far", 0.03, SET_DOOR.height, 0.045, SET_DOOR.height / 2, SET_DOOR.z0), bar("top", 0.03, 0.045, wide, SET_DOOR.height, middle)],
      pool,
      lit: 0,
    };
    this.owned.push(() => {
      for (const mesh of [...this.door.frame, pool]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      pool.material.map?.dispose();
    });
    // The camera's lamp: on only while a scene is being directed. It says that, and nothing of a recording.
    this.lamp = new Mesh(new BoxGeometry(0.05, 0.035, 0.05), new MeshBasicMaterial({ color: 0x120805, toneMapped: false }));
    this.lamp.name = "Studio:lamp";
    this.lamp.position.set(set.camera.x + 0.06, level + set.camera.y + 0.15, set.camera.z);
    this.root.add(this.lamp);
    this.owned.push(() => {
      this.lamp.geometry.dispose();
      this.lamp.material.dispose();
      this.stills.dispose();
    });

    // What the camera on its tripod sees, on its own little screen: photographed once, as the room comes up.
    this.finder = new Mesh(new PlaneGeometry(0.21, 0.13), new MeshBasicMaterial({ color: 0x000000, toneMapped: false }));
    this.finder.name = "Studio:finder";
    this.finder.position.set(set.camera.x + 0.139, level + set.camera.y - 0.015, set.camera.z - 0.015);
    this.finder.rotation.y = Math.PI / 2;
    this.root.add(this.finder);
    this.owned.push(() => {
      this.finder.geometry.dispose();
      this.finder.material.dispose();
      this.photograph?.dispose();
    });
  }

  /** Builds it, with the pictures it opens on: the first film's sheet and still, the first category's row. A picture that fails leaves its place dark. */
  static async create(screen: BigScreen, fonts: Fonts, locale: Locale, words: StudioWords, fetchPicture: (url: string) => Promise<Texture>, calm: boolean): Promise<Studio> {
    const atlas = FILMS.wall ? await fetchPicture(FILMS.wall.atlas).catch(() => null) : null;
    const studio = new Studio(screen, fonts, locale, words, fetchPicture, calm, atlas);
    walkLink.source = "rest";
    walkLink.progress = 0;
    walkLink.hand = null;
    const [reel] = await Promise.all([studio.fetchReel(studio.walk), studio.archive.open()]);
    studio.carry(studio.walk, reel);
    studio.textures.push(...studio.archive.textures, ...[reel.sheet, reel.still].filter((picture): picture is Texture => picture !== null));
    return studio;
  }

  /** An excerpt's two pictures, fetched once a visit. */
  private fetchReel(walk: Walked): Promise<Reel> {
    let coming = this.reels.get(walk.slug);
    if (!coming) {
      const get = (url: string) => this.fetchPicture(url).catch(() => null);
      coming = Promise.all([get(walk.sheet), get(walk.still)]).then(([sheet, still]) => {
        if (this.gone) {
          sheet?.dispose();
          still?.dispose();
          return { sheet: null, still: null, frame: null };
        }
        // Taken before either is on the GPU: the two read the same pixels there.
        const frame = sheet ? sheet.clone() : null;
        return { sheet, still, frame };
      });
      this.reels.set(walk.slug, coming);
    }
    return coming;
  }

  /** The film on the strip and on the desk, and at rest on the big screen. */
  private carry(walk: Walked, reel: Reel): void {
    this.walk = walk;
    this.reel = reel;
    this.strip.carry(walk, walk.clip.wide, reel.sheet);
    this.monitor.carry(walk, reel.sheet);
    this.screen.rest(walk.clip, reel.still);
    this.progress = 0;
    this.told = -1;
    walkLink.progress = 0;
    walkLink.time = walk.from;
    walkLink.source = "rest";
    this.strip.at(0);
  }

  /** The frame of the excerpt at a place along it, as one picture. */
  private frameAt(progress: number): Texture | null {
    const { frame } = this.reel;
    if (!frame) return null;
    const uv = frameUv(this.walk, frameOf(this.walk, progress));
    frame.repeat.set(uv.w, uv.h);
    frame.offset.set(uv.u, uv.v);
    return frame;
  }

  /** One frame. `room` is how lit the room is (it goes down while a film plays). */
  update(delta: number, visit: StudioVisit, room: number): void {
    // Another film asked for: it comes on when its pictures are here; until then the one there stays.
    if (visit.slug !== this.walk.slug && !this.screen.playing) {
      const next = walkBySlug(visit.slug);
      if (next) {
        void this.fetchReel(next).then((reel) => {
          if (!this.gone && walkLink.slug === next.slug && this.walk.slug !== next.slug && !this.screen.playing) this.carry(next, reel);
        });
      }
    }

    const playing = this.screen.playing !== null;
    const mine = this.screen.playing === this.walk.slug;
    if (playing) {
      // The film has the line now: the strip and the desk follow it, held at the excerpt's ends outside it.
      if (mine) this.go(progressOf(this.walk, filmClock.time), "player");
      walkLink.hand = null;
      this.feet = null;
    } else {
      // The player closed: the strip keeps the moment it was left at.
      if (this.wasPlaying) this.told = -1;
      if (walkLink.hand !== null) {
        this.go(walkLink.hand, "bar");
        walkLink.hand = null;
        this.feet = visit.at ? progressOn(visit.at) : null;
      } else if (visit.exploring && visit.at) {
        const here = progressOn(visit.at);
        if (this.feet === null || Math.abs(here - this.feet) > 1e-4) this.go(here, "feet");
        this.feet = here;
      } else this.feet = null;
      this.show(delta);
    }
    this.wasPlaying = playing;
    walkLink.settled = this.screen.settled;
    walkLink.archive = this.archive.category;

    const live = visit.exploring || mine;
    this.strip.update(delta, live, room, this.calm);
    this.monitor.update(this.screen.showing, room);
    const { pick } = visit.scene;
    this.archive.update(delta, pick ? (clipBySlug(pick)?.section ?? null) : visit.at ? categoryAt(visit.at) : null, room, this.calm, pick);
    this.stage(delta, visit.scene);
    if (visit.andre !== null) this.chairs.andre.turn(visit.andre);
    if (visit.guest !== null) this.chairs.visitor.turn(visit.guest);
  }

  /** What the conversation asks of the room: a film put forward, the set's door and its lamp, the picture of the set, the board. */
  private stage(delta: number, scene: SceneAsk): void {
    if (scene.pick !== this.picked) {
      this.picked = scene.pick;
      const clip = scene.pick ? clipBySlug(scene.pick) : undefined;
      if (!clip || clip.slug === this.walk.slug) this.atRest();
      else {
        // Its picture comes with its row of the archive; one that has been passed over meanwhile is not put up.
        void this.archive.load(clip.section).then(() => {
          if (!this.gone && this.picked === clip.slug && clip.slug !== this.walk.slug) this.screen.rest(clip, this.archive.poster(clip.slug));
        });
      }
    }
    if (scene.shown !== this.exhibited) {
      const picture = scene.shown ? this.stills.picture(scene.shown) : null;
      this.exhibited = picture ? scene.shown : null;
      this.screen.exhibit(picture);
      if (!picture) this.told = -1;
    }
    if (!scene.rolling && this.stills.count > 0) {
      // The scene is over: its pictures go, and the camera's little screen has the room's own again.
      this.screen.exhibit(null);
      this.exhibited = null;
      this.find(this.photograph?.texture ?? null, 1.6);
      this.stills.clear();
      this.told = -1;
    }
    speakerLink.stills = this.stills.count;
    this.board.light(scene.steps);
    const { door } = this;
    const lit = scene.door ? 1 : 0;
    if (door.lit !== lit) {
      door.lit = this.calm ? lit : MathUtils.damp(door.lit, lit, 4, delta);
      if (Math.abs(door.lit - lit) < 0.004) door.lit = lit;
      for (const mesh of door.frame) {
        mesh.visible = door.lit > 0;
        mesh.material.opacity = door.lit;
        mesh.material.color.copy(this.signal).multiplyScalar(1.5 * door.lit);
      }
      door.pool.visible = door.lit > 0;
      door.pool.material.color.copy(this.signal).multiplyScalar(0.5 * door.lit);
    }
    this.lamp.material.color.set(scene.rolling ? 0xff3a1a : 0x120805).multiplyScalar(scene.rolling ? 2 : 1);
  }

  /** The screen as the strip has it: at its film's still, or at the moment it was left at. */
  private atRest(): void {
    this.screen.rest(this.walk.clip, this.reel.still);
    this.told = -1;
  }

  /** The two framings of the set, of this very instant, for the big screen. @returns whether the device took them */
  takeScene(gl: WebGLRenderer, scene: Scene, crown: number): boolean {
    const took = this.stills.take(gl, scene, [{ name: "wide", view: shotView("wide", crown) }, { name: "close", view: shotView("close", crown) }], [this.screen.mesh, this.monitor.root]);
    if (!took) this.find(this.photograph?.texture ?? null, 1.6);
    return took;
  }

  /** What the camera's own little screen shows: the framing just chosen. */
  previewScene(gl: WebGLRenderer, scene: Scene, shot: Shot, crown: number): void {
    if (this.stills.take(gl, scene, [{ name: "finder", view: shotView(shot, crown), ...FINDER }], [this.screen.mesh, this.monitor.root])) this.find(this.stills.picture("finder"), 1);
  }

  private find(picture: Texture | null, level: number): void {
    const { material } = this.finder;
    material.map = picture;
    material.color.setScalar(picture ? level : 0);
    material.needsUpdate = true;
  }

  /** Everything goes to a place along the excerpt. */
  private go(progress: number, source: "feet" | "bar" | "player"): void {
    if (progress !== this.progress || walkLink.source === "rest") this.held = 0;
    this.progress = progress;
    walkLink.progress = progress;
    walkLink.time = source === "player" ? filmClock.time : timeOf(this.walk, progress);
    walkLink.source = source;
    this.strip.at(progress);
  }

  /** The big screen while nothing plays: the sheet's frame at once, and, once it has been still a moment, the film's own. */
  private show(delta: number): void {
    // A film put forward, or the picture of the set, has the screen: the strip keeps its place for after.
    if (walkLink.source === "rest" || this.exhibited || (this.picked && this.picked !== this.walk.slug)) return;
    this.held += delta;
    if (this.told !== this.progress) {
      this.told = this.progress;
      const frame = this.frameAt(this.progress);
      if (frame) this.screen.scrub(this.walk.clip, timeOf(this.walk, this.progress), frame);
    } else if (this.held > SETTLE && walkLink.source !== "player") this.screen.settle(this.walk.clip, timeOf(this.walk, this.progress));
  }

  /** The picture the big screen keeps when a film on it ends: the excerpt's frame there, for the film the strip carries; its still for any other. */
  leaving(slug: string | null): Texture | null {
    if (slug !== this.walk.slug) return null;
    return this.frameAt(this.progress);
  }

  /** Photographs the set from its own camera, once, for the camera's little screen. The room is up and lit; nobody is in it yet. */
  shoot(gl: WebGLRenderer, scene: Scene): void {
    if (this.photograph) return;
    const target = new WebGLRenderTarget(336, 208);
    target.texture.colorSpace = SRGBColorSpace;
    const camera = new PerspectiveCamera(SET_LENS.fov, 336 / 208, 0.1, 40);
    const { position, target: aim } = SET_LENS;
    camera.position.set(position[0], MEDIA.y + position[1], position[2]);
    camera.lookAt(aim[0], MEDIA.y + aim[1], aim[2]);
    camera.updateMatrixWorld();
    const before = gl.getRenderTarget();
    const lift = gl.outputColorSpace;
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.setRenderTarget(before);
    gl.outputColorSpace = lift;
    this.photograph = target;
    this.finder.material.map = target.texture;
    this.finder.material.color.setScalar(1.6);
    this.finder.material.needsUpdate = true;
  }

  /** What the mirror of the floor leaves out: the strip lies in it. */
  get unmirrored(): Object3D[] {
    return [...this.strip.unmirrored, this.door.pool];
  }

  dispose(): void {
    this.gone = true;
    this.strip.dispose();
    this.monitor.dispose();
    this.archive.dispose();
    this.chairs.andre.dispose();
    this.chairs.visitor.dispose();
    for (const coming of this.reels.values()) {
      void coming.then((reel) => {
        reel.sheet?.dispose();
        reel.still?.dispose();
        reel.frame?.dispose();
      });
    }
    this.reels.clear();
    for (const release of this.owned) release();
    this.root.clear();
  }
}
