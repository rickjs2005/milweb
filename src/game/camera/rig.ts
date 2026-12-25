import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { playerInput } from "@/game/input/InputState";
import { playerLink } from "@/game/player/link";
import { PLAYER_MOTOR } from "@/game/player/motor";
import { clearPresence, setPresence } from "@/game/world/presence";
import { CinematicDirector, type DirectorOptions } from "./director";
import { FollowCamera, widening, type ObstructionQuery } from "./follow";
import { verticalFov } from "./framing";
import { cameraSeat } from "./seatView";
import { cameraCompose, type Composition } from "./compose";
import { openingLeft, plazaOpening, PLAZA_PITCH } from "./arrival";
import type { Shot } from "./shots";

/** How far the view leans towards the pointer, as a fraction of the distance to the target. */
const PARALLAX = { x: 0.03, y: 0.016 };
const LEAN_DAMPING = 2.2;
/** Vertical field of view of the third-person camera at 16:9. */
export const FOLLOW_FOV = 46;
/** How quickly the view opens for a run and closes again (1 / seconds): felt, not watched. */
const WIDENING_DAMPING = 3;
/** How long the camera takes to sit down in a conversation's view, and to get up again (seconds). */
const SEAT_SECONDS = 1.7;
/** How long the camera takes to go to a composition asked of it (compose.ts). */
const COMPOSE_SECONDS = 1.3;
/** How far the visitor walks on from where the camera was composed before its aim goes back to them (metres). */
const COMPOSE_HOLD = 2.5;
/** Seated, the camera is not behind the character: it is not what decides how solid the character is drawn. */
const SEATED_DISTANCE = 6;

/** Further out than this on the plaza (metres before the glass), somebody has just arrived and has the building ahead of them. */
const PLAZA_FROM = 20;

type Mode = "cinematic" | "follow";

/**
 * Owns the camera. Two things can drive it — the cinematic director (composed shots) and the
 * third-person follow camera — and the rig turns whichever is in charge into the actual
 * camera transform. Changes of hands happen behind the curtain, so there is no blend to see.
 */
export class CameraRigController {
  private readonly director: CinematicDirector;
  private readonly follow = new FollowCamera();
  private mode: Mode = "cinematic";
  private reducedMotion = false;
  /** True when the camera itself stands in for a visitor (the tour): doors react to it. */
  private cameraIsPresence = false;
  /** The follow camera still has to be put behind the character (on its next frame). */
  private snapPending = false;
  /** Play has just begun, on the plaza: the picture it begins with (arrival.ts), where from, and how far the visitor has gone since. */
  private arriving = false;
  private readonly arrivedAt = { x: 0, z: 0, walked: 0 };
  /** Degrees the view is open beyond FOLLOW_FOV right now, for a run. */
  private wide = 0;
  /** How far the camera has gone from behind the character to a conversation's view: 0..1. */
  private seated = 0;
  private readonly seat = { position: new Vector3(), target: new Vector3(), fov: FOLLOW_FOV, exact: false, seconds: SEAT_SECONDS as number };
  /** A composition the follow camera is going to (compose.ts): from where it was, how far along; null when none. */
  private composing: { from: Composition; to: Composition; along: number } | null = null;
  /** Where the visitor stood when the camera was last composed: walked on from, its aim goes back to them. */
  private readonly composedAt = { x: 0, z: 0 };

  private readonly lean = { x: 0, y: 0 };
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly aim = new Vector3();
  private readonly pose = { position: new Vector3(), target: new Vector3() };
  /** What stops the follow camera where there is a narrow way in: the building, and the way in itself. */
  private readonly clearance: ObstructionQuery = (origin, direction, max) => {
    const { sight, passage } = playerLink;
    const reach = sight ? sight(origin, direction, max) : max;
    return passage ? Math.min(reach, passage(origin, direction, max)) : reach;
  };

  constructor(first: Shot) {
    this.director = new CinematicDirector(first);
  }

  /** Hands the camera to the director, playing `shot` from its first frame. */
  enterCinematic(shot: Shot, options: DirectorOptions & { cameraIsPresence: boolean }): void {
    this.mode = "cinematic";
    this.reducedMotion = options.reducedMotion;
    this.cameraIsPresence = options.cameraIsPresence;
    if (!options.cameraIsPresence) clearPresence("camera");
    this.director.begin(shot, options);
  }

  /** Cuts to another shot while the director is in charge. */
  showShot(shot: Shot): void {
    this.director.show(shot);
  }

  /** Before anything plays: put the camera on a shot's first frame. */
  rest(shot: Shot): void {
    this.director.stop();
    this.director.show(shot);
  }

  /**
   * Hands the camera to the third-person follow, starting right behind the character. The
   * snap happens on the next frame: by then the character has been put where play begins,
   * whichever of the two heard about the change first.
   */
  enterFollow(reducedMotion = false): void {
    this.mode = "follow";
    this.reducedMotion = reducedMotion;
    this.cameraIsPresence = false;
    clearPresence("camera");
    this.director.stop();
    this.snapPending = true;
    this.arriving = true;
  }

  /** Writes this frame's camera. `pointer` is in -1..1 on both axes. */
  update(camera: PerspectiveCamera, pointer: { x: number; y: number }, aspect: number, delta: number): void {
    let fov: number;
    /** A lens given for this very picture, when a seat gives one: used as it is. */
    let lens: number | null = null;

    if (this.mode === "follow") {
      if (this.snapPending || playerLink.cameraSnap) {
        this.snapPending = false;
        playerLink.cameraSnap = false;
        this.follow.snapBehind(playerLink.position, playerLink.heading, playerLink.cameraSnapPitch ?? undefined, playerLink.cameraSnapTurn ?? 0);
        // From the choosing of a character, on the plaza: the whole building first. From a lift, or anywhere else, as ever.
        const { x, z } = playerLink.position;
        this.arriving = this.arriving && playerLink.cameraSnapPitch === null && playerLink.cameraSnapTurn === null && z > PLAZA_FROM;
        if (this.arriving) {
          this.follow.pitch = PLAZA_PITCH;
          this.arrivedAt.x = x;
          this.arrivedAt.z = z;
          this.arrivedAt.walked = 0;
          this.follow.open(plazaOpening(aspect));
          this.follow.settle();
        }
        playerLink.cameraSnapPitch = null;
        playerLink.cameraSnapTurn = null;
        // Put behind the character anew: no composition is under way, and nobody has touched it yet.
        this.composing = null;
        cameraCompose.request = null;
        cameraCompose.touched = false;
        // Whatever the pointer did during the change of hands is not a camera command.
        playerInput.takeLook();
        playerInput.takeZoom();
      }
      // In a conversation the camera has a view of its own to sit in (see seatView.ts), and what
      // the pointer does is not for it; out of one, it is the visitor's to turn.
      const view = cameraSeat.view;
      const look = playerInput.takeLook();
      const zoom = playerInput.takeZoom();
      if (!view) {
        this.follow.orbit(look.x, look.y);
        this.follow.zoom(zoom);
      }
      // The camera is the visitor's: the first move of it ends a composition under way, where it is.
      if (look.x !== 0 || look.y !== 0 || zoom !== 0) {
        cameraCompose.touched = true;
        this.composing = null;
      }
      const asked = cameraCompose.request;
      if (asked) {
        cameraCompose.request = null;
        // The short way round to the yaw asked for.
        const turn = Math.atan2(Math.sin(asked.yaw - this.follow.yaw), Math.cos(asked.yaw - this.follow.yaw));
        this.composing = {
          from: { yaw: this.follow.yaw, pitch: this.follow.pitch, distance: this.follow.distance, lift: this.follow.lift, whole: false },
          to: { ...asked, yaw: this.follow.yaw + turn },
          along: this.reducedMotion ? 1 : 0,
        };
      }
      const composing = this.composing;
      if (composing) {
        composing.along = Math.min(1, composing.along + delta / COMPOSE_SECONDS);
        const t = MathUtils.smootherstep(composing.along, 0, 1);
        this.follow.yaw = MathUtils.lerp(composing.from.yaw, composing.to.yaw, t);
        this.follow.pitch = MathUtils.lerp(composing.from.pitch, composing.to.pitch, t);
        this.follow.distance = MathUtils.lerp(composing.from.distance, composing.to.distance, t);
        this.follow.lift = MathUtils.lerp(composing.from.lift, composing.to.lift, t);
        this.composedAt.x = playerLink.position.x;
        this.composedAt.z = playerLink.position.z;
        if (composing.along >= 1) this.composing = null;
      } else if (this.follow.lift !== 0) {
        // A composition is for standing and looking: a few steps on, the camera aims at the visitor again.
        const walked = Math.hypot(playerLink.position.x - this.composedAt.x, playerLink.position.z - this.composedAt.z);
        if (walked > COMPOSE_HOLD) {
          this.follow.lift = this.reducedMotion ? 0 : MathUtils.damp(this.follow.lift, 0, 1.6, delta);
          if (Math.abs(this.follow.lift) < 0.004) this.follow.lift = 0;
        }
      }
      if (this.arriving) {
        // By how far they have gone, and never back: whoever turns round does not push the camera away from them again.
        const { x, z } = playerLink.position;
        this.arrivedAt.walked = Math.max(this.arrivedAt.walked, Math.hypot(x - this.arrivedAt.x, z - this.arrivedAt.z));
        const left = openingLeft(this.arrivedAt.walked);
        this.follow.open(this.follow.opened && left > 0 ? plazaOpening(aspect) : null, left);
        this.arriving = this.follow.opened;
      }
      this.follow.local = playerLink.cameraLocal;
      this.follow.update(playerLink.position, delta, playerLink.passage ? this.clearance : playerLink.sight, this.pose);
      playerLink.cameraLift = this.follow.lift;
      playerLink.cameraYaw = this.follow.yaw;
      playerLink.cameraPitch = this.follow.height;
      playerLink.cameraDistance = this.follow.actualDistance;
      playerLink.cameraWanted = this.follow.distance;

      // A run opens the view a little; somebody who asked for less motion keeps one view.
      const open = this.reducedMotion ? 0 : widening(playerLink.speed, PLAYER_MOTOR.walkSpeed, PLAYER_MOTOR.runSpeed);
      this.wide = MathUtils.damp(this.wide, open, WIDENING_DAMPING, delta);
      fov = FOLLOW_FOV + this.wide + this.follow.widened;

      if (view) {
        // From another seat, one that says how long it takes is gone over to: most of the way in that time, with no cut.
        const over = view.seconds !== undefined && this.seated > 0 && !this.reducedMotion ? 1 - Math.exp((-3.6 * delta) / view.seconds) : 1;
        this.seat.position.lerp(this.aim.fromArray(view.position), over);
        this.seat.target.lerp(this.aim.fromArray(view.target), over);
        this.seat.fov = MathUtils.lerp(this.seat.fov, view.fov, over);
        this.seat.exact = view.exact === true;
        this.seat.seconds = view.seconds ?? SEAT_SECONDS;
      }
      const towards = view ? 1 : 0;
      if (this.seated !== towards) {
        const step = this.reducedMotion ? 1 : delta / this.seat.seconds;
        this.seated = towards > this.seated ? Math.min(1, this.seated + step) : Math.max(0, this.seated - step);
      }
      if (this.seated > 0) {
        // From behind the character to the seat and back along the straight line between them,
        // slowly at both ends: one move, no cut.
        const along = MathUtils.smootherstep(this.seated, 0, 1);
        this.pose.position.lerp(this.seat.position, along);
        this.pose.target.lerp(this.seat.target, along);
        // A seat that gives its lens for this very picture is not widened again for a narrow screen.
        if (this.seat.exact) lens = MathUtils.lerp(verticalFov(fov, aspect), this.seat.fov, along);
        else fov = MathUtils.lerp(fov, this.seat.fov, along);
        playerLink.cameraDistance = MathUtils.lerp(playerLink.cameraDistance, SEATED_DISTANCE, along);
      }
      camera.position.copy(this.pose.position);
      camera.lookAt(this.pose.target);
    } else {
      this.director.setAspect(aspect);
      const { position, target } = this.director.pose;
      fov = this.director.pose.fov;

      this.lean.x = MathUtils.damp(this.lean.x, this.reducedMotion ? 0 : pointer.x, LEAN_DAMPING, delta);
      this.lean.y = MathUtils.damp(this.lean.y, this.reducedMotion ? 0 : pointer.y, LEAN_DAMPING, delta);

      camera.position.copy(position);
      camera.lookAt(target);
      // Lean the aim, not the position: the composition shifts a little, the horizon stays level.
      const distance = position.distanceTo(target);
      this.right.setFromMatrixColumn(camera.matrixWorld, 0);
      this.up.setFromMatrixColumn(camera.matrixWorld, 1);
      this.aim
        .copy(target)
        .addScaledVector(this.right, this.lean.x * PARALLAX.x * distance)
        .addScaledVector(this.up, this.lean.y * PARALLAX.y * distance);
      camera.lookAt(this.aim);

      if (this.cameraIsPresence) setPresence("camera", position.x, position.y, position.z);
    }

    const nextFov = lens ?? verticalFov(fov, aspect);
    if (Math.abs(camera.fov - nextFov) > 0.01) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  dispose(): void {
    this.director.dispose();
    clearPresence("camera");
  }
}
