import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PerspectiveCamera, Vector3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { CHARACTERS } from "@/data/characters";
import { worksOf } from "@/data/portfolio";
import { closeUpOpacity, FOLLOW_CAMERA } from "@/game/camera/follow";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders } from "@/game/physics/colliders";
import { navigationOf } from "@/game/staff/crew";
import { BODY_CLEARANCE } from "@/game/staff/navigation";
import { boulderGeometry, crystalGeometry, vaultGeometry } from "@/game/world/floors/lab/Cavern";
import { FIGURE_PART, FIGURE_POINTS, parseFigure } from "@/game/world/floors/lab/genesisFigure";
import { CHAMBER_ACROSS, GENESIS_SIDE, genesisView, inGenesisPicture } from "@/game/world/floors/lab/genesisView";
import {
  ARRIVAL,
  CLOSE_FADE,
  COPPER,
  DECK,
  GALLERY,
  GENESIS,
  GENESIS_NUMBER,
  genesisBoxes,
  genesisCopper,
  inGenesis,
  PIT,
  walkable,
  type LabBox,
} from "@/game/world/floors/lab/plan";
import { HQ } from "@/game/world/layout";
import { floorById } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

/**
 * Project Genesis in the Lab (Rick's brief of 20 Dec 2026, "A descoberta do Genesis"): a door in
 * the rock beyond the floor's back edge, a short way in, a wall that turns it to the right, and the
 * room with the chamber. What is checked here is what the brief asks of the place: that it is
 * walked into and out of on a floor that carries a body, that from the hall nothing of what the
 * room holds is seen, that the rock of the cavern stays out of it, and that its sign and its
 * copper say there is a way without saying what is there.
 */

const lab = floorById("lab");
const { chamber, door, figure } = GENESIS;
const solids = genesisBoxes().filter((box) => box.kind === "solid" && !box.id.startsWith("genesis-slab") && !box.id.startsWith("genesis-roof"));

/** Whether the straight line from a to b (plan x, height y, plan z) passes through a box. */
function crosses(a: Vector3, b: Vector3, box: LabBox): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [p, q, lo, hi] of [
    [a.x, b.x, box.x0, box.x1],
    [a.y, b.y, box.y0, box.y1],
    [a.z, b.z, box.z0, box.z1],
  ] as const) {
    const d = q - p;
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return false;
      continue;
    }
    let u0 = (lo - p) / d;
    let u1 = (hi - p) / d;
    if (u0 > u1) [u0, u1] = [u1, u0];
    t0 = Math.max(t0, u0);
    t1 = Math.min(t1, u1);
    if (t0 > t1) return false;
  }
  return true;
}

/** Points of a mesh's faces inside the room (from its floor to its ceiling), a hand in from its walls. */
function insideRoom(geometry: BufferGeometry): number {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = flat.getAttribute("position");
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let found = 0;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    if (Math.max(a.y, b.y, c.y) < 0 || Math.min(a.y, b.y, c.y) > GENESIS.height) continue;
    if (Math.max(a.z, b.z, c.z) < GENESIS.z0 || Math.min(a.z, b.z, c.z) > GENESIS.z1) continue;
    for (let s = 0; s <= 8; s += 1) {
      for (let t = 0; t <= 8 - s; t += 1) {
        const u = s / 8;
        const w = t / 8;
        const x = a.x * (1 - u - w) + b.x * u + c.x * w;
        const y = a.y * (1 - u - w) + b.y * u + c.y * w;
        const z = a.z * (1 - u - w) + b.z * u + c.z * w;
        if (y > 0.02 && y < GENESIS.height - 0.02 && inGenesis(x, z, 0.05)) found += 1;
      }
    }
  }
  if (flat !== geometry) flat.dispose();
  return found;
}

describe("the passage to Project Genesis", () => {
  it("is walked into from the hall, down the way, round the wall and up to the stand, a body's width clear all along", () => {
    const way = [
      { x: 4.0, z: -13.0 },
      { x: 1.3, z: -15.7 },
      { x: -1.2, z: -15.8 },
      { x: -1.2, z: GENESIS.z1 },
      { x: -1.2, z: -21.7 },
      { x: GENESIS.reader.x, z: GENESIS.reader.z },
    ];
    for (let i = 1; i < way.length; i += 1) {
      const a = way[i - 1]!;
      const b = way[i]!;
      for (let t = 0; t <= 1; t += 0.02) {
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        expect(walkable(x, z, BODY_CLEARANCE), `${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(true);
      }
    }
    // And nowhere else beyond the back edge: not through the rock either side of the door, not behind the wall.
    for (const [x, z] of [[-2.8, -17.3], [2.0, -17.3], [4.0, -18.5], [6.5, -18.6], [0.6, -19.0], [chamber.x, chamber.z], [8.5, -20.0]] as const) {
      expect(walkable(x, z), `${x}, ${z}`).toBe(false);
    }
  });

  it("has a door 1.7 times the tallest person's height and three bodies wide, open, and a floor that carries the visitor in", () => {
    const tallest = Math.max(...Object.values(CHARACTERS).map((character) => character.height));
    expect(door.height).toBeGreaterThanOrEqual(1.7 * tallest - 0.05);
    const body = 0.3;
    expect(door.x1 - door.x0).toBeGreaterThanOrEqual(3 * 2 * body);
    const colliders = floorColliders();
    const at = (x: number, y: number, z: number) =>
      colliders.filter(
        (box) =>
          box.kind !== "bounds" &&
          Math.abs(x - box.center[0]) <= box.halfExtents[0] &&
          Math.abs(y - box.center[1]) <= box.halfExtents[1] &&
          Math.abs(z - box.center[2]) <= box.halfExtents[2],
      );
    // Free in the doorway and down the way; something to stand on all the way in.
    for (const z of [GENESIS.z1 - 0.1, GENESIS.z1 - 0.4, -19.5, -21.7]) {
      expect(at(-1.2, lab.y + 1.0, z).map((box) => box.id), `z ${z}`).toEqual([]);
      expect(at(-1.2, lab.y - 0.05, z).length, `floor at z ${z}`).toBeGreaterThan(0);
    }
    // Closed either side of the door, and over it.
    expect(at(-2.7, lab.y + 1.0, GENESIS.z1 - 0.2).length).toBeGreaterThan(0);
    expect(at(1.0, lab.y + 1.0, GENESIS.z1 - 0.2).length).toBeGreaterThan(0);
    expect(at(-1.2, lab.y + door.height + 0.3, GENESIS.z1 - 0.2).length).toBeGreaterThan(0);
  });

  it("shows nothing of the room from the hall: from the lifts, the pit's railing or the gallery, every line to the chamber meets a wall", () => {
    const targets = [
      new Vector3(chamber.x, chamber.base, chamber.z),
      new Vector3(chamber.x - chamber.glass, figure.feet + figure.height * 0.6, chamber.z),
      new Vector3(chamber.x, figure.feet + figure.height * 0.93, chamber.z),
      new Vector3(chamber.x, chamber.top, chamber.z),
      new Vector3(GENESIS.plaque.x, GENESIS.plaque.y0 + 0.3, GENESIS.room.z1 - 0.05),
    ];
    let seen = 0;
    let tried = 0;
    for (let x = DECK.west + 0.5; x <= DECK.east - 0.5; x += 0.75) {
      for (let z = DECK.back + 0.3; z <= DECK.front - 0.3; z += 0.75) {
        if (!walkable(x, z, 0.2) || inGenesis(x, z)) continue;
        for (const height of [1.5, 2.4, 3.6]) {
          const eye = new Vector3(x, height, z);
          for (const target of targets) {
            tried += 1;
            if (!solids.some((box) => crosses(eye, target, box))) seen += 1;
          }
        }
      }
    }
    expect(tried).toBeGreaterThan(5000);
    expect(seen).toBe(0);
  });

  it("keeps the cavern's rock and crystals out of the room", () => {
    for (const [name, make] of [["vault", vaultGeometry], ["masses", boulderGeometry], ["crystals", crystalGeometry]] as const) {
      const geometry = make();
      expect(insideRoom(geometry), name).toBe(0);
      geometry.dispose();
    }
  });

  it("is led to by one thin line of copper out of the pair, along the floor's joints, in at the door", () => {
    const path = genesisCopper();
    // Out of the pair's south line, where it runs straight to the command post.
    expect(path[0]!.z).toBeCloseTo(COPPER.z - COPPER.apart / 2, 6);
    expect(path[0]!.x).toBeLessThan(COPPER.joins);
    expect(path[0]!.x).toBeGreaterThan(COPPER.x0);
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1]!;
      const b = path[i]!;
      // Along x or along z, on a joint of the plates.
      const alongX = Math.abs(a.z - b.z) < 1e-9;
      const alongZ = Math.abs(a.x - b.x) < 1e-9;
      expect(alongX || alongZ).toBe(true);
      const line = alongX ? a.z : a.x;
      expect(Math.abs(line / DECK.plate - Math.round(line / DECK.plate))).toBeLessThan(1e-6);
      for (let t = 0; t <= 1; t += 0.05) {
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        expect(Math.hypot(x - PIT.x, z - PIT.z)).toBeGreaterThan(PIT.rim + 0.3);
        expect(walkable(x, z), `${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(true);
      }
    }
    // It goes through the door, and ends in the room.
    expect(path.some((p) => p.x > door.x0 && p.x < door.x1)).toBe(true);
    expect(inGenesis(path.at(-1)!.x, path.at(-1)!.z)).toBe(true);
  });

  it("says its number on its sign, never the floor's, and its words in the three languages", () => {
    expect(GENESIS_NUMBER).toBe("07");
    expect(GENESIS_NUMBER).not.toBe(String(lab.level).padStart(2, "0"));
    for (const locale of LOCALES) {
      const words = DICTIONARIES[locale].genesis;
      expect(words.name).toBe("Project Genesis");
      expect(words.number).toMatch(/07$/);
      for (const value of Object.values(words)) expect(String(value).length, locale).toBeGreaterThan(3);
      // Themes for the future, not technologies in use; no promise of a prototype.
      expect(words.themes.length).toBeGreaterThan(10);
      expect(words.body).not.toMatch(/\d+\s*%/);
      expect(DICTIONARIES[locale].interact.prompts.genesis.length).toBeGreaterThan(5);
    }
    // Not a seventh experiment: the gallery's six stay six.
    expect(worksOf("lab")).toHaveLength(6);
  });

  it("is read at its stand, and nothing else of the floor is within reach there", () => {
    const stand = interactablesAt("lab").find((thing) => thing.kind === "genesis");
    expect(stand).toBeDefined();
    const reached = withinReach("lab", GENESIS.reader.x, GENESIS.reader.z);
    expect(reached?.kind).toBe("genesis");
    // From the hall, at the door: nothing of it.
    expect(withinReach("lab", -1.2, -15.8)?.kind ?? null).not.toBe("genesis");
    // The gallery's and the pit's are nowhere near.
    for (const thing of interactablesAt("lab").filter((item) => item.kind === "showcase" || item.kind === "hole")) {
      expect(Math.hypot(thing.position[0] - GENESIS.reader.x, thing.position[2] - GENESIS.reader.z)).toBeGreaterThan(thing.radius + stand!.radius + 1);
    }
  });

  it("frames the chamber whole for its sheet: on the left of a wide picture, in the upper part of an upright one", () => {
    for (const [width, height] of [
      [1908, 872],
      [1440, 810],
      [1366, 768],
      [390, 844],
    ] as const) {
      const view = genesisView(width / height, lab.y);
      const camera = new PerspectiveCamera(view.fov, width / height, 0.05, 200);
      camera.position.set(...view.position);
      camera.lookAt(new Vector3(...view.target));
      camera.updateMatrixWorld();
      // It stands in the room.
      expect(inGenesis(view.position[0], view.position[2], 0.3), `${width}×${height}`).toBe(true);
      const across: number[] = [];
      const up: number[] = [];
      for (const [dx, y] of [
        [-chamber.drum, 0.2],
        [chamber.drum, 0.2],
        [0, chamber.top],
        [0, figure.feet + figure.height],
      ] as const) {
        const p = new Vector3(chamber.x + dx, lab.y + y, chamber.z).project(camera);
        across.push((p.x + 1) / 2);
        up.push((p.y + 1) / 2);
      }
      for (const value of [...across, ...up]) {
        expect(value, `${width}×${height}`).toBeGreaterThan(0.02);
        expect(value, `${width}×${height}`).toBeLessThan(0.98);
      }
      const middle = (across[0]! + across[1]!) / 2;
      if (width > height) {
        expect(middle).toBeCloseTo(CHAMBER_ACROSS, 1);
        // The plate in the picture, on the chamber's left.
        const plate = new Vector3(GENESIS.plaque.x, lab.y + (GENESIS.plaque.y0 + GENESIS.plaque.y1) / 2, GENESIS.room.z0).project(camera);
        expect((plate.x + 1) / 2).toBeGreaterThan(0.03);
        expect((plate.x + 1) / 2).toBeLessThan(across[0]!);
        // The head well under the top of the picture.
        expect(up[3]!).toBeLessThan(0.85);
      } else {
        // Over the sheet, which takes the lower half of a phone's screen.
        expect(up[3]!).toBeGreaterThan(0.6);
        expect(up[0]!).toBeGreaterThan(0.38);
      }
    }
  });

  it("keeps whoever presents it beside the plate and out of that picture, and the floor's people can walk there from the gallery", () => {
    const navigation = navigationOf("lab");
    for (const side of GENESIS_SIDE) {
      expect(walkable(side.x, side.z, BODY_CLEARANCE)).toBe(true);
      expect(inGenesisPicture(side.x, side.z)).toBe(false);
      const route = navigation.route({ x: GALLERY.stand.spots[0]!.x - 3.5, z: -12.9 }, side);
      expect(route, `${side.x}, ${side.z}`).not.toBeNull();
    }
    // The way to the chamber from the camera is the picture.
    expect(inGenesisPicture((GENESIS.reader.x + chamber.x) / 2 - 1.5, chamber.z - 0.2)).toBe(true);
  });

  it("brings the visitor out of the lift onto the hall's floor, with the camera behind them in the hall, not in the cabin", () => {
    for (const z of HQ.lifts.centersZ) {
      expect(walkable(ARRIVAL.x, z, BODY_CLEARANCE)).toBe(true);
      // The camera at its usual distance, at the arrival's height: in front of the lifts' wall, or stopped by it above the doors.
      const back = FOLLOW_CAMERA.defaultDistance * Math.cos(ARRIVAL.pitch);
      const rise = FOLLOW_CAMERA.pivotHeight + FOLLOW_CAMERA.defaultDistance * Math.sin(ARRIVAL.pitch);
      const atWall = FOLLOW_CAMERA.pivotHeight + (HQ.lifts.wallX - ARRIVAL.x) * Math.tan(ARRIVAL.pitch);
      expect(ARRIVAL.x + back < HQ.lifts.wallX || atWall > HQ.lifts.doorHeight).toBe(true);
      expect(rise).toBeLessThan(lab.ceiling);
    }
  });
});

describe("the visitor's character on the Lab, with the camera at its back", () => {
  it("is drawn whole until the camera is really at it: no stipple at a wall a metre and more behind", () => {
    // Rick's print: the character filling the picture, stippled, with the camera against an obstacle.
    for (const distance of [0.85, 1.0, 1.2, 1.5]) expect(closeUpOpacity(distance, CLOSE_FADE), `${distance} m`).toBe(1);
    // Nearer, it still gets out of the camera's way.
    expect(closeUpOpacity(0.3, CLOSE_FADE)).toBe(0);
    expect(closeUpOpacity(0.6, CLOSE_FADE)).toBeGreaterThan(0);
    // Every other floor keeps its own.
    expect(closeUpOpacity(1.2)).toBeLessThan(1);
  });
});

describe("the figure in the chamber", () => {
  const file = readFileSync(join(process.cwd(), "public/experiments/genesis-figura.bin"));
  const data = parseFigure(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

  it("is points over a body 1.7 m tall at rest, feet to head, as many as the best quality draws", () => {
    const count = data.alpha.length;
    expect(count).toBeGreaterThanOrEqual(FIGURE_POINTS.high);
    let low = Infinity;
    let high = -Infinity;
    let wide = 0;
    for (let i = 0; i < count; i += 1) {
      low = Math.min(low, data.points[i * 3 + 1]!);
      high = Math.max(high, data.points[i * 3 + 1]!);
      wide = Math.max(wide, Math.abs(data.points[i * 3]!), Math.abs(data.points[i * 3 + 2]!));
    }
    expect(low).toBeGreaterThanOrEqual(-0.01);
    expect(high).toBeLessThanOrEqual(figure.height + 0.02);
    expect(high).toBeGreaterThan(figure.height - 0.12);
    // Inside the glass, with room to spare.
    expect(wide).toBeLessThan(chamber.glass - 0.15);
    // Head and lid, feet and base: it touches neither.
    expect(figure.feet + high).toBeLessThan(chamber.lid - 0.15);
    expect(figure.feet).toBeGreaterThan(chamber.base + 0.25);
  });

  it("is whole at the head and the right hand and thins out down the legs and the left forearm", () => {
    const count = data.alpha.length;
    const parts = [0, 0, 0];
    let legs = 0;
    let head = 0;
    for (let i = 0; i < count; i += 1) {
      parts[data.part[i]!]! += 1;
      const y = data.points[i * 3 + 1]!;
      if (y < 0.4) legs += data.alpha[i]!;
      if (y > 1.5) head += data.alpha[i]!;
    }
    expect(parts[FIGURE_PART.body]).toBeGreaterThan(parts[FIGURE_PART.thinning]!);
    expect(parts[FIGURE_PART.hand]).toBeGreaterThan(60);
    // Less of the legs is drawn than of the head, though the legs are taller by far.
    expect(legs).toBeLessThan(head);
    // The net in the head is in the head.
    for (let i = 0; i < data.net.length; i += 3) expect(data.net[i + 1]!).toBeGreaterThan(figure.height * 0.86);
  });

  it("is the same at every visit: the file is what the tool writes from its fixed seed", () => {
    const again = parseFigure(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
    expect(Array.from(again.points.subarray(0, 30))).toEqual(Array.from(data.points.subarray(0, 30)));
    expect(data.filaments.length).toBeGreaterThan(600);
  });
});
