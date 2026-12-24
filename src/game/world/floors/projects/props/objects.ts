import { BoxGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Path, PlaneGeometry, Quaternion, Euler, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry } from "three";
import { paintedTexture } from "@/game/world/text";
import { box, clamp01, disc, ease, glow, joined, letGo, many, shapeOf, smooth, solid, standing, stuff, type PropContext, type StageProp } from "./kit";

/**
 * AUREX TIMEPIECES: the site's own watch (his aurex-timepieces repository, components/scene/watch.tsx, made in
 * code), brought here: the same parts, each with where it rests and how far it goes when the watch opens. Where
 * it goes is always worked out from where it rests, so it comes back to the very same place.
 */
export interface WatchPart {
  readonly id: "crystal" | "hands" | "dial" | "case" | "movement" | "rotor" | "back";
  readonly home: readonly [number, number, number];
  readonly off: readonly [number, number, number];
  readonly turn: readonly [number, number, number];
  readonly delay: number;
  readonly span: number;
}
const part = (id: WatchPart["id"], home: WatchPart["home"], off: WatchPart["off"], turn: WatchPart["turn"], delay: number, span: number): WatchPart => ({ id, home, off, turn, delay, span });
export const WATCH_PARTS = {
  ring: part("case", [0, 0, 0], [0, -1.3, -0.7], [-0.35, 0, 0], 0.46, 0.4),
  back: part("back", [0, 0, -0.3], [0, 1.15, -0.9], [0.5, 0, 0], 0.36, 0.38),
  crown: part("case", [1.56, 0, 0], [1.7, 0.12, 0.25], [0, 0, 0], 0.4, 0.35),
  bezel: part("case", [0, 0, 0.24], [0, 0.15, 1.75], [0.22, 0, 0], 0.05, 0.35),
  crystal: part("crystal", [0, 0, 0.33], [0, 0.3, 2.5], [0.35, 0, 0], 0, 0.32),
  dial: part("dial", [0, 0, 0.15], [0, 0.45, 1.1], [0.3, 0, 0.06], 0.24, 0.34),
  hour: part("hands", [0, 0, 0.2], [0.5, 0.45, 1.3], [0, 0.2, 0], 0.1, 0.3),
  minute: part("hands", [0, 0, 0.22], [-0.45, 0.55, 1.5], [0, -0.2, 0], 0.13, 0.3),
  second: part("hands", [0, 0, 0.24], [0.25, -0.35, 1.7], [0.15, 0, 0], 0.16, 0.3),
  plate: part("movement", [0, 0, -0.05], [0, 0, -0.18], [0, 0, 0], 0.85, 0.15),
  gear1: part("movement", [-0.35, 0.35, 0.02], [-1.15, 0.75, 0.55], [0, 0, 0], 0.52, 0.34),
  gear2: part("movement", [0.42, 0.5, 0.02], [1.05, 1.05, 0.4], [0, 0, 0], 0.56, 0.34),
  gear3: part("movement", [0.72, -0.2, 0.02], [1.5, -0.35, 0.7], [0, 0, 0], 0.6, 0.34),
  gear4: part("movement", [-0.75, -0.35, 0.02], [-1.55, -0.75, 0.35], [0, 0, 0], 0.63, 0.34),
  spring: part("movement", [-0.5, 0.62, -0.04], [-1.6, 1.05, 0.5], [0, 0, 1.2], 0.58, 0.36),
  tourbillon: part("movement", [0, -0.55, 0.06], [0, 0.12, 1.3], [0, 0, 0], 0.68, 0.32),
  rotor: part("rotor", [0, 0, -0.16], [0.1, -0.35, -2.1], [-0.35, 0, 0], 0.48, 0.36),
} as const satisfies Record<string, WatchPart>;
export type WatchPiece = keyof typeof WATCH_PARTS;
/** The groups a visitor can hold apart, in the panel's order. */
export const WATCH_GROUPS = ["crystal", "hands", "dial", "movement", "rotor"] as const;

/** How far along its own way a part is when the watch is `open` (0 to 1). */
export const awayAt = ({ delay, span }: Pick<WatchPart, "delay" | "span">, open: number): number => smooth(clamp01((open - delay) / span));
/** Where a part is at `open`: from its rest, never from where it was. */
export function placeAt(item: WatchPart, open: number): { at: [number, number, number]; turn: [number, number, number] } {
  const k = awayAt(item, open);
  return { at: item.home.map((v, i) => v + item.off[i]! * k) as [number, number, number], turn: item.turn.map((v) => v * k) as [number, number, number] };
}

function gear(r: number, teeth: number, thick = 0.045): BufferGeometry {
  const wide = ((2 * Math.PI * r) / teeth) * 0.42;
  return joined([
    disc(r, thick, 0, 0, 0, 28), disc(0.035, thick * 3, 0, 0, 0, 10),
    ...Array.from({ length: teeth }, (_, index) => { const a = (index / teeth) * Math.PI * 2; return box(0.056, wide, thick * 0.95, Math.cos(a) * (r + 0.028), Math.sin(a) * (r + 0.028), 0, 0, 0, a); }),
  ]);
}

/**
 * A watch held open on a stand, by the fin at the left of whoever comes out of the lifts (23 Dec 2026, "À esquerda,
 * sugira um objeto mecânico"): a few of the same parts, still, as three solids. It only says that there is a
 * mechanism to open; the whole watch is made when its work goes up on the stage.
 */
export function watchSight(): Group {
  const root = new Group();
  const [brass, steel, dark] = [stuff("#a8803f", 0.28, 0.85, { emissive: "#4a3110", glow: 0.35 }), stuff("#8d939b", 0.3, 0.85, { emissive: "#2a2d31", glow: 0.3 }), stuff("#121214", 0.4, 0.3)];
  // Along one axis, from the back to the crystal's ring: each stands off the one before it.
  const along = [-0.3, -0.12, 0.04, 0.2, 0.34];
  root.add(
    solid(brass, new TorusGeometry(0.2, 0.024, 14, 56).translate(0, 0, along[0]!), gear(0.075, 18, 0.018).translate(-0.05, 0.05, along[1]!), gear(0.05, 14, 0.018).translate(0.075, -0.035, along[1]! + 0.05), new TorusGeometry(0.19, 0.01, 12, 56).translate(0, 0, along[4]!), ...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return box(0.006, i % 3 === 0 ? 0.04 : 0.024, 0.004, Math.sin(a) * 0.145, Math.cos(a) * 0.145, along[3]! + 0.008, 0, 0, -a); }), box(0.008, 0.09, 0.004, 0.02, 0.04, along[3]! + 0.012, 0, 0, -0.45), box(0.006, 0.13, 0.004, -0.045, 0.045, along[3]! + 0.016, 0, 0, 0.75)),
    solid(steel, disc(0.185, 0.012, 0, 0, along[0]! + 0.02, 48), gear(0.036, 12, 0.018).translate(-0.02, -0.085, along[2]!), new TorusGeometry(0.052, 0.006, 10, 36).translate(-0.085, -0.02, along[2]!), new CylinderGeometry(0.004, 0.004, along[4]! - along[0]! + 0.06, 8).rotateX(Math.PI / 2).translate(0, 0, (along[0]! + along[4]!) / 2)),
    solid(dark, disc(0.176, 0.01, 0, 0, along[3]!, 48), ...[along[0]!, along[3]!].map((z) => box(0.012, 0.2, 0.012, 0, -0.29, z))),
  );
  root.name = "Exhibition:sight";
  return root;
}

function dialPrint(): CanvasTexture {
  return paintedTexture(1024, 1024, (ctx) => {
    const [c, s] = [512, 403];
    for (let i = 0; i < 60; i += 1) {
      const a = (i / 60) * Math.PI * 2;
      const major = i % 5 === 0;
      ctx.strokeStyle = major ? "rgba(216,184,120,0.95)" : "rgba(200,204,210,0.6)";
      ctx.lineWidth = major ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 1.1 * s, c + Math.sin(a) * 1.1 * s);
      ctx.lineTo(c + Math.cos(a) * (major ? 1.16 : 1.135) * s, c + Math.sin(a) * (major ? 1.16 : 1.135) * s);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(216,184,120,0.95)";
    ctx.font = "500 104px Georgia, serif";
    ctx.fillText("12", c, c - 0.98 * s + 66);
    ctx.fillText("9", c - 0.92 * s, c + 38);
    ctx.fillStyle = "#e8e6df";
    ctx.fillRect(c + 0.86 * s - 42, c - 30, 84, 60);
    ctx.fillStyle = "#1a1c20";
    ctx.font = "600 52px Georgia, serif";
    ctx.fillText("28", c + 0.86 * s, c + 18);
    ctx.fillStyle = "rgba(232,207,154,0.98)";
    ctx.font = "600 58px Georgia, serif";
    ctx.fillText("A U R E X", c, c - 148);
    ctx.font = "300 26px Georgia, serif";
    ctx.fillStyle = "rgba(216,184,120,0.85)";
    ctx.fillText("T O U R B I L L O N", c, c + 118);
  });
}

export function watch({ calm }: PropContext): StageProp {
  const root = new Group();
  const all = new Group();
  // The site's metals mirror a studio; here they answer to the stage's lamps, with a little of their own colour as light.
  const metal = (color: string, rough: number, own = 0.16) => stuff(color, rough, 0.62, { emissive: color, glow: own });
  const steel = metal("#b8bcc2", 0.32);
  const dark = metal("#8d939b", 0.46, 0.1);
  const gold = metal("#c9a962", 0.28, 0.2);
  const ruby = stuff("#8a1220", 0.2, 0, { emissive: "#5a0a14", glow: 0.6 });
  const face = stuff("#0a0c0f", 0.8, 0.05);
  const glass = new MeshStandardMaterial({ color: "#dbe8f2", roughness: 0.05, metalness: 0, transparent: true, opacity: 0.13, depthWrite: false });
  const pieces = new Map<WatchPiece, Group>();
  const put = (name: WatchPiece, ...meshes: Mesh[]): Group => {
    const group = new Group();
    group.name = `Watch:${name}`;
    group.add(...meshes);
    pieces.set(name, group);
    all.add(group);
    return group;
  };
  const ringShape = new Shape();
  ringShape.absarc(0, 0, 1.5, 0, Math.PI * 2, false);
  ringShape.holes.push(new Path().absarc(0, 0, 1.36, 0, Math.PI * 2, true));
  const ring = new ExtrudeGeometry(ringShape, { depth: 0.44, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 48 }).translate(0, 0, -0.22);
  put("ring", solid(steel, ring, ...[1, -1].flatMap((sy) => [1, -1].map((sx) => box(0.26, 0.48, 0.26, sx * 0.6, sy * 1.62, -0.02, sy * -0.18, 0, sx * sy * 0.08)))));
  put("back", solid(dark, disc(1.34, 0.07, 0, 0, 0, 48)), solid(gold, new TorusGeometry(1.08, 0.02, 8, 48)));
  put("crown", solid(gold, new CylinderGeometry(0.17, 0.17, 0.16, 20).rotateZ(Math.PI / 2), ...Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return box(0.17, 0.035, 0.035, 0, Math.cos(a) * 0.17, Math.sin(a) * 0.17, a); })));
  put("bezel", solid(steel, new TorusGeometry(1.37, 0.13, 14, 56), ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + 0.26; return disc(0.045, 0.05, Math.cos(a) * 1.37, Math.sin(a) * 1.37, 0.1, 10); })));
  put("crystal", solid(glass, disc(1.24, 0.07, 0, 0, 0, 48, 1.28)));
  // What stands back while one part is held: there, and hardly.
  const ghost = new MeshBasicMaterial({ color: "#8a8f98", transparent: true, opacity: 0.07, depthWrite: false });
  const own = new Map<Mesh, Mesh["material"]>();
  const print = new Mesh(new CircleGeometry(1.24, 48).translate(0, 0, 0.024), new MeshBasicMaterial({ map: dialPrint(), transparent: true, depthWrite: false, toneMapped: false }));
  put("dial", solid(face, disc(1.27, 0.025, 0, 0, 0, 48)), print, solid(gold, new TorusGeometry(1.18, 0.022, 8, 56).translate(0, 0, 0.02), new TorusGeometry(0.4, 0.018, 8, 40).translate(0, -0.55, 0.02), ...Array.from({ length: 12 }, (_, i) => i).filter((i) => i !== 0 && i !== 3 && i !== 6).map((i) => { const a = (i / 12) * Math.PI * 2; return box(0.2, 0.06, 0.028, Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0.035, 0, 0, a); })));
  const hand = (long: number, wide: number, tail: number) => {
    const s = new Shape();
    s.moveTo(0, -tail);
    s.lineTo(wide / 2, 0);
    s.lineTo(0, long);
    s.lineTo(-wide / 2, 0);
    s.closePath();
    return new ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.012, bevelSegments: 1 });
  };
  const hour = put("hour", solid(gold, hand(0.62, 0.1, 0.12)));
  const minute = put("minute", solid(gold, hand(0.98, 0.075, 0.14)));
  const second = put("second", solid(gold, box(0.016, 1.15, 0.008, 0, 0.5, 0), disc(0.055, 0.09, 0, 0, 0, 14)));
  const spun: { mesh: Mesh; speed: number }[] = [];
  put("plate", solid(dark, disc(1.24, 0.06, 0, 0, 0, 48)), solid(steel, box(1.1, 0.3, 0.04, -0.45, 0.5, 0.05, 0, 0, 0.5), box(0.9, 0.26, 0.04, 0.55, 0.25, 0.05, 0, 0, -0.4)), solid(ruby, disc(0.05, 0.02, -0.7, -0.15, 0.05, 10), disc(0.05, 0.02, 0.3, 0.75, 0.08, 10), disc(0.05, 0.02, 0.85, -0.35, 0.05, 10)));
  for (const [name, r, teeth, speed, material] of [["gear1", 0.42, 22, 0.5, gold], ["gear2", 0.3, 16, -0.75, steel], ["gear3", 0.24, 14, 1.1, gold], ["gear4", 0.2, 12, -1.5, steel]] as const) {
    const mesh = solid(material, gear(r, teeth));
    spun.push({ mesh, speed });
    put(name, mesh, solid(ruby, disc(0.03, 0.02, 0, 0, 0.075, 10)));
  }
  const coil = new CatmullRomCurve3(Array.from({ length: 91 }, (_, i) => { const t = i / 90; const a = t * 3.2 * Math.PI * 2; return new Vector3(Math.cos(a) * (0.05 + t * 0.24), Math.sin(a) * (0.05 + t * 0.24), 0.045); }));
  put("spring", solid(gold, disc(0.44, 0.05, 0, 0, 0, 32)), solid(steel, new TubeGeometry(coil, 110, 0.014, 6, false)));
  const cage = solid(gold, box(0.66, 0.028, 0.028), box(0.028, 0.66, 0.028));
  const balance = solid(steel, new TorusGeometry(0.22, 0.018, 8, 32).translate(0, 0, 0.05), box(0.42, 0.016, 0.016, 0, 0, 0.05), box(0.016, 0.42, 0.016, 0, 0, 0.05));
  spun.push({ mesh: cage, speed: 0.9 });
  put("tourbillon", solid(gold, new TorusGeometry(0.34, 0.022, 10, 40)), cage, balance);
  const half = new Shape();
  half.absarc(0, 0, 1.05, 0, Math.PI, false);
  half.lineTo(-0.34, 0);
  half.absarc(0, 0, 0.34, Math.PI, 0, true);
  half.closePath();
  for (const [x, y] of [[-0.62, 0.42], [0, 0.72], [0.62, 0.42]] as const) half.holes.push(new Path().absarc(x, y, 0.15, 0, Math.PI * 2, true));
  const rotor = put("rotor", solid(gold, new ExtrudeGeometry(half, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 40 })), solid(steel, disc(0.12, 0.07, 0, 0, 0, 16)));
  // The strap: eight links each way.
  const links = many(new BoxGeometry(0.86, 0.27, 0.14), steel, Array.from({ length: 16 }, () => ({ x: 0, y: 0, z: 0 })));
  const caps = many(new BoxGeometry(0.32, 0.275, 0.16), gold, Array.from({ length: 16 }, () => ({ x: 0, y: 0, z: 0 })));
  all.add(links, caps);
  const rest: { y: number; z: number; turn: number }[] = [];
  for (let i = 0, y = 1.84, z = 0, turn = 0; i < 8; i += 1) {
    rest.push({ y, z, turn });
    turn += 0.16;
    y += Math.cos(turn) * 0.3;
    z -= Math.sin(turn) * 0.3;
  }
  const [m, at, q, s, e] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3(), new Euler()];
  all.scale.setScalar(0.4);
  all.position.set(0, 1.12, 0.52);
  root.add(all, solid(stuff("#1a1b1d", 0.5), new CylinderGeometry(0.5, 0.56, 0.1, 40).translate(0, 0.05, 0.52)));
  let [open, held, spread] = [0, 0, -1];
  let clock = 0;
  return {
    root,
    dim: () => open * 0.72,
    update(delta, { progress, part: chosen }, time) {
      open = ease(open, progress, delta, 7, calm);
      held = ease(held, chosen === null ? 0 : 1, delta, 6, calm);
      const group = chosen === null ? null : WATCH_GROUPS[chosen];
      if (!calm) clock += delta;
      for (const [name, piece] of pieces) {
        const item = WATCH_PARTS[name];
        const { at: p, turn } = placeAt(item, open);
        piece.position.set(...p);
        piece.rotation.set(...turn);
        // One group held apart: it comes forward, the others stand back.
        const is = item.id === group;
        piece.scale.setScalar(is ? 1 + 0.16 * held : 1);
        if (group) piece.position.z += (is ? 0.5 : -0.3) * held * open;
        piece.traverse((object) => {
          const mesh = object as Mesh;
          if (!mesh.isMesh) return;
          if (!own.has(mesh)) own.set(mesh, mesh.material);
          mesh.material = group && !is ? ghost : own.get(mesh)!;
        });
      }
      hour.rotation.z += 0.8 - clock * 0.0009;
      minute.rotation.z += -0.6 - clock * 0.011;
      second.rotation.z += 2.1 - clock * 0.42;
      rotor.rotation.z = calm ? 0.4 : Math.sin(time * 0.55) * 0.9;
      balance.rotation.z = calm ? 0 : Math.sin(time * 7) * 1.15;
      for (const { mesh, speed } of spun) mesh.rotation.z = clock * speed;
      all.rotation.set(0.05, (calm ? 0 : Math.sin(time * 0.3) * 0.06) - 0.3 - open * 0.42, 0);
      links.visible = caps.visible = group === null;
      const wide = awayAt({ delay: 0.18, span: 0.45 }, open);
      if (wide !== spread) {
        spread = wide;
        rest.forEach((link, i) => [1, -1].forEach((sign, side) => {
          at.set(0, sign * (link.y * (1 - wide * 0.12)), link.z - wide * 1.1);
          q.setFromEuler(e.set(sign * link.turn, 0, 0));
          m.compose(at, q, s.set(1 - i * 0.042, 1, 1));
          links.setMatrixAt(i + side * 8, m);
          caps.setMatrixAt(i + side * 8, m);
        }));
        links.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: () => {
      // The parts let go are their own metals, whichever they were drawn in last.
      for (const [mesh, material] of own) mesh.material = material;
      ghost.dispose();
      letGo(root);
    },
  };
}

/**
 * ATELIER VERTEX: the building going up floor by floor, a reconstruction beside the site's own film; the ruler
 * takes both back and forward, and the plan is laid over the model.
 */
export const WORKS_FLOORS = 7;
/** How much of a phase is done at `progress`: the skeleton, the walls, the façade come one after another. */
export const phaseAt = (progress: number, phase: 0 | 1 | 2): number => clamp01((progress - [0, 0.34, 0.64][phase]!) / [0.42, 0.34, 0.32][phase]!);

export function works({ calm }: PropContext): StageProp {
  const root = new Group();
  const [w, d, storey] = [1.5, 0.72, 0.29];
  const model = new Group();
  const concrete = stuff("#7d7a73", 0.94);
  const brick = stuff("#7a4226", 0.92);
  const pane = stuff("#1f3a45", 0.2, 0.4, { emissive: "#ffb45e", glow: 0.0 });
  const tube = stuff("#a87a26", 0.5, 0.6);
  const skeleton = many(joined([box(w, 0.035, d, 0, storey, 0), ...[-1, 0, 1].flatMap((x) => [-1, 1].map((z) => box(0.05, storey, 0.05, x * (w / 2 - 0.04), storey / 2, z * (d / 2 - 0.04))))]), concrete, Array.from({ length: WORKS_FLOORS }, (_, i) => ({ x: 0, y: i * storey, z: 0 })));
  const walls = many(joined([box(w * 0.42, storey * 0.86, 0.03, -w * 0.25, storey * 0.5, d / 2 - 0.05), box(w * 0.94, storey * 0.86, 0.03, 0, storey * 0.5, -d / 2 + 0.05), box(0.03, storey * 0.86, d * 0.9, -w / 2 + 0.05, storey * 0.5, 0), box(0.03, storey * 0.86, d * 0.9, w / 2 - 0.05, storey * 0.5, 0)]), brick, Array.from({ length: WORKS_FLOORS }, (_, i) => ({ x: 0, y: i * storey, z: 0 })));
  const facade = many(joined([box(w * 0.98, storey * 0.8, 0.02, 0, storey * 0.52, d / 2 + 0.012), box(0.02, storey * 0.8, d * 0.96, w / 2 + 0.012, storey * 0.52, 0)]), pane, Array.from({ length: WORKS_FLOORS }, (_, i) => ({ x: 0, y: i * storey, z: 0 })));
  const scaffold = many(joined([...[-1, -0.33, 0.33, 1].map((x) => box(0.014, storey, 0.014, x * (w / 2 + 0.05), storey / 2, d / 2 + 0.13)), box(w + 0.12, 0.012, 0.012, 0, storey * 0.98, d / 2 + 0.13), box(w + 0.12, 0.01, 0.13, 0, storey * 0.06, d / 2 + 0.1), box(0.62, 0.009, 0.009, -0.3, storey / 2, d / 2 + 0.135, 0, 0, 0.42)]), tube, Array.from({ length: WORKS_FLOORS }, (_, i) => ({ x: 0, y: i * storey, z: 0 })));
  const plan = new Group();
  plan.add(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => solid(glow("#ff4f00", 1.3), box(w + 0.16, 0.006, 0.006, 0, i * storey, d / 2 + 0.16))), ...[-1, 0, 1].map((x) => solid(glow("#ff4f00", 1.3), box(0.006, WORKS_FLOORS * storey + 0.14, 0.006, x * (w / 2 - 0.04), (WORKS_FLOORS * storey) / 2, d / 2 + 0.16))));
  model.add(skeleton, walls, facade, scaffold, plan);
  // Beside the film, and not before it.
  model.position.set(-1.72, 0.06, 0.5);
  model.scale.setScalar(0.74);
  // The ruler along the plinth's edge, and where it is read.
  const ruler = many(new BoxGeometry(0.006, 0.05, 0.006), stuff("#e9e3d6", 0.5), Array.from({ length: 51 }, (_, i) => ({ x: -1.9 + i * 0.076, y: 0.03 + (i % 5 === 0 ? 0.018 : 0), z: 1.08, size: [1, i % 5 === 0 ? 1.8 : 1, 1] as const })));
  const reading = solid(glow("#ff4f00", 1.6), box(0.022, 0.16, 0.022));
  root.add(model, ruler, reading, solid(stuff("#5d5247", 1), box(1.5, 0.06, 0.9, -1.72, 0.03, 0.52)));
  let at = 0;
  const raise = (mesh: InstancedMesh, done: number) => { mesh.count = Math.min(WORKS_FLOORS, Math.round(done * WORKS_FLOORS)); mesh.visible = mesh.count > 0; };
  return {
    root,
    update(delta, { progress, plan: drawn }) {
      at = ease(at, progress, delta, 9, calm);
      raise(skeleton, Math.max(1.2 / WORKS_FLOORS, phaseAt(at, 0)));
      raise(walls, phaseAt(at, 1));
      raise(facade, phaseAt(at, 2));
      raise(scaffold, at < 0.72 ? Math.max(2 / WORKS_FLOORS, Math.min(1, phaseAt(at, 0) + 0.15)) : 1 - clamp01((at - 0.72) / 0.24));
      pane.emissiveIntensity = 0.05 * clamp01((at - 0.86) / 0.14);
      plan.visible = drawn;
      reading.position.set(-1.9 + at * 3.8, 0.09, 1.08);
    },
    dispose: () => letGo(root),
  };
}

/** LUMEN: the site's own house (his lumen-architecture repository, three/House.tsx), made in code; three places to look at it from. */
export function lumenHouse(): { root: Group; water: Mesh } {
  const root = new Group();
  const white = stuff("#dad6cd", 0.85);
  const steel = stuff("#222222", 0.45, 0.4);
  const wood = stuff("#a98457", 0.88);
  const pane = new MeshStandardMaterial({ color: "#aebfc4", roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.2, depthWrite: false });
  // Each storey open to the front, so its rooms are seen through the glass.
  const storey = (x: number, y: number, z: number, w: number, h: number, d: number) => [box(w, 0.08, d, x, y + h / 2, z), box(w, 0.08, d, x, y - h / 2, z), box(0.12, h, d, x - w / 2, y, z), box(0.12, h, d, x + w / 2, y, z), box(w, h, 0.12, x, y, z - d / 2)];
  root.add(
    solid(white, box(9, 0.3, 6.4, 0, 0.15, 0), ...storey(-0.4, 1.45, 0, 6.6, 2.5, 4.8), ...storey(0.9, 4.0, -0.1, 5.4, 2.3, 4.4), box(7.4, 0.16, 5.4, 0.7, 5.24, -0.1), box(7.0, 0.14, 2.6, -0.4, 2.8, 1.7), box(5.2, 0.7, 0.14, 4.2, 0.5, 4.1), ...Array.from({ length: 5 }, (_, i) => box(2.2, 0.16, 0.5, -2.6, 0.28 - i * 0.05, 3.4 + i * 0.42))),
    solid(steel, ...[-2.6, -1.3, 0, 1.3].map((x) => box(0.06, 2.3, 0.08, x - 0.4, 1.5, 2.48)), box(6.5, 0.07, 0.1, -0.4, 0.4, 2.48), box(6.5, 0.07, 0.1, -0.4, 2.62, 2.48), box(5.2, 0.06, 0.09, 0.9, 2.95, 2.12), box(5.2, 0.06, 0.09, 0.9, 5.06, 2.12), box(6.9, 0.05, 0.05, -0.4, 3.42, 2.9), ...[-3.2, -2.3, -1.4, -0.5, 0.4, 1.3, 2.2, 3.1].map((x) => box(0.03, 0.5, 0.03, x - 0.4, 3.15, 2.9))),
    solid(wood, box(6.3, 0.03, 4.5, -0.4, 0.33, 0), box(5.2, 0.12, 5.4, 4.2, 0.18, 1.4), box(1.7, 0.07, 0.85, 1.2, 1.02, 0.4), box(1.0, 0.07, 0.56, -1.5, 0.62, 1.5), box(5.0, 0.03, 4.2, 0.9, 2.94, -0.1)),
    solid(stuff("#8c8478", 0.95), box(2.0, 0.34, 0.78, -1.5, 0.52, 0.5), box(2.0, 0.5, 0.16, -1.5, 0.86, 0.16), box(1.9, 0.3, 1.5, 0.6, 3.2, 0.2), box(0.62, 0.12, 1.5, 6.4, 0.36, 0.8), box(0.62, 0.12, 1.5, 6.4, 0.36, 2.6)),
    solid(glow("#ffc37a", 1.0), box(5.9, 1.1, 0.03, -0.4, 1.5, -2.28), box(4.8, 0.7, 0.03, 0.9, 4.0, -2.2)),
    solid(stuff("#0f3b44", 0.2, 0.2), box(3.6, 0.2, 2.2, 4.4, 0.32, 1.4)),
    solid(pane, box(6.5, 2.4, 0.05, -0.4, 1.45, 2.45), box(5.3, 2.2, 0.05, 0.9, 4.0, 2.1)),
    many(new IcosahedronGeometry(0.7, 0), stuff("#5b6b50", 1, 0, { flat: true }), [[-5.4, -2.2], [6.9, -1.8], [-6.2, 2.6]].map(([x, z]) => ({ x: x!, y: 1.75, z: z! }))),
    many(new CylinderGeometry(0.07, 0.1, 1.4, 6), stuff("#7a6a52", 1), [[-5.4, -2.2], [6.9, -1.8], [-6.2, 2.6]].map(([x, z]) => ({ x: x!, y: 0.7, z: z! }))),
  );
  const water = new Mesh(new PlaneGeometry(3.4, 2).rotateX(-Math.PI / 2), stuff("#5fc3d8", 0.08, 0.3, { emissive: "#1f7f96", glow: 0.5 }));
  water.position.set(4.4, 0.44, 1.4);
  root.add(water);
  return { root, water };
}

export function house({ calm }: PropContext): StageProp {
  const root = new Group();
  const { root: model } = lumenHouse();
  // Beside its own photograph, and small: an object to look round.
  model.scale.setScalar(0.142);
  model.position.set(-1.62, 0.05, 0.52);
  root.add(solid(stuff("#57544d", 0.95), box(2.1, 0.05, 1.1, -1.55, 0.025, 0.56)), model);
  // Where each view is taken from: a small camera stands there, and the one in use is lit.
  const eyes = [[-1.95, 0.2, 1.08], [-0.42, 0.22, 0.96], [-0.72, 1.12, 0.92]].map(([x, y, z], index) => {
    const eye = new Group();
    const lens = solid(glow("#ff4f00", 1.5), new SphereGeometry(0.02, 12, 8).translate(0, 0, -0.055));
    eye.add(solid(stuff("#1c1b1a", 0.4), box(0.07, 0.05, 0.08), new ConeGeometry(0.028, 0.05, 14).rotateX(-Math.PI / 2).translate(0, 0, -0.05)), lens);
    eye.position.set(x!, y!, z!);
    eye.lookAt(-1.6, 0.35, 0.45);
    eye.rotateY(Math.PI);
    root.add(eye);
    return { eye, lens, index };
  });
  return {
    root,
    update(delta, { step }) {
      for (const { eye, lens, index } of eyes) {
        lens.visible = index === step;
        eye.scale.setScalar(ease(eye.scale.x, index === step ? 1.6 : 1, delta, 6, calm));
      }
      model.rotation.y = ease(model.rotation.y, step === 1 ? -0.32 : 0, delta, 4, calm);
    },
    dispose: () => letGo(root),
  };
}

/** Logistics Demo: one box, three carriers, one route that never breaks. */
export function route({ calm, load }: PropContext): StageProp {
  const root = new Group();
  const way = new CatmullRomCurve3([new Vector3(-2.3, 0.1, 0.8), new Vector3(-1.2, 0.1, 0.5), new Vector3(-0.35, 0.1, 0.72), new Vector3(0.5, 0.12, 0.45), new Vector3(1.35, 0.42, 0.62), new Vector3(2.3, 0.95, 0.4)]);
  root.add(
    solid(stuff("#2d2c2a", 0.95), box(2.3, 0.05, 0.9, -1.35, 0.025, 0.64)),
    solid(stuff("#12323f", 0.25, 0.3, { emissive: "#0b2a38", glow: 0.6 }), box(1.4, 0.03, 0.9, 0.5, 0.015, 0.64)),
    solid(stuff("#24303b", 0.95), box(1.3, 0.05, 0.9, 1.85, 0.025, 0.64)),
    solid(glow("#ff4f00", 1.5), new TubeGeometry(way, 90, 0.007, 6, false)),
    many(new SphereGeometry(0.028, 14, 10), glow("#ffffff", 1), [0, 0.34, 0.66, 1].map((t) => { const p = way.getPoint(t); return { x: p.x, y: p.y, z: p.z }; })),
  );
  const cargo = solid(stuff("#c9471b", 0.6), box(0.3, 0.13, 0.13), ...[-0.12, -0.06, 0, 0.06, 0.12].map((x) => box(0.012, 0.132, 0.136, x, 0, 0)));
  const dark = stuff("#d8d4cb", 0.5);
  const rubber = stuff("#111111", 0.8);
  const truck = new Group();
  truck.add(solid(dark, box(0.14, 0.15, 0.13, 0.26, 0.02, 0), box(0.48, 0.02, 0.12, -0.02, -0.075, 0)), solid(rubber, ...[-0.18, 0.06, 0.26].flatMap((x) => [-0.06, 0.06].map((z) => disc(0.034, 0.02, x, -0.1, z, 14)))));
  const ship = new Group();
  ship.add(solid(stuff("#23303a", 0.6), box(0.72, 0.1, 0.2, 0, -0.12, 0), box(0.12, 0.08, 0.14, 0.4, -0.11, 0, 0, 0.78, 0)), solid(dark, box(0.1, 0.17, 0.15, -0.3, 0.01, 0)), solid(stuff("#5d6f7a", 0.7), box(0.2, 0.11, 0.15, 0.2, -0.015, 0)));
  const plane = new Group();
  plane.add(solid(dark, new CylinderGeometry(0.06, 0.06, 0.62, 18).rotateZ(Math.PI / 2).translate(0, 0.1, 0), new ConeGeometry(0.06, 0.12, 18).rotateZ(-Math.PI / 2).translate(0.37, 0.1, 0), box(0.14, 0.012, 0.86, 0, 0.09, 0), box(0.09, 0.01, 0.3, -0.27, 0.12, 0), box(0.09, 0.14, 0.012, -0.28, 0.2, 0)));
  const mover = new Group();
  mover.add(cargo, truck, ship, plane);
  mover.scale.setScalar(1.35);
  root.add(mover);
  let photo: Mesh | null = null;
  void load("/portfolio/stage/recorte-conteiner.webp").then((map) => {
    if (!map) return;
    photo = standing(map, 1.05, 1.05 / shapeOf(map));
    photo.position.set(-1.35, 1.35, 0.35);
    root.add(photo);
  });
  let at = 0;
  const p = new Vector3();
  return {
    root,
    update(delta, { progress, open }, time) {
      at = ease(at, progress, delta, 7, calm);
      way.getPoint(at, p);
      const on = at < 0.4 ? 0 : at < 0.7 ? 1 : 2;
      mover.position.set(p.x, p.y + 0.13 + (on === 1 && !calm ? Math.sin(time * 1.2) * 0.008 : 0), p.z);
      truck.visible = on === 0;
      ship.visible = on === 1;
      plane.visible = on === 2;
      cargo.position.set(0, on === 2 ? -0.01 : on === 1 ? 0.0 : 0, 0);
      mover.rotation.set(0, on === 0 ? 0.12 : -0.06, on === 2 ? 0.24 : 0);
      if (photo) photo.visible = open && at < 0.2;
    },
    dispose: () => letGo(root),
  };
}

/** RockVerse: a record. Its turn is the decade. */
export function vinyl({ calm, fonts }: PropContext): StageProp {
  const root = new Group();
  const LABELS = [["#d8a13a", "50"], ["#c2341f", "80"], ["#3b5fa8", "90"], ["#ff4f00", "33"]] as const;
  const labels = LABELS.map(([color, text]) => paintedTexture(256, 256, (ctx) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(128, 128, 127, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#12100e";
    ctx.textAlign = "center";
    ctx.font = `800 expanded 72px ${fonts.display}`;
    ctx.fillText(text, 128, 104);
    ctx.font = `500 20px ${fonts.mono}`;
    ctx.fillText("ROCKVERSE", 128, 186);
    ctx.beginPath();
    ctx.arc(128, 128, 9, 0, Math.PI * 2);
    ctx.fill();
  }));
  const plate = new Group();
  const black = stuff("#020202", 0.96);
  plate.add(solid(black, disc(0.78, 0.02, 0, 0, 0, 72)), ...[0.32, 0.4, 0.47, 0.55, 0.63, 0.71].map((r) => solid(stuff("#0b0b0d", 0.7), new TorusGeometry(r, 0.0028, 6, 80).translate(0, 0, 0.011))));
  const label = new Mesh(new CircleGeometry(0.25, 48).translate(0, 0, 0.013), new MeshBasicMaterial({ map: labels[0]!, transparent: true, toneMapped: false }));
  plate.add(label, solid(glow("#ff4f00", 1.4), box(0.012, 0.1, 0.004, 0, 0.71, 0.014)));
  const deck = new Group();
  deck.add(plate);
  deck.position.set(0, 0.66, 0.6);
  deck.rotation.x = -0.36;
  const sleeves = [-1.75, -1.25, 1.3, 1.8].map((x, index) => {
    // Its sleeve, printed as records were: a colour, a circle, a year.
    const face = new Mesh(new PlaneGeometry(0.6, 0.6).translate(0, 0.3, 0.012), new MeshBasicMaterial({ map: paintedTexture(256, 256, (ctx) => {
      const [color, text] = LABELS[index]!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = "#14110f";
      for (const [x_, y_, r] of [[170, 96, 74], [96, 176, 40]] as const) { ctx.beginPath(); ctx.arc(x_, y_, r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = "#efe6d6";
      ctx.font = `800 expanded 62px ${fonts.display}`;
      ctx.fillText(text, 16, 242);
    }), color: 0xb8b8b8, toneMapped: false }));
    const sleeve = solid(stuff("#14110f", 0.8), box(0.6, 0.6, 0.02, 0, 0.3, 0));
    sleeve.add(face);
    sleeve.position.set(x, 0.02, 0.5 + (index % 2) * 0.24);
    sleeve.rotation.set(-0.14, x > 0 ? -0.32 : 0.32, 0);
    root.add(sleeve);
    return sleeve;
  });
  root.add(deck, solid(stuff("#1b1816", 0.6), box(1.9, 0.12, 1.02, 0, 0.06, 0.6)));
  let [turn, now] = [0, 0];
  return {
    root,
    update(delta, { progress, step }, time) {
      turn = ease(turn, progress, delta, 7, calm);
      plate.rotation.z = -turn * Math.PI * 6 - (calm ? 0 : time * 0.12);
      const wanted = Math.max(0, step);
      if (wanted !== now) {
        now = wanted;
        (label.material as MeshBasicMaterial).map = labels[now]!;
      }
      sleeves.forEach((sleeve, index) => { sleeve.position.y = ease(sleeve.position.y, index === step ? 0.16 : 0.02, delta, 6, calm); });
    },
    dispose: () => {
      letGo(root);
      labels.forEach((map) => map.dispose());
    },
  };
}

/** Loja de iPhone Premium: the box, and its lid that goes where the hand takes it. */
export function boxed({ calm }: PropContext): StageProp {
  const root = new Group();
  const card = stuff("#c9c6bf", 0.6);
  const base = new Group();
  const lid = new Group();
  // At the film's side: the film is what the lid moves.
  const BOX = -1.62;
  const [w, d, h] = [0.92, 0.5, 0.17];
  const tray = (tall: number, grow: number) => [box(w + grow, 0.016, d + grow, 0, 0, 0), box(0.014, tall, d + grow, -(w + grow) / 2, tall / 2, 0), box(0.014, tall, d + grow, (w + grow) / 2, tall / 2, 0), box(w + grow, tall, 0.014, 0, tall / 2, -(d + grow) / 2), box(w + grow, tall, 0.014, 0, tall / 2, (d + grow) / 2)];
  base.add(solid(card, ...tray(h, 0)));
  const phone = solid(stuff("#b4561f", 0.35, 0.55), box(w * 0.9, 0.035, d * 0.84));
  const screen = solid(stuff("#0a0b10", 0.08, 0.2, { emissive: "#5c2c14", glow: 0.8 }), box(w * 0.88, 0.004, d * 0.8, 0, 0.019, 0));
  const inside = new Group();
  inside.add(phone, screen);
  lid.add(solid(card, ...tray(h * 0.94, 0.05)));
  lid.children[0]!.rotation.x = Math.PI;
  root.add(base, inside, lid);
  for (const thing of [base, inside, lid]) thing.position.set(BOX, 0.32, 0.62);
  const stand = solid(stuff("#191a1c", 0.5), box(1.3, 0.3, 0.8, BOX, 0.15, 0.62));
  root.add(stand);
  let at = 0;
  return {
    root,
    update(delta, { progress }) {
      at = ease(at, progress, delta, 10, calm);
      const up = smooth(at / 0.6);
      const out = smooth((at - 0.45) / 0.55);
      lid.position.set(BOX - 0.42 * out, 0.32 + h + 0.8 * up - 0.2 * out, 0.62 - 0.16 * out);
      lid.rotation.set(-0.3 * out, 0, 0.3 * out);
      inside.position.set(BOX + 0.1 * out, 0.32 + 0.06 + 0.4 * out, 0.62 + 0.12 * out);
      inside.rotation.set(0.95 * out, -0.25 * out, 0);
      base.rotation.y = 0;
    },
    dispose: () => letGo(root),
  };
}

/** AUREX MOTORS: the three paints, each a curved sample under the one lamp; the car is on the panel, in one view. */
export function paint({ calm }: PropContext): StageProp {
  const root = new Group();
  const wing = new CylinderGeometry(0.7, 0.7, 0.62, 40, 1, true, -0.62, 1.24).rotateX(-0.34).translate(0, 0.32, -0.42);
  const PAINTS = ["#16181c", "#8b919b", "#6e0a0d"] as const;
  const samples = PAINTS.map((color, index) => {
    const skin = stuff(color, 0.22, 0.55, { emissive: color, glow: 0.12 });
    skin.side = DoubleSide;
    const sample = new Group();
    sample.add(new Mesh(index === 0 ? wing : wing.clone(), skin), solid(stuff("#17171a", 0.5), box(0.86, 0.05, 0.34, 0, 0.025, 0.1)));
    sample.position.set((index - 1) * 1.0, 0.02, 0.86);
    root.add(sample);
    return sample;
  });
  return {
    root,
    update(delta, { step }) {
      samples.forEach((sample, index) => {
        const on = index === step;
        sample.position.y = ease(sample.position.y, on ? 0.06 : 0.02, delta, 6, calm);
        sample.scale.setScalar(ease(sample.scale.x, on ? 0.56 : 0.42, delta, 6, calm));
      });
    },
    dispose: () => letGo(root),
  };
}

/** AURÉA: a pendant on a bust; held up close, or at the size it is. */
export function jewel({ calm }: PropContext): StageProp {
  const root = new Group();
  const gold = stuff("#b98a3c", 0.3, 0.7, { emissive: "#6b4512", glow: 0.3 });
  const velvet = stuff("#2a1b22", 0.95);
  const bust = solid(velvet, new CylinderGeometry(0.13, 0.42, 0.72, 40).scale(1, 1, 0.55).translate(0, 0.36, 0), new CylinderGeometry(0.1, 0.13, 0.24, 32).translate(0, 0.82, 0), box(0.86, 0.05, 0.42, 0, 0.025, 0));
  bust.position.set(0, 0.02, 0.5);
  const chain = new TubeGeometry(new CatmullRomCurve3([new Vector3(-0.12, 0.86, 0.02), new Vector3(-0.13, 0.7, 0.14), new Vector3(-0.07, 0.5, 0.235), new Vector3(0, 0.42, 0.26), new Vector3(0.07, 0.5, 0.235), new Vector3(0.13, 0.7, 0.14), new Vector3(0.12, 0.86, 0.02)]), 80, 0.006, 6, false);
  const onBust = new Mesh(chain, gold);
  onBust.position.copy(bust.position);
  const piece = new Group();
  piece.add(solid(gold, new TorusGeometry(0.2, 0.022, 16, 60), new TorusGeometry(0.04, 0.01, 10, 30).translate(0, 0.245, 0), ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return box(0.03, 0.07, 0.03, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0, 0, 0, a + Math.PI / 2); })));
  const stone = new Mesh(new IcosahedronGeometry(0.12, 1), stuff("#4d8fa3", 0.12, 0.2, { emissive: "#1f5b6d", glow: 0.35, flat: true }));
  // Two pieces to choose from: the medal, and a drop on a fine setting.
  const medal = piece.children[0]!;
  const drop = new Group();
  const tear = new Mesh(new SphereGeometry(0.13, 28, 20).scale(0.72, 1.18, 0.5), stuff("#8a2438", 0.12, 0.2, { emissive: "#4a0d1a", glow: 0.4 }));
  tear.position.y = -0.03;
  drop.add(tear, solid(gold, new TorusGeometry(0.155, 0.01, 12, 48).scale(0.72, 1.12, 1), new TorusGeometry(0.03, 0.009, 10, 26).translate(0, 0.205, 0), new ConeGeometry(0.035, 0.07, 18).translate(0, 0.155, 0)));
  piece.add(stone, drop);
  root.add(bust, onBust, piece);
  return {
    root,
    update(delta, { step, sim }, time) {
      medal.visible = stone.visible = sim.view === 0;
      drop.visible = sim.view === 1;
      const close = step === 0;
      const size = close ? 1.12 : step === 1 ? 0.42 : 0.62;
      piece.scale.setScalar(ease(piece.scale.x, size, delta, 4, calm));
      piece.position.set(ease(piece.position.x, 0, delta, 4, calm), ease(piece.position.y || 0.4, close ? 1.16 : 0.37, delta, 4, calm), ease(piece.position.z || 0.8, close ? 0.86 : 0.8, delta, 4, calm));
      piece.rotation.y = calm ? 0.4 : close ? time * 0.4 : Math.sin(time * 0.5) * 0.2;
      stone.rotation.x = 0.4;
    },
    dispose: () => letGo(root),
  };
}

/** The portfolio's own line in time: a bar the visitor slides between what was and what is. */
export function divider({ calm }: PropContext): StageProp {
  const root = new Group();
  const bar = solid(glow("#ff4f00", 1.5), box(0.02, 0.3, 0.02, 0, 0.2, 0));
  const grip = solid(stuff("#ece7de", 0.4), box(0.2, 0.09, 0.14, 0, 0.08, 0));
  const slide = new Group();
  slide.add(bar, grip);
  slide.position.z = 0.8;
  root.add(slide, solid(stuff("#1b1b1c", 0.5), box(4.9, 0.05, 0.16, 0, 0.025, 0.8)));
  let at = 0;
  return {
    root,
    update(delta, { progress }) {
      at = ease(at, progress, delta, 12, calm);
      slide.position.x = 2.3 - at * 4.6;
    },
    dispose: () => letGo(root),
  };
}
