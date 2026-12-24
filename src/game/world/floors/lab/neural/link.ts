import type { SeenMark } from "./NeuralCore";
import { HAND } from "./plan";

/**
 * What passes between the Neural Core and its interface on every frame, with no React in between: how
 * far the hand has turned it and how near it is seen, one way; where the lights of the six projects
 * are on the screen, the other. The interface lays its targets on them as the picture is drawn
 * (`onPicture`), so they never lag behind it and nothing asks for a frame of its own.
 */
export const neuralLink = {
  /** Turned by hand from how it stands, in radians; and how many times as near as it is framed. The interface writes them. */
  yaw: 0,
  pitch: 0,
  zoom: 1,
  /** Whether it has been turned or asked about since the page was opened: how it is used is said until then, and not every time it is come back to. */
  used: false,
  /** The interface, told of the projects' lights each time the picture is drawn; null while it is not open. */
  onPicture: null as ((marks: readonly SeenMark[]) => void) | null,
  /** How far the core has to be turned for a project's light to face the visitor (its place in the catalogue): the scene answers. Null when it is seen already, or has none. */
  turnFor: null as ((mark: number) => number | null) | null,
  /**
   * What the scene has, for tests and tools (`data-neural` on the HUD):
   * "shape>next:progress:fall:points:sparks:greetings:made shapes:sampled or drawn".
   */
  report: "",
};

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The visitor's hand on it, kept to what the hall leaves free (plan.ts, HAND): the pixels it was dragged, how many times nearer it is brought, how near, and which way it is to face. */
export const hand = {
  turn(dx: number, dy: number): void {
    neuralLink.yaw += dx * HAND.turn;
    neuralLink.pitch = within(neuralLink.pitch + dy * HAND.turn, -HAND.pitch, HAND.pitch);
  },
  nearer(times: number): void {
    neuralLink.zoom = within(neuralLink.zoom * times, HAND.far, HAND.near);
  },
  bring(zoom: number): void {
    neuralLink.zoom = within(zoom, HAND.far, HAND.near);
  },
  face(yaw: number): void {
    neuralLink.yaw = yaw;
  },
  /** It has been used: it need not be said how again. */
  learnt(): void {
    neuralLink.used = true;
  },
};

/** Back to how it stands, seen as it is framed. */
export function resetHand(): void {
  neuralLink.yaw = 0;
  neuralLink.pitch = 0;
  neuralLink.zoom = 1;
}

/** Whether the hand has moved it from there. */
export const handled = (): boolean => Math.abs(neuralLink.yaw) > 0.02 || Math.abs(neuralLink.pitch) > 0.02 || Math.abs(neuralLink.zoom - 1) > 0.02;
