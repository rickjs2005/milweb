import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { CameraLocal } from "@/game/camera/follow";
import type { SeatView } from "@/game/camera/seatView";
import { interactableById, type Interactable } from "@/game/interaction/interactables";
import { playerLink } from "@/game/player/link";
import { shortestAngle } from "@/game/player/motor";
import type { Gaze } from "@/game/staff/brain";
import { HQ } from "@/game/world/layout";
import { cabinAt } from "@/game/world/places";
import { useLobby } from "@/store/lobby";
import { useWorld } from "@/store/world";
import type { FloorWay } from "./floorWay";
import type { Fittings } from "./fittings";
import type { Greeter } from "./Greeter";
import type { LabWave } from "./labWave";
import { receptionLink } from "./link";
import { Attention, BESIDE, BESIDE_MODEL, CALL, cameInside, INVITE, miniatureView, MODEL, NOTICE, raisedOver, stepAside, talkingView } from "./plan";
import { THE_MODEL } from "./reception";

/**
 * Who does what in the lobby, and when (23 Dec 2026): between what the visitor has asked for (store/lobby.ts) and the
 * things of the room. It decides whether whoever receives is being looked at, tells her what to do about what was
 * asked, writes the floor decided on where it is read, lights the way to it, and gives the camera the picture of
 * whatever is open. The visitor's own steps, and every ride, stay where they always were (WorldDirector.tsx).
 */
export interface LobbyStage {
  readonly greeter: Greeter;
  readonly fittings: Fittings;
  readonly way: FloorWay;
  /** The wave of points over the miniature when the Lab is decided on; null when the miniature could not be made. */
  readonly wave: LabWave | null;
}

export interface LobbyMoment {
  /** The visitor's feet, or null while there is nobody walking about the ground floor (a ride, the tour, another floor). */
  readonly visitor: Vector3 | null;
  readonly camera: PerspectiveCamera;
  readonly panel: Interactable | null;
  readonly target: Interactable | null;
  /** Less movement was asked for. */
  readonly calm: boolean;
  /** A phone held sideways (LOW_SCREEN): the words take nearly half of the picture. */
  readonly short: boolean;
}

/** How long the answer of the last look for something in between is good for (seconds): a ray a few times a second. */
const LOOK_AGAIN = 0.14;
/** The visitor's own character, as it covers whoever is behind it: half its width, and its height (metres). */
const OWN = { half: 0.27, crown: 1.76 } as const;
/** A call holds while the visitor is this near the lifts (metres). */
const CALL_HOLDS = 11;
/** Inside the lift that answered for this long, and it leaves (seconds). */
const STEPPED_IN = 0.35;
/** How quickly the picture of a conversation turns from one thing to another (1 / seconds). */
const TURNING = 2.6;

const COMMAND: Gaze = { x: CALL.x, y: CALL.y + 0.4, z: CALL.z };
const DOORS: Gaze = { x: 0, y: HQ.podium.height + 1.5, z: HQ.doors.z };

const FACE = new Vector3();
const SEEN = new Vector3();
const AHEAD = new Vector3();
const TOWARDS = new Vector3();

export class LobbyConduct {
  private readonly attention = new Attention();
  /** How far her face is from the middle of the picture (radians), on this frame; null when it is not in it. */
  private off: number | null = null;
  private clear = true;
  private lookedAt = 0;
  private clock = 0;
  /** What has been acted on: the turn of the conversation, the floor decided on, and what the visitor asked of her. */
  private turn = 0;
  private chosen = 0;
  private talking = false;
  private quiet = false;
  private escorting = false;
  private shownThere = false;
  private back = false;
  /** Come back from another floor, and not spoken to her since: she waits to be called. */
  private returned = false;
  private away = false;
  private stepped = 0;
  private picture: { readonly key: string; readonly position: Vector3; readonly target: Vector3; fov: number } | null = null;
  private talkAt = { x: 0, z: 0 };

  /** Whoever receives, as something within reach: where she is now, and only while she is looked at. */
  people(holding: Interactable | null): readonly Interactable[] {
    const base = interactableById("reception");
    if (!base || !this.attention.noticed || this.off === null || this.off > NOTICE.offer) return [];
    const quiet = useLobby.getState().quiet || this.returned;
    const radius = quiet ? INVITE.quiet : holding?.kind === "reception" ? INVITE.leave : INVITE.near;
    return [{ ...base, position: [receptionLink.x, HQ.podium.height, receptionLink.z], radius }];
  }

  /** Whether a thing of the lobby is offered to somebody looking this way: what is behind them is not. */
  offers(item: Interactable): boolean {
    if (item.place !== "ground" || (item.kind !== "model" && item.kind !== "call" && item.kind !== "memorial")) return true;
    const { x, z } = playerLink.position;
    const [tx, tz] = item.kind === "memorial" ? [x - 1, z] : item.kind === "model" ? [MODEL.origin.x + 0.4, MODEL.origin.z] : [CALL.x, CALL.z];
    // The camera is behind them: the way it looks is the way from it to them.
    const looking = Math.atan2(-Math.sin(playerLink.cameraYaw), -Math.cos(playerLink.cameraYaw));
    return Math.abs(shortestAngle(looking, Math.atan2(tx - x, tz - z))) < (item.kind === "model" ? 1.05 : 1.2);
  }

  /**
   * The step to one side the camera takes while the visitor looks at her from behind their own head (or comes up to the
   * miniature), or null. It goes to the side she is a little to already, and keeps to it. `upright` is a phone held so.
   */
  beside(upright: boolean): CameraLocal | null {
    const { x, z } = playerLink.position;
    const [dx, dz] = [receptionLink.x - x, receptionLink.z - z];
    const far = Math.hypot(dx, dz);
    const looking = Math.atan2(-Math.sin(playerLink.cameraYaw), -Math.cos(playerLink.cameraYaw));
    const off = shortestAngle(looking, Math.atan2(dx, dz));
    const within = this.aside === 0 ? BESIDE.within : BESIDE.within + 0.12;
    // The visitor's own height of the eye. (Said as it is, and not as "none": from one of these to the other it is eased.)
    const own = playerLink.cameraPitch;
    if (Math.abs(off) > within || far < BESIDE.from || far > BESIDE.to) {
      this.aside = 0;
      const [mx, mz] = [MODEL.origin.x + 0.3 - x, MODEL.origin.z - z];
      const near = Math.hypot(mx, mz);
      const facing = Math.abs(shortestAngle(looking, Math.atan2(mx, mz))) < BESIDE_MODEL.within;
      if (!facing || near < BESIDE_MODEL.from || near > BESIDE_MODEL.to) return null;
      return { side: BESIDE_MODEL.side, lift: 0, cap: BESIDE_MODEL.cap, pitch: upright ? own : raisedOver(own, near), slack: 1 };
    }
    // Near enough to talk, the camera comes nearer too: from its usual distance no step to the side would show her.
    const cap = MathUtils.mapLinear(MathUtils.clamp(far, BESIDE.close[0], BESIDE.close[1]), BESIDE.close[0], BESIDE.close[1], BESIDE.cap, playerLink.cameraWanted);
    const side = stepAside(Math.max(1.5, Math.min(cap, playerLink.cameraDistance)), far * Math.cos(off), -far * Math.sin(off), this.aside);
    this.aside = side < 0 ? -1 : 1;
    return { side, lift: 0, cap, pitch: own, slack: 1.8 };
  }
  private aside: -1 | 0 | 1 = 0;

  /** The picture of what is open, or null: she and the visitor talking, or the miniature. */
  get view(): SeatView | null {
    const { picture } = this;
    if (!picture) return null;
    return { position: picture.position.toArray(), target: picture.target.toArray(), fov: picture.fov, exact: true };
  }

  /** Off the ground floor, or out of the game: she is at her post when anybody comes back, and nothing is under way. */
  leave(stage: LobbyStage): void {
    if (this.away) return;
    this.away = true;
    this.returned = true;
    this.attention.reset();
    this.talking = this.escorting = this.shownThere = this.back = false;
    this.picture = null;
    this.stepped = 0;
    stage.greeter.brain.reset();
    stage.wave?.stop();
    receptionLink.on = false;
    receptionLink.report = "";
  }

  /** Whether her face is in the useful part of the visitor's picture, and how far from its middle (radians); null when it is not. */
  private offMiddle(camera: PerspectiveCamera, visitor: Vector3): number | null {
    SEEN.copy(FACE).project(camera);
    if (SEEN.z >= 1 || Math.abs(SEEN.x) > 0.94 || SEEN.y > 0.9 || SEEN.y < -0.66) return null;
    // Behind the visitor's own head and shoulders she is not seen, however near the middle she is.
    const [hx, hz] = [FACE.x - camera.position.x, FACE.z - camera.position.z];
    const [vx, vz] = [visitor.x - camera.position.x, visitor.z - camera.position.z];
    const [her, own] = [Math.hypot(hx, hz), Math.hypot(vx, vz)];
    if (own < her && own > 0.4) {
      const beside = Math.abs(shortestAngle(Math.atan2(hx, hz), Math.atan2(vx, vz)));
      const over = Math.atan2(FACE.y - camera.position.y, her) - Math.atan2(visitor.y + OWN.crown - camera.position.y, own);
      if (beside < Math.atan(OWN.half / own) && over < 0) return null;
    }
    camera.getWorldDirection(AHEAD);
    return AHEAD.angleTo(TOWARDS.copy(FACE).sub(camera.position));
  }

  /** Whether nothing opaque stands between: the building is asked, a few times a second. Glass is not opaque. */
  private inSight(from: Vector3): boolean {
    if (this.clock - this.lookedAt < LOOK_AGAIN) return this.clear;
    this.lookedAt = this.clock;
    TOWARDS.copy(FACE).sub(from);
    const far = TOWARDS.length();
    this.clear = !playerLink.sight || playerLink.sight(from, TOWARDS.normalize(), far) > far - 0.4;
    return this.clear;
  }

  /** One frame on the ground floor. */
  update(delta: number, stage: LobbyStage, moment: LobbyMoment): void {
    const { visitor, camera, panel, calm } = moment;
    const { greeter, fittings, way, wave } = stage;
    const { brain } = greeter;
    const lobby = useLobby.getState();
    this.away = false;
    this.clock += delta;

    greeter.face(FACE);
    const talking = visitor !== null && panel?.kind === "reception";
    const inside = visitor !== null && cameInside(visitor) && cameInside(camera.position);
    const far = visitor ? Math.hypot(visitor.x - FACE.x, visitor.z - FACE.z) : Infinity;
    const off = inside && !panel && visitor ? this.offMiddle(camera, visitor) : null;
    const noticed = this.attention.tick(delta, off, far, () => this.inSight(camera.position));
    this.off = off;

    if (visitor) this.direct(stage, lobby, visitor, talking, camera, calm);
    const eye = talking ? { x: camera.position.x, y: camera.position.y, z: camera.position.z } : null;
    greeter.update(delta, {
      visitor,
      eye,
      noticed,
      talking,
      looking: panel?.kind === "model" || moment.target?.kind === "model",
      quiet: lobby.quiet || this.returned,
    });

    fittings.show({ destination: lobby.destination, preview: lobby.preview, cabin: lobby.call?.cabin ?? null });
    fittings.update(delta, moment.target?.kind === "call", lobby.destination !== null, calm);
    way.ask(lobby.destination ? lobby.chosen : null);
    way.update(delta, calm);
    // The Lab, and no other floor, is seen on the miniature itself: once for each time it is decided on.
    wave?.ask(lobby.destination === "lab" ? lobby.chosen.count : null);
    wave?.update(delta, calm);

    if (visitor) this.ride(delta, lobby, visitor);
    this.compose(delta, panel, talking, moment, brain.atModel);

    const { x, z } = brain.where;
    receptionLink.on = true;
    receptionLink.x = x;
    receptionLink.z = z;
    receptionLink.model = panel?.kind === "model";
    const lit = way.report;
    const over = wave?.report;
    receptionLink.report = `${brain.duty}:${x.toFixed(2)},${z.toFixed(2)}:${brain.waves}:${noticed ? 1 : 0}:${greeter.gesturing ?? ""}:${lit.count === null ? "" : lit.along.toFixed(2)}:${over?.waves ?? 0}:${over && over.count !== null ? over.along.toFixed(2) : ""}`;
  }

  /** What has been asked of her since the last frame. */
  private direct({ greeter }: LobbyStage, lobby: ReturnType<typeof useLobby.getState>, visitor: Vector3, talking: boolean, camera: PerspectiveCamera, calm: boolean): void {
    const { brain } = greeter;
    const at = { x: visitor.x, z: visitor.z };
    if (talking && !this.talking) {
      this.talkAt = brain.where;
      this.returned = false;
      this.quiet = false;
    }
    // The conversation is over: whatever she was about to show for it is let go of, unless it is what was asked for.
    if (!talking && this.talking && !lobby.escort) brain.stopShowing();
    this.talking = talking;

    if (talking && lobby.turn !== this.turn) {
      const eye = { x: camera.position.x, z: camera.position.z };
      if (lobby.line === "model") brain.show(THE_MODEL, eye);
      else if (lobby.line === "route") brain.show(COMMAND, eye);
      else if (lobby.line === "exit") brain.show(DOORS, eye);
      else brain.stopShowing();
    }
    this.turn = lobby.turn;

    // A floor decided on, wherever it was: she shows the way to it, once, to somebody who is near and has not asked to be left alone.
    if (lobby.chosen.count !== this.chosen) {
      this.chosen = lobby.chosen.count;
      if (!talking && !lobby.quiet && !this.returned && Math.hypot(at.x - brain.where.x, at.z - brain.where.z) < 8) brain.show(COMMAND, at);
      if (brain.accompanying) this.back = true;
    }
    // Would rather go alone: a short wave, and back to work.
    if (lobby.quiet && !this.quiet) {
      brain.farewell();
      brain.release();
    }
    this.quiet = lobby.quiet;

    if (lobby.escort && !this.escorting) {
      this.escorting = true;
      this.shownThere = false;
      this.back = false;
      // With no free way there, or for somebody who asked for less movement, she shows it from where she is.
      if (calm || !brain.accompany(at)) {
        brain.show(THE_MODEL, at);
        lobby.dismiss();
        lobby.tell("here");
      }
    }
    if (this.escorting) {
      if (brain.atModel && !this.shownThere) {
        this.shownThere = true;
        lobby.tell("here");
      }
      if (this.back && !brain.showing) brain.release();
      if (!lobby.escort || !brain.accompanying) {
        this.escorting = false;
        this.back = false;
        brain.release();
        lobby.dismiss();
      }
    }
  }

  /** The lift that answered: stepping into it is the ride. Far from the lifts, the call lapses; the floor decided on does not. */
  private ride(delta: number, lobby: ReturnType<typeof useLobby.getState>, visitor: Vector3): void {
    const { call, destination } = lobby;
    if (!call || !destination) {
      this.stepped = 0;
      return;
    }
    if (Math.hypot(visitor.x - CALL.x, visitor.z - CALL.z) > CALL_HOLDS) {
      lobby.dropCall();
      return;
    }
    this.stepped = cabinAt(visitor.x, visitor.z) === call.cabin ? this.stepped + delta : 0;
    if (this.stepped > STEPPED_IN) {
      this.stepped = 0;
      useWorld.getState().requestTravel(destination, call.cabin);
    }
  }

  /** The camera's picture of what is open. From one thing to another within it, it turns; it is not cut. */
  private compose(delta: number, panel: Interactable | null, talking: boolean, { camera, calm, short }: LobbyMoment, accompanied: boolean): void {
    const model = panel?.kind === "model";
    if (!talking && !model) {
      this.picture = null;
      return;
    }
    const wanted = model ? miniatureView(camera.aspect, accompanied, short) : talkingView(this.talkAt, camera.aspect, useLobby.getState().line === "model");
    const key = model ? "model" : "talk";
    if (!this.picture || this.picture.key !== key || calm) {
      this.picture = { key, position: new Vector3(...wanted.position), target: new Vector3(...wanted.target), fov: wanted.fov };
      return;
    }
    const along = 1 - Math.exp(-TURNING * delta);
    this.picture.position.lerp(AHEAD.set(...wanted.position), along);
    this.picture.target.lerp(AHEAD.set(...wanted.target), along);
    this.picture.fov = MathUtils.lerp(this.picture.fov, wanted.fov, along);
  }
}
