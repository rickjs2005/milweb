import { POINTS } from "./plan";
import type { Cloud } from "./shapes";

/**
 * The core's brain as its files have it (tools/neural/brain.mjs writes them): points spaced over the
 * surface of a real one, sampled once with a fixed seed from "Brain for Blender" by Anderson M.
 * Winkler (CC BY-SA 3.0; the files are under the same licence, and data/models.ts has the credit); a
 * dark body to stand under them; the six places of the projects; and the ways along the surface
 * between them. Read here into plain arrays: NeuralCore.ts draws them.
 *
 * The first file has the points of the usual quality; what the high one draws besides is in the
 * second, and is only fetched for it.
 */
export const BRAIN_URL = "/experiments/neural-cerebro.bin";
export const BRAIN_MORE_URL = "/experiments/neural-cerebro-mais.bin";

/** A solid under a shape's points: it hides their far side, and it is dark. */
export interface Body {
  readonly position: Float32Array;
  readonly index: Uint16Array;
}

/** A way along the brain's surface, for a spark: from the place of one project to another's, or (`to` null) to the foot of the stem. */
export interface Way {
  readonly from: number;
  readonly to: number | null;
  /** x, y, z a node. */
  readonly nodes: Float32Array;
}

export interface BrainData {
  readonly cloud: Cloud;
  readonly body: Body | null;
  readonly ways: readonly Way[];
}

const HEAD = 28;
const POINT = 10;

function magic(view: DataView, word: string): boolean {
  return view.byteLength >= 8 && [...word].every((letter, i) => view.getUint8(i) === letter.charCodeAt(0));
}

/** A direction from its two numbers (the octahedron unfolded on a square). */
function unfold(view: DataView, at: number, into: Float32Array, i: number): void {
  let x = view.getInt8(at) / 127;
  let y = view.getInt8(at + 1) / 127;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  const long = Math.hypot(x, y, z) || 1;
  into[i * 3] = x / long;
  into[i * 3 + 1] = y / long;
  into[i * 3 + 2] = z / long;
}

/** Reads the brain. `more` is the second file, or null. Throws on anything that is not one. */
export function parseBrain(buffer: ArrayBuffer, more: ArrayBuffer | null = null): BrainData {
  const view = new DataView(buffer);
  if (!magic(view, "NRL1") || buffer.byteLength < HEAD) throw new Error("neural: not a brain's file");
  const [own = 0, vertices = 0, triangles = 0, markCount = 0, wayCount = 0, nodes = 0] = [0, 1, 2, 3, 4, 5].map((i) => view.getUint32(4 + i * 4, true));
  const size = HEAD + own * POINT + vertices * 6 + triangles * 6 + markCount * 8 + wayCount * (2 + nodes * 6);
  if (buffer.byteLength !== size) throw new Error(`neural: the brain's file is ${buffer.byteLength} bytes, ${size} expected`);
  let extra: DataView | null = null;
  if (more) {
    extra = new DataView(more);
    if (!magic(extra, "NRL+") || more.byteLength !== 8 + extra.getUint32(4, true) * POINT) throw new Error("neural: not the rest of a brain's file");
  }
  const others = extra ? extra.getUint32(4, true) : 0;
  const count = own + others;
  const cloud = {
    count,
    position: new Float32Array(count * 3),
    normal: new Float32Array(count * 3),
    light: new Float32Array(count),
    part: new Uint8Array(count),
  };
  const read = (from: DataView, at: number, i: number) => {
    for (let k = 0; k < 3; k += 1) cloud.position[i * 3 + k] = from.getInt16(at + k * 2, true) / 32767;
    unfold(from, at + 6, cloud.normal, i);
    cloud.light[i] = from.getUint8(at + 8) / 255;
    cloud.part[i] = from.getUint8(at + 9);
  };
  for (let i = 0; i < own; i += 1) read(view, HEAD + i * POINT, i);
  if (extra) for (let i = 0; i < others; i += 1) read(extra, 8 + i * POINT, own + i);

  let at = HEAD + own * POINT;
  const body: Body = { position: new Float32Array(vertices * 3), index: new Uint16Array(triangles * 3) };
  for (let i = 0; i < vertices * 3; i += 1, at += 2) body.position[i] = view.getInt16(at, true) / 32767;
  for (let i = 0; i < triangles * 3; i += 1, at += 2) {
    const vertex = view.getUint16(at, true);
    if (vertex >= vertices) throw new Error("neural: a triangle to no vertex");
    body.index[i] = vertex;
  }
  const marks = { position: new Float32Array(markCount * 3), normal: new Float32Array(markCount * 3) };
  for (let i = 0; i < markCount; i += 1, at += 8) {
    for (let k = 0; k < 3; k += 1) marks.position[i * 3 + k] = view.getInt16(at + k * 2, true) / 32767;
    unfold(view, at + 6, marks.normal, i);
  }
  const ways: Way[] = [];
  for (let i = 0; i < wayCount; i += 1) {
    const to = view.getUint8(at + 1);
    const way = { from: view.getUint8(at), to: to === 255 ? null : to, nodes: new Float32Array(nodes * 3) };
    at += 2;
    for (let k = 0; k < nodes * 3; k += 1, at += 2) way.nodes[k] = view.getInt16(at, true) / 32767;
    if (way.from >= markCount || (way.to !== null && way.to >= markCount)) throw new Error("neural: a way from no place");
    ways.push(way);
  }
  return { cloud: { ...cloud, marks }, body, ways };
}

/** Fetches the brain, with as many points as `count` needs. Throws when it cannot be had (whoever asked has another: foldedBrain.ts). */
export async function loadBrain(count: number): Promise<BrainData> {
  const get = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.arrayBuffer();
  };
  const [first, more] = await Promise.all([get(BRAIN_URL), count > POINTS.medium ? get(BRAIN_MORE_URL).catch(() => null) : null]);
  return parseBrain(first, more);
}
