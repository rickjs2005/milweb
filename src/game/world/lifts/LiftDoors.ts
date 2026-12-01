import { BoxGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, type Texture, type Vector3 } from "three";
import { HQ } from "@/game/world/layout";
import { cabinAt, CABINS, floorLevel, type PlaceId } from "@/game/world/places";

/**
 * Brushed steel with a colour of its own: a pure mirror in a dark recess is a black rectangle,
 * and the doors are what the hand looks for.
 */
const LEAF_COLOUR = 0x5a5753;
/** A body this close to a doorway (on the plan) is waited for. */
const OPEN_RADIUS = 3.2;
const CLOSE_RADIUS = 3.9;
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
 * moving: then they stay shut.
 */
export class LiftDoors {
  readonly root = new Group();
  private readonly doors: Door[] = [];
  private readonly material: MeshStandardMaterial;
  private readonly geometry: BoxGeometry;
  private locked = false;
  private level = floorLevel("ground");
  private onGround = true;

  constructor() {
    const { lifts } = HQ;
    this.root.name = "LiftDoors";
    this.material = new MeshStandardMaterial({ name: "lift-door", color: LEAF_COLOUR, metalness: 0.5, roughness: 0.42, dithering: true });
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
    this.place();
  }

  /** Stands the doors at a stop. */
  moveTo(place: PlaceId): void {
    this.level = floorLevel(place);
    this.onGround = place === "ground";
    this.place();
  }

  /**
   * What the leaves reflect while they stand in the lobby: the lobby's own probe. On a floor
   * (or with none) they reflect whatever the scene does, which up there is the room's.
   */
  reflect(lobby: Texture | null): void {
    const environment = this.onGround ? lobby : null;
    if (this.material.envMap !== environment) this.material.envMap = environment;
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
        // Somebody inside the cabin is always "near" its door, whatever the distance says.
        near = cabinAt(body.x, body.z) === cabin || distance < (door.wantsOpen ? CLOSE_RADIUS : OPEN_RADIUS);
      }
      door.wantsOpen = near && !this.locked;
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
  }
}
