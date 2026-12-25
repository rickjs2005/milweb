import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { CameraLocal } from "@/game/camera/follow";
import type { SeatView } from "@/game/camera/seatView";
import { interactableById, type Interactable } from "@/game/interaction/interactables";
import { playerLink } from "@/game/player/link";
import { shortestAngle } from "@/game/player/motor";
import type { Gaze } from "@/game/staff/brain";
import { HQ } from "@/game/world/layout";
import type { LiftDoors } from "@/game/world/lifts/LiftDoors";
import type { LiftSigns } from "@/game/world/lifts/LiftSigns";
import { FLOORS } from "@/game/world/places";
import { useLobby } from "@/store/lobby";
import { LiftCalls } from "./calls";
import { keyFace } from "./cutaway/plan";
import type { FloorWay } from "./floorWay";
import type { Fittings } from "./fittings";
import type { Greeter } from "./Greeter";
import type { LabWave } from "./labWave";
import { modelLink, receptionLink } from "./link";
import type { Miniature } from "./Miniature";
import { Attention, BESIDE, BESIDE_MODEL, CALL, cameInside, comesIn, entered, ENTRY, INVITE, KEYS, looksIn, LOW_SCREEN, miniatureView, MODEL, NOTICE, raisedOver, stepAside, talkingView } from "./plan";
import { THE_MODEL } from "./reception";
import type { Sculpture } from "./Sculpture";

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
  /** The doors, of which only the lift that was called parts; and the wall of its cabin, with the floor it is going to. */
  readonly lifts: Pick<LiftDoors, "serve">;
  readonly signs: Pick<LiftSigns, "bind">;
  /** The building in little, that opens; null when it could not be made. */
  readonly miniature: Miniature | null;
  /** The five blades over the desk, one a floor. */
  readonly sculpture: Sculpture;
}

export interface LobbyMoment {
  /** The visitor's feet, or null while there is nobody walking about the ground floor (a ride, the tour, another floor). */
  readonly visitor: Vector3 | null;
  readonly camera: PerspectiveCamera;
  readonly panel: Interactable | null;
  readonly target: Interactable | null;
  /** Less movement was asked for. */
  readonly calm: boolean;
  /** The picture, in CSS pixels. */
  readonly width: number;
  readonly height: number;
}

/** How long the answer of the last look for something in between is good for (seconds): a ray a few times a second. */
const LOOK_AGAIN = 0.14;
/** The visitor's own character, as it covers whoever is behind it: half its width, and its height (metres). */
const OWN = { half: 0.27, crown: 1.76 } as const;
/** How quickly the picture of a conversation turns from one thing to another (1 / seconds). */
const TURNING = 2.6;

const COMMAND: Gaze = { x: CALL.x, y: CALL.y + 0.4, z: CALL.z };
const DOORS: Gaze = { x: 0, y: HQ.podium.height + 1.5, z: HQ.doors.z };
const READING: Gaze = { x: HQ.reception.decor.reading.book.x, y: HQ.podium.height + 0.9, z: HQ.reception.decor.reading.book.z };

/** How near the miniature somebody is for its keys to come up (metres from its front). */
const AT_THE_KEYS = 3.2;
/** How long the miniature stays open once a floor has been decided on at it (seconds). */
const LINGERS = 0.95;
const CORNERS = Array.from({ length: 8 }, () => new Vector3());
/** The faces of the five keys on its pedestal, and where a face's corners are worked out in the picture. */
const KEY_FACES = Array.from({ length: KEYS.count }, (_, index) => keyFace(index));
const KEY_CORNERS = Array.from({ length: 4 }, () => new Vector3());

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
  /** How many goodbyes she has answered, and the last thing said out in the room that she has pointed at. */
  private parted = 0;
  private pointed = 0;
  /** The last choice the blades over the desk have answered, and how much longer the miniature stays open for it (seconds). */
  private touched = 0;
  private lingers = 0;
  private escorting = false;
  private shownThere = false;
  private back = false;
  /** Come back from another floor, and not spoken to her since: she waits to be called. */
  private returned = false;
  private away = false;
  private readonly calls = new LiftCalls();
  /** What is offered now: kept a little further round than another thing is taken up, so that two of them do not take turns. */
  private held = "";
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
    if (item.place !== "ground" || (item.kind !== "model" && item.kind !== "call" && item.kind !== "memorial" && item.kind !== "journal")) return true;
    const { x, z } = playerLink.position;
    const [tx, tz] = item.kind === "memorial" ? [x - 1, z] : item.kind === "model" ? [MODEL.origin.x + 0.4, MODEL.origin.z] : (item.looks ?? [CALL.x, CALL.z]);
    // The camera is behind them: the way it looks is the way from it to them.
    const looking = Math.atan2(-Math.sin(playerLink.cameraYaw), -Math.cos(playerLink.cameraYaw));
    const within = (item.kind === "model" || item.kind === "journal" ? 1 : 1.2) + (item.id === this.held ? 0.16 : 0);
    return Math.abs(shortestAngle(looking, Math.atan2(tx - x, tz - z))) < within;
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
    // Come in and looking ahead, the reception itself is before them, she to one side of it: that picture has its own place
    // for each. Turned to her, or gone up to her, it is her they are looking at.
    this.entered = comesIn({ x, z }, playerLink.cameraYaw, this.entered) && Math.abs(off) > ENTRY.her && far > ENTRY.near;
    if (this.entered) {
      this.aside = -1;
      const { side, lift } = upright ? ENTRY.upright : ENTRY;
      const { aside, up } = entered(z, playerLink.cameraDistance);
      return { side: side * aside, lift: lift * up, cap: playerLink.cameraWanted, pitch: own, slack: ENTRY.slack, wide: upright ? 0 : ENTRY.wide };
    }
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
  private entered = false;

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
    this.calls.reset();
    this.held = "";
    stage.greeter.brain.reset();
    // Closed, whatever was open: nothing of it is drawn, nor moves, while nobody is here.
    stage.miniature?.update(1, { open: false, preview: null, destination: null, near: false, calm: true });
    modelLink.up = false;
    stage.wave?.stop();
    // Whatever was lit over the desk is done: it does not go on when somebody comes back.
    stage.sculpture.update(9);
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
      // It keeps her from being noticed; once she is, somebody a step away has not looked away from her for it: a wave that had
      // begun was let down as they turned to it.
      if (beside < Math.atan(OWN.half / own) && over < 0 && !(this.attention.noticed && her - own < 3.4)) return null;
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
    const { greeter, fittings, way, wave, lifts, signs, miniature, sculpture } = stage;
    const { brain } = greeter;
    // What has been asked for at the lifts is seen to first: what is shown below is as it is now, and not as it was.
    if (visitor) this.calls.tick(delta, visitor, calm);
    const lobby = useLobby.getState();
    this.away = false;
    this.clock += delta;
    this.held = moment.target?.id ?? "";

    greeter.face(FACE);
    const talking = visitor !== null && panel?.kind === "reception";
    const inside = visitor !== null && cameInside(visitor) && looksIn(camera.position);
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
      open: panel?.kind === "model",
      quiet: lobby.quiet || this.returned,
    });

    const there = lobby.call?.ready ? lobby.call.cabin : null;
    lifts.serve(visitor ? there : null);
    // On a ride the floor it is going to stays on the cabin's wall until the picture is dark: nothing is written over then.
    if (visitor) {
      signs.bind(lobby.destination);
      fittings.show({ destination: lobby.destination, preview: lobby.preview, cabin: lobby.call?.cabin ?? null, ready: there !== null, narrow: camera.aspect < 1 });
    }
    fittings.update(delta, moment.target?.kind === "call", lobby.destination !== null, calm);
    way.ask(lobby.destination ? lobby.chosen : null);
    way.enter(there);
    way.update(delta, calm);
    // The Lab, and no other floor, is seen on the miniature itself: once for each time it is decided on.
    wave?.ask(lobby.destination === "lab" ? lobby.chosen.count : null);
    wave?.update(delta, calm);

    if (lobby.chosen.count !== this.touched) {
      this.touched = lobby.chosen.count;
      // Each blade is a floor: the one decided on takes the colour of the house for a moment, and no other.
      const blade = FLOORS.findIndex((floor) => floor.id === lobby.destination);
      if (blade >= 0) sculpture.touch(blade, calm);
      if (lobby.chosen.from === "model") this.lingers = LINGERS;
    }
    sculpture.update(delta);
    // Decided on there, the miniature stays open for a moment more, with nothing over it: the edge of the tray lights, the light
    // goes down the pedestal, and then it closes behind a visitor who is already walking.
    const open = panel?.kind === "model" || this.lingers > 0;
    this.lingers = Math.max(0, this.lingers - delta);
    miniature?.update(delta, {
      open,
      preview: lobby.preview,
      destination: lobby.destination,
      near: visitor !== null && Math.hypot(Math.max(0, visitor.x - MODEL.x1), Math.max(0, Math.abs(visitor.z - MODEL.origin.z) - 1)) < AT_THE_KEYS,
      calm,
    });
    this.layTrays(panel?.kind === "model" ? miniature : null, moment);
    modelLink.report = miniature?.report ?? "";

    this.compose(delta, panel, talking, moment);

    const { x, z } = brain.where;
    receptionLink.on = true;
    receptionLink.x = x;
    receptionLink.z = z;
    receptionLink.model = panel?.kind === "model";
    const lit = way.report;
    const over = wave?.report;
    receptionLink.report = `${brain.duty}:${x.toFixed(2)},${z.toFixed(2)}:${brain.waves}:${noticed ? 1 : 0}:${greeter.gesturing ?? ""}:${lit.count === null ? "" : lit.along.toFixed(2)}:${over?.waves ?? 0}:${over && over.count !== null ? over.along.toFixed(2) : ""}`;
  }

  /** Where each tray of the open miniature is in the picture, for the buttons the interface lays on them. */
  private layTrays(miniature: Miniature | null, { camera, width, height }: LobbyMoment): void {
    modelLink.up = miniature !== null && miniature.openness > 0.6;
    if (!miniature || !modelLink.up) return;
    FLOORS.forEach((floor, index) => {
      // The front of its tray, corner by corner (Miniature.corners gives those four first); and its key.
      miniature.corners(floor.id, CORNERS);
      for (const [boxes, front] of [[modelLink.trays, CORNERS.slice(0, 4)], [modelLink.keys, KEY_FACES[index]!.map((corner, at) => KEY_CORNERS[at]!.set(...corner))]] as const) {
        const points = front.map((corner) => {
          corner.project(camera);
          return [((corner.x + 1) / 2) * width, ((1 - corner.y) / 2) * height] as const;
        });
        const [x0, y0] = [Math.min(...points.map(([x]) => x)), Math.min(...points.map(([, y]) => y))];
        const [x1, y1] = [Math.max(...points.map(([x]) => x)), Math.max(...points.map(([, y]) => y))];
        const before = boxes[index];
        if (before && Math.abs(before.x0 - x0) + Math.abs(before.y0 - y0) + Math.abs(before.x1 - x1) + Math.abs(before.y1 - y1) < 0.5) continue;
        boxes[index] = { x0, y0, x1, y1, outline: `polygon(${points.map(([x, y]) => `${(x - x0).toFixed(1)}px ${(y - y0).toFixed(1)}px`).join(",")})` };
      }
    });
  }

  /** What has been asked of her since the last frame. */
  private direct({ greeter }: LobbyStage, lobby: ReturnType<typeof useLobby.getState>, visitor: Vector3, talking: boolean, camera: PerspectiveCamera, calm: boolean): void {
    const { brain } = greeter;
    const at = { x: visitor.x, z: visitor.z };
    if (talking && !this.talking) {
      this.talkAt = brain.where;
      this.returned = false;
      // Spoken to is greeted: whoever comes straight up to her is not waved at afterwards.
      brain.greeted();
    }
    // The conversation is over: whatever she was about to show for it is let go of.
    if (!talking && this.talking && !lobby.escort) brain.stopShowing();
    this.talking = talking;

    if (talking && lobby.turn !== this.turn) {
      const eye = { x: camera.position.x, z: camera.position.z };
      // She points at the miniature when it is what she speaks of. Of a floor, only once it is decided on; of Rick, never.
      if (lobby.line === "tour") brain.show(THE_MODEL, eye);
      else {
        brain.stopShowing();
        // They have chosen something: she nods to it. Not to the first of all: nothing has been chosen yet.
        if (lobby.trail.length > 0) brain.nod();
      }
    }
    this.turn = lobby.turn;

    // Asked where something of the room is: she shows it as the conversation ends, and says so.
    const { caption } = lobby;
    if (caption && caption.turn !== this.pointed && !talking) {
      this.pointed = caption.turn;
      if (caption.id === "door") brain.show(DOORS, at);
      else if (caption.id === "book") brain.show(READING, at);
    }

    // A floor decided on, wherever it was: she shows the way to it, once, to somebody who is near and has not asked to be left alone.
    if (lobby.chosen.count !== this.chosen) {
      this.chosen = lobby.chosen.count;
      const near = Math.hypot(at.x - brain.where.x, at.z - brain.where.z) < 8;
      if (!talking && !lobby.quiet && !this.returned && near) {
        brain.show(COMMAND, at);
        // At the miniature, where the line begins under their feet: said once in a visit.
        if (lobby.chosen.from === "model") lobby.tell("follow");
      }
      if (brain.accompanying) this.back = true;
    }
    // Would rather go alone: a small bow, and back to work.
    if (lobby.parted !== this.parted) {
      this.parted = lobby.parted;
      brain.farewell();
      brain.release();
    }

    if (lobby.escort && !this.escorting) {
      this.escorting = true;
      this.shownThere = false;
      this.back = false;
      // With no free way there, or for somebody who asked for less movement, she shows it from where she is.
      if (calm || !brain.accompany(at)) {
        brain.show(THE_MODEL, at);
        lobby.dismiss();
        lobby.tell("there");
      }
    }
    if (this.escorting) {
      if (brain.atModel && !this.shownThere) {
        this.shownThere = true;
        lobby.arrive();
        lobby.tell("here");
      }
      if (this.back && !brain.showing) brain.release();
      if (!lobby.escort || !brain.accompanying) {
        this.escorting = false;
        this.back = false;
        // Asked to stop, she nods and goes; when they have simply gone about something else, she goes.
        if (lobby.escort) brain.release();
        else brain.stopEscort();
        lobby.dismiss();
      }
    }
  }

  /** The camera's picture of what is open. From one thing to another within it, it turns; it is not cut. */
  private compose(delta: number, panel: Interactable | null, talking: boolean, { camera, calm, height }: LobbyMoment): void {
    const model = panel?.kind === "model";
    // Asked for less movement, the camera goes nowhere to talk: she is in front of them, and the words are beside her. (The miniature
    // is another matter: open, it is looked into from one place, and that is where the picture is, at once.)
    if ((!talking || calm) && !model) {
      this.picture = null;
      return;
    }
    const wanted = model ? miniatureView(camera.aspect, height <= LOW_SCREEN) : talkingView(this.talkAt, camera.aspect, useLobby.getState().line === "tour");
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
