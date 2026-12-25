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
import { CALL, KEYS, MODEL, sideOf } from "./plan";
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
  /** ... and once a cabin has answered: which to wait for, and which to step into, for somebody facing the two doors (the one on the left, the one on the right). */
  readonly wait: readonly [string, string];
  readonly enter: readonly [string, string];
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

/** How much larger than the strip the wedge it lies on is, all round (metres); and its sloping face, in section, from its low edge to its high one. */
const MARGIN = 0.018;
export const WEDGE_FACE = { x1: STRIP.front + MARGIN, low: STRIP.low, x0: STRIP.back - MARGIN, high: STRIP.high + MARGIN * 0.6 } as const;

/** Three-cornered in section: low at the front, high at the back. */
function wedge(): BufferGeometry {
  const { z0, z1 } = STRIP;
  const { x1, x0, low, high: top } = WEDGE_FACE;
  const [a, b] = [z0 - MARGIN, z1 + MARGIN];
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

/**
 * Lays a flat thing on the strip's slope: its own x along it, its y up the slope. On the face of the wedge itself, and not on
 * the strip's own plane: that one is under the wedge's lower half, by up to nine millimetres, and what was written there showed
 * only by how it was drawn; on a large screen its last line went out.
 */
function onTheStrip(thing: Object3D, lift = 0.0015): void {
  const { z0, z1 } = STRIP;
  const { x1, x0, low, high } = WEDGE_FACE;
  const right = new Vector3(0, 0, -1);
  const up = new Vector3(x0 - x1, high - low, 0).normalize();
  const out = new Vector3(up.y, -up.x, 0);
  const middle = new Vector3((x1 + x0) / 2, (low + high) / 2, (z0 + z1) / 2).addScaledVector(out, lift);
  thing.matrix.copy(new Matrix4().makeBasis(right, up, out).setPosition(middle));
  thing.matrix.decompose(thing.position, thing.quaternion, thing.scale);
}

/* ------------------------------------------------------------------ the lifts */

/** Where the plate with the destination hangs, and the panel with the button, on the stone between the two doors. */
export const PLATE = { width: 1.2, height: 0.8, centre: 1.66, thick: 0.022 } as const;
const PANEL = { width: 0.15, height: 0.34, thick: 0.02, ring: 0.036 } as const;
/** The frames of the doors: how wide they are, and how far they stand off the stone. */
const FRAME = { width: 0.085, proud: 0.035 } as const;
/** The line of light over each door, as the building has it (tools/world/build_exterior.py): where the one of the colour of the house goes over it. */
const OVER_DOOR = { low: 0.17, high: 0.23 } as const;
/** What says that a lift has answered: an arrow up over its door, and a thread of light round the opening, over the frame's own line of metal. */
const ARROW = { over: 0.92, half: 0.17, rise: 0.15, thick: 0.036 } as const;
const THREAD = 0.024;
/** The word over the lifts. */
const WORD = { width: 4.6, height: 0.42, centre: 4.05 } as const;

/**
 * On the pale stone at the back of the hall, right of the desk: where the lifts are, for whoever has just come in. They stand
 * in the side wall, behind the right edge of the first picture of the room (24 Dec 2026, Rick's brief, 03).
 */
const POINTER = { x: 7.55, width: 2.5, height: 0.34, centre: 2.32 } as const;

const STRIP_PIXELS = 620;
const PLATE_PIXELS = 520;

export class Fittings {
  readonly root = new Group();
  private readonly pale: MeshStandardMaterial;
  private readonly graphite: MeshStandardMaterial;
  private readonly meshes: Mesh<BufferGeometry>[] = [];
  private readonly strip: CanvasTexture;
  private readonly plate: CanvasTexture;
  private readonly button: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly answered: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly arrow: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly boards: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  private shownStrip = "";
  private narrow = false;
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
        wedge(),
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
    // Round the door of the cabin that is there, and over it; and the arrow, which is up from the moment it is called.
    const half = lifts.doorWidth / 2;
    this.answered = new Mesh(
      joined([
        block(-0.008, 0, OVER_DOOR.low, OVER_DOOR.high, -half, half),
        ...[-1, 1].map((side) => block(-FRAME.proud - 0.004, -FRAME.proud + 0.004, -lifts.doorHeight, THREAD, side * (half - 0.004), side * (half - 0.004 + THREAD))),
        block(-FRAME.proud - 0.004, -FRAME.proud + 0.004, 0, THREAD, -half, half),
      ]),
      new MeshBasicMaterial({ toneMapped: false }),
    );
    this.answered.name = "Lobby:answered";
    this.arrow = new Mesh(chevron(), new MeshBasicMaterial({ toneMapped: false }));
    this.arrow.name = "Lobby:arrow";
    for (const sign of [this.answered, this.arrow]) {
      sign.position.set(face - 0.008, H + lifts.doorHeight + (sign === this.arrow ? ARROW.over : 0), 0);
      sign.visible = false;
    }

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
    const pointer = wallText(paintedTexture(px(POINTER.width, 260), px(POINTER.height, 260), (ctx, width, height) => this.paintPointer(ctx, width, height)), POINTER.width, POINTER.height);
    pointer.name = "Lobby:lifts:way";
    pointer.position.set(POINTER.x, H + POINTER.centre, reception.backZ + 0.012);
    this.boards.push(halo, strip, plate, word, pointer);

    this.root.add(this.button, this.answered, this.arrow, ...this.boards);
    for (const still of [this.button, ...this.boards]) {
      still.updateMatrix();
      still.matrixAutoUpdate = false;
    }
    this.show({ destination: null, preview: null, cabin: null, ready: false });
  }

  private add(name: string, material: MeshStandardMaterial | MeshBasicMaterial, geometry: BufferGeometry): void {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    this.meshes.push(mesh);
    this.root.add(mesh);
  }

  /** The two metals of the room, for what else is made of them (Furnishings.ts): lent, and given back by whoever puts them away. */
  get metals(): { readonly pale: MeshStandardMaterial; readonly graphite: MeshStandardMaterial } {
    return { pale: this.pale, graphite: this.graphite };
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
  show({ destination, preview, cabin, ready, narrow = false }: { readonly destination: string | null; readonly preview: string | null; /** The lift that was called, and whether it is there. */ readonly cabin: number | null; readonly ready: boolean; /** On a phone held upright. */ readonly narrow?: boolean }): void {
    const strip = preview && preview !== destination ? `preview:${preview}` : destination ? `destination:${destination}` : "idle";
    if (strip !== this.shownStrip || narrow !== this.narrow) {
      this.shownStrip = strip;
      this.narrow = narrow;
      repaint(this.strip, (ctx, width, height) => this.paintStrip(ctx, width, height, preview && preview !== destination ? preview : destination, preview !== null && preview !== destination));
    }
    // The plate tells the way of what is confirmed, and of nothing else: a floor looked at from across the hall is not on it.
    const plate = destination || cabin !== null ? `${destination ?? ""}:${cabin ?? ""}${ready ? ":in" : ""}` : "idle";
    if (plate === this.shownPlate) return;
    this.shownPlate = plate;
    repaint(this.plate, (ctx, width, height) => this.paintPlate(ctx, width, height, destination, cabin, ready));
    // The colour of the house is what a floor decided on looks like: a lift called with none in mind answers in the lamps' own.
    const light = new Color(destination ? INK.signal : "#f0dfc2");
    this.arrow.visible = cabin !== null;
    this.answered.visible = cabin !== null && ready;
    this.arrow.material.color.copy(light).multiplyScalar(ready ? 1.25 : 0.5);
    this.answered.material.color.copy(light).multiplyScalar(destination ? 1.25 : 1.05);
    if (cabin === null) return;
    for (const sign of [this.arrow, this.answered]) sign.position.z = lifts.centersZ[cabin] ?? lifts.centersZ[0]!;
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
    const { fonts, words, narrow } = this;
    const stop = floor ? this.stops[floor] : undefined;
    const left = narrow ? width * (KEYS.upright / STRIP.length) : height * 0.26;
    const line = height * 0.52;
    // The words have the left of the strip; the rest of it is the five keys' (lobby/cutaway, KEYS).
    const room = width * (KEYS.words / STRIP.length) - left;
    const note = (text: string, colour: string, from: number) => {
      ctx.font = label(Math.round(height * 0.145), fonts);
      track(ctx, height * 0.026);
      ctx.fillStyle = colour;
      ctx.fillText(text.toUpperCase(), from, height * 0.79);
      track(ctx, 0);
    };
    if (!stop) {
      ctx.fillStyle = INK.paper;
      track(ctx, 0);
      fit(ctx, words.idle, room, Math.round(height * 0.34), 20, (at) => heading(at, fonts));
      ctx.fillText(words.idle, left, line);
      note(words.floors, INK.ash, left);
      return;
    }
    // Looked at, the number is as pale as its name; decided on, it is the colour of the house, and the word under them says which.
    // Where there is no room for both, the number is on its key, which is lit.
    ctx.font = heading(Math.round(height * 0.54), fonts);
    track(ctx, 0);
    ctx.fillStyle = looking ? INK.ash : INK.signal;
    if (!narrow) ctx.fillText(stop.mark, left, height * 0.64);
    const from = narrow ? left : left + ctx.measureText(stop.mark).width + height * 0.22;
    ctx.fillStyle = INK.paper;
    fit(ctx, stop.name, room - (from - left), Math.round(height * 0.34), 18, (at) => body(at, fonts, 500));
    ctx.fillText(stop.name, from, line);
    note(looking ? words.preview : words.destination, looking ? INK.ash : INK.signal, from);
  }

  private paintPlate(ctx: CanvasRenderingContext2D, width: number, height: number, floor: string | null, cabin: number | null, ready: boolean): void {
    const { fonts, words } = this;
    const stop = floor ? this.stops[floor] : undefined;
    const left = width * 0.1;
    const colour = stop ? INK.signal : INK.paper;
    track(ctx, 0);
    if (stop) {
      ctx.fillStyle = INK.signal;
      ctx.font = heading(Math.round(height * 0.34), fonts);
      ctx.fillText(stop.mark, left, height * 0.38);
      ctx.fillStyle = INK.paper;
      fit(ctx, stop.name, width * 0.82, Math.round(height * 0.2), 16, (at) => body(at, fonts, 500));
      ctx.fillText(stop.name, left, height * 0.61);
    } else if (cabin === null) {
      ctx.fillStyle = INK.ash;
      fit(ctx, words.choose, width * 0.8, Math.round(height * 0.17), 16, (at) => body(at, fonts, 500));
      ctx.fillText(words.choose, left, height * 0.56);
      ctx.fillStyle = INK.smoke;
      ctx.fillRect(left, height * 0.7, width * 0.12, 3);
    }
    if (cabin === null) return;
    // The lift that has answered: an arrow to its side, and what to do about it. Until it is there, both are paler.
    const side = sideOf(cabin) === "right" ? 1 : -1;
    const long = width * (stop ? 0.13 : 0.24);
    const y = height * (stop ? 0.815 : 0.36);
    const tip = side > 0 ? left + long : left;
    ctx.globalAlpha = ready ? 1 : 0.6;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(3, height * (stop ? 0.018 : 0.03));
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + long, y);
    ctx.moveTo(tip - side * long * 0.36, y - long * 0.3);
    ctx.lineTo(tip, y);
    ctx.lineTo(tip - side * long * 0.36, y + long * 0.3);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = ready ? INK.paper : INK.ash;
    const text = (ready ? words.enter : words.wait)[side > 0 ? 1 : 0];
    if (stop) {
      fit(ctx, text, width * 0.64, Math.round(height * 0.13), 12, (at) => body(at, fonts, 500));
      ctx.fillText(text, left + long * 1.35, y + height * 0.042);
    } else {
      fit(ctx, text, width * 0.8, Math.round(height * 0.17), 14, (at) => body(at, fonts, 500));
      ctx.fillText(text, left, height * 0.72);
    }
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

  /** "Lifts", and an arrow to the right: dark on the pale stone, as the letters over the doors are pale on the dark one. */
  private paintPointer(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const text = this.words.lifts.toUpperCase();
    const size = Math.round(height * 0.5);
    const arrow = height * 1.05;
    ctx.fillStyle = ctx.strokeStyle = INK.ink;
    track(ctx, size * 0.2);
    fit(ctx, text, width - arrow - size * 0.9, size, 16, (at) => `600 ${at}px ${this.fonts.display}`);
    ctx.fillText(text, 2, height * 0.68);
    const from = 2 + ctx.measureText(text).width + size * 0.45;
    const y = height * 0.5;
    const tip = from + arrow;
    ctx.lineWidth = Math.max(3, height * 0.06);
    ctx.beginPath();
    ctx.moveTo(from, y);
    ctx.lineTo(tip, y);
    ctx.moveTo(tip - arrow * 0.26, y - arrow * 0.24);
    ctx.lineTo(tip, y);
    ctx.lineTo(tip - arrow * 0.26, y + arrow * 0.24);
    ctx.stroke();
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      if (mesh.material !== this.pale && mesh.material !== this.graphite) (mesh.material as MeshBasicMaterial).dispose();
    }
    this.pale.dispose();
    this.graphite.dispose();
    for (const mesh of [this.button, this.answered, this.arrow]) {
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

/** An arrow up, as two bars that meet: it faces the hall. */
function chevron(): BufferGeometry {
  const { half, rise, thick } = ARROW;
  const long = Math.hypot(half, rise);
  const tilt = Math.atan2(rise, half);
  return joined([-1, 1].map((side) => new BoxGeometry(0.008, thick, long + thick * 0.6).rotateX(side * tilt).translate(0, 0, (side * half) / 2)));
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
