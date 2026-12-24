import { AdditiveBlending, Color, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, VideoTexture, type Texture } from "three";
import { tintAt, type Clip } from "@/data/portfolio";
import type { WallField } from "@/game/world/places";
import { paintedTexture } from "@/game/world/text";
import { filmClock } from "./film";

export * from "./film";

/**
 * The big screen of the media floor and what it does to the room (since 22 Dec 2026 a studio's: the
 * words and the counters that stood on either side of it are gone, and what they said of a film is in
 * the bar of whoever watches it). It rests on a clean frame of the film the room is about; walked
 * through, it shows the frames of the excerpt as the visitor goes along the strip on the floor
 * (studio/), and, once they stop, the film itself at that very moment; asked, it plays a film with its
 * sound, the lights going down and coming up again when it ends, its light on the floor before it.
 */
export const CINEMA = {
  /** How much of its own light the room keeps while a film plays (1 is as baked). */
  dark: 0.3,
  /** How fast the lights go down, and come up again: levels a second. */
  down: 0.55,
  up: 1.2,
  /** How bright the room's other pictures are while a film plays, against at rest. */
  pictures: 0.4,
  /** How strongly the screen lights the floor in front of it: at rest, and in the dark. */
  spill: { rest: 0.16, dark: 0.5 },
  /** How fast the light on the floor follows the film's colour (measured from its file: Clip.tint). */
  follow: 4,
  /** A film is mostly night: its colour is brought up this many times at most, towards half white at its brightest. */
  gain: 4,
  /** The screen's own level: a little under full white, like every screen of the building. */
  level: 0.94,
} as const;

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
export function filmElement(src: string, muted: boolean, loop: boolean, preload: "auto" | "metadata" = "auto"): HTMLVideoElement {
  const video = document.createElement("video");
  video.preload = preload;
  video.src = src;
  video.loop = loop;
  video.muted = muted;
  video.playsInline = true;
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

/** The largest a picture of this shape is inside a field, in metres: whole, never cropped, never stretched. */
export function fitted(field: { readonly width: number; readonly height: number }, wide: boolean): { width: number; height: number } {
  const shape = wide ? 16 / 9 : 9 / 16;
  return field.width / field.height > shape ? { width: field.height * shape, height: field.height } : { width: field.width, height: field.width / shape };
}

/** How long a visitor has been still (seconds) before the film is asked for the moment they stopped at. */
export const SETTLE = 0.22;

/**
 * The big screen. One picture at a time: a still of the film the room is about; a frame of the
 * excerpt's sheet, while somebody goes through it; the film's own frame, once they have stopped; or
 * the film playing, to its end — and it says so, for the programme to go on. There is one film
 * element at most: the one held at a moment is the one that plays from it.
 */
export class BigScreen {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** The colour of what is on, as its file measured it: what the screen throws into the room. */
  readonly tint = new Color(0, 0, 0);
  playing: string | null = null;

  private video: HTMLVideoElement | null = null;
  private film: VideoTexture | null = null;
  /** Whose element that is, playing or held. */
  private owner: Clip | null = null;
  /** The held element shows the very moment asked for. */
  private landed = false;
  private asked = -1;
  private silent = false;
  /** The editing desk's switch as last heard; and whether the browser would not let the film be heard. */
  private deskMute = false;
  private refused = false;
  private paused = false;
  private unroute: (() => void) | null = null;
  private clip: Clip | null = null;
  private still: Texture | null = null;
  private stillWide = true;
  /** A picture that is no film's, up for a moment in place of whatever the screen shows. */
  private guest: Texture | null = null;
  private time = 0;
  private readonly read = new Color();

  constructor(
    private readonly field: WallField,
    private readonly route: FilmRoute | undefined,
    private readonly ended: () => void,
    /** The browser would not play it, with its sound or without: it is held at its start. */
    private readonly refusedToPlay: () => void = () => {},
  ) {
    this.mesh = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0x000000, toneMapped: false }));
    this.mesh.name = "BigScreen";
    this.shape(true);
  }

  /** The picture the screen rests on, of `clip`. */
  rest(clip: Clip, picture: Texture | null): void {
    this.still = picture;
    this.stillWide = clip.wide;
    if (this.playing || this.guest) return;
    this.clip = clip;
    this.time = 0;
    this.put(picture, clip.wide);
  }

  /** Puts up a picture that is no film's (the scene directed in the set), or, with null, takes it down: the screen is at rest again. */
  exhibit(picture: Texture | null): void {
    if (this.playing || this.guest === picture) return;
    this.guest = picture;
    if (picture) this.put(picture, true);
    else {
      this.asked = -1;
      this.landed = false;
      this.put(this.still, this.stillWide);
    }
  }

  /** Shows a frame of the excerpt (a cell of its sheet) of `clip`, at `time`: at once, whatever the film's file is doing. */
  scrub(clip: Clip, time: number, frame: Texture): void {
    if (this.playing || this.guest) return;
    this.clip = clip;
    this.time = time;
    this.asked = -1;
    this.landed = false;
    this.put(frame, clip.wide);
  }

  /**
   * The visitor has stopped at `time`: the film itself is asked for that moment, once. Its element is
   * made now if there is none, with only its measures; it is sought when they have come, and its frame
   * goes up when it is there. Until then, and if it never comes, the sheet's frame stays.
   */
  settle(clip: Clip, time: number): void {
    if (this.playing || this.guest || !clip.video || this.asked === time) return;
    this.asked = time;
    this.landed = false;
    if (this.owner !== clip) {
      this.letGo();
      this.make(clip, "metadata");
    }
    const video = this.video!;
    const go = () => {
      if (this.video !== video || this.playing || this.asked !== time) return;
      const land = () => {
        if (this.video !== video || this.playing || this.guest || this.asked !== time || !this.film) return;
        this.landed = true;
        this.film.needsUpdate = true;
        this.put(this.film, clip.wide);
      };
      video.addEventListener("seeked", land, { once: true });
      video.currentTime = time;
    };
    if (video.readyState >= 1) go();
    else video.addEventListener("loadedmetadata", go, { once: true });
  }

  /** Whether the film's own frame is up at the moment the visitor stopped at. */
  get settled(): boolean {
    return this.landed;
  }

  /** Puts a film on, from `from` seconds in, with its sound (where the visitor's switch and the browser allow it). */
  play(clip: Clip, from = 0): void {
    if (!clip.video || this.playing === clip.slug) return;
    if (this.playing) this.stop();
    if (this.owner !== clip) {
      this.letGo();
      this.make(clip, "auto");
    }
    const video = this.video!;
    this.playing = clip.slug;
    this.guest = null;
    this.clip = clip;
    this.landed = false;
    filmClock.slug = clip.slug;
    filmClock.time = from;
    filmClock.duration = clip.duration ?? 0;
    // Where it starts is asked of it like any other moment: `update` sends it there once its measures are in.
    filmClock.seek = Math.abs(video.currentTime - from) > 0.05 ? from : null;
    video.preload = "auto";
    video.volume = 0.9;
    this.deskMute = filmClock.mute;
    this.refused = false;
    this.voice();
    this.unroute = this.route?.(video) ?? null;
    // The visitor asked for it with a key or a tap, so sound is allowed; where the browser
    // still says no, the film plays without it rather than not at all.
    if (!this.paused) this.run(video);
    this.put(this.film, clip.wide);
  }

  /** Sets it going. A film held again before it had begun was not refused: it is left as it is. */
  private run(video: HTMLVideoElement): void {
    const mine = () => this.video === video && this.playing !== null && !this.paused;
    video
      .play()
      .catch(() => {
        if (!mine()) return;
        this.refused = true;
        video.muted = true;
        return video.play();
      })
      .catch(() => {
        if (mine()) this.refusedToPlay();
      });
  }

  private make(clip: Clip, preload: "metadata" | "auto"): void {
    const video = filmElement(clip.video!, true, false, preload);
    video.addEventListener("ended", () => {
      if (this.video === video && this.playing) this.ended();
    });
    this.video = video;
    this.film = filmTexture(video);
    this.owner = clip;
  }

  /** A picture on the screen, whole and in its own shape. */
  private put(picture: Texture | null, wide: boolean): void {
    const { material } = this.mesh;
    if (material.map !== picture) {
      material.map = picture;
      material.needsUpdate = true;
    }
    material.color.setScalar(picture ? CINEMA.level : 0);
    this.shape(wide);
  }

  /** The mesh stands still (its matrix is set by hand), so it is set again. */
  private shape(wide: boolean): void {
    const { width, height } = fitted(this.field, wide);
    this.mesh.scale.set(width, height, 1);
    this.mesh.updateMatrix();
  }

  /** What the screen shows now, for the editing desk: whose picture, how far into it, and the picture itself. */
  get showing(): { clip: Clip | null; time: number; picture: Texture | null } {
    return { clip: this.clip, time: this.playing && this.video ? this.video.currentTime : this.time, picture: this.mesh.material.map };
  }

  /** The screen's picture's size now, in metres. */
  get size(): { width: number; height: number } {
    return { width: this.mesh.scale.x, height: this.mesh.scale.y };
  }

  /** Holds the film where it is, or lets it go on. */
  hold(held: boolean): void {
    this.paused = held;
    if (!this.video || !this.playing) return;
    if (held) this.video.pause();
    else this.run(this.video);
  }

  /** The visitor's sound switch: a film goes on playing, without its sound. */
  setSilent(silent: boolean): void {
    this.silent = silent;
    this.refused = false;
    this.voice();
  }

  private voice(): void {
    if (this.video) this.video.muted = this.silent || this.deskMute || this.refused || !this.playing;
  }

  /** The film playing ends: the screen keeps the moment it was left at, from `frame` (its sheet's), or rests on its still. */
  stop(frame: Texture | null = null): void {
    if (!this.playing) return;
    this.time = this.video?.currentTime ?? 0;
    const clip = this.clip;
    this.letGo();
    this.playing = null;
    this.asked = -1;
    filmClock.slug = null;
    filmClock.time = 0;
    filmClock.duration = 0;
    filmClock.seek = null;
    filmClock.loop = null;
    filmClock.mute = false;
    if (frame && clip) this.put(frame, clip.wide);
    else this.put(this.still, this.stillWide);
  }

  /** Lets the film's element go, with what it had fetched. */
  private letGo(): void {
    this.unroute?.();
    this.unroute = null;
    if (this.video) release(this.video);
    if (this.film && this.mesh.material.map === this.film) this.put(this.still, this.stillWide);
    this.film?.dispose();
    this.video = null;
    this.film = null;
    this.owner = null;
    this.landed = false;
  }

  /** One frame: the film's clock, and the colour of what is on. */
  update(delta: number): void {
    const video = this.video;
    if (video && this.playing) {
      const { loop } = filmClock;
      if (loop && filmClock.seek === null && (video.currentTime >= loop.to || video.currentTime < loop.from - 0.25)) filmClock.seek = loop.from;
      // Kept until the film's measures have come: before that there is nowhere to go to.
      if (filmClock.seek !== null && Number.isFinite(video.duration)) {
        video.currentTime = Math.min(Math.max(0, filmClock.seek), video.duration - 0.05);
        filmClock.time = video.currentTime;
        filmClock.seek = null;
      } else if (filmClock.seek === null) filmClock.time = video.currentTime;
      if (Number.isFinite(video.duration) && video.duration > 0) filmClock.duration = video.duration;
      if (filmClock.mute !== this.deskMute) {
        this.deskMute = filmClock.mute;
        this.refused = false;
        this.voice();
      }
      this.time = filmClock.time;
    }
    const colour = this.clip ? tintAt(this.clip, this.time) : null;
    if (colour) this.read.setRGB(colour[0], colour[1], colour[2], SRGBColorSpace);
    this.tint.lerp(this.read, Math.min(1, CINEMA.follow * delta));
  }

  dispose(): void {
    this.stop();
    this.letGo();
    // The pictures are the studio's: whoever fetched them lets them go.
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
}

/**
 * The screen's light on the floor in front of it: a pool of the colour of what is on, strongest
 * at the foot of the screen and gone a few steps into the room. Added to the floor, never drawn into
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
    this.mesh.material.color.copy(tint).multiplyScalar(gain * strength);
  }

  dispose(): void {
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
}
