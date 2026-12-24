import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, RingGeometry, ShaderMaterial } from "three";
import type { LeadTo } from "@/store/show";
import { joined } from "./props/kit";

/**
 * The brass line let into the floor of the exhibition (23 Dec 2026, Rick's brief "Projetos 03"): from the lifts to
 * a ring, and from the ring on to the stage, to Caio's bench and to the archive's board. It lies there, quiet; the
 * way somebody has asked for lights up along it, and goes out when they are there, or want something else. Nobody
 * has to follow it: what waits at its end opens from anywhere (store/show.ts, `openLead`).
 */
export type PlanPoint = readonly [x: number, z: number];
export const HUB: PlanPoint = [8.9, -8.55];
/** From the ring to each place. A line stops short of a rug's edge, and of what stands at its end. */
export const WAYS: Readonly<Record<LeadTo, readonly PlanPoint[]>> = {
  stage: [HUB, [5.0, -8.55]],
  bench: [HUB, [8.9, -9.2], [12.0, -12.3], [12.0, -12.56]],
  board: [HUB, [8.9, -12.56]],
};
/** What lies there and leads nowhere by itself: in from the lifts, and across to the works by the windows. */
const REST: readonly (readonly PlanPoint[])[] = [[[13.7, -8.55], HUB], [HUB, [8.9, -4.54]]];
export const LINE = { width: 0.045, ring: 0.36, lift: 0.008, pace: 7 } as const;

export const lengthOf = (way: readonly PlanPoint[]): number => way.slice(1).reduce((sum, [x, z], index) => sum + Math.hypot(x - way[index]![0], z - way[index]![1]), 0);

/** A flat band along a way, from `from` metres on; how far along it each point is goes in its uv. */
function band(way: readonly PlanPoint[], width: number, from = 0): BufferGeometry {
  const [at, uv, normal]: number[][] = [[], [], []];
  let along = 0;
  for (let index = 1; index < way.length; index += 1) {
    const [a, b] = [way[index - 1]!, way[index]!];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [dx, dz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const start = index === 1 ? from : 0;
    // Each stretch runs half a width past its corner, so that the corner is filled.
    const end = index === way.length - 1 ? long : long + width * 0.42;
    const corner = (s: number, side: number) => [a[0] + dx * s - dz * side * (width / 2), 0, a[1] + dz * s + dx * side * (width / 2)] as const;
    const quad = [[start, -1], [start, 1], [end, 1], [start, -1], [end, 1], [end, -1]] as const;
    for (const [s, side] of quad) {
      at.push(...corner(s, side));
      uv.push(along + s, side * 0.5 + 0.5);
      normal.push(0, 1, 0);
    }
    along += long;
  }
  const made = new BufferGeometry();
  made.setAttribute("position", new Float32BufferAttribute(at, 3));
  made.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  made.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return made;
}

export class FloorLine {
  readonly root = new Group();
  private readonly brass: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly lit: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly shapes: Readonly<Record<LeadTo, BufferGeometry>>;
  private to: LeadTo | null = null;
  private head = 0;
  private fade = 0;

  constructor(floorY: number, private readonly calm: boolean) {
    this.root.name = "Exhibition:line";
    this.root.position.y = floorY + LINE.lift;
    const { width, ring } = LINE;
    const hub = new RingGeometry(ring - width, ring, 56).rotateX(-Math.PI / 2).translate(HUB[0], 0, HUB[1]);
    const inner = new RingGeometry(0, 0.05, 20).rotateX(-Math.PI / 2).translate(HUB[0], 0, HUB[1]);
    // Each way leaves the ring at its rim; the one from the lifts comes to it.
    const ways = [...Object.values(WAYS).map((way) => band(way, width, ring)), band([...REST[0]!].reverse(), width, ring), band(REST[1]!, width, ring)];
    this.brass = new Mesh(joined([hub, inner, ...ways]), new MeshBasicMaterial({ color: 0x6d5530, toneMapped: false, transparent: true, opacity: 0.85, depthWrite: false }));
    this.brass.name = "Exhibition:brass";
    this.shapes = { stage: band(WAYS.stage, width * 1.5, ring), bench: band(WAYS.bench, width * 1.5, ring), board: band(WAYS.board, width * 1.5, ring) };
    this.lit = new Mesh(
      this.shapes.stage,
      new ShaderMaterial({
        uniforms: { uHead: { value: 0 }, uTime: { value: 0 }, uFade: { value: 0 } },
        vertexShader: "varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `
          uniform float uHead; uniform float uTime; uniform float uFade; varying vec2 vAt;
          void main() {
            float there = 1.0 - smoothstep(uHead - 0.25, uHead, vAt.x);
            float edge = smoothstep(0.0, 0.22, vAt.y) * smoothstep(0.0, 0.22, 1.0 - vAt.y);
            float run = 0.78 + 0.22 * sin(vAt.x * 5.0 - uTime * 5.0);
            gl_FragColor = vec4(vec3(1.0, 0.3, 0.02) * 1.15 * run, there * edge * uFade);
            #include <colorspace_fragment>
          }`,
        transparent: true, depthWrite: false, toneMapped: false,
      }),
    );
    this.lit.name = "Exhibition:way";
    this.lit.position.y = 0.002;
    this.lit.visible = false;
    this.root.add(this.brass, this.lit);
  }

  /** What is lit, and how much of it: for tests and tools. */
  get report(): { to: LeadTo | null; along: number } {
    return { to: this.to, along: this.to ? Math.min(1, this.head / lengthOf(WAYS[this.to])) : 0 };
  }

  update(delta: number, to: LeadTo | null, time: number): void {
    if (to && to !== this.to) {
      this.to = to;
      this.head = 0;
      this.lit.geometry = this.shapes[to];
    }
    const { uniforms } = this.lit.material;
    if (this.to) this.head = this.calm ? 99 : Math.min(99, this.head + delta * LINE.pace);
    const wanted = to ? 1 : 0;
    this.fade = this.calm ? wanted : this.fade + (wanted - this.fade) * (1 - Math.exp(-6 * delta));
    if (!to && this.fade < 0.02) {
      this.to = null;
      this.fade = 0;
    }
    this.lit.visible = this.fade > 0;
    uniforms.uHead!.value = this.head;
    uniforms.uTime!.value = this.calm ? 0 : time;
    uniforms.uFade!.value = this.fade;
  }

  dispose(): void {
    this.brass.geometry.dispose();
    this.brass.material.dispose();
    for (const shape of Object.values(this.shapes)) shape.dispose();
    this.lit.material.dispose();
    this.root.clear();
  }
}
