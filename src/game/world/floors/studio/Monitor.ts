import { Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type BufferGeometry, type CanvasTexture, type Texture } from "three";
import { tintAt, WALKS, type Clip, type Walk } from "@/data/portfolio";
import { fitted, loudness, runtime, timecode } from "@/game/world/floors/Cinema";
import type { FloorFurniture } from "@/game/world/places";
import { body, heading, INK, label, paintedTexture, repaint, track, wrap, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import { flat, frameUv, quads, type Quad } from "./frames";
import { progressOf } from "./plan";

/** The words of the desk's monitor. */
export interface MonitorWords {
  readonly bin: string;
  readonly excerpt: string;
  readonly sound: string;
  readonly motion: string;
  readonly silent: string;
  /** "Um plano só, sem corte" · "3 cortes no trecho". */
  readonly cuts: (count: number) => string;
}

/** What the big screen shows now, for the desk to follow. */
export interface OnScreen {
  readonly clip: Clip | null;
  readonly time: number;
  readonly picture: Texture | null;
}

/** Where things are on the monitor, as fractions of it from its top left. */
const LAY = {
  bin: { x: 0.018, w: 0.2 },
  preview: { x: 0.245, y: 0.06, w: 0.43, h: 0.5 },
  facts: { x: 0.7, w: 0.28 },
  track: { x: 0.065, w: 0.917 },
  ruler: 0.625,
  video: { y: 0.665, h: 0.135 },
  audio: { y: 0.825, h: 0.13 },
} as const;
/** The monitor's pictures, a little under full white. */
const LEVEL = 0.92;

/**
 * The editing desk's monitor, wide as the desk's middle: the sequence being cut. The films that can
 * be put on the desk, the picture on the big screen — the very same texture —, what is known of the
 * excerpt, and its timeline: its frames, its sound (or how much its picture moves), its cuts, a line
 * where it is. Everything on it was measured from the film's file; a film from the archive that has
 * no excerpt is shown whole, by its colour as it goes and its loudness.
 */
export class Monitor {
  readonly root = new Group();
  readonly texture: CanvasTexture;
  private readonly panel: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly preview: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly frames: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly line: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly width: number;
  private readonly height: number;
  private shown: Clip | null | undefined = undefined;
  private walk: (Walk & { readonly clip: Clip }) | null = null;
  private sheet: Texture | null = null;
  private wide: boolean | null = null;

  constructor(
    screen: FloorFurniture["screens"][number],
    level: number,
    private readonly fonts: Fonts,
    private readonly words: MonitorWords,
    private readonly locale: Locale,
  ) {
    this.root.name = "Monitor";
    this.width = screen.z1 - screen.z0 - 0.024;
    this.height = screen.y1 - screen.y0 - 0.024;
    // It faces the editors (+x): its own x runs to their right, towards -z.
    this.root.position.set(screen.x1 + 0.007, level + (screen.y0 + screen.y1) / 2, (screen.z0 + screen.z1) / 2);
    this.root.rotation.y = Math.PI / 2;
    this.texture = paintedTexture(1540, Math.round((1540 * this.height) / this.width), () => {});
    this.panel = new Mesh(new PlaneGeometry(this.width, this.height), new MeshBasicMaterial({ map: this.texture, color: new Color().setScalar(LEVEL), toneMapped: false }));
    this.panel.name = "Monitor:panel";
    this.preview = new Mesh(new PlaneGeometry(1, 1), flat("#ffffff", 1));
    this.preview.name = "Monitor:preview";
    this.preview.position.set(this.x(LAY.preview.x + LAY.preview.w / 2), this.y(LAY.preview.y + LAY.preview.h / 2), 0.002);
    this.preview.renderOrder = 2;
    this.frames = new Mesh(quads([]), flat("#ffffff", 1));
    this.frames.name = "Monitor:frames";
    this.frames.renderOrder = 2;
    const tall = (LAY.audio.y + LAY.audio.h - LAY.ruler + 0.02) * this.height;
    this.line = new Mesh(new PlaneGeometry(0.006, tall), flat(INK.signal, 3));
    this.line.name = "Monitor:line";
    this.line.renderOrder = 4;
    this.line.position.set(0, this.y((LAY.ruler + LAY.audio.y + LAY.audio.h) / 2), 0.004);
    this.root.add(this.panel, this.preview, this.frames, this.line);
  }

  private x = (part: number) => (part - 0.5) * this.width;
  private y = (part: number) => (0.5 - part) * this.height;

  /** The film on the desk: its excerpt and its frames. */
  carry(walk: Walk & { readonly clip: Clip }, sheet: Texture | null): void {
    this.walk = walk;
    this.sheet = sheet;
    this.shown = undefined;
  }

  /** One frame: what the big screen shows now. */
  update(now: OnScreen, room: number): void {
    const clip = now.clip ?? this.walk?.clip ?? null;
    if (clip !== this.shown) {
      this.shown = clip;
      this.paint(clip);
    }
    const { material } = this.preview;
    if (material.map !== now.picture) {
      material.map = now.picture;
      material.needsUpdate = true;
      this.preview.visible = now.picture !== null;
    }
    const wide = clip?.wide ?? true;
    if (wide !== this.wide) {
      this.wide = wide;
      const box = fitted({ width: LAY.preview.w * this.width, height: LAY.preview.h * this.height }, wide);
      this.preview.scale.set(box.width, box.height, 1);
    }
    const walk = this.walk && clip === this.walk.clip ? this.walk : null;
    const along = walk ? progressOf(walk, now.time) : clip?.duration ? Math.min(1, now.time / clip.duration) : 0;
    this.line.position.x = this.x(LAY.track.x + LAY.track.w * along);
    const light = LEVEL * (0.7 + 0.3 * room);
    this.panel.material.color.setScalar(light);
    this.frames.material.color.setScalar(light);
  }

  private paint(clip: Clip | null): void {
    const walk = this.walk && clip === this.walk.clip ? this.walk : null;
    this.paintFrames(walk);
    const { fonts, words, locale } = this;
    repaint(this.texture, (ctx, w, h) => {
      ctx.fillStyle = "#100f0e";
      ctx.fillRect(0, 0, w, h);
      if (!clip) return;
      const px = (part: number) => Math.round(part * w);
      const py = (part: number) => Math.round(part * h);
      const small = Math.round(h * 0.03);
      const panel = (x: number, y: number, pw: number, ph: number) => {
        ctx.fillStyle = "#1a1816";
        ctx.fillRect(px(x), py(y), px(pw), py(ph));
      };
      panel(LAY.bin.x, LAY.preview.y, LAY.bin.w, LAY.preview.h);
      panel(LAY.facts.x, LAY.preview.y, LAY.facts.w, LAY.preview.h);
      ctx.fillStyle = "#000000";
      ctx.fillRect(px(LAY.preview.x), py(LAY.preview.y), px(LAY.preview.w), py(LAY.preview.h));
      // The bin: the films that can be put on the desk, the one that is, lit.
      ctx.font = label(small, fonts);
      track(ctx, 2);
      ctx.fillStyle = INK.smoke;
      ctx.fillText(words.bin.toUpperCase(), px(LAY.bin.x) + 16, py(LAY.preview.y) + small * 1.8);
      WALKS.forEach((item, index) => {
        const y = py(LAY.preview.y) + small * (3.5 + index * 1.95);
        const on = item.slug === clip.slug;
        if (on) {
          ctx.fillStyle = "rgba(255,79,0,0.2)";
          ctx.fillRect(px(LAY.bin.x), y - small * 1.25, px(LAY.bin.w), small * 1.85);
          ctx.fillStyle = INK.signal;
          ctx.fillRect(px(LAY.bin.x), y - small * 1.25, 5, small * 1.85);
        }
        ctx.fillStyle = on ? INK.paper : INK.ash;
        ctx.font = body(Math.round(small * 1.05), fonts, on ? 600 : 400);
        track(ctx, 0);
        ctx.fillText(wrap(ctx, item.clip.title[locale], px(LAY.bin.w) - 34, 1)[0] ?? "", px(LAY.bin.x) + 18, y);
      });
      // What is known of it.
      const fx = px(LAY.facts.x) + 20;
      const room = px(LAY.facts.w) - 40;
      let y = py(LAY.preview.y) + small * 1.8;
      ctx.font = label(small, fonts);
      track(ctx, 2);
      ctx.fillStyle = INK.signal;
      ctx.fillText(walk ? `${words.excerpt.toUpperCase()} ${timecode(walk.from)}–${timecode(walk.to)}` : runtime(clip.duration), fx, y);
      y += small * 2.3;
      ctx.fillStyle = INK.paper;
      const size = Math.round(h * 0.062);
      ctx.font = heading(size, fonts);
      track(ctx, -1);
      for (const line of wrap(ctx, clip.title[locale], room, 2)) {
        ctx.fillText(line, fx, y + size * 0.4);
        y += size * 1.12;
      }
      y += small * 1.1;
      const facts = [
        `${clip.wide ? "16:9" : "9:16"} · ${clip.fps ?? 0} fps`,
        ...(walk ? [words.cuts(walk.cuts.length)] : []),
        clip.sound ? words.sound : words.silent,
      ];
      ctx.font = body(Math.round(small * 1.08), fonts);
      track(ctx, 0);
      for (const fact of facts) {
        ctx.fillStyle = INK.signal;
        ctx.fillRect(fx, y - small * 0.62, small * 0.42, small * 0.42);
        ctx.fillStyle = INK.ash;
        for (const line of wrap(ctx, fact, room - small * 1.2, 2)) {
          ctx.fillText(line, fx + small, y);
          y += small * 1.4;
        }
        y += small * 0.25;
      }
      this.paintTimeline(ctx, clip, walk, w, h);
    });
  }

  /** The timeline's ground: its ruler, the picture's track (the frames lie on it, or the film's colour as it goes), its sound or its movement, its cuts. */
  private paintTimeline(ctx: CanvasRenderingContext2D, clip: Clip, walk: Walk | null, w: number, h: number): void {
    const { fonts, words } = this;
    const x0 = LAY.track.x * w;
    const long = LAY.track.w * w;
    const small = Math.round(h * 0.026);
    const video = { y: LAY.video.y * h, h: LAY.video.h * h };
    const audio = { y: LAY.audio.y * h, h: LAY.audio.h * h };
    ctx.fillStyle = "#1a1816";
    ctx.fillRect(x0, video.y, long, video.h);
    ctx.fillRect(x0, audio.y, long, audio.h);
    ctx.fillStyle = INK.smoke;
    ctx.font = label(small, fonts);
    track(ctx, 1);
    ctx.fillText("V1", LAY.bin.x * w, video.y + video.h * 0.58);
    ctx.fillText(walk?.traces === "motion" ? "M1" : "A1", LAY.bin.x * w, audio.y + audio.h * 0.58);
    const from = walk?.from ?? 0;
    const to = walk?.to ?? clip.duration ?? 0;
    const length = Math.max(to - from, 0.001);
    const steps = 10;
    for (let mark = 0; mark <= steps; mark += 1) {
      const x = x0 + (mark / steps) * long;
      ctx.fillStyle = "#3a3631";
      ctx.fillRect(Math.min(x, x0 + long - 2), LAY.ruler * h, 2, h * 0.022);
      if (mark < steps && mark % 2 === 0) {
        ctx.fillStyle = INK.smoke;
        ctx.fillText(timecode(from + (mark / steps) * length), x + 7, LAY.ruler * h + small * 0.75);
      }
    }
    // A film without an excerpt: its colour as it goes, brought up to be seen, since a film is mostly night.
    if (!walk && clip.duration) {
      for (let x = 0; x < long; x += 2) {
        const colour = tintAt(clip, (x / long) * length) ?? [0.3, 0.3, 0.3];
        const gain = Math.min(4, 0.62 / Math.max(...colour, 0.02));
        const [r, g, b] = colour.map((channel) => Math.round(Math.min(1, channel * gain) * 255));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x0 + x, video.y, 2, video.h);
      }
    }
    const trace = walk?.trace ?? clip.wave;
    const middle = audio.y + audio.h / 2;
    ctx.fillStyle = INK.signal;
    ctx.fillRect(x0, middle - 1, long, 2);
    const step = long / Math.max(1, trace.length);
    for (let column = 0; column < trace.length; column += 1) {
      const reach = loudness(trace, column) * audio.h * 0.46;
      if (reach > 1) ctx.fillRect(x0 + column * step + step * 0.15, middle - reach, step * 0.7, reach * 2);
    }
    if (trace.length === 0 || walk?.traces === "motion") {
      const note = (trace.length === 0 ? words.silent : words.motion).toUpperCase();
      ctx.font = label(Math.round(small * 0.86), fonts);
      ctx.fillStyle = "rgba(16,15,14,0.8)";
      ctx.fillRect(x0 + 6, audio.y + 5, ctx.measureText(note).width + 14, small * 1.35);
      ctx.fillStyle = INK.ash;
      ctx.fillText(note, x0 + 13, audio.y + small * 1.2);
    }
    ctx.fillStyle = INK.paper;
    for (const cut of walk?.cuts ?? []) ctx.fillRect(x0 + ((cut - from) / length) * long - 1.5, video.y - h * 0.012, 3, audio.y + audio.h - video.y + h * 0.012);
  }

  /** The excerpt's frames along the picture's track, read from the same sheet as the strip's. */
  private paintFrames(walk: (Walk & { readonly clip: Clip }) | null): void {
    this.frames.geometry.dispose();
    const list: Quad[] = [];
    if (walk && this.sheet) {
      const tall = LAY.video.h * this.height * 0.9;
      const across = walk.clip.wide ? (tall * 16) / 9 : (tall * 9) / 16;
      const long = LAY.track.w * this.width;
      const count = Math.max(1, Math.floor(long / (across + 0.004)));
      const pitch = long / count;
      const y = this.y(LAY.video.y + LAY.video.h / 2);
      for (let index = 0; index < count; index += 1) {
        const x = this.x(LAY.track.x) + pitch * (index + 0.5);
        const [x0, x1, y0, y1] = [x - across / 2, x + across / 2, y - tall / 2, y + tall / 2];
        list.push({ at: [[x0, y0, 0.0015], [x1, y0, 0.0015], [x1, y1, 0.0015], [x0, y1, 0.0015]], uv: frameUv(walk, Math.min(walk.frames - 1, Math.floor(((index + 0.5) / count) * walk.frames))) });
      }
    }
    this.frames.geometry = quads(list);
    this.frames.material.map = this.sheet;
    this.frames.material.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.panel, this.preview, this.frames, this.line]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.texture.dispose();
    this.root.clear();
  }
}
