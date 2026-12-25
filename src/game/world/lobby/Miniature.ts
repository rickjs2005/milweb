import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  ShapeUtils,
  SRGBColorSpace,
  Vector2,
  type Texture,
  type Vector3,
} from "three";
import { HQ, STAIRS_BOTTOM_Z } from "@/game/world/layout";
import { ARCH_LEFT, ARCH_OPENING, ARCH_RIGHT, DEPTH, LOBBY_MONOGRAM, MONOGRAM, SLAB, WING, WING_GLASS, type Point2 } from "@/game/world/layout/massing";
import type { FloorId } from "@/game/world/places";
import { heading, type Fonts } from "@/game/world/text";
import { Cutaway, type CutawayState } from "./cutaway/Cutaway";
import { MODEL } from "./plan";

/**
 * The building, small enough to walk round (23 Dec 2026, Rick's brief "Recepção 01"): the thing on the pedestal
 * in the lobby is the thing one has just come in by, and is meant to be known for it in a moment. It is made from
 * the building's own numbers (layout/massing.ts, hq-layout.json): the two slabs of the arch, the wing with its
 * fins and its storeys, the dark slab with the monogram, the terrace, its six steps and the wall with the name.
 *
 * It is a model of it and not a copy: its solids, and one picture. The picture is what is lit in it at night, painted
 * once, in elevation, twice over: what is behind the glass (the rooms, the lobby), and what is on the masses in front of
 * it (the lines of light, the letters). Each face shows the one that is its own. No lamp of its own, no glass that is
 * seen through. Where the device is small it is drawn without its thin things (`plain`).
 *
 * Since 24 Dec 2026 it opens ("Fachada e térreo", part 05): the front of its arch goes down into the pedestal, and the
 * building is seen in section, a tray for each floor (cutaway/). Shut, it is what it was.
 */

/** Its solids' colours, as the eye takes the building's at night: pale stone, dark stone, metal. */
const STONE = new Color("#56504a");
const DARK = new Color("#1e1c1b");
const STEEL = new Color("#2c2c2f");
const GROUND = new Color("#2a2725");
const METAL = new Color("#6d5c43");
const BAR = new Color("#0f0e0e");

/** The picture of the elevation: how much of the building it shows (metres), and at what size (pixels): one elevation over the other. */
const PICTURE = { x0: -27, x1: 27, y1: 28.8, width: 1024, height: 546 } as const;
/** Where a point of the elevation is in the picture: in its lower half what is behind the glass, in the upper what is on the masses. */
const uvOf = (x: number, y: number, masses = true): [number, number] => [(x - PICTURE.x0) / (PICTURE.x1 - PICTURE.x0), (y / PICTURE.y1) * 0.5 + (masses ? 0.5 : 0)];
/** Two places of the picture with nothing of the building in them, for what faces another way: one of light, and one of none. */
const LIGHT = uvOf(-25.6, 27.4);
const NIGHT = uvOf(-20, 27.4);
/** ... and one a good deal dimmer than the light, for the stone that a line of light washes. */
const WASHED = uvOf(-23, 27.4);

type Uv = "masses" | "glass" | "light" | "washed" | "night";

/** Solids in the building's own metres, gathered into one mesh. */
class Solids {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly color: number[] = [];
  readonly uv: number[] = [];

  private vertex(x: number, y: number, z: number, n: readonly [number, number, number], color: Color, uv: Uv): void {
    this.position.push(x, y, z);
    this.normal.push(...n);
    this.color.push(color.r, color.g, color.b);
    this.uv.push(...(uv === "masses" || uv === "glass" ? uvOf(x, y, uv === "masses") : uv === "light" ? LIGHT : uv === "washed" ? WASHED : NIGHT));
  }

  /** A face given by its corners, counter-clockwise as seen from outside. */
  face(corners: readonly (readonly [number, number, number])[], color: Color, uv: Uv = "night"): void {
    const [a, b, c] = corners as readonly [(typeof corners)[0], (typeof corners)[0], (typeof corners)[0]];
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as [number, number, number];
    const long = Math.hypot(...n) || 1;
    const unit = [n[0] / long, n[1] / long, n[2] / long] as const;
    for (let index = 1; index + 1 < corners.length; index += 1) {
      for (const corner of [corners[0]!, corners[index]!, corners[index + 1]!]) this.vertex(corner[0], corner[1], corner[2], unit, color, uv);
    }
  }

  /** A box; what faces the plaza shows the picture when `front` says so. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: Color, front: Uv = "night", top: Uv = "night", side: Uv = "night"): void {
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], color, front);
    this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], color, side);
    this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], color, side);
    this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], color, top);
    this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], color);
  }

  /**
   * An outline (counter-clockwise from the plaza) given a depth. `edges` says what its sides show, by the edge they are on;
   * a front or a side that is null is not there: something else closes it.
   */
  prism(outline: readonly Point2[], z0: number, z1: number, color: Color, front: Uv | null = "night", edges: Readonly<Record<number, Uv | null>> = {}, back = false): void {
    const flat = outline.map(([x, y]) => new Vector2(x, y));
    for (const [a, b, c] of ShapeUtils.triangulateShape(flat, []) as [number, number, number][]) {
      const at = (index: number, z: number) => [outline[index]![0], outline[index]![1], z] as const;
      if (front) this.face([at(a, z1), at(b, z1), at(c, z1)], color, front);
      if (back) this.face([at(c, z0), at(b, z0), at(a, z0)], color);
    }
    outline.forEach(([x, y], index) => {
      const [nx, ny] = outline[(index + 1) % outline.length]!;
      const side = edges[index];
      if (side !== null) this.face([[x, y, z1], [x, y, z0], [nx, ny, z0], [nx, ny, z1]], color, side ?? "night");
    });
  }

  geometry(): BufferGeometry {
    const made = new BufferGeometry();
    made.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    made.setAttribute("normal", new Float32BufferAttribute(this.normal, 3));
    made.setAttribute("color", new Float32BufferAttribute(this.color, 3));
    made.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
    return made;
  }
}

/** Where a level line meets an edge of an outline. */
const across = (a: Point2, b: Point2, y: number): number => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
const along = (a: Point2, b: Point2, x: number): number => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);

/**
 * What of it is asked for: all of it, closed, as one; or, for the miniature that opens (cutaway/), what stays where it
 * is when the front of the arch goes down, hollow behind it, and that front by itself. Closed, the two are the first.
 */
export type MiniaturePart = "whole" | "shell" | "shutter";

/** The solids of the miniature, in the building's metres. */
export function miniatureGeometry(plain = false, part: MiniaturePart = "whole"): BufferGeometry {
  const { podium, stairs, cheek, signWall, wing, arch, portal, reception, doors } = HQ;
  const H = podium.height;
  const back = MODEL.cut;
  const opens = part !== "whole";
  const solids = new Solids();
  // Everything that closes the arch from one of its slabs to the other goes down with it.
  const shutter = opens ? new Solids() : solids;

  // The ground it stands on: a plate of dark stone with an edge of metal, and the terrace.
  solids.box(-28.4, 28.4, -1.1, 0, back - 1.2, MODEL.apron, GROUND);
  solids.box(-28.9, 28.9, -MODEL.plate, -1.1, back - 1.7, MODEL.apron + 0.5, METAL);
  solids.box(-podium.halfWidth, podium.halfWidth, 0, H, back, podium.frontZ, GROUND);

  // The steps, a line of light under the nose of each.
  for (let step = 0; step < stairs.risers; step += 1) {
    const z = podium.frontZ + stairs.tread * step;
    const top = H - stairs.rise * step;
    if (step > 0) solids.box(-stairs.halfWidth, stairs.halfWidth, 0, top, z - stairs.tread - 0.02, z, GROUND);
    solids.box(-stairs.halfWidth + 0.15, stairs.halfWidth - 0.15, top - 0.085, top - 0.02, z, z + 0.05, GROUND, "washed");
  }
  for (const side of [-1, 1]) {
    const [x0, x1] = side < 0 ? [-stairs.halfWidth - cheek.width, -stairs.halfWidth] : [stairs.halfWidth, stairs.halfWidth + cheek.width];
    solids.box(x0, x1, 0, cheek.height, cheek.backZ, cheek.frontZ, DARK);
  }

  // The wall with the name.
  solids.box(signWall.west, signWall.east, H, signWall.top, signWall.backZ, podium.frontZ + 0.02, DARK, "masses");

  // The arch: two slabs leaning on each other, lit in the reveal.
  solids.prism(ARCH_LEFT, 0, DEPTH.archFront, STONE, "masses", { 1: "washed" });
  solids.prism(ARCH_RIGHT, 0, DEPTH.archFront, STONE, "masses", { 3: "washed" });
  // What there is behind them, closed.
  const outer: readonly Point2[] = [ARCH_LEFT[0]!, ARCH_RIGHT[1]!, ARCH_LEFT[3]!];
  solids.prism(outer, back, -0.2, DARK, opens ? null : "night", {}, true);
  // Hollow, there is only what is right behind the two slabs.
  if (opens) for (const slab of [ARCH_LEFT, ARCH_RIGHT]) solids.face(slab.map(([x, y]) => [x, y, -0.2] as const), DARK);

  // Between them the lobby's glass, and the gable over it: the picture, a little way in.
  const [leftIn, rightIn, apexIn] = ARCH_OPENING as readonly [Point2, Point2, Point2];
  const glass = -0.16;
  const inner = portal.halfWidth + 0.18;
  const over = portal.top + 0.18;
  shutter.prism([leftIn, [-inner, H], [-inner, along(leftIn, apexIn, -inner)]], glass - 0.02, glass, DARK, "glass");
  shutter.prism([[inner, H], rightIn, [inner, along(rightIn, apexIn, inner)]], glass - 0.02, glass, DARK, "glass");
  shutter.prism([[-inner, over], [inner, over], [inner, along(rightIn, apexIn, inner)], apexIn, [-inner, along(leftIn, apexIn, -inner)]], glass - 0.02, glass, DARK, "glass");
  // The porch: a box of metal in the glass, the doors at its far end.
  shutter.box(-inner, -portal.halfWidth, H, over, glass, 0.05, STEEL, "night", "night", "washed");
  shutter.box(portal.halfWidth, inner, H, over, glass, 0.05, STEEL, "night", "night", "washed");
  shutter.box(-inner, inner, portal.top, over, glass, 0.05, STEEL);
  shutter.face([[-portal.halfWidth, H, -0.12], [portal.halfWidth, H, -0.12], [portal.halfWidth, portal.top, -0.12], [-portal.halfWidth, portal.top, -0.12]], DARK, "glass");

  // The wing: its glass, and the dark roof that climbs over it.
  const [wingWest, wingEast, eastTop, wingApex, westTip] = WING as readonly [Point2, Point2, Point2, Point2, Point2];
  const under: Point2 = [wing.apexX, wing.apexY - wing.roof];
  if (opens) {
    // It goes on behind the arch, as far as the lobby's glass and a little before it: that much of it goes down too.
    const [west, , eastHigh, high] = WING_GLASS as readonly [Point2, Point2, Point2, Point2];
    const behind: Point2 = [wing.east, along(leftIn, apexIn, wing.east)];
    solids.prism([west, leftIn, behind, eastHigh, high], back, -0.05, DARK, "glass", { 1: null }, true);
    shutter.prism([leftIn, [wing.east, H], behind], glass, -0.05, DARK, "glass");
  } else solids.prism(WING_GLASS, back, -0.05, DARK, "glass", {}, true);
  solids.prism([wingWest, under, wingApex, westTip], back, DEPTH.wingFront, DARK, "masses", { 0: "washed" }, true);
  solids.prism([under, [wingEast[0], eastTop[1] - wing.roof], eastTop, wingApex], back, DEPTH.wingFront, DARK, "masses", {}, true);

  // The slab, the tallest thing, with the monogram.
  solids.prism(SLAB, back, DEPTH.slabFront, STEEL, "masses", {}, true);

  if (!plain) {
    // The wing's fins, and the posts of the lobby's glass: what makes them glass.
    const { finSpacing, finWidth, west, apexX } = wing;
    for (let x = west + finSpacing; x < apexX - 0.9; x += finSpacing) {
      const bottom = x < arch.left.outerX ? H : along(ARCH_LEFT[0]!, ARCH_LEFT[3]!, x);
      const top = along(wingWest, under, x);
      if (top - bottom > 1.2) solids.box(x - finWidth / 2, x + finWidth / 2, bottom, top, 0, DEPTH.wingFront - 0.18, DARK);
    }
    for (let x = -reception.halfWidth + 1.8; x < reception.halfWidth - 0.9; x += 1.8) {
      const top = Math.min(reception.ceiling, x < apexIn[0] ? along(leftIn, apexIn, x) : along(rightIn, apexIn, x));
      const bottom = Math.abs(x) < inner + 0.05 ? over : H;
      if (top - bottom > 0.9) shutter.box(x - 0.055, x + 0.055, bottom, top, glass, glass + 0.14, BAR);
    }
    shutter.box(across(leftIn, apexIn, over) + 0.2, across(rightIn, apexIn, over) - 0.2, over - 0.05, over + 0.05, glass, glass + 0.15, BAR);
    // The two leaves of the door, and the posts either side of them.
    for (const x of [0, doors.leafWidth, -doors.leafWidth, (portal.halfWidth + doors.leafWidth) / 2, -(portal.halfWidth + doors.leafWidth) / 2]) shutter.box(x - 0.05, x + 0.05, H, portal.top, -0.12, 0, BAR);
    // The line along the slab's top, and the two in the plaza that lead to the steps.
    for (const side of [-1, 1]) solids.box(side * 4.5 - 0.05, side * 4.5 + 0.05, 0, 0.03, STAIRS_BOTTOM_Z + 0.6, MODEL.apron - 0.5, GROUND, "night", "washed");
  }
  return (part === "shutter" ? shutter : solids).geometry();
}

/** The building at night in elevation, as light: what the miniature shows where it faces the plaza. */
function paintElevation(ctx: CanvasRenderingContext2D, fonts: Fonts): void {
  const { podium, reception, wing, sign, signWall, monogram, lobbyMark, portal, doors } = HQ;
  const { width, height, x0, x1, y1 } = PICTURE;
  const px = width / (x1 - x0);
  const X = (x: number) => (x - x0) * px;
  // The canvas runs down: the masses are its upper half, what is behind the glass its lower one.
  let foot = height * 2;
  const Y = (y: number) => foot - (y / y1) * height;
  const H = podium.height;
  const trace = (points: readonly Point2[], close = true) => {
    ctx.beginPath();
    points.forEach(([x, y], index) => (index === 0 ? ctx.moveTo(X(x), Y(y)) : ctx.lineTo(X(x), Y(y))));
    if (close) ctx.closePath();
  };
  const within = (outline: readonly Point2[], paint: () => void) => {
    ctx.save();
    trace(outline);
    ctx.clip();
    paint();
    ctx.restore();
  };
  const fill = (style: string | CanvasGradient, a: number, b: number, c: number, d: number) => {
    ctx.fillStyle = style;
    ctx.fillRect(X(a), Y(d), (b - a) * px, Y(c) - Y(d));
  };
  const line = (points: readonly Point2[], metres: number, style: string) => {
    trace(points, false);
    ctx.strokeStyle = style;
    ctx.lineWidth = metres * px;
    ctx.lineJoin = "miter";
    ctx.stroke();
  };

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height * 2);

  // The wing: storeys of rooms, most of them lit, each brightest under its ceiling.
  within(WING_GLASS, () => {
    fill("#12100d", x0, wing.east + 1, 0, y1);
    let seed = 7;
    const random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let floor = 0; floor < 6; floor += 1) {
      const [low, high] = [H + floor * wing.storey, H + (floor + 1) * wing.storey];
      for (let x = wing.west; x < wing.east; x += wing.finSpacing * 2) {
        const lit = random();
        if (lit < 0.2) continue;
        const room = ctx.createLinearGradient(0, Y(high), 0, Y(low));
        const strength = 0.45 + 0.55 * lit;
        room.addColorStop(0, `rgb(${255 * strength} ${226 * strength} ${184 * strength})`);
        room.addColorStop(0.35, `rgb(${196 * strength} ${166 * strength} ${126 * strength})`);
        room.addColorStop(1, `rgb(${98 * strength} ${79 * strength} ${57 * strength})`);
        fill(room, x + 0.12, x + wing.finSpacing * 2 - 0.12, low + 0.25, high - 0.55);
      }
      fill("#080706", wing.west, wing.east, high - 0.5, high + 0.25);
      fill("#f4dcb4", wing.west, wing.east, high - 0.66, high - 0.52);
    }
  });

  // The lobby: a tall pale room, lit from its ceiling; the dark panel with the monogram; the desk.
  within(ARCH_OPENING, () => {
    const room = ctx.createLinearGradient(0, Y(reception.ceiling), 0, Y(H));
    room.addColorStop(0, "#ffedca");
    room.addColorStop(0.2, "#e6c391");
    room.addColorStop(0.62, "#ab8a60");
    room.addColorStop(1, "#6d563b");
    fill(room, -reception.halfWidth, reception.halfWidth, H, reception.ceiling);
    fill("#1a1613", -lobbyMark.halfWidth * 0.86, lobbyMark.halfWidth * 0.86, H, lobbyMark.top);
    fill("#ffe9c2", -lobbyMark.halfWidth * 0.84, lobbyMark.halfWidth * 0.84, lobbyMark.top, lobbyMark.top + 0.28);
    // The two dark masses at the sides: the memorial, and the band of the lifts.
    fill("#221c17", -reception.halfWidth, -reception.halfWidth + 1.9, H, reception.liftCladTop);
    fill("#221c17", reception.halfWidth - 1.9, reception.halfWidth, H, reception.liftCladTop);
    // The gable's stone, washed from below.
    const gable = ctx.createLinearGradient(0, Y(18), 0, Y(reception.ceiling));
    gable.addColorStop(0, "#8f7149");
    gable.addColorStop(1, "#54422d");
    fill(gable, -reception.halfWidth, reception.halfWidth, reception.ceiling + 0.12, 18.2);
    fill("#0b0a09", -reception.halfWidth, reception.halfWidth, reception.ceiling - 0.06, reception.ceiling + 0.12);
  });
  // In at the porch: the glass of the doors, the panel behind them, and a line of light over all of it.
  fill("#2c241b", -portal.halfWidth, portal.halfWidth, H, portal.top);
  const porch = ctx.createLinearGradient(0, Y(portal.top), 0, Y(H));
  porch.addColorStop(0, "#c79f6b");
  porch.addColorStop(0.3, "#5b4730");
  porch.addColorStop(1, "#3c3022");
  fill(porch, -portal.halfWidth, portal.halfWidth, H, portal.top);
  fill("#14110f", -doors.leafWidth, doors.leafWidth, H, portal.top - 0.12);
  fill("#ffe6bb", -portal.halfWidth, portal.halfWidth, portal.top - 0.12, portal.top);
  line(LOBBY_MONOGRAM.map(([x, y]) => [x * 0.62, H + 2.4 + (y - lobbyMark.centerY) * 0.62] as const), 0.13, "#f04400");

  // The masses. The lines of light: along the arch's inner edges, under the wing's roof, along the slab's top.
  foot = height;
  const [leftIn, rightIn, apexIn] = ARCH_OPENING as readonly [Point2, Point2, Point2];
  line([[leftIn[0] - 0.12, leftIn[1]], [apexIn[0], apexIn[1] + 0.16], [rightIn[0] + 0.12, rightIn[1]]], 0.24, "#ffe3b4");
  line([WING[0]!, [wing.apexX, wing.apexY - wing.roof]], 0.2, "#ffe3b4");
  const slabTop = (x: number) => along(SLAB[4]!, SLAB[3]!, x) - 0.42;
  line([[7.6, slabTop(7.6)], [25.2, slabTop(25.2)]], 0.14, "#ffe3b4");
  // The foot of the slab and of the arch, washed from the terrace.
  for (const [a, b] of [[17.4, 26.2], [-18.4, -12.8]] as const) {
    const wash = ctx.createLinearGradient(0, Y(H + 5), 0, Y(H));
    wash.addColorStop(0, "rgb(0 0 0 / 0)");
    wash.addColorStop(1, "rgb(168 130 84 / 0.55)");
    fill(wash, a, b, H, H + 5);
  }

  // The letters: the monogram on the slab, and the name on its wall, which stands before the foot of the arch and shows nothing of it.
  fill("#000", signWall.west, signWall.east, H, signWall.top);
  line(MONOGRAM, monogram.stroke * 1.25, "#f03c00");
  ctx.fillStyle = "#ffe9c8";
  ctx.font = heading(Math.round(sign.capHeight * 1.42 * (height / y1)), fonts);
  ctx.textBaseline = "alphabetic";
  ctx.fillText(sign.text, X(sign.left), Y(sign.centerY - sign.capHeight / 2), 8.6 * px);

  // The places for what faces another way (see LIGHT, WASHED, NIGHT).
  fill("#ffe6bb", -26.6, -24.6, 26.4, 28.4);
  fill("#8d6d46", -24, -22, 26.4, 28.4);
}

function elevation(fonts: Fonts): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = PICTURE.width;
  canvas.height = PICTURE.height * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser gave no 2D canvas to paint the miniature on.");
  paintElevation(ctx, fonts);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  return texture;
}

export class Miniature {
  readonly root = new Group();
  private readonly material: MeshStandardMaterial;
  private readonly picture: CanvasTexture;
  private readonly shell: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly cutaway: Cutaway;

  constructor(fonts: Fonts, plain: boolean) {
    this.root.name = "Lobby:miniature";
    this.picture = elevation(fonts);
    this.material = new MeshStandardMaterial({
      name: "miniature",
      vertexColors: true,
      roughness: 0.52,
      metalness: 0.12,
      emissive: 0xffffff,
      emissiveMap: this.picture,
      emissiveIntensity: 1.45,
      dithering: true,
    });
    this.shell = new Mesh(miniatureGeometry(plain, "shell"), this.material);
    this.shell.name = "Lobby:building";
    this.shell.matrixAutoUpdate = false;
    this.cutaway = new Cutaway(miniatureGeometry(plain, "shutter"), this.material, fonts, plain);
    // The building's x runs to its right as one faces it: into the room's -z. Its front looks at the room.
    const model = new Group();
    model.name = "Lobby:model";
    model.position.set(MODEL.origin.x, MODEL.ground, MODEL.origin.z);
    model.rotation.y = Math.PI / 2;
    model.scale.setScalar(MODEL.unit);
    model.updateMatrix();
    model.matrixAutoUpdate = false;
    model.add(this.shell, ...this.cutaway.inModel);
    this.root.add(model, ...this.cutaway.inRoom);
  }

  /** What its metal and stone reflect: the lobby round it. */
  reflect(lobby: Texture | null): void {
    if (this.material.envMap !== lobby) {
      this.material.envMap = lobby;
      this.material.envMapIntensity = 0.7;
      this.material.needsUpdate = true;
    }
  }

  /** One frame: what is asked of it (cutaway/mechanism.ts). Shut, with nothing on its way and nothing new asked, it does nothing. */
  update(delta: number, state: CutawayState): void {
    this.cutaway.update(delta, state);
  }

  /** How open it is: 0 shut, 1 open, eased. */
  get openness(): number {
    return this.cutaway.openness;
  }

  /** The corners of a tray in the room, as it is now: the four of its open side first (Cutaway.ts). */
  corners(floor: FloorId, into: Vector3[]): Vector3[] {
    return this.cutaway.corners(floor, into);
  }

  /** "openness:tray that is forward:how far:destination", for tests and tools. */
  get report(): string {
    return this.cutaway.report;
  }

  get triangles(): number {
    return this.shell.geometry.getAttribute("position").count / 3 + this.cutaway.triangles;
  }

  dispose(): void {
    this.shell.geometry.dispose();
    this.cutaway.dispose();
    this.material.dispose();
    this.picture.dispose();
    this.root.clear();
  }
}
