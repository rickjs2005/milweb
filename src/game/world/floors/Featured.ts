import { AdditiveBlending, type CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Texture, type VideoTexture } from "three";
import type { Seal } from "@/data/seals";
import { faceVector, type ExhibitSpot, type ScreenSpec } from "@/game/world/places";
import { body, fit, heading, INK, label, paintedTexture, track, wallText, wrap, type Fonts } from "@/game/world/text";
import { filmElement, filmTexture, release } from "./Cinema";
import { glowPicture } from "./MediaStudio";

/**
 * The featured project of the Projects floor (15 Dec 2026, the pilot of the 3D Projects
 * Experience): the piece that faces the lifts. Beside its screen, on the same face of the fin, a
 * plate says what it is — its name, its line, its seals, the light site's one line on it, what
 * kind of thing it is and what it was made with. Whoever stops at it sees the screen light up
 * round its edge and, a moment later, the site's own film play on it, without sound; when they
 * walk on, the screen goes back to its picture and the film is let go. Nothing is fetched for
 * somebody who only walks past, and a visitor who asked for less motion keeps the picture.
 */
export const FEATURED = {
  /** The plate: its size, and how far from the screen's panel it stands. */
  plate: { width: 1.62, height: 2.1, gap: 0.14 },
  /** How many pixels a metre the plate is painted at. */
  pixels: 360,
  /** Seconds stood at the screen before its film is fetched, and each way of the dip when the picture changes. */
  dwell: 0.9,
  fade: 0.3,
  /** How fast the glow follows the visitor (per second), and how far it reaches past the panel. */
  ease: 5,
  glow: 0.2,
} as const;

/** What the plate says: all of it already the piece's data, in the visitor's language. */
export interface PlateWords {
  /** "Projeto em destaque". */
  readonly over: string;
  readonly title: string;
  readonly tagline: string;
  readonly seals: readonly Seal[];
  readonly metric: string | null;
  readonly kind: string | null;
  readonly stack: readonly string[];
}

/** Where the plate hangs: on the face of the screen's spot, to the left of whoever faces the screen. */
export function platePlace(spot: ExhibitSpot, screen: ScreenSpec): { x: number; z: number; centre: number } {
  const [nx, nz] = faceVector(spot.face);
  const along = screen.panelWidth / 2 + FEATURED.plate.gap + FEATURED.plate.width / 2;
  // Facing the screen one looks against its normal: the left hand is (-nz, nx).
  return {
    x: spot.x - nz * along,
    z: spot.z + nx * along,
    centre: screen.centre + screen.panelHeight / 2 - FEATURED.plate.height / 2,
  };
}

/** The plate, painted on a clear ground: the fin's dark stone is its background. */
function plateTexture(words: PlateWords, fonts: Fonts): CanvasTexture {
  const { width, height } = FEATURED.plate;
  const px = (metres: number) => Math.round(metres * FEATURED.pixels);
  return paintedTexture(px(width), px(height), (ctx, w) => {
    const room = w;
    let y = px(0.1);
    ctx.fillStyle = INK.signal;
    ctx.font = label(px(0.056), fonts);
    track(ctx, px(0.012));
    ctx.fillText(words.over.toUpperCase(), 0, y);
    // The name, as big as fits.
    y += px(0.34);
    ctx.fillStyle = INK.paper;
    fit(ctx, words.title, room, px(0.27), px(0.13), (size) => heading(size, fonts));
    track(ctx, -px(0.004));
    ctx.fillText(words.title, 0, y);
    // Its line.
    y += px(0.2);
    ctx.font = body(px(0.07), fonts);
    track(ctx, 0);
    for (const line of wrap(ctx, words.tagline, room, 3)) {
      ctx.fillText(line, 0, y);
      y += px(0.095);
    }
    // Its seals, in a row that wraps.
    y += px(0.06);
    ctx.font = label(px(0.045), fonts);
    track(ctx, px(0.008));
    let x = 0;
    const tall = px(0.1);
    for (const seal of words.seals) {
      const text = seal.text.toUpperCase();
      const boxWidth = ctx.measureText(text).width + px(0.06);
      if (x > 0 && x + boxWidth > room) {
        x = 0;
        y += tall + px(0.04);
      }
      if (seal.tone === "client") {
        ctx.fillStyle = INK.signal;
        ctx.fillRect(x, y - tall + px(0.025), boxWidth, tall);
        ctx.fillStyle = INK.ink;
      } else {
        ctx.strokeStyle = seal.tone === "live" ? INK.signal : INK.smoke;
        ctx.lineWidth = Math.max(2, px(0.005));
        ctx.strokeRect(x, y - tall + px(0.025), boxWidth, tall);
        ctx.fillStyle = seal.tone === "live" ? INK.signal : INK.ash;
      }
      ctx.fillText(text, x + px(0.03), y - px(0.008));
      x += boxWidth + px(0.04);
    }
    y += px(0.06);
    // The light site's one line on it, and what kind of thing it is.
    if (words.metric) {
      y += px(0.09);
      ctx.fillStyle = INK.signal;
      ctx.font = label(px(0.054), fonts);
      track(ctx, px(0.004));
      for (const line of wrap(ctx, words.metric, room, 2)) {
        ctx.fillText(line, 0, y);
        y += px(0.08);
      }
    }
    if (words.kind) {
      y += px(0.06);
      ctx.fillStyle = INK.smoke;
      ctx.font = label(px(0.046), fonts);
      track(ctx, px(0.014));
      ctx.fillText(words.kind.toUpperCase(), 0, y);
    }
    // What it was made with.
    if (words.stack.length > 0) {
      y += px(0.14);
      ctx.font = label(px(0.05), fonts);
      track(ctx, px(0.004));
      x = 0;
      const chip = px(0.1);
      for (const item of words.stack) {
        const boxWidth = ctx.measureText(item).width + px(0.06);
        if (x > 0 && x + boxWidth > room) {
          x = 0;
          y += chip + px(0.04);
        }
        ctx.strokeStyle = "#3a352f";
        ctx.lineWidth = Math.max(2, px(0.005));
        ctx.strokeRect(x, y - chip + px(0.026), boxWidth, chip);
        ctx.fillStyle = INK.paper;
        ctx.fillText(item, x + px(0.03), y - px(0.006));
        x += boxWidth + px(0.04);
      }
    }
  });
}

/** Turns a flat thing to face the way a spot does, at (x, y, z), still from then on. */
function hang(mesh: Mesh, x: number, y: number, z: number, nx: number, nz: number): void {
  mesh.position.set(x, y, z);
  mesh.rotation.y = Math.atan2(nx, nz);
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
}

export class FeaturedStation {
  readonly root = new Group();
  private readonly plate: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly glow: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly textures: Texture[] = [];
  private weight = 0;
  private stood = 0;
  private video: HTMLVideoElement | null = null;
  private live: VideoTexture | null = null;
  /** 1 shows what the screen has up (its picture or its film), 0 is the bottom of a dip. */
  private dip = 1;
  private wanted = false;

  /**
   * @param slug the featured piece
   * @param screen its screen on the wall, as the floor made it; `level` is how bright a screen is
   * @param film the address of the site's film, or null (the screen then keeps its picture)
   */
  constructor(
    readonly slug: string,
    spot: ExhibitSpot,
    screenSpec: ScreenSpec,
    floorY: number,
    private readonly screen: Mesh<PlaneGeometry, MeshBasicMaterial>,
    private readonly still: Texture | null,
    private readonly film: string | null,
    private readonly level: number,
    words: PlateWords,
    fonts: Fonts,
    private readonly calm: boolean,
  ) {
    this.root.name = `Featured:${slug}`;
    const [nx, nz] = faceVector(spot.face);
    const place = platePlace(spot, screenSpec);
    const picture = plateTexture(words, fonts);
    this.textures.push(picture);
    this.plate = wallText(picture, FEATURED.plate.width, FEATURED.plate.height);
    this.plate.name = `Featured:${slug}:plate`;
    hang(this.plate, place.x + nx * 0.012, floorY + place.centre, place.z + nz * 0.012, nx, nz);
    // The glow, round the screen's panel, just over its face: nothing until somebody stops there.
    const ring = glowPicture(screenSpec.panelWidth, screenSpec.panelHeight, FEATURED.glow);
    this.textures.push(ring);
    this.glow = new Mesh(
      new PlaneGeometry(screenSpec.panelWidth + 2 * FEATURED.glow, screenSpec.panelHeight + 2 * FEATURED.glow),
      new MeshBasicMaterial({ map: ring, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: AdditiveBlending }),
    );
    this.glow.name = `Featured:${slug}:glow`;
    const out = screenSpec.proud + 0.004;
    hang(this.glow, spot.x + nx * out, floorY + screenSpec.centre, spot.z + nz * out, nx, nz);
    this.root.add(this.plate, this.glow);
  }

  /** The featured piece, while its film is up on its screen; null otherwise. Tests and tools read it. */
  get playing(): string | null {
    return this.live && this.screen.material.map === this.live ? this.slug : null;
  }

  /** How lit the glow is: 0 at rest, 1 with the visitor at the screen. */
  get lit(): number {
    return this.weight;
  }

  /** One frame. `focus` is whether the visitor stands at the screen, or has its project open. */
  update(delta: number, focus: boolean): void {
    // The glow follows the visitor.
    const step = 1 - Math.exp(-FEATURED.ease * delta);
    const wantedGlow = focus ? 1 : 0;
    if (this.weight !== wantedGlow) {
      this.weight += (wantedGlow - this.weight) * step;
      if (Math.abs(wantedGlow - this.weight) < 0.002) this.weight = wantedGlow;
      this.glow.material.opacity = this.weight * 0.85;
    }
    // The film: fetched once the visitor has stood there a moment, shown once it has frames.
    if (focus && !this.calm && this.film) {
      this.stood += delta;
      if (!this.video && this.stood >= FEATURED.dwell) this.fetch(this.film);
    } else {
      this.stood = 0;
    }
    this.wanted = focus && this.video !== null && this.video.readyState >= 2;
    const shows = this.live !== null && this.screen.material.map === this.live;
    if (shows !== this.wanted) {
      this.dip = Math.max(0, this.dip - delta / FEATURED.fade);
      if (this.dip === 0) {
        this.screen.material.map = this.wanted && this.live ? this.live : this.still;
        this.screen.material.needsUpdate = true;
        if (this.wanted && this.video) this.video.currentTime = 0;
      }
    } else {
      this.dip = Math.min(1, this.dip + delta / FEATURED.fade);
      // Walked on, and the picture is back: the film is let go.
      if (!focus && !shows && this.video && this.dip === 1) this.forget();
    }
    this.screen.material.color.setScalar(this.level * (0.12 + 0.88 * this.dip));
  }

  private fetch(src: string): void {
    const video = filmElement(src, true, true);
    video.play().catch(() => {});
    this.video = video;
    this.live = filmTexture(video);
  }

  private forget(): void {
    if (this.video) release(this.video);
    this.live?.dispose();
    this.video = null;
    this.live = null;
  }

  dispose(): void {
    if (this.screen.material.map === this.live) this.screen.material.map = this.still;
    this.forget();
    for (const texture of this.textures) texture.dispose();
    for (const mesh of [this.plate, this.glow]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.root.clear();
  }
}
