import type { Ball, Collider, KinematicCharacterController, Ray, RigidBody, World } from "@dimforge/rapier3d-compat";
import type { Vector3 } from "three";
import type { ObstructionQuery } from "@/game/camera/follow";
import type { CharacterBody } from "@/game/player/PlayerSystem";
import type { Displacement } from "@/game/player/motor";
import { SIGHT_GROUPS } from "./groups";

type Point = { x: number; y: number; z: number };
/** The little that is needed from the Rapier module itself (the physics provider hands it over). */
type RapierModule = { Ray: new (origin: Point, dir: Point) => Ray; Ball: new (radius: number) => Ball };

/**
 * Capsule that stands in for the character, in metres. `skin` is the gap the controller keeps
 * between the capsule and anything it touches; whoever builds the collider raises it by the
 * same amount, so the body's origin — the feet — rests on the ground itself.
 */
export const CHARACTER_CAPSULE = { radius: 0.32, height: 1.7, skin: 0.02 } as const;

const DOWN = { x: 0, y: -1, z: 0 };
const UNROTATED = { x: 0, y: 0, z: 0, w: 1 };
/** How far below the feet the controller still takes the ground to be the ground (metres). */
const SNAP_TO_GROUND = 0.35;
/**
 * Air under a grounded capsule that is not worth correcting (metres). Rapier calls a body
 * grounded with several centimetres of air under it; see `move`.
 */
const SETTLE_SLACK = 0.004;
/**
 * The camera's body, as far as the world is concerned: a ball this big. Wider than the near
 * plane's reach, so a wall passed at a shallow angle never cuts into the picture.
 */
const CAMERA_RADIUS = 0.2;

/**
 * The character's presence in the Rapier world: a kinematic capsule moved by Rapier's
 * character controller, which slides it along walls, walks it up the ramp and keeps it on
 * the ground. Also answers the camera's line-of-sight question, since it knows the world.
 */
export class RapierCharacterBody implements CharacterBody {
  private readonly controller: KinematicCharacterController;
  private readonly ray: Ray;
  private readonly cameraBody: Ball;

  constructor(
    rapier: RapierModule,
    private readonly world: World,
    private readonly body: RigidBody,
    private readonly collider: Collider,
  ) {
    const controller = world.createCharacterController(CHARACTER_CAPSULE.skin);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.setApplyImpulsesToDynamicBodies(false);
    controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((60 * Math.PI) / 180);
    // Small lips only: thresholds and sills. Nothing knee-high is climbable.
    controller.enableAutostep(0.14, 0.2, false);
    controller.enableSnapToGround(SNAP_TO_GROUND);
    this.controller = controller;
    this.ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, DOWN);
    this.cameraBody = new rapier.Ball(CAMERA_RADIUS);
  }

  move(desired: Displacement): { moved: Displacement; grounded: boolean } {
    this.controller.computeColliderMovement(this.collider, desired);
    const computed = this.controller.computedMovement();
    const moved = { x: computed.x, y: computed.y, z: computed.z };
    const grounded = this.controller.computedGrounded();
    // A grounded body is asked for no vertical movement (see PlayerMotor), and the controller
    // calls it grounded with centimetres of air under it. Walked down the stairs' ramp, it left
    // the ramp in the air at every step and reached the plaza a hand above it, to stay there.
    // So what air there is under a grounded capsule, where this step ends, is closed.
    if (grounded) moved.y -= this.airUnder(moved);
    const at = this.body.translation();
    this.body.setNextKinematicTranslation({ x: at.x + moved.x, y: at.y + moved.y, z: at.z + moved.z });
    return { moved, grounded };
  }

  /** The air under the capsule once it has moved by `step`, beyond the gap it always keeps. */
  private airUnder(step: Displacement): number {
    const centre = this.collider.translation();
    const hit = this.world.castShape(
      { x: centre.x + step.x, y: centre.y + step.y, z: centre.z + step.z },
      this.collider.rotation(),
      DOWN,
      this.collider.shape,
      0,
      SNAP_TO_GROUND,
      true,
      undefined,
      undefined,
      this.collider,
      this.body,
    );
    if (!hit) return 0;
    const air = hit.time_of_impact - CHARACTER_CAPSULE.skin;
    return air > SETTLE_SLACK ? air : 0;
  }

  teleport(x: number, y: number, z: number): void {
    const at = { x, y, z };
    this.body.setTranslation(at, true);
    this.body.setNextKinematicTranslation(at);
  }

  groundDistance(): number {
    const at = this.body.translation();
    this.ray.origin = { x: at.x, y: at.y + 0.2, z: at.z };
    this.ray.dir = DOWN;
    const hit = this.world.castRay(this.ray, 30, true, undefined, undefined, this.collider, this.body);
    return hit ? Math.max(0, hit.timeOfImpact - 0.2) : 0;
  }

  /**
   * How far the camera can back away from `origin` along `direction`: its ball is swept
   * through the world, ignoring glass. Something it already touches at the start does not
   * stop it, as long as the sweep leads away from it.
   */
  readonly sight: ObstructionQuery = (origin: Vector3, direction: Vector3, maxDistance: number): number => {
    const hit = this.world.castShape(
      { x: origin.x, y: origin.y, z: origin.z },
      UNROTATED,
      { x: direction.x, y: direction.y, z: direction.z },
      this.cameraBody,
      0,
      maxDistance,
      false,
      undefined,
      SIGHT_GROUPS,
      this.collider,
      this.body,
    );
    return hit ? hit.time_of_impact : maxDistance;
  };

  dispose(): void {
    this.world.removeCharacterController(this.controller);
  }
}
