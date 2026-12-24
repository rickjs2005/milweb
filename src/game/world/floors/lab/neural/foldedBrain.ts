import type { BrainData, Way } from "./brainFile";
import { MARKS } from "./plan";
import { seeded, type Cloud } from "./shapes";

/**
 * A brain made of nothing but numbers, for when the sampled one cannot be had (its file did not
 * come): two hemispheres with a cleft between them, folds wound over them, a smaller cerebellum in
 * fine lines and a short stem. It is a drawing of one and not one; it keeps the core whole — the six
 * projects have their places in it, the spark its ways — where otherwise the pit would stand empty.
 */

const TAU = Math.PI * 2;
const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));

/** The folds at a way out from a hemisphere's middle: 1 along a crest, 0 at the bottom of a fold. */
function fold(x: number, y: number, z: number): number {
  // Slow waves push the lines about, so that they wind and meet as the real ones do.
  const u = x * 2.1 + 1.7 * Math.sin(z * 2.7 + 0.6) + 0.9 * Math.sin(y * 4.1);
  const v = y * 2.6 + 1.5 * Math.sin(x * 2.3 + z * 1.9) + 0.7 * Math.sin(z * 5.2 + 1.1);
  const w = z * 2.4 + 1.4 * Math.sin(y * 3.1 - 0.8) + 0.8 * Math.sin(x * 4.6 + 2.0);
  const line = Math.sin(u * 2.3 + v * 1.1) + Math.sin(v * 2.7 - w * 0.9) + Math.sin(w * 2.5 + u * 0.8);
  return clamp(Math.abs(line) / 1.5);
}

/** A point of a hemisphere's surface out along (x, y, z), its middle at the brain's; `side` 1 is the left one. */
function cortex(x: number, y: number, z: number, side: number): { at: [number, number, number]; crest: number } {
  const crest = fold(x * side, y, z);
  // Longer than tall, flat underneath, its front a little lower than its back.
  const flat = y < 0 ? 0.72 : 1;
  const r = 0.955 + 0.05 * crest;
  return { at: [side * 0.045 + x * 0.74 * r, 0.16 + y * 0.72 * flat * r - 0.05 * z, z * 0.97 * r], crest };
}

export function foldedBrain(count: number, seed = 0xf01d): BrainData {
  const random = seeded(seed);
  const cloud = { count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), light: new Float32Array(count), part: new Uint8Array(count) };
  const put = (i: number, at: readonly number[], n: readonly number[], light: number, part: number) => {
    const long = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
    for (let k = 0; k < 3; k += 1) {
      cloud.position[i * 3 + k] = at[k]!;
      cloud.normal[i * 3 + k] = n[k]! / long;
    }
    cloud.light[i] = clamp(light);
    cloud.part[i] = part;
  };
  for (let i = 0; i < count; i += 1) {
    const kind = (i * 0.7548776662466927) % 1;
    if (kind < 0.86) {
      const side = i % 2 === 0 ? 1 : -1;
      for (let tries = 0; ; tries += 1) {
        // Evenly over a ball, as a way out from the middle.
        const z = random() * 2 - 1;
        const turn = random() * TAU;
        const s = Math.sqrt(1 - z * z);
        const [x, y] = [Math.cos(turn) * s, Math.sin(turn) * s];
        // The two halves face each other flat, and nothing is drawn there.
        if (x * side < 0.06) continue;
        const { at, crest } = cortex(x, y, z, side);
        if (tries < 12 && random() > Math.pow(crest, 1.6) * 1.15) continue;
        put(i, at, [x / 0.74, y / 0.72, z], 0.1 + 0.9 * crest, side > 0 ? 0 : 1);
        break;
      }
    } else if (kind < 0.96) {
      // The cerebellum: lines that leave its stalk and fan out behind it.
      const line = Math.floor(random() * 17);
      const a = -2.75 + (line / 16) * 2.5;
      const across = (random() * 2 - 1) * 0.9;
      const [y, z] = [Math.sin(a), Math.cos(a)];
      const s = Math.sqrt(Math.max(0, 1 - across * across));
      put(i, [across * 0.52, -0.38 + y * 0.27 * s, -0.56 - Math.abs(z) * 0.34 * s], [across, y * s, -Math.abs(z) * s], 0.45 + 0.5 * random(), 2);
    } else {
      const t = random();
      const a = (Math.floor(random() * 14) / 14) * TAU;
      const r = 0.115 - 0.05 * t;
      put(i, [Math.cos(a) * r, -0.42 - 0.4 * t, -0.4 - 0.1 * t + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], 0.3 + 0.35 * random(), 3);
    }
  }

  // The six places, about where the sampled brain has them, and the ways between: arcs over the surface.
  const outs = [[0.58, -0.1, 0.74], [0.44, 0.44, 0.74], [0.8, 0.5, 0.06], [0.5, 0.75, -0.5], [0.55, 0.12, -0.8], [0.95, -0.2, -0.06]] as const;
  const marks = { position: new Float32Array(MARKS * 3), normal: new Float32Array(MARKS * 3) };
  const unit = (v: readonly number[]) => {
    const long = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
    return v.map((value) => value / long) as [number, number, number];
  };
  outs.forEach((out, i) => {
    const n = unit(out);
    marks.position.set(cortex(...n, 1).at, i * 3);
    marks.normal.set(n, i * 3);
  });
  const NODES = 28;
  const foot = [0, -0.82, -0.5] as const;
  const way = (from: number, to: number | null): Way => {
    const nodes = new Float32Array(NODES * 3);
    for (let k = 0; k < NODES; k += 1) {
      const t = k / (NODES - 1);
      if (to === null && t > 0.55) {
        const s = (t - 0.55) / 0.45;
        nodes.set([0.12 * (1 - s), -0.36 + (foot[1] + 0.36) * s, -0.42 + (foot[2] + 0.42) * s], k * 3);
        continue;
      }
      const aim = to === null ? ([0.4, -0.75, -0.35] as const) : outs[to]!;
      const s = to === null ? t / 0.55 : t;
      nodes.set(cortex(...unit(outs[from]!.map((value, axis) => value + (aim[axis]! - value) * s)), 1).at, k * 3);
    }
    return { from, to, nodes };
  };
  const links: readonly (readonly [number, number | null])[] = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 1], [2, 5], [1, 3], [5, null], [3, null]];
  return { cloud: { ...cloud, marks } satisfies Cloud, body: null, ways: links.map(([from, to]) => way(from, to)) };
}
