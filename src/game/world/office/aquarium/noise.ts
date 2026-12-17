import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from "three";

/**
 * The noise the aquarium is made with. On the CPU, once, when the floor comes: value noise in
 * three dimensions shapes the rock and colours the sand. And one small texture the GPU reads
 * every frame, made here rather than downloaded: four patterns that repeat without a seam, one
 * to a channel —
 *
 *   r, a   two nets of caustic light (the edges of cells of two sizes): the shaders take the
 *          lesser of the two as they slide over each other, which is how light under rippled
 *          water moves
 *   g      soft cloudy noise: what a surface has that is finer than its vertices
 *   b      grain: sand, the pores of rock
 */

/** 0..1 for a point of the integer lattice. */
function lattice(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x | 0, 374_761_393) ^ Math.imul(y | 0, 668_265_263) ^ Math.imul(z | 0, 1_274_126_177) ^ Math.imul(seed | 0, 1_442_695_041);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  h ^= h >>> 16;
  return (h >>> 0) / 4_294_967_296;
}

const fade = (t: number): number => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Value noise in three dimensions, -1..1. */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const w = fade(z - zi);
  const at = (dx: number, dy: number, dz: number) => lattice(xi + dx, yi + dy, zi + dz, seed);
  const near = mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v);
  const far = mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v);
  return mix(near, far, w) * 2 - 1;
}

/** Octaves of `noise3`, each twice as fine and half as strong: about -1..1. */
export function fbm3(x: number, y: number, z: number, octaves = 3, seed = 0): number {
  let sum = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let norm = 0;
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += amplitude * noise3(x * frequency, y * frequency, z * frequency, seed + octave * 31);
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return sum / norm;
}

/** Value noise in two dimensions that repeats every `period` units, 0..1. */
function periodic(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const wrap = (value: number) => ((value % period) + period) % period;
  const at = (dx: number, dy: number) => lattice(wrap(xi + dx), wrap(yi + dy), 0, seed);
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
}

/**
 * How near a point of the unit square is to the edge between two cells of a tiling of `cells`
 * by `cells` cells, each with a point of its own somewhere in it: 1 on an edge, falling away
 * softly into each cell. The square repeats without a seam.
 */
function cellEdges(u: number, v: number, cells: number, seed: number, softness: number): number {
  const px = u * cells;
  const py = v * cells;
  const cx = Math.floor(px);
  const cy = Math.floor(py);
  let first = Infinity;
  let second = Infinity;
  for (let j = -1; j <= 1; j += 1) {
    for (let i = -1; i <= 1; i += 1) {
      const gx = cx + i;
      const gy = cy + j;
      const wx = ((gx % cells) + cells) % cells;
      const wy = ((gy % cells) + cells) % cells;
      const fx = gx + 0.15 + 0.7 * lattice(wx, wy, 1, seed);
      const fy = gy + 0.15 + 0.7 * lattice(wx, wy, 2, seed);
      const d = Math.hypot(px - fx, py - fy);
      if (d < first) {
        second = first;
        first = d;
      } else if (d < second) {
        second = d;
      }
    }
  }
  const gap = (second - first) / softness;
  return Math.exp(-gap * gap);
}

/** Edge of the texture, in pixels. */
export const OPTICS_SIZE = 128;

/** The four patterns, as bytes (r, g, b, a for each pixel, row by row). Pure: tests read it. */
export function opticsPixels(size = OPTICS_SIZE): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)));
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const caustic = cellEdges(u, v, 5, 11, 0.2);
      const other = cellEdges(u, v, 7, 23, 0.18);
      let cloud = 0;
      let weight = 0;
      for (let octave = 0; octave < 4; octave += 1) {
        const period = 4 << octave;
        const amplitude = 1 / (1 << octave);
        cloud += amplitude * periodic(u * period, v * period, period, 41 + octave);
        weight += amplitude;
      }
      const grain = 0.6 * periodic(u * 64, v * 64, 64, 53) + 0.4 * lattice(x, y, 3, 59);
      const index = (y * size + x) * 4;
      data[index] = byte(caustic);
      data[index + 1] = byte(cloud / weight);
      data[index + 2] = byte(grain);
      data[index + 3] = byte(other);
    }
  }
  return data;
}

/** The texture itself: repeating, filtered, with mipmaps (a far tank reads the patterns averaged). */
export function opticsTexture(): DataTexture {
  const texture = new DataTexture(opticsPixels(), OPTICS_SIZE, OPTICS_SIZE, RGBAFormat, UnsignedByteType);
  texture.name = "AquariumOptics";
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}
