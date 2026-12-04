import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { playerInput } from "@/game/input/InputState";
import { playerLink } from "@/game/player/link";
import { PLAYER_MOTOR } from "@/game/player/motor";
import { clearPresence, setPresence } from "@/game/world/presence";
import { CinematicDirector, type DirectorOptions } from "./director";
import { FollowCamera, widening } from "./follow";
import { verticalFov } from "./framing";
import { cameraSeat } from "./seatView";
import type { Shot } from "./shots";

/** How far the view leans towards the pointer, as a fraction of the distance to the target. */
const PARALLAX = { x: 0.03, y: 0.016 };
const LEAN_DAMPING = 2.2;
/** Vertical field of view of the third-person camera at 16:9. */
const FOLLOW_FOV = 46;
/** How quickly the view opens for a run and closes again (1 / seconds): felt, not watched. */
const WIDENING_DAMPING = 3;
/** How long the camera takes to sit down in a conversation's view, and to get up again (seconds). */
const SEAT_SECONDS = 1.7;
/** Seated, the camera is not behind the character: it is not what decides how solid the character is drawn. */
const SEATED_DISTANCE = 6;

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
  /** Degrees the view is open beyond FOLLOW_FOV right now, for a run. */
  private wide = 0;
  /** How far the camera has gone from behind the character to a conversation's view: 0..1. */
  private seated = 0;
  private readonly seat = { position: new Vector3(), target: new Vector3(), fov: FOLLOW_FOV };

  private readonly lean = { x: 0, y: 0 };
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly aim = new Vector3();
  private readonly pose = { position: new Vector3(), target: new Vector3() };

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
  }

  /** Writes this frame's camera. `pointer` is in -1..1 on both axes. */
  update(camera: PerspectiveCamera, pointer: { x: number; y: number }, aspect: number, delta: number): void {
    let fov: number;

    if (this.mode === "follow") {
      if (this.snapPending || playerLink.cameraSnap) {
        this.snapPending = false;
        playerLink.cameraSnap = false;
        this.follow.snapBehind(playerLink.position, playerLink.heading, playerLink.cameraSnapPitch ?? undefined);
        playerLink.cameraSnapPitch = null;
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
      this.follow.update(playerLink.position, delta, playerLink.sight, this.pose);
      playerLink.cameraYaw = this.follow.yaw;
      playerLink.cameraPitch = this.follow.pitch;
      playerLink.cameraDistance = this.follow.actualDistance;
      playerLink.cameraWanted = this.follow.distance;

      // A run opens the view a little; somebody who asked for less motion keeps one view.
      const open = this.reducedMotion ? 0 : widening(playerLink.speed, PLAYER_MOTOR.walkSpeed, PLAYER_MOTOR.runSpeed);
      this.wide = MathUtils.damp(this.wide, open, WIDENING_DAMPING, delta);
      fov = FOLLOW_FOV + this.wide;

      if (view) {
        this.seat.position.fromArray(view.position);
        this.seat.target.fromArray(view.target);
        this.seat.fov = view.fov;
      }
      const towards = view ? 1 : 0;
      if (this.seated !== towards) {
        const step = this.reducedMotion ? 1 : delta / SEAT_SECONDS;
        this.seated = towards > this.seated ? Math.min(1, this.seated + step) : Math.max(0, this.seated - step);
      }
      if (this.seated > 0) {
        // From behind the character to the seat and back along the straight line between them,
        // slowly at both ends: one move, no cut.
        const along = MathUtils.smootherstep(this.seated, 0, 1);
        this.pose.position.lerp(this.seat.position, along);
        this.pose.target.lerp(this.seat.target, along);
        fov = MathUtils.lerp(fov, this.seat.fov, along);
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

    const nextFov = verticalFov(fov, aspect);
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
