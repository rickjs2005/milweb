import { Vector3 } from "three";
import type { CameraLocal, CloseFade, ObstructionQuery } from "@/game/camera/follow";

/**
 * The few facts the player and the camera need from each other, shared without either
 * knowing how the other works. Written every frame; never drives React.
 */
export const playerLink = {
  /** The character's feet, as drawn this frame (interpolated between physics steps). */
  position: new Vector3(),
  /** Direction the character faces: 0 is +z. */
  heading: Math.PI,
  /** Ground speed in metres per second. */
  speed: 0,
  grounded: true,
  /** Which locomotion cycle is playing. */
  state: "idle" as "idle" | "walk" | "run",
  /** The cycle the legs are in, or null while standing, and where in it they are (0..1). */
  strideGait: null as "walk" | "run" | null,
  stridePhase: 0,
  /** True while a character is on stage (it may still be standing there uncontrolled). */
  onStage: false,
  /** Yaw of the follow camera; movement input is relative to it. */
  cameraYaw: 0,
  cameraPitch: 0,
  /** How far the follow camera sits from the character this frame: up close, the character thins out. */
  cameraDistance: 0,
  /** How far the visitor asked for (the camera pulls in when something is in the way). */
  cameraWanted: 0,
  /**
   * Set by whoever moved the character somewhere else at once (a ride in the lift): the follow
   * camera puts itself straight behind it on its next frame and clears the flag.
   */
  cameraSnap: false,
  /** The pitch the next snap takes, in radians; null for the camera's usual one. Read once. */
  cameraSnapPitch: null as number | null,
  /** How far round the character from straight behind the next snap puts the camera, in radians; null for none. Read once. */
  cameraSnapTurn: null as number | null,
  /** How far over the character's shoulders the follow camera aims this frame (metres): see FollowCamera.lift. */
  cameraLift: 0,
  /** Where a floor asks for its own: between which distances of the camera the character thins out (camera/follow.ts, closeUpOpacity); null for the usual. */
  closeFade: null as CloseFade | null,
  /** Where a floor asks for it: its touch on the follow camera where the visitor stands (camera/follow.ts, CameraLocal); null for none. */
  cameraLocal: null as CameraLocal | null,
  /** Line-of-sight test against the physics world; null until physics is up. */
  sight: null as ObstructionQuery | null,
  /**
   * What a narrow way in counts for, on the ground: how near the follow camera comes to go through the lobby's doorway with
   * the visitor (world/lobby/plan.ts, doorwayReach). Asked like `sight`, and with it; null where there is none.
   */
  passage: null as ObstructionQuery | null,
};
