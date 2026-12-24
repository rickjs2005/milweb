import type { SeatView } from "@/game/camera/seatView";
import { floorById, type FloorShow } from "@/game/world/places";

/**
 * Where the camera stands on the exhibition's floor (22 Dec 2026): before the stage, with the whole work left of
 * the sheet that is read beside it, the visitor's character at the picture's left and Sofia's place at its right;
 * and before Caio's bench. Always the same place for the same thing: another work changes nothing of it.
 */
const FLOOR = floorById("projects");
const SHOW: FloorShow = FLOOR.show!;

/** What of the picture is the sheet's: its right, on a wide screen; its foot, on an upright one. */
export const SHEET = { wide: 0.28, upright: 0.52 } as const;

/** How much of a picture `aspect` wide a thing of `width` metres takes at `distance`, with this lens. */
const across = (distance: number, fov: number, aspect: number): number => 2 * distance * Math.tan((fov * Math.PI) / 360) * aspect;

/** `left`: how much of the picture's free part is the character's, at the stage's left (metres at the panel). */
const STAGE = { back: 8.9, eye: 2.32, fov: 42, left: 0.2 } as const;

/** Before the stage. The camera goes back, never the lens wider than it need be, until the panel stands whole beside the sheet. */
export function stageView(aspect: number): SeatView {
  const { panel, plinth } = SHOW;
  if (aspect < 1) {
    // An upright phone: the panel across the picture, over the sheet at its foot.
    const x = 12.6;
    const wanted = panel.width * 1.06;
    const fov = Math.min(74, (Math.atan(wanted / 2 / (x - panel.x) / aspect) * 360) / Math.PI);
    const tall = across(x - panel.x, fov, 1);
    // The panel's middle at a quarter of the way down.
    const y = panel.centre - tall * 0.235;
    return { position: [x, FLOOR.y + y, panel.z], target: [panel.x, FLOOR.y + y, panel.z], fov };
  }
  const free = 1 - SHEET.wide;
  let fov: number = STAGE.fov;
  let x = panel.x + STAGE.back;
  while (across(x - panel.x, fov, aspect) * free < panel.width + 2 * STAGE.left + 1.75 && fov < 60) fov += 1;
  // The work in the middle of what the sheet leaves: the whole camera goes to one side, and looks straight.
  const aside = across(x - panel.x, fov, aspect) * (SHEET.wide / 2) - STAGE.left;
  x = Math.min(x, 12.6);
  const z = panel.z - aside;
  return { position: [x, FLOOR.y + STAGE.eye, z], target: [plinth.x0, FLOOR.y + STAGE.eye - 0.62, z], fov };
}

/** Where the visitor's character stands while a work is open: at the picture's left, facing the work, off its panel. */
export const STAGE_STAND = (() => {
  const { panel, stand } = SHOW;
  const [x, z] = [stand.x - 0.1, panel.z + 2.5];
  return { x, z, heading: Math.atan2(SHOW.plinth.x1 - x, panel.z + 0.4 - z) };
})();

/** Before Caio's bench: the desktop's page and the two others, Caio at its end. */
export function benchView(aspect: number): SeatView {
  const { bench } = SHOW;
  const middle = (bench.x0 + bench.x1) / 2;
  if (aspect < 1) {
    const [z, y] = [bench.z1 + 3.5, 1.02];
    return { position: [middle, FLOOR.y + y + 0.15, z], target: [middle, FLOOR.y + y - 0.12, bench.z0], fov: 60 };
  }
  const z = bench.z1 + 3.5;
  const [fov, depth] = [40, z - (bench.z0 + 0.4)];
  const aside = across(depth, fov, aspect) * (SHEET.wide / 2) - 0.46;
  return { position: [middle + aside, FLOOR.y + 1.72, z], target: [middle + aside, FLOOR.y + 1.4, bench.z0 + 0.4], fov };
}

/**
 * Before the bench with Kavita's two pages behind it: both screens, Sofia at its left end and Caio at its right.
 * On a phone held upright there is one page at a time, over the sheet.
 */
export function duetView(aspect: number): SeatView {
  const { bench } = SHOW;
  const middle = (bench.x0 + bench.x1) / 2;
  if (aspect < 1) {
    // One page, nearly as wide as the screen, between the name of the place and the sheet.
    const [z, y] = [bench.z1 + 1.65, 1.29];
    return { position: [middle, FLOOR.y + y, z], target: [middle, FLOOR.y + y - 0.06, bench.z0], fov: 58 };
  }
  // Wide enough, where the two of them stand, for both and the bench between them, beside the sheet.
  const z = -9.75;
  const depth = z - PLACES.sofiaAtBench.z;
  let fov = 38;
  while (across(depth, fov, aspect) * (1 - SHEET.wide) < 4.05 && fov < 58) fov += 1;
  const x = Math.min(middle + across(depth, fov, aspect) * (SHEET.wide / 2) - 0.12, 13.4);
  return { position: [x, FLOOR.y + 1.86, z], target: [x, FLOOR.y + 1.5, bench.z0], fov };
}

/** Where the two of them stand, at the bench and at the stage: out of what is looked at, and each at their own end. */
export const PLACES = {
  /** At the stage's right corner, before the plinth: whoever asked for him has the work on their left. */
  caioAtStage: { x: 5.2, z: -11.02 },
  /** Half a step aside, for Caio to have the visitor. */
  sofiaAside: { x: 6.05, z: -12.35 },
  sofiaAtBench: { x: 10.5, z: -13.95 },
  sofiaAsideBench: { x: 10.32, z: -13.72 },
  caioAtBench: { x: 13.6, z: -13.95 },
} as const;

/** The part of the floor between the stage and its camera: nobody of the floor stands in it while a work is open — but for its right corner, where Caio does when he is asked. */
export function inStagePicture(x: number, z: number): boolean {
  const { panel, plinth } = SHOW;
  if (x < 6 && z < plinth.z0 + 0.35) return false;
  return x > plinth.x1 - 0.2 && x < 12.8 && z > plinth.z0 - 0.35 && z < panel.z + 2.9;
}
/** Before the two pages: the ground between the bench's two ends and the camera. */
export function inDuetPicture(x: number, z: number): boolean {
  const { bench } = SHOW;
  return x > bench.x0 - 0.2 && x < bench.x1 + 0.2 && z > bench.z1 - 0.2 && z < -9.4;
}
/** And before the bench: Caio's place, at its end, is out of it. */
export function inBenchPicture(x: number, z: number): boolean {
  const { bench } = SHOW;
  return x > bench.x0 - 0.1 && x < bench.x1 + 0.6 && z > bench.z1 - 0.2 && z < bench.z1 + 3.4;
}

/** Where one comes out on this floor (the plan's x): past the lifts' doors, the stage ahead. */
export const SHOW_ARRIVAL = 10.9;

/** Whether the visitor is at the stage already: another work comes up as they stand, with no dip in between. */
export const atStage = (x: number, z: number): boolean => Math.hypot(x - SHOW.stand.x, z - SHOW.stand.z) < 3.6;

/** The camera's local touch as the visitor comes up to the stage from the lifts: the character goes to the picture's left. */
export const APPROACH = { side: 0.86, lift: 0.16, cap: 9, pitch: 0.08 } as const;
export const approaching = (x: number, z: number, yaw: number): boolean => {
  const turned = Math.atan2(Math.sin(yaw - Math.PI / 2), Math.cos(yaw - Math.PI / 2));
  return Math.abs(turned) < 0.62 && x > SHOW.plinth.x1 && x < 13.6 && z > SHOW.plinth.z0 - 0.6 && z < SHOW.plinth.z1 + 1.8;
};
