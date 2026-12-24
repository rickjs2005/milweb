import { BufferAttribute, BufferGeometry, Color, MeshBasicMaterial, type Texture } from "three";
import type { Walk } from "@/data/portfolio";
import { loudness } from "@/game/world/floors/Cinema";
import { cellOf } from "./plan";

/**
 * Flat things drawn many at a time: a row of frames of the excerpt's sheet, a trace, marks. Each is one
 * mesh, one draw. A quad is given by its corners — lower left, lower right, upper right, upper left as
 * whoever reads it sees them.
 */
export type Corner = readonly [x: number, y: number, z: number];
export interface Quad {
  readonly at: readonly [Corner, Corner, Corner, Corner];
  /** The part of the picture it shows (lower left u, v; width, height), for a mesh with one. */
  readonly uv?: { readonly u: number; readonly v: number; readonly w: number; readonly h: number };
}

export function quads(list: readonly Quad[]): BufferGeometry {
  const positions = new Float32Array(list.length * 12);
  const uvs = new Float32Array(list.length * 8);
  const index: number[] = [];
  list.forEach(({ at, uv = { u: 0, v: 0, w: 1, h: 1 } }, n) => {
    at.forEach((corner, k) => positions.set(corner, n * 12 + k * 3));
    uvs.set([uv.u, uv.v, uv.u + uv.w, uv.v, uv.u + uv.w, uv.v + uv.h, uv.u, uv.v + uv.h], n * 8);
    const v = n * 4;
    index.push(v, v + 1, v + 2, v, v + 2, v + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

/** A frame's part of its sheet, a hair inside its edges so that its neighbours do not bleed in. */
export function frameUv(walk: Pick<Walk, "columns" | "rows">, frame: number): NonNullable<Quad["uv"]> {
  const { u, v, w, h } = cellOf(walk, frame);
  const [dx, dy] = [w * 0.012, h * 0.012];
  return { u: u + dx, v: v + dy, w: w - 2 * dx, h: h - 2 * dy };
}

/** The columns of a trace from one place to another: each its middle along and how far it reaches either way of the line (0 to 1). */
export function traceColumns(trace: string): { along: number; reach: number }[] {
  return Array.from(trace, (_, column) => ({ along: (column + 0.5) / trace.length, reach: loudness(trace, column) }));
}

/** What lies on the floor, or on another picture: never fights it for depth, never hides what stands on it. */
export function flat(color: string | number, order: number, map: Texture | null = null): MeshBasicMaterial {
  return new MeshBasicMaterial({
    map,
    color: new Color(color),
    toneMapped: false,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2 - order,
    polygonOffsetUnits: -4 - 2 * order,
  });
}
