import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";
import type { NetworkId } from "@/data/social";
import type { SocialObject } from "@/game/world/places";
import { INK } from "@/game/world/text";

/** How quickly a mark comes and goes (1 / seconds): seen arriving, not watched. */
const RATE = 11;
/** How quickly the answer to a click dies away. */
const KICK_RATE = 5;
/** A mark arrives from this much wider than where it settles. */
const OPEN = 0.07;
/** Below this, a mark is as good as where it is going: it stops being worked out. */
const SETTLED = 0.002;

/**
 * Four corners round a rectangle `width` × `height`, in the XY plane about the origin: each
 * corner two short bars. A frame for a camera's eye — it says "this", and leaves the thing
 * itself alone.
 */
function corners(width: number, height: number): BufferGeometry {
  const short = Math.min(width, height);
  const arm = MathUtils.clamp(short * 0.24, 0.05, 0.24);
  const bar = MathUtils.clamp(short * 0.014, 0.005, 0.014);
  const hw = width / 2;
  const hh = height / 2;
  const positions: number[] = [];
  const quad = (x0: number, y0: number, x1: number, y1: number) => {
    positions.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0);
  };
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const cx = sx * hw;
      const cy = sy * hh;
      // Along the top or bottom edge, then up or down the side: both start at the corner.
      quad(Math.min(cx, cx - sx * arm), Math.min(cy, cy - sy * bar), Math.max(cx, cx - sx * arm), Math.max(cy, cy - sy * bar));
      quad(Math.min(cx, cx - sx * bar), Math.min(cy, cy - sy * arm), Math.max(cx, cx - sx * bar), Math.max(cy, cy - sy * arm));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return geometry;
}

interface Mark {
  readonly network: NetworkId;
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  /** 0 at rest, 1 while the thing is pointed at or within reach. */
  level: number;
  /** 1 on the frame the thing is used, dying away: the scene's answer to the click. */
  kick: number;
}

/**
 * The marks of a place's social objects: four corners in the building's one colour round each,
 * unseen until the thing is pointed at or within reach. They arrive a little wide and settle;
 * when the thing is used they answer once. Nothing here moves while nothing changes: `update`
 * returns at once when every mark is where it is going.
 *
 * Independent of React; whoever owns it adds `root` to the scene (in the room's own frame: the
 * floor the things stand on is y = `level`).
 */
export class SocialMarks {
  readonly root = new Group();
  private readonly marks: Mark[] = [];
  private hot: NetworkId | null = null;
  private busy = false;

  constructor(things: readonly SocialObject[], level: number) {
    this.root.name = "SocialMarks";
    const colour = new Color().setStyle(INK.signal, SRGBColorSpace);
    for (const thing of things) {
      const { mark, face } = thing;
      const flat = face === "+y";
      const width = mark.x1 - mark.x0;
      const height = flat ? mark.z1 - mark.z0 : mark.y1 - mark.y0;
      const material = new MeshBasicMaterial({
        color: colour,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
        side: DoubleSide,
        fog: false,
      });
      const mesh = new Mesh(corners(width, height), material);
      mesh.name = `Mark:${thing.network}`;
      mesh.position.set((mark.x0 + mark.x1) / 2, level + (mark.y0 + mark.y1) / 2, (mark.z0 + mark.z1) / 2);
      if (flat) mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 4;
      this.root.add(mesh);
      this.marks.push({ network: thing.network, mesh, level: 0, kick: 0 });
    }
  }

  /** Which thing is pointed at or within reach, or null for none. */
  setHot(network: NetworkId | null): void {
    if (this.hot === network) return;
    this.hot = network;
    this.busy = true;
  }

  /** The thing has just been used: its mark answers, once. */
  pulse(network: NetworkId): void {
    const mark = this.marks.find((candidate) => candidate.network === network);
    if (!mark) return;
    mark.kick = 1;
    this.busy = true;
  }

  /** How lit a thing's mark is right now, 0..1: tests and tools read it. */
  levelOf(network: NetworkId): number {
    return this.marks.find((mark) => mark.network === network)?.level ?? 0;
  }

  /** One frame. Costs nothing while nothing is changing. */
  update(delta: number): void {
    if (!this.busy) return;
    let moving = false;
    for (const mark of this.marks) {
      const wanted = mark.network === this.hot ? 1 : 0;
      mark.level = MathUtils.damp(mark.level, wanted, RATE, delta);
      mark.kick = MathUtils.damp(mark.kick, 0, KICK_RATE, delta);
      if (Math.abs(mark.level - wanted) < SETTLED) mark.level = wanted;
      if (mark.kick < SETTLED) mark.kick = 0;
      if (mark.level !== wanted || mark.kick !== 0) moving = true;

      // Used, it closes in a little and springs back; and is seen even if it was not lit.
      const shown = Math.max(mark.level, mark.kick);
      mark.mesh.visible = shown > 0;
      mark.mesh.material.opacity = Math.min(1, shown * (0.82 + 0.18 * mark.kick));
      mark.mesh.scale.setScalar(1 + OPEN * (1 - mark.level) * (1 - mark.kick) - 0.03 * mark.kick);
    }
    this.busy = moving;
  }

  dispose(): void {
    for (const mark of this.marks) {
      mark.mesh.geometry.dispose();
      mark.mesh.material.dispose();
    }
    this.marks.length = 0;
    this.root.clear();
  }
}
