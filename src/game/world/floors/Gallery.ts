import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { glowPicture } from "./MediaStudio";
import type { ExteriorMaterials } from "@/game/world/exterior/materials";
import type { LightRole, SurfaceName } from "@/game/world/exterior/contract";
import { faceVector, screenAt, type ExhibitSpot, type FloorId, type ScreenSpec } from "@/game/world/places";

/**
 * How a floor is lit and coloured beyond its bake (15 Dec 2026, the arrival of the 3D Projects
 * Experience: Rick sent two pictures — a dark gallery of floating screens with lines of orange
 * light, and the Projects floor itself redrawn that way — for "a chegada" of the Projects floor).
 * The building's lightmap stays as it was baked: the floor's stone is made darker (its albedo,
 * which a bake does not need), the baked light is turned down, and the strips of light that
 * throw it are drawn in the one colour. The screens are lamps of their own and keep their light;
 * the floor mirrors (floors.json, `mirror`). Nothing of the architecture changes.
 */
export interface FloorMood {
  /** How much of each surface's own colour is left (1 as baked). */
  readonly tint: Partial<Record<SurfaceName, number>>;
  /** How much of the baked light is left, 0..1. */
  readonly power: number;
  /** Strips drawn in the one colour, and how bright (a multiplier of it, scene-linear). */
  readonly strips: Partial<Record<LightRole, number>>;
}

/** The one colour of the identity, as the strips draw it (the interface's signal). */
const SIGNAL = new Color("#ff4f00");

export const MOODS: Partial<Record<FloorId, FloorMood>> = {
  projects: {
    tint: { concrete: 0.13, terrace: 0.16, plaster: 0.22, rug: 0.3, paving: 0.2 },
    power: 0.5,
    strips: { light_cove: 5, light_line: 6, light_ground: 2.4 },
  },
};

/** Whether a floor's walls are pale enough for dark words on them: a darkened floor's are not. */
export const paleWalls = (id: FloorId, walls: "concrete" | "blackstone"): boolean => walls === "concrete" && !MOODS[id];

/** Gives a floor its mood: darker stone, less of the baked light, strips in the one colour. */
export function applyMood(materials: ExteriorMaterials, mood: FloorMood): void {
  for (const [name, left] of Object.entries(mood.tint) as [SurfaceName, number][]) materials.surfaces[name].color.multiplyScalar(left);
  materials.setPower(mood.power);
  for (const [role, strength] of Object.entries(mood.strips) as [LightRole, number][]) materials.lights[role].color.copy(SIGNAL).multiplyScalar(strength);
}

/** The stations of a darkened floor, lit as works in a gallery: what each one gets, in metres. */
export const STATIONS = {
  /** The line of the one colour on the floor at the foot of each screen's wall: how far out, how thick, how much longer than the panel. */
  line: { out: 0.14, width: 0.03, extra: 0.4, strength: 2.2 },
  /** The pool of light on the floor in front of it: how deep, how much wider than the panel, how bright. */
  pool: { depth: 1.6, extra: 1.0, strength: 0.55 },
  /** The glow round each screen (the featured one has its own): how far past the screen, at rest and with the visitor there. */
  ring: { margin: 0.16, rest: 0.22, near: 1 },
  /** How fast a station's glow follows the visitor (per second). */
  ease: 5,
} as const;

/** A pool of light, painted: brightest at its back edge (the wall), fading out into the room and to its sides. */
function poolPicture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const along = ctx.createLinearGradient(0, 0, 0, canvas.height);
  along.addColorStop(0, "rgba(255,255,255,1)");
  along.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = along;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Its sides fade too.
  ctx.globalCompositeOperation = "destination-in";
  const across = ctx.createLinearGradient(0, 0, canvas.width, 0);
  across.addColorStop(0, "rgba(0,0,0,0)");
  across.addColorStop(0.25, "rgba(0,0,0,1)");
  across.addColorStop(0.75, "rgba(0,0,0,1)");
  across.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * The stations of a darkened floor (the Projects floor), lit as works in a gallery and displays
 * in a showroom — Rick's choice of 15 Dec 2026: "Museu Digital + Showroom Tecnológico + Sala de
 * Apresentação". At the foot of each screen's wall a line of the one colour lies on the floor,
 * with a pool of its light before it; round each screen a glow that is faint at rest and lights
 * up for whoever stands at it (the featured project has a glow of its own, round its panel).
 * Three meshes for all of them, whatever their number: one draw each.
 */
export class GalleryStations {
  readonly root = new Group();
  private readonly lines: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly pools: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly rings: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly weights: number[];
  private readonly colour = new Color();

  /**
   * @param spots the floor's screens, in its list's order
   * @param skip the place in the list of a screen that has a glow of its own (the featured one), or -1
   */
  constructor(spots: readonly ExhibitSpot[], screen: ScreenSpec, floorY: number, private readonly skip: number) {
    this.root.name = "GalleryStations";
    const count = spots.length;
    const shapes = spots.map((spot) => screenAt(screen, spot));
    const signal = new Color("#ff4f00");

    const lineMaterial = new MeshBasicMaterial({ color: signal.clone().multiplyScalar(STATIONS.line.strength), toneMapped: false });
    this.lines = new InstancedMesh(new PlaneGeometry(1, STATIONS.line.width), lineMaterial, count);
    const poolMaterial = new MeshBasicMaterial({
      map: poolPicture(),
      color: signal.clone().multiplyScalar(STATIONS.pool.strength),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    this.pools = new InstancedMesh(new PlaneGeometry(1, 1), poolMaterial, count);
    const ringMaterial = new MeshBasicMaterial({
      map: glowPicture(screen.width, screen.height, STATIONS.ring.margin),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    this.rings = new InstancedMesh(new PlaneGeometry(screen.width + 2 * STATIONS.ring.margin, screen.height + 2 * STATIONS.ring.margin), ringMaterial, count);

    const holder = new Object3D();
    const part = new Object3D();
    holder.add(part);
    const place = (mesh: InstancedMesh, index: number) => {
      part.updateMatrix();
      holder.updateMatrixWorld(true);
      mesh.setMatrixAt(index, new Matrix4().copy(part.matrixWorld));
    };
    spots.forEach((spot, index) => {
      const shape = shapes[index]!;
      const [nx, nz] = faceVector(spot.face);
      // Each station's own frame: its origin on the wall at the floor, +z out into the room, +x along the wall.
      holder.position.set(spot.x, floorY, spot.z);
      holder.rotation.set(0, Math.atan2(nx, nz), 0);
      // The line, flat on the floor, along the wall.
      part.position.set(0, 0.004, STATIONS.line.out);
      part.rotation.set(-Math.PI / 2, 0, 0);
      part.scale.set(shape.panelWidth + STATIONS.line.extra, 1, 1);
      place(this.lines, index);
      // Its pool of light, before it.
      part.position.set(0, 0.002, STATIONS.line.out + STATIONS.pool.depth / 2);
      part.scale.set(shape.panelWidth + STATIONS.pool.extra, STATIONS.pool.depth, 1);
      place(this.pools, index);
      // The glow round the screen, just over the panel's face.
      part.position.set(0, shape.centre, shape.proud + 0.006);
      part.rotation.set(0, 0, 0);
      part.scale.set(shape.width / screen.width, shape.height / screen.height, 1);
      place(this.rings, index);
      this.rings.setColorAt(index, this.colour.setScalar(index === skip ? 0 : STATIONS.ring.rest));
    });
    this.weights = spots.map(() => 0);
    for (const mesh of [this.lines, this.pools, this.rings]) {
      mesh.instanceMatrix.needsUpdate = true;
      // The stations stand all round the room: no single box holds them.
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
    this.lines.name = "GalleryStations:lines";
    this.pools.name = "GalleryStations:pools";
    this.rings.name = "GalleryStations:rings";
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }

  /** The station the visitor stands at (its place in the list), or -1: its glow comes up, the others go back to rest. */
  update(delta: number, at: number): void {
    const step = 1 - Math.exp(-STATIONS.ease * delta);
    let moved = false;
    this.weights.forEach((weight, index) => {
      if (index === this.skip) return;
      const wanted = index === at ? 1 : 0;
      if (weight === wanted) return;
      let next = weight + (wanted - weight) * step;
      if (Math.abs(wanted - next) < 0.002) next = wanted;
      this.weights[index] = next;
      this.rings.setColorAt(index, this.colour.setScalar(STATIONS.ring.rest + (STATIONS.ring.near - STATIONS.ring.rest) * next));
      moved = true;
    });
    if (moved && this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.lines, this.pools, this.rings]) {
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    this.root.clear();
  }
}
