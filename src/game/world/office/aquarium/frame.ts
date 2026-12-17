import type { SeatView } from "@/game/camera/seatView";
import type { FloorAquarium } from "@/game/world/places";

/**
 * The aquarium's numbers, worked out once from the layout: where the glass and the water are in
 * the world, and the frame the reef is built in.
 *
 * The reef's own frame has its origin in the middle of the water's floor (the top of the bottom
 * glass): x runs across the tank, z along it, y up. A tank whose length runs along the world's x
 * is the same reef turned a quarter about y (local z is then world +x).
 */

/** A box in the world, axis by axis. */
export interface Span {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;
}

export interface TankFrame {
  /** The glass, outside: from the mat up to its top edge. */
  readonly glass: Span;
  /** The water, inside the glass: from the bottom glass up to the water's level. */
  readonly water: Span;
  /** The reef's origin in the world: the middle of the water's floor. */
  readonly origin: { readonly x: number; readonly y: number; readonly z: number };
  /** Whether the tank's length runs along the world's x (the reef is then turned a quarter). */
  readonly alongX: boolean;
  /** The water across, along and from floor to level (metres). */
  readonly width: number;
  readonly length: number;
  readonly depth: number;
  /** The glass's thickness, and the top of the stand (the mat lies on it). */
  readonly pane: number;
  readonly standTop: number;
  /** The middle of the light that hangs over the tank, in the world, and its size along and across. */
  readonly light: { readonly x: number; readonly y: number; readonly z: number; readonly length: number; readonly width: number; readonly thickness: number };
  /** The floor of the room, and its ceiling. */
  readonly floor: number;
  readonly ceiling: number;
  /** Where one stands to look into it, on the plan, and from how near. */
  readonly watch: { readonly x: number; readonly z: number };
  readonly reach: number;
}

/** The tank of a floor's aquarium, for a floor whose own level is `floorY` and whose ceiling is `ceiling` metres over it. */
export function tankFrame(spec: FloorAquarium, floorY: number, ceiling: number): TankFrame {
  const { stand, mat, glass: pane, height, freeboard, light } = spec;
  const standTop = floorY + stand.height;
  const glass: Span = { x0: stand.x0, x1: stand.x1, y0: standTop + mat, y1: standTop + mat + height, z0: stand.z0, z1: stand.z1 };
  const water: Span = {
    x0: glass.x0 + pane,
    x1: glass.x1 - pane,
    y0: glass.y0 + pane,
    y1: glass.y1 - freeboard,
    z0: glass.z0 + pane,
    z1: glass.z1 - pane,
  };
  const alongX = stand.x1 - stand.x0 > stand.z1 - stand.z0;
  const middle = { x: (water.x0 + water.x1) / 2, z: (water.z0 + water.z1) / 2 };
  return {
    glass,
    water,
    origin: { x: middle.x, y: water.y0, z: middle.z },
    alongX,
    width: alongX ? water.z1 - water.z0 : water.x1 - water.x0,
    length: alongX ? water.x1 - water.x0 : water.z1 - water.z0,
    depth: water.y1 - water.y0,
    pane,
    standTop,
    light: { x: middle.x, y: glass.y1 + light.rise + light.thickness / 2, z: middle.z, length: light.length, width: light.width, thickness: light.thickness },
    floor: floorY,
    ceiling: floorY + ceiling,
    watch: spec.watch,
    reach: spec.reach,
  };
}

/** How far along the tank from where the visitor stood the camera looks in (metres). */
const VIEW_ASIDE = 0.28;
/**
 * On a screen taller than it is wide the whole length of the tank will not fit: the camera comes
 * this much nearer and narrows its view by this much, and shows the middle of the reef close up.
 */
const UPRIGHT = { distance: 0.82, fov: 0.64 } as const;

/** A point of the reef's frame in the world. */
export function toWorld(frame: TankFrame, x: number, y: number, z: number): [number, number, number] {
  const { origin } = frame;
  return frame.alongX ? [origin.x + z, origin.y + y, origin.z - x] : [origin.x + x, origin.y + y, origin.z + z];
}

/** A point of the world on the plan, in the reef's frame (x across, z along). */
export function toReef(frame: TankFrame, x: number, z: number): { x: number; z: number } {
  const { origin } = frame;
  return frame.alongX ? { x: origin.z - z, z: x - origin.x } : { x: x - origin.x, z: z - origin.z };
}

/**
 * Where the camera goes while the visitor looks into the tank: square to the long glass on the
 * side they stand, `distance` out from it, `height` over the floor — under the water's level,
 * so that its surface is seen from below, as a mirror — looking at the middle of the water, a
 * little over its middle in height, at the point along the tank where they stood. `upright` for a
 * screen taller than it is wide.
 */
export function aquariumView(spec: FloorAquarium, floorY: number, ceiling: number, upright = false): SeatView {
  const frame = tankFrame(spec, floorY, ceiling);
  const stood = toReef(frame, frame.watch.x, frame.watch.z);
  // A little to one side of where they stood: square on the tank's middle, the room's lines that
  // run along the lift's axis (a light in the floor, the rods of a lamp) would cut the picture in two.
  const aimAlong = Math.max(-frame.length / 2 + 0.6, Math.min(frame.length / 2 - 0.6, stood.z + VIEW_ASIDE));
  const side = Math.sign(stood.x) || 1;
  const out = frame.width / 2 + frame.pane + spec.view.distance * (upright ? UPRIGHT.distance : 1);
  const eye = toWorld(frame, side * out, 0, aimAlong);
  const aim = toWorld(frame, 0, 0, aimAlong);
  const aimY = frame.water.y0 + frame.depth * 0.55;
  return { position: [eye[0], floorY + spec.view.height, eye[2]], target: [aim[0], aimY, aim[2]], fov: spec.view.fov * (upright ? UPRIGHT.fov : 1) };
}
