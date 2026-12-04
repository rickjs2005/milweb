import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  EdgesGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
  type CanvasTexture,
} from "three";
import type { TechGraph } from "@/data/tech";
import type { FloorCore } from "@/game/world/places";
import { INK, label, paintedTexture, track, type Fonts } from "@/game/world/text";

/**
 * How the core behaves: how fast it turns (radians a second), how quickly what is lit follows
 * what is asked (1 / seconds), how long it stays on each technology while nobody asks anything
 * (seconds), and how far in the technologies sit from the pieces (of the radius).
 */
export const CORE = { spin: 0.09, ease: 5, scan: 3.2, inner: 0.66, ring: 0.93 } as const;

/**
 * The core hung over a dais (the Research Lab's Experimental Core): the frame round it (of the
 * radius), the pulses of light that run along its lines (how many, how fast — of a line, a
 * second), and how it answers somebody coming near — from how far it begins to (metres from its
 * middle, on the plan), how near is all the way, and how fast it follows (1 / seconds).
 */
export const HUNG = {
  frame: 1.16,
  pulses: 40,
  pace: 0.32,
  near: { from: 7, to: 2.6, ease: 2.2 },
} as const;

/** How near somebody is to the core, 0 (beyond `from`) to 1 (within `to`), at `distance` from its middle. */
export function nearness(distance: number): number {
  const { from, to } = HUNG.near;
  const k = Math.min(1, Math.max(0, (from - distance) / (from - to)));
  return k * k * (3 - 2 * k);
}

/** What is lit: the technologies and the pieces, by name and by slug. */
export interface CoreFocus {
  readonly techs: ReadonlySet<string>;
  readonly pieces: ReadonlySet<string>;
}

/**
 * What the core lights for a piece being looked at, or a technology asked for (which goes
 * first): the piece and what it was made with; or the technology and every piece made with it.
 */
export function coreFocus(graph: TechGraph, slug: string | null, tech: string | null): CoreFocus {
  if (tech) {
    const node = graph.techs.find((candidate) => candidate.name === tech);
    if (node) return { techs: new Set([node.name]), pieces: new Set(node.pieces) };
  }
  if (slug) {
    const piece = graph.pieces.find((candidate) => candidate.slug === slug);
    if (piece) return { techs: new Set(piece.techs), pieces: new Set([piece.slug]) };
  }
  return { techs: new Set(), pieces: new Set() };
}

/** A point of a sphere of `count` spread evenly over it (Fibonacci). */
function sphere(count: number, radius: number, index: number): Vector3 {
  const offset = 2 / count;
  const y = index * offset - 1 + offset / 2;
  const ring = Math.sqrt(Math.max(0, 1 - y * y));
  const phi = index * Math.PI * (3 - Math.sqrt(5));
  return new Vector3(Math.cos(phi) * ring * radius, y * radius, Math.sin(phi) * ring * radius);
}

const ORANGE = new Color(INK.signal);
const IVORY = new Color(INK.paper);

/**
 * The core of the Lab: what the building's pieces were made with, as a map in light over a
 * plinth. The technologies are an inner sphere, each as large as the number of pieces that use
 * it, the pieces an outer one, and a line ties each piece to each technology it was made with.
 * It turns slowly. While nobody asks anything it goes from one technology to the next, lighting
 * where each is used; somebody at a screen of the Lab lights that piece and what it was made
 * with; a technology asked for lights every piece made with it.
 *
 * Two meshes of instances, one set of lines, a label for each technology used more than once
 * and a caption: a few draw calls. A visitor who asked for less motion gets a core that stands
 * still and lights only what is asked.
 */
export class TechCore {
  readonly root = new Group();
  readonly textures: CanvasTexture[] = [];
  private readonly spin = new Group();
  private readonly techMesh: InstancedMesh<OctahedronGeometry, MeshBasicMaterial>;
  private readonly pieceMesh: InstancedMesh<BoxGeometry, MeshBasicMaterial>;
  private readonly lines: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly links: { readonly tech: number; readonly piece: number }[] = [];
  private readonly techWeight: Float32Array;
  private readonly pieceWeight: Float32Array;
  private readonly labels: { readonly sprite: Sprite; readonly tech: number }[] = [];
  private readonly ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private readonly owned: (() => void)[] = [];
  /** The technologies with a label, in the order the core goes through them by itself. */
  private readonly scanned: string[];
  private scanIndex = -1;
  private scanUntil = 0;
  private elapsed = 0;
  private named = "";
  private readonly color = new Color();
  /** Where each technology and each piece sits in the sphere (in the turning group's frame). */
  private readonly techAt: Vector3[];
  private readonly pieceAt: Vector3[];
  /** Hung: the frame round it, the pulses running along its lines, and how near somebody is (0 to 1). */
  private readonly frame: LineSegments<EdgesGeometry, LineBasicMaterial> | null = null;
  private readonly corners: Points<BufferGeometry, PointsMaterial> | null = null;
  private readonly pulses: Points<BufferGeometry, PointsMaterial> | null = null;
  private readonly runs: { link: number; t: number; speed: number }[] = [];
  private near = 0;
  private seed = 5;

  constructor(
    spec: FloorCore,
    level: number,
    private readonly graph: TechGraph,
    caption: string,
    fonts: Fonts,
    private readonly still = false,
    /** Hung from the ceiling (the Research Lab): how high the room is, and the core's name. */
    hang: { readonly ceiling: number; readonly name: string } | null = null,
  ) {
    this.root.name = "TechCore";
    this.root.position.set(spec.x, level + spec.centre, spec.z);
    this.root.add(this.spin);
    const { techs, pieces } = graph;
    const techAt = techs.map((_, index) => sphere(techs.length, spec.radius * CORE.inner, index));
    const pieceAt = pieces.map((_, index) => sphere(pieces.length, spec.radius, index));
    this.techAt = techAt;
    this.pieceAt = pieceAt;
    const indexOf = new Map(techs.map((tech, index) => [tech.name, index]));

    // The technologies, as large as they are used; the pieces, all one size.
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const most = Math.max(1, ...techs.map((tech) => tech.count));
    this.techMesh = new InstancedMesh(new OctahedronGeometry(1, 0), new MeshBasicMaterial({ toneMapped: false }), techs.length);
    techs.forEach((tech, index) => {
      const size = 0.026 + 0.05 * Math.sqrt(tech.count / most);
      matrix.compose(techAt[index]!, turn, new Vector3(size, size, size));
      this.techMesh.setMatrixAt(index, matrix);
      this.techMesh.setColorAt(index, IVORY);
    });
    this.pieceMesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ toneMapped: false }), pieces.length);
    pieces.forEach((_, index) => {
      matrix.compose(pieceAt[index]!, turn, new Vector3(0.034, 0.034, 0.034));
      this.pieceMesh.setMatrixAt(index, matrix);
      this.pieceMesh.setColorAt(index, IVORY);
    });
    this.spin.add(this.techMesh, this.pieceMesh);
    this.techWeight = new Float32Array(techs.length);
    this.pieceWeight = new Float32Array(pieces.length);

    // A line from every piece to every technology it was made with.
    pieces.forEach((piece, p) => {
      for (const name of piece.techs) {
        const t = indexOf.get(name);
        if (t !== undefined) this.links.push({ tech: t, piece: p });
      }
    });
    const positions = new Float32Array(this.links.length * 6);
    this.links.forEach(({ tech, piece }, index) => {
      techAt[tech]!.toArray(positions, index * 6);
      pieceAt[piece]!.toArray(positions, index * 6 + 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    const colors = new BufferAttribute(new Float32Array(this.links.length * 6), 3);
    colors.setUsage(DynamicDrawUsage);
    geometry.setAttribute("color", colors);
    this.lines = new LineSegments(
      geometry,
      new LineBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    this.spin.add(this.lines);

    // A label for each technology used more than once, just outside its node; always facing the visitor.
    techs.forEach((tech, index) => {
      if (tech.count < 2) return;
      const texture = paintedTexture(512, 88, (ctx, width) => {
        ctx.font = label(40, fonts);
        track(ctx, 5);
        ctx.fillStyle = INK.paper;
        ctx.textAlign = "center";
        ctx.fillText(tech.name.toUpperCase(), width / 2, 58);
      });
      this.textures.push(texture);
      const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.6 }));
      sprite.scale.set(0.86, 0.148, 1);
      sprite.position.copy(techAt[index]!).multiplyScalar(1.18);
      sprite.position.y += 0.07;
      this.spin.add(sprite);
      this.labels.push({ sprite, tech: index });
    });
    this.scanned = this.labels.map(({ tech }) => techs[tech]!.name);

    // On the plinth: an arc of light turning the other way, and under the sphere what it holds.
    this.ring = new Mesh(
      // On the plinth's top, inside its edge, whatever the sphere's size.
      new RingGeometry(CORE.ring - 0.02, CORE.ring, 96, 1, 0, Math.PI * 1.6),
      new MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = spec.plinth + 0.006 - spec.centre;
    this.root.add(this.ring);
    // Hung, it is named over what it holds: "Experimental Core", then the count, quieter.
    const words = paintedTexture(1024, hang ? 168 : 80, (ctx, width) => {
      ctx.textAlign = "center";
      if (hang) {
        ctx.font = label(46, fonts);
        track(ctx, 12);
        ctx.fillStyle = INK.signal;
        ctx.fillText(hang.name.toUpperCase(), width / 2, 58);
        ctx.font = label(32, fonts);
        track(ctx, 8);
        ctx.fillStyle = INK.ash;
        ctx.fillText(caption.toUpperCase(), width / 2, 132);
        return;
      }
      ctx.font = label(38, fonts);
      track(ctx, 9);
      ctx.fillStyle = INK.signal;
      ctx.fillText(caption.toUpperCase(), width / 2, 52);
    });
    this.textures.push(words);
    const title = new Sprite(new SpriteMaterial({ map: words, transparent: true, depthWrite: false, toneMapped: false }));
    title.scale.set(2.6, hang ? 0.43 : 0.205, 1);
    // Over a table (the plinth as high as one), just over its top; over a low plinth, higher up.
    title.position.y = spec.plinth + (spec.plinth > 0.5 ? 0.3 : 0.5) - spec.centre;
    this.root.add(title);
    this.owned.push(() => {
      title.material.dispose();
      for (const { sprite } of this.labels) sprite.material.dispose();
    });

    // Over a table, the light the map stands in: a cone from the ring on its top, widening as it
    // rises and gone by the sphere's middle. Light, added to what is behind it; never in the depth.
    if (spec.plinth > 0.5) {
      const rise = spec.centre - spec.plinth;
      const cone = new CylinderGeometry(spec.radius * 0.95, CORE.ring, rise, 48, 1, true);
      const shade = new Float32Array(cone.attributes.position!.count * 3);
      for (let index = 0; index < cone.attributes.position!.count; index += 1) {
        // Brightest at its foot, nothing at its head.
        const k = cone.attributes.position!.getY(index) < 0 ? 0.045 : 0;
        shade.set([ORANGE.r * k, ORANGE.g * k, ORANGE.b * k], index * 3);
      }
      cone.setAttribute("color", new BufferAttribute(shade, 3));
      const beam = new Mesh(
        cone,
        new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }),
      );
      beam.name = "TechCore:beam";
      beam.position.y = spec.plinth + rise / 2 - spec.centre;
      this.root.add(beam);
      this.owned.push(() => {
        beam.geometry.dispose();
        beam.material.dispose();
      });
    }
    if (hang) {
      // The frame round the sphere: the edges of an icosahedron, turning the other way, its
      // corners points of the one colour.
      const shape = new IcosahedronGeometry(spec.radius * HUNG.frame, 0);
      const edges = new EdgesGeometry(shape);
      this.frame = new LineSegments(edges, new LineBasicMaterial({ color: IVORY, transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
      this.frame.name = "TechCore:frame";
      const dot = paintedTexture(64, 64, (ctx, width) => {
        const glow = ctx.createRadialGradient(width / 2, width / 2, 0, width / 2, width / 2, width / 2);
        glow.addColorStop(0, "rgba(255,255,255,1)");
        glow.addColorStop(0.35, "rgba(255,255,255,0.55)");
        glow.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, width);
      });
      this.textures.push(dot);
      const corners = new BufferGeometry();
      const unique = new Map<string, Vector3>();
      const at = shape.attributes.position!;
      for (let index = 0; index < at.count; index += 1) {
        const point = new Vector3().fromBufferAttribute(at, index);
        unique.set(point.toArray().map((value) => value.toFixed(3)).join(","), point);
      }
      corners.setAttribute("position", new BufferAttribute(new Float32Array([...unique.values()].flatMap((point) => point.toArray())), 3));
      shape.dispose();
      this.corners = new Points(corners, new PointsMaterial({ map: dot, color: ORANGE, size: 0.13, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
      this.frame.add(this.corners);
      this.root.add(this.frame);

      // What it hangs from: a rod from the ceiling to a hub just over the frame, and three
      // cables from the ceiling to the hub, spread like a lamp's.
      const reach = hang.ceiling - spec.centre;
      const hub = spec.radius * HUNG.frame + 0.08;
      const cables: number[] = [0, hub, 0, 0, reach, 0];
      for (let leg = 0; leg < 3; leg += 1) {
        const angle = (leg / 3) * Math.PI * 2 + 0.4;
        cables.push(Math.cos(angle) * 0.55, reach, Math.sin(angle) * 0.55, 0, hub + 0.06, 0);
      }
      const hanging = new BufferGeometry();
      hanging.setAttribute("position", new BufferAttribute(new Float32Array(cables), 3));
      const rigging = new LineSegments(hanging, new LineBasicMaterial({ color: new Color(INK.smoke), transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
      rigging.name = "TechCore:rigging";
      this.root.add(rigging);
      this.owned.push(() => {
        rigging.geometry.dispose();
        rigging.material.dispose();
      });

      // The pulses: points of the one colour running along the lines between pieces and technologies.
      if (!still && this.links.length > 0) {
        const pulses = new BufferGeometry();
        const positions = new BufferAttribute(new Float32Array(HUNG.pulses * 3), 3);
        positions.setUsage(DynamicDrawUsage);
        pulses.setAttribute("position", positions);
        this.pulses = new Points(pulses, new PointsMaterial({ map: dot, color: ORANGE, size: 0.085, transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
        this.pulses.name = "TechCore:pulses";
        this.pulses.frustumCulled = false;
        for (let index = 0; index < HUNG.pulses; index += 1) this.runs.push({ link: this.pick(false), t: this.next(), speed: HUNG.pace * (0.6 + 0.8 * this.next()) });
        this.spin.add(this.pulses);
      }
    }
    this.paint(1, { techs: new Set(), pieces: new Set() }, false);
  }

  /** The same pulses every visit: a sequence, not chance. */
  private next(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** A line for a pulse to run along: one of those lit, when something is, or any. */
  private pick(lit: boolean): number {
    if (lit) {
      const shining = this.links.map((link, index) => ({ index, w: Math.min(this.techWeight[link.tech]!, this.pieceWeight[link.piece]!) })).filter(({ w }) => w > 0.3);
      if (shining.length > 0) return shining[Math.floor(this.next() * shining.length)]!.index;
    }
    return Math.floor(this.next() * this.links.length);
  }

  /** How near somebody is to the core, 0 to 1 (eased): tests and tools read it. */
  get closeness(): number {
    return this.near;
  }

  /** What the core is lighting because somebody asked: "piece:<slug>", "tech:<name>", or "" (nothing, or going round by itself). */
  get focus(): string {
    return this.named;
  }

  /**
   * One frame. `slug` is the piece whose screen the visitor stands at, or has open; `tech` a
   * technology asked for (it goes first). Both null: the core goes round by itself.
   */
  update(delta: number, slug: string | null, tech: string | null, near = 0): void {
    this.elapsed += delta;
    this.near += (near - this.near) * (1 - Math.exp(-HUNG.near.ease * delta));
    const awake = 1 + 1.3 * this.near;
    if (!this.still) {
      this.spin.rotation.y += CORE.spin * awake * delta;
      this.ring.rotation.z -= CORE.spin * 1.6 * awake * delta;
      if (this.frame) {
        this.frame.rotation.y -= CORE.spin * 0.6 * awake * delta;
        this.frame.rotation.x = 0.18 * Math.sin(this.elapsed * 0.11);
      }
    }
    // Somebody near: the frame opens a little and comes up, the pulses run brighter and faster.
    if (this.frame) {
      this.frame.scale.setScalar(1 + 0.07 * this.near);
      this.frame.material.opacity = 0.2 + 0.4 * this.near;
      this.corners!.material.opacity = 0.55 + 0.45 * this.near;
      this.ring.material.opacity = 0.55 + 0.45 * this.near;
    }
    let focus = coreFocus(this.graph, slug, tech);
    const asked = focus.techs.size > 0 || focus.pieces.size > 0;
    this.named = !asked ? "" : tech && focus.techs.has(tech) ? `tech:${tech}` : `piece:${slug}`;
    if (!asked && !this.still && this.scanned.length > 0) {
      if (this.elapsed >= this.scanUntil) {
        this.scanIndex = (this.scanIndex + 1) % this.scanned.length;
        this.scanUntil = this.elapsed + CORE.scan;
      }
      focus = coreFocus(this.graph, null, this.scanned[this.scanIndex]!);
    }
    this.paint(1 - Math.exp(-CORE.ease * delta), focus, asked);
    if (this.pulses) {
      const positions = this.pulses.geometry.getAttribute("position") as BufferAttribute;
      const pace = 1 + 2.2 * this.near;
      this.runs.forEach((run, index) => {
        run.t += run.speed * pace * delta;
        if (run.t >= 1) {
          run.t -= 1;
          run.link = this.pick(asked || focus.techs.size > 0);
        }
        const link = this.links[run.link]!;
        const from = this.pieceAt[link.piece]!;
        const to = this.techAt[link.tech]!;
        positions.setXYZ(index, from.x + (to.x - from.x) * run.t, from.y + (to.y - from.y) * run.t, from.z + (to.z - from.z) * run.t);
      });
      positions.needsUpdate = true;
      this.pulses.material.opacity = 0.4 + 0.6 * this.near;
    }
  }

  /** Eases what is lit towards `focus` by `step` (0 to 1), and colours everything for it. */
  private paint(step: number, focus: CoreFocus, asked: boolean): void {
    const { techs, pieces } = this.graph;
    // What is lit by itself is lit softly; what is asked for, fully, and the rest steps back.
    const lit = asked ? 1 : 0.6;
    const quiet = asked ? 0.35 : focus.techs.size > 0 ? 0.75 : 1;
    // Somebody near brings the points up a little, and the lines between them less: hung, the
    // map is a structure seen through its frame, not a tangle of white.
    const glow = 1 + 0.6 * this.near;
    const thread = (this.frame ? 0.45 : 1) * (1 + 0.35 * this.near);
    techs.forEach((tech, index) => {
      const w = (this.techWeight[index]! += ((focus.techs.has(tech.name) ? lit : 0) - this.techWeight[index]!) * step);
      this.techMesh.setColorAt(index, this.color.copy(IVORY).multiplyScalar(0.55 * quiet * glow).lerp(ORANGE, w));
    });
    pieces.forEach((piece, index) => {
      const w = (this.pieceWeight[index]! += ((focus.pieces.has(piece.slug) ? lit : 0) - this.pieceWeight[index]!) * step);
      this.pieceMesh.setColorAt(index, this.color.copy(IVORY).multiplyScalar(0.34 * quiet * glow).lerp(ORANGE, w));
    });
    this.techMesh.instanceColor!.needsUpdate = true;
    this.pieceMesh.instanceColor!.needsUpdate = true;
    const colors = this.lines.geometry.getAttribute("color") as BufferAttribute;
    this.links.forEach(({ tech, piece }, index) => {
      const w = Math.min(this.techWeight[tech]!, this.pieceWeight[piece]!);
      this.color.copy(IVORY).multiplyScalar(0.075 * quiet * thread).lerp(this.color.clone().copy(ORANGE).multiplyScalar(0.95), w);
      this.color.toArray(colors.array as Float32Array, index * 6);
      this.color.toArray(colors.array as Float32Array, index * 6 + 3);
    });
    colors.needsUpdate = true;
    for (const { sprite, tech } of this.labels) {
      const w = this.techWeight[tech]!;
      sprite.material.opacity = Math.min(1, (asked ? 0.2 : 0.72 * quiet) + w);
    }
  }

  /** How lit a technology is (0 to 1): tests and tools read it. */
  weightOf(name: string): number {
    const index = this.graph.techs.findIndex((tech) => tech.name === name);
    return index < 0 ? 0 : this.techWeight[index]!;
  }

  dispose(): void {
    for (const release of this.owned) release();
    this.techMesh.geometry.dispose();
    this.techMesh.material.dispose();
    this.techMesh.dispose();
    this.pieceMesh.geometry.dispose();
    this.pieceMesh.material.dispose();
    this.pieceMesh.dispose();
    this.lines.geometry.dispose();
    this.lines.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
    this.frame?.geometry.dispose();
    this.frame?.material.dispose();
    this.corners?.geometry.dispose();
    this.corners?.material.dispose();
    this.pulses?.geometry.dispose();
    this.pulses?.material.dispose();
    for (const texture of this.textures) texture.dispose();
    this.textures.length = 0;
    this.root.clear();
  }
}
