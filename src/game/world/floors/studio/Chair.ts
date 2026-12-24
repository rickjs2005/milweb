import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FloorChair, FloorFurniture } from "@/game/world/places";

/**
 * An office chair that turns with whoever sits in it: five feet and a column that stay, and on them a
 * seat, two arms and a curved back. Two meshes, low in detail as the figures are, lit by the lamps that
 * light them (the bake knows nothing of what moves).
 */
const GRAPHITE = new Color("#1e1f22");
const CLOTH = new Color("#2e2f33");
const STEEL = new Color("#8d9096");

function part(geometry: BufferGeometry, color: Color, x = 0, y = 0, z = 0, turn = 0, tip = 0): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  if (plain !== geometry) geometry.dispose();
  plain.rotateX(tip);
  plain.rotateY(turn);
  plain.translate(x, y, z);
  const count = plain.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) color.toArray(colors, index * 3);
  plain.setAttribute("color", new BufferAttribute(colors, 3));
  plain.deleteAttribute("uv");
  return plain;
}

function merged(parts: BufferGeometry[]): BufferGeometry {
  const whole = mergeGeometries(parts);
  for (const piece of parts) piece.dispose();
  return whole;
}

export class SwivelChair {
  readonly root = new Group();
  private readonly top: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly foot: Mesh<BufferGeometry, MeshStandardMaterial>;
  private heading: number;

  constructor(chair: FloorChair, size: FloorFurniture["chair"], level: number) {
    this.root.name = `Chair:${chair.id}`;
    this.root.position.set(chair.x, level, chair.z);
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.15, flatShading: true });
    const seat = 0.47;
    const feet: BufferGeometry[] = [];
    for (let leg = 0; leg < 5; leg += 1) {
      const angle = (leg / 5) * Math.PI * 2 + 0.3;
      const [s, c] = [Math.sin(angle), Math.cos(angle)];
      feet.push(part(new BoxGeometry(0.045, 0.03, 0.27), STEEL, s * 0.145, 0.075, c * 0.145, angle));
      feet.push(part(new CylinderGeometry(0.03, 0.03, 0.035, 8), GRAPHITE, s * 0.28, 0.03, c * 0.28));
    }
    feet.push(part(new CylinderGeometry(0.045, 0.055, 0.05, 8), STEEL, 0, 0.09, 0));
    feet.push(part(new CylinderGeometry(0.024, 0.03, seat - 0.2, 8), STEEL, 0, seat / 2 + 0.02, 0));
    this.foot = new Mesh(merged(feet), material);
    // Facing +z at rest; turned by whoever is in it.
    const wide = size.width;
    const deep = size.depth;
    this.top = new Mesh(
      merged([
        part(new BoxGeometry(0.2, 0.05, 0.24), GRAPHITE, 0, seat - 0.095, 0),
        part(new BoxGeometry(wide - 0.06, 0.07, deep - 0.04), CLOTH, 0, seat - 0.036, 0),
        part(new BoxGeometry(wide - 0.14, 0.045, 0.08), CLOTH, 0, seat - 0.05, deep / 2 - 0.01, 0, 0.35),
        // The back, in three flats that hold it, on its blade.
        part(new BoxGeometry(0.06, 0.36, 0.022), GRAPHITE, 0, seat + 0.08, -deep / 2 - 0.02, 0, -0.08),
        part(new BoxGeometry(wide - 0.3, 0.46, 0.05), CLOTH, 0, seat + 0.36, -deep / 2 - 0.045, 0, -0.1),
        part(new BoxGeometry(0.16, 0.44, 0.045), CLOTH, -(wide / 2 - 0.115), seat + 0.36, -deep / 2 - 0.02, 0.42, 0),
        part(new BoxGeometry(0.16, 0.44, 0.045), CLOTH, wide / 2 - 0.115, seat + 0.36, -deep / 2 - 0.02, -0.42, 0),
        ...[-1, 1].flatMap((side) => [
          part(new BoxGeometry(0.03, 0.2, 0.04), GRAPHITE, side * (wide / 2 + 0.015), seat + 0.06, -0.06),
          part(new BoxGeometry(0.055, 0.028, 0.24), GRAPHITE, side * (wide / 2 + 0.015), seat + 0.17, -0.02),
        ]),
      ]),
      material,
    );
    this.root.add(this.foot, this.top);
    this.heading = chair.facing === "-x" ? -Math.PI / 2 : chair.facing === "+x" ? Math.PI / 2 : chair.facing === "-z" ? Math.PI : 0;
    this.turn(this.heading);
  }

  /** Which way it looks (0 is +z). */
  turn(heading: number): void {
    this.heading = heading;
    this.top.rotation.y = heading;
  }

  get facing(): number {
    return this.heading;
  }

  dispose(): void {
    this.top.geometry.dispose();
    this.foot.geometry.dispose();
    this.top.material.dispose();
    this.root.clear();
  }
}
