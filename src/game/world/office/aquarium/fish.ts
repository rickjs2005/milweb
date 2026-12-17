import { DynamicDrawUsage, Euler, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Sphere, Vector3, type BufferGeometry, type ShaderMaterial } from "three";
import { drawer } from "@/game/staff/brain";
import type { Optics } from "./optics";
import type { Perch } from "./reef";
import type { School } from "./school";
import { fishMaterial } from "./shaders";
import { fishGeometry, KINDS, SHRIMP_INDEX, shrimpGeometry, SPECIES, type FishKind } from "./species";

/**
 * The fish as drawn: one instanced mesh per species (each species its own shape, all of them one
 * program), whose instances are set every frame from the school — where each fish is, which way
 * it points, how its tail beats. And the two cleaner shrimp, standing on the rock.
 */
export class Fishes {
  readonly root = new Group();
  private readonly meshes = new Map<FishKind, InstancedMesh<BufferGeometry, ShaderMaterial>>();
  private readonly states = new Map<FishKind, InstancedBufferAttribute>();
  private readonly shrimp: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private readonly shrimpState: InstancedBufferAttribute;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, "YZX");
  private readonly scale = new Vector3();

  constructor(
    private readonly school: School,
    optics: Optics,
    perches: readonly Perch[],
    /** A sphere round the whole tank, in the reef's frame: the fish never leave it, so it is every mesh's bound. */
    bound: Sphere,
  ) {
    this.root.name = "Fishes";
    const tint = drawer(77);
    for (const kind of KINDS) {
      const species = SPECIES[kind];
      const members = school.fish.filter((fish) => fish.kind === kind);
      if (members.length === 0) continue;
      const mesh = new InstancedMesh(fishGeometry(species), fishMaterial(optics, species.index, species.length), members.length);
      mesh.name = `Fish:${kind}`;
      const state = new InstancedBufferAttribute(new Float32Array(members.length * 4), 4);
      state.setUsage(DynamicDrawUsage);
      const tints = new Float32Array(members.length * 3);
      for (let k = 0; k < members.length; k += 1) {
        // No two of a kind are quite the same colour.
        const shade = 0.9 + tint() * 0.16;
        tints.set([shade * (0.97 + tint() * 0.06), shade, shade * (0.97 + tint() * 0.06)], k * 3);
      }
      mesh.geometry.setAttribute("aState", state);
      mesh.geometry.setAttribute("aTint", new InstancedBufferAttribute(tints, 3));
      mesh.boundingSphere = bound.clone();
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.meshes.set(kind, mesh);
      this.states.set(kind, state);
      this.root.add(mesh);
    }

    // The shrimp: their belly to the rock, their head along it.
    this.shrimp = new InstancedMesh(shrimpGeometry(), fishMaterial(optics, SHRIMP_INDEX, 0.055), perches.length);
    this.shrimp.name = "Shrimp";
    this.shrimpState = new InstancedBufferAttribute(new Float32Array(perches.length * 4), 4);
    this.shrimp.geometry.setAttribute("aState", this.shrimpState);
    this.shrimp.geometry.setAttribute("aTint", new InstancedBufferAttribute(new Float32Array(perches.length * 3).fill(1), 3));
    perches.forEach((perch, index) => {
      const up = perch.n.clone().normalize();
      const along = new Vector3(Math.cos(perch.turn), 0, Math.sin(perch.turn));
      along.addScaledVector(up, -along.dot(up)).normalize();
      const side = new Vector3().crossVectors(along, up).normalize();
      this.matrix.makeBasis(along, up, side).setPosition(perch.p);
      this.shrimp.setMatrixAt(index, this.matrix);
      this.shrimpState.setX(index, index * 2.3);
    });
    this.shrimp.boundingSphere = bound.clone();
    this.root.add(this.shrimp);
  }

  /** How many of each kind are drawn (a lower quality draws fewer of the small ones). */
  setRoster(roster: Readonly<Record<FishKind, number>>): void {
    for (const [kind, mesh] of this.meshes) mesh.count = Math.min(roster[kind], mesh.instanceMatrix.count);
  }

  /** Puts every fish where the school says it is. */
  update(): void {
    const counters = new Map<FishKind, number>();
    for (const fish of this.school.fish) {
      const mesh = this.meshes.get(fish.kind);
      const state = this.states.get(fish.kind);
      if (!mesh || !state) continue;
      const index = counters.get(fish.kind) ?? 0;
      counters.set(fish.kind, index + 1);
      this.euler.set(fish.roll, fish.yaw, fish.pitch, "YZX");
      this.turn.setFromEuler(this.euler);
      this.scale.setScalar(fish.size);
      this.matrix.compose(fish.position, this.turn, this.scale);
      mesh.setMatrixAt(index, this.matrix);
      state.setXYZW(index, fish.phase, fish.swing, fish.bend, fish.scull);
    }
    for (const [kind, mesh] of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      this.states.get(kind)!.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of [...this.meshes.values(), this.shrimp]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}
