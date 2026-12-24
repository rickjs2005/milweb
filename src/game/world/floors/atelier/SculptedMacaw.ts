import {
  AnimationClip,
  AnimationMixer,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  LessDepth,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  ShaderMaterial,
  SkinnedMesh,
  Vector3,
  type AnimationAction,
  type Bone,
  type Texture,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { download } from "@/game/assets/download";
import type { QualityTier } from "@/game/quality/profiles";
import { NOISE_GLSL } from "../lab/shading";
import { seeded } from "./drawings";
import { STAGE_REST } from "./Macaw";
import { SCULPT, SUN } from "./plan";
import { ATELIER_LIGHT_GLSL, type AtelierUniforms } from "./shading";

/**
 * The macaw built on a real bird (the brief "A arara de papel", 20 Dec 2026): the skinned model
 * "Scarlet Macaw" by Mateus Schwaab (CC BY 4.0; credited in the room's panel and in the text
 * version) gives the silhouette — the beak's profile, the long tail, the breast, the axes of the
 * wings — and its flight clip, `Armature|Fly01`, the wings' movement. On it the MilWeb's own paper
 * feathers are laid in rows along the three bones of each wing (`Wing1`, `Wing2`, `Wing3`), each a
 * card folded along its shaft, moving with its bone. Every corner, of the bird and of the feathers,
 * keeps where it was across the bird in the arrival's pose (`aGlobal`, 0 at the left wing's tip as
 * seen from the lifts, 1 at the right's): the stage moves two soft frontiers along it — graphite,
 * then folded paper, then colour — independently of the clip's time, so the drawing beats with the
 * wings and the change goes back and forth with the visitor's hand.
 */

export const MACAW_MODEL_URL = "/models/atelier/scarlet-macaw.glb";
const FLIGHT = "Armature|Fly01";

/** The decoded file: its scene, its clips, its painted texture (the bird's colours and the cut-outs of its feathers). */
export interface MacawModel {
  readonly scene: Group;
  readonly clips: readonly AnimationClip[];
  readonly texture: Texture | null;
  dispose(): void;
}

/** Downloads and decodes the bird; null if it cannot be had (the room then keeps the bird it draws itself). */
export async function loadMacawModel(): Promise<MacawModel | null> {
  try {
    const bytes = await download(MACAW_MODEL_URL, "the macaw", () => {}, new AbortController().signal);
    const gltf = await new GLTFLoader().parseAsync(bytes, "");
    if (!AnimationClip.findByName(gltf.animations, FLIGHT)) return null;
    let texture: Texture | null = null;
    gltf.scene.traverse((object) => {
      if ((object as SkinnedMesh).isSkinnedMesh) texture ??= ((object as SkinnedMesh).material as MeshBasicMaterial).map ?? null;
    });
    return {
      scene: gltf.scene,
      clips: gltf.animations,
      texture,
      dispose() {
        gltf.scene.traverse((object) => {
          const mesh = object as SkinnedMesh;
          if (!mesh.isMesh) return;
          mesh.geometry.dispose();
          (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => material.dispose());
        });
        texture?.dispose();
      },
    };
  } catch {
    return null;
  }
}

/** Which of the three matters a corner is in, for a stage (the same frontiers as the drawn bird's: Macaw.ts). */
const STAGE_GLSL = /* glsl */ `
  uniform float uStage;
  vec3 matterOf(float g) {
    float b1 = 1.25 - 1.8 * uStage;
    float b2 = 1.5 - 1.8 * uStage;
    float origamiOn = smoothstep(b1 - 0.035, b1 + 0.035, g);
    float feathersOn = smoothstep(b2 - 0.035, b2 + 0.035, g);
    return vec3(1.0 - origamiOn, origamiOn - feathersOn, feathersOn);
  }
`;

const VERTEX = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  uniform float uFloorY;
  uniform float uTime;
  uniform float uCalm;
  attribute vec3 aBary;
  attribute float aGlobal;
  attribute vec4 aCard;
  varying vec3 vHall;
  varying vec3 vBary;
  varying vec4 vCard;
  varying vec3 vMatter;
  varying vec3 vLocal;
  varying vec2 vUv;
  ${STAGE_GLSL}
  void main() {
    vUv = uv;
    vBary = aBary;
    vCard = aCard;
    vMatter = matterOf(aGlobal);
    vLocal = position;
    #include <skinbase_vertex>
    #include <begin_vertex>
    // A paper feather's point stirs a little after its root: the tip follows the shoulder late. (In the
    // model's own space, before skinning: a hundredth of the scene's units — the file is scaled by 100.)
    if (aCard.x > 0.5) transformed.y += sin(uTime * 2.4 + aCard.w * 17.0) * 0.014 * aCard.y * aCard.y * (1.0 - uCalm);
    #include <skinning_vertex>
    vec4 world = modelMatrix * vec4(transformed, 1.0);
    vHall = world.xyz - vec3(0.0, uFloorY, 0.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uFloorY;
  uniform float uTime;
  uniform sampler2D uMap;
  varying vec3 vHall;
  varying vec3 vBary;
  varying vec4 vCard;
  varying vec3 vMatter;
  varying vec3 vLocal;
  varying vec2 vUv;
  ${NOISE_GLSL}
  ${ATELIER_LIGHT_GLSL}

  // The bird's own colours carried to the warm range of the brief: vermilion, orange and coral; its
  // black beak and its white face kept as they are.
  vec3 warmed(vec3 colour) {
    float lum = dot(colour, vec3(0.3, 0.59, 0.11));
    float saturation = max(max(colour.r, colour.g), colour.b) - min(min(colour.r, colour.g), colour.b);
    vec3 warm = mix(vec3(0.74, 0.08, 0.04), vec3(1.0, 0.42, 0.09), smoothstep(0.16, 0.42, lum));
    warm = mix(warm, vec3(1.0, 0.62, 0.46), smoothstep(0.5, 0.75, lum) * 0.6);
    // A real scarlet macaw's wings end in blue and green: the brief's are red to the tips, so those
    // go a deep vermilion, darker than the rest, as flight feathers are, even where they are greyish.
    float cold = smoothstep(0.015, 0.12, colour.b - colour.r) + smoothstep(0.02, 0.12, colour.g - colour.r) * 0.8;
    cold = clamp(cold, 0.0, 1.0);
    warm = mix(warm, vec3(0.6, 0.07, 0.05) + vec3(0.25, 0.08, 0.02) * lum, cold);
    return mix(colour, warm, max(smoothstep(0.12, 0.25, saturation) * 0.9, cold));
  }

  void main() {
    float paperFeather = step(0.5, vCard.x);
    vec4 painted = texture2D(uMap, vUv);
    // The model's cut-outs (the edges of its feathers) are kept: where its paint is clear, nothing.
    if (paperFeather < 0.5 && painted.a < 0.5) discard;
    vec3 dx = dFdx(vHall);
    vec3 dy = dFdy(vHall);
    vec3 n = normalize(cross(dx, dy));
    vec3 world = vHall + vec3(0.0, uFloorY, 0.0);
    vec3 view = normalize(cameraPosition - world);
    if (dot(n, view) < 0.0) n = -n;
    float along = vCard.y;
    float across = vCard.z;
    float wobble = labNoise(vec3(vHall * 9.0));
    // Pencil lines as wide on the screen whatever the distance: the edges of the facets and feathers,
    // the outline of the model's cut-outs, the shaft of a paper feather.
    vec3 width = fwidth(vBary) * (1.0 + wobble * 0.8);
    vec3 edges = smoothstep(width * 0.4, width * 1.4, vBary);
    // The paper feathers' outlines; on the model, the pencil follows its painting instead of its triangles.
    float line = (1.0 - min(min(edges.x, edges.y), edges.z)) * paperFeather;
    float cut = (1.0 - paperFeather) * (1.0 - smoothstep(0.0, fwidth(painted.a) * 1.6 + 0.001, abs(painted.a - 0.5)));
    float drawnInPaint = (1.0 - paperFeather) * smoothstep(0.03, 0.12, length(fwidth(painted.rgb)) * (0.8 + wobble * 0.4));
    cut = max(cut, drawnInPaint * 0.85);
    // The model's facets as construction lines, fainter than the drawing's own; its outline where it turns away.
    float construction = (1.0 - min(min(edges.x, edges.y), edges.z)) * (1.0 - paperFeather) * 0.38;
    float outline = smoothstep(0.82, 0.96, 1.0 - abs(dot(n, view))) * 0.7;
    cut = max(cut, max(construction, outline));
    float shaftWidth = fwidth(across) * 1.2;
    float shaft = paperFeather * (1.0 - smoothstep(shaftWidth * 0.5, shaftWidth * 1.5, abs(across))) * step(0.04, along);
    float stripes = (vLocal.x + vLocal.y * 0.6 + vLocal.z * 0.4) * 0.14;
    float stripeWidth = fwidth(stripes);
    float hatching = (1.0 - smoothstep(0.0, stripeWidth * 1.2, abs(fract(stripes) - 0.5) - 0.5 + stripeWidth)) * smoothstep(0.45, 0.8, labNoise(vec3(vLocal * 0.02)));
    vec3 paper = vec3(0.93, 0.89, 0.8);
    vec3 graphite = vec3(0.16, 0.15, 0.14);
    // The drawing: ivory, pencil on it; a paper feather's point only its outline, open to the air.
    vec3 drawn = mix(paper, graphite, max(max(line, cut), shaft * 0.6) * 0.92);
    drawn = mix(drawn, graphite, hatching * 0.32);
    float open = paperFeather * step(0.62, along) * (1.0 - line);
    if (vMatter.x > 0.5 && open > 0.5) discard;
    // Folded paper: ivory, lit by its facets, its folds a little darker.
    vec3 folded = vec3(0.92, 0.88, 0.79) * (1.0 - line * 0.2);
    // Colour: the model's paint, warmed; a paper feather in the room's reds and oranges, its shaft and point.
    vec3 feather = mix(vec3(0.84, 0.13, 0.05), vec3(1.0, 0.5, 0.12), vCard.w * 0.7 + along * 0.2);
    feather = mix(feather, vec3(1.0, 0.36, 0.24), step(0.66, vCard.w) * 0.6);
    feather *= 0.8 + 0.3 * along;
    feather *= 1.0 - shaft * 0.3;
    vec3 coloured = mix(warmed(painted.rgb), feather, paperFeather);
    vec3 base = drawn * vMatter.x + folded * vMatter.y + coloured * vMatter.z;
    float sunHere = sunlit(vHall) * uSun;
    vec3 light = atelierLightSun(vHall, n, sunHere);
    vec3 lit = base * light * 1.2;
    vec3 colour = mix(lit, base * (0.62 + 0.38 * light), vMatter.x * 0.85);
    float sun = sunHere;
    colour += SUN_COLOUR * pow(max(dot(reflect(-SUN_DIR, n), view), 0.0), 16.0) * 0.1 * sun * (vMatter.y + vMatter.z);
    colour = airOf(colour, length(cameraPosition - world));
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SHADOW_VERTEX = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  uniform float uFloorY;
  attribute float aGlobal;
  attribute vec4 aCard;
  varying vec3 vHall;
  varying vec3 vMatter;
  varying vec4 vCard;
  varying vec2 vUv;
  ${STAGE_GLSL}
  const vec3 SUN_TO = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
  void main() {
    vUv = uv;
    vCard = aCard;
    vMatter = matterOf(aGlobal);
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 world = modelMatrix * vec4(transformed, 1.0);
    vec3 hall = world.xyz - vec3(0.0, uFloorY, 0.0);
    hall -= SUN_TO * (hall.y / SUN_TO.y);
    hall.y = 0.006;
    vHall = hall;
    gl_Position = projectionMatrix * viewMatrix * vec4(hall + vec3(0.0, uFloorY, 0.0), 1.0);
  }
`;
const SHADOW_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vHall;
  varying vec3 vMatter;
  varying vec4 vCard;
  varying vec2 vUv;
  ${ATELIER_LIGHT_GLSL}
  void main() {
    float paperFeather = step(0.5, vCard.x);
    if (paperFeather < 0.5 && texture2D(uMap, vUv).a < 0.5) discard;
    float open = paperFeather * step(0.62, vCard.y);
    float casting = 1.0 - vMatter.x * (0.55 + open * 0.45);
    float a = 0.42 * sunlit(vec3(vHall.x, 0.02, vHall.z)) * uSun * casting;
    if (a < 0.01) discard;
    gl_FragColor = vec4(0.07, 0.045, 0.03, a);
  }
`;

/** Bones of the head and of the tail, by the start of their names (the loader drops the dots). */
const HEAD = ["Neck", "Head", "BeakTop", "BeakBottom"];
const TAIL = ["Tail1", "Tail2", "Tail3", "Spine4"];

export class SculptedMacaw {
  readonly root = new Group();
  private readonly mixer: AnimationMixer;
  private readonly action: AnimationAction;
  private readonly materials: ShaderMaterial[] = [];
  private readonly feathers: SkinnedMesh;
  private featherShadow: SkinnedMesh | null = null;
  private readonly neck: Bone | null;
  private readonly neckRest = new Quaternion();
  private readonly turn = new Quaternion();
  private target = STAGE_REST;
  private stage = STAGE_REST;
  /** Where the flight clip is held (seconds), and where it is going: the opening of the wings. */
  private pose = 0;
  private watched = false;
  private clock = 0;
  /** The point of the tail on the floor's plan, in the arrival's pose: the graphite strands go from it to the page. */
  readonly tailTip = new Vector3();

  constructor(
    shared: AtelierUniforms,
    private readonly calm: boolean,
    private readonly model: MacawModel,
  ) {
    this.root.name = "Atelier:macaw";
    const { scene } = model;
    let mesh: SkinnedMesh | null = null;
    scene.traverse((object) => {
      if ((object as SkinnedMesh).isSkinnedMesh) mesh ??= object as SkinnedMesh;
    });
    if (!mesh) throw new Error("The macaw's file has no skinned mesh.");
    const bird: SkinnedMesh = mesh;
    const clip = AnimationClip.findByName(model.clips as AnimationClip[], FLIGHT)!;
    this.mixer = new AnimationMixer(scene);
    this.action = this.mixer.clipAction(clip).play();
    this.action.paused = true;
    this.action.time = 0;
    this.mixer.update(0);
    scene.updateMatrixWorld(true);

    const bones = bird.skeleton.bones;
    const named = (prefix: string) => bones.find((bone) => bone.name.startsWith(prefix)) ?? null;
    this.neck = named("Neck");
    if (this.neck) this.neckRest.copy(this.neck.quaternion);
    // The head turned on the neck to the right of the picture out of the lifts: the beak in profile.
    this.turn.setFromAxisAngle(new Vector3(0, 1, 0), SCULPT.look);

    // Where each corner of the bird is in the arrival's pose, across the bird and by what moves it.
    const source = bird.geometry;
    const count = source.getAttribute("position").count;
    const skinIndex = source.getAttribute("skinIndex");
    const skinWeight = source.getAttribute("skinWeight");
    const posed: Vector3[] = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let tail = new Vector3();
    for (let i = 0; i < count; i += 1) {
      const p = bird.getVertexPosition(i, new Vector3()).applyMatrix4(bird.matrixWorld);
      posed.push(p);
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      if (p.z < minZ) {
        minZ = p.z;
        tail = p.clone();
      }
    }
    const dominant = (i: number) => {
      let best = 0;
      let weight = -1;
      for (let k = 0; k < 4; k += 1) {
        if (skinWeight.getComponent(i, k) > weight) {
          weight = skinWeight.getComponent(i, k);
          best = skinIndex.getComponent(i, k);
        }
      }
      return best;
    };
    const kindOf = (i: number) => {
      const name = bones[dominant(i)]?.name ?? "";
      return HEAD.some((prefix) => name.startsWith(prefix)) ? "head" : TAIL.some((prefix) => name.startsWith(prefix)) ? "tail" : "body";
    };
    const globalOf = posed.map((p, i) => {
      const across = (p.x - minX) / (maxX - minX || 1);
      const kind = kindOf(i);
      // The head is the feathers' (its dark beak and its pale face read in profile); the tail is still the drawing's.
      return kind === "head" ? Math.min(1, across + 0.27) : kind === "tail" ? 0.12 : across;
    });

    // The bird's own geometry, one corner per triangle corner (for its pencil lines), told where it is across the bird.
    const flat = source.toNonIndexed();
    const order = source.index ? Array.from(source.index.array as ArrayLike<number>) : Array.from({ length: count }, (_, i) => i);
    flat.setAttribute("aGlobal", new BufferAttribute(new Float32Array(order.map((i) => globalOf[i]!)), 1));
    flat.setAttribute("aBary", new BufferAttribute(barycentric(order.length), 3));
    flat.setAttribute("aCard", new BufferAttribute(new Float32Array(order.length * 4), 4));
    bird.geometry = flat;
    source.dispose();

    const uniforms = { ...shared, uStage: { value: STAGE_REST }, uCalm: { value: calm ? 1 : 0 }, uMap: { value: model.texture } };
    const material = new ShaderMaterial({ uniforms, side: DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT });
    const shadow = new ShaderMaterial({ uniforms, transparent: true, depthFunc: LessDepth, vertexShader: SHADOW_VERTEX, fragmentShader: SHADOW_FRAGMENT });
    this.materials.push(material, shadow);
    (bird.material as MeshBasicMaterial).dispose();
    bird.material = material;
    bird.frustumCulled = false;

    // The paper feathers on the wings' bones, in the arrival's pose; bound to the same skeleton.
    const span = { minX, maxX };
    const wingFaces: { centre: Vector3; normal: Vector3; left: boolean }[] = [];
    for (let k = 0; k + 2 < order.length; k += 3) {
      const [a, b, c] = [order[k]!, order[k + 1]!, order[k + 2]!];
      const name = bones[dominant(a)]?.name ?? "";
      if (!name.startsWith("Wing")) continue;
      const centre = posed[a]!.clone().add(posed[b]!).add(posed[c]!).multiplyScalar(1 / 3);
      const normal = new Vector3().crossVectors(posed[b]!.clone().sub(posed[a]!), posed[c]!.clone().sub(posed[a]!)).normalize();
      // The side seen from below — from the lifts and from beside the table — is the one the paper is laid on.
      if (normal.y > 0) normal.negate();
      wingFaces.push({ centre, normal, left: centre.x > 0 });
    }
    const surface = (point: Vector3) => {
      let best = wingFaces[0];
      let nearest = Infinity;
      for (const face of wingFaces) {
        if (face.left !== point.x > 0) continue;
        const distance = face.centre.distanceToSquared(point);
        if (distance < nearest) {
          nearest = distance;
          best = face;
        }
      }
      return best ? { at: best.centre, normal: best.normal } : null;
    };
    const geometry = featherGeometry(bird, span, (p) => (p.x - minX) / (maxX - minX || 1), surface);
    this.feathers = new SkinnedMesh(geometry, material);
    this.feathers.name = "Atelier:macaw-feathers";
    this.feathers.frustumCulled = false;
    bird.parent!.add(this.feathers);
    this.feathers.position.copy(bird.position);
    this.feathers.quaternion.copy(bird.quaternion);
    this.feathers.scale.copy(bird.scale);
    this.feathers.bind(bird.skeleton, bird.bindMatrix);
    // Their shadows on the sunlit floor: the bird and its feathers carried down along the sun.
    for (const caster of [bird, this.feathers]) {
      const shade = new SkinnedMesh(caster.geometry, shadow);
      if (caster === this.feathers) this.featherShadow = shade;
      shade.name = `${caster.name}:shadow`;
      shade.frustumCulled = false;
      shade.renderOrder = 2;
      caster.parent!.add(shade);
      shade.position.copy(caster.position);
      shade.quaternion.copy(caster.quaternion);
      shade.scale.copy(caster.scale);
      shade.bind(bird.skeleton, bird.bindMatrix);
    }

    // The whole bird put in the room: its frame, its size.
    const frame = sculptFrame();
    this.root.matrixAutoUpdate = false;
    this.root.matrix.copy(frame);
    this.root.add(scene);
    this.tailTip.copy(tail).applyMatrix4(frame);
  }

  setStage(stage: number | null): void {
    this.target = stage === null ? STAGE_REST : Math.min(1, Math.max(0, stage));
  }

  get current(): number {
    return this.stage;
  }

  /** Watched (the arrival's moment, the drawing given life, the visitor near its table): the wings open a little, and back. */
  lift(on: boolean): void {
    this.watched = on;
  }

  /** A slow device: fewer paper feathers (every other one of the outer row goes), and only the bird's own shadow. */
  setTier(tier: QualityTier): void {
    const low = tier === "low";
    this.feathers.geometry.setDrawRange(0, low ? (this.feathers.geometry.userData.essential as number) : Infinity);
    if (this.featherShadow) this.featherShadow.visible = !low;
  }

  update(delta: number): void {
    this.clock += delta;
    this.stage += (this.target - this.stage) * (1 - Math.exp(-delta * 4.5));
    for (const material of this.materials) material.uniforms.uStage!.value = this.stage;
    // The clip is never played through: held at the arrival's pose, gone gently through its first
    // stretch and back while somebody watches — open, wider, open again.
    const wanted = this.calm ? 0 : this.watched ? 0.08 - 0.08 * Math.cos(this.clock * 1.4) : 0.012 - 0.012 * Math.cos(this.clock * 0.9);
    this.pose += (wanted - this.pose) * (1 - Math.exp(-delta * 3));
    this.action.time = this.pose;
    if (this.neck) this.neck.quaternion.copy(this.neckRest);
    this.mixer.update(0);
    if (this.neck) this.neck.quaternion.multiply(this.turn);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model.scene);
    this.feathers.geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.model.dispose();
    this.root.removeFromParent();
  }
}

/** The bird's frame on the floor's plan: where it is, the way it flies, how it climbs, its size. */
export function sculptFrame(): Matrix4 {
  const level = Math.cos(SCULPT.climb);
  const forward = new Vector3(Math.sin(SCULPT.bearing) * level, Math.sin(SCULPT.climb), -Math.cos(SCULPT.bearing) * level).normalize();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  // The model's +x is the bird's left wing: the one to the right of the picture out of the lifts.
  const m = new Matrix4().makeBasis(right.negate(), up, forward);
  m.scale(new Vector3(SCULPT.scale, SCULPT.scale, SCULPT.scale));
  m.setPosition(SCULPT.x, SCULPT.y, SCULPT.z);
  return m;
}

/** (1,0,0), (0,1,0), (0,0,1) for each triangle's corners. */
function barycentric(corners: number): Float32Array {
  const out = new Float32Array(corners * 3);
  for (let i = 0; i < corners; i += 1) out[i * 3 + (i % 3)] = 1;
  return out;
}

/**
 * The paper feathers, in rows along the three bones of each wing, in the arrival's pose: coverts
 * along the leading edge, secondaries behind them, primaries fanned from the last bone to the tip.
 * Each is folded along its shaft (its middle line stands a little out of its plane), and is bound
 * whole to the bone under its root.
 */
function featherGeometry(
  bird: SkinnedMesh,
  span: { minX: number; maxX: number },
  across: (p: Vector3) => number,
  surface: (p: Vector3) => { at: Vector3; normal: Vector3 } | null,
): BufferGeometry {
  const bones = bird.skeleton.bones;
  const random = seeded(2112);
  const positions: number[] = [];
  const bary: number[] = [];
  const card: number[] = [];
  const global: number[] = [];
  const index: number[] = [];
  const weights: number[] = [];
  // Each feather's corners, and whether a slow device can do without it (every other one of the outer row).
  const chunks: { start: number; count: number; spare: boolean }[] = [];
  let spare = false;
  const world = (bone: Bone) => bone.getWorldPosition(new Vector3());
  // A world point in the arrival's pose → where it is in the bind space of the bone that moves it.
  // Skinning puts a corner at  world = meshWorld · bindInverse · bone · boneInverse · bind · p  (weight one):
  // undone in the other order.
  const toBind = (bone: number) =>
    new Matrix4()
      .copy(bird.bindMatrix)
      .invert()
      .multiply(new Matrix4().copy(bird.skeleton.boneInverses[bone]!).invert())
      .multiply(new Matrix4().copy(bones[bone]!.matrixWorld).invert())
      .multiply(new Matrix4().copy(bird.bindMatrixInverse).invert())
      .multiply(new Matrix4().copy(bird.matrixWorld).invert());
  for (const side of ["l", "r"] as const) {
    const at = (n: number) => bones.findIndex((bone) => bone.name.startsWith(`Wing${n}${side}`));
    const ids = [at(1), at(2), at(3)];
    if (ids.some((id) => id < 0)) continue;
    const [p1, p2, p3] = ids.map((id) => world(bones[id]!)) as [Vector3, Vector3, Vector3];
    const extreme = side === "l" ? span.maxX : span.minX;
    const hand = p3.clone().sub(p2).normalize();
    const tip = p3.clone().addScaledVector(hand, Math.abs((extreme - p3.x) / (hand.x || 1)) * 0.96);
    const wingLength = tip.distanceTo(p1);
    const back = new Vector3(0, 0, -1);
    const feather = (near: Vector3, wanted: Vector3, length: number, width: number, kind: number, bone: number) => {
      // Laid on the wing itself: on the face of it nearest, a hair off it, its length along it.
      const face = surface(near);
      if (!face) return;
      const start = positions.length / 3;
      chunks.push({ start, count: 0, spare });
      const normal = face.normal.clone();
      const root = near.clone().sub(face.at).projectOnPlane(normal).add(face.at).addScaledVector(normal, 2.5);
      const spanDir = wanted.clone().projectOnPlane(normal).normalize();
      const sideways = new Vector3().crossVectors(normal, spanDir).normalize();
      const crease = width * 0.22;
      const point = (t: number, s: number, lift: number) => root.clone().addScaledVector(spanDir, length * t).addScaledVector(sideways, (width / 2) * s).addScaledVector(normal, lift);
      const corners = [point(0, -0.6, 0), point(0, 0, crease), point(0, 0.6, 0), point(0.7, -1, 0), point(0.7, 0, crease), point(0.7, 1, 0), point(1, 0, crease * 0.4)];
      const cardOf = [
        [0, -0.6],
        [0, 0],
        [0, 0.6],
        [0.7, -1],
        [0.7, 0],
        [0.7, 1],
        [1, 0],
      ];
      const transform = toBind(bone);
      const tone = random();
      // Six triangles: each half folded up to the shaft.
      const triangles = [
        [0, 1, 4],
        [0, 4, 3],
        [1, 2, 5],
        [1, 5, 4],
        [3, 4, 6],
        [4, 5, 6],
      ];
      for (const triangle of triangles) {
        triangle.forEach((corner, k) => {
          const p = corners[corner]!;
          const g = across(p);
          const bound = p.clone().applyMatrix4(transform);
          positions.push(bound.x, bound.y, bound.z);
          bary.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
          card.push(kind, cardOf[corner]![0]!, cardOf[corner]![1]!, tone);
          global.push(g);
          index.push(bone, 0, 0, 0);
          weights.push(1, 0, 0, 0);
        });
      }
    };
    // Two rows of coverts along the whole wing, from the shoulder to near the tip, shingled: each
    // feather on the bone under its root, longer towards the hand, the outer row a little further back.
    for (const [row, behind] of [
      [0, 14],
      [1, 46],
    ] as const) {
      const count = 11;
      for (let i = 0; i < count; i += 1) {
        const t = (i + 0.5) / count;
        // Along the bones: the first third on the first two, the rest out along the hand to the tip.
        const near = t < 0.35 ? p1.clone().lerp(p3, t / 0.35) : p3.clone().lerp(tip, ((t - 0.35) / 0.65) * 0.82);
        const bone = t < 0.18 ? ids[0]! : t < 0.35 ? ids[1]! : ids[2]!;
        const along = back.clone().addScaledVector(hand, 0.18 + t * 0.35).normalize();
        spare = row === 1 && i % 2 === 1;
        feather(near.addScaledVector(back, behind), along, wingLength * (0.15 + t * 0.07 + row * 0.04) * (0.9 + random() * 0.2), wingLength * (0.07 + row * 0.01), 1 + row, bone);
      }
    }
  }
  // The feathers a slow device keeps first, the spare ones after them: it draws only the first part.
  const total = positions.length / 3;
  chunks.forEach((chunk, k) => (chunk.count = (chunks[k + 1]?.start ?? total) - chunk.start));
  const order = [...chunks.filter((chunk) => !chunk.spare), ...chunks.filter((chunk) => chunk.spare)];
  const sorted = (values: number[], size: number) => order.flatMap((chunk) => values.slice(chunk.start * size, (chunk.start + chunk.count) * size));
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(sorted(positions, 3)), 3));
  geometry.setAttribute("aBary", new BufferAttribute(new Float32Array(sorted(bary, 3)), 3));
  geometry.setAttribute("aCard", new BufferAttribute(new Float32Array(sorted(card, 4)), 4));
  geometry.setAttribute("aGlobal", new BufferAttribute(new Float32Array(sorted(global, 1)), 1));
  geometry.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(sorted(index, 4)), 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(new Float32Array(sorted(weights, 4)), 4));
  geometry.userData.essential = order.filter((chunk) => !chunk.spare).reduce((sum, chunk) => sum + chunk.count, 0);
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(positions.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}
