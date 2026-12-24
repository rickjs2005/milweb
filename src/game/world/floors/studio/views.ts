import type { SeatView } from "@/game/camera/seatView";
import type { Shot } from "@/store/crew";
import { MEDIA, SKILL_BOARD, STUDIO, type PlanPoint } from "./plan";

/**
 * Where the camera goes in the studio: over the desk, between its two chairs, to compare what is on
 * its monitor with the big screen behind; and in the set, where the camera on the tripod is, to see
 * what it frames. Heights are over the floor; the views are in the world.
 */
const { desk, set } = STUDIO;

/** The desk seen from between the chairs and behind them, the monitor before the big screen, both over the panel at the foot of the picture. */
const DESK = {
  position: [desk.x1 + 2.3, 1.86, desk.monitor.z - 0.1],
  target: [desk.x0, 1.2, desk.monitor.z - 0.5],
  fov: 45,
} as const;

/** The set through its own camera's lens: the stool and whoever sits on it, the walnut behind. */
export const SET_LENS = {
  position: [set.camera.x - 0.3, set.camera.y, set.camera.z],
  target: [set.stool.x, 1.2, set.stool.z],
  fov: 34,
} as const;

/** How it is framed: the two shots a scene is directed in, and between them how it stands before anybody has chosen. */
export type Framing = Shot | "middle";

/** The top of a seated head over the floor (metres), until the figure itself has been measured. */
export const CROWN = 1.6;
/** The face's frame: over the hair, and from there down to the shoulders (metres). */
const FACE = { over: 0.1, down: 0.56 } as const;

/** What each framing takes in, from the floor up (metres): the wide one the set, its stool and all of the body; the close one the head and the shoulders of whoever sits, by their own height. */
export function takesIn(framing: Framing, crown: number = CROWN): { readonly foot: number; readonly top: number } {
  if (framing === "wide") return { foot: -0.34, top: 3.02 };
  if (framing === "close") return { foot: crown - FACE.down, top: crown + FACE.over };
  return { foot: 0.22, top: 2.18 };
}

/** How far the lens is from whoever sits (metres). */
const AWAY = SET_LENS.position[0] - SET_LENS.target[0];

/** The set as its camera takes it: the framing whole, the stool in the middle of it. */
export function shotView(shot: Framing, crown: number = CROWN): SeatView {
  const { foot, top } = takesIn(shot, crown);
  return { ...world({ position: SET_LENS.position, target: [SET_LENS.target[0], (foot + top) / 2, SET_LENS.target[2]], fov: (Math.atan((top - foot) / 2 / AWAY) * 360) / Math.PI }), exact: true };
}

const world = ({ position, target, fov }: { readonly position: readonly [number, number, number]; readonly target: readonly [number, number, number]; readonly fov: number }): SeatView => ({
  position: [position[0], MEDIA.y + position[1], position[2]],
  target: [target[0], MEDIA.y + target[1], target[2]],
  fov,
});

/** The desk's view; on a picture taller than it is wide it stands further back, so that the monitor is whole. */
export function deskView(aspect: number): SeatView {
  if (aspect >= 1) return world(DESK);
  return world({ position: [desk.x1 + 2.6, 1.8, DESK.position[2]], target: [desk.x0, 0.55, DESK.target[2] + 0.3], fov: 40 });
}

/** How much of a tall picture is over the panel at its foot: once a framing is chosen it is a few lines tall; before that, it says more. */
const OVER_SHEET = { chosen: 0.64, asking: 0.46 } as const;

/** The set as the visitor sees it while it is framed: the same lens, the stool in what the panel leaves — its left, or, on a tall picture, over it. */
export function setView(framing: Framing, aspect: number, crown: number = CROWN): SeatView {
  const { foot, top } = takesIn(framing, crown);
  const lens = (tall: number) => (Math.atan(tall / 2 / AWAY) * 360) / Math.PI;
  if (aspect >= 1) {
    const aside = (top - foot) * 0.28;
    return world({ position: SET_LENS.position, target: [SET_LENS.target[0], (foot + top) / 2, SET_LENS.target[2] - aside], fov: lens(top - foot) });
  }
  const whole = (top - foot) / (framing === "middle" ? OVER_SHEET.asking : OVER_SHEET.chosen);
  return { ...world({ position: SET_LENS.position, target: [SET_LENS.target[0], top - whole / 2, SET_LENS.target[2]], fov: Math.min(86, lens(whole)) }), exact: true };
}

/**
 * The scene handed over: whoever directs it turned to the room, from outside the glass — the camera on
 * its tripod and the visitor on the stool beyond them, on the left of the panel.
 */
export function handoffView(lara: PlanPoint, aspect: number): SeatView {
  const tall = aspect < 1;
  if (lara.x > STUDIO.set.x1) {
    // Still at the door: from the room, in front of her.
    return world({ position: [lara.x + 1.2, 1.6, lara.z + 3.7], target: [lara.x + (tall ? 0 : 0.75), tall ? 0.7 : 1.25, lara.z], fov: 42 });
  }
  return world({ position: [lara.x + 3.1, 1.62, lara.z + 4.1], target: [lara.x + (tall ? 0 : 0.15), tall ? 0.6 : 1.22, lara.z - (tall ? 0 : 0.35)], fov: tall ? 46 : 40 });
}

/** The big screen and the desk before it, Andre at it: over the panel, or on its left. */
const ROOM_VIEW = { position: [9.6, 2.0, -6.9], target: [-14.4, 2.2, -10.05], fov: 36.4 } as const;
/** The same, opened to the archive on the left wall: a film put forward is lit there, and its picture on the screen. */
const OFFER_VIEW = { position: [9.4, 2.05, -3.9], target: [-14.4, 2.0, -7.9], fov: 43 } as const;
const UPRIGHT_VIEW = { position: [4.6, 1.95, -8.4], target: [-14.4, -1.9, -8.55], fov: 30 } as const;

export const resultView = (aspect: number): SeatView => world(aspect < 1 ? UPRIGHT_VIEW : ROOM_VIEW);
export const offerView = (aspect: number): SeatView => world(aspect < 1 ? UPRIGHT_VIEW : OFFER_VIEW);

/** The board on the right wall, whole on the left of its panel: how a film was made, or how the studio works. */
export function boardView(): SeatView {
  const x = SKILL_BOARD.x + 1.7;
  return world({ position: [x, 1.75, SKILL_BOARD.z + 8.1], target: [x, SKILL_BOARD.centre - 0.1, SKILL_BOARD.z], fov: 40 });
}

/** Whether a place on the plan is in what the set's camera frames, wide: nobody of the floor walks across it. */
export function inSetPicture(x: number, z: number): boolean {
  const [ex, , ez] = SET_LENS.position;
  return x < ex && x > set.x0 && Math.abs(z - ez) < (ex - x) * 0.72 + 0.35;
}

/** Where the visitor sits in the set: on the stool, facing the camera (+x). */
export const SET_SEAT = {
  position: [set.stool.x + 0.2, 0, set.stool.z] as const,
  heading: Math.PI / 2,
  // A little over the wood: a body is not flat, and the stool would show through it.
  fit: { seat: set.stool.height + 0.05, back: 0.22 },
} as const;
