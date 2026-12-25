import { Group, Vector3 } from "three";
import type { CharacterDefinition } from "@/data/characters";
import { closeUpOpacity, REST_PITCH } from "@/game/camera/follow";
import type { CharacterModel } from "@/game/characters/assets";
import { CharacterAvatar } from "@/game/characters/CharacterAvatar";
import type { CharacterModelId } from "@/game/characters/contract";
import type { SeatFit } from "@/game/characters/seat";
import { Locomotion } from "@/game/characters/locomotion";
import { playerInput, type MoveIntent } from "@/game/input/InputState";
import type { Vec3 } from "@/game/world/layout";
import { clearPresence, setPresence } from "@/game/world/presence";
import { zoneAt, type ZoneId } from "@/game/world/zones";
import { playerLink } from "./link";
import { PLAYER_MOTOR, PlayerMotor, shortestAngle, type Displacement } from "./motor";

/** Of the view's tilt up or down from where it rests, the part the character's head follows. */
const HEAD_FOLLOWS_TILT = 0.7;
/** A gesture is for somebody standing: walking off faster than this (m/s) drops it. */
const GESTURE_HOLDS_BELOW = 0.6;
/** The character goes out where it stands, and comes back where it sits, in this long each (seconds). */
const VEIL_SECONDS = 0.38;

/** A chair the character is shown sitting in: where it stands in front of it, and the way it then faces. */
export interface PlayerSeat {
  readonly position: Vec3;
  readonly heading: number;
  readonly fit: SeatFit;
}

/** A place a step away that the character is asked to stand at, and the way it then faces. */
export interface PlayerStand {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}

/**
 * While somebody is being chosen (24 Dec 2026, Rick's brief "Fachada e térreo", 01): whoever is picked shifts their weight and
 * turns a little to the doors they are about to go in by. How far (radians), and over how long (seconds). Nothing waits
 * for it: one may walk in on the next frame.
 */
const TO_THE_DOORS = 0.36;
const TURNS_IN = 0.75;

/** How fast the character takes that step (m/s): a walk. */
const STEP_SPEED = 1.5;

/** What the player needs from whoever resolves collisions. */
export interface CharacterBody {
  /** Tries to move by `desired`; answers with what was possible and whether it ended on the ground. */
  move(desired: Displacement): { moved: Displacement; grounded: boolean };
  /** Puts the feet at a point, with no sweep in between. */
  teleport(x: number, y: number, z: number): void;
  /** How far below the feet the ground is. */
  groundDistance(): number;
}

const STANDING: MoveIntent = { x: 0, y: 0, run: false };

/**
 * The visitor's character: input → motor → collisions → animation, free of React and of any
 * particular physics engine. Its host calls `step` once per physics step and `frame` once
 * per rendered frame.
 */
export class PlayerSystem {
  /** What the host puts in the world: feet at the origin. Whoever is cast stands inside it. */
  readonly root = new Group();

  private avatar: CharacterAvatar;
  /** One avatar per roster entry, made the first time that person is chosen. */
  private readonly avatars = new Map<string, CharacterAvatar>();
  private readonly motor = new PlayerMotor(PLAYER_MOTOR);
  private readonly locomotion = new Locomotion({
    walkSpeed: PLAYER_MOTOR.walkSpeed,
    runSpeed: PLAYER_MOTOR.runSpeed,
  });
  private body: CharacterBody | null = null;
  private controlled = false;
  /** Input is being ignored for a moment: a panel is open, or the lift is moving. */
  private suspended = false;
  private zoneListener: (zone: ZoneId | null) => void = () => {};
  /** Whether the legs were walking in reverse on the last frame. */
  private reversed = false;
  /** The chair the character is asked to be in, or null; and whether it is drawn there yet. */
  private chair: PlayerSeat | null = null;
  private sitting: PlayerSeat | null = null;
  /** How solid the character is drawn on its way into a chair or out of one: 1 there, 0 between. */
  private veil = 1;
  /** Whether the character has stepped out of the picture (see `stepAside`). */
  private away = false;
  private wholly = false;
  /** A place a step away that the character is asked to stand at (see `stand`), and how far it has turned to it (0 to 1). */
  private post: PlayerStand | null = null;
  private turned = 0;
  /** On the screen where somebody is chosen: how far the one who has been has turned to the doors (0 to 1); null anywhere else. */
  private posing: number | null = null;
  private readonly here = new Vector3();

  constructor(
    private readonly models: Readonly<Record<CharacterModelId, CharacterModel>>,
    definition: CharacterDefinition,
  ) {
    this.root.name = "Player";
    this.root.visible = false;
    this.avatar = this.avatarOf(definition);
    this.root.add(this.avatar.root);
  }

  private avatarOf(definition: CharacterDefinition): CharacterAvatar {
    let avatar = this.avatars.get(definition.id);
    if (!avatar) {
      avatar = new CharacterAvatar(this.models[definition.model], definition);
      this.avatars.set(definition.id, avatar);
    }
    return avatar;
  }

  /** Connects (or disconnects, with null) the collision side. */
  attach(body: CharacterBody | null): void {
    this.body = body;
  }

  listenToZone(listener: (zone: ZoneId | null) => void): void {
    this.zoneListener = listener;
  }

  /**
   * Puts another roster entry on stage, where the last one stood. While somebody is being chosen, whoever comes on stands
   * straight for an instant and then takes their own way of standing (at once, for somebody who asked for less movement).
   */
  cast(definition: CharacterDefinition, calm = false): void {
    const next = this.avatarOf(definition);
    if (next === this.avatar) return;
    this.root.remove(this.avatar.root);
    next.setHeading(this.motor.heading);
    next.setState(this.locomotion.state, true);
    next.setOpacity(1);
    this.root.add(next.root);
    this.avatar = next;
    if (this.posing !== null) this.pose(calm);
  }

  /** Has whoever is on stage stand as somebody who has just been chosen. */
  private pose(immediate: boolean): void {
    this.posing = immediate ? 1 : 0;
    this.avatar.setStance(null, true);
    if (this.avatar.learnStance("casting")) this.avatar.setStance("casting", immediate);
  }

  /**
   * Shows the character sitting in a chair, or — with null — standing where it stood again. Its
   * body stays where it was: only what is drawn of it moves, going out where it stands and
   * coming back seated (it does not walk to the chair: it is the visitor's to walk, and the
   * visitor has asked to sit). A character whose skeleton cannot sit is shown standing by it.
   */
  sit(chair: PlayerSeat | null): void {
    // Asked every frame for as long as the conversation lasts: the same chair is the same request.
    const same =
      chair !== null &&
      this.chair !== null &&
      chair.heading === this.chair.heading &&
      chair.position.every((value, axis) => value === this.chair!.position[axis]);
    if (!same) this.chair = chair;
  }

  /** Whether the character is drawn in its chair, whole: not on its way into it or out. */
  get seated(): boolean {
    return this.sitting !== null && this.sitting === this.chair && this.veil === 1;
  }

  /** How high the top of its head is in the world, in the pose it is in. */
  crown(): number {
    return this.avatar.crown();
  }

  /** Puts what is drawn of the character back on its feet, where its body is. */
  /**
   * Takes the character out of the picture, or lets it back in: it dissolves where it stands and
   * its body stays. For a moment in which the camera looks at something from where the
   * character is (a piece of the sketch room, open): the visitor is then the one looking. `whole` takes its shadow with it:
   * in the lobby the picture has the floor it stands on.
   */
  stepAside(away: boolean, whole = false): void {
    this.away = away;
    if (away) this.wholly = whole;
  }

  /**
   * Asks the character to stand at a place a step from where it is (the Lab's command post, to
   * the side of it, so that the post is seen), or — with null — back where its body is. It walks
   * there: its body stays, as in a chair, and what is drawn of it takes the step.
   */
  stand(post: PlayerStand | null): void {
    this.post = post;
  }

  private unseat(): void {
    this.sitting = null;
    this.chair = null;
    this.post = null;
    this.turned = 0;
    this.veil = 1;
    this.avatar.root.position.set(0, 0, 0);
    this.avatar.setSeat(0);
  }

  /** Stands the character somewhere, at rest. `controlled` decides whether input moves it. */
  place(position: Vec3, heading: number, controlled: boolean): void {
    this.unseat();
    this.controlled = controlled;
    this.motor.reset(heading);
    this.locomotion.reset();
    this.avatar.setState("idle", true);
    this.avatar.setHeading(heading);
    this.avatar.setOpacity(1);
    if (controlled) {
      this.posing = null;
      this.avatar.setStance(null, true);
    } else this.pose(true);
    this.root.visible = true;
    this.body?.teleport(position[0], position[1], position[2]);

    playerLink.position.set(position[0], position[1], position[2]);
    playerLink.heading = heading;
    playerLink.speed = 0;
    playerLink.state = "idle";
    playerLink.strideGait = null;
    playerLink.grounded = true;
    playerLink.onStage = true;
    // The camera is about to be put behind the character (see the rig). Until its next frame
    // says so itself, that is the view the body turns with: not wherever it last looked.
    if (controlled) playerLink.cameraYaw = heading + Math.PI;
    this.reversed = false;
    if (!controlled) playerInput.releaseAll();
    this.zoneListener(controlled ? zoneAt(position[0], position[2], position[1]) : null);
  }

  /**
   * The character reaches out a hand: it has just used what was within reach. It is only a
   * gesture — what happens is decided by whoever called this.
   */
  reach(): void {
    if (this.controlled) this.avatar.gesture("interact");
  }

  /** Makes the character stand still (or lets it go again) without taking it off stage. */
  suspend(suspended: boolean): void {
    if (this.suspended === suspended) return;
    this.suspended = suspended;
    if (suspended) playerInput.releaseAll();
  }

  /** Takes the character off stage (the tour shows the building alone). */
  withdraw(): void {
    this.unseat();
    this.controlled = false;
    this.root.visible = false;
    playerLink.onStage = false;
    clearPresence("player");
    this.zoneListener(null);
  }

  /** One physics step. */
  step(dt: number): void {
    const body = this.body;
    if (!body || !playerLink.onStage) return;
    // Only the visitor's own character turns with the view, and only while it is theirs to move.
    const steered = this.controlled && !this.suspended;
    const intent = steered ? playerInput.movement() : STANDING;
    const desired = this.motor.step(intent, playerLink.cameraYaw, dt, steered);
    const { moved, grounded } = body.move(desired);
    this.motor.resolve(moved, grounded, dt);
  }

  /** One rendered frame: animation, and telling the rest of the game where the player is. */
  frame(delta: number): void {
    if (!playerLink.onStage) return;
    const { motor, avatar } = this;

    // Into a chair, or out of one: the character goes out where it is drawn, is put where it is
    // to be, and comes back.
    const wanted = this.controlled ? this.chair : null;
    if (wanted !== this.sitting) {
      this.veil = Math.max(0, this.veil - delta / VEIL_SECONDS);
      if (this.veil === 0) {
        this.sitting = wanted;
        avatar.setSeat(wanted && avatar.learnToSit(wanted.fit) ? 1 : 0);
        if (!wanted) avatar.root.position.set(0, 0, 0);
      }
    } else if (this.controlled && this.away) this.veil = Math.max(0, this.veil - delta / VEIL_SECONDS);
    else if (this.veil < 1) this.veil = Math.min(1, this.veil + delta / VEIL_SECONDS);
    const seated = this.sitting;
    if (seated) {
      // Where the chair is, from where the body stands: the body has not moved.
      this.root.getWorldPosition(this.here);
      avatar.root.position.set(seated.position[0] - this.here.x, seated.position[1] - this.here.y, seated.position[2] - this.here.z);
    }

    // A step to a place it is asked to stand at, and back: at a walk, turning to it as it goes.
    let stepping = 0;
    let facing = motor.heading;
    if (!seated) {
      const post = this.controlled ? this.post : null;
      const drawn = avatar.root.position;
      let dx = -drawn.x;
      let dz = -drawn.z;
      if (post) {
        this.root.getWorldPosition(this.here);
        dx += post.x - this.here.x;
        dz += post.z - this.here.z;
      }
      const far = Math.hypot(dx, dz);
      if (far > 1e-4) {
        const go = Math.min(far, STEP_SPEED * delta);
        drawn.x += (dx / far) * go;
        drawn.z += (dz / far) * go;
        if (far > 0.04) stepping = STEP_SPEED;
      }
      this.turned = post ? Math.min(1, this.turned + delta * 3) : Math.max(0, this.turned - delta * 3);
      if (post && this.turned > 0) facing = motor.heading + shortestAngle(motor.heading, post.heading) * this.turned * this.turned * (3 - 2 * this.turned);
    }

    if (this.posing !== null) {
      this.posing = Math.min(1, this.posing + delta / TURNS_IN);
      facing += TO_THE_DOORS * this.posing * this.posing * (3 - 2 * this.posing);
    }
    avatar.setHeading(seated ? seated.heading : facing);
    const state = this.locomotion.update(Math.max(motor.speed, stepping), delta);
    avatar.setState(state);
    avatar.update(delta, Math.max(motor.speed, stepping), motor.grounded ? 0 : (this.body?.groundDistance() ?? 0), motor.backward);
    // Only the follow camera gets close enough to matter; composed shots keep their distance.
    if (this.controlled) avatar.setOpacity(closeUpOpacity(playerLink.cameraDistance, playerLink.closeFade ?? undefined) * this.veil);
    avatar.setShadow(this.wholly ? this.veil : 1);

    // The head looks where the view looks, a little ahead of the body: round to it while the
    // body is still turning or is walking sideways, and up or down with the view's tilt. A
    // character that is nobody's to move, or that is being read to by a panel, looks ahead.
    if (this.controlled && !this.suspended) {
      avatar.setLook(
        shortestAngle(motor.heading, playerLink.cameraYaw + Math.PI),
        (playerLink.cameraPitch - REST_PITCH) * HEAD_FOLLOWS_TILT,
      );
    } else {
      avatar.setLook(0, 0);
    }
    if (avatar.gesturing && motor.speed > GESTURE_HOLDS_BELOW) avatar.dropGesture();

    this.root.getWorldPosition(playerLink.position);
    playerLink.heading = motor.heading;
    playerLink.speed = motor.speed;
    playerLink.grounded = motor.grounded;
    playerLink.state = state;
    // Feet are counted as the cycle goes round. Walking backwards it goes round the other way,
    // so its mirror image is what is published; and on the frame the direction changes nothing
    // is, so that the jump from one to the other is not heard as feet landing.
    const stride = avatar.stride;
    const turnedRound = motor.backward !== this.reversed;
    this.reversed = motor.backward;
    playerLink.strideGait = stride === null || state === "idle" || turnedRound ? null : state;
    playerLink.stridePhase = stride === null ? 0 : motor.backward ? 1 - stride : stride;

    const { x, y, z } = playerLink.position;
    setPresence("player", x, y, z);
    if (this.controlled) this.zoneListener(zoneAt(x, z, y));
  }

  dispose(): void {
    this.withdraw();
    this.body = null;
    for (const avatar of this.avatars.values()) avatar.dispose();
    this.avatars.clear();
    this.root.removeFromParent();
  }
}
