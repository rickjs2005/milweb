import type { SeatView } from "@/game/camera/seatView";
import { BENCHES, COFFEE_BOOK, MACAW, PAPER_CITY, ROOM, WAVE } from "./plan";

/**
 * Where the camera stands while a thing of the atelier is looked into (WorldDirector): the macaw
 * from beside its table, low, the whole bird and the notebook it rises from; the coffee farm's book
 * from close over its bench, as in the second reference, the pointer turning the view a little;
 * the wave square to its row; the paper city from over its bench. A screen held upright stands
 * further back and opens its lens, so that the thing stays whole.
 */

/** A picture narrower than this, width over height, is a phone held upright. */
const UPRIGHT = 0.7;

export type AtelierThing = "macaw" | "book" | "wave" | "city";

/**
 * While the artist's pencil line runs to the bench she sends the visitor to: the camera rises over
 * where they stand, back from where it goes, and looks along the floor to the bench, the whole line
 * in the picture as it draws.
 */
export function pencilView(from: { x: number; z: number }, to: { x: number; z: number }, aspect: number, floorY: number): SeatView {
  const upright = aspect < UPRIGHT;
  const length = Math.hypot(to.x - from.x, to.z - from.z) || 1;
  const away = { x: (from.x - to.x) / length, z: (from.z - to.z) / length };
  const back = upright ? 2.4 : 1.8;
  const x = Math.min(ROOM.east - 0.5, Math.max(ROOM.west + 0.5, from.x + away.x * back));
  const z = Math.min(ROOM.front - 0.5, Math.max(ROOM.back + 0.5, from.z + away.z * back));
  return {
    position: [x, floorY + (upright ? 4.6 : 3.8), z],
    target: [from.x + (to.x - from.x) * 0.55, floorY + 0.2, from.z + (to.z - from.z) * 0.55],
    fov: upright ? 70 : 54,
    exact: upright,
  };
}

/**
 * A sketch's notebook open on its bench (or its sheet of record): the camera stands square before the
 * sheet on the wall, back far enough for the sheet whole, its object under it and a little of the
 * bench, a little under the sheet's middle and looking up at it. The notebook is laid over the
 * picture; round it, the bench chosen is what is seen. `sheet` is the middle of the sheet and the way
 * its wall faces.
 */
export const BENCH_VIEW = { distance: 2.6, under: 0.35, fov: 44 } as const;

export function benchView(sheet: { x: number; y: number; z: number; nx: number; nz: number }, aspect: number, floorY: number): SeatView {
  const upright = aspect < UPRIGHT;
  const distance = upright ? 3.4 : BENCH_VIEW.distance;
  const y = floorY + sheet.y;
  return {
    position: [sheet.x + sheet.nx * distance, y - BENCH_VIEW.under, sheet.z + sheet.nz * distance],
    target: [sheet.x, y - 0.25, sheet.z],
    fov: upright ? 62 : BENCH_VIEW.fov,
    exact: upright,
  };
}

export function atelierView(thing: AtelierThing, aspect: number, floorY: number, look: { x: number; y: number }): SeatView {
  const upright = aspect < UPRIGHT;
  switch (thing) {
    case "macaw": {
      const position: [number, number, number] = upright ? [9.4, 1.5, -5.6] : [7.2, 1.45, -5.3];
      return { position: [position[0], floorY + position[1], position[2]], target: [MACAW.x - 0.6, floorY + MACAW.y + 0.3, MACAW.z + 0.2], fov: upright ? 74 : 52, exact: upright };
    }
    case "book": {
      const top = BENCHES.coffee.height;
      // From the bench's side, over the book, a little turned by the pointer: the farm moves against the page.
      // A phone held upright has room for one page at a time: the left one first (the name, the drawing,
      // the tab to open the project), the farm when the finger goes to the right of the screen.
      const sway = upright ? 0 : 0.14;
      const back = upright ? 0.9 : 0.62;
      const rise = upright ? 1.3 : 0.98;
      const across = upright ? COFFEE_BOOK.width / 4 - Math.max(0, look.x) * (COFFEE_BOOK.width / 2) : -look.x * sway;
      return {
        position: [COFFEE_BOOK.x + across, floorY + top + rise + look.y * 0.06, COFFEE_BOOK.z - COFFEE_BOOK.depth / 2 - back],
        target: [COFFEE_BOOK.x + (upright ? across : across * 0.3), floorY + top + 0.03, COFFEE_BOOK.z + 0.04],
        fov: upright ? 62 : 44,
        exact: upright,
      };
    }
    case "wave": {
      const middle = (WAVE.x0 + WAVE.x1) / 2;
      return { position: [middle, floorY + 1.7, WAVE.z + (upright ? 4.4 : 3.0)], target: [middle, floorY + 1.55, WAVE.z], fov: upright ? 70 : 48, exact: upright };
    }
    case "city": {
      return {
        // On the bench of games, along the front wall: seen from the room's side.
        position: [PAPER_CITY.x - 0.3, floorY + BENCHES.concepts.height + (upright ? 1.9 : 1.25), PAPER_CITY.z - (upright ? 2.6 : 1.9)],
        target: [PAPER_CITY.x, floorY + BENCHES.concepts.height + 0.1, PAPER_CITY.z + 0.05],
        fov: upright ? 66 : 46,
        exact: upright,
      };
    }
  }
}
