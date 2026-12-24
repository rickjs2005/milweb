import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Matrix4, PlaneGeometry, Quaternion, TorusGeometry, Vector3 } from "three";
import { at, Kit, rod } from "../lab/hardware";
import { seeded } from "./drawings";
import { ARTIST, BEAMS, BENCH_SPECS, BENCHES, COLUMNS, INDEX, LIFTS, onWall, ROOM, SHEET, SKYLIGHT, STOOL, STOOLS, TABLE, type PlanBox } from "./plan";
import { LAMPS, TONE } from "./shading";

/**
 * The atelier's architecture and its furniture as merged geometry (lab/hardware.ts Kit: a tone for
 * each vertex, and `ridge` for the grain of wood): one draw for the shell, one for what stands in
 * it. Floor-relative: the floor is y 0. The lifts are the building's (FloorRuntime keeps them).
 */

/** A box from its two corners. */
function slab(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): { geometry: BoxGeometry; place: Matrix4 } {
  return { geometry: new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), place: at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) };
}
function addSlab(kit: Kit, tone: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, ridge?: (x: number, y: number, z: number) => number): void {
  const { geometry, place } = slab(x0, x1, y0, y1, z0, z1);
  kit.add(geometry, tone, { place, ridge });
}

/** Wood grain along x, along z or up a leg. */
const alongX = (x: number) => x * 0.9;
const alongZ = (_x: number, _y: number, z: number) => z * 0.9;
const alongY = (_x: number, y: number) => y * 0.9;

/**
 * The shell: the floor, the walls of warm concrete to the ceiling twice the other floors' height,
 * the ceiling's dark slab round the skylight's opening, its well and its bars, the beams across the
 * room, the steel columns along the long walls, the lines of light between the beams.
 */
export function shellGeometry(): BufferGeometry {
  const kit = new Kit();
  const { west, east, back, front, ceiling } = ROOM;
  const wall = 0.3;
  // The floor, a little beyond the walls.
  kit.add(new PlaneGeometry(east - west + 0.6, front - back + 0.6).rotateX(-Math.PI / 2), TONE.floor, { place: at((west + east) / 2, 0, (back + front) / 2) });
  // Walls: far (west), back, front; over the lifts' block, and beside it.
  addSlab(kit, TONE.concrete, west - wall, west, 0, ceiling + 0.4, back - wall, front + wall);
  addSlab(kit, TONE.concrete, west, east + wall, 0, ceiling + 0.4, back - wall, back);
  addSlab(kit, TONE.concrete, west, east + wall, 0, ceiling + 0.4, front, front + wall);
  addSlab(kit, TONE.concrete, east, east + wall, LIFTS.top, ceiling + 0.4, back, front);
  addSlab(kit, TONE.concrete, east, east + wall, 0, LIFTS.top, back, LIFTS.far);
  addSlab(kit, TONE.concrete, east, east + wall, 0, LIFTS.top, LIFTS.near, front);
  // A plinth of darker concrete along the foot of the walls.
  addSlab(kit, TONE.charcoal, west, west + 0.03, 0, 0.12, back, front);
  addSlab(kit, TONE.charcoal, west, east, 0, 0.12, back, back + 0.03);
  addSlab(kit, TONE.charcoal, west, east, 0, 0.12, front - 0.03, front);
  // The ceiling: a dark slab, open over the skylight.
  const { x0, x1, z0, z1 } = SKYLIGHT;
  const t = 0.35;
  addSlab(kit, TONE.charcoal, west, x0, ceiling, ceiling + t, back, front);
  addSlab(kit, TONE.charcoal, x1, east, ceiling, ceiling + t, back, front);
  addSlab(kit, TONE.charcoal, x0, x1, ceiling, ceiling + t, z1, front);
  addSlab(kit, TONE.charcoal, x0, x1, ceiling, ceiling + t, back, z0);
  // The skylight's well (pale, it catches the light) and its bars between the panes, up in it.
  const well = 0.7;
  addSlab(kit, TONE.plaster, x0 - 0.05, x0, ceiling, ceiling + well, z0, z1);
  addSlab(kit, TONE.plaster, x1, x1 + 0.05, ceiling, ceiling + well, z0, z1);
  addSlab(kit, TONE.plaster, x0, x1, ceiling, ceiling + well, z0 - 0.05, z0);
  addSlab(kit, TONE.plaster, x0, x1, ceiling, ceiling + well, z1, z1 + 0.05);
  for (let x = x0 + SKYLIGHT.pane; x < x1 - 0.1; x += SKYLIGHT.pane) addSlab(kit, TONE.steel, x - 0.035, x + 0.035, ceiling + well - 0.12, ceiling + well - 0.02, z0, z1);
  for (let z = z0 + SKYLIGHT.pane; z < z1 - 0.1; z += SKYLIGHT.pane) addSlab(kit, TONE.steel, x0, x1, ceiling + well - 0.12, ceiling + well - 0.02, z - 0.035, z + 0.035);
  // Beams across the room, dark wood, under the ceiling.
  for (let x = west + BEAMS.every; x < east - 0.5; x += BEAMS.every) {
    addSlab(kit, TONE.woodDark, x - BEAMS.width / 2, x + BEAMS.width / 2, ceiling - BEAMS.depth, ceiling, back, front, alongZ);
  }
  // Lines of light along the ceiling, between the beams, over the front half (the back half has the sky).
  for (let x = west + BEAMS.every * 1.5; x < east - 1; x += BEAMS.every) {
    if (x > x0 - 0.5 && x < x1 + 0.5) {
      addSlab(kit, TONE.lamp, x - 0.03, x + 0.03, ceiling - 0.03, ceiling, z1 + 0.8, front - 0.8);
      continue;
    }
    addSlab(kit, TONE.lamp, x - 0.03, x + 0.03, ceiling - 0.03, ceiling, back + 0.8, front - 0.8);
  }
  // Steel columns along the long walls, carrying the beams.
  for (const x of COLUMNS.xs) {
    for (const z of [back + COLUMNS.flange, front - COLUMNS.flange]) {
      addSlab(kit, TONE.steel, x - 0.16, x + 0.16, 0, ceiling - BEAMS.depth, z - 0.03, z + 0.03);
      addSlab(kit, TONE.steel, x - 0.025, x + 0.025, 0, ceiling - BEAMS.depth, z - 0.16, z + 0.16);
    }
  }
  return kit.build();
}

/** The four legs, a top and a shelf under it: a bench of the atelier. */
function bench(kit: Kit, box: PlanBox, top: number, legs: number): void {
  const thick = 0.06;
  addSlab(kit, top, box.x0, box.x1, box.height - thick, box.height, box.z0, box.z1, alongX);
  addSlab(kit, TONE.woodDark, box.x0 + 0.08, box.x1 - 0.08, 0.22, 0.25, box.z0 + 0.08, box.z1 - 0.08, alongX);
  for (const x of [box.x0 + 0.08, box.x1 - 0.08]) {
    for (const z of [box.z0 + 0.08, box.z1 - 0.08]) addSlab(kit, legs, x - 0.03, x + 0.03, 0, box.height - thick, z - 0.03, z + 0.03, alongY);
  }
}

/** An articulated lamp: a heavy round foot, two arms, a cone of charcoal over a bulb lit warm. */
function lamp(kit: Kit, x: number, z: number, footY: number, toward: { x: number; z: number }, light: { x: number; y: number; z: number }): void {
  kit.add(rod(0.09, 0.03, "y", 16), TONE.charcoal, { place: at(x, footY + 0.015, z) });
  const elbow = { x: x + (toward.x - x) * 0.25, y: footY + 0.48, z: z + (toward.z - z) * 0.25 };
  const arm = (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => {
    const along = new Vector3(to.x - from.x, to.y - from.y, to.z - from.z);
    const length = along.length();
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.normalize());
    const place = new Matrix4().compose(new Vector3((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), turn, new Vector3(1, 1, 1));
    kit.add(new CylinderGeometry(0.012, 0.012, length, 6), TONE.charcoal, { place });
  };
  const foot = { x, y: footY + 0.03, z };
  arm(foot, elbow);
  arm(elbow, light);
  const head = new ConeGeometry(0.11, 0.18, 14, 1, true);
  kit.add(head, TONE.charcoal, { place: at(light.x, light.y + 0.02, light.z, 0.35, 0, 0) });
  kit.add(rod(0.045, 0.05, "y", 10), TONE.lamp, { place: at(light.x, light.y - 0.06, light.z) });
}

/** A cup of pencils on a bench. */
function pencils(kit: Kit, x: number, y: number, z: number, random: () => number): void {
  kit.add(rod(0.045, 0.11, "y", 10), random() < 0.5 ? TONE.charcoal : TONE.terracotta, { place: at(x, y + 0.055, z) });
  for (let i = 0; i < 6; i += 1) {
    const a = random() * Math.PI * 2;
    const lean = 0.06 + random() * 0.18;
    const tone = [TONE.orange, TONE.wood, TONE.charcoal, TONE.wood, TONE.green][Math.floor(random() * 5)]!;
    kit.add(rod(0.006, 0.19, "y", 6), tone, { place: at(x + Math.cos(a) * 0.018, y + 0.13, z + Math.sin(a) * 0.018, Math.sin(a) * lean, 0, Math.cos(a) * lean) });
  }
}

/** A stack of books lying on a bench, their spines in the room's few colours. */
function books(kit: Kit, x: number, y: number, z: number, count: number, random: () => number, turn = 0): void {
  let height = y;
  for (let i = 0; i < count; i += 1) {
    const thick = 0.03 + random() * 0.03;
    const tone = [TONE.orange, TONE.paper, TONE.charcoal, TONE.terracotta, TONE.green, TONE.paper][Math.floor(random() * 6)]!;
    kit.add(new BoxGeometry(0.24 + random() * 0.08, thick, 0.17 + random() * 0.05), tone, { place: at(x, height + thick / 2, z, 0, turn + (random() - 0.5) * 0.3, 0) });
    height += thick;
  }
}

/** Models of paper: white blocks, a stepped tower, a folded roof, on a board. */
function paperModels(kit: Kit, x: number, y: number, z: number, random: () => number): void {
  kit.add(new BoxGeometry(0.62, 0.015, 0.42), TONE.woodDark, { place: at(x, y + 0.0075, z) });
  for (let i = 0; i < 9; i += 1) {
    const w = 0.06 + random() * 0.07;
    const h = 0.05 + random() * 0.26;
    const px = x - 0.25 + random() * 0.5;
    const pz = z - 0.16 + random() * 0.32;
    kit.add(new BoxGeometry(w, h, w * (0.8 + random() * 0.6)), TONE.paper, { place: at(px, y + 0.015 + h / 2, pz, 0, random(), 0) });
  }
  kit.add(new ConeGeometry(0.08, 0.09, 4), TONE.paper, { place: at(x + 0.2, y + 0.21, z - 0.08, 0, Math.PI / 4, 0) });
  kit.add(new BoxGeometry(0.11, 0.17, 0.11), TONE.paper, { place: at(x + 0.2, y + 0.1, z - 0.08) });
}

/** An easel of wood leaning on the wall, carrying a board (the study on it is drawn on its own). */
function easel(kit: Kit, x: number, z: number, y0: number, width: number, height: number): void {
  addSlab(kit, TONE.cork, x - width / 2, x + width / 2, y0, y0 + height, z - 0.025, z, alongX);
  addSlab(kit, TONE.wood, x - width / 2 - 0.03, x + width / 2 + 0.03, y0 - 0.04, y0, z - 0.08, z + 0.02, alongX);
}

/**
 * Where the boards stand on the benches, for the studies taped to them: middle, size, over the floor.
 * Only the artist's now: the benches of games have the collection's rail over them instead.
 */
export const BOARDS: readonly { x: number; z: number; y: number; width: number; height: number }[] = [{ x: -10.8, z: -1.98, y: 1.6, width: 1.3, height: 0.86 }];

/**
 * What stands in the room: the drawing table on its trestles, the benches with their lamps, cups of
 * pencils, books and paper models, the boards the studies are taped to, the stools, the lectern of
 * the index. Things on the benches are near enough to be looked at: they are small, and many.
 */
export function furnitureGeometry(): BufferGeometry {
  const kit = new Kit();
  const random = seeded(91);
  // The drawing table: a thick top of natural wood on two trestles of darker wood.
  const t = TABLE;
  addSlab(kit, TONE.wood, t.x0, t.x1, t.height - t.top, t.height, t.z0, t.z1, alongZ);
  for (const z of [t.z0 + 0.55, t.z1 - 0.55]) {
    for (const side of [-1, 1]) {
      const x = (t.x0 + t.x1) / 2 + side * 0.42;
      kit.add(new BoxGeometry(0.09, t.height - t.top, 0.12), TONE.woodDark, { place: at(x, (t.height - t.top) / 2, z, 0, 0, side * -0.32), ridge: alongY });
    }
    addSlab(kit, TONE.woodDark, t.x0 + 0.25, t.x1 - 0.25, t.height - t.top - 0.1, t.height - t.top, z - 0.06, z + 0.06, alongX);
    addSlab(kit, TONE.woodDark, t.x0 + 0.1, t.x1 - 0.1, 0, 0.05, z - 0.08, z + 0.08, alongX);
  }
  addSlab(kit, TONE.woodDark, (t.x0 + t.x1) / 2 - 0.05, (t.x0 + t.x1) / 2 + 0.05, 0.34, 0.44, t.z0 + 0.55, t.z1 - 0.55, alongZ);
  // On the table, beside the notebook: a cup of pencils, a few books, a rule.
  pencils(kit, t.x1 - 0.25, t.height, t.z0 + 0.6, random);
  books(kit, t.x0 + 0.35, t.height, t.z1 - 0.45, 4, random, 0.3);
  addSlab(kit, TONE.brass, t.x1 - 0.5, t.x1 - 0.46, t.height, t.height + 0.006, t.z1 - 1.3, t.z1 - 0.5);

  // The benches.
  bench(kit, BENCHES.coffee, TONE.wood, TONE.steel);
  bench(kit, BENCHES.concepts, TONE.wood, TONE.steel);
  bench(kit, BENCHES.artist, TONE.wood, TONE.steel);
  bench(kit, BENCHES.wave, TONE.concrete, TONE.steel);
  bench(kit, BENCHES.stories, TONE.wood, TONE.steel);
  bench(kit, BENCHES.archives, TONE.wood, TONE.steel);
  bench(kit, BENCHES.showcases, TONE.wood, TONE.steel);
  // The lamps, over the light points the shader knows (shading.ts, LAMPS).
  const [coffeeLamp, conceptLamp, artistLamp, showcaseLamp] = LAMPS;
  if (coffeeLamp) lamp(kit, 8.45, -2.2, BENCHES.coffee.height, coffeeLamp, coffeeLamp);
  if (conceptLamp) lamp(kit, 3.9, -2.1, BENCHES.concepts.height, conceptLamp, conceptLamp);
  if (artistLamp) lamp(kit, -9.7, -2.15, BENCHES.artist.height, artistLamp, artistLamp);
  if (showcaseLamp) lamp(kit, -1.35, -15.25, BENCHES.showcases.height, showcaseLamp, showcaseLamp);
  // What lies on the benches.
  pencils(kit, 5.9, BENCHES.coffee.height, -3.05, random);
  books(kit, 8.5, BENCHES.coffee.height, -3.1, 3, random);
  pencils(kit, 0.5, BENCHES.concepts.height, -2.55, random);
  books(kit, 3.7, BENCHES.concepts.height, -2.6, 5, random, 0.2);
  pencils(kit, -11.8, BENCHES.artist.height, -2.6, random);
  books(kit, -9.7, BENCHES.artist.height, -2.85, 2, random);
  pencils(kit, 8.1, BENCHES.wave.height, -14.75, random);
  books(kit, 4.0, BENCHES.wave.height, -14.8, 4, random, 0.4);
  pencils(kit, -14.18, BENCHES.stories.height, -8.2, random);
  books(kit, -13.9, BENCHES.archives.height, -12.76, 3, random, 1.4);
  // Paper models where the archives have a slot to spare.
  paperModels(kit, -13.82, BENCHES.archives.height, -13.2, random);
  pencils(kit, 1.68, BENCHES.showcases.height, -15.3, random);
  // The artist's drawing board, tilted towards them.
  kit.add(new BoxGeometry(1.0, 0.03, 0.7), TONE.wood, { place: at(ARTIST.x, BENCHES.artist.height + 0.16, -2.55, -0.42, 0, 0), ridge: alongX });
  kit.add(new BoxGeometry(0.94, 0.004, 0.64), TONE.paper, { place: at(ARTIST.x, BENCHES.artist.height + 0.178, -2.545, -0.42, 0, 0) });
  // The boards the studies hang on, leaning on the front wall over the benches.
  for (const board of BOARDS) easel(kit, board.x, board.z, board.y - board.height / 2 - 0.04, board.width + 0.08, board.height + 0.08);
  // The collection's rails, a rail of dark wood on each bench's wall, with brass clips for its sheets, and two lamps over it.
  for (const spec of Object.values(BENCH_SPECS)) collectionRail(kit, spec.wall, spec.slots, spec.rail);
  // The stools.
  for (const { x, z } of STOOLS) {
    kit.add(rod(STOOL.radius, 0.05, "y", 18), TONE.wood, { place: at(x, STOOL.height - 0.025, z), ridge: alongX });
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      kit.add(rod(0.016, STOOL.height - 0.04, "y", 6), TONE.steel, { place: at(x + Math.cos(a) * 0.13, (STOOL.height - 0.04) / 2, z + Math.sin(a) * 0.13, Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12) });
    }
    kit.add(new CylinderGeometry(0.15, 0.15, 0.012, 16, 1, true), TONE.steel, { place: at(x, 0.24, z) });
  }
  // The lectern of the index: a slanted top on a column, a foot of steel.
  kit.add(rod(0.05, INDEX.height - 0.08, "y", 10), TONE.steel, { place: at(INDEX.x, (INDEX.height - 0.08) / 2, INDEX.z) });
  kit.add(rod(0.26, 0.03, "y", 20), TONE.steel, { place: at(INDEX.x, 0.015, INDEX.z) });
  const lectern = at(INDEX.x, INDEX.height, INDEX.z, -0.3, INDEX.turn, 0);
  kit.add(new BoxGeometry(INDEX.width, 0.04, INDEX.depth), TONE.woodDark, { place: lectern, ridge: alongX });
  // On it, the notebook of every sketch: open, its tabs out of its edge in the room's colours.
  kit.add(new BoxGeometry(INDEX.width - 0.08, 0.03, INDEX.depth - 0.08), TONE.charcoal, { place: lectern.clone().multiply(at(0, 0.035, 0)) });
  kit.add(new BoxGeometry(INDEX.width - 0.12, 0.012, INDEX.depth - 0.12), TONE.paper, { place: lectern.clone().multiply(at(0, 0.056, 0, 0, 0, 0.02)) });
  [TONE.orange, TONE.green, TONE.terracotta, TONE.paper, TONE.orange].forEach((tone, i) => {
    kit.add(new BoxGeometry(0.05, 0.004, 0.05), tone, { place: lectern.clone().multiply(at(INDEX.width / 2 - 0.02, 0.05, -INDEX.depth / 2 + 0.1 + i * 0.075)) });
  });
  return kit.build();
}

/**
 * A bench's rail of the collection on its wall: a batten of dark wood just over its sheets' top edge,
 * from before the first slot to after the last, a pair of brass clips at every slot (whether a sheet
 * hangs there or not), and a lamp on an arm at either end, its shade turned down to the sheets.
 */
function collectionRail(kit: Kit, wall: "front" | "far" | "back", slots: readonly number[], rail: number): void {
  const lo = Math.min(...slots) - SHEET.width / 2 - 0.3;
  const hi = Math.max(...slots) + SHEET.width / 2 + 0.3;
  // A box along the wall: `along` from a to b, `up` from y0 to y1, `off` the wall from o0 to o1.
  const along = (a: number, b: number, y0: number, y1: number, o0: number, o1: number, tone: number, ridge?: (x: number, y: number, z: number) => number) => {
    const p = onWall(wall, a, y0, o0);
    const q = onWall(wall, b, y1, o1);
    addSlab(kit, tone, Math.min(p.x, q.x), Math.max(p.x, q.x), y0, y1, Math.min(p.z, q.z), Math.max(p.z, q.z), ridge);
  };
  const turn = wall === "far" ? Math.PI / 2 : 0;
  along(lo, hi, rail + 0.01, rail + 0.085, 0, 0.045, TONE.woodDark, wall === "far" ? alongZ : alongX);
  for (const slot of slots) {
    for (const side of [-1, 1]) {
      const at_ = onWall(wall, slot + side * (SHEET.width / 2 - 0.12), rail + 0.005, SHEET.off + 0.004);
      kit.add(new BoxGeometry(0.052, 0.046, 0.02), TONE.brass, { place: at(at_.x, at_.y, at_.z, 0, turn, 0) });
      const lever = onWall(wall, slot + side * (SHEET.width / 2 - 0.12), rail + 0.04, SHEET.off + 0.02);
      kit.add(new TorusGeometry(0.018, 0.0025, 4, 10, Math.PI), TONE.brass, { place: at(lever.x, lever.y, lever.z, 0.5, turn, 0) });
    }
  }
  for (const end of [lo + 0.2, hi - 0.2]) {
    const foot = onWall(wall, end, rail + 0.62, 0.02);
    kit.add(rod(0.035, 0.03, "z", 10), TONE.charcoal, { place: at(foot.x, foot.y, foot.z, 0, turn, 0) });
    const reach = onWall(wall, end, rail + 0.62, 0.36);
    const arm = new Vector3(reach.x - foot.x, 0, reach.z - foot.z);
    const length = arm.length();
    kit.add(new CylinderGeometry(0.01, 0.01, length, 6), TONE.charcoal, {
      place: new Matrix4().compose(new Vector3((foot.x + reach.x) / 2, foot.y, (foot.z + reach.z) / 2), new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), arm.normalize()), new Vector3(1, 1, 1)),
    });
    // The shade, its mouth turned down and in towards the wall, and the bulb in it.
    const tilt = wall === "front" ? -0.55 : wall === "back" ? 0.55 : 0;
    const roll = wall === "far" ? -0.55 : 0;
    kit.add(new ConeGeometry(0.09, 0.15, 14, 1, true), TONE.charcoal, { place: at(reach.x, reach.y - 0.02, reach.z, tilt, 0, roll) });
    kit.add(rod(0.035, 0.04, "y", 10), TONE.lamp, { place: at(reach.x, reach.y - 0.08, reach.z) });
  }
}
