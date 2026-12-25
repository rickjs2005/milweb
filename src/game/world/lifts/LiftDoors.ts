import { BoxGeometry, CanvasTexture, Group, MathUtils, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture, type Vector3 } from "three";
import { HQ } from "@/game/world/layout";
import { cabinAt, CABINS, floorLevel, type PlaceId } from "@/game/world/places";

/**
 * Brushed steel with a colour of its own: a pure mirror in a dark recess is a black rectangle,
 * and the doors are what the hand looks for.
 */
const LEAF_COLOUR = 0x5a5753;
/**
 * In the lobby they are of a paler metal, with a satin finish (23 Dec 2026): the desk's joint, the bar in the floor and
 * these are one family. On the floors they are as they were.
 */
const SATIN_COLOUR = 0xa8957a;

/** Metal brushed upright: fine lines, and a breadth of light across the middle of each leaf. */
function satin(): CanvasTexture {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [256, 256];
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser gave no 2D canvas to brush the doors on.");
  const across = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [at, value] of [[0, 150], [0.28, 178], [0.5, 232], [0.7, 186], [1, 132]] as const) across.addColorStop(at, `rgb(${value} ${value} ${value})`);
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, 256, 256);
  let state = 11;
  const random = () => (state = (state * 9301 + 49297) % 233280) / 233280;
  for (let x = 0; x < 256; x += 1) {
    const value = random();
    ctx.fillStyle = value > 0.5 ? `rgb(255 255 255 / ${(value - 0.5) * 0.16})` : `rgb(0 0 0 / ${(0.5 - value) * 0.2})`;
    ctx.fillRect(x, 0, 1, 256);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
/** A body this close to a doorway (on the plan) is waited for. */
const OPEN_RADIUS = 3.2;
const CLOSE_RADIUS = 3.9;
/**
 * In the lobby a lift is called (24 Dec 2026, Rick's brief "Fachada e térreo", 04). At the panel between the two doors both
 * were within those three metres: they opened together, before anybody had chosen anything, and no arrow could say
 * which one had answered. There the doors stay shut until one of them answers (`serve`), or until somebody walks right
 * up to it, and that counts as a call too (world/lobby/conduct.ts).
 */
export const LOBBY_SENSOR = { open: 1.6, close: 2.3 } as const;
/** How far to either side of the middle of a doorway a body still stands in it (metres), past the opening's own half. */
const IN_THE_WAY = 0.25;
/** Seconds for the leaves to part or to meet. */
const TRAVEL_TIME = 0.9;
/** The same storey: the floors stand twelve metres apart. */
const SAME_LEVEL = 3;

interface Door {
  readonly centre: number;
  readonly left: Mesh;
  readonly right: Mesh;
  wantsOpen: boolean;
  /** 0 shut, 1 fully apart. */
  openness: number;
}

/**
 * The doors of the lifts. There is one pair of leaves per cabin, not per floor: every stop has
 * its doorways in the same place of the plan, and only the stop the visitor is at can be seen,
 * so the same leaves stand wherever the visitor is.
 *
 * They part for whoever comes near and meet behind whoever leaves, except while the lift is
 * moving: then they stay shut. In the lobby only the one that was called parts, and the other waits.
 */
export class LiftDoors {
  readonly root = new Group();
  private readonly doors: Door[] = [];
  private readonly material: MeshStandardMaterial;
  /** The lobby's own finish of the same leaves; made where there is a page to paint it on. */
  private readonly satin: MeshStandardMaterial | null;
  private readonly geometry: BoxGeometry;
  private locked = false;
  private level = floorLevel("ground");
  private onGround = true;
  /** In the lobby: the cabin that has answered a call, and holds its door. */
  private serving: number | null = null;

  constructor() {
    const { lifts } = HQ;
    this.root.name = "LiftDoors";
    this.material = new MeshStandardMaterial({ name: "lift-door", color: LEAF_COLOUR, metalness: 0.5, roughness: 0.42, dithering: true });
    this.satin = typeof document === "undefined" ? null : new MeshStandardMaterial({ name: "lift-door-lobby", color: SATIN_COLOUR, map: satin(), metalness: 0.72, roughness: 0.4, dithering: true });
    const leafWidth = lifts.doorWidth / 2;
    this.geometry = new BoxGeometry(0.05, lifts.doorHeight, leafWidth);
    this.geometry.translate(0, lifts.doorHeight / 2, 0);
    for (let cabin = 0; cabin < CABINS; cabin += 1) {
      const centre = lifts.centersZ[cabin]!;
      const left = new Mesh(this.geometry, this.material);
      const right = new Mesh(this.geometry, this.material);
      left.name = `LiftLeaf:${cabin}:a`;
      right.name = `LiftLeaf:${cabin}:b`;
      this.root.add(left, right);
      this.doors.push({ centre, left, right, wantsOpen: false, openness: 0 });
    }
    this.finish();
    this.place();
  }

  /** Stands the doors at a stop. */
  moveTo(place: PlaceId): void {
    this.level = floorLevel(place);
    this.onGround = place === "ground";
    this.serving = null;
    this.finish();
    this.place();
  }

  /** The cabin that has answered a call in the lobby: its door is held open until it is let go of (null). */
  serve(cabin: number | null): void {
    this.serving = cabin;
  }

  /**
   * What the leaves reflect while they stand in the lobby: the lobby's own probe. On a floor
   * (or with none) they reflect whatever the scene does, which up there is the room's.
   */
  reflect(lobby: Texture | null): void {
    const environment = this.onGround ? lobby : null;
    if (this.satin && this.satin.envMap !== lobby) {
      this.satin.envMap = lobby;
      this.satin.needsUpdate = true;
    }
    if (this.material.envMap !== environment) this.material.envMap = environment;
  }

  /** The finish of the stop they stand at. */
  private finish(): void {
    const material = this.onGround && this.satin ? this.satin : this.material;
    for (const { left, right } of this.doors) left.material = right.material = material;
  }

  /** Height of the floor the doors stand on. */
  get floor(): number {
    return this.level;
  }

  /** Keeps every door shut (the lift is moving), or hands them back to whoever is near. */
  lock(locked: boolean): void {
    this.locked = locked;
  }

  /** True when no leaf is apart: the cabin can leave. */
  get shut(): boolean {
    return this.doors.every((door) => door.openness <= 0.001);
  }

  /** 0..1: how far apart the leaves of a cabin's door are. */
  opennessOf(cabin: number): number {
    return this.doors[cabin]?.openness ?? 0;
  }

  /** One frame. `body` is whoever the doors serve (the visitor's character), or null. */
  update(delta: number, body: Vector3 | null): void {
    const { lifts } = HQ;
    const here = body !== null && Math.abs(body.y - this.level) < SAME_LEVEL;
    this.doors.forEach((door, cabin) => {
      let near = false;
      if (here && body) {
        const distance = Math.hypot(body.x - lifts.wallX, body.z - door.centre);
        const [open, close] = this.onGround ? [LOBBY_SENSOR.open, LOBBY_SENSOR.close] : [OPEN_RADIUS, CLOSE_RADIUS];
        // Somebody inside the cabin, or standing in its doorway, is always "near" its door, whatever the distance says.
        const within = cabinAt(body.x, body.z) === cabin || (body.x > lifts.wallX - 0.45 && Math.abs(body.z - door.centre) < lifts.doorWidth / 2 + IN_THE_WAY);
        // One at a time: while the other one is held for a call, this one is not kept open for somebody merely near it.
        const other = this.onGround && this.serving !== null && this.serving !== cabin;
        near = within || distance < (door.wantsOpen && !other ? close : open);
      }
      door.wantsOpen = (near || (here && this.onGround && this.serving === cabin)) && !this.locked;
      const target = door.wantsOpen ? 1 : 0;
      const step = delta / TRAVEL_TIME;
      door.openness = MathUtils.clamp(door.openness + Math.sign(target - door.openness) * step, 0, 1);
    });
    this.place();
  }

  private place(): void {
    const { lifts } = HQ;
    const x = lifts.wallX + lifts.wall / 2;
    const quarter = lifts.doorWidth / 4;
    for (const door of this.doors) {
      // Eased, so the leaves start and stop gently however the openness is driven.
      const eased = door.openness * door.openness * (3 - 2 * door.openness);
      const slide = eased * (lifts.doorWidth / 2);
      door.left.position.set(x, this.level, door.centre - quarter - slide);
      door.right.position.set(x, this.level, door.centre + quarter + slide);
    }
  }

  /** Frees the GPU side. The host removes `root` from the scene. */
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.satin?.map?.dispose();
    this.satin?.dispose();
  }
}
