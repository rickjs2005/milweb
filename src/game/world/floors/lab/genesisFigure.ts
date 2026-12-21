/**
 * The figure of Project Genesis as the file has it (tools/genesis/figure.mjs writes it): points
 * spaced over a human body at rest, sampled once from a CC0 model with a fixed seed, the filaments
 * between some of them, and a small net of points in the head. Read here into plain arrays; the
 * chamber (Genesis.ts) draws them.
 */

/** What a point is: the body, the right hand (whole), or a part that thins out (the legs, the left forearm). */
export const FIGURE_PART = { body: 0, hand: 1, thinning: 2, rising: 3, net: 4 } as const;

export interface FigureData {
  /** x, y, z of each point, in metres: feet at y 0, facing +z, 1.7 m tall. */
  readonly points: Float32Array;
  /** How much of each point is drawn (0 to 1), and what it is (FIGURE_PART). */
  readonly alpha: Float32Array;
  readonly part: Float32Array;
  /** Pairs of points joined by a filament. */
  readonly filaments: Uint16Array;
  /** The net in the head, and its own pairs. */
  readonly net: Float32Array;
  readonly netFilaments: Uint16Array;
}

/** Reads the figure's file. Throws on anything that is not one. */
export function parseFigure(buffer: ArrayBuffer): FigureData {
  const view = new DataView(buffer);
  if (buffer.byteLength < 24) throw new Error("genesis: the figure's file is too short");
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== "GNS1") throw new Error("genesis: not a figure's file");
  const count = view.getUint32(4, true);
  const filamentCount = view.getUint32(8, true);
  const netCount = view.getUint32(12, true);
  const netFilamentCount = view.getUint32(16, true);
  const scale = view.getUint32(20, true) / 1e6;
  const size = 24 + count * 8 + filamentCount * 4 + netCount * 6 + netFilamentCount * 4;
  if (buffer.byteLength !== size) throw new Error(`genesis: the figure's file is ${buffer.byteLength} bytes, ${size} expected`);
  let at = 24;
  const points = new Float32Array(count * 3);
  const alpha = new Float32Array(count);
  const part = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    points[i * 3] = view.getInt16(at, true) * scale;
    points[i * 3 + 1] = view.getInt16(at + 2, true) * scale;
    points[i * 3 + 2] = view.getInt16(at + 4, true) * scale;
    alpha[i] = view.getUint8(at + 6) / 255;
    part[i] = view.getUint8(at + 7);
    at += 8;
  }
  const filaments = new Uint16Array(filamentCount * 2);
  for (let i = 0; i < filamentCount * 2; i += 1) {
    filaments[i] = view.getUint16(at, true);
    at += 2;
  }
  const net = new Float32Array(netCount * 3);
  for (let i = 0; i < netCount * 3; i += 1) {
    net[i] = view.getInt16(at, true) * scale;
    at += 2;
  }
  const netFilaments = new Uint16Array(netFilamentCount * 2);
  for (let i = 0; i < netFilamentCount * 2; i += 1) {
    netFilaments[i] = view.getUint16(at, true);
    at += 2;
  }
  for (const index of filaments) if (index >= count) throw new Error("genesis: a filament to no point");
  for (const index of netFilaments) if (index >= netCount) throw new Error("genesis: a filament of the net to no point");
  return { points, alpha, part, filaments, net, netFilaments };
}

/** Where the figure's file is served (the Lab's media are under /experiments: /lab is redirected). */
export const FIGURE_URL = "/experiments/genesis-figura.bin";

/** How many of the figure's points each quality draws (the file's points are shuffled: any first n cover the whole body). */
export const FIGURE_POINTS = { low: 1900, medium: 3300, high: 5200 } as const;
