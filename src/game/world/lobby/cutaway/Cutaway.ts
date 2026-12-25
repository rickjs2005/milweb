import { Mesh, Vector3, type BufferGeometry, type Material, type Object3D, type ShaderMaterial, type Vector4 } from "three";
import type { FloorId } from "@/game/world/places";
import type { Fonts } from "@/game/world/text";
import { MODEL } from "../plan";
import { interiorGeometry, interiorMaterial } from "./interior";
import { Keys } from "./keys";
import { Mechanism, type CutawayState } from "./mechanism";
import { CUT, SHUTTER, trayInRoom, TRAYS } from "./plan";

export type { CutawayState } from "./mechanism";

/**
 * The part of the miniature that opens (24 Dec 2026, Rick's brief "Fachada e térreo", part 05): the front of the arch,
 * which goes down into the pedestal; the section behind it, with its five trays; and the five keys on the chamfer. Shut,
 * and with nobody near, it costs the front and the keys, and a frame of it is one comparison. It is told what is asked
 * for (CutawayState) and keeps nothing of its own but where each thing has got to: what is looked at and what is decided
 * on are the lobby's (store/lobby.ts), and so are the words.
 */

/** How the light goes with the trays: the one that is forward comes up, and the rest of the building goes down for it. */
const LIGHT = { forward: 0.16, others: 0.34, round: 0.28 } as const;

export class Cutaway {
  /** What stands in the building's metres, beside the miniature's own shell; and what is made in the room's. */
  readonly inModel: readonly Object3D[];
  readonly inRoom: readonly Object3D[];
  private readonly mechanism = new Mechanism();
  private readonly front: Mesh<BufferGeometry, Material>;
  private readonly section: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly keys: Keys;
  /** Every tray's corners in the room, put away: coming forward they move along the room's x, and no other way. */
  private readonly boxes = TRAYS.map((tray) => trayInRoom(tray, 0));
  /** What was asked for last: a copy, whoever asks may write on theirs. */
  private readonly asked: { -readonly [K in keyof CutawayState]: CutawayState[K] } = { open: false, preview: null, destination: null, near: false, calm: false };
  private drawn = false;

  /** `front` is the arch's own front, of the material the rest of the miniature is of: that stays the miniature's. */
  constructor(front: BufferGeometry, painted: Material, fonts: Fonts, plain: boolean) {
    this.front = new Mesh(front, painted);
    this.front.name = "Lobby:front";
    this.front.matrixAutoUpdate = false;
    this.section = new Mesh(interiorGeometry(plain), interiorMaterial());
    this.section.name = "Lobby:section";
    this.section.matrixAutoUpdate = false;
    // The trays move in the shader, and it is only there while somebody looks into it.
    this.section.frustumCulled = false;
    // Drawn once, behind the front, with everything else the lobby has: it is on the graphics card before anybody opens it.
    this.section.onBeforeRender = () => {
      this.drawn = true;
    };
    this.keys = new Keys(fonts);
    this.inModel = [this.front, this.section];
    this.inRoom = [this.keys.mesh];
  }

  /** How open it is: 0 closed, 1 open, eased. */
  get openness(): number {
    return this.mechanism.front.value;
  }

  update(delta: number, state: CutawayState): void {
    const { mechanism, asked, section } = this;
    if (mechanism.still && section.visible === (asked.open || !this.drawn) && state.open === asked.open && state.preview === asked.preview && state.destination === asked.destination && state.near === asked.near) return;
    Object.assign(asked, state);
    mechanism.step(delta, asked);

    const down = mechanism.front.value;
    this.front.visible = down < 1;
    this.front.position.y = -SHUTTER.drop * down;
    this.front.updateMatrix();
    section.visible = down > 0 || !this.drawn;
    const parts = section.material.uniforms.uPart!.value as Vector4[];
    const forward = mechanism.out.reduce((sum, { value }) => sum + value, 0);
    parts[0]!.set(0, 1 - LIGHT.round * forward, 0, 0);
    mechanism.out.forEach(({ value }, i) => {
      parts[i + 1]!.set(CUT.advance * value, 1 + LIGHT.forward * value - LIGHT.others * (forward - value), mechanism.looked[i]!.value, mechanism.chosen[i]!.value);
    });
    this.keys.follow(mechanism);
  }

  /**
   * The eight corners, in the room, of a tray and what stands on it, where it is now: the four of its open side first
   * (lower left, lower right, upper right, upper left, as one faces the miniature), then the four behind them.
   */
  corners(floor: FloorId, into: Vector3[]): Vector3[] {
    const i = TRAYS.findIndex((tray) => tray.floor === floor);
    const out = this.mechanism.out[i]!.value * CUT.advance * MODEL.unit;
    this.boxes[i]!.forEach(([x, y, z], k) => (into[k] ??= new Vector3()).set(x + out, y, z));
    return into;
  }

  /** "openness:tray that is forward:how far (0 to 1):destination", for tests and tools. */
  get report(): string {
    const { mechanism } = this;
    const most = mechanism.foremost;
    return `${mechanism.front.value.toFixed(2)}:${TRAYS[most]?.floor ?? ""}:${(mechanism.out[most]?.value ?? 0).toFixed(2)}:${this.asked.destination ?? ""}`;
  }

  /** What there is of it, drawn or not. */
  get triangles(): number {
    return [this.front, this.section, this.keys.mesh].reduce((sum, { geometry }) => sum + (geometry.index ?? geometry.getAttribute("position")).count / 3, 0);
  }

  dispose(): void {
    this.front.geometry.dispose();
    this.section.geometry.dispose();
    this.section.material.dispose();
    this.keys.dispose();
  }
}
