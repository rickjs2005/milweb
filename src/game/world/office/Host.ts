import { Group, MathUtils } from "three";
import { HOST } from "@/data/characters";
import type { CharacterModel } from "@/game/characters/assets";
import { CharacterAvatar, HEAD_REACH } from "@/game/characters/CharacterAvatar";
import { shortestAngle } from "@/game/player/motor";
import type { Vec3 } from "@/game/world/layout";
import { regard, Welcome, type Noticing } from "@/game/world/lobby/Greeter";
import type { FloorLounge, FloorSpec } from "@/game/world/places";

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

/** How he crosses his own room: unhurried (metres a second), turning as he goes (1 / seconds). */
export const HOST_WALK = { speed: 1.15, turn: 7 } as const;
/** How long he takes to sit down, and to get up (seconds). */
export const HOST_SIT_SECONDS = 1.25;
/** He begins to sit once he has turned to within this of the way the chair faces (radians). */
const SQUARE_TO_CHAIR = 0.12;

/**
 * What the host is doing.
 *   desk        at his place behind the desk, minding whoever is in the room
 *   going       walking to his armchair in the lounge
 *   sitting     in front of it: turning his back to it, then lowering himself
 *   seated      in it, talking
 *   rising      getting up
 *   returning   walking back to his desk
 */
export type HostPosture = "desk" | "going" | "sitting" | "seated" | "rising" | "returning";

/** Where the host of a floor stands, in the world, or null on a floor that has none. */
export const hostSpot = (floor: FloorSpec): Vec3 | null => (floor.host ? [floor.host.x, floor.y, floor.host.z] : null);

/** The way from the desk to the armchair, as the points he passes: his place first, where he sits last. */
export function hostRoute(spot: Vec3, lounge: FloorLounge): readonly { x: number; z: number }[] {
  return [{ x: spot[0], z: spot[2] }, ...lounge.walk, lounge.host.stand];
}

/**
 * Rick, in his office: the figure that stands for him. He is at his place behind the desk and
 * breathes; he looks at whoever comes out of the lifts, more the nearer they are; he waves once
 * when they are close enough to be spoken to, and the interface says his hello (`onGreet`). At
 * the desk it is the contact panel that speaks.
 *
 * Asked to (`attend`), he leaves the desk for the lounge beside it: walks round his chair to the
 * armchair, turns his back to it, sits, and stays for as long as the conversation lasts; then he
 * gets up and walks back. He has no sitting clip of his own: the pose is worked out from his
 * skeleton (game/characters/seat.ts). He walks a way the layout gives him, which is clear of
 * the furniture, so he needs no body in the physics; where he stands at his desk is kept clear
 * of visitors by a post that is always there.
 *
 * He comes and goes with the floor: his file is fetched on the ride up, not when the page opens.
 */
export class Host {
  readonly root = new Group();
  private readonly avatar: CharacterAvatar;
  private readonly welcome = new Welcome(HOSTING);
  private readonly route: readonly { x: number; z: number }[];
  private readonly canSit: boolean;
  private heading = 0;
  private onGreet: () => void = () => {};

  private state: HostPosture = "desk";
  private wanted = false;
  /** The point of the route he last passed: he is between it and the next. */
  private passed = 0;
  private readonly at: { x: number; z: number };
  /** Which way his body faces while he is away from the desk. */
  private facing = HOST_HEADING;
  /** How far down he is: 0 standing, 1 seated. */
  private seat = 0;

  constructor(
    model: CharacterModel,
    private readonly spot: Vec3,
    private readonly lounge: FloorLounge | null = null,
  ) {
    this.root.name = "Host";
    this.root.position.set(...spot);
    this.avatar = new CharacterAvatar(model, HOST);
    this.avatar.setHeading(HOST_HEADING);
    this.avatar.setState("idle", true);
    this.root.add(this.avatar.root);
    this.at = { x: spot[0], z: spot[2] };
    this.route = lounge ? hostRoute(spot, lounge) : [this.at];
    this.canSit = lounge !== null && this.avatar.learnToSit(lounge.fit);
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

  /** Asks him to come and sit in the lounge (true), or lets him go back to his desk (false). */
  attend(wanted: boolean): void {
    this.wanted = wanted && this.canSit;
  }

  /** What he is doing. */
  get posture(): HostPosture {
    return this.state;
  }

  /** True while he is in his armchair, settled. A host who cannot sit is never seated. */
  get seated(): boolean {
    return this.state === "seated";
  }

  /** True when the floor has a lounge and his skeleton can sit in it. */
  get sits(): boolean {
    return this.canSit;
  }

  /** Where he is on the plan, and how far down (0 standing, 1 seated): tests and tools read it. */
  get where(): { x: number; z: number; facing: number; seat: number } {
    return { x: this.at.x, z: this.at.z, facing: this.facing, seat: this.seat };
  }

  /** One frame. `visitor` is where the visitor's feet are, or null when nobody is about. */
  update(delta: number, visitor: { x: number; y: number; z: number } | null): void {
    if (this.state === "desk") {
      if (this.wanted) {
        this.state = "going";
        this.passed = 0;
        this.facing = HOST_HEADING + this.heading;
        this.avatar.dropGesture();
      } else {
        this.mind(delta, visitor);
        return;
      }
    }
    let speed = 0;
    if (this.state === "going") {
      if (!this.wanted) this.state = "returning";
      else if (this.walk(delta, this.passed + 1)) {
        this.passed += 1;
        if (this.passed === this.route.length - 1) this.state = "sitting";
      } else speed = HOST_WALK.speed;
    } else if (this.state === "returning") {
      if (this.wanted) this.state = "going";
      else if (this.walk(delta, this.passed)) {
        if (this.passed === 0) {
          // Home: he squares up to the room again, and is at his desk.
          if (this.turn(delta, HOST_HEADING)) {
            this.state = "desk";
            this.heading = 0;
          }
        } else this.passed -= 1;
      } else speed = HOST_WALK.speed;
    } else if (this.state === "sitting") {
      if (!this.wanted) this.state = "rising";
      else if (this.turn(delta, this.lounge!.host.heading)) {
        this.seat = Math.min(1, this.seat + delta / HOST_SIT_SECONDS);
        if (this.seat === 1) this.state = "seated";
      }
    } else if (this.state === "seated") {
      if (!this.wanted) this.state = "rising";
    } else if (this.state === "rising") {
      if (this.wanted) this.state = "sitting";
      else {
        this.seat = Math.max(0, this.seat - delta / HOST_SIT_SECONDS);
        if (this.seat === 0) {
          this.state = "returning";
          this.passed = this.route.length - 2;
        }
      }
    }

    this.root.position.set(this.at.x, this.spot[1], this.at.z);
    this.avatar.setHeading(this.facing);
    this.avatar.setState(speed > 0 ? "walk" : "idle");
    this.avatar.setSeat(MathUtils.smootherstep(this.seat, 0, 1));
    // Walking, he looks where he goes; in the chair, at whoever sits across from him.
    const guest = this.lounge?.guest.stand;
    if (guest && this.seat > 0.4) {
      const round = shortestAngle(this.facing, Math.atan2(guest.x - this.at.x, guest.z - this.at.z));
      this.avatar.setLook(MathUtils.clamp(round, -HEAD_REACH.yaw, HEAD_REACH.yaw), 0.04);
    } else this.avatar.setLook(0, 0);
    this.avatar.update(delta, speed);
  }

  /** At his desk: he minds whoever is in the room, and greets them once. */
  private mind(delta: number, visitor: { x: number; y: number; z: number } | null): void {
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
    this.avatar.setState("idle");
    this.avatar.setSeat(0);
    this.avatar.update(delta, 0);
  }

  /** A step towards a point of his route, turning to face the way he goes. @returns true when he is there */
  private walk(delta: number, towards: number): boolean {
    const target = this.route[towards]!;
    const dx = target.x - this.at.x;
    const dz = target.z - this.at.z;
    const far = Math.hypot(dx, dz);
    const step = HOST_WALK.speed * delta;
    // The last step is as long as what is left: he arrives on the point, and never hurries to it.
    if (far <= step) {
      this.at.x = target.x;
      this.at.z = target.z;
      return true;
    }
    this.at.x += (dx / far) * step;
    this.at.z += (dz / far) * step;
    this.turn(delta, Math.atan2(dx, dz));
    return false;
  }

  /** Turns his body towards a heading. @returns true when he faces it */
  private turn(delta: number, heading: number): boolean {
    const off = shortestAngle(this.facing, heading);
    if (Math.abs(off) < 1e-3) {
      this.facing = heading;
      return true;
    }
    this.facing += off * (1 - Math.exp(-HOST_WALK.turn * delta));
    return Math.abs(shortestAngle(this.facing, heading)) < SQUARE_TO_CHAIR;
  }

  /** Frees what he is made of. The host removes `root` from the scene. */
  dispose(): void {
    this.onGreet = () => {};
    this.avatar.dispose();
    this.root.clear();
  }
}
