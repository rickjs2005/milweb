import type { SeatView } from "@/game/camera/seatView";
import { GALLERY, PIT, thumbCorners, WORKSHOP } from "./plan";

/**
 * Where the camera stands while the gallery of the experiments is looked at (20 Dec 2026): in
 * front of the middle of the panel, square to it — no turn, no tilt —, at the distance and with
 * the lens that put the whole installation in the picture: fin to fin, floor to frame.
 *
 * Square, because the interface lies on the panel while it is looked at: a flat panel seen
 * square is a rectangle of the picture, whatever the lens, and `gallerySurface` says which. The
 * view before it (19 Dec) stood far back with a long lens, a bar of interface along the
 * picture's foot: the pit's railing came between it and the bench, and the bar said again what
 * the panel says.
 *
 * It stands about six metres and a half from the panel, where the pit's railing is beside and
 * behind it, and opens or closes its lens for the picture's shape; only where the lens would be
 * too wide (a window nearly square) does it step back.
 */

/** A part of the picture, in fractions of it, from its top left. */
export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** How far the fins reach beyond the panel's end. */
const FINS = GALLERY.fins.first + (GALLERY.fins.count - 1) * GALLERY.fins.pitch + 0.04;

/** The installation, whole: fin to fin, and from the floor to over the frame's head (metres over the floor). */
export const INSTALLATION = { width: GALLERY.width + 2 * FINS, low: 0, high: GALLERY.bottom + GALLERY.height + 0.24 } as const;

/**
 * What of the picture the installation takes — across, where the picture is the usual shape or
 * narrower; up, where it is wider than that — and where its middle falls, from the picture's
 * foot: a little over the middle, the name of the place over it and the way out under it.
 */
export const SHARE = { wide: 0.86, tall: 0.74, middle: 0.515 } as const;

/** Where the camera stands when the lens allows it (metres from the panel), and how far it may go back (the hall's other side is rock). */
const STAND = 6.5;
const FURTHEST = 14.4;
/** The lens it may use: half its vertical angle, in radians. */
const LENS = { narrow: (25 * Math.PI) / 180, wide: (33 * Math.PI) / 180 } as const;

/** How near the pit's middle a camera may come: at the railing, a hand outside it. The gallery's own never does: it stands west of the pit. */
export const CLEAR_OF_PIT = PIT.rim + 0.32;

/** The lens and the distance for a picture of this shape: `tanHalf` is the tangent of half the vertical angle, `fov` that angle in degrees. */
export function galleryLens(aspect: number): { distance: number; tanHalf: number; fov: number } {
  const shape = aspect > 0 ? aspect : 16 / 9;
  // How many metres of the panel's wall the picture holds, top to bottom.
  const tall = Math.max(INSTALLATION.width / (SHARE.wide * shape), (INSTALLATION.high - INSTALLATION.low) / SHARE.tall);
  const tanHalf = Math.min(Math.tan(LENS.wide), Math.max(Math.tan(LENS.narrow), tall / (2 * STAND)));
  const distance = Math.min(FURTHEST, tall / (2 * tanHalf));
  return { distance, tanHalf, fov: (2 * Math.atan(tanHalf) * 180) / Math.PI };
}

/** The gallery's view for a picture of this shape: square to the panel, the installation whole in it. */
export function galleryView(aspect: number, floorY: number): SeatView {
  const { distance, tanHalf, fov } = galleryLens(aspect);
  const seen = 2 * distance * tanHalf;
  const y = floorY + (INSTALLATION.low + INSTALLATION.high) / 2 - (SHARE.middle - 0.5) * seen;
  const z = GALLERY.z + distance;
  return { position: [GALLERY.x, y, z], target: [GALLERY.x, y, GALLERY.z], fov, exact: true };
}

/** Where a point of the hall falls in the picture of a camera at `eye`, turned `yaw` (to +x) and `pitch` (up) from looking at -z: u from its left, v from its foot. */
export function project(
  point: readonly [number, number, number],
  eye: readonly [number, number, number],
  yaw: number,
  pitch: number,
  tanHalf: number,
  aspect: number,
): { u: number; v: number; depth: number } {
  const dx = point[0] - eye[0];
  const dy = point[1] - eye[1];
  const dz = point[2] - eye[2];
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const depth = dx * sy * cp + dy * sp - dz * cy * cp;
  const right = dx * cy + dz * sy;
  const up = -dx * sy * sp + dy * cp + dz * cy * sp;
  return { u: 0.5 + right / depth / (2 * tanHalf * aspect), v: 0.5 + up / depth / (2 * tanHalf), depth };
}

/** The part of the picture that holds these points of the hall, seen from the gallery's view. */
function held(points: readonly (readonly [number, number, number])[], aspect: number, floorY: number): Rect {
  const view = galleryView(aspect, floorY);
  const { tanHalf } = galleryLens(aspect);
  const at = points.map((point) => project(point, view.position, 0, 0, tanHalf, aspect));
  const left = Math.min(...at.map((p) => p.u));
  const right = Math.max(...at.map((p) => p.u));
  const foot = Math.min(...at.map((p) => p.v));
  const head = Math.max(...at.map((p) => p.v));
  return { left, top: 1 - head, width: right - left, height: head - foot };
}

/** The four corners of the panel's face. */
export function panelCorners(floorY: number): [number, number, number][] {
  const hw = GALLERY.width / 2;
  const low = floorY + GALLERY.bottom;
  const high = low + GALLERY.height;
  return [
    [GALLERY.x - hw, low, GALLERY.z],
    [GALLERY.x + hw, low, GALLERY.z],
    [GALLERY.x - hw, high, GALLERY.z],
    [GALLERY.x + hw, high, GALLERY.z],
  ];
}

/**
 * Where one of the bench's small pictures falls in the gallery's view. It lies on a slanted top,
 * its foot nearer than its head: away from the middle it leans in the picture, its foot further
 * out than its head. The box given is as tall as it is and as wide as it is half way up — so
 * that two neighbours' boxes never share a part of the picture, as the boxes round them would.
 */
function thumbRect(index: number, aspect: number, floorY: number): Rect {
  const view = galleryView(aspect, floorY);
  const { tanHalf } = galleryLens(aspect);
  // Its four corners, in the plan's order: lower left, lower right, upper left, upper right.
  const at = thumbCorners(index).map(([x, y, z]) => project([x, floorY + y, z], view.position, 0, 0, tanHalf, aspect));
  const lowLeft = at[0]!;
  const lowRight = at[1]!;
  const highLeft = at[2]!;
  const highRight = at[3]!;
  const left = (lowLeft.u + highLeft.u) / 2;
  const right = (lowRight.u + highRight.u) / 2;
  const foot = Math.min(lowLeft.v, lowRight.v);
  const head = Math.max(highLeft.v, highRight.v);
  return { left, top: 1 - head, width: right - left, height: head - foot };
}

/**
 * Where the installation's surfaces fall in the gallery's view, for a picture of this shape: the
 * panel's face (exactly: it is flat and seen square) and each of the bench's small pictures with
 * its number. The interface lays what is done with them on these
 * (components/interface/play/ShowcasePanel).
 */
export function gallerySurface(aspect: number, floorY: number, count: number): { panel: Rect; thumbs: Rect[] } {
  const thumbs: Rect[] = [];
  for (let index = 0; index < count; index += 1) thumbs.push(thumbRect(index, aspect, floorY));
  return { panel: held(panelCorners(floorY), aspect, floorY), thumbs };
}

/**
 * Whether a place on the plan is in the gallery's picture, the camera standing at `eye`: between
 * the camera and the panel, inside the lines from the camera to the bench's two ends (a body's
 * width more), or right by the camera and not behind it. The people of the floor keep out of it while the gallery
 * is looked at (game/staff/brain.ts, StaffSenses.clear) — its end, where it is presented from
 * (plan.ts, GALLERY_SIDE), is outside it.
 */
export function inGalleryPicture(eye: { readonly x: number; readonly z: number }, x: number, z: number): boolean {
  if (z > eye.z + 0.4 || z < WORKSHOP.z) return false;
  if (Math.hypot(x - eye.x, z - eye.z) < 1.9) return true;
  if (z > eye.z) return false;
  const along = (eye.z - z) / Math.max(0.5, eye.z - GALLERY.z);
  const middle = eye.x + (GALLERY.x - eye.x) * along;
  return Math.abs(x - middle) < (GALLERY.bench.width / 2 + 0.1) * along + 0.4;
}
