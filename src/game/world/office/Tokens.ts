import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  LinearSRGBColorSpace,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { BRAND_COLOURS, type NetworkId } from "@/data/social";
import { AssetLoadError, download } from "@/game/assets/download";
import type { NetworkIcon, TrophySpot } from "@/game/world/places";
import manifest from "./icons.json";

/**
 * Tokens: logos as pieces of metal. One file holds them all (tools/icons builds it): the logos
 * of Rick's networks, which turn over a table of their own in his office and lead out of the
 * building, and those of the tools he works with, which stand in the shelving as trophies do.
 *
 * In the file every token is drawn in a square one unit wide about the origin, reads from +z and
 * is a fifth of a unit thick; how big it is in the room, and where, is the room's to say.
 */
export type IconId = keyof typeof manifest.icons;

export const ICON_IDS = Object.keys(manifest.icons) as IconId[];

export const isIconId = (value: unknown): value is IconId => typeof value === "string" && Object.hasOwn(manifest.icons, value);

/** The file itself: where it is, and how heavy. It travels with the office's floor, never before. */
export const TOKENS_FILE = { url: manifest.url, bytes: manifest.bytes, triangles: manifest.triangles } as const;

/** How much of its square a logo fills: its edges, the square running from -0.5 to 0.5. */
export const iconExtent = (id: IconId): { readonly x: readonly number[]; readonly y: readonly number[] } => manifest.icons[id];

/** The decoded file: a logo's shape, by its name. Whoever asks for a shape does not own it. */
export interface TokenSet {
  geometry(id: IconId): BufferGeometry;
  dispose(): void;
}

const TAU = Math.PI * 2;

/** Satin metal, pale: under the room's light it reads as the interface's paper does. */
const REST = new Color().setRGB(0.66, 0.64, 0.6, LinearSRGBColorSpace);
const FINISH = { metalness: 0.82, roughness: 0.3, envMapIntensity: 1.25 } as const;
/** A little light of its own, so that a face turned away from every lamp is dark metal and not a hole. */
const OWN_LIGHT = 0.045;

/**
 * A shape as plain numbers, in the token's own frame. The file keeps positions and normals as
 * small integers with a transform on the node that undoes it; here they become what they mean,
 * once, so that a shape can be scaled, turned and joined to others like any other.
 */
function plain(source: BufferGeometry, matrix: Matrix4): BufferGeometry {
  const read = (name: "position" | "normal"): BufferAttribute => {
    const from = source.getAttribute(name);
    const values = new Float32Array(from.count * 3);
    for (let index = 0; index < from.count; index += 1) {
      values[index * 3] = from.getX(index);
      values[index * 3 + 1] = from.getY(index);
      values[index * 3 + 2] = from.getZ(index);
    }
    return new BufferAttribute(values, 3);
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", read("position"));
  geometry.setAttribute("normal", read("normal"));
  const index = source.getIndex();
  if (index) geometry.setIndex(new BufferAttribute(Uint32Array.from(index.array as ArrayLike<number>), 1));
  geometry.applyMatrix4(matrix);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Reads a decoded scene into shapes by name. Throws if a logo the manifest lists is not there. */
export function tokensFrom(scene: Object3D): TokenSet {
  scene.updateMatrixWorld(true);
  const shapes = new Map<IconId, BufferGeometry>();
  for (const id of ICON_IDS) {
    const mesh = scene.getObjectByName(id) as Mesh | undefined;
    if (!mesh?.isMesh) throw new Error(`The tokens' file has no "${id}".`);
    shapes.set(id, plain(mesh.geometry, mesh.matrixWorld));
  }
  // What the loader made is not needed again: the plain shapes are the ones that are drawn.
  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
  });
  return {
    geometry: (id) => shapes.get(id)!,
    dispose() {
      for (const shape of shapes.values()) shape.dispose();
      shapes.clear();
    },
  };
}

/** Downloads and decodes the tokens. Rejects with AssetLoadError. */
export async function loadTokens(signal: AbortSignal): Promise<TokenSet> {
  const label = "the office's tokens";
  const bytes = await download(manifest.url, label, () => {}, signal);
  try {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, "");
    signal.throwIfAborted();
    return tokensFrom(gltf.scene);
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AssetLoadError(label, `The GLB could not be read: ${String(error)}`, { cause: error });
  }
}

const metal = (): MeshStandardMaterial =>
  new MeshStandardMaterial({
    color: REST.clone(),
    emissive: REST.clone().multiplyScalar(OWN_LIGHT),
    metalness: FINISH.metalness,
    roughness: FINISH.roughness,
    envMapIntensity: FINISH.envMapIntensity,
    dithering: true,
  });

/** One turn of a token takes this long (seconds). */
const TURN_SECONDS = 9;
/**
 * How much a token lingers face on: 0 turns evenly; nearer 1 it all but stops as it faces the
 * room and hurries through its back. A logo is read from its face, and the back is its mirror.
 */
const LINGER = 0.55;
/** Each token is this far (radians) ahead of the one to its left: the row turns as a wave, not as one. */
const STAGGER = 0.85;
/** How quickly a token comes round to face whoever points at it, lets go again, and takes its colour (1 / seconds). */
const FACE_RATE = 9;
const RELEASE_RATE = 3;
const HEAT_RATE = 10;
/** How quickly the answer to a click dies away. */
const KICK_RATE = 5;
/** A token rises this much (of its own size) while it is pointed at, and floats this much up and down at rest. */
const LIFT = 0.1;
const BOB = 0.03;
const BOB_RATE = 1.15;
/** Below this, a level is as good as where it is going. */
const SETTLED = 0.002;
/** At rest a token's face looks at the room, which is on its table's -z side. */
const FACING_ROOM = Math.PI;
/** In its own colour a token is less of a mirror: the colour is seen as itself, not as a tint on the room. */
const HOT_METALNESS = 0.3;
/** How much of its own colour a token gives off while it is pointed at. */
const GLOW = 0.5;
/** The beam under a token: how bright where it leaves the lamp (it has faded to nothing at the token). */
const BEAM = { rest: 0.11, hot: 0.42, sides: 20 } as const;

const WHITE = new Color(1, 1, 1);
const brand = (hex: string) => new Color().setStyle(hex, SRGBColorSpace);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
/** Where a token is in its turn, as an angle: slow about face on, quick through the back. */
const turned = (phase: number) => phase - LINGER * Math.sin(phase);

/** A colour along a run of colours, 0 at the first and 1 at the last. */
function along(stops: readonly Color[], at: number, into: Color): Color {
  if (stops.length === 1) return into.copy(stops[0]!);
  const scaled = MathUtils.clamp(at, 0, 1) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  return into.copy(stops[index]!).lerp(stops[index + 1]!, scaled - index);
}

/**
 * Lets a material's own glow follow the colours of its vertices: a token filled with a run of
 * colours gives off that run, not one colour over all of it.
 */
function glowByVertex(material: MeshStandardMaterial): void {
  const anchor = "#include <emissivemap_fragment>";
  material.onBeforeCompile = (shader) => {
    if (!shader.fragmentShader.includes(anchor)) {
      throw new Error(`Token shader patch: anchor "${anchor}" not found. Did three.js change?`);
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      anchor,
      `${anchor}\n#ifdef USE_COLOR\n  totalEmissiveRadiance *= vColor.rgb;\n#endif`,
    );
  };
  material.customProgramCacheKey = () => "token-glow-by-vertex";
}

interface NetworkToken {
  readonly network: NetworkId;
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  /** Where it floats, in the world: the layout's numbers, with the floor's height added. */
  readonly icon: NetworkIcon;
  readonly order: number;
  /** Its owner's colour — one, or the run its mark is filled with. */
  readonly colours: readonly Color[];
  /** The one colour that stands for it where only one will do (its beam). */
  readonly tint: Color;
  /** A run of colours is painted on the vertices: white at rest, the run while it is pointed at. */
  readonly paint: { readonly attribute: BufferAttribute; readonly run: Float32Array } | null;
  /** Where it is in its turn, 0..2π: 0 is face on to the room. */
  phase: number;
  /** How far it has left its turn to face somebody (radians). */
  aside: number;
  /** 0 at rest, 1 while it is pointed at or within reach. */
  level: number;
  /** 1 on the frame it is used, dying away: the scene's answer to the click. */
  kick: number;
  /** The level its colours were last painted for. */
  painted: number;
}

/**
 * The tokens of Rick's networks: one for each, floating in a row over a table of their own and
 * turning slowly, each over the lamp that seems to hold it up, in a beam of that lamp's light.
 * The one that is pointed at, or within reach, comes round to face whoever it is, rises a little
 * and takes its owner's own colour — its beam with it; used, it answers once. They are among the
 * few things in the room that move by themselves, and they move only while somebody is on the
 * floor to see them.
 *
 * Independent of React; whoever owns it adds `root` to the scene. `still` is for a visitor who
 * asked for less motion: the tokens then stand face on, and only change colour and turn to them.
 */
export class NetworkTokens {
  readonly root = new Group();
  private readonly tokens: NetworkToken[] = [];
  private readonly beams: Mesh<BufferGeometry, MeshBasicMaterial> | null;
  private readonly scratch = new Color();
  private hot: NetworkId | null = null;
  private clock = 0;
  /** Where whoever is in the room stands, on the plan: a token that is pointed at faces there. */
  private visitor: { x: number; z: number } | null = null;

  constructor(
    icons: readonly NetworkIcon[],
    level: number,
    set: TokenSet,
    private readonly still: boolean,
  ) {
    this.root.name = "NetworkTokens";
    icons.forEach((icon, order) => {
      // A network's token goes by the network's own name.
      if (!isIconId(icon.network)) return;
      const colours = BRAND_COLOURS[icon.network].map(brand);
      const material = metal();
      let geometry = set.geometry(icon.network);
      let paint: NetworkToken["paint"] = null;
      if (colours.length > 1) {
        // The run goes from the lower left of the mark to its upper right, in its own square.
        geometry = geometry.clone();
        const position = geometry.getAttribute("position");
        const run = new Float32Array(position.count * 3);
        for (let vertex = 0; vertex < position.count; vertex += 1) {
          along(colours, (position.getX(vertex) + position.getY(vertex) + 1) / 2, this.scratch).toArray(run, vertex * 3);
        }
        const attribute = new BufferAttribute(new Float32Array(position.count * 3).fill(1), 3);
        geometry.setAttribute("color", attribute);
        material.vertexColors = true;
        glowByVertex(material);
        paint = { attribute, run };
      }
      const mesh = new Mesh(geometry, material);
      mesh.name = `Token:${icon.network}`;
      mesh.position.set(icon.x, level + icon.y, icon.z);
      mesh.scale.setScalar(icon.size);
      this.root.add(mesh);
      this.tokens.push({
        network: icon.network,
        mesh,
        icon: { ...icon, y: level + icon.y, foot: level + icon.foot },
        order,
        colours,
        tint: along(colours, 0.5, new Color()),
        paint,
        phase: still ? 0 : (order * STAGGER) % TAU,
        aside: 0,
        level: 0,
        kick: 0,
        painted: 0,
      });
    });
    this.beams = this.tokens.length > 0 ? this.raiseBeams() : null;
    this.update(0);
  }

  /**
   * The beams: under each token a cone of light, from the lamp in the table up to the token,
   * bright where it leaves the lamp and gone by the time it arrives. One mesh for them all; what
   * each is coloured is in its vertices.
   */
  private raiseBeams(): Mesh<BufferGeometry, MeshBasicMaterial> {
    const positions: number[] = [];
    const indices: number[] = [];
    for (const { icon } of this.tokens) {
      const start = positions.length / 3;
      const low = icon.foot + 0.004;
      for (let side = 0; side <= BEAM.sides; side += 1) {
        const angle = (side / BEAM.sides) * TAU;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        positions.push(icon.x + cos * icon.lamp * 0.46, low, icon.z + sin * icon.lamp * 0.46);
        positions.push(icon.x + cos * icon.size * 0.5, icon.y, icon.z + sin * icon.size * 0.5);
      }
      for (let side = 0; side < BEAM.sides; side += 1) {
        const a = start + side * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(positions.length), 3));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    const material = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const mesh = new Mesh(geometry, material);
    mesh.name = "TokenBeams";
    mesh.renderOrder = 3;
    this.root.add(mesh);
    return mesh;
  }

  /** Which token is pointed at or within reach, or null for none. */
  setHot(network: NetworkId | null): void {
    this.hot = network;
  }

  /** The token has just been used: it answers, once. */
  pulse(network: NetworkId): void {
    const token = this.tokens.find((candidate) => candidate.network === network);
    if (token) token.kick = 1;
  }

  /** Where the visitor stands on the plan, or null when nobody is about. */
  face(visitor: { x: number; z: number } | null): void {
    this.visitor = visitor;
  }

  /** How lit a token is right now, 0..1: tests and tools read it. */
  levelOf(network: NetworkId): number {
    return this.tokens.find((token) => token.network === network)?.level ?? 0;
  }

  /** How far round a token is, in radians from face on to the room (0..2π): tests read it. */
  turnOf(network: NetworkId): number {
    const token = this.tokens.find((candidate) => candidate.network === network);
    return token ? MathUtils.euclideanModulo(token.mesh.rotation.y - FACING_ROOM, TAU) : 0;
  }

  /** One frame. */
  update(delta: number): void {
    this.clock += delta;
    let repaint = delta === 0;
    for (const token of this.tokens) {
      const wanted = token.network === this.hot ? 1 : 0;
      const before = token.level;
      token.level = MathUtils.damp(token.level, wanted, HEAT_RATE, delta);
      token.kick = MathUtils.damp(token.kick, 0, KICK_RATE, delta);
      if (Math.abs(token.level - wanted) < SETTLED) token.level = wanted;
      if (token.kick < SETTLED) token.kick = 0;
      if (token.level !== before) repaint = true;

      const { mesh, icon } = token;
      if (wanted === 1) {
        // Round to face whoever it is by the shorter way, and hold there; its turn waits.
        const towards = this.visitor ? Math.atan2(this.visitor.x - icon.x, this.visitor.z - icon.z) : FACING_ROOM;
        const off = wrap(towards - FACING_ROOM - turned(token.phase) - token.aside);
        token.aside += off * (1 - Math.exp(-FACE_RATE * delta));
      } else {
        if (!this.still) token.phase = (token.phase + (delta * TAU) / TURN_SECONDS) % TAU;
        token.aside = MathUtils.damp(wrap(token.aside), 0, RELEASE_RATE, delta);
        if (Math.abs(token.aside) < SETTLED) token.aside = 0;
      }
      mesh.rotation.y = FACING_ROOM + turned(token.phase) + token.aside;
      const float = this.still ? 0 : Math.sin(this.clock * BOB_RATE + token.order * 1.7) * BOB * (1 - token.level);
      mesh.position.y = icon.y + icon.size * (float + LIFT * token.level);
      mesh.scale.setScalar(icon.size * (1 + 0.05 * token.level + 0.16 * token.kick));

      const { material } = mesh;
      const glow = Math.min(1, GLOW * token.level + 0.5 * token.kick);
      material.metalness = MathUtils.lerp(FINISH.metalness, HOT_METALNESS, token.level);
      material.emissive.copy(REST).multiplyScalar(OWN_LIGHT);
      if (token.paint) {
        // The run of colours is on the vertices; the material itself goes to white, and glows white.
        material.color.copy(REST).lerp(WHITE, token.level);
        material.emissive.lerp(WHITE, glow);
        if (token.painted !== token.level) {
          const { attribute, run } = token.paint;
          const values = attribute.array as Float32Array;
          for (let index = 0; index < values.length; index += 1) values[index] = 1 + (run[index]! - 1) * token.level;
          attribute.needsUpdate = true;
          token.painted = token.level;
        }
      } else {
        material.color.copy(REST).lerp(token.colours[0]!, token.level);
        material.emissive.lerp(token.colours[0]!, glow);
      }
    }
    if (repaint) this.paintBeams();
  }

  /** Each beam in its token's colour of the moment: pale at rest, its owner's while pointed at. */
  private paintBeams(): void {
    if (!this.beams) return;
    const colour = this.beams.geometry.getAttribute("color");
    const values = colour.array as Float32Array;
    let at = 0;
    for (const token of this.tokens) {
      this.scratch.copy(REST).multiplyScalar(BEAM.rest).lerp(token.tint, token.level);
      const strength = MathUtils.lerp(1, BEAM.hot, token.level);
      for (let side = 0; side <= BEAM.sides; side += 1) {
        // At the lamp, the colour; at the token, nothing (black, added to what is behind, adds nothing).
        values[at] = this.scratch.r * strength;
        values[at + 1] = this.scratch.g * strength;
        values[at + 2] = this.scratch.b * strength;
        values[at + 3] = 0;
        values[at + 4] = 0;
        values[at + 5] = 0;
        at += 6;
      }
    }
    colour.needsUpdate = true;
  }

  dispose(): void {
    for (const token of this.tokens) {
      token.mesh.material.dispose();
      // A token painted with a run of colours has a shape of its own (the file's, copied).
      if (token.paint) token.mesh.geometry.dispose();
    }
    this.tokens.length = 0;
    this.beams?.geometry.dispose();
    this.beams?.material.dispose();
    this.root.clear();
  }
}

/** How far over its plinth a trophy stands: a hair, so the two never fight for the same depth. */
const CLEAR = 0.003;

/**
 * The trophies in the shelving: the logos of the tools Rick works with, each standing on its
 * plinth. They do not move, so they are one mesh: every logo is put where it stands and the lot
 * is joined, once. `ids` are the logos from the west, one for each spot; a spot with no logo
 * (a name the file has not got) is left empty.
 */
export class Trophies {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;

  constructor(spots: readonly TrophySpot[], level: number, ids: readonly string[], set: TokenSet) {
    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    const place = new Matrix4();
    spots.forEach((spot, index) => {
      const id = ids[index];
      if (!isIconId(id)) return;
      // It stands on the plinth: the bottom of the logo, not the bottom of its square.
      const foot = iconExtent(id).y[0] ?? -0.5;
      place.makeScale(spot.size, spot.size, spot.size).setPosition(spot.x, level + spot.y + CLEAR - foot * spot.size, spot.z);
      const shape = set.geometry(id).clone().applyMatrix4(place);
      const offset = positions.length / 3;
      const position = shape.getAttribute("position");
      const normal = shape.getAttribute("normal");
      for (let vertex = 0; vertex < position.count; vertex += 1) {
        positions.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex));
        normals.push(normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex));
      }
      const order = shape.getIndex();
      if (order) for (let corner = 0; corner < order.count; corner += 1) indices.push(offset + order.getX(corner));
      else for (let vertex = 0; vertex < position.count; vertex += 1) indices.push(offset + vertex);
      shape.dispose();
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
    geometry.setIndex(new BufferAttribute(new Uint32Array(indices), 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    this.mesh = new Mesh(geometry, metal());
    this.mesh.name = "Trophies";
    this.mesh.matrixAutoUpdate = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
