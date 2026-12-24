import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  Vector3,
  type CanvasTexture,
  type Object3D,
  type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { HQ } from "@/game/world/layout";
import { LOBBY_MONOGRAM } from "@/game/world/layout/massing";
import { body, fit, heading, INK, label, paintedTexture, repaint, track, wallText, type Fonts } from "@/game/world/text";
import { CALL, MODEL } from "./plan";
import { barAtRest } from "./floorWay";

/**
 * What the lobby is fitted with besides its stone (23 Dec 2026, Rick's brief "Recepção 01"): the thin joints of pale
 * metal in the desk and the pedestal, the bar in the floor, the frames of the lifts' doors, the panel they are
 * called from and the plate beside it, the reading strip at the foot of the miniature, the word over the lifts,
 * and the depth of the monogram behind the desk. Two materials for all of it, shared, and one mesh for each.
 */

/** A floor as it is written: its number and its name. */
export interface Stop {
  readonly mark: string;
  readonly name: string;
}
/** What the fittings say, from the dictionary of the visitor's language (`lobby.signs`). */
export interface FittingWords {
  readonly lifts: string;
  /** On the strip, with nothing chosen: what this is, and how many floors it has. */
  readonly idle: string;
  readonly floors: string;
  readonly preview: string;
  readonly destination: string;
  /** On the plate by the lifts, with nothing chosen. */
  readonly choose: string;
  /** ... and once a cabin has answered: which, for somebody facing the two doors. */
  readonly cabins: readonly [string, string];
}

const { podium, reception, lifts, lobbyMark } = HQ;
const H = podium.height;

/** A box between two corners. */
const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): BufferGeometry =>
  new BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** Several solids as one mesh's geometry. */
function joined(parts: BufferGeometry[]): BufferGeometry {
  const plain = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const made = mergeGeometries(plain);
  for (const part of new Set([...parts, ...plain])) part.dispose();
  if (!made) throw new Error("The lobby's fittings could not be put together.");
  return made;
}

/** A band of metal let into the four faces of a block, between two heights, a hair proud of them. */
const joint = (x0: number, x1: number, z0: number, z1: number, low: number, high: number, proud = 0.003): BufferGeometry[] => [
  block(x0 - proud, x1 + proud, low, high, z1, z1 + proud),
  block(x0 - proud, x1 + proud, low, high, z0 - proud, z0),
  block(x0 - proud, x0, low, high, z0, z1),
  block(x1, x1 + proud, low, high, z0, z1),
];

/* ------------------------------------------------------------------ the reading strip */

/** The strip lies on a wedge at the front of the pedestal, turned up to whoever stands there. */
export const STRIP = (() => {
  const { strip, x1, origin } = MODEL;
  const front = x1 - 0.03;
  const [deep, tall] = [strip.width * Math.cos(strip.tilt), strip.width * Math.sin(strip.tilt)];
  return { front, back: front - deep, low: MODEL.top, high: MODEL.top + tall, z0: origin.z - strip.length / 2, z1: origin.z + strip.length / 2, tilt: strip.tilt, width: strip.width, length: strip.length } as const;
})();

/** Three-cornered in section: low at the front, high at the back. */
function wedge(margin: number): BufferGeometry {
  const { front, back, low, high, z0, z1 } = STRIP;
  const [x1, x0, a, b] = [front + margin, back - margin, z0 - margin, z1 + margin];
  const top = high + margin * 0.6;
  const faces: number[][][] = [
    [[x1, low, b], [x1, low, a], [x0, top, a], [x0, top, b]],
    [[x0, low, a], [x0, low, b], [x0, top, b], [x0, top, a]],
    [[x0, low, b], [x1, low, b], [x0, top, b]],
    [[x1, low, a], [x0, low, a], [x0, top, a]],
  ];
  const position: number[] = [];
  const normal: number[] = [];
  for (const corners of faces) {
    const [p, q, r] = corners.map((corner) => new Vector3(...(corner as [number, number, number]))) as [Vector3, Vector3, Vector3];
    const n = q.clone().sub(p).cross(r.clone().sub(p)).normalize();
    for (let index = 1; index + 1 < corners.length; index += 1) {
      for (const corner of [corners[0]!, corners[index]!, corners[index + 1]!]) {
        position.push(...corner);
        normal.push(n.x, n.y, n.z);
      }
    }
  }
  const made = new BufferGeometry();
  made.setAttribute("position", new Float32BufferAttribute(position, 3));
  made.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  made.setAttribute("uv", new Float32BufferAttribute(new Array((position.length / 3) * 2).fill(0), 2));
  return made;
}

/** Lays a flat thing on the strip's slope: its own x along it, its y up the slope. */
function onTheStrip(thing: Object3D, lift = 0.0015): void {
  const { front, back, low, high, z0, z1, tilt } = STRIP;
  const right = new Vector3(0, 0, -1);
  const up = new Vector3(-Math.cos(tilt), Math.sin(tilt), 0);
  const out = new Vector3(Math.sin(tilt), Math.cos(tilt), 0);
  const middle = new Vector3((front + back) / 2, (low + high) / 2, (z0 + z1) / 2).addScaledVector(out, lift);
  thing.matrix.copy(new Matrix4().makeBasis(right, up, out).setPosition(middle));
  thing.matrix.decompose(thing.position, thing.quaternion, thing.scale);
}

/* ------------------------------------------------------------------ the lifts */

/** Where the plate with the destination hangs, and the panel with the button, on the stone between the two doors. */
export const PLATE = { width: 0.82, height: 0.62, centre: 1.62, thick: 0.022 } as const;
const PANEL = { width: 0.15, height: 0.34, thick: 0.02, ring: 0.036 } as const;
/** The frames of the doors: how wide they are, and how far they stand off the stone. */
const FRAME = { width: 0.085, proud: 0.035 } as const;
/** The line of light over each door, as the building has it (tools/world/build_exterior.py): where the one of the colour of the house goes over it. */
const OVER_DOOR = { low: 0.17, high: 0.23 } as const;
/** The word over the lifts. */
const WORD = { width: 4.6, height: 0.42, centre: 4.05 } as const;

const STRIP_PIXELS = 620;
const PLATE_PIXELS = 620;

export class Fittings {
  readonly root = new Group();
  private readonly pale: MeshStandardMaterial;
  private readonly graphite: MeshStandardMaterial;
  private readonly meshes: Mesh<BufferGeometry>[] = [];
  private readonly strip: CanvasTexture;
  private readonly plate: CanvasTexture;
  private readonly button: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly answered: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly boards: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  private shownStrip = "";
  private shownPlate = "";
  private pressed = 0;

  constructor(
    private readonly words: FittingWords,
    private readonly stops: Readonly<Record<string, Stop>>,
    private readonly fonts: Fonts,
  ) {
    this.root.name = "Lobby:fittings";
    this.pale = new MeshStandardMaterial({ name: "lobby-metal", color: 0xa0927c, metalness: 1, roughness: 0.42, dithering: true });
    this.graphite = new MeshStandardMaterial({ name: "lobby-graphite", color: 0x1d1c1b, metalness: 0.4, roughness: 0.46, dithering: true });

    const { desk } = reception;
    const face = lifts.wallX - 0.09;
    const top = H + desk.height;
    const doors = lifts.centersZ.map((z) => ({ z0: z - lifts.doorWidth / 2, z1: z + lifts.doorWidth / 2, head: H + lifts.doorHeight }));
    this.add(
      "Lobby:metal",
      this.pale,
      joined([
        ...joint(-desk.halfWidth, desk.halfWidth, desk.backZ, desk.frontZ, top - 0.062, top - 0.036),
        ...joint(MODEL.x0, MODEL.x1, MODEL.z0, MODEL.z1, MODEL.top - 0.05, MODEL.top - 0.032),
        barAtRest(),
        // The edge of the strip, the panel's rim and the plate's foot.
        block(STRIP.front, STRIP.front + 0.012, STRIP.low - 0.004, STRIP.low + 0.012, STRIP.z0 - 0.02, STRIP.z1 + 0.02),
        ...[-1, 1].map((side) => block(face - PANEL.thick - 0.004, face, CALL.y - PANEL.height / 2, CALL.y + PANEL.height / 2, CALL.z + side * (PANEL.width / 2), CALL.z + side * (PANEL.width / 2 + 0.006))),
        block(face - PLATE.thick - 0.004, face, H + PLATE.centre - PLATE.height / 2 - 0.008, H + PLATE.centre - PLATE.height / 2, CALL.plaqueZ - PLATE.width / 2, CALL.plaqueZ + PLATE.width / 2),
        // Inside each frame, a thin line of the same metal round the doorway.
        ...doors.flatMap(({ z0, z1, head }) => [
          block(face - FRAME.proud - 0.003, face, H, head + 0.012, z0 - 0.012, z0),
          block(face - FRAME.proud - 0.003, face, H, head + 0.012, z1, z1 + 0.012),
          block(face - FRAME.proud - 0.003, face, head, head + 0.012, z0, z1),
        ]),
      ]),
    );
    this.add(
      "Lobby:graphite",
      this.graphite,
      joined([
        wedge(0.018),
        block(face - PANEL.thick, face, CALL.y - PANEL.height / 2, CALL.y + PANEL.height / 2, CALL.z - PANEL.width / 2, CALL.z + PANEL.width / 2),
        block(face - PLATE.thick, face, H + PLATE.centre - PLATE.height / 2, H + PLATE.centre + PLATE.height / 2, CALL.plaqueZ - PLATE.width / 2, CALL.plaqueZ + PLATE.width / 2),
        ...doors.flatMap(({ z0, z1, head }) => [
          block(face - FRAME.proud, face, H, head + FRAME.width, z0 - FRAME.width, z0 - 0.012),
          block(face - FRAME.proud, face, H, head + FRAME.width, z1 + 0.012, z1 + FRAME.width),
          block(face - FRAME.proud, face, head + 0.012, head + FRAME.width, z0 - 0.012, z1 + 0.012),
        ]),
      ]),
    );

    // The button: a ring and, in it, a dot. It faces the hall.
    const ring = joined([new RingGeometry(PANEL.ring - 0.009, PANEL.ring, 36), new RingGeometry(0, 0.012, 20)]).rotateY(-Math.PI / 2);
    this.button = new Mesh(ring, new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    this.button.name = "Lobby:button";
    this.button.position.set(face - PANEL.thick - 0.0015, CALL.y, CALL.z);
    // The line over the door of the cabin that has answered.
    this.answered = new Mesh(block(-0.008, 0, OVER_DOOR.low, OVER_DOOR.high, -lifts.doorWidth / 2, lifts.doorWidth / 2), new MeshBasicMaterial({ color: new Color(INK.signal).multiplyScalar(1.25), toneMapped: false }));
    this.answered.name = "Lobby:answered";
    this.answered.position.set(face - 0.008, H + lifts.doorHeight, 0);
    this.answered.visible = false;

    // The monogram behind the desk has a thickness, and a glow on the stone round it.
    this.add("Lobby:monogram", new MeshBasicMaterial({ color: new Color(INK.signal).multiplyScalar(0.42), toneMapped: false }), monogramSides());
    const halo = wallText(paintedTexture(512, 288, paintHalo), lobbyMark.width + 1.8, lobbyMark.height + 1.2);
    halo.name = "Lobby:halo";
    halo.position.set(0, lobbyMark.centerY, reception.backZ + lobbyMark.proud + 0.004);
    halo.renderOrder = 2;

    // The words.
    const px = (metres: number, density: number) => Math.round(metres * density);
    this.strip = paintedTexture(px(STRIP.length, STRIP_PIXELS), px(STRIP.width, STRIP_PIXELS), () => {});
    const strip = wallText(this.strip, STRIP.length, STRIP.width);
    strip.name = "Lobby:strip";
    onTheStrip(strip);
    this.plate = paintedTexture(px(PLATE.width, PLATE_PIXELS), px(PLATE.height, PLATE_PIXELS), () => {});
    const plate = wallText(this.plate, PLATE.width, PLATE.height);
    plate.name = "Lobby:plate";
    plate.position.set(face - PLATE.thick - 0.002, H + PLATE.centre, CALL.plaqueZ);
    plate.rotation.y = -Math.PI / 2;
    const word = wallText(paintedTexture(px(WORD.width, 230), px(WORD.height, 230), (ctx, width, height) => this.paintWord(ctx, width, height)), WORD.width, WORD.height);
    word.name = "Lobby:lifts";
    word.position.set(face - 0.012, H + WORD.centre, (lifts.centersZ[0]! + lifts.centersZ[1]!) / 2);
    word.rotation.y = -Math.PI / 2;
    this.boards.push(halo, strip, plate, word);

    this.root.add(this.button, this.answered, ...this.boards);
    for (const still of [this.button, ...this.boards]) {
      still.updateMatrix();
      still.matrixAutoUpdate = false;
    }
    this.show({ destination: null, preview: null, cabin: null });
  }

  private add(name: string, material: MeshStandardMaterial | MeshBasicMaterial, geometry: BufferGeometry): void {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    this.meshes.push(mesh);
    this.root.add(mesh);
  }

  /** What the metal reflects: the lobby. */
  reflect(lobby: Texture | null): void {
    for (const material of [this.pale, this.graphite]) {
      if (material.envMap === lobby) continue;
      material.envMap = lobby;
      material.needsUpdate = true;
    }
  }

  /** What the strip and the plate say now, for tests and tools. */
  get report(): { readonly strip: string; readonly plate: string } {
    return { strip: this.shownStrip, plate: this.shownPlate };
  }

  /** Writes what is chosen, and what is only looked at, on the strip and the plate. Nothing is painted that has not changed. */
  show({ destination, preview, cabin }: { readonly destination: string | null; readonly preview: string | null; readonly cabin: number | null }): void {
    const strip = preview && preview !== destination ? `preview:${preview}` : destination ? `destination:${destination}` : "idle";
    if (strip !== this.shownStrip) {
      this.shownStrip = strip;
      repaint(this.strip, (ctx, width, height) => this.paintStrip(ctx, width, height, preview && preview !== destination ? preview : destination, preview !== null && preview !== destination));
    }
    // The plate tells the way of what is confirmed, and of nothing else: a floor looked at from across the hall is not on it.
    const plate = destination ? `${destination}:${cabin ?? ""}` : "idle";
    if (plate !== this.shownPlate) {
      this.shownPlate = plate;
      repaint(this.plate, (ctx, width, height) => this.paintPlate(ctx, width, height, destination, cabin));
    }
    this.answered.visible = cabin !== null;
    if (cabin !== null) {
      this.answered.position.z = lifts.centersZ[cabin] ?? lifts.centersZ[0]!;
      this.answered.updateMatrix();
    }
  }

  /** The button has been pressed: it answers. */
  press(): void {
    this.pressed = 1;
  }

  /** `near` is somebody within reach of the panel; `wanted`, a floor confirmed. */
  update(delta: number, near: boolean, wanted: boolean, calm: boolean): void {
    this.pressed = calm ? 0 : Math.max(0, this.pressed - delta * 2.4);
    const colour = this.button.material.color;
    if (wanted || this.pressed > 0) colour.set(INK.signal).multiplyScalar(1.2 + this.pressed * 1.6);
    else colour.set("#e8d9bf").multiplyScalar(near ? 0.95 : 0.42);
  }

  private paintStrip(ctx: CanvasRenderingContext2D, width: number, height: number, floor: string | null, looking: boolean): void {
    const { fonts, words } = this;
    const stop = floor ? this.stops[floor] : undefined;
    const left = height * 0.3;
    const line = height * 0.66;
    const note = (text: string, colour: string) => {
      ctx.font = label(Math.round(height * 0.17), fonts);
      track(ctx, height * 0.03);
      ctx.fillStyle = colour;
      ctx.textAlign = "right";
      ctx.fillText(text.toUpperCase(), width - left, line - height * 0.04);
      ctx.textAlign = "left";
    };
    if (!stop) {
      ctx.fillStyle = INK.paper;
      ctx.font = heading(Math.round(height * 0.34), fonts);
      track(ctx, 0);
      ctx.fillText(words.idle, left, line);
      note(words.floors, INK.ash);
      return;
    }
    const size = Math.round(height * 0.5);
    ctx.font = heading(size, fonts);
    track(ctx, 0);
    const wide = ctx.measureText(stop.mark).width;
    if (looking) {
      // Looked at: both half lit, and the word beside them says so. Decided on, both come up whole.
      ctx.fillStyle = "rgb(255 79 0 / 0.55)";
      ctx.fillText(stop.mark, left, line + height * 0.03);
    } else {
      ctx.fillStyle = INK.signal;
      ctx.fillText(stop.mark, left, line + height * 0.03);
    }
    ctx.fillStyle = looking ? INK.ash : INK.paper;
    fit(ctx, stop.name, width * 0.52, Math.round(height * 0.42), 20, (at) => body(at, fonts, 500));
    ctx.fillText(stop.name, left + wide + height * 0.24, line);
    note(looking ? words.preview : words.destination, looking ? INK.ash : INK.signal);
  }

  private paintPlate(ctx: CanvasRenderingContext2D, width: number, height: number, floor: string | null, cabin: number | null): void {
    const { fonts, words } = this;
    const stop = floor ? this.stops[floor] : undefined;
    const left = width * 0.1;
    if (!stop) {
      ctx.fillStyle = INK.ash;
      fit(ctx, words.choose, width * 0.8, Math.round(height * 0.17), 16, (at) => body(at, fonts, 500));
      ctx.fillText(words.choose, left, height * 0.56);
      ctx.fillStyle = INK.signal;
      ctx.fillRect(left, height * 0.7, width * 0.12, 3);
      return;
    }
    ctx.fillStyle = INK.signal;
    ctx.font = heading(Math.round(height * 0.34), fonts);
    track(ctx, 0);
    ctx.fillText(stop.mark, left, height * 0.4);
    ctx.fillStyle = INK.paper;
    fit(ctx, stop.name, width * 0.82, Math.round(height * 0.2), 16, (at) => body(at, fonts, 500));
    ctx.fillText(stop.name, left, height * 0.64);
    if (cabin === null) return;
    // The cabin that answered: an arrow to its side, and which it is.
    const side = lifts.centersZ[cabin]! > CALL.z ? 1 : -1;
    const y = height * 0.83;
    const from = left;
    const long = width * 0.1;
    ctx.strokeStyle = INK.signal;
    ctx.lineWidth = Math.max(3, height * 0.012);
    ctx.beginPath();
    ctx.moveTo(from, y);
    ctx.lineTo(from + long, y);
    const tip = side > 0 ? from + long : from;
    ctx.moveTo(tip - side * long * 0.32, y - long * 0.26);
    ctx.lineTo(tip, y);
    ctx.lineTo(tip - side * long * 0.32, y + long * 0.26);
    ctx.stroke();
    ctx.fillStyle = INK.ash;
    const text = words.cabins[side > 0 ? 1 : 0];
    fit(ctx, text, width * 0.7, Math.round(height * 0.14), 12, (at) => body(at, fonts, 500));
    ctx.fillText(text, from + long * 1.4, y + height * 0.045);
  }

  private paintWord(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const text = this.words.lifts.toUpperCase();
    const at = (size: number) => `600 ${size}px ${this.fonts.display}`;
    // Set wide: as letters of metal are, one by one along the stone.
    let size = Math.round(height * 0.74);
    for (; size > 20; size -= 2) {
      ctx.font = at(size);
      track(ctx, size * 0.34);
      if (ctx.measureText(text).width <= width * 0.98) break;
    }
    ctx.fillStyle = "#e9dcc4";
    ctx.textAlign = "center";
    ctx.fillText(text, width / 2 + size * 0.17, height * 0.76);
    ctx.textAlign = "left";
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      if (mesh.material !== this.pale && mesh.material !== this.graphite) (mesh.material as MeshBasicMaterial).dispose();
    }
    this.pale.dispose();
    this.graphite.dispose();
    for (const mesh of [this.button, this.answered]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const board of this.boards) {
      board.material.map?.dispose();
      board.material.dispose();
      board.geometry.dispose();
    }
    this.root.clear();
  }
}

/** The sides of the monogram's strokes, from the stone to the light on their front (the building has that: a hand proud of the panel). */
function monogramSides(): BufferGeometry {
  const depth = 0.044;
  const z = reception.backZ + lobbyMark.proud + 0.003 + depth / 2;
  const half = lobbyMark.stroke / 2;
  const parts = LOBBY_MONOGRAM.slice(1).map(([x, y], index) => {
    const [px, py] = LOBBY_MONOGRAM[index]!;
    const long = Math.hypot(x - px, y - py);
    return new BoxGeometry(long, half * 2 - 0.004, depth).rotateZ(Math.atan2(y - py, x - px)).translate((x + px) / 2, (y + py) / 2, z);
  });
  // Where two strokes meet, a round of the same: no gap in the sides.
  for (const [x, y] of LOBBY_MONOGRAM.slice(1, -1)) parts.push(new CylinderGeometry(half - 0.004, half - 0.004, depth, 14).rotateX(Math.PI / 2).translate(x, y, z) as unknown as BoxGeometry);
  return joined(parts);
}

/** What the letters do to the stone behind them: a short shadow under them, and a little of their colour round them. */
function paintHalo(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const wide = lobbyMark.width + 1.8;
  const px = width / wide;
  const away = width * 2;
  const trace = () => {
    ctx.beginPath();
    LOBBY_MONOGRAM.forEach(([x, y], index) => {
      const at = [width / 2 + x * px - away, height / 2 - (y - lobbyMark.centerY) * px] as const;
      if (index === 0) ctx.moveTo(...at);
      else ctx.lineTo(...at);
    });
  };
  ctx.lineWidth = lobbyMark.stroke * px;
  ctx.lineJoin = "miter";
  // Drawn off the canvas: only what it throws falls on it.
  ctx.strokeStyle = "#000";
  for (const [colour, blur, dx, dy] of [["rgb(255 79 0 / 0.5)", 44, 0, 0], ["rgb(255 96 20 / 0.42)", 16, 0, 0], ["rgb(0 0 0 / 0.85)", 7, 6, 8]] as const) {
    ctx.shadowColor = colour;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = away + dx;
    ctx.shadowOffsetY = dy;
    trace();
    ctx.stroke();
  }
  ctx.shadowColor = "transparent";
}
