import { BufferAttribute, BufferGeometry, Group, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, Ray, ShaderMaterial, SphereGeometry, Vector3, type Camera, type Material } from "three";
import { NOISE_GLSL } from "../lab/shading";
import { at, Kit, rod } from "../lab/hardware";
import { BENCHES, WAVE } from "./plan";
import { ATELIER_LIGHT_GLSL, roomMaterial, TONE, type AtelierUniforms } from "./shading";

/**
 * The wave of wooden balls over the bench of experiments (the brief: "a onda de madeira"). A row
 * of balls hangs from a rail, each on its thread, the smaller ones at the far end; each one bobs on
 * its thread like a weight on a spring, and is tied to its neighbours: pull one and let it go, and
 * the next ones answer a little later, and the next, and the row goes on moving until the energy
 * has drained away. The visitor pulls a ball up or down; how fast they let it go is how big the
 * wave is, within limits that keep the row a row. A push from the panel does the same to the
 * largest ball, nearest the visitor's hand.
 *
 * The simulation (WaveRow) is a chain of damped oscillators coupled by springs, stepped in fixed
 * slices of time: what the panel's one sentence says of it.
 */

/** The chain: each ball's own spring, the springs to its neighbours, the damping, and the most a ball moves. */
export const CHAIN = { own: 9, coupling: 46, damping: 0.55, reach: 0.3, step: 1 / 120, grab: 70 } as const;

export class WaveRow {
  readonly offsets: Float32Array;
  readonly velocities: Float32Array;
  /** The ball held, and where the hand wants it (an offset), or -1. */
  held = -1;
  target = 0;
  private spare = 0;

  /**
   * @param calm the visitor asked for less motion: a push goes half as far and dies away about three times as fast
   */
  constructor(
    readonly count: number,
    private readonly calm = false,
  ) {
    this.offsets = new Float32Array(count);
    this.velocities = new Float32Array(count);
  }

  /** Steps the chain by `delta` seconds, in fixed slices. */
  step(delta: number): void {
    this.spare = Math.min(this.spare + delta, 0.1);
    while (this.spare >= CHAIN.step) {
      this.spare -= CHAIN.step;
      const { offsets, velocities, count } = this;
      for (let i = 0; i < count; i += 1) {
        const left = i > 0 ? offsets[i - 1]! : offsets[i]!;
        const right = i < count - 1 ? offsets[i + 1]! : offsets[i]!;
        let force = -CHAIN.own * offsets[i]! + CHAIN.coupling * (left - 2 * offsets[i]! + right) - CHAIN.damping * (this.calm ? 3 : 1) * velocities[i]!;
        if (i === this.held) force += CHAIN.grab * (this.target - offsets[i]!) - 8 * velocities[i]!;
        velocities[i] = velocities[i]! + force * CHAIN.step;
      }
      for (let i = 0; i < count; i += 1) {
        offsets[i] = Math.max(-CHAIN.reach, Math.min(CHAIN.reach, offsets[i]! + velocities[i]! * CHAIN.step));
        // A ball at the end of its reach stops there, as on a taut thread.
        if (Math.abs(offsets[i]!) >= CHAIN.reach) velocities[i] = 0;
      }
    }
  }

  /** A push to one ball: as much speed as a quick hand gives, no more. */
  push(index: number, speed: number): void {
    if (index < 0 || index >= this.count) return;
    const limit = this.calm ? 1.5 : 3;
    this.velocities[index] = Math.max(-limit, Math.min(limit, this.velocities[index]! + speed * (this.calm ? 0.5 : 1)));
  }

  /** The row's energy: how much it is still moving (nought when it has stopped). */
  get energy(): number {
    let total = 0;
    for (let i = 0; i < this.count; i += 1) total += 0.5 * this.velocities[i]! ** 2 + 0.5 * CHAIN.own * this.offsets[i]! ** 2;
    return total;
  }
}

const BALL_VERTEX = /* glsl */ `
  uniform float uFloorY;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 local = vec4(position, 1.0);
    vec3 n = normal;
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
      n = mat3(instanceMatrix) * n;
    #endif
    vec4 world = modelMatrix * local;
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    vNormalHall = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const BALL_FRAGMENT = /* glsl */ `
  uniform float uFloorY;
  varying vec3 vHall;
  varying vec3 vNormalHall;
  varying vec3 vLocal;
  ${NOISE_GLSL}
  ${ATELIER_LIGHT_GLSL}
  void main() {
    vec3 n = normalize(vNormalHall);
    float rings = sin((vLocal.y * 60.0 + labNoise(vLocal * 9.0) * 3.0)) * 0.5 + 0.5;
    vec3 base = mix(vec3(0.36, 0.22, 0.13), vec3(0.52, 0.34, 0.2), rings * 0.6 + labNoise(vLocal * 30.0) * 0.4);
    vec3 world = vHall + vec3(0.0, uFloorY, 0.0);
    vec3 view = normalize(cameraPosition - world);
    float sun = sunlit(vHall) * uSun;
    float sheen = pow(max(dot(reflect(-SUN_DIR, n), view), 0.0), 30.0) * 0.25 * sun;
    vec3 colour = base * atelierLightSun(vHall, n, sun) + SUN_COLOUR * sheen + base * 0.05;
    colour = airOf(colour, length(cameraPosition - world));
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The row as it is seen: the rail and its posts, the threads, the balls. */
export class Wave {
  readonly root = new Group();
  readonly row: WaveRow;
  private readonly balls: InstancedMesh;
  private readonly threads: LineSegments;
  private readonly rest: Vector3[] = [];
  private readonly radii: number[] = [];
  private readonly materials: Material[] = [];
  private readonly matrix = new Matrix4();
  private readonly ray = new Ray();
  private pushes = 0;
  /** Where the hand was last frame (an offset of the held ball), for how fast it lets go. */
  private lastTarget = 0;
  private handSpeed = 0;

  constructor(shared: AtelierUniforms, pushes: number, calm = false) {
    this.root.name = "Atelier:wave";
    this.pushes = pushes;
    const { x0, x1, z, rail, count, small, large, low } = WAVE;
    this.row = new WaveRow(count, calm);
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const radius = small + (large - small) * t * t;
      // The row rises towards the lifts' end in an arc, as in the reference.
      this.rest.push(new Vector3(x0 + (x1 - x0) * t, low + 0.55 * (1 - t) * (1 - t) + 0.12 * t, z));
      this.radii.push(radius);
    }
    // The rail and its two posts from the bench.
    const kit = new Kit();
    kit.add(rod(0.018, x1 - x0 + 0.5, "x", 10), TONE.steel, { place: at((x0 + x1) / 2, rail, z) });
    for (const x of [x0 - 0.2, x1 + 0.2]) kit.add(rod(0.016, rail - BENCHES.wave.height, "y", 8), TONE.steel, { place: at(x, (rail + BENCHES.wave.height) / 2, z) });
    const frame = new Mesh(kit.build(), this.keep(roomMaterial(shared)));
    frame.name = "Atelier:wave-rail";
    this.root.add(frame);
    // The balls: one sphere, drawn once for each.
    const sphere = new SphereGeometry(1, 20, 14);
    this.balls = new InstancedMesh(sphere, this.keep(new ShaderMaterial({ uniforms: { ...shared }, vertexShader: BALL_VERTEX, fragmentShader: BALL_FRAGMENT })), count);
    this.balls.name = "Atelier:wave-balls";
    this.balls.frustumCulled = false;
    this.root.add(this.balls);
    // The threads, from the rail to each ball.
    const threads = new BufferGeometry();
    threads.setAttribute("position", new BufferAttribute(new Float32Array(count * 6), 3));
    this.threads = new LineSegments(threads, this.keep(new LineBasicMaterial({ color: 0x3a342e, transparent: true, opacity: 0.8 })));
    this.threads.frustumCulled = false;
    this.root.add(this.threads);
    this.place();
  }

  /**
   * One frame. `pointer` is the hand over the scene (with a camera to turn it into a ray) while the
   * wave is being played with, or null; `pushes` counts the panel's pushes.
   */
  update(delta: number, hand: { camera: Camera; x: number; y: number; down: boolean } | null, pushes: number): void {
    if (pushes !== this.pushes) {
      this.pushes = pushes;
      this.row.push(this.row.count - 1, -2.4);
    }
    if (hand && hand.down) {
      this.ray.origin.setFromMatrixPosition(hand.camera.matrixWorld);
      this.ray.direction.set(hand.x, hand.y, 0.5).unproject(hand.camera).sub(this.ray.origin).normalize();
      const origin = this.ray.origin.clone().sub(this.root.getWorldPosition(new Vector3()));
      const ray = new Ray(origin, this.ray.direction.clone());
      if (this.row.held < 0) {
        // A ball is taken where the ray passes nearest one (a hand's width of slack).
        let best = -1;
        let nearest = Infinity;
        const centre = new Vector3();
        for (let i = 0; i < this.row.count; i += 1) {
          centre.copy(this.rest[i]!).setY(this.rest[i]!.y + this.row.offsets[i]!);
          const distance = ray.distanceToPoint(centre);
          if (distance < this.radii[i]! + 0.08 && distance < nearest) {
            nearest = distance;
            best = i;
          }
        }
        this.row.held = best;
        this.handSpeed = 0;
        if (best >= 0) this.lastTarget = this.row.offsets[best]!;
      }
      if (this.row.held >= 0) {
        // Where the ray crosses the row's plane: the ball follows the hand up or down.
        const plane = this.rest[this.row.held]!;
        const t = (plane.z - ray.origin.z) / (ray.direction.z || 1e-6);
        const y = ray.origin.y + ray.direction.y * t;
        const target = Math.max(-CHAIN.reach, Math.min(CHAIN.reach, y - plane.y));
        this.handSpeed = delta > 0 ? (target - this.lastTarget) / delta : 0;
        this.lastTarget = target;
        this.row.target = target;
      }
    } else if (this.row.held >= 0) {
      // Let go: the ball keeps what speed the hand gave it, no more than a quick hand.
      this.row.push(this.row.held, Math.max(-2.5, Math.min(2.5, this.handSpeed * 0.6)));
      this.row.held = -1;
    }
    this.row.step(delta);
    this.place();
  }

  /** Where each ball and thread are now. */
  private place(): void {
    const positions = this.threads.geometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < this.row.count; i += 1) {
      const rest = this.rest[i]!;
      const y = rest.y + this.row.offsets[i]!;
      const r = this.radii[i]!;
      this.matrix.makeScale(r, r, r).setPosition(rest.x, y, rest.z);
      this.balls.setMatrixAt(i, this.matrix);
      positions.setXYZ(i * 2, rest.x, WAVE.rail, rest.z);
      positions.setXYZ(i * 2 + 1, rest.x, y + r, rest.z);
    }
    this.balls.instanceMatrix.needsUpdate = true;
    positions.needsUpdate = true;
  }

  dispose(): void {
    this.balls.geometry.dispose();
    this.threads.geometry.dispose();
    for (const child of this.root.children) if (child instanceof Mesh && child !== this.balls) child.geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.root.removeFromParent();
  }

  private keep<T extends Material>(material: T): T {
    this.materials.push(material);
    return material;
  }
}
