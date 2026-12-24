import { Box3, Group, Matrix4, Sphere, Vector3, type Material, type Mesh, type Object3D, type Texture } from "three";
import type { QualityTier } from "@/game/quality/profiles";
import type { Fonts } from "@/game/world/text";
import { Assembly } from "./Arms";
import { Cavern } from "./Cavern";
import { Genesis, type GenesisWords } from "./Genesis";
import type { FigureData } from "./genesisFigure";
import { doorSections, genesisLink, GenesisDoor, senseDoor, type DoorAgent, type DoorEvent } from "./genesisDoor";
import { Hole, holeSize, type HoleState } from "./Hole";
import { Machine } from "./Machine";
import type { BrainData } from "./neural/brainFile";
import { TECHNOLOGIES } from "./neural/catalog";
import { neuralLink } from "./neural/link";
import { NeuralCore, NOTHING_ASKED, type CoreAsk } from "./neural/NeuralCore";
import { GENESIS, PIT } from "./plan";
import { hallUniforms, type HallUniforms } from "./shading";
import { Showcase, type ShowcasePiece } from "./Showcase";

/** What the gallery of the experiments shows: the Lab's pieces in the visitor's language, and which is shown first. */
export interface GalleryContent {
  readonly pieces: readonly ShowcasePiece[];
  readonly first: string;
}

/** Project Genesis's words, and its figure's points (null when the file could not be had: the chamber stands empty). */
export interface GenesisContent {
  readonly words: GenesisWords;
  readonly figure: FigureData | null;
}

/** How far the hall is hushed while the core is looked into (0 to 1). */
const QUIET = 0.4;

/**
 * The Lab as a cavern, running: the hall in the rock, the ring of coils in the mouth of the pit
 * and the two arms that calibrate it, the Neural Core that hangs between them and the black hole it
 * falls into when a visitor makes one, and the gallery of the experiments on the workshop's front. Built with the floor; ticked with it while the visitor
 * is on it; freed with it. The experiment the gallery shows is the channel of the ring that lights.
 */
export class LabCavern {
  readonly root = new Group();
  readonly textures: Texture[];
  private readonly shared: HallUniforms;
  private readonly cavern: Cavern;
  private readonly machine: Machine;
  private readonly assembly: Assembly;
  private readonly showcase: Showcase;
  private readonly hole: Hole;
  private readonly core: NeuralCore;
  /** What the visitor asks of the core for the frame to come; how far the hall is quieted for it; and where the hand had it last. */
  private asked: CoreAsk = NOTHING_ASKED;
  private quiet = 0;
  private handAt = 0;
  private readonly genesis: Genesis;
  private readonly slugs: readonly string[];
  private present = 0;
  /** Where the camera was last frame (FloorRuntime.stepStaff tells it): the Genesis room is drawn only from inside. */
  private readonly eye = new Vector3();
  private eyeKnown = false;
  /** Whether the camera was in the Genesis room last frame. */
  private inRoom = false;
  /** The Genesis room's door (genesisDoor.ts): asked for, it opens; what it last did, for a sound. */
  private readonly door: GenesisDoor;
  private doorEvent: DoorEvent = null;
  /** How long the reader still says "access granted", in seconds. */
  private granted = 0;

  constructor(private readonly floorY: number, fonts: Fonts, number: string, private readonly calm: boolean, gallery: GalleryContent, genesis: GenesisContent, brain: BrainData, tier: QualityTier = "medium") {
    this.root.name = "Lab";
    this.shared = hallUniforms(floorY);
    this.cavern = new Cavern(this.shared, floorY, fonts, number);
    this.machine = new Machine(this.shared, floorY, calm);
    this.assembly = new Assembly(this.shared, floorY, calm);
    this.slugs = gallery.pieces.map((piece) => piece.slug);
    this.showcase = new Showcase(this.shared, floorY, fonts, gallery.pieces, Math.max(0, this.slugs.indexOf(gallery.first)), calm);
    this.hole = new Hole(floorY, calm);
    this.core = new NeuralCore(floorY, calm, { figure: genesis.figure, technologies: TECHNOLOGIES.length }, tier);
    this.core.setBrain(brain);
    this.core.onPicture = (marks) => neuralLink.onPicture?.(marks);
    neuralLink.turnFor = (mark) => this.core.turnFor(mark);
    this.genesis = new Genesis(this.shared, floorY, fonts, genesis.words, calm);
    this.door = new GenesisDoor(calm);
    this.genesis.setFigure(genesis.figure);
    this.root.add(this.cavern.root, this.machine.root, this.assembly.root, this.showcase.root, this.core.root, this.hole.root, this.genesis.root);
    this.textures = [...this.cavern.textures, ...this.genesis.textures];
  }

  /**
   * The gallery shows another experiment: chosen at its bench, or from the pit (a pulse runs the
   * copper between the two, from the one to the other). `quiet` changes it unseen.
   */
  showExperiment(slug: string, from: "bench" | "core", quiet = false): void {
    const index = this.slugs.indexOf(slug);
    if (index >= 0) this.showcase.select(index, from, quiet);
  }

  /** The gallery's panel is looked at (see Showcase.inspect): the interface is laid on it, or covers the screen. */
  inspectGallery(amount: number, covered: boolean): void {
    this.showcase.inspect(amount, covered);
  }

  /** Where the camera is (world), or null: the Genesis room is drawn only while it is inside. */
  seen(eye: Vector3 | null): void {
    this.eyeKnown = eye !== null;
    if (eye) this.eye.copy(eye);
  }

  /** The visitor asks the Genesis door to open (the key at it, or a tap). @returns whether it was taken */
  askDoor(): boolean {
    return this.door.request();
  }

  /** What the door did since this was last asked (a sound answers it), once. */
  takeDoorEvent(): DoorEvent {
    const event = this.doorEvent;
    this.doorEvent = null;
    return event;
  }

  /** Whether the camera is in the Genesis room: a small room, where a name over somebody's head would cover the plate. */
  get inGenesis(): boolean {
    return this.inRoom;
  }

  /** What the visitor asks of the Neural Core, for the frame to come (see NeuralCore.CoreAsk). Whether it falls is not asked here: that is the exercise's (`made`, in `update`). */
  think(ask: CoreAsk): void {
    this.asked = ask;
  }

  /** Whether somebody is looking into the core: no names over heads across it. */
  get looked(): boolean {
    return this.asked.open;
  }

  /** The core as the scene has it, for tests and tools (neural/link.ts, `report`). */
  get coreReport(): string {
    const { change, fall } = this.core;
    const { points, made, procedural } = this.core.report;
    return `${change.from}>${change.wanted}:${change.progress.toFixed(2)}:${fall.amount.toFixed(2)}:${points}:${this.core.sparks}:${this.core.greetings}:${made.join(",")}:${procedural ? "drawn" : "sampled"}`;
  }

  /** The experiment the gallery shows. */
  get experiment(): string {
    return this.slugs[this.showcase.chosen] ?? "";
  }

  /**
   * One frame. `visitor` is where the visitor stands (null when they are not on the floor);
   * `focused` the channels of the experiments lit because of them (see Machine.update); `made`
   * the black hole they have made at the pit with a line of Python (see Hole.update).
   */
  update(delta: number, visitor: { x: number; z: number } | null, focused: readonly number[], made: HoleState, agents: readonly DoorAgent[] = []): void {
    this.shared.uTime.value += delta;
    // Out of the lift: the pulse runs from the threshold, and the two arms begin their calibration.
    if (visitor) {
      this.present += delta;
      if (this.present > 0.35 && !this.assembly.running) {
        if (!this.calm) this.cavern.pulse();
        this.assembly.start();
      }
    } else this.present = 0;
    const near = visitor ? Math.max(0, 1 - (Math.hypot(visitor.x - PIT.x, visitor.z - PIT.z) - PIT.rim) / 6) : 0;
    this.showcase.update(delta);
    // Near the railing, the table of the hole's light is begun: it is whole by the time it is wanted.
    if (near > 0) this.hole.prepare();
    // A run: a pulse goes round the ring, its coils light in turn, and the two arms draw back from the pit.
    // The first of a visit is made of the core: its cloud is what falls in, and no points leave the ring for it.
    const fallen = made.active && made.runs > 0;
    if (this.hole.update(delta, { ...made, fed: this.core.fall.amount < 0.1 })) {
      this.machine.charge();
      this.assembly.recoil();
    }
    if (!made.active) this.assembly.settle();
    this.core.update(delta, { ...this.asked, falling: fallen, hole: made.radius === null ? NOTHING_ASKED.hole : holeSize(made.radius), near: Math.max(near, this.asked.near) });
    // The arms wait on what the core is, and go a little after the hand that turns it.
    this.assembly.attend(this.core.change.to);
    this.assembly.update(delta, delta > 0 ? (this.asked.yaw - this.handAt) / Math.max(delta, 1 / 120) : 0);
    this.handAt = this.asked.yaw;
    // What the arms hold is the core: the beam between their fingers, which crossed where it hangs, is not drawn. The ring stays driven while a hole stands over it.
    this.machine.sight(0);
    this.machine.sustain(this.hole.presence);
    this.machine.update(delta, focused, near);
    // The Genesis room: drawn only from inside it, and not at all while a black hole is made.
    this.inRoom = this.genesis.update(delta, this.eyeKnown ? this.eye : null, made.active);
    this.cavern.elsewhere(this.inRoom);
    // The Genesis door: what is by it, what it does, where its leaves are, what its reader says.
    {
      const camera = this.eyeKnown ? { x: this.eye.x, y: this.eye.y - this.floorY, z: this.eye.z } : null;
      const senses = senseDoor(visitor, camera, agents);
      const event = this.door.update(delta, senses);
      if (event) this.doorEvent = event;
      if (event === "granted") {
        this.granted = 1.8;
        genesisLink.grants += 1;
      }
      this.granted = Math.max(0, this.granted - delta);
      const middle = (GENESIS.door.x0 + GENESIS.door.x1) / 2;
      const near = visitor !== null && this.door.state === "closed" && Math.hypot(visitor.x - middle, visitor.z - (GENESIS.z1 + 1.05)) < 1.7;
      const open = this.door.open;
      this.genesis.setDoor(open, this.granted > 0 ? "granted" : near ? "near" : "idle");
      genesisLink.state = this.door.state;
      genesisLink.occupied = this.door.occupied(senses);
      genesisLink.sections = doorSections(open);
    }
    // While somebody is at the exercise the hall is hushed: the cones of daylight and the
    // gallery's panel; and the disc's light is on what faces it.
    // So it is, a little, while somebody looks into the core; and the cones of daylight, which fall
    // where it hangs, are drawn in: it is seen against the dark (and they are 1.2 ms of the frame there).
    const quieter = this.asked.open ? QUIET : 0;
    this.quiet = this.calm ? quieter : this.quiet + Math.sign(quieter - this.quiet) * Math.min(Math.abs(quieter - this.quiet), delta * 0.8);
    const hush = Math.max(this.hole.hush, this.quiet);
    this.cavern.hush(Math.max(hush, this.quiet / QUIET));
    this.showcase.hush(hush);
    this.shared.uHole.value.w = this.hole.light;
    // The fracture's daylight: as it is while the line is written, well down once a hole is asked for.
    this.shared.uDay.value = 1 - 0.68 * Math.min(1, Math.max(0, (hush - 0.4) / 0.6));
  }

  /** The black hole made at the pit, as the scene has it: how much of itself it is, its horizon's radius as drawn (metres), how many runs have begun, whether one is under way, and whether its light is ready to be drawn. */
  get holeReport(): { presence: number; drawn: number; formations: number; forming: boolean; ready: boolean; settled: number } {
    return { presence: this.hole.presence, drawn: this.hole.drawn, formations: this.hole.formations, forming: this.hole.forming, ready: this.hole.ready, settled: this.hole.settled };
  }

  setTier(tier: QualityTier): void {
    this.cavern.setTier(tier);
    this.machine.setTier(tier);
    this.assembly.setTier(tier);
    this.showcase.setTier(tier);
    this.hole.setTier(tier);
    this.core.setTier(tier);
    this.genesis.setTier(tier);
  }

  dispose(): void {
    // The door's bodies stand shut again while no floor of it is built.
    genesisLink.state = "closed";
    genesisLink.occupied = false;
    genesisLink.sections = doorSections(0);
    neuralLink.turnFor = null;
    neuralLink.report = "";
    this.genesis.dispose();
    this.core.dispose();
    this.hole.dispose();
    this.showcase.dispose();
    this.assembly.dispose();
    this.machine.dispose();
    this.cavern.dispose();
    this.root.clear();
  }
}

/**
 * The baked room of the Lab is the building's box, of which the cavern keeps only the lifts: their
 * wall of stone round the two doors, and the cabins behind it. Everything else of the file is left
 * undrawn, fragment by fragment, so that the hall in the rock stands where the box was. The
 * materials are the floor's own (every floor makes its own set), so no other floor is touched.
 *
 * The file is a few meshes as big as the room, so none of them was ever out of the picture: with
 * the lifts behind the camera, the whole box was still gone through fragment by fragment to draw
 * nothing (1.4 ms of an Intel UHD's frame in the gallery's view, measured by program). Each mesh
 * is told, the first time it is drawn, how little of it is left — and the renderer passes it over
 * when that is not in the picture.
 */
export function keepOnlyTheLifts(scene: Object3D, floorY: number, liftWall: number, z0: number, z1: number, top: number): void {
  const seen = new Set<Material>();
  const kept = new Box3(new Vector3(liftWall - 0.15, -Infinity, z1), new Vector3(Infinity, floorY + top, z0));
  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const drawn = mesh.onBeforeRender;
    mesh.onBeforeRender = function (...args) {
      // Once, when it stands where it is going to stand.
      mesh.onBeforeRender = drawn;
      mesh.geometry.computeBoundingBox();
      const left = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld).intersect(kept);
      if (left.isEmpty()) mesh.visible = false;
      else mesh.geometry.boundingSphere = left.getBoundingSphere(new Sphere()).applyMatrix4(new Matrix4().copy(mesh.matrixWorld).invert());
      drawn.apply(this, args);
    };
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (seen.has(material)) continue;
      seen.add(material);
      const before = material.onBeforeCompile;
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vLabKeep;")
          .replace("#include <project_vertex>", "#include <project_vertex>\nvLabKeep = (modelMatrix * vec4(transformed, 1.0)).xyz;");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vLabKeep;")
          .replace(
            "void main() {",
            `void main() {\n  if (vLabKeep.x < ${(liftWall - 0.15).toFixed(3)} || vLabKeep.z > ${z0.toFixed(3)} || vLabKeep.z < ${z1.toFixed(3)} || vLabKeep.y > ${(floorY + top).toFixed(3)}) discard;`,
          );
      };
      const key = material.customProgramCacheKey.bind(material);
      material.customProgramCacheKey = () => `${key()}|lab-lifts`;
      material.needsUpdate = true;
    }
  });
}
