import { verticalFov } from "./framing";

/**
 * A composition asked of the follow camera (19 Dec 2026): something of a floor that is to be seen
 * whole — the Lab's intelligence over its pit, both arms and all — with the visitor's character
 * whole under it. It is not a camera that takes the picture away: it is where the visitor's own
 * camera is put (how far behind them, how high, turned how, aimed how far over their head) when
 * they arrive, or when they ask for it. From there it is theirs: nothing here answers the mouse,
 * and the first move of it ends a composition under way.
 */

/** Where the follow camera is: turned (yaw), how far over the shoulders (pitch), how far back, and how far over the pivot it aims. */
export interface Composition {
  readonly yaw: number;
  readonly pitch: number;
  readonly distance: number;
  readonly lift: number;
  /** True when it shows the volume whole, the visitor's feet with it, from a place the camera may be. */
  readonly whole: boolean;
}

/** What is to be seen whole: a drum standing on the floor — its middle on the plan, how wide, and how high its top is over the floor. */
export interface Volume {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly top: number;
  /** How much nearer than its middle its top comes, at the most (metres): most of its radius, when not given. */
  readonly crown?: number;
}

/**
 * Whoever wants the camera composed writes the composition here; the rig takes it on its next
 * frame, and goes to it over a moment (at once, for somebody who asked for less motion).
 * `touched` is whether the visitor has turned or moved the camera since it was last put behind
 * them: a composition nobody asked for is not made over a camera somebody is using.
 */
export const cameraCompose = {
  request: null as Composition | null,
  touched: false,
};

/** How much of the picture is kept free round what is composed: over the volume's top, under the feet, at the sides. */
export const MARGINS = { top: 0.06, foot: 0.045, side: 0.03 } as const;

/** The pitches and distances a composition may take: low and far first of all when the thing is tall and near. */
const PITCHES = [0.2, 0.14, 0.09, 0.05, 0.02];
const FURTHEST = 9;
/** Somebody looming in a composed picture: how far behind the camera still counts (m), how much of the way to the visitor, and half their width (m). */
const LOOM = { behind: 0.6, near: 0.72, shoulders: 0.45 } as const;
/** Asked for, how far off the line through the visitor the camera may be turned, the line itself first (radians). */
const TURNS = [0, 0.22, -0.22, 0.44, -0.44];

export interface ComposeInput {
  /** The visitor's feet on the plan. */
  readonly feet: { readonly x: number; readonly z: number };
  /** The camera as it is. */
  readonly yaw: number;
  readonly distance: number;
  /** The picture's shape, and the lens (degrees of vertical field of view at 16:9). */
  readonly aspect: number;
  readonly fov: number;
  /** How high over the feet the camera's pivot is. */
  readonly pivot: number;
  /** Turn to put the volume in the middle (asked for), or only as far as it takes to have it whole (arriving). */
  readonly centre: boolean;
  /**
   * Where the camera may be, on the plan (inside the room: a camera left in the lift looks at
   * the hall through its doorway, the lintel over everything). Anywhere, when not given.
   */
  readonly keep?: (x: number, z: number) => boolean;
  /**
   * How much of the picture is kept free under the visitor's feet (a fraction of its height):
   * more than usual where something of the interface is written there — the hint of the key at
   * the Lab's command post. `MARGINS.foot` when not given.
   */
  readonly foot?: number;
  /** The pitches the camera may take, the first that does first; the usual ones when not given. */
  readonly pitches?: readonly number[];
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * The composition that shows `volume` whole over the visitor's character: its top with room over
 * it, the character's feet with room under them, its two sides in the picture. Worked out from
 * the picture's real shape. The camera is moved (further back, lower) before anything else; the
 * lens is never changed. When all of it cannot be had (close under the thing, on a narrow
 * screen), the volume's top comes first and the feet give.
 */
export function compose(volume: Volume, input: ComposeInput): Composition {
  const tanHalf = Math.tan((verticalFov(input.fov, input.aspect) * Math.PI) / 360);
  const upRoom = Math.atan((1 - 2 * MARGINS.top) * tanHalf);
  const downRoom = Math.atan((1 - 2 * (input.foot ?? MARGINS.foot)) * tanHalf);
  const sideRoom = Math.atan((1 - 2 * MARGINS.side) * tanHalf * input.aspect);

  // Turned: the camera behind the visitor, the volume in front of both.
  const facing = Math.atan2(input.feet.x - volume.x, input.feet.z - volume.z);

  // No nearer than the camera is, nor than shows a hall.
  const first = Math.min(FURTHEST, Math.max(input.distance, 4.6));

  /**
   * The first way that shows it whole, or the nearest to it, among the places the camera may be
   * by `keep`. Asked for, the camera is on the line from the volume through the visitor; where
   * no place on it shows the volume whole and is to be had, a little to either side of it.
   */
  const search = (keep: ComposeInput["keep"]): Composition | null => {
    let best: { yaw: number; pitch: number; distance: number; lift: number; slack: number } | null = null;
    for (const turn of input.centre ? TURNS : [0]) {
      for (let distance = first; distance <= FURTHEST + 1e-6; distance += 0.4) {
        for (const pitch of input.pitches ?? PITCHES) {
          const back = distance * Math.cos(pitch);
          const height = input.pivot + distance * Math.sin(pitch);
          // How far the volume's worse side is out of the picture with the camera turned to `at` (not at all, when negative).
          const sidesAt = (at: number): { over: number; reach: number } => {
            const cx = input.feet.x + Math.sin(at) * back;
            const cz = input.feet.z + Math.cos(at) * back;
            const reach = Math.hypot(volume.x - cx, volume.z - cz);
            const bearing = wrap(Math.atan2(volume.x - cx, volume.z - cz) - (at + Math.PI));
            return { over: Math.abs(bearing) + Math.asin(Math.min(1, volume.radius / Math.max(reach, volume.radius))) - sideRoom, reach };
          };
          // The yaw: as it is while the volume is whole in the picture with it; otherwise turned
          // towards it no more than it takes (found by halving), or onto it when nothing less does.
          let yaw = input.centre ? wrap(facing + turn) : input.yaw;
          if (!input.centre && sidesAt(yaw).over > 0) {
            const whole = wrap(facing - input.yaw);
            if (sidesAt(facing).over > 0) yaw = facing;
            else {
              let less = 0;
              let enough = 1;
              for (let round = 0; round < 18; round += 1) {
                const half = (less + enough) / 2;
                if (sidesAt(input.yaw + whole * half).over > 0) less = half;
                else enough = half;
              }
              yaw = input.yaw + whole * Math.min(1, enough + 0.02);
            }
          }
          const { over: sides, reach } = sidesAt(yaw);
          if (keep && !keep(input.feet.x + Math.sin(yaw) * back, input.feet.z + Math.cos(yaw) * back)) continue;
          // Up to the volume's top at its nearest, and down to the feet.
          const toTop = Math.atan2(volume.top - height, Math.max(0.5, reach - (volume.crown ?? volume.radius * 0.72)));
          const toFeet = Math.atan2(-height, back);
          const lowest = toTop - upRoom;
          const highest = toFeet + downRoom;
          const slack = Math.min(highest - lowest, -sides);
          // Aimed as it would be without any of this, when that does; otherwise as little off it as does.
          const usual = -pitch;
          const aim = slack >= 0 ? Math.min(highest, Math.max(lowest, usual)) : lowest;
          const candidate = { yaw, pitch, distance, lift: distance * Math.sin(pitch) + back * Math.tan(aim), slack };
          if (slack >= 0) return { yaw, pitch, distance, lift: candidate.lift, whole: true };
          // Short of whole, only on the line itself: off it, the volume is only further out of the picture.
          if (turn === 0 && (!best || slack > best.slack)) best = candidate;
        }
      }
    }
    return best ? { yaw: best.yaw, pitch: best.pitch, distance: best.distance, lift: best.lift, whole: false } : null;
  };

  // Where the camera may be, first; where it may not, only when nowhere it may be is any good — and never called whole.
  const kept = search(input.keep);
  if (kept) return kept;
  const anywhere = input.keep ? search(undefined) : null;
  if (anywhere) return { ...anywhere, whole: false };
  return { yaw: input.centre ? facing : input.yaw, pitch: PITCHES[1]!, distance: first, lift: 0, whole: false };
}


/**
 * Whether somebody standing at `person` would loom in the picture of a camera at `eye` that looks
 * at the visitor at `feet`: inside it (shoulders and all) and well nearer the camera than the
 * visitor is. Somebody beside the visitor does not: they are part of the picture.
 */
export function looms(person: { readonly x: number; readonly z: number }, eye: { readonly x: number; readonly z: number }, feet: { readonly x: number; readonly z: number }, fov: number, aspect: number): boolean {
  const ax = feet.x - eye.x;
  const az = feet.z - eye.z;
  const length = Math.max(1e-6, Math.hypot(ax, az));
  const depth = ((person.x - eye.x) * ax + (person.z - eye.z) * az) / length;
  const aside = Math.abs((person.x - eye.x) * az - (person.z - eye.z) * ax) / length;
  const spread = Math.tan((verticalFov(fov, aspect) * Math.PI) / 360) * aspect;
  return depth > -LOOM.behind && depth < length * LOOM.near && aside < LOOM.shoulders + Math.max(0, depth) * spread;
}

/**
 * The composition, with the people of the floor kept from looming in it where the volume can be
 * had whole without them (the camera a little to one side); where it cannot, as if nobody were
 * there (the figure the camera backs into goes out of its way by itself: world/floors/Guide.ts).
 */
export function composeClearOf(volume: Volume, input: ComposeInput, people: readonly { readonly x: number; readonly z: number }[]): Composition {
  if (people.length > 0) {
    const clear = compose(volume, {
      ...input,
      keep: (x, z) => (input.keep?.(x, z) ?? true) && people.every((person) => !looms(person, { x, z }, input.feet, input.fov, input.aspect)),
    });
    if (clear.whole) return clear;
  }
  return compose(volume, input);
}

/** The turn that puts a camera behind somebody at `feet`, who faces `heading`, on the line from the volume's middle through them. */
export function turnTowards(volume: Volume, feet: { readonly x: number; readonly z: number }, heading: number): number {
  return wrap(Math.atan2(feet.x - volume.x, feet.z - volume.z) - (heading + Math.PI));
}
