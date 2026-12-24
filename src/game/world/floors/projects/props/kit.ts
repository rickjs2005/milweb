import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3, type Material, type Texture } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { StageWork } from "@/data/stage";
import type { Fonts } from "@/game/world/text";
import type { Locale } from "@/i18n/config";
import type { Sim } from "@/store/show";

/**
 * What every scene of the stage is made with. A scene is drawn as whoever faces it sees it: x to their right,
 * y up from the plinth's top, z towards them; the plinth is 5.3 m by 1.2, the panel stands behind z = 0.
 */
export const PLINTH = { half: 2.5, depth: 1.15 } as const;

/** What a scene is told each frame. */
export interface PropState {
  readonly step: number;
  readonly progress: number;
  readonly sim: Sim;
  readonly plan: boolean;
  readonly part: number | null;
  /** The work is open, and not only standing there. */
  readonly open: boolean;
}

export interface PropContext {
  readonly work: StageWork;
  readonly fonts: Fonts;
  readonly locale: Locale;
  readonly calm: boolean;
  /** Fetches a picture of the work; null when it does not come. */
  readonly load: (url: string) => Promise<Texture | null>;
}

export interface StageProp {
  readonly root: Group;
  /** What the scene itself paints for the panel, where the work has no picture of that moment; null for none. */
  readonly board?: () => Texture | null;
  /** How much the picture on the panel steps back for what stands before it (0 to 1). */
  readonly dim?: () => number;
  /** How much of the panel is under water (0 to 1). */
  readonly deep?: (state: PropState) => number;
  update(delta: number, state: PropState, time: number): void;
  dispose(): void;
}

/** A matt or polished thing, lit by the stage's lamps. */
export const stuff = (color: string | number, roughness = 0.7, metalness = 0, extra: Partial<{ emissive: string | number; glow: number; opacity: number; flat: boolean; vertex: boolean }> = {}): MeshStandardMaterial =>
  new MeshStandardMaterial({
    color, roughness, metalness, flatShading: extra.flat ?? false, vertexColors: extra.vertex ?? false,
    ...(extra.emissive !== undefined ? { emissive: new Color(extra.emissive), emissiveIntensity: extra.glow ?? 1 } : {}),
    ...(extra.opacity !== undefined ? { transparent: true, opacity: extra.opacity, depthWrite: false } : {}),
  });
/** Light, not a lit thing. */
export const glow = (color: string | number, strength = 1): MeshBasicMaterial => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), toneMapped: false });
/** A picture standing in the scene: its clear parts are clear. */
export const picture = (map: Texture | null, clear = true): MeshBasicMaterial => new MeshBasicMaterial({ map, transparent: clear, alphaTest: clear ? 0.02 : 0, side: DoubleSide, toneMapped: false, color: map ? 0xf2f2f2 : 0x1b1a19 });

/** A box of these sizes with its middle at (x, y, z), turned by (rx, ry, rz). */
export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): BufferGeometry {
  return new BoxGeometry(w, h, d).applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(1, 1, 1)));
}
/** A cylinder lying along z (a disc that faces the visitor), its middle at (x, y, z). */
export function disc(r: number, thick: number, x = 0, y = 0, z = 0, sides = 36, top = r): BufferGeometry {
  return new CylinderGeometry(top, r, thick, sides).rotateX(Math.PI / 2).translate(x, y, z);
}
/** Several solids as one thing: one draw. */
export function joined(parts: BufferGeometry[]): BufferGeometry {
  const plain = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const made = mergeGeometries(plain.map((part) => { for (const name of Object.keys(part.attributes)) if (!["position", "normal", "uv"].includes(name)) part.deleteAttribute(name); return part; }));
  for (const part of new Set([...parts, ...plain])) part.dispose();
  return made ?? new BufferGeometry();
}
export function solid(material: Material, ...parts: BufferGeometry[]): Mesh {
  const mesh = new Mesh(parts.length === 1 ? parts[0]! : joined(parts), material);
  mesh.name = "Prop";
  return mesh;
}
/** Many of one thing, each at its own place, turn and size. */
export function many(geometry: BufferGeometry, material: Material, places: readonly { x: number; y: number; z: number; turn?: number; size?: number | readonly [number, number, number] }[]): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, places.length);
  const [at, q, s] = [new Vector3(), new Quaternion(), new Vector3()];
  places.forEach(({ x, y, z, turn = 0, size = 1 }, index) => {
    q.setFromEuler(new Euler(0, turn, 0));
    if (typeof size === "number") s.setScalar(size);
    else s.set(...(size as [number, number, number]));
    mesh.setMatrixAt(index, new Matrix4().compose(at.set(x, y, z), q, s));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}
/** A picture on a stand: `width` metres wide, its foot at y. */
export function standing(map: Texture | null, width: number, height: number, clear = true): Mesh<PlaneGeometry, MeshBasicMaterial> {
  return new Mesh(new PlaneGeometry(width, height).translate(0, height / 2, 0), picture(map, clear));
}
export const shapeOf = (map: Texture): number => {
  if (typeof map.userData.shape === "number") return map.userData.shape;
  const image = map.image as { width?: number; height?: number } | null;
  return image?.width && image.height ? image.width / image.height : 1;
};

/** On its way from one value to another, at a pace; there at once for whoever asked for less motion. */
export const ease = (now: number, wanted: number, delta: number, pace: number, calm: boolean): number => (calm || Math.abs(wanted - now) < 0.0008 ? wanted : now + (wanted - now) * (1 - Math.exp(-pace * delta)));
export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
export const smooth = (value: number): number => { const t = clamp01(value); return t * t * (3 - 2 * t); };

/** Always the same draw for the same number: a scene looks alike each time it is set. */
export const noise = (seed: number): number => { const s = Math.sin(seed * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Lets go of everything a scene made: its shapes, its materials, and the pictures only it has. */
export function letGo(root: Group, shared: ReadonlySet<Texture> = new Set()): void {
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const map = (material as MeshBasicMaterial).map;
      if (map && !shared.has(map)) map.dispose();
      material.dispose();
    }
    (mesh as InstancedMesh).dispose?.();
  });
  root.clear();
}
