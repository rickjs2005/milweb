import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat, UnsignedByteType } from "three";

/**
 * The face of the Moon, drawn once as the page starts: a small map, not a download, and not
 * something for the sky's shader to work out (it did at first, and the graphics driver took most
 * of a second to build it). Some fifty pixels across on screen, it is the places of its seas that
 * say "Moon".
 */
export const MOON_MAP = 192;

/** The seas as we see them from here: centre, half-axes, how dark. In Moon radii, its north up. */
const SEAS: readonly (readonly [x: number, y: number, a: number, b: number, dark: number])[] = [
  [-0.3, 0.5, 0.33, 0.29, 0.92], // Imbrium
  [0.24, 0.43, 0.2, 0.18, 1], // Serenitatis
  [0.43, 0.13, 0.25, 0.19, 1], // Tranquillitatis
  [0.73, 0.29, 0.12, 0.085, 0.95], // Crisium
  [0.67, -0.11, 0.14, 0.21, 0.8], // Fecunditatis
  [0.47, -0.27, 0.11, 0.11, 0.75], // Nectaris
  [-0.63, 0.17, 0.25, 0.44, 0.85], // Procellarum
  [-0.57, -0.42, 0.13, 0.13, 0.85], // Humorum
  [-0.22, -0.34, 0.27, 0.18, 0.72], // Nubium
  [0.0, 0.8, 0.5, 0.055, 0.5], // Frigoris
];
/** How far the disc is turned from north up, in radians: it rises leaning. */
const LEAN = 0.42;
/** Where the Sun is, seen from the Moon: a day from full, one edge is going into the dusk. */
const SUN = [-0.3, 0.1, 0.95] as const;

const fract = (value: number) => value - Math.floor(value);
const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A repeatable 0..1 for a point of a lattice. */
function lattice(x: number, y: number, z: number): number {
  return fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
}

function noise(x: number, y: number, z: number): number {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [fx, fy, fz] = [ease(x - ix), ease(y - iy), ease(z - iz)];
  const row = (dy: number, dz: number) => mix(lattice(ix, iy + dy, iz + dz), lattice(ix + 1, iy + dy, iz + dz), fx);
  return mix(mix(row(0, 0), row(1, 0), fy), mix(row(0, 1), row(1, 1), fy), fz);
}

/** How bright the face is at (x, y), in Moon radii from its middle as it is seen in the sky: 0 to about 1.2. */
export function moonFace(x: number, y: number): number {
  const out = Math.hypot(x, y);
  // The map goes on past the edge as the edge is: the disc is cut out by the shader, not here.
  const held = out > 0.995 ? 0.995 / out : 1;
  const [cos, sin] = [Math.cos(LEAN), Math.sin(LEAN)];
  const mx = (x * cos + y * sin) * held;
  const my = (-x * sin + y * cos) * held;
  // On the ball, not on the picture of it: what is near the edge is seen at a slant.
  const depth = Math.sqrt(Math.max(0, 1 - mx * mx - my * my));
  const at = (scale: number, offset: number) => noise(mx * scale + offset, my * scale + offset, depth * scale + offset);

  const shoreX = at(4.5, 3) - 0.5 + (at(11, 7) - 0.5) * 0.5;
  const shoreY = at(4.5, 19) - 0.5 + (at(11, 31) - 0.5) * 0.5;
  let sea = 0;
  for (const [cx, cy, a, b, dark] of SEAS) {
    const reach = Math.hypot((mx + shoreX * 0.2 - cx) / a, (my + shoreY * 0.2 - cy) / b);
    sea = Math.max(sea, dark * (1 - smooth(0.62, 1.12, reach)));
  }
  const rough = at(17, 0) * 0.55 + at(34, 5) * 0.45;
  let face = mix(0.86 + 0.24 * rough, 0.3 + 0.14 * rough, sea);

  // Tycho, low on the face, and the rays thrown out of it.
  const [tx, ty] = [mx + 0.13, my + 0.68];
  const far = Math.hypot(tx, ty) + 1e-4;
  const ray = noise((tx / far) * 4.5 + 40, (ty / far) * 4.5 + 40, 2);
  face += 0.13 * smooth(0.6, 0.85, ray) * Math.exp(-far * 2.1) + 0.2 * smooth(0.09, 0.02, far);

  const length = Math.hypot(...SUN);
  const sun = (mx * SUN[0] + my * SUN[1] + depth * SUN[2]) / length;
  return face * (0.16 + 0.84 * smooth(-0.32, 0.42, sun)) * (0.86 + 0.14 * depth);
}

/** What the map's white stands for: the shader multiplies by it. */
export const MOON_MAP_PEAK = 1.3;

/** The face as a texture, middle at (0.5, 0.5) and edge to edge, with its smaller sizes for small screens. */
export function createMoonMap(): DataTexture {
  const data = new Uint8Array(MOON_MAP * MOON_MAP);
  for (let row = 0; row < MOON_MAP; row += 1) {
    for (let column = 0; column < MOON_MAP; column += 1) {
      const face = moonFace(((column + 0.5) / MOON_MAP) * 2 - 1, ((row + 0.5) / MOON_MAP) * 2 - 1);
      data[row * MOON_MAP + column] = Math.round(Math.min(1, face / MOON_MAP_PEAK) * 255);
    }
  }
  const texture = new DataTexture(data, MOON_MAP, MOON_MAP, RedFormat, UnsignedByteType);
  texture.name = "moon";
  texture.colorSpace = NoColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
