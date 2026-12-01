import type { Object3D } from "three";
import { floorById, type PlaceId } from "./places";

/**
 * What can be seen from where. Two groups of the scene are only sometimes on stage: everything
 * that is on the ground (the building, its trees, the people in the lobby), and the sky with
 * the city under it — which is on the ground too, and in the window of a floor that has one.
 * On a floor without a window neither is drawn at all.
 *
 * The groups belong to React (they are JSX); this only holds them and flips their visibility,
 * always in the dark, behind the curtain.
 */
export class PlaceStage {
  private ground: Object3D | null = null;
  private sky: Object3D | null = null;
  private place: PlaceId = "ground";

  /** Callback refs for the two groups. */
  readonly attachGround = (group: Object3D | null): void => {
    this.ground = group;
    this.apply();
  };

  readonly attachSky = (group: Object3D | null): void => {
    this.sky = group;
    this.apply();
  };

  /** Shows what can be seen from a place and hides the rest. */
  show(place: PlaceId): void {
    this.place = place;
    this.apply();
  }

  private apply(): void {
    const onGround = this.place === "ground";
    if (this.ground) this.ground.visible = onGround;
    if (this.sky) this.sky.visible = onGround || floorById(this.place as Exclude<PlaceId, "ground">).window;
  }
}
