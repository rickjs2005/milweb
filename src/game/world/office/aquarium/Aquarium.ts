import { Group, Mesh, Sphere, Vector3, type BufferGeometry, type Object3D, type ShaderMaterial, type Texture, type WebGLRenderer } from "three";
import type { QualityTier } from "@/game/quality/profiles";
import type { FloorAquarium } from "@/game/world/places";
import { CAUSTIC_SIZE } from "./caustics";
import { Fishes } from "./fish";
import { tankFrame, toReef, type TankFrame } from "./frame";
import { tankLink } from "./link";
import { Optics } from "./optics";
import { buildReefSoon, type Reef } from "./reef";
import { LEAN_ROSTER, ROSTER, School, type Onlooker } from "./school";
import { reefMaterial } from "./shaders";
import { SHAFTS, SPECKS, Water } from "./water";

/**
 * The office's aquarium: a reef tank of about 1,100 litres on a stand of the room's, behind the
 * east sofa. The stand is the bake's; everything over it is put together here, from numbers —
 * the glass, the water, the reef (reef.ts), the fish and what they do (school.ts, fish.ts) —
 * and nothing is downloaded for it.
 *
 * What it costs, and how that is kept down: the reef is one mesh and the water a handful of
 * draws; the fish are one instanced draw per species; nothing casts a shadow and no light is
 * added to the scene (the tank lights itself, in its shaders); the light its ripples throw is a
 * small square worked out once a frame, before the frame, and only while the tank is seen. A tank nobody has seen for a
 * couple of frames does not swim; far off, its specks, bubbles and shafts are not drawn; the
 * lowest quality keeps fewer small fish and none of those. The floor's mirror leaves out what is
 * too fine to show in it.
 *
 * Independent of React; whoever owns it adds `root` to the scene, calls `update` once a frame,
 * and `setTier` when the quality changes.
 */
export class Aquarium {
  readonly root = new Group();
  /** What it draws with, to send to the GPU before the doors open. */
  readonly textures: Texture[];
  /** What the floor's mirror leaves out of its picture. */
  readonly unmirrored: readonly Object3D[];
  readonly frame: TankFrame;
  private readonly optics: Optics;
  private readonly reef: Reef;
  private readonly reefMesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly lifeMesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly school: School;
  private readonly fishes: Fishes;
  private readonly water: Water;
  private readonly inside = new Group();
  private readonly middle: Vector3;
  private time = 0;
  private tier: QualityTier = "medium";
  /** Frames since the tank was last drawn: a tank nobody sees does not swim. */
  private unseen = 0;
  /** The renderer the tank was last drawn by, for the light under its ripples (drawn before the frame, not in it). */
  private renderer: WebGLRenderer | null = null;
  /** Frames since that light was last drawn: it is drawn every other frame, every third at the lowest quality. */
  private sinceField = 0;
  private readonly eye = new Vector3();
  private eyeKnown = false;
  private last: { x: number; z: number } | null = null;
  /** How fast the visitor moves, smoothed (m/s). */
  private pace = 0;

  /**
   * Makes the tank of a floor whose own level is `floorY` and whose ceiling is `ceiling` metres
   * over it. The reef is made a step at a time, letting the page go between steps. `still` is for
   * a visitor who asked for less motion: the water and the fish go at half the pace.
   */
  static async create(spec: FloorAquarium, floorY: number, ceiling: number, still: boolean, signal?: AbortSignal): Promise<Aquarium> {
    const frame = tankFrame(spec, floorY, ceiling);
    // The lamp in the reef's frame: its underside, over the water's floor; its length.
    const lamp = { height: frame.light.y - frame.light.thickness / 2 - frame.origin.y, length: frame.light.length };
    const reef = await buildReefSoon(frame.width, frame.length, frame.depth, lamp, signal);
    return new Aquarium(frame, reef, still);
  }

  private constructor(frame: TankFrame, reef: Reef, private readonly still: boolean) {
    this.root.name = "Aquarium";
    this.frame = frame;
    this.middle = new Vector3(frame.origin.x, frame.origin.y + frame.depth / 2, frame.origin.z);
    this.optics = new Optics(frame);
    this.optics.setTops(reef.tops, frame.depth + 0.05);
    this.reef = reef;
    this.inside.name = "AquariumReef";
    this.inside.position.set(frame.origin.x, frame.origin.y, frame.origin.z);
    if (frame.alongX) this.inside.rotation.y = Math.PI / 2;
    this.reefMesh = new Mesh(this.reef.geometry, reefMaterial(this.optics, false));
    this.reefMesh.name = "Reef";
    this.lifeMesh = new Mesh(this.reef.life, reefMaterial(this.optics, true));
    this.lifeMesh.name = "Reef:life";
    this.school = new School(this.reef, frame.width, frame.length, frame.depth);
    const bound = new Sphere(new Vector3(0, frame.depth / 2, 0), Math.hypot(frame.width, frame.length, frame.depth) / 2 + 0.1);
    this.fishes = new Fishes(this.school, this.optics, this.reef.perches, bound);
    this.water = new Water(frame, this.optics, this.reef);
    this.inside.add(this.reefMesh, this.lifeMesh, this.fishes.root, this.water.inside);
    this.root.add(this.inside, this.water.world);
    this.textures = [this.optics.maps, ...(this.optics.tops ? [this.optics.tops] : [])];
    // In the floor's mirror the tank is a blurred glow seen from below: its glass, its water and
    // its light are drawn there, and nothing that lives in it (a second drawing of the reef cost
    // the highest quality a sixth of its frame rate on an integrated GPU).
    this.unmirrored = [this.reefMesh, this.lifeMesh, this.fishes.root, ...this.water.unmirrored];
    // Each time the reef is drawn: the room's probe, for the glass and the surface, and where the
    // camera is (the mirror's drawing comes first in a frame, the picture's own last).
    this.reefMesh.onBeforeRender = (renderer, scene, camera) => {
      this.renderer = renderer;
      this.optics.setEnvironment(scene.environment);
      this.eye.setFromMatrixPosition(camera.matrixWorld);
      this.eyeKnown = true;
      this.unseen = 0;
    };
    this.fishes.update();
    this.setTier(this.tier);
  }

  /** The quality the visitor's machine runs at: the lowest keeps fewer small fish, and nothing that floats. */
  setTier(tier: QualityTier): void {
    this.tier = tier;
    this.fishes.setRoster(tier === "low" ? LEAN_ROSTER : ROSTER);
    this.water.specks.geometry.setDrawRange(0, tier === "high" ? SPECKS : tier === "medium" ? Math.round(SPECKS * 0.6) : 0);
    // The light under the ripples: finer at the highest quality.
    this.optics.setFieldSize(tier === "high" ? CAUSTIC_SIZE : CAUSTIC_SIZE / 2);
    // Six indices a shaft; the lowest quality has none (see byDistance).
    this.water.shafts.geometry.setDrawRange(0, (tier === "high" ? SHAFTS : Math.round(SHAFTS * 0.55)) * 6);
    this.byDistance();
  }

  /**
   * One frame. `visitor` is where the visitor stands on the plan (null: not on this floor's stage);
   * `watching` whether they are looking into the tank.
   */
  update(delta: number, visitor: { x: number; z: number } | null, watching: boolean): void {
    const step = Math.min(0.1, Math.max(0, delta));
    const dt = step * (this.still ? 0.5 : 1);
    this.time += dt;
    this.optics.uniforms.uTime.value = this.time;

    let onlooker: Onlooker | null = null;
    if (visitor) {
      if (this.last && step > 0) {
        const moved = Math.hypot(visitor.x - this.last.x, visitor.z - this.last.z) / step;
        this.pace += (moved - this.pace) * Math.min(1, step * 8);
      }
      this.last = { x: visitor.x, z: visitor.z };
      const at = toReef(this.frame, visitor.x, visitor.z);
      onlooker = { x: at.x, z: at.z, speed: watching ? 0 : this.pace, watching };
    } else {
      this.last = null;
      this.pace = 0;
    }

    // Drawn in one of the last two frames: it swims.
    this.unseen += 1;
    if (this.unseen <= 2) {
      this.school.update(dt, onlooker);
      this.fishes.update();
      // The light under the ripples, thirty times a second (twenty at the lowest quality): it moves
      // less than a pixel from one to the next.
      this.sinceField += 1;
      if (this.renderer && this.sinceField >= (this.tier === "low" ? 3 : 2)) {
        this.optics.drawField(this.renderer);
        this.sinceField = 0;
      }
    }
    this.byDistance();
    let glass = 0;
    let hiding = 0;
    for (const fish of this.school.fish) {
      if (fish.mode === "glass") glass += 1;
      else if (fish.mode === "flee") hiding += 1;
    }
    tankLink.report = `${onlooker ? (watching ? "watch" : "near") : ""}:${glass}:${hiding}`;
  }

  /** What is too fine to be seen from far off is not drawn there. */
  private byDistance(): void {
    const distance = this.eyeKnown ? this.eye.distanceTo(this.middle) : 0;
    const fine = this.tier !== "low";
    this.water.specks.visible = fine && distance < 9;
    this.water.bubbles.visible = fine && distance < 10;
    this.water.shafts.visible = fine && distance < 14;
  }

  /** For tools and tests: where the fish are (in the reef's frame) and what they are doing. */
  get fish(): readonly { kind: string; x: number; y: number; z: number; mode: string; interest: number }[] {
    return this.school.fish.map((fish) => ({ kind: fish.kind, x: fish.position.x, y: fish.position.y, z: fish.position.z, mode: fish.mode, interest: fish.interest }));
  }

  /** Frees the GPU side. The host removes `root` from the scene. */
  dispose(): void {
    tankLink.report = "";
    this.reef.geometry.dispose();
    this.reef.life.dispose();
    this.reefMesh.material.dispose();
    this.lifeMesh.material.dispose();
    this.fishes.dispose();
    this.water.dispose();
    this.optics.dispose();
  }
}
