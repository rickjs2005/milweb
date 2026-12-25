import {
  PMREMGenerator,
  Vector2,
  Vector3,
  type Camera,
  type Group,
  type Material,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
  type Texture,
  type WebGLCubeRenderTarget,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { activity } from "@/i18n";
import { ENTRANCE, HQ, LOBBY_VOLUME } from "@/game/world/layout";
import { nearestPresenceDistance } from "@/game/world/presence";
import type { ExteriorAssets } from "./assets";
import { AutomaticDoor } from "./automaticDoor";
import { GLASS, isLightRole, isSurface, METAL, NODE } from "./contract";
import { createExteriorMaterials, type ExteriorMaterials } from "./materials";
import { moonOnStone, nightUniforms } from "@/game/world/night/night";
import type { PlanarReflection } from "./planarReflection";
import { cutWall } from "./wall";

/** Scene-linear exposure the night scene is graded at. */
const EXPOSURE = 1.15;
/**
 * The plaza's stone (24 Dec 2026, Rick's brief "Fachada e térreo", 02): dark satin basalt. Until then it was as much of a mirror
 * as the pools beside it: the building stood in it whole, upside down, and the visitor's feet could not be told from their
 * reflection. Now it keeps the light of the façade as a glow with no edges; what is sharp, and moves, is the water.
 */
const PLAZA_FINISH = { paving: { roughness: 0.38, reflections: 0.3 } } as const;
/** Where the reflection probe stands: over the plaza, facing the entrance. */
const PROBE_POSITION = new Vector3(0, 3.2, 13);
/**
 * Blur (radians) applied to the probe before it is prefiltered. The luminaires are thinner
 * than a probe texel, so they rasterise as dotted lines; without this, glossy floors
 * reflect rows of bright dots instead of lines of light.
 */
const PROBE_BLUR = 0.04;
/** Where the lobby's own probe stands: in the middle of the room, over everybody's head. */
const LOBBY_PROBE = new Vector3(...LOBBY_VOLUME.probe);
/** The lobby's probe sees the room, the plaza through the glass and the near towers: no further. */
const LOBBY_FAR = 400;
const CAMERA_NEAR = 0.25;
/** Far enough to see the city to its edge from the top of the arrival. */
const CAMERA_FAR = 2600;

interface Bound {
  doorLeft: Object3D;
  doorRight: Object3D;
  restLeft: number;
  restRight: number;
  /** The flat surfaces that show the mirror pass: hidden while it is being drawn. */
  mirrors: Mesh[];
}

/** Swaps the file's placeholder materials for the runtime ones and finds the moving parts. */
function bindExterior(root: Group, materials: ExteriorMaterials): Bound {
  const find = (name: string): Object3D => {
    const object = root.getObjectByName(name);
    if (!object) throw new Error(`Exterior asset is missing the node "${name}".`);
    return object;
  };

  const mirrors: Mesh[] = [];
  let hasPaving = false;
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as Material).name;
    if (isSurface(name)) {
      mesh.material = materials.surfaces[name];
      if (name === "paving" || name === "water") mirrors.push(mesh);
      hasPaving ||= name === "paving";
    } else if (isLightRole(name)) {
      mesh.material = materials.lights[name];
    } else if (name === METAL) {
      mesh.material = materials.metal;
    } else if (name === GLASS) {
      mesh.material = materials.glass;
      mesh.renderOrder = 2;
    } else {
      throw new Error(`Exterior asset uses an unknown material "${name}".`);
    }
  });
  // The wall with the monogram is steel in the file, like the vestibule and the lifts' cabins.
  const wall = cutWall(root, materials.surfaces.steel);
  if (wall) wall.material = materials.wall;
  if (!hasPaving) throw new Error('Exterior asset has no "paving" surface.');

  const doorLeft = find(NODE.doorLeft);
  const doorRight = find(NODE.doorRight);
  for (const name of [NODE.static, NODE.lights, NODE.glass, NODE.frames, NODE.sign]) find(name);

  // Nothing but the doors ever moves: freeze every other transform.
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    object.matrixAutoUpdate = object === doorLeft || object === doorRight;
  });

  return { doorLeft, doorRight, restLeft: doorLeft.position.x, restRight: doorRight.position.x, mirrors };
}

export interface ProbeSettings {
  readonly size: number;
  readonly bounces: number;
}

/**
 * The exterior as a running system, independent of React: materials, the reflection probe,
 * the plaza's mirror pass and the automatic doors. The component that hosts it only
 * forwards lifecycle and one `update` per frame.
 */
export class ExteriorRuntime {
  readonly root: Group;

  private readonly materials: ExteriorMaterials;
  private readonly bound: Bound;
  private readonly door = new AutomaticDoor({ openRadius: 7, closeRadius: 8.5, travelTime: 1.6 });
  private readonly bufferSize = new Vector2();

  private mirrorScale: number | null = null;
  private environment: WebGLRenderTarget | null = null;
  private environmentScene: Scene | null = null;
  /** The lobby's own reflections: what is inside it shows this, fragment by fragment. */
  private lobby: WebGLCubeRenderTarget | null = null;

  private entranceListener: (open: boolean) => void = () => {};
  private power = 1;
  /** False while the visitor is on a floor: the plaza is not on screen, so it is not mirrored. */
  private active = true;

  /** `mirror` is the building's one mirror pass: this draws the plaza with it while on stage. */
  constructor(
    assets: ExteriorAssets,
    private readonly mirror: PlanarReflection,
  ) {
    this.root = assets.scene;
    this.materials = createExteriorMaterials(assets.lightmap, { lobby: LOBBY_VOLUME, moon: moonOnStone, finish: PLAZA_FINISH });
    this.bound = bindExterior(assets.scene, this.materials);
  }

  /** The lobby's probe, for whatever stands in the lobby and is not the building (the lifts' doors). */
  get lobbyEnvironment(): Texture | null {
    return this.lobby?.texture ?? null;
  }

  /** How far each door leaf has slid from shut, in metres. Physics moves its colliders by it. */
  get doorTravel(): number {
    return HQ.doors.travel * this.door.openness;
  }

  /** How much of the building's lighting is on, 0..1. The opening sequence brings it up. */
  setPower(power: number): void {
    if (Math.abs(power - this.power) < 1e-3) return;
    this.power = power;
    this.materials.setPower(power);
  }

  /** Says whether the exterior is on screen. Off, the mirror pass is not drawn. */
  setActive(active: boolean): void {
    this.active = active;
  }

  /** Puts the building's own reflections back on the scene, after a floor's room had its turn. */
  restoreEnvironment(scene: Scene): void {
    if (this.environment) scene.environment = this.environment.texture;
  }

  /** Lets the entrance close behind whoever it opened for, even with somebody standing near. */
  releaseEntrance(): void {
    if (!this.door.wantsOpen) return;
    this.door.release();
    // The sensor did not change its mind by itself: whoever listens has to be told.
    this.entranceListener(false);
  }

  /** Registers who hears about the entrance sensor changing its mind (one listener). */
  listenToEntrance(listener: (open: boolean) => void): void {
    this.entranceListener = listener;
  }

  /** Enables the plaza's mirror pass at a fraction of the drawing buffer, or disables it with null. */
  setMirrorScale(scale: number | null): void {
    if (scale === this.mirrorScale) return;
    this.mirrorScale = scale;
    if (scale === null) {
      // Nobody draws with the pass at this quality: its picture is given back.
      this.mirror.release();
      this.materials.planar.texture.value = null;
      this.materials.planar.mix.value = 0;
    } else {
      this.materials.planar.texture.value = this.mirror.target.texture;
    }
    this.materials.setPlanarEnabled(scale !== null);
  }

  /**
   * Compiles every program and captures the reflection probe. Resolves true when the scene
   * is ready to be shown, false when `isCancelled` turned true along the way.
   *
   * `apart` is what neither the probes nor the mirror ever draw (it is on a layer of its own, lobby/layer.ts): it is linked for
   * the screen and for nothing else. Linked for the other passes too, the lobby's things were twenty programs that nobody
   * drew with, and more than a second of the visitor's wait (measured on the Intel UHD, 25 Dec 2026).
   */
  async warmUp(
    gl: WebGLRenderer,
    scene: Scene,
    camera: PerspectiveCamera,
    probe: ProbeSettings,
    isCancelled: () => boolean,
    onProgress: (fraction: number, activity: string) => void,
    apart: readonly Object3D[] = [],
  ): Promise<boolean> {
    gl.toneMappingExposure = EXPOSURE;
    // The asphalt is cut to the headquarters' block with clipping planes of its own.
    gl.localClippingEnabled = true;
    camera.near = CAMERA_NEAR;
    camera.far = CAMERA_FAR;
    camera.updateProjectionMatrix();

    // A program is linked the first time something is drawn with it, and until that is done
    // the page stands still — on Windows, for seconds. So every variant this warm-up draws
    // with is linked beforehand, off the main thread where the browser can: the probe draws to
    // a render target (no tone mapping, another colour space), from its second pass on with an
    // environment, and the screen needs the environment too.
    const offscreen = new WebGLRenderTarget(1, 1);
    const pmrem = new PMREMGenerator(gl);
    const mirrorMix = this.materials.planar.mix.value;
    try {
      for (let bounce = 0; bounce < probe.bounces; bounce += 1) {
        onProgress(0.96 + (0.03 * bounce) / probe.bounces, bounce === 0 ? activity.compile : activity.reflect);
        await this.linkFor(gl, scene, camera, offscreen, apart);
        if (isCancelled()) return false;

        // The mirror pass belongs to the main camera: keep it out of the probe's six views.
        this.materials.planar.mix.value = 0;
        // From the second pass on, metals and glass reflect an already lit building.
        const next = pmrem.fromScene(scene, PROBE_BLUR, CAMERA_NEAR, CAMERA_FAR, {
          size: probe.size,
          position: PROBE_POSITION,
        });
        this.materials.planar.mix.value = mirrorMix;
        // A probe from an earlier capture (a quality change) stays in place until its
        // replacement exists, so reflections never blink off.
        scene.environment = next.texture;
        this.environment?.dispose();
        this.environment = next;
        this.environmentScene = scene;
      }

      // The lobby's own probe, taken the same way from inside the room. On its first pass the
      // room still reflects the plaza; from the second, itself. It must be prefiltered to the
      // plaza probe's size: the shader has one mip scale for the two of them.
      // The Moon is the plaza's: the room is lit, and reflects, as it always has.
      nightUniforms.uMoon.value.w = 0;
      for (let bounce = 0; bounce < probe.bounces; bounce += 1) {
        this.materials.planar.mix.value = 0;
        const next = pmrem.fromScene(scene, PROBE_BLUR, CAMERA_NEAR, LOBBY_FAR, {
          size: probe.size,
          position: LOBBY_PROBE,
        }) as WebGLCubeRenderTarget;
        this.materials.planar.mix.value = mirrorMix;
        const sameScale = next.texture.mipmaps.length === (this.environment?.texture.mipmaps.length ?? -1);
        this.materials.setLobbyProbe(sameScale ? next.texture : null);
        this.lobby?.dispose();
        this.lobby = sameScale ? next : null;
        if (!sameScale) {
          next.dispose();
          console.warn("[hq] the lobby's probe came out at another size than the plaza's: the lobby reflects the plaza.");
          break;
        }
        if (isCancelled()) return false;
      }
    } finally {
      nightUniforms.uMoon.value.w = 1;
      this.materials.planar.mix.value = mirrorMix;
      pmrem.dispose();
      offscreen.dispose();
    }

    onProgress(0.99, activity.reflect);
    await this.linkFor(gl, scene, camera, null);
    return !isCancelled();
  }

  /**
   * Links every program the scene needs to be drawn to `target` (the screen when null),
   * without drawing. The programs are created before this returns; only the waiting for
   * them is asynchronous, so the target is back to what it was by then.
   */
  private linkFor(gl: WebGLRenderer, scene: Scene, camera: Camera, target: WebGLRenderTarget | null, apart: readonly Object3D[] = []): Promise<unknown> {
    const previous = gl.getRenderTarget();
    // Out of the scene for as long as it takes to go through it, and back where it was before anything else runs.
    const homes = apart.map((thing) => thing.parent);
    for (const thing of apart) thing.removeFromParent();
    gl.setRenderTarget(target);
    const pending = gl.compileAsync(scene, camera);
    gl.setRenderTarget(previous);
    apart.forEach((thing, index) => homes[index]?.add(thing));
    return pending;
  }

  /** One frame: doors first (they follow whoever is near), then the mirror pass. */
  update(delta: number, gl: WebGLRenderer, scene: Scene, camera: Camera): void {
    this.materials.time.value += delta;
    const flipped = this.door.update(nearestPresenceDistance(ENTRANCE[0], ENTRANCE[2], ENTRANCE[1]), delta);
    if (flipped) this.entranceListener(this.door.wantsOpen);
    const travel = this.doorTravel;
    this.bound.doorLeft.position.x = this.bound.restLeft - travel;
    this.bound.doorRight.position.x = this.bound.restRight + travel;

    if (this.active && this.mirrorScale !== null) {
      gl.getDrawingBufferSize(this.bufferSize);
      this.mirror.setSize(this.bufferSize.x * this.mirrorScale, this.bufferSize.y * this.mirrorScale);
      this.mirror.render(gl, scene, camera, this.bound.mirrors);
      this.materials.planar.matrix.value.copy(this.mirror.matrix);
      this.materials.planar.mix.value = 1;
    }
  }

  /** Drops the probe (the scene loses its environment). Safe to call twice. */
  private releaseProbe(): void {
    if (this.environmentScene && this.environment && this.environmentScene.environment === this.environment.texture) {
      this.environmentScene.environment = null;
    }
    this.environment?.dispose();
    this.environment = null;
    this.environmentScene = null;
    this.materials.setLobbyProbe(null);
    this.lobby?.dispose();
    this.lobby = null;
  }

  /** Frees what is this system's own. The mirror pass belongs to whoever lent it. */
  dispose(): void {
    this.releaseProbe();
    this.mirrorScale = null;
    this.materials.planar.texture.value = null;
    this.materials.planar.mix.value = 0;
    this.materials.setPlanarEnabled(false);
    this.materials.dispose();
  }

}
