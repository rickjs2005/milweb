import {
  CanvasTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";

/**
 * Words on the building's walls. Nothing in the 3D model or its baked light is text (except
 * the name on the plaza): every word is painted here, at run time, in the visitor's language
 * and in the site's own typefaces, on a canvas that becomes a texture.
 */
export interface Fonts {
  /** The site's sans, as a CSS family list. Its wide, heavy cut is the brand's voice. */
  readonly display: string;
  readonly mono: string;
}

/** The interface's colours, for paint. */
export const INK = { paper: "#ece7de", ash: "#b0aaa0", smoke: "#77716a", signal: "#ff4f00", ink: "#161514", graphite: "#4a4641" } as const;

/** The typefaces the page loaded (next/font names them through CSS variables on <html>). */
export function siteFonts(): Fonts {
  const style = getComputedStyle(document.documentElement);
  const family = (variable: string, fallback: string) => style.getPropertyValue(variable).trim() || fallback;
  return {
    display: `${family("--font-archivo", "Archivo")}, system-ui, sans-serif`,
    mono: `${family("--font-jetbrains", "ui-monospace")}, ui-monospace, monospace`,
  };
}

/** A canvas does not wait for a web font: ask for the cuts a painting uses before painting. */
export async function fontsReady(fonts: Fonts): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.allSettled([
    document.fonts.load(heading(48, fonts)),
    document.fonts.load(body(24, fonts)),
    document.fonts.load(label(20, fonts)),
  ]);
}

/** The wide, heavy cut: names and numbers. */
export const heading = (size: number, fonts: Fonts): string => `800 expanded ${size}px ${fonts.display}`;
/** Running text. */
export const body = (size: number, fonts: Fonts, weight = 400): string => `${weight} ${size}px ${fonts.display}`;
/** Small capitals in the monospace: labels, as in the interface. */
export const label = (size: number, fonts: Fonts): string => `500 ${size}px ${fonts.mono}`;

type Context = CanvasRenderingContext2D;

/** Letter-spacing where the browser's canvas has it (all current ones do); a no-op elsewhere. */
export function track(ctx: Context, pixels: number): void {
  if ("letterSpacing" in ctx) (ctx as Context & { letterSpacing: string }).letterSpacing = `${pixels}px`;
}

/** Breaks a sentence into lines no wider than `maxWidth`, with the context's current font. */
export function wrap(ctx: Context, text: string, maxWidth: number, maxLines = Infinity): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1]!.replace(/[\s.,;:·–—-]+$/, "")}…`;
  return kept;
}

/** The largest size (down to `min`) at which `text` fits `maxWidth` with the font `at` builds. */
export function fit(ctx: Context, text: string, maxWidth: number, max: number, min: number, at: (size: number) => string): number {
  let size = max;
  for (; size > min; size -= 2) {
    ctx.font = at(size);
    if (ctx.measureText(text).width <= maxWidth) break;
  }
  ctx.font = at(size);
  return size;
}

/** A transparent canvas, painted once, as a texture. */
export function paintedTexture(width: number, height: number, paint: (ctx: Context, width: number, height: number) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser gave no 2D canvas to write on.");
  ctx.textBaseline = "alphabetic";
  paint(ctx, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  return texture;
}

/** Paints a texture again from nothing (a sign whose content changes: the lifts' stop). */
export function repaint(texture: CanvasTexture, paint: (ctx: Context, width: number, height: number) => void): void {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  paint(ctx, canvas.width, canvas.height);
  texture.needsUpdate = true;
}

/**
 * A painted texture standing on a wall: `width` × `height` metres, lit by nothing (the words
 * are their own light, like the letters outside), a hair proud of whatever is behind it.
 */
export function wallText(texture: CanvasTexture, width: number, height: number): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const material = new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new Mesh(new PlaneGeometry(width, height), material);
  mesh.renderOrder = 3;
  return mesh;
}

/** Frees a wallText's GPU side. */
export function disposeWallText(mesh: Mesh<PlaneGeometry, MeshBasicMaterial>): void {
  mesh.material.map?.dispose();
  mesh.material.dispose();
  mesh.geometry.dispose();
}
