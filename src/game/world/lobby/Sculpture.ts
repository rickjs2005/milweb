import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, ShaderMaterial, Vector3, type Texture } from "three";
import { HQ } from "@/game/world/layout";
import { LOBBY_MONOGRAM, type Point2 } from "@/game/world/layout/massing";
import { INK } from "@/game/world/text";

/**
 * What hangs over the desk (24 Dec 2026, Rick's brief "Fachada e térreo", 03): five narrow blades of folded bronze, one
 * a floor, the first floor's the lowest. Each goes the way a stroke of the monogram goes, and there is air between one
 * and the next: together they are read as a single line that climbs across the room, in zigzag, as the letters under it do.
 *
 * It is still. The one thing that ever happens to it is that, when somebody has decided on a floor, the lower edge of
 * that floor's blade is touched with the colour of the house, for two seconds, and is bronze again.
 */

/* ------------------------------------------------------------------ the line it draws */

/**
 * The strokes of the monogram the blades follow: the two the M begins with and the three the W ends in. The one between
 * the letters is all but upright: it would be half a metre of blade beside others of three.
 */
export const STROKES = [0, 1, 4, 5, 6] as const;
/**
 * How high in its volume the line turns (0 its foot, 1 its head). Every peak is over the last peak and every dip over the
 * last dip: that is what makes it climb, and what hangs the five blades at five heights, in the order of the floors.
 */
const TURNS = [0, 0.62, 0.14, 0.84, 0.36, 1] as const;

/** The six turns of the line, on the elevation of the desk's wall (x across, y up), left to right. */
export const LINE_OF_BLADES: readonly Point2[] = (() => {
  const { x0, x1, low, high } = HQ.reception.sculpture;
  const heights = TURNS.map((turn) => low + (high - low) * turn);
  // Each stretch has the slope of its letter's stroke, all of them opened sideways by one same measure: the mark is a
  // little over twice as wide as it is tall and this volume nearly five times, and the angles keep their order.
  const runs = STROKES.map((stroke, index) => {
    const [[ax, ay], [bx, by]] = [LOBBY_MONOGRAM[stroke]!, LOBBY_MONOGRAM[stroke + 1]!];
    return ((heights[index + 1]! - heights[index]!) * (bx - ax)) / (by - ay);
  });
  const open = (x1 - x0) / runs.reduce((sum, run) => sum + run, 0);
  let x: number = x0;
  return heights.map((height, index) => {
    if (index > 0) x += runs[index - 1]! * open;
    return [x, height] as const;
  });
})();

/* ------------------------------------------------------------------ the blades */

/** How far each blade stops short of a turn it shares with the next (metres): the air between them. */
const AIR = 0.045;
/** How thick the sheet is that they are folded from, and half as thick as the cables are (metres). */
const SHEET = 0.013;
const CABLE = 0.0045;

/**
 * How a blade is cut and folded: a strip bent along its length into an open V, wide in the middle and nothing at its
 * ends. It is worked out at two stations between them; what changes from one to the other is what makes facets of it,
 * no two of which look the same way.
 */
interface Cut {
  /** Where along it the stations are (0 to 1). */
  readonly at: readonly [number, number];
  /** How wide the flap over the crease and the one under it are there (metres). */
  readonly over: readonly [number, number];
  readonly under: readonly [number, number];
  /** How it is rolled there about its own length (radians; to look down is positive). */
  readonly roll: readonly [number, number];
  /** How far each flap is folded back from flat (radians). */
  readonly fold: readonly [over: number, under: number];
  /** How far out of the plane its two ends are (metres, towards the doors): the outer blades look in at the middle of the room. */
  readonly ends: readonly [number, number];
}

/** The strip they are all cut from, against the widths below: they are to be read as one line, and wider each is a leaf by itself. */
const NARROW = 0.72;

const CUTS: readonly Cut[] = [
  { at: [0.34, 0.66], over: [0.24, 0.12], under: [0.13, 0.24], roll: [0.05, -0.2], fold: [0.5, 0.62], ends: [0.16, -0.04] },
  { at: [0.38, 0.7], over: [0.17, 0.09], under: [0.13, 0.19], roll: [-0.14, 0.14], fold: [0.55, 0.5], ends: [-0.07, 0.08] },
  { at: [0.28, 0.64], over: [0.15, 0.25], under: [0.25, 0.13], roll: [-0.12, 0.16], fold: [0.5, 0.6], ends: [-0.06, 0.07] },
  { at: [0.36, 0.68], over: [0.16, 0.08], under: [0.11, 0.18], roll: [0.14, -0.12], fold: [0.55, 0.5], ends: [-0.08, 0.05] },
  { at: [0.32, 0.64], over: [0.25, 0.14], under: [0.14, 0.24], roll: [-0.16, 0.1], fold: [0.5, 0.62], ends: [-0.1, 0.24] },
];
export const BLADES = CUTS.length;

/** A blade in the room: its crease and its two free edges, from its left end to its right one. All three lines begin and end in the same two points. */
export interface Blade {
  readonly crease: readonly Vector3[];
  readonly over: readonly Vector3[];
  readonly under: readonly Vector3[];
}

export function bladeAt(index: number): Blade {
  const { at, roll, fold, ends } = CUTS[index]!;
  const [over, under] = [CUTS[index]!.over.map((wide) => wide * NARROW), CUTS[index]!.under.map((wide) => wide * NARROW)];
  const { z } = HQ.reception.sculpture;
  const [[ax, ay], [bx, by]] = [LINE_OF_BLADES[index]!, LINE_OF_BLADES[index + 1]!];
  const from = new Vector3(ax, ay, z + ends[0]);
  const to = new Vector3(bx, by, z + ends[1]);
  const way = to.clone().sub(from).normalize();
  if (index > 0) from.addScaledVector(way, AIR);
  if (index < BLADES - 1) to.addScaledVector(way, -AIR);
  // Up, across the blade; and out of it, to the doors.
  const up = new Vector3(0, 0, 1).cross(way).normalize();
  const out = way.clone().cross(up);
  const lines = { crease: [from.clone()], over: [from.clone()], under: [from.clone()] };
  at.forEach((along, station) => {
    const [cos, sin] = [Math.cos(roll[station]!), Math.sin(roll[station]!)];
    const across = up.clone().multiplyScalar(cos).addScaledVector(out, sin);
    const forward = out.clone().multiplyScalar(cos).addScaledVector(up, -sin);
    const flap = (wide: number, side: 1 | -1, angle: number) => across.clone().multiplyScalar(side * Math.cos(angle) * wide).addScaledVector(forward, -Math.sin(angle) * wide);
    // The middle of the strip is on the line: the crease is over it, or under it, by as much as one flap is wider than the other.
    const crease = from.clone().lerp(to, along).addScaledVector(across, (under[station]! - over[station]!) / 2).addScaledVector(forward, 0.05);
    lines.crease.push(crease);
    lines.over.push(crease.clone().add(flap(over[station]!, 1, fold[0])));
    lines.under.push(crease.clone().add(flap(under[station]!, -1, fold[1])));
  });
  for (const line of Object.values(lines)) line.push(to.clone());
  return lines;
}

/** The other side of the sheet along one of a blade's lines: at its two ends it comes to nothing. */
const behind = (line: readonly Vector3[]): readonly Vector3[] => line.map((point, at) => (at === 0 || at === line.length - 1 ? point : point.clone().setZ(point.z - SHEET)));

/** Flat faces gathered into one mesh. What a corner carries besides its place is up to who gathers them. */
class Facets {
  readonly position: number[] = [];
  readonly normal: number[] = [];

  /** A face by its corners, counter-clockwise as it is looked at; `corner` hears of each as it is drawn. Between corners that fall on one another there is no face. */
  face(corners: readonly Vector3[], corner: (normal: Vector3, index: number) => void): void {
    for (let index = 1; index + 1 < corners.length; index += 1) {
      const drawn = [0, index, index + 1] as const;
      const [a, b, c] = [corners[0]!, corners[index]!, corners[index + 1]!];
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      if (normal.length() < 1e-9) continue;
      normal.normalize();
      for (const at of drawn) {
        this.position.push(corners[at]!.x, corners[at]!.y, corners[at]!.z);
        this.normal.push(normal.x, normal.y, normal.z);
        corner(normal, at);
      }
    }
  }

  geometry(extra: Readonly<Record<string, readonly [values: readonly number[], size: number]>>): BufferGeometry {
    const made = new BufferGeometry();
    made.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    made.setAttribute("normal", new Float32BufferAttribute(this.normal, 3));
    for (const [name, [values, size]] of Object.entries(extra)) made.setAttribute(name, new Float32BufferAttribute(values, size));
    return made;
  }
}

/** Bronze where it looks down or to the doors, and where it looks up or away; and the cables. */
const BRONZE = new Color("#d09a5c");
const SHADE = new Color("#94693c");
const WIRE = new Color("#3a2f25");

/**
 * Metal has no light of its own to give back, only what it reflects; and a visitor looks at this from below, so that the
 * faces they see most of are the ones that reflect the dark floor. Those are of a paler bronze than the rest.
 */
function bronze(normal: Vector3): Color {
  return SHADE.clone().lerp(BRONZE, Math.min(1, Math.max(0, normal.z * 0.7 - normal.y * 0.75)));
}

/** The five blades and the cables they hang by, as one mesh. `aOut` is which way each corner of a cable is from its middle, and nothing on a blade. */
export function sculptureGeometry(): BufferGeometry {
  const facets = new Facets();
  const [color, outward]: [number[], number[]] = [[], []];
  const paint = (normal: Vector3) => {
    color.push(...bronze(normal).toArray());
    outward.push(0, 0, 0);
  };
  const { ceiling } = HQ.reception;
  for (let index = 0; index < BLADES; index += 1) {
    const { crease, over, under } = bladeAt(index);
    const [creaseBack, overBack, underBack] = [behind(crease), behind(over), behind(under)];
    for (let i = 0; i + 1 < crease.length; i += 1) {
      const j = i + 1;
      facets.face([crease[i]!, crease[j]!, over[j]!, over[i]!], paint);
      facets.face([under[i]!, under[j]!, crease[j]!, crease[i]!], paint);
      facets.face([overBack[i]!, overBack[j]!, creaseBack[j]!, creaseBack[i]!], paint);
      facets.face([creaseBack[i]!, creaseBack[j]!, underBack[j]!, underBack[i]!], paint);
      // The thickness of the sheet, along both free edges.
      facets.face([over[i]!, over[j]!, overBack[j]!, overBack[i]!], paint);
      facets.face([underBack[i]!, underBack[j]!, under[j]!, under[i]!], paint);
    }
    // Two cables, straight up from its upper edge.
    for (const foot of over.slice(1, -1)) {
      const middle = foot.clone().setZ(foot.z - SHEET / 2);
      const round = [0, 1, 2].map((side) => new Vector3(Math.sin((side * Math.PI * 2) / 3), 0, Math.cos((side * Math.PI * 2) / 3)));
      round.forEach((out, side) => {
        const next = round[(side + 1) % 3]!;
        const [a, b] = [middle.clone().addScaledVector(out, CABLE), middle.clone().addScaledVector(next, CABLE)];
        facets.face([a, b, b.clone().setY(ceiling), a.clone().setY(ceiling)], (_, at) => {
          color.push(...WIRE.toArray());
          outward.push(...(at === 0 || at === 3 ? out : next).toArray());
        });
      });
    }
  }
  return facets.geometry({ color: [color, 3], aOut: [outward, 3] });
}

/**
 * What lights: over the flap under each crease, the same faces again, and the thickness of the sheet at their edge. It
 * lies on the bronze, corner for corner. `aBlade` is whose it is, and `aFar` how far from the edge a point is (metres).
 */
export function edgesGeometry(): BufferGeometry {
  const facets = new Facets();
  const [blade, far]: [number[], number[]] = [[], []];
  for (let index = 0; index < BLADES; index += 1) {
    const { crease, under } = bladeAt(index);
    const wide = crease.map((point, at) => point.distanceTo(under[at]!));
    const underBack = behind(under);
    for (let i = 0; i + 1 < crease.length; i += 1) {
      const j = i + 1;
      facets.face([under[i]!, under[j]!, crease[j]!, crease[i]!], (_, at) => {
        blade.push(index);
        far.push([0, 0, wide[j]!, wide[i]!][at]!);
      });
      facets.face([underBack[i]!, underBack[j]!, under[j]!, under[i]!], () => {
        blade.push(index);
        far.push(0);
      });
    }
  }
  return facets.geometry({ aBlade: [blade, 1], aFar: [far, 1] });
}

/* ------------------------------------------------------------------ the touch of the house's colour */

/** How the colour comes to an edge, stays and goes (seconds). */
export const TOUCH = { rise: 0.25, hold: 0.9, fade: 0.8 } as const;

/**
 * The colour on one edge. It has no scene and no clock but what it is given: however long a step is, it ends where it
 * would have after many short ones, and from wherever it is it goes on, up or down, with no jump.
 */
export class EdgeLight {
  private stage: "rest" | "rise" | "hold" | "fade" = "rest";
  private level = 0;
  private left = 0;
  private calm = false;

  /** Asked for: up from where it is. With less movement asked for, it is simply there, for as long as the other takes in all. */
  light(calm: boolean): void {
    this.calm = calm;
    this.stage = calm ? "hold" : "rise";
    this.left = calm ? TOUCH.rise + TOUCH.hold + TOUCH.fade : TOUCH.hold;
    if (calm) this.level = 1;
  }

  /** Another has been asked for: this one goes, from where it is. */
  leave(calm: boolean): void {
    if (this.stage === "rest") return;
    if (calm) this.rest();
    else this.stage = "fade";
  }

  private rest(): void {
    this.stage = "rest";
    this.level = 0;
  }

  step(delta: number): void {
    let time = Math.max(0, delta);
    if (this.stage === "rise") {
      const needs = (1 - this.level) * TOUCH.rise;
      this.level = time < needs ? this.level + time / TOUCH.rise : 1;
      if (time < needs) return;
      time -= needs;
      this.stage = "hold";
    }
    if (this.stage === "hold") {
      this.left -= time;
      if (this.left > 0) return;
      time = -this.left;
      if (this.calm) return this.rest();
      this.stage = "fade";
    }
    if (this.stage === "fade") {
      this.level -= time / TOUCH.fade;
      if (this.level <= 0) this.rest();
    }
  }

  get resting(): boolean {
    return this.stage === "rest";
  }

  /** How much of it is seen (0 to 1): it starts and stops gently. */
  get shown(): number {
    return this.level * this.level * (3 - 2 * this.level);
  }
}

const touchMaterial = (levels: Float32Array): ShaderMaterial =>
  new ShaderMaterial({
    name: "lobby-touch",
    uniforms: { uLit: { value: levels }, uColour: { value: new Color(INK.signal).multiplyScalar(1.1) } },
    vertexShader: /* glsl */ `
      uniform float uLit[ ${BLADES} ];
      attribute float aBlade;
      attribute float aFar;
      varying float vLit;
      varying float vFar;
      void main() {
        vLit = uLit[ int( aBlade + 0.5 ) ];
        vFar = aFar;
        // An edge nobody has asked for is not drawn at all.
        gl_Position = vLit > 0.002 ? projectionMatrix * modelViewMatrix * vec4( position, 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 );
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour;
      varying float vLit;
      varying float vFar;
      void main() {
        // The edge itself; and the little of it that the bronze next to it gives back.
        float edge = 1.0 - smoothstep( 0.02, 0.028, vFar );
        float near = 0.36 * ( 1.0 - smoothstep( 0.0, 0.12, vFar ) );
        gl_FragColor = vec4( uColour, vLit * max( edge, near ) );
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    // It lies on the very faces of the bronze.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

/** What the bronze gives back besides what the probe has: the probe stands in the middle of the room, and has little of the light that comes up off the floor. */
const LIFT = 0.1;

function bronzeMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ name: "lobby-bronze", vertexColors: true, metalness: 1, roughness: 0.47, envMapIntensity: 1.1, emissive: 0xffffff, emissiveIntensity: LIFT, dithering: true });
  material.onBeforeCompile = (shader) => {
    // The lift is of the metal's own colour, face by face. And a cable is never drawn less than a pixel and a bit across,
    // from however far: seen from the doors it would be a row of dashes, and they would run as one walks.
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aOut;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed += aOut * max( 0.0, distance( cameraPosition, position ) * 0.0007 - ${CABLE.toFixed(4)} );`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;");
  };
  return material;
}

/* ------------------------------------------------------------------ in the scene */

export class Sculpture {
  readonly root = new Group();
  private readonly metal = bronzeMaterial();
  private readonly levels = new Float32Array(BLADES);
  private readonly lights = Array.from({ length: BLADES }, () => new EdgeLight());
  private readonly blades: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly edges: Mesh<BufferGeometry, ShaderMaterial>;
  /** Whether any edge has colour on it: with none, nothing of this is worked out. */
  private awake = false;

  constructor() {
    this.root.name = "Lobby:sculpture";
    this.blades = new Mesh(sculptureGeometry(), this.metal);
    this.blades.name = "Lobby:blades";
    this.edges = new Mesh(edgesGeometry(), touchMaterial(this.levels));
    this.edges.name = "Lobby:edges";
    // Drawn once with nothing on it, with everything else the lobby has: its program is ready before anybody chooses a
    // floor, and is not made while they look. After that it is only there while an edge is lit.
    this.edges.frustumCulled = false;
    this.edges.onBeforeRender = () => {
      if (!this.awake) this.edges.visible = false;
    };
    this.root.add(this.blades, this.edges);
    for (const still of [this.root, this.blades, this.edges]) still.matrixAutoUpdate = false;
  }

  /** What the bronze reflects: the lobby. */
  reflect(lobby: Texture | null): void {
    if (this.metal.envMap === lobby) return;
    this.metal.envMap = lobby;
    this.metal.needsUpdate = true;
  }

  /** A floor has been decided on: its blade's edge (0 is the first floor's) is touched with colour, once, and whichever was lit goes. */
  touch(blade: number, calm: boolean): void {
    if (!this.lights[blade]) return;
    this.lights.forEach((light, index) => (index === blade ? light.light(calm) : light.leave(calm)));
    this.awake = true;
    this.show();
  }

  update(delta: number): void {
    if (!this.awake) return;
    for (const light of this.lights) light.step(delta);
    this.awake = this.lights.some((light) => !light.resting);
    this.show();
  }

  private show(): void {
    this.lights.forEach((light, index) => (this.levels[index] = light.shown));
    this.edges.visible = this.awake;
  }

  /** Which edges are lit, by the floor each is of, and how much ("rest" when none is): tests and tools read it. */
  get report(): string {
    const lit = this.lights.flatMap((light, index) => (light.resting ? [] : [`${String(index + 1).padStart(2, "0")}:${light.shown.toFixed(2)}`]));
    return lit.join(" ") || "rest";
  }

  get triangles(): number {
    return [this.blades, this.edges].reduce((sum, mesh) => sum + mesh.geometry.getAttribute("position").count / 3, 0);
  }

  dispose(): void {
    for (const mesh of [this.blades, this.edges]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.root.clear();
  }
}
