import { AdditiveBlending, CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Texture } from "three";
import { tintAt, type Clip, type Localized } from "@/data/portfolio";
import type { Category } from "@/data/categories";
import { categoryPanels, CATEGORY_WALL, faceVector, SKILL_BOARD, type CategoryId, type FloorFurniture, type FloorStation } from "@/game/world/places";
import { body, fit, heading, INK, label, paintedTexture, repaint, track, wallText, wrap, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import { loudness, shotsOf } from "./Cinema";

/**
 * The Media Studio (Rick's brief of 3 Dec 2026, night): the media floor as a studio where video is
 * made, not a cinema. This file is what happens in it beyond the cinema's own screen and boards
 * (Cinema.ts) and the stations' light (Research.ts):
 *
 * - the editing desk in front of the main screen, its three monitors at work — the preview
 *   (whatever the main screen shows), the timeline of that film as its file measured it (its
 *   colour as it goes, its hard cuts, its sound, a playhead), and its sound (its loudness round
 *   the playhead, two meters). At rest the main screen goes through the Content Wall's posters,
 *   and the timeline runs through each poster's film while it is up: the timeline goes by while
 *   the preview changes scenes;
 * - the Central Audiovisual's panels (15 Dec 2026, in place of the Creator Station's cards, one
 *   for each of Rick's channels): a panel for each category of film, lit for whoever stands at it;
 * - the Editing Technology station's board: the skill, as its repository describes it.
 */
export const STUDIO = {
  /** How many pixels a metre the cards and the board are painted at. */
  pixels: 200,
  /** The monitors' pictures, a little under full white. */
  level: 0.9,
} as const;

/** Sets a flat thing upright at (x, y, z), facing (nx, nz), still from then on. */
function place(mesh: Mesh, x: number, y: number, z: number, nx: number, nz: number): void {
  mesh.position.set(x, y, z);
  mesh.rotation.y = Math.atan2(nx, nz);
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
}

/** What the editing desk follows: the film on the main screen (or whose poster is up), how far into it, and what the screen shows. */
export interface OnScreen {
  readonly clip: Clip | null;
  /** Seconds into it. */
  readonly time: number;
  /** The main screen's picture (a poster, or the film's frames). */
  readonly picture: Texture | null;
}

/**
 * The editing desk's three monitors, facing the editor and the room: left the preview, in the
 * middle the timeline, right the sound. Painted when the film changes; what moves is a playhead
 * and two meters, and the preview's picture, which is the main screen's own.
 */
export class EditBay {
  readonly root = new Group();
  readonly textures: CanvasTexture[] = [];
  private readonly preview: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly previewSize: { width: number; height: number };
  private readonly timeline: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly sound: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly playhead: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly meters: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  private readonly track: { start: number; length: number };
  private shown: Clip | null | undefined = undefined;
  private picture: Texture | null = null;

  constructor(
    monitors: FloorFurniture["screens"],
    level: number,
    private readonly fonts: Fonts,
    private readonly words: { readonly timeline: string; readonly silent: string; readonly cuts: (count: number) => string },
    private readonly locale: Locale,
  ) {
    this.root.name = "EditBay";
    // Left, middle and right as the editor sees them (facing -x, the left hand is +z). They look
    // along x: each is as wide as its box is long in z.
    const sorted = [...monitors].sort((a, b) => b.z0 - a.z0);
    const [left, middle, right] = sorted.map((screen) => ({ screen, width: screen.z1 - screen.z0 - 0.02, height: screen.y1 - screen.y0 - 0.02 }));
    const at = (monitor: { screen: FloorFurniture["screens"][number] }, mesh: Mesh, out = 0.008) => {
      const { screen } = monitor;
      const [nx, nz] = faceVector(screen.face);
      const plane = nx > 0 ? screen.x1 : screen.x0;
      place(mesh, plane + nx * out, level + (screen.y0 + screen.y1) / 2, (screen.z0 + screen.z1) / 2 + nz * out, nx, nz);
    };
    // The preview: a black field and, on it, the main screen's picture in its own shape.
    const back = new Mesh(new PlaneGeometry(left!.width, left!.height), new MeshBasicMaterial({ color: 0x0b0a0a, toneMapped: false }));
    at(left!, back, 0.006);
    this.previewSize = { width: left!.width, height: left!.height };
    this.preview = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: new Color().setScalar(STUDIO.level), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.preview.name = "EditBay:preview";
    at(left!, this.preview, 0.01);
    this.preview.matrixAutoUpdate = true;
    // The timeline and the sound: painted pictures, the size of their monitors.
    const pictureOf = (width: number, height: number) => paintedTexture(Math.round(width * 600), Math.round(height * 600), () => {});
    const timelineTexture = pictureOf(middle!.width, middle!.height);
    const soundTexture = pictureOf(right!.width, right!.height);
    this.textures.push(timelineTexture, soundTexture);
    this.timeline = new Mesh(new PlaneGeometry(middle!.width, middle!.height), new MeshBasicMaterial({ map: timelineTexture, color: new Color().setScalar(STUDIO.level), toneMapped: false }));
    this.timeline.name = "EditBay:timeline";
    at(middle!, this.timeline);
    this.sound = new Mesh(new PlaneGeometry(right!.width, right!.height), new MeshBasicMaterial({ map: soundTexture, color: new Color().setScalar(STUDIO.level), toneMapped: false }));
    this.sound.name = "EditBay:sound";
    at(right!, this.sound);
    // The playhead, on the timeline's tracks; the meters, on the sound's.
    const ink = (colour: string) => new MeshBasicMaterial({ color: new Color(colour), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    this.track = { start: -middle!.width / 2 + middle!.width * 0.1, length: middle!.width * 0.86 };
    this.playhead = new Mesh(new PlaneGeometry(0.008, middle!.height * 0.62), ink(INK.signal));
    this.playhead.position.set(this.track.start, -middle!.height * 0.08, 0.002);
    this.timeline.add(this.playhead);
    for (const side of [-1, 1]) {
      const geometry = new PlaneGeometry(right!.width * 0.07, 1);
      geometry.translate(0, 0.5, 0);
      const meter = new Mesh(geometry, ink(INK.signal));
      meter.position.set(right!.width * 0.33 + side * right!.width * 0.05, -right!.height * 0.36, 0.002);
      meter.scale.y = 0.001;
      this.sound.add(meter);
      this.meters.push(meter);
    }
    this.root.add(back, this.preview, this.timeline, this.sound);
  }

  /** One frame: what the main screen shows now. */
  update(now: OnScreen): void {
    if (now.clip !== this.shown) {
      this.shown = now.clip;
      this.paint(now.clip);
    }
    // The preview: the main screen's own picture, in its shape, as large as fits.
    if (now.picture !== this.picture) {
      this.picture = now.picture;
      this.preview.material.map = now.picture;
      this.preview.material.needsUpdate = true;
      this.preview.visible = now.picture !== null;
    }
    const wide = now.clip?.wide ?? false;
    const { width, height } = this.previewSize;
    const shape = wide ? 16 / 9 : 9 / 16;
    const fitted = width / height > shape ? { w: height * shape, h: height } : { w: width, h: width / shape };
    this.preview.scale.set(fitted.w, fitted.h, 1);
    const duration = now.clip?.duration ?? 0;
    const along = duration > 0 ? Math.min(1, Math.max(0, now.time / duration)) : 0;
    this.playhead.position.x = this.track.start + this.track.length * along;
    // The meters: the film's loudness at this moment, the two a hair apart.
    const wave = now.clip?.wave ?? "";
    const column = Math.floor(along * wave.length);
    const level = loudness(wave, Math.min(wave.length - 1, column));
    const next = loudness(wave, Math.min(wave.length - 1, column + 1));
    const tall = this.sound.geometry.parameters.height * 0.62;
    this.meters[0]!.scale.y = Math.max(0.001, level * tall);
    this.meters[1]!.scale.y = Math.max(0.001, (level * 0.6 + next * 0.4) * tall);
  }

  /** The timeline and the sound of `clip`, painted once: nothing at all for no film. */
  private paint(clip: Clip | null): void {
    const { fonts, words } = this;
    repaint(this.timeline.material.map as CanvasTexture, (ctx, width, height) => {
      ctx.fillStyle = "#0d0c0b";
      ctx.fillRect(0, 0, width, height);
      if (!clip) return;
      const margin = width * 0.04;
      ctx.fillStyle = INK.signal;
      ctx.font = label(Math.round(height * 0.075), fonts);
      track(ctx, Math.round(height * 0.012));
      ctx.fillText(`${words.timeline.toUpperCase()} · ${words.cuts(clip.cuts.length).toUpperCase()}`, margin, height * 0.14);
      ctx.fillStyle = INK.paper;
      ctx.font = body(Math.round(height * 0.075), fonts, 600);
      track(ctx, 0);
      ctx.fillText(wrap(ctx, clip.title[this.locale], width - 2 * margin, 1)[0] ?? "", margin, height * 0.27);
      // The tracks, in the same place the playhead runs over: V1 the picture, A1 the sound.
      const start = width * 0.1;
      const length = width * 0.86;
      const duration = clip.duration ?? 0;
      ctx.fillStyle = INK.smoke;
      ctx.font = label(Math.round(height * 0.065), fonts);
      ctx.fillText("V1", margin * 0.6, height * 0.5);
      ctx.fillText("A1", margin * 0.6, height * 0.8);
      const v = { top: height * 0.38, tall: height * 0.2 };
      const a = { top: height * 0.66, tall: height * 0.22 };
      if (duration > 0) {
        for (let x = 0; x < length; x += 1) {
          const colour = tintAt(clip, ((x + 0.5) / length) * duration) ?? [0.3, 0.3, 0.3];
          const peak = Math.max(...colour, 0.02);
          const gain = Math.min(4, 0.62 / peak);
          const [r, g, b] = colour.map((channel) => Math.round(Math.min(1, channel * gain) * 255));
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(start + x, v.top, 1, v.tall);
        }
        ctx.fillStyle = INK.ink;
        for (const [, to] of shotsOf(clip.cuts, duration).slice(0, -1)) ctx.fillRect(start + (to / duration) * length - 1, v.top, 2, v.tall);
      }
      const middle = a.top + a.tall / 2;
      if (!clip.sound || clip.wave.length === 0) {
        ctx.fillStyle = "rgba(236,231,222,0.3)";
        ctx.fillRect(start, middle - 1, length, 2);
      } else {
        const step = length / clip.wave.length;
        ctx.fillStyle = "rgba(236,231,222,0.78)";
        for (let column = 0; column < clip.wave.length; column += 1) {
          const reach = Math.max(1, loudness(clip.wave, column) * (a.tall / 2));
          ctx.fillRect(start + column * step, middle - reach, Math.max(1, step - 1), reach * 2);
        }
      }
    });
    repaint(this.sound.material.map as CanvasTexture, (ctx, width, height) => {
      ctx.fillStyle = "#0d0c0b";
      ctx.fillRect(0, 0, width, height);
      if (!clip) return;
      const margin = width * 0.05;
      ctx.fillStyle = INK.signal;
      ctx.font = label(Math.round(height * 0.075), fonts);
      track(ctx, Math.round(height * 0.012));
      ctx.fillText(clip.sound ? "AUDIO" : words.silent.toUpperCase(), margin, height * 0.14);
      // The scale the meters stand against: a tick every 6 dB, from the top.
      ctx.fillStyle = INK.smoke;
      const x = width * 0.83 - width * 0.12;
      for (let tick = 0; tick <= 8; tick += 1) {
        const y = height * 0.86 - (tick / 8) * height * 0.62;
        ctx.fillRect(x, y, width * 0.02, 2);
      }
      // The whole film's loudness, small, as the sound tool shows it under its meters.
      if (clip.sound && clip.wave.length > 0) {
        const left = margin;
        const span = width * 0.6;
        const middle = height * 0.55;
        ctx.fillStyle = "rgba(236,231,222,0.6)";
        const step = span / clip.wave.length;
        for (let column = 0; column < clip.wave.length; column += 1) {
          const reach = Math.max(1, loudness(clip.wave, column) * height * 0.26);
          ctx.fillRect(left + column * step, middle - reach, Math.max(1, step - 0.5), reach * 2);
        }
      }
    });
  }

  dispose(): void {
    for (const mesh of [this.preview, this.timeline, this.sound, this.playhead, ...this.meters]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const texture of this.textures) texture.dispose();
    this.root.clear();
  }
}

/** The words of the Central Audiovisual's panels. */
export interface CategoryWords {
  /** Each category's name, as its panel heads it. */
  readonly names: Readonly<Record<CategoryId, string>>;
  /** What each category is for, in a line under its name. */
  readonly lines: Readonly<Record<CategoryId, string>>;
  /** "18 vídeos". */
  readonly count: (films: number) => string;
}

/**
 * Where a film of a panel's mosaic lies: its middle from the middle of the mosaic (metres, x to
 * the right and y up as one faces the wall), its size, and how far it is turned (radians,
 * anticlockwise). A poster is cropped to its spot's shape, never stretched.
 */
interface Spot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly turn?: number;
}

/**
 * Each category's own way of laying its films out, one colour for all five: the edits fanned out
 * like cards in a hand; the presentations one wide screen over four upright; the commercials one
 * large and four small, as a campaign's pieces; the content in three phones; the making-of as
 * frames on a strip of film.
 */
const MOSAICS: Readonly<Record<CategoryId, readonly Spot[]>> = {
  edits: [
    { x: -0.43, y: -0.04, w: 0.42, h: 0.75, turn: 0.15 },
    { x: 0.43, y: -0.04, w: 0.42, h: 0.75, turn: -0.15 },
    { x: 0, y: 0.04, w: 0.44, h: 0.78 },
  ],
  apresentacoes: [
    { x: 0, y: 0.19, w: 1.36, h: 0.62 },
    { x: -0.5, y: -0.31, w: 0.2, h: 0.35 },
    { x: -0.17, y: -0.31, w: 0.2, h: 0.35 },
    { x: 0.17, y: -0.31, w: 0.2, h: 0.35 },
    { x: 0.5, y: -0.31, w: 0.2, h: 0.35 },
  ],
  comercial: [
    { x: -0.36, y: 0, w: 0.54, h: 0.96 },
    { x: 0.13, y: 0.24, w: 0.26, h: 0.46 },
    { x: 0.45, y: 0.24, w: 0.26, h: 0.46 },
    { x: 0.13, y: -0.24, w: 0.26, h: 0.46 },
    { x: 0.45, y: -0.24, w: 0.26, h: 0.46 },
  ],
  social: [
    { x: -0.48, y: -0.02, w: 0.38, h: 0.68 },
    { x: 0, y: 0.04, w: 0.38, h: 0.68 },
    { x: 0.48, y: -0.02, w: 0.38, h: 0.68 },
  ],
  bastidores: [
    { x: -0.57, y: 0, w: 0.33, h: 0.56 },
    { x: -0.19, y: 0, w: 0.33, h: 0.56 },
    { x: 0.19, y: 0, w: 0.33, h: 0.56 },
    { x: 0.57, y: 0, w: 0.33, h: 0.56 },
  ],
};

/** A panel's parts, from its top (metres): its name and line over the mosaic, the mosaic's middle and height, its count at the foot. */
const PANEL = {
  margin: 0.13,
  number: { baseline: 0.38, size: 0.3 },
  name: { baseline: 0.62, size: 0.15, leading: 0.17 },
  line: { baseline: 0.95, size: 0.058, leading: 0.085 },
  mosaic: { middle: 1.62, height: 1.0 },
  foot: { baseline: 2.27, size: 0.062 },
  /** How bright its picture is at rest, and with the visitor at it. */
  rest: 0.8,
  /** How fast its light follows the visitor (per second, as the stations'). */
  ease: 5,
  /** How far its glow reaches past its edges. */
  glow: 0.22,
} as const;

/** A copy of a poster cropped to a spot's shape: the middle of the picture, as much of it as fits. */
function cropped(poster: Texture, width: number, height: number): Texture {
  const texture = poster.clone();
  const image = poster.image as { width?: number; height?: number } | undefined;
  const aspect = image?.width && image.height ? image.width / image.height : width / height;
  const wanted = width / height;
  if (aspect > wanted) {
    texture.repeat.set(wanted / aspect, 1);
    texture.offset.set((1 - wanted / aspect) / 2, 0);
  } else {
    texture.repeat.set(1, aspect / wanted);
    texture.offset.set(0, (1 - aspect / wanted) / 2);
  }
  texture.needsUpdate = true;
  return texture;
}

/**
 * The Central Audiovisual: on its station's wall a panel for each category of film — its number,
 * its name, what it is for, a few of its films laid out its own way, how many there are and how
 * long they run. The panel the visitor stands at lights up (its glow, and its pictures brighter);
 * opening it is the gallery's (StudioPanels.tsx).
 */
export class CategoryPanels {
  readonly root = new Group();
  readonly textures: Texture[] = [];
  private readonly materials: MeshBasicMaterial[] = [];
  private readonly geometries: PlaneGeometry[] = [];
  private readonly lit: { stand: { x: number; z: number }; weight: number; glow: MeshBasicMaterial; pictures: MeshBasicMaterial[] }[] = [];

  constructor(station: FloorStation, level: number, categories: readonly Category[], posters: ReadonlyMap<string, Texture>, words: CategoryWords, fonts: Fonts) {
    this.root.name = "CategoryPanels";
    const { width, height, centre } = CATEGORY_WALL.panel;
    const [nx, nz] = faceVector(station.face);
    // Along the wall, left to right as one faces it (facing a wall that looks -z, the right hand is -x).
    const along = station.face === "-z" ? -1 : 1;
    const glowTexture = glowPicture(width, height);
    this.textures.push(glowTexture);
    for (const spot of categoryPanels(station)) {
      const category = categories.find((candidate) => candidate.id === spot.category)!;
      const texture = panelTexture(category, words, fonts);
      this.textures.push(texture);
      const panel = wallText(texture, width, height);
      panel.name = `Category:${category.id}`;
      panel.material.color.setScalar(PANEL.rest);
      place(panel, spot.x, level + centre, spot.z + nz * 0.045, nx, nz);
      this.materials.push(panel.material);
      this.geometries.push(panel.geometry);
      // Its glow, behind it, out past its edges: nothing at rest.
      const glowGeometry = new PlaneGeometry(width + 2 * PANEL.glow, height + 2 * PANEL.glow);
      const glow = new MeshBasicMaterial({ map: glowTexture, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: AdditiveBlending });
      const halo = new Mesh(glowGeometry, glow);
      halo.name = `Category:${category.id}:glow`;
      place(halo, spot.x, level + centre, spot.z + nz * 0.035, nx, nz);
      this.root.add(halo);
      this.materials.push(glow);
      this.geometries.push(glowGeometry);
      // Its films, laid out its own way across the middle of the mosaic.
      const pictures: MeshBasicMaterial[] = [panel.material];
      const mosaicY = level + centre + height / 2 - PANEL.mosaic.middle;
      const shown = category.wall.filter((film) => posters.has(film.slug));
      MOSAICS[category.id].forEach((place_, index) => {
        const film = shown[index];
        if (!film) return;
        const map = cropped(posters.get(film.slug)!, place_.w, place_.h);
        this.textures.push(map);
        const geometry = new PlaneGeometry(place_.w, place_.h);
        const material = new MeshBasicMaterial({ map, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6 - index, polygonOffsetUnits: -6 - index });
        material.color.setScalar(PANEL.rest);
        const mesh = new Mesh(geometry, material);
        mesh.name = `Category:${category.id}:${film.slug}`;
        place(mesh, spot.x + along * place_.x, mosaicY + place_.y, spot.z + nz * (0.05 + index * 0.002), nx, nz);
        // Facing the visitor, its own x runs to their right: a turn about its own z is anticlockwise as they see it.
        if (place_.turn) {
          mesh.rotateZ(place_.turn);
          mesh.updateMatrix();
        }
        this.root.add(mesh);
        this.materials.push(material);
        this.geometries.push(geometry);
        pictures.push(material);
      });
      this.root.add(panel);
      this.lit.push({ stand: { x: spot.x, z: spot.z + nz * CATEGORY_WALL.stand.out }, weight: 0, glow, pictures });
    }
  }

  /** The panel the visitor stands at (the nearest within reach, as the prompt picks it) lights up; the others go back to rest. */
  update(delta: number, visitor: { x: number; z: number } | null): void {
    let nearest = -1;
    let best = Infinity;
    if (visitor) {
      this.lit.forEach((item, index) => {
        const distance = Math.hypot(visitor.x - item.stand.x, visitor.z - item.stand.z);
        if (distance <= CATEGORY_WALL.stand.reach && distance < best) {
          best = distance;
          nearest = index;
        }
      });
    }
    const step = 1 - Math.exp(-PANEL.ease * delta);
    this.lit.forEach((item, index) => {
      const wanted = index === nearest ? 1 : 0;
      if (item.weight === wanted) return;
      item.weight += (wanted - item.weight) * step;
      if (Math.abs(wanted - item.weight) < 0.002) item.weight = wanted;
      item.glow.opacity = item.weight * 0.9;
      const bright = PANEL.rest + (1 - PANEL.rest) * item.weight;
      for (const picture of item.pictures) picture.color.setScalar(bright);
    });
  }

  /** How lit each panel is, left to right as one faces the wall (0 at rest, 1 with the visitor at it). */
  get weights(): number[] {
    return this.lit.map((item) => item.weight);
  }

  dispose(): void {
    for (const material of this.materials) material.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const texture of this.textures) texture.dispose();
    this.root.clear();
  }
}

/**
 * A panel's glow: the one colour, soft round a rectangle the panel's size, clear in its middle
 * (the panel covers it), reaching `margin` past its edges. The Projects floor's featured station
 * glows the same way.
 */
export function glowPicture(width: number, height: number, margin: number = PANEL.glow): CanvasTexture {
  const px = (metres: number) => Math.round(metres * 80);
  return paintedTexture(px(width + 2 * margin), px(height + 2 * margin), (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.shadowColor = INK.signal;
    ctx.shadowBlur = px(margin * 0.7);
    ctx.strokeStyle = INK.signal;
    ctx.lineWidth = px(0.03);
    ctx.strokeRect(px(margin), px(margin), px(width), px(height));
  });
}

/** A category's panel: a dark field, a line of the one colour on its top, its number, name and line, what lies under its films, and its count at its foot. */
function panelTexture(category: Category, words: CategoryWords, fonts: Fonts): CanvasTexture {
  const { width, height } = CATEGORY_WALL.panel;
  const px = (metres: number) => Math.round(metres * STUDIO.pixels);
  return paintedTexture(px(width), px(height), (ctx, w, h) => {
    ctx.fillStyle = "rgba(21,19,17,0.94)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = INK.signal;
    ctx.fillRect(0, 0, w, px(0.022));
    const margin = px(PANEL.margin);
    const room = w - 2 * margin;
    ctx.fillStyle = INK.signal;
    ctx.font = heading(px(PANEL.number.size), fonts);
    track(ctx, -px(0.006));
    ctx.fillText(category.number, margin, px(PANEL.number.baseline));
    // Its name, on two lines where it needs them.
    ctx.fillStyle = INK.paper;
    ctx.font = heading(px(PANEL.name.size), fonts);
    track(ctx, -px(0.002));
    wrap(ctx, words.names[category.id], room, 2).forEach((line, index) => ctx.fillText(line, margin, px(PANEL.name.baseline + index * PANEL.name.leading)));
    // What it is for, under the name: closer to it when the name took one line.
    const nameLines = wrap(ctx, words.names[category.id], room, 2).length;
    const lineAt = PANEL.line.baseline - (nameLines > 1 ? 0 : PANEL.name.leading * 0.6);
    ctx.fillStyle = INK.ash;
    ctx.font = label(px(PANEL.line.size), fonts);
    track(ctx, px(0.008));
    wrap(ctx, words.lines[category.id].toUpperCase(), room, 2).forEach((line, index) => ctx.fillText(line, margin, px(lineAt + index * PANEL.line.leading)));
    // What lies under the films: the phones' bodies, the strip of film.
    const middle = px(PANEL.mosaic.middle);
    const cx = w / 2;
    if (category.id === "social") {
      ctx.fillStyle = "#2b2724";
      for (const spot of MOSAICS.social) {
        const bw = px(spot.w + 0.05);
        const bh = px(spot.h + 0.09);
        roundRect(ctx, cx + px(spot.x) - bw / 2, middle - px(spot.y) - bh / 2, bw, bh, px(0.05));
      }
    }
    if (category.id === "bastidores") {
      const band = px(0.82);
      ctx.fillStyle = "#0a0908";
      ctx.fillRect(0, middle - band / 2, w, band);
      ctx.fillStyle = "#2c2824";
      const hole = { w: px(0.06), h: px(0.045) };
      for (let x = px(0.04); x < w - hole.w; x += px(0.12)) {
        ctx.fillRect(x, middle - band / 2 + px(0.04), hole.w, hole.h);
        ctx.fillRect(x, middle + band / 2 - px(0.04) - hole.h, hole.w, hole.h);
      }
    }
    if (category.id === "comercial") {
      // A bar of the one colour under the large piece, as a campaign's call to act.
      const hero = MOSAICS.comercial[0]!;
      ctx.fillStyle = INK.signal;
      ctx.fillRect(cx + px(hero.x - hero.w / 2), middle - px(hero.y) + px(hero.h / 2) + px(0.03), px(hero.w), px(0.025));
    }
    // Its count and how long its films run, at its foot.
    ctx.fillStyle = INK.smoke;
    ctx.font = label(px(PANEL.foot.size), fonts);
    track(ctx, px(0.01));
    ctx.fillText(words.count(category.films.length).toUpperCase(), margin, px(PANEL.foot.baseline));
    ctx.textAlign = "right";
    ctx.fillText(`${category.minutes} MIN`, w - margin, px(PANEL.foot.baseline));
    ctx.textAlign = "left";
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
  ctx.fill();
}

/** The words of the skill's board. */
export interface SkillWords {
  readonly flow: string;
  readonly tools: string;
}

/** The skill, as its repository describes it: what the Editing Technology station's board says. */
export interface SkillInfo {
  readonly name: string;
  readonly url: string;
  readonly version: string;
  readonly licence: string;
  readonly kind: Localized;
  readonly flow: readonly Localized[];
  readonly tools: readonly string[];
}

/**
 * The Editing Technology station's board: the skill's name, its version and licence, what kind
 * of thing it is, the order it works in (a row of steps), the tools it runs or guides, and where
 * it is. What it does in full is in its panel, opened from the station.
 */
export function skillBoard(station: FloorStation, level: number, skill: SkillInfo, words: SkillWords, locale: Locale, fonts: Fonts): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const width = station.x1 - station.x0 - 2 * SKILL_BOARD.inset;
  const height = SKILL_BOARD.height;
  const px = (metres: number) => Math.round(metres * STUDIO.pixels);
  const texture = paintedTexture(px(width), px(height), (ctx, w, h) => {
    ctx.fillStyle = "rgba(21,19,17,0.92)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = INK.signal;
    ctx.fillRect(0, 0, w, px(0.025));
    const margin = px(0.2);
    const column = w * 0.44;
    // Left: its name, version and licence, what it is, and where it is.
    ctx.fillStyle = INK.paper;
    const size = fit(ctx, skill.name.toUpperCase(), column - margin, px(0.3), px(0.18), (pixels) => heading(pixels, fonts));
    track(ctx, -px(0.004));
    ctx.fillText(skill.name.toUpperCase(), margin, px(0.25) + size);
    ctx.fillStyle = INK.signal;
    ctx.font = label(px(0.1), fonts);
    track(ctx, px(0.015));
    ctx.fillText(`v${skill.version} · ${skill.licence}`, margin, px(0.25) + size + px(0.22));
    ctx.fillStyle = INK.ash;
    ctx.font = body(px(0.1), fonts);
    track(ctx, 0);
    let y = px(0.25) + size + px(0.48);
    for (const line of wrap(ctx, skill.kind[locale], column - margin, 4)) {
      ctx.fillText(line, margin, y);
      y += px(0.15);
    }
    ctx.fillStyle = INK.signal;
    ctx.font = label(px(0.095), fonts);
    track(ctx, px(0.01));
    ctx.fillText(skill.url.replace(/^https:\/\//, ""), margin, h - px(0.18));
    // Right: the order it works in, step by step, and the tools.
    const x0 = column + px(0.1);
    ctx.fillStyle = INK.smoke;
    ctx.font = label(px(0.09), fonts);
    track(ctx, px(0.02));
    ctx.fillText(words.flow.toUpperCase(), x0, px(0.34));
    const perRow = 4;
    const cell = { w: (w - x0 - margin) / perRow, h: px(0.42) };
    skill.flow.forEach((step, index) => {
      const row = Math.floor(index / perRow);
      const col = index % perRow;
      const cx = x0 + col * cell.w;
      const cy = px(0.48) + row * (cell.h + px(0.12));
      ctx.strokeStyle = index === 0 || index === skill.flow.length - 1 ? INK.signal : "#3a3631";
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, cy, cell.w - px(0.14), cell.h);
      ctx.fillStyle = INK.signal;
      ctx.font = label(px(0.075), fonts);
      ctx.fillText(String(index + 1).padStart(2, "0"), cx + px(0.06), cy + px(0.13));
      ctx.fillStyle = INK.paper;
      ctx.font = body(px(0.1), fonts, 600);
      track(ctx, 0);
      ctx.fillText(step[locale], cx + px(0.06), cy + px(0.32));
      track(ctx, px(0.02));
      // An arrow to the next step, on the same row.
      if (col < perRow - 1 && index < skill.flow.length - 1) {
        ctx.fillStyle = INK.smoke;
        ctx.fillRect(cx + cell.w - px(0.13), cy + cell.h / 2 - 1, px(0.12), 2);
      }
    });
    ctx.fillStyle = INK.smoke;
    ctx.font = label(px(0.09), fonts);
    ctx.fillText(words.tools.toUpperCase(), x0, h - px(0.42));
    ctx.fillStyle = INK.paper;
    ctx.font = label(px(0.1), fonts);
    track(ctx, px(0.01));
    ctx.fillText(skill.tools.join(" · "), x0, h - px(0.22));
  });
  const board = wallText(texture, width, height);
  board.name = "SkillBoard";
  const [nx, nz] = faceVector(station.face);
  place(board, (station.x0 + station.x1) / 2, level + SKILL_BOARD.centre, station.z + nz * 0.045, nx, nz);
  return board;
}
