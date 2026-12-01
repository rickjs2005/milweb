import { Group, MathUtils } from "three";
import { HOST } from "@/data/characters";
import type { CharacterModel } from "@/game/characters/assets";
import { CharacterAvatar, HEAD_REACH } from "@/game/characters/CharacterAvatar";
import type { Vec3 } from "@/game/world/layout";
import { regard, Welcome, type Noticing } from "@/game/world/lobby/Greeter";
import type { FloorSpec } from "@/game/world/places";

/**
 * How the host of the office notices somebody, in metres from where he stands (see the
 * receptionist's: GREETING). His room is longer than her lobby and he stands at the far end of
 * it, so he looks up from further off; and nowhere in the room is far enough to be greeted
 * twice — one visit to the floor, one hello.
 */
export const HOSTING: Noticing = { notice: 24, attend: 13, greet: 9, forget: 60 };

/** He stands between his desk and the window and looks at the room: a heading of 0 is +z. */
export const HOST_HEADING = Math.PI;

/** Of the way round to a visitor, the part his shoulders take; his neck and head take the rest. */
const BODY_SHARE = 0.3;
const BODY_RATE = 4;

/** Where the host of a floor stands, in the world, or null on a floor that has none. */
export const hostSpot = (floor: FloorSpec): Vec3 | null => (floor.host ? [floor.host.x, floor.y, floor.host.z] : null);

/**
 * Rick, in his office: the figure that stands for him. He is at his place behind the desk and
 * breathes; he looks at whoever comes out of the lifts, more the nearer they are; he waves once
 * when they are close enough to be spoken to, and the interface says his hello (`onGreet`). At
 * the desk it is the contact panel that speaks. He does not walk: he is where the room says its
 * host stands, as the receptionist is behind hers.
 *
 * He comes and goes with the floor: his file is fetched on the ride up, not when the page opens.
 */
export class Host {
  readonly root = new Group();
  private readonly avatar: CharacterAvatar;
  private readonly welcome = new Welcome(HOSTING);
  private heading = 0;
  private onGreet: () => void = () => {};

  constructor(
    model: CharacterModel,
    private readonly spot: Vec3,
  ) {
    this.root.name = "Host";
    this.root.position.set(...spot);
    this.avatar = new CharacterAvatar(model, HOST);
    this.avatar.setHeading(HOST_HEADING);
    this.avatar.setState("idle", true);
    this.root.add(this.avatar.root);
  }

  /** Registers who hears that he has just greeted the visitor (one listener). */
  listen(onGreet: () => void): void {
    this.onGreet = onGreet;
  }

  /** The gesture he is making, or null: tests and tools read it. */
  get gesturing(): string | null {
    return this.avatar.gesturing;
  }

  /** Where his head is turned, on its way to the visitor. */
  get looking(): { yaw: number; pitch: number } {
    return this.avatar.lookNow;
  }

  /** One frame. `visitor` is where the visitor's feet are, or null when nobody is about. */
  update(delta: number, visitor: { x: number; y: number; z: number } | null): void {
    const seen = visitor ? regard(this.spot, HOST_HEADING, visitor, undefined, HOSTING) : null;
    const attention = seen?.attention ?? 0;

    const wanted = seen ? seen.yaw * attention : 0;
    this.heading = MathUtils.damp(this.heading, wanted * BODY_SHARE, BODY_RATE, delta);
    this.avatar.setHeading(HOST_HEADING + this.heading);
    const rest = MathUtils.clamp(wanted - this.heading, -HEAD_REACH.yaw, HEAD_REACH.yaw);
    this.avatar.setLook(rest, (seen?.pitch ?? 0) * attention);

    if (this.welcome.step(seen ? seen.distance : null)) {
      this.avatar.gesture("greet");
      this.onGreet();
    }
    this.avatar.update(delta, 0);
  }

  /** Frees what he is made of. The host removes `root` from the scene. */
  dispose(): void {
    this.onGreet = () => {};
    this.avatar.dispose();
    this.root.clear();
  }
}
