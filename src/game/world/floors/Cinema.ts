import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  VideoTexture,
  type Texture,
} from "three";
import { FILM_SECTIONS, tintAt, type Clip, type FilmSection, type FilmWords } from "@/data/portfolio";
import type { FloorBoards, WallField } from "@/game/world/places";
import { body, disposeWallText, fit, heading, INK, label, paintedTexture, repaint, track, wallText, wrap, type Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";

/**
 * The media floor is a cinema for Rick's films, most of them made upright, as a phone shows them,
 * and a room that says he edits video. What happens in it beyond its baked room: the big screen,
 * which at rest goes through the films' posters and, asked, plays one with its sound (turning on
 * its side for a film made wide); the two boards beside it, which say what is on and show it as
 * its editor's timeline does — its frames counted as they go by, its shots, its sound, a playhead;
 * the lights, which go down while a film plays and come up when it ends; the screen's light on
 * the floor in front of it, the colour of what is on; and the posters of the foyer, each of
 * which, stood at, plays its film with its sound for whoever stands there.
 */
export const CINEMA = {
  /** How wide the screen is for a film made wide (16:9): the room between the two boards, a hand clear of each. */
  wide: 5.1,
  /** How much of its own light the room keeps while a film plays (1 is as baked): the rows still show. */
  dark: 0.3,
  /** How fast the lights go down, and come up again: levels a second. */
  down: 0.55,
  up: 1.2,
  /** How bright the posters are while a film plays, against at rest. */
  posters: 0.4,
  /** How strongly the screen lights the floor in front of it. */
  spill: 0.5,
  /** How fast the light on the floor follows the film's colour (measured from its file: Clip.tint). */
  follow: 4,
  /** A film is mostly night: its colour is brought up this many times at most, towards half white at its brightest. */
  gain: 4,
  /** Seconds somebody stands at a poster before it plays; seconds of the dip as it changes. */
  dwell: 0.9,
  fade: 0.35,
  /** Seconds each poster is up on the big screen at rest, and of the dip between two. */
  hold: 5.5,
  /** How finely the boards are painted, in pixels a metre. */
  pixelsPerMetre: 160,
  /** The screen's own level: a little under full white, like every screen of the building. */
  level: 0.92,
} as const;

/**
 * Where the film on the big screen is, for whoever shows it elsewhere (the bar of the visitor
 * sitting in the cinema): the room writes it every frame; the bar may ask it to go to a moment.
 * Shared like the camera's seat: no React, nothing to subscribe to.
 */
export const filmClock = {
  slug: null as string | null,
  time: 0,
  duration: 0,
  /** A moment the film is asked to go to (seconds), or null. The room clears it once done. */
  seek: null as number | null,
};

/** "01:05": minutes and seconds, as a cinema's counter writes them. */
export function timecode(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
}

/** The frame on screen at `time`: counted from 1, and never past the film's last. */
export function frameAt(time: number, fps: number, frames: number): number {
  return Math.min(frames, Math.max(1, Math.floor(Math.max(0, time) * fps) + 1));
}

/** A frame's number with as many figures as the film's last has: "0412" of 1800. */
export function frameNumber(frame: number, frames: number): string {
  return String(frame).padStart(String(frames).length, "0");
}

/** A level a moment later, on its way to `wanted`: up at one rate, down at another (levels a second). */
export function approach(now: number, wanted: number, delta: number, up: number, down: number): number {
  if (now === wanted) return now;
  return now < wanted ? Math.min(wanted, now + up * delta) : Math.max(wanted, now - down * delta);
}

/** How long a film is, short: "0:30", "0:58". */
export const runtime = (seconds: number | null): string =>
  seconds === null ? "" : `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;

/** What the room needs to know of a film, in the visitor's language. */
interface Showing {
  readonly clip: Clip;
  /** Its place in the programme, from 0. */
  readonly index: number;
}

/** The words of the boards and of the screen at rest, in the visitor's language. */
export interface CinemaWords {
  /** "Floor 02 · Media". */
  readonly room: string;
  readonly onNow: string;
  readonly frame: string;
  readonly count: string;
  readonly silent: string;
  /** What a fan's concept about somebody else's film is called: "Unofficial concept". */
  readonly concept: string;
  /** The parts of the programme, by name. */
  readonly sections: Readonly<Record<FilmSection, string>>;
  /** Over the skill's name at the foot of the near board: "The films are made with the skill". */
  readonly skill: string;
  /** What the room is, on the near board at rest: a title, the words lit after it, a line under them. */
  readonly about: { readonly title: string; readonly highlight: string; readonly sub: string };
  /** Over the far board's timeline: "Timeline". */
  readonly timeline: string;
  /** How many cuts a film has, in words. */
  readonly cuts: (count: number) => string;
  /** On the screen at rest: what to do to see something. */
  readonly idle: string;
  readonly films: FilmWords;
  readonly locale: Locale;
}

const darkPaint = "#0b0a0a";

/** Every film element not yet let go, and the ones a hidden tab paused (to be played again on its return). */
const live = new Set<HTMLVideoElement>();
const heldByHiddenTab = new Set<HTMLVideoElement>();
let watchingVisibility = false;

/**
 * A hidden tab draws nothing, but a video element goes on by itself: the screens would keep
 * playing, and the big screen, at a film's end, would fetch the next one. Hidden, the playing
 * films are paused; back, those same films play on. One listener for the page's whole life.
 */
function watchVisibility(): void {
  if (watchingVisibility || typeof document === "undefined") return;
  watchingVisibility = true;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      for (const video of live) {
        if (video.paused) continue;
        heldByHiddenTab.add(video);
        video.pause();
      }
      return;
    }
    for (const video of heldByHiddenTab) if (live.has(video)) void video.play().catch(() => {});
    heldByHiddenTab.clear();
  });
}

/** A video element for a film: the browser streams it from where it is, and nothing plays until asked. */
export function filmElement(src: string, muted: boolean, loop: boolean): HTMLVideoElement {
  const video = document.createElement("video");
  video.src = src;
  video.loop = loop;
  video.muted = muted;
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  watchVisibility();
  live.add(video);
  return video;
}

/** Lets a video go: stops it, and drops what it had fetched. */
export function release(video: HTMLVideoElement): void {
  live.delete(video);
  heldByHiddenTab.delete(video);
  video.pause();
  video.removeAttribute("src");
  video.load();
}

/** A video's frames as a texture for a screen. */
export function filmTexture(video: HTMLVideoElement): VideoTexture {
  const texture = new VideoTexture(video);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Takes a film's own sound into the building's. @returns how to let it go again */
export type FilmRoute = (video: HTMLMediaElement) => () => void;

/**
 * The big screen: upright, as the films are. At rest it goes through the posters of the
 * programme, under a line that says what to do; asked, it plays one film with its sound, to its
 * end — and says so, for the programme to go on.
 */
export class BigScreen {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** The line over the foot of the screen at rest. */
  readonly band: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** The colour of what is on, as its file measured it: what the screen throws into the room. */
  readonly tint = new Color(0, 0, 0);
  playing: string | null = null;

  private video: HTMLVideoElement | null = null;
  private film: VideoTexture | null = null;
  private silent = false;
  private held = false;
  private unroute: (() => void) | null = null;
  /** At rest: which poster is up, how long it has been, and the dip between two. */
  private poster = 0;
  private shown = 0;
  private dip = 1;
  private clip: Clip | null = null;
  private readonly read = new Color();

  constructor(
    private readonly field: WallField & { readonly height: number },
    private readonly posters: readonly (Texture | null)[],
    idle: string,
    fonts: Fonts,
    private readonly route: FilmRoute | undefined,
    private readonly ended: () => void,
    private readonly still = false,
    /** Which of the posters are wide (a film made wide): the screen turns for it, at rest as when it plays. */
    private readonly wides: readonly boolean[] = [],
  ) {
    const first = posters.find((picture) => picture) ?? null;
    this.mesh = new Mesh(
      new PlaneGeometry(field.width, field.height),
      new MeshBasicMaterial({ map: first, color: first ? new Color().setScalar(CINEMA.level) : new Color(darkPaint), toneMapped: false }),
    );
    this.mesh.name = "BigScreen";
    this.poster = Math.max(0, posters.indexOf(first));
    this.shape(this.wides[this.poster] ?? false);
    this.band = wallText(bandTexture(field.width, idle, fonts), field.width, BAND_HEIGHT);
    this.band.name = "BigScreen:band";
  }

  /** Puts a film on, from its start, with its sound (where the visitor's switch and the browser allow it). */
  play(clip: Clip): void {
    if (!clip.video || this.playing === clip.slug) return;
    this.stop();
    const video = filmElement(clip.video, this.silent, false);
    video.volume = 0.9;
    video.addEventListener("ended", () => {
      if (this.video === video) this.ended();
    });
    this.unroute = this.route?.(video) ?? null;
    // The visitor asked for it with a key or a tap, so sound is allowed; where the browser
    // still says no, the film plays without it rather than not at all.
    video
      .play()
      .catch(() => {
        video.muted = true;
        return video.play();
      })
      .catch(() => {});
    if (this.held) video.pause();
    this.video = video;
    this.film = filmTexture(video);
    this.playing = clip.slug;
    this.clip = clip;
    this.mesh.material.map = this.film;
    this.mesh.material.color.setScalar(1);
    this.mesh.material.needsUpdate = true;
    this.shape(clip.wide);
    this.band.visible = false;
    filmClock.slug = clip.slug;
    filmClock.time = 0;
    filmClock.duration = clip.duration ?? 0;
  }

  /**
   * The screen's shape: upright, as it is built, or — for a film made wide — turned on its side,
   * as wide as the room between the boards and as tall as the film's shape makes it, on the same
   * middle. The mesh stands still (its matrix is set by hand), so it is set again.
   */
  private shape(wide: boolean): void {
    const { width, height } = this.field;
    if (wide) this.mesh.scale.set(CINEMA.wide / width, (CINEMA.wide * 9) / 16 / height, 1);
    else this.mesh.scale.set(1, 1, 1);
    this.mesh.updateMatrix();
  }

  /**
   * What the screen shows now, for the editing desk: the film on (its clip, how far in, its
   * frames), or at rest the poster that is up (its place in the posters, how far through its
   * time up it is, 0 to 1, and its picture).
   */
  get showing(): { clip: Clip | null; time: number; poster: number; along: number; picture: Texture | null } {
    if (this.video && this.clip) return { clip: this.clip, time: this.video.currentTime, poster: -1, along: 0, picture: this.film };
    return { clip: null, time: 0, poster: this.poster, along: Math.min(1, this.shown / CINEMA.hold), picture: this.mesh.material.map };
  }

  /** The screen's size now, in metres: upright, or turned for a wide film. */
  get size(): { width: number; height: number } {
    return { width: this.field.width * this.mesh.scale.x, height: this.field.height * this.mesh.scale.y };
  }

  /** Holds the film where it is, or lets it go on. */
  hold(held: boolean): void {
    this.held = held;
    if (!this.video) return;
    if (held) this.video.pause();
    else this.video.play().catch(() => {});
  }

  /** The visitor's sound switch: a film goes on playing, without its sound. */
  setSilent(silent: boolean): void {
    this.silent = silent;
    if (this.video) this.video.muted = silent;
  }

  stop(): void {
    if (!this.video) return;
    this.unroute?.();
    this.unroute = null;
    release(this.video);
    this.film?.dispose();
    this.video = null;
    this.film = null;
    this.playing = null;
    this.clip = null;
    this.tint.setRGB(0, 0, 0);
    filmClock.slug = null;
    filmClock.time = 0;
    filmClock.duration = 0;
    filmClock.seek = null;
    const poster = this.posters[this.poster] ?? null;
    this.mesh.material.map = poster;
    this.mesh.material.color.setScalar(poster ? CINEMA.level : 0).lerp(new Color(darkPaint), poster ? 0 : 1);
    this.mesh.material.needsUpdate = true;
    this.shape(this.wides[this.poster] ?? false);
    this.band.visible = true;
    this.shown = 0;
    this.dip = 1;
  }

  /** One frame: the film's clock, and its colour; at rest, the posters going round. */
  update(delta: number): void {
    const video = this.video;
    if (video) {
      if (filmClock.seek !== null) {
        if (Number.isFinite(video.duration)) video.currentTime = Math.min(Math.max(0, filmClock.seek), video.duration - 0.05);
        filmClock.seek = null;
      }
      filmClock.time = video.currentTime;
      if (Number.isFinite(video.duration) && video.duration > 0) filmClock.duration = video.duration;
      this.sample(delta, video);
      return;
    }
    this.goRound(delta);
  }

  /** The colour of the moment on screen, from the film's measures; the tint eases towards it. */
  private sample(delta: number, video: HTMLVideoElement): void {
    const colour = this.clip ? tintAt(this.clip, video.currentTime) : null;
    if (colour) this.read.setRGB(colour[0], colour[1], colour[2], SRGBColorSpace);
    this.tint.lerp(this.read, Math.min(1, CINEMA.follow * delta));
  }

  /** At rest the screen goes through the posters, one after another, with a dip between two. */
  private goRound(delta: number): void {
    const count = this.posters.filter((picture) => picture).length;
    if (this.still || count < 2) return;
    this.shown += delta;
    const material = this.mesh.material;
    if (this.shown < CINEMA.hold) {
      this.dip = Math.min(1, this.dip + delta / CINEMA.fade);
    } else {
      this.dip = Math.max(0, this.dip - delta / CINEMA.fade);
      if (this.dip === 0) {
        do this.poster = (this.poster + 1) % this.posters.length;
        while (!this.posters[this.poster]);
        material.map = this.posters[this.poster] ?? null;
        material.needsUpdate = true;
        this.shape(this.wides[this.poster] ?? false);
        this.shown = 0;
      }
    }
    material.color.setScalar(CINEMA.level * (0.15 + 0.85 * this.dip));
  }

  dispose(): void {
    this.stop();
    // The posters are the walls': whoever hung them lets them go.
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
    disposeWallText(this.band);
  }
}

/** How tall the line over the foot of the big screen at rest is, in metres. */
const BAND_HEIGHT = 1.1;

/** The line over the foot of the big screen at rest: a shade rising from the foot, a play mark, what to do. */
function bandTexture(width: number, idle: string, fonts: Fonts): CanvasTexture {
  const scale = 300;
  return paintedTexture(Math.round(width * scale), Math.round(BAND_HEIGHT * scale), (ctx, w, h) => {
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "rgba(11,10,10,0)");
    shade.addColorStop(0.45, "rgba(11,10,10,0.82)");
    shade.addColorStop(1, "rgba(11,10,10,0.94)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    // A play mark, drawn: a triangle of the one colour.
    const cx = w / 2;
    const top = h * 0.4;
    ctx.strokeStyle = INK.signal;
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 18, top);
    ctx.lineTo(cx + 24, top + 24);
    ctx.lineTo(cx - 18, top + 48);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = INK.paper;
    ctx.textAlign = "center";
    const size = fit(ctx, idle.toUpperCase(), w * 0.9, 34, 22, (px) => label(px, fonts));
    track(ctx, Math.round(size * 0.18));
    ctx.fillText(idle.toUpperCase(), cx, top + 48 + size * 2);
  });
}

/** What the counters are written with: the figures, and the colon of a time. */
const GLYPHS = "0123456789:";
/** The atlas's cells, in parts of the size the glyphs are drawn at: from the top of a cell to its baseline, and on to its foot. */
const ASCENT = 1;
const DESCENT = 0.3;

/**
 * The figures the counters are written with, drawn once into a strip, each in a cell of its own:
 * a counter is then a row of quads that change which cell they show — nothing is painted again,
 * and nothing is sent to the GPU but a handful of numbers, however fast it counts.
 */
export class GlyphAtlas {
  readonly texture: CanvasTexture;
  /** A cell's width, in parts of the size: the type is monospaced. */
  readonly advance: number;

  constructor(fonts: Fonts, size = 128) {
    let advance = 0.6;
    this.texture = paintedTexture(1, 1, () => {});
    const canvas = this.texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    ctx.font = label(size, fonts);
    advance = Math.max(...[...GLYPHS].map((glyph) => ctx.measureText(glyph).width)) / size;
    canvas.width = Math.ceil(advance * size) * GLYPHS.length;
    canvas.height = Math.ceil((ASCENT + DESCENT) * size);
    const cell = canvas.width / GLYPHS.length;
    ctx.font = label(size, fonts);
    ctx.fillStyle = INK.paper;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    [...GLYPHS].forEach((glyph, index) => ctx.fillText(glyph, cell * (index + 0.5), ASCENT * size));
    this.texture.needsUpdate = true;
    this.advance = cell / size;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/**
 * A row of glyphs from the atlas, standing on a baseline: `size` metres is the size they are
 * drawn at, as a font's is. `set` writes into it; a glyph it has no room for is left out.
 */
export class GlyphRow {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private text = "";

  constructor(
    atlas: GlyphAtlas,
    private readonly capacity: number,
    size: number,
    material: MeshBasicMaterial,
  ) {
    const positions = new Float32Array(capacity * 4 * 3);
    const uvs = new Float32Array(capacity * 4 * 2);
    const index: number[] = [];
    const width = atlas.advance * size;
    for (let at = 0; at < capacity; at += 1) {
      const x0 = at * width;
      const x1 = x0 + width;
      const y0 = -DESCENT * size;
      const y1 = ASCENT * size;
      positions.set([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0], at * 12);
      const v = at * 4;
      index.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    this.mesh = new Mesh(geometry, material);
    this.mesh.renderOrder = 4;
  }

  /** The row's width for `count` glyphs, in metres. */
  static width(atlas: GlyphAtlas, count: number, size: number): number {
    return atlas.advance * size * count;
  }

  set(text: string): void {
    if (text === this.text) return;
    this.text = text;
    const uv = this.mesh.geometry.getAttribute("uv") as BufferAttribute;
    const step = 1 / GLYPHS.length;
    for (let at = 0; at < this.capacity; at += 1) {
      const char = text[at];
      // ("".indexOf would find an empty place at the first cell, and write a 0 there.)
      const glyph = char === undefined ? -1 : GLYPHS.indexOf(char);
      // A glyph that is not there (or one the atlas has not got) shows nothing: a cell of no width.
      const u0 = glyph < 0 ? 0 : glyph * step;
      const u1 = glyph < 0 ? 0 : u0 + step;
      uv.array.set([u0, 0, u1, 0, u1, 1, u0, 1], at * 8);
    }
    uv.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}

/**
 * Where things are on the far board, in metres from its top left: the counter's baseline and
 * size, the time's; the timeline's heading, the gutter its tracks are named in, its picture track
 * (V1) and its sound track (A1); how wide the playhead is.
 */
const FAR = {
  margin: 0.12,
  frame: { baseline: 1.25, size: 0.78 },
  time: { baseline: 3.36, size: 0.17 },
  timeline: { heading: 1.98, gutter: 0.28, video: { top: 2.1, height: 0.34 }, sound: { top: 2.52, height: 0.34 } },
  playhead: 0.024,
  /**
   * The programme at rest, at full size: the first part's number this far under the heading's
   * line (`top`), each part's minutes this far under its number's line, and the next part this
   * far on; the last part's minutes end at least `foot` over the board's foot (the count is there).
   */
  programme: { top: 0.3, gap: 0.62, drop: 0.05, step: 0.58, foot: 0.55 },
} as const;

/** The shots of a film on its timeline: from one cut to the next, the first from its start and the last to its end. */
export function shotsOf(cuts: readonly number[], duration: number): [number, number][] {
  const marks = [0, ...cuts.filter((cut) => cut > 0 && cut < duration), duration];
  return marks.slice(1).map((end, index) => [marks[index]!, end]);
}

/** A film's loudness at a column of its wave, 0 to 1 ("" or past its end: 0). */
export function loudness(wave: string, column: number): number {
  const figure = wave[column];
  return figure === undefined ? 0 : parseInt(figure, 36) / 35;
}

/**
 * The boards on either side of the big screen. The one nearer the front says what is on: its
 * number in the programme, its name, what it is, what it was made with. The one nearer the back
 * shows it as its editor's timeline does: the frame on screen of all its frames, its picture's
 * colour as it goes with its hard cuts marked, its sound as it goes, and a playhead moving across
 * them; how far in it is, how long it is. At rest the first says what the
 * room is, and the second what the programme is.
 */
export class FilmBoards {
  readonly near: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly far: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private showing: Showing | null = null;
  /** What moves on the far board while a film is on: its frame, how far in it is, and the playhead. */
  private readonly atlas: GlyphAtlas;
  private readonly ink: MeshBasicMaterial;
  private readonly frameRow: GlyphRow;
  private readonly timeRow: GlyphRow;
  private readonly playhead: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** Where the timeline's tracks start on the far board (its own frame, from its middle), and how long they are, in metres. */
  private readonly trackStart: number;
  private readonly trackLength: number;

  constructor(
    boards: FloorBoards,
    private readonly programme: readonly Clip[],
    private readonly words: CinemaWords,
    private readonly fonts: Fonts,
  ) {
    const width = Math.round(boards.width * CINEMA.pixelsPerMetre);
    const height = Math.round(boards.height * CINEMA.pixelsPerMetre);
    this.near = wallText(paintedTexture(width, height, (ctx, w, h) => this.paintNear(ctx, w, h)), boards.width, boards.height);
    this.far = wallText(paintedTexture(width, height, (ctx, w, h) => this.paintFar(ctx, w, h)), boards.width, boards.height);
    this.near.name = "Board:near";
    this.far.name = "Board:far";

    this.atlas = new GlyphAtlas(fonts);
    this.ink = new MeshBasicMaterial({
      map: this.atlas.texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    // Laid on the far board, in its own frame: x across it from its middle, y up it from its middle.
    const { left, top } = { left: -boards.width / 2 + FAR.margin, top: boards.height / 2 };
    this.frameRow = new GlyphRow(this.atlas, 5, FAR.frame.size, this.ink);
    this.frameRow.mesh.position.set(left - 0.03, top - FAR.frame.baseline, 0.003);
    this.timeRow = new GlyphRow(this.atlas, 5, FAR.time.size, this.ink);
    this.timeRow.mesh.position.set(left, top - FAR.time.baseline, 0.003);
    // The playhead: a line of the one colour across both tracks, a little past each.
    const { video, sound, gutter } = FAR.timeline;
    this.trackStart = left + gutter;
    this.trackLength = boards.width - 2 * FAR.margin - gutter;
    const reach = { from: video.top - 0.05, to: sound.top + sound.height + 0.05 };
    this.playhead = new Mesh(
      new PlaneGeometry(FAR.playhead, reach.to - reach.from),
      new MeshBasicMaterial({ color: new Color(INK.signal), toneMapped: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }),
    );
    this.playhead.renderOrder = 4;
    this.playhead.position.set(this.trackStart, top - (reach.from + reach.to) / 2, 0.003);
    this.far.add(this.frameRow.mesh, this.timeRow.mesh, this.playhead);
    this.moving(false);
  }

  /** Every board's texture, to send to the GPU before the doors open. */
  get textures(): CanvasTexture[] {
    return [this.near.material.map as CanvasTexture, this.far.material.map as CanvasTexture, this.atlas.texture];
  }

  /** One frame. `slug` is the film on the big screen, or null; `time` how far into it it is. */
  update(_delta: number, slug: string | null, time: number): void {
    const index = slug ? this.programme.findIndex((clip) => clip.slug === slug) : -1;
    const clip = index >= 0 ? this.programme[index]! : null;
    if ((clip?.slug ?? null) !== (this.showing?.clip.slug ?? null)) {
      this.showing = clip ? { clip, index } : null;
      repaint(this.near.material.map as CanvasTexture, (ctx, w, h) => this.paintNear(ctx, w, h));
      repaint(this.far.material.map as CanvasTexture, (ctx, w, h) => this.paintFar(ctx, w, h));
      this.moving(clip !== null);
    }
    if (!clip) return;
    const fps = clip.fps ?? 0;
    const frames = clip.frames ?? 0;
    this.frameRow.set(fps > 0 && frames > 0 ? frameNumber(frameAt(time, fps, frames), frames) : "");
    this.timeRow.set(timecode(time));
    // The playhead goes along the length the timeline was drawn for: the film's, as its file says.
    const duration = clip.duration || filmClock.duration || 0;
    const along = duration > 0 ? Math.min(1, Math.max(0, time / duration)) : 0;
    this.playhead.position.x = this.trackStart + this.trackLength * along;
  }

  /** Shows what moves on the far board (a film is on), or hides it (at rest). */
  private moving(on: boolean): void {
    this.frameRow.mesh.visible = on;
    this.timeRow.mesh.visible = on;
    this.playhead.visible = on;
  }

  private px = (metres: number) => Math.round(metres * CINEMA.pixelsPerMetre);

  private paintNear(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const { px, fonts, words } = this;
    const margin = px(0.12);
    const column = width - 2 * margin;
    const { locale } = words;
    let y = px(0.3);
    ctx.fillStyle = INK.signal;
    ctx.font = label(px(0.11), fonts);
    track(ctx, px(0.025));
    const showing = this.showing;
    if (!showing) {
      ctx.fillText(words.room.toUpperCase(), margin, y);
      y += px(0.55);
      ctx.font = heading(px(0.3), fonts);
      track(ctx, -px(0.008));
      // What the room is: a room of video editing.
      for (const [text, colour] of [
        [words.about.title, INK.paper],
        [words.about.highlight, INK.signal],
      ] as const) {
        ctx.fillStyle = colour;
        for (const line of wrap(ctx, text, column, 3)) {
          ctx.fillText(line, margin, y);
          y += px(0.36);
        }
      }
      y += px(0.14);
      ctx.fillStyle = INK.ash;
      ctx.font = body(px(0.13), fonts);
      track(ctx, 0);
      for (const line of wrap(ctx, words.about.sub, column, 8)) {
        ctx.fillText(line, margin, y);
        y += px(0.19);
      }
      // At its foot, the skill the films are made with, and where it is published.
      const { skill } = words.films;
      let foot = height - px(0.66);
      ctx.fillStyle = INK.smoke;
      ctx.font = label(px(0.09), fonts);
      track(ctx, px(0.02));
      ctx.fillText(words.skill.toUpperCase(), margin, foot);
      foot += px(0.26);
      ctx.fillStyle = INK.paper;
      ctx.font = heading(px(0.2), fonts);
      track(ctx, -px(0.004));
      ctx.fillText(skill.name, margin, foot);
      foot += px(0.22);
      ctx.fillStyle = INK.signal;
      ctx.font = label(px(0.1), fonts);
      track(ctx, px(0.01));
      ctx.fillText(skill.url.replace(/^https:\/\//, ""), margin, foot);
      return;
    }
    const { clip, index } = showing;
    // As large as the label's size allows, smaller where the part's name is long: never cut.
    const over = `${words.onNow.toUpperCase()} · ${String(index + 1).padStart(2, "0")} / ${String(this.programme.length).padStart(2, "0")} · ${words.sections[clip.section].toUpperCase()}`;
    fit(ctx, over, column, px(0.11), px(0.07), (pixels) => label(pixels, fonts));
    ctx.fillText(over, margin, y);
    y += px(0.78);
    ctx.font = heading(px(0.6), fonts);
    track(ctx, -px(0.02));
    ctx.fillText(String(index + 1).padStart(2, "0"), margin - px(0.02), y);
    y += px(0.5);
    ctx.fillStyle = INK.paper;
    track(ctx, -px(0.008));
    const title = clip.title[locale];
    const size = fit(ctx, title, column, px(0.34), px(0.2), (pixels) => heading(pixels, fonts));
    for (const line of wrap(ctx, title, column, 2)) {
      ctx.fillText(line, margin, y);
      y += Math.round(size * 1.1);
    }
    // A fan's concept about somebody else's film says so, under its name.
    if (clip.unofficial) {
      ctx.fillStyle = INK.signal;
      ctx.font = label(px(0.1), fonts);
      track(ctx, px(0.02));
      ctx.fillText(words.concept.toUpperCase(), margin, y);
      y += px(0.2);
    }
    y += px(0.12);
    ctx.fillStyle = INK.ash;
    ctx.font = body(px(0.125), fonts);
    track(ctx, 0);
    for (const line of wrap(ctx, clip.description[locale], column, 6)) {
      ctx.fillText(line, margin, y);
      y += px(0.18);
    }
    y = height - px(clip.sound ? 0.42 : 0.66);
    // What it was made with, where its files say (a film whose file names no tool names none).
    if (clip.tags.length > 0) {
      ctx.fillStyle = INK.smoke;
      ctx.font = label(px(0.09), fonts);
      track(ctx, px(0.02));
      ctx.fillText(words.films.madeWith[locale].toUpperCase(), margin, y);
      y += px(0.2);
      ctx.fillStyle = INK.paper;
      ctx.font = label(px(0.12), fonts);
      track(ctx, px(0.01));
      ctx.fillText(clip.tags.map((tag) => tag[locale]).join(" · "), margin, y);
    }
    if (!clip.sound) {
      y += px(0.24);
      ctx.fillStyle = INK.smoke;
      ctx.font = label(px(0.09), fonts);
      track(ctx, px(0.02));
      ctx.fillText(words.silent.toUpperCase(), margin, y);
    }
  }

  /** The far board, what stands still on it: at rest the programme; with a film on, the words round its counters, and the track of its bar. */
  private paintFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const { px, fonts, words } = this;
    const margin = px(FAR.margin);
    const right = width - margin;
    let y = px(0.3);
    ctx.fillStyle = INK.signal;
    ctx.font = label(px(0.11), fonts);
    track(ctx, px(0.025));
    const showing = this.showing;
    if (!showing) {
      ctx.fillText(words.onNow.toUpperCase(), margin, y);
      // The programme by its parts: how many films each, and how long they run together. Five
      // parts fill the board at full size; more are drawn closer and smaller (k), so the last
      // clears the count at its foot.
      const parts = FILM_SECTIONS.map((section) => ({ section, films: this.programme.filter((clip) => clip.section === section) })).filter((part) => part.films.length > 0);
      const room = height / px(1) - FAR.programme.foot - FAR.programme.top;
      const k = Math.min(1, room / (FAR.programme.gap + FAR.programme.drop + Math.max(0, parts.length - 1) * FAR.programme.step));
      y += px(FAR.programme.gap * k);
      for (const { section, films } of parts) {
        const minutes = Math.round(films.reduce((sum, clip) => sum + (clip.duration ?? 0), 0) / 60);
        ctx.fillStyle = INK.signal;
        ctx.font = heading(px(0.38 * k), fonts);
        track(ctx, -px(0.01 * k));
        ctx.fillText(String(films.length).padStart(2, "0"), margin, y);
        // The name clear of the number, however wide its figures are.
        const indent = margin + ctx.measureText("00").width + px(0.18 * k);
        // The name, smaller where it would run past the board's edge ("Bastidores & Experimentos").
        ctx.fillStyle = INK.paper;
        track(ctx, -px(0.004 * k));
        fit(ctx, words.sections[section], right - indent, px(0.2 * k), px(0.11 * k), (size) => heading(size, fonts));
        ctx.fillText(words.sections[section], indent, y - px(0.13 * k));
        ctx.fillStyle = INK.ash;
        ctx.font = label(px(0.1 * k), fonts);
        track(ctx, px(0.02 * k));
        ctx.fillText(`${minutes} MIN`, indent, y + px(FAR.programme.drop * k));
        y += px(FAR.programme.step * k);
      }
      ctx.fillStyle = INK.smoke;
      ctx.font = label(px(0.09), fonts);
      track(ctx, px(0.02));
      ctx.fillText(words.count.toUpperCase(), margin, height - px(0.3));
      return;
    }
    const { clip } = showing;
    ctx.fillText(words.frame.toUpperCase(), margin, y);
    if (clip.fps && clip.frames) {
      ctx.fillStyle = INK.ash;
      ctx.font = label(px(0.12), fonts);
      track(ctx, px(0.02));
      ctx.fillText(`/ ${clip.frames} · ${clip.fps} FPS`, margin, px(FAR.frame.baseline + 0.34));
    }
    this.paintTimeline(ctx, clip, margin, right);
    ctx.fillStyle = INK.smoke;
    ctx.font = label(px(FAR.time.size), fonts);
    track(ctx, px(0.02));
    ctx.textAlign = "right";
    ctx.fillText(timecode(clip.duration || filmClock.duration || 0), right, px(FAR.time.baseline));
    ctx.textAlign = "left";
  }

  /**
   * The film as its editor's timeline shows it, from its file's own measures: over the picture
   * track (V1) its colour as it goes, a dark hair at each hard cut; over the sound track (A1) its
   * loudness as it goes, or a flat line where it has none.
   * Painted once a film; the playhead (a mesh) is what moves.
   */
  private paintTimeline(ctx: CanvasRenderingContext2D, clip: Clip, margin: number, right: number): void {
    const { px, fonts, words } = this;
    const { heading: headingAt, gutter, video, sound } = FAR.timeline;
    const start = margin + px(gutter);
    const length = right - start;
    const duration = clip.duration ?? 0;
    // The heading: what this is, and how many cuts.
    ctx.fillStyle = INK.signal;
    ctx.font = label(px(0.1), fonts);
    track(ctx, px(0.02));
    ctx.fillText(`${words.timeline.toUpperCase()} · ${words.cuts(clip.cuts.length).toUpperCase()}`, margin, px(headingAt));
    // The tracks' names, in the gutter.
    ctx.fillStyle = INK.smoke;
    ctx.font = label(px(0.1), fonts);
    for (const [name, at] of [["V1", video], ["A1", sound]] as const) ctx.fillText(name, margin, px(at.top + at.height / 2 + 0.035));
    // The ground of both tracks.
    ctx.fillStyle = "rgba(236,231,222,0.06)";
    for (const at of [video, sound]) ctx.fillRect(start, px(at.top), length, px(at.height));
    if (duration <= 0) return;
    // V1: the picture's colour as it goes (as its file measured it, a column a moment), brought up
    // to be seen — a film is mostly night —, and a hair of dark at each hard cut.
    const top = px(video.top);
    const tall = px(video.height);
    for (let x = 0; x < length; x += 1) {
      const colour = tintAt(clip, ((x + 0.5) / length) * duration) ?? [0.3, 0.3, 0.3];
      const peak = Math.max(...colour, 0.02);
      const gain = Math.min(4, 0.62 / peak);
      const [r, g, b] = colour.map((channel) => Math.round(Math.min(1, channel * gain) * 255));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(start + x, top, 1, tall);
    }
    const gap = Math.max(2, Math.round(px(0.008)));
    ctx.fillStyle = INK.ink;
    for (const [, to] of shotsOf(clip.cuts, duration).slice(0, -1)) ctx.fillRect(start + (to / duration) * length - gap / 2, top, gap, tall);
    // A1: the loudness, mirrored round the middle of the track; a flat line for a film without sound.
    const middle = px(sound.top + sound.height / 2);
    const half = px(sound.height / 2) - 2;
    if (!clip.sound || clip.wave.length === 0) {
      ctx.fillStyle = "rgba(236,231,222,0.3)";
      ctx.fillRect(start, middle - 1, length, 2);
      ctx.fillStyle = INK.smoke;
      ctx.font = label(px(0.08), fonts);
      ctx.fillText(words.silent.toUpperCase(), start + px(0.06), middle - px(0.04));
      return;
    }
    const columns = clip.wave.length;
    const step = length / columns;
    ctx.fillStyle = "rgba(236,231,222,0.78)";
    for (let column = 0; column < columns; column += 1) {
      const reach = Math.max(1, loudness(clip.wave, column) * half);
      ctx.fillRect(start + column * step, middle - reach, Math.max(1, step - 1), reach * 2);
    }
  }

  dispose(): void {
    this.frameRow.dispose();
    this.timeRow.dispose();
    this.playhead.geometry.dispose();
    this.playhead.material.dispose();
    this.ink.dispose();
    this.atlas.dispose();
    disposeWallText(this.near);
    disposeWallText(this.far);
  }
}

/**
 * The screen's light on the floor in front of it: a pool of the colour of what is on, strongest
 * at the foot of the screen and gone before the first row. Added to the floor, never drawn into
 * the depth: it is light, not a thing.
 */
export class ScreenSpill {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;

  constructor(west: number, z: number, floor: number, length: number, breadth: number) {
    const texture = paintedTexture(64, 128, (ctx, w, h) => {
      // Brightest along the near edge (the wall), in the middle of it; falling off into the room.
      const pool = ctx.createRadialGradient(0, h / 2, 0, 0, h / 2, w);
      pool.addColorStop(0, "rgba(255,255,255,1)");
      pool.addColorStop(0.35, "rgba(255,255,255,0.45)");
      pool.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = pool;
      ctx.setTransform(1, 0, 0, h / w / 1.6, 0, h / 2 - (h / 2) * (h / w / 1.6));
      ctx.fillRect(0, 0, w, h * 4);
    });
    this.mesh = new Mesh(
      new PlaneGeometry(length, breadth),
      new MeshBasicMaterial({ map: texture, color: 0x000000, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    this.mesh.name = "ScreenSpill";
    // Lying on the floor, its near edge at the wall.
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(west + length / 2, floor + 0.006, z);
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  /**
   * The colour on the floor: the screen's, as strongly as the room is dark. A film is mostly
   * night, and its average is darker than the light a lit screen throws: it is brought up
   * (CINEMA.gain at most) towards half white at its brightest channel.
   */
  update(tint: Color, strength: number): void {
    this.mesh.visible = strength > 0.002;
    const peak = Math.max(tint.r, tint.g, tint.b);
    const gain = peak > 0 ? Math.min(CINEMA.gain, 0.5 / peak) : 0;
    this.mesh.material.color.copy(tint).multiplyScalar(gain * strength * CINEMA.spill);
  }

  dispose(): void {
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
}

interface Poster {
  readonly slug: string;
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly still: Texture | null;
  readonly video: string | null;
}

/**
 * The posters of the foyer. Whoever stops at one sees its film start on it, with its sound — the
 * trailer is the film itself, and a film cut to its music is not seen without it (3 Dec 2026:
 * Rick took the silent posters for films without sound). The sound comes in as the film comes up
 * on the poster and goes the moment the visitor walks on; the poster comes back, and what was
 * fetched for it is let go. One at a time; none while a film is on the big screen, nor for a
 * visitor who asked for less motion. While a film is on, the posters dim, as a cinema's lights do.
 */
export class PosterReel {
  private readonly posters: Poster[] = [];
  private focus: Poster | null = null;
  private stood = 0;
  private video: HTMLVideoElement | null = null;
  private live: VideoTexture | null = null;
  /** 1 shows what the poster has up (its picture or its film), 0 is the bottom of a dip. */
  private dip = 1;
  /** Whether the film has come, and is what the poster is to show. */
  private wanted = false;
  /** The visitor's sound switch, off. */
  private silent = false;
  private unroute: (() => void) | null = null;

  constructor(
    private readonly still = false,
    private readonly route?: FilmRoute,
  ) {}

  /** The visitor's sound switch: a poster's film goes on playing, without its sound. */
  setSilent(silent: boolean): void {
    this.silent = silent;
    this.voice();
  }

  /** The film's sound: heard while its film is up on the poster the visitor stands at, and the switch is on. */
  private voice(): void {
    const video = this.video;
    if (!video) return;
    const up = this.wanted && this.live !== null && this.focus?.mesh.material.map === this.live;
    video.muted = this.silent || !up;
  }

  add(slug: string, mesh: Mesh<PlaneGeometry, MeshBasicMaterial>, picture: Texture | null, video: string | null): void {
    this.posters.push({ slug, mesh, still: picture, video });
  }

  /** Which poster is showing its film, or null: tests and tools read it. */
  get playing(): string | null {
    const poster = this.focus;
    return poster && this.live && poster.mesh.material.map === this.live ? poster.slug : null;
  }

  /** One frame. `focus` is the film whose poster the visitor stands at; `light` how bright the posters are (1 at rest). */
  update(delta: number, focus: string | null, light: number): void {
    const target = this.still || light < 0.99 ? null : (this.posters.find((poster) => poster.slug === focus && poster.video) ?? null);
    if (target !== this.focus) {
      // Walked on (or to another): its sound goes at once; back to the picture, then let the film go.
      this.wanted = false;
      this.voice();
      if (!this.live) this.forget(target);
      else if (this.dip === 0) this.forget(target);
    }
    if (target && target === this.focus) {
      this.stood += delta;
      if (!this.video && this.stood >= CINEMA.dwell && target.video) this.fetch(target);
      if (this.video && !this.wanted && this.video.readyState >= 2) this.wanted = true;
    }
    // The dip: down while what is up is not what is wanted, the swap at the bottom, back up.
    const poster = this.focus;
    if (poster) {
      const showsFilm = poster.mesh.material.map === this.live && this.live !== null;
      if (showsFilm !== this.wanted) {
        this.dip = Math.max(0, this.dip - delta / CINEMA.fade);
        if (this.dip === 0) {
          poster.mesh.material.map = this.wanted && this.live ? this.live : poster.still;
          poster.mesh.material.needsUpdate = true;
          // The film is up: from its start, and heard.
          if (this.wanted && this.video) {
            this.video.currentTime = 0;
            this.voice();
          }
          if (!this.wanted && this.focus !== target) this.forget(target);
        }
      } else this.dip = Math.min(1, this.dip + delta / CINEMA.fade);
    }
    for (const item of this.posters) {
      const own = item === this.focus ? 0.12 + 0.88 * this.dip : 1;
      item.mesh.material.color.setScalar(item.still || item.mesh.material.map ? CINEMA.level * own * light : 0.012);
    }
  }

  private fetch(poster: Poster): void {
    // Muted until it is up on the poster (`voice`); its sound goes the building's way, as the big screen's does.
    const video = filmElement(poster.video!, true, true);
    this.unroute = this.route?.(video) ?? null;
    video.play().catch(() => {});
    this.video = video;
    this.live = filmTexture(video);
  }

  /** Puts the poster that was up back on its picture, lets its film go, and turns to `next`. */
  private forget(next: Poster | null): void {
    const poster = this.focus;
    if (poster && poster.mesh.material.map !== poster.still) {
      poster.mesh.material.map = poster.still;
      poster.mesh.material.needsUpdate = true;
    }
    this.unroute?.();
    this.unroute = null;
    if (this.video) release(this.video);
    this.live?.dispose();
    this.video = null;
    this.live = null;
    this.focus = next;
    this.stood = 0;
    this.dip = 1;
    this.wanted = false;
  }

  dispose(): void {
    this.forget(null);
    this.posters.length = 0;
  }
}
