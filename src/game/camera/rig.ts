import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { playerInput } from "@/game/input/InputState";
import { playerLink } from "@/game/player/link";
import { PLAYER_MOTOR } from "@/game/player/motor";
import { clearPresence, setPresence } from "@/game/world/presence";
import { CinematicDirector, type DirectorOptions } from "./director";
import { FollowCamera, widening } from "./follow";
import { verticalFov } from "./framing";
import type { Shot } from "./shots";

/** How far the view leans towards the pointer, as a fraction of the distance to the target. */
const PARALLAX = { x: 0.03, y: 0.016 };
const LEAN_DAMPING = 2.2;
/** Vertical field of view of the third-person camera at 16:9. */
const FOLLOW_FOV = 46;
/** How quickly the view opens for a run and closes again (1 / seconds): felt, not watched. */
const WIDENING_DAMPING = 3;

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
      const look = playerInput.takeLook();
      this.follow.orbit(look.x, look.y);
      this.follow.zoom(playerInput.takeZoom());
      this.follow.update(playerLink.position, delta, playerLink.sight, this.pose);
      playerLink.cameraYaw = this.follow.yaw;
      playerLink.cameraPitch = this.follow.pitch;
      playerLink.cameraDistance = this.follow.actualDistance;
      playerLink.cameraWanted = this.follow.distance;

      camera.position.copy(this.pose.position);
      camera.lookAt(this.pose.target);
      // A run opens the view a little; somebody who asked for less motion keeps one view.
      const open = this.reducedMotion ? 0 : widening(playerLink.speed, PLAYER_MOTOR.walkSpeed, PLAYER_MOTOR.runSpeed);
      this.wide = MathUtils.damp(this.wide, open, WIDENING_DAMPING, delta);
      fov = FOLLOW_FOV + this.wide;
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
