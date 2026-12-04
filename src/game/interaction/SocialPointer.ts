import { Vector3, type Camera } from "three";
import type { NetworkId } from "@/data/social";
import { isNetworkId } from "@/data/social";
import type { PlaceId } from "@/game/world/places";
import type { Interactable } from "./interactables";
import { pointedAt, pointing } from "./pointing";

/** A thing a finger tapped stays pointed at until the visitor has walked this far (metres). */
const LET_GO = 1.6;
/**
 * A thing the mouse has just left stays pointed at for this long (seconds): the time a hand
 * takes to go from the thing to the card that says where it leads, across whatever is between.
 */
const LINGER = 0.7;

/**
 * What shows, in the scene, which social object is offered and that one was used: the tokens of
 * the office (the one offered turns to the visitor and takes its network's own colour).
 */
export interface SocialSigns {
  setHot(network: NetworkId | null): void;
  pulse(network: NetworkId): void;
  update(delta: number): void;
}

const networkOf = (target: Interactable | null): NetworkId | null =>
  target?.kind === "social" && isNetworkId(target.slug) ? target.slug : null;

/**
 * Works out, once a frame, which social object the visitor is pointing at, and keeps the
 * scene's side of it: the thing's own answer, the cursor over it, what happens when it is used.
 * A class, so that the component that hosts it mutates nothing of its own.
 */
export class SocialPointer {
  private readonly origin = new Vector3();
  private readonly direction = new Vector3();
  /** What a finger tapped, and where the visitor stood when it did. */
  private tapped: Interactable | null = null;
  private readonly tappedFrom = { x: 0, z: 0 };
  /** What the mouse was last over, and how much longer it stays pointed at. */
  private left: Interactable | null = null;
  private lingering = 0;
  /** How many openings the scene has answered. */
  private answered: number;
  private cursor = false;

  constructor(opened: number) {
    this.answered = opened;
  }

  /** The thing under a point of the screen (-1..1 both ways, y up), or null. */
  private cast(place: PlaceId, camera: Camera, at: { x: number; y: number }, feet: { x: number; z: number }): Interactable | null {
    this.origin.setFromMatrixPosition(camera.matrixWorld);
    this.direction.set(at.x, at.y, 0.5).unproject(camera).sub(this.origin);
    const hit = pointedAt(place, [this.origin.x, this.origin.y, this.origin.z], [this.direction.x, this.direction.y, this.direction.z], feet);
    return hit?.target ?? null;
  }

  /**
   * What is pointed at this frame: the thing under a free mouse (and for a moment after the
   * mouse has left it), or the thing a finger last tapped. `current` is what was pointed at a
   * frame ago: it is kept while the mouse is on its card.
   */
  resolve(place: PlaceId, camera: Camera, feet: { x: number; z: number }, current: Interactable | null, delta: number): Interactable | null {
    const held = document.pointerLockElement !== null;
    if (pointing.tap) {
      this.tapped = held ? null : this.cast(place, camera, pointing.tap, feet);
      this.tappedFrom.x = feet.x;
      this.tappedFrom.z = feet.z;
      pointing.tap = null;
    }
    let pointed: Interactable | null = null;
    let under: Interactable | null = null;
    if (!held && pointing.at) {
      this.tapped = null;
      if (pointing.onCard && current) {
        // On the card: the thing it speaks for stays, for as long as the mouse is there.
        pointed = current;
        this.left = current;
        this.lingering = LINGER;
      } else {
        under = this.cast(place, camera, pointing.at, feet);
        if (under) {
          this.left = under;
          this.lingering = LINGER;
        } else {
          this.lingering -= delta;
          if (this.lingering <= 0 || this.left?.place !== place) this.left = null;
        }
        pointed = under ?? this.left;
      }
    } else {
      this.left = null;
      if (this.tapped) {
        const walked = Math.hypot(feet.x - this.tappedFrom.x, feet.z - this.tappedFrom.z);
        if (held || this.tapped.place !== place || walked > LET_GO) this.tapped = null;
        pointed = this.tapped;
      }
    }
    // A click uses what is under the pointer itself; the card shows what is pointed at.
    pointing.hovered = under;
    pointing.shown = pointed;
    return pointed;
  }

  /**
   * The scene's side of a frame. `offered` is the social object the interface is offering —
   * pointed at, or within reach — or null; `opened` is how many have been opened so far, and
   * `last` the one opened last.
   * @returns true on the frame a thing was opened: the visitor's character reaches for it
   */
  show(
    marks: SocialSigns | null,
    canvas: HTMLElement,
    offered: Interactable | null,
    pointed: Interactable | null,
    opened: number,
    last: Interactable | null,
    delta: number,
  ): boolean {
    // A hand over a thing that can be clicked: only a free mouse has one to show, and only
    // while it is on the thing itself.
    const cursor = pointed !== null && pointing.hovered !== null && document.pointerLockElement === null;
    if (cursor !== this.cursor) {
      this.cursor = cursor;
      canvas.style.cursor = cursor ? "pointer" : "";
    }
    marks?.setHot(networkOf(offered));
    const used = opened !== this.answered;
    if (used) {
      this.answered = opened;
      const network = networkOf(last);
      if (network) marks?.pulse(network);
    }
    marks?.update(delta);
    return used;
  }

  /** Nothing can be pointed at now (a panel is open, a lift is moving, nobody is playing). */
  rest(marks: SocialSigns | null, canvas: HTMLElement, opened: number, delta: number): void {
    this.tapped = null;
    this.left = null;
    pointing.tap = null;
    pointing.hovered = null;
    pointing.shown = null;
    this.show(marks, canvas, null, null, opened, null, delta);
  }
}
