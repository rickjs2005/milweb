import { CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Texture } from "three";
import { tintAt, type Clip, type Localized } from "@/data/portfolio";
import type { Channel } from "@/data/channels";
import { creatorCards, CREATOR, faceVector, SKILL_BOARD, type FloorFurniture, type FloorStation } from "@/game/world/places";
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
 * - the Creator Station's cards, one for each of Rick's channels: its name, its handle (or that
 *   it has none yet), its shape, and a few of the room's films in that shape;
 * - the Editing Technology station's board: the skill, as its repository describes it.
 */
export const STUDIO = {
  /** How many pixels a metre the cards and the board are painted at. */
  pixels: 200,
  /** The monitors' pictures, a little under full white. */
  level: 0.9,
  /** How many films each card shows. */
  thumbs: 3,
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

/** The words of the Creator Station's cards. */
export interface CreatorWords {
  /** Each channel's shape and kind, as the card says it: "16:9 · long videos". */
  readonly lines: Readonly<Record<Channel["id"], string>>;
  /** What a card says of a channel without an address. */
  readonly noAddress: string;
}

/**
 * The Creator Station's cards, one for each channel: its name, its handle, its shape, and the
 * first few of the room's films in that shape (their posters, `posters` by slug). How lit they
 * are follows the station's own light.
 */
export class CreatorCards {
  readonly root = new Group();
  readonly textures: CanvasTexture[] = [];
  private readonly materials: MeshBasicMaterial[] = [];
  private readonly geometries: PlaneGeometry[] = [];

  constructor(station: FloorStation, level: number, channels: readonly Channel[], posters: ReadonlyMap<string, Texture>, words: CreatorWords, fonts: Fonts) {
    this.root.name = "CreatorCards";
    const { width, height, centre } = CREATOR.card;
    const [nx, nz] = faceVector(station.face);
    for (const spot of creatorCards(station)) {
      const channel = channels.find((candidate) => candidate.id === spot.channel)!;
      const texture = cardTexture(channel, words, fonts);
      this.textures.push(texture);
      const card = wallText(texture, width, height);
      card.name = `Creator:${channel.id}`;
      place(card, spot.x, level + centre, spot.z + nz * 0.045, nx, nz);
      this.materials.push(card.material);
      this.geometries.push(card.geometry);
      // Its films: in a row across the card's middle, in the channel's shape.
      const films = channel.films.slice(0, STUDIO.thumbs).filter((film) => posters.has(film.slug));
      const thumb = channel.wide ? { w: 0.84, h: 0.4725 } : { w: 0.5, h: 0.889 };
      const gap = 0.1;
      const row = films.length * thumb.w + (films.length - 1) * gap;
      films.forEach((film, index) => {
        const geometry = new PlaneGeometry(thumb.w, thumb.h);
        const material = new MeshBasicMaterial({ map: posters.get(film.slug)!, color: new Color().setScalar(0.9), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
        const mesh = new Mesh(geometry, material);
        mesh.name = `Creator:${channel.id}:${film.slug}`;
        // Along the wall, left to right as one faces it (facing a wall that looks -z, the right hand is -x).
        const along = station.face === "-z" ? -1 : 1;
        const offset = -row / 2 + thumb.w / 2 + index * (thumb.w + gap);
        place(mesh, spot.x + along * offset, level + centre - 0.08, spot.z + nz * 0.05, nx, nz);
        this.root.add(mesh);
        this.materials.push(material);
        this.geometries.push(geometry);
      });
      this.root.add(card);
    }
  }

  dispose(): void {
    for (const material of this.materials) material.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const texture of this.textures) texture.dispose();
    this.root.clear();
  }
}

/** A channel's card: a dark field, a line of the one colour on its top, its name, its handle, its shape at its foot. */
function cardTexture(channel: Channel, words: CreatorWords, fonts: Fonts): CanvasTexture {
  const { width, height } = CREATOR.card;
  const px = (metres: number) => Math.round(metres * STUDIO.pixels);
  return paintedTexture(px(width), px(height), (ctx, w, h) => {
    ctx.fillStyle = "rgba(21,19,17,0.92)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = INK.signal;
    ctx.fillRect(0, 0, w, px(0.025));
    const margin = px(0.16);
    ctx.fillStyle = INK.paper;
    ctx.font = heading(px(0.26), fonts);
    track(ctx, -px(0.004));
    ctx.fillText(channel.name, margin, px(0.44));
    ctx.font = label(px(0.1), fonts);
    track(ctx, px(0.015));
    ctx.fillStyle = channel.handle ? INK.signal : INK.smoke;
    ctx.fillText((channel.handle ?? words.noAddress).toUpperCase(), margin, px(0.62));
    ctx.fillStyle = INK.ash;
    ctx.fillText(words.lines[channel.id].toUpperCase(), margin, h - px(0.16));
  });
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
