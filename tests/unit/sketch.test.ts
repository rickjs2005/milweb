import { describe, expect, it } from "vitest";
import { worksOf } from "@/data/portfolio";
import { markLevel, MARKS } from "@/game/world/floors/SketchMarks";
import { STUDY, studyView } from "@/game/world/floors/study";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { faceVector, floorById, ROOM } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

const room = floorById("sketches");
const solid = floorColliders().filter((collider) => collider.id.startsWith("sketches-"));

describe("the marks round a screen of the sketch room", () => {
  it("are drawn as one watches, up to where they are wanted, and rubbed out faster than they are drawn", () => {
    const frame = 1 / 60;
    let level = 0;
    let drawn = 0;
    while (level < 1) {
      level = markLevel(level, 1, frame);
      drawn += frame;
    }
    expect(level).toBe(1);
    expect(drawn).toBeCloseTo(1 / MARKS.rate, 1);
    // Opened, the rest of them: and never past what is wanted.
    for (let step = 0; step < 600; step += 1) level = markLevel(level, 2, frame);
    expect(level).toBe(2);
    let rubbed = 0;
    while (level > 0) {
      level = markLevel(level, 0, frame);
      rubbed += frame;
    }
    expect(level).toBe(0);
    expect(rubbed).toBeLessThan(2 / MARKS.rate);
    expect(markLevel(1, 1, frame)).toBe(1);
  });

  it("fit on the wall round each screen: from near the floor to under the ceiling, clear of the next screen's", () => {
    const { screen } = room;
    expect(MARKS.foot).toBeGreaterThan(0);
    expect(MARKS.head).toBeLessThan(room.ceiling);
    // The words over the panel, and the measure under it, are inside the sheet.
    expect(screen.centre + screen.panelHeight / 2 + 0.34 + 0.42 + 0.1).toBeLessThan(MARKS.head);
    expect(screen.centre - screen.panelHeight / 2 - 0.2 - 0.17).toBeGreaterThan(MARKS.foot);
    // Neighbours on one wall do not share a sheet.
    const width = screen.panelWidth + 2 * MARKS.side;
    for (const spot of room.exhibits) {
      for (const other of room.exhibits) {
        if (other === spot || other.z !== spot.z) continue;
        expect(Math.abs(other.x - spot.x), `${spot.x} and ${other.x}`).toBeGreaterThanOrEqual(width);
      }
    }
  });
});

describe("a piece of the sketch room, open", () => {
  it("has the camera step up to its screen: in the room, clear of everything, square to it, the screen and its marks in the picture", () => {
    const aspect = 16 / 9;
    const half = Math.tan(((STUDY.fov / 2) * Math.PI) / 180);
    room.exhibits.forEach((spot, index) => {
      const view = studyView("sketches", index)!;
      const [x, y, z] = view.position;
      expect(x, `${index}`).toBeGreaterThan(ROOM.west + 0.3);
      expect(x, `${index}`).toBeLessThan(ROOM.east - 0.3);
      expect(z, `${index}`).toBeGreaterThan(ROOM.back + 0.3);
      expect(z, `${index}`).toBeLessThan(ROOM.front - 0.3);
      expect(y - room.y).toBeLessThan(room.ceiling - 0.3);
      expect(solid.filter((collider) => overlapsBody(collider, x, y - 0.15, z, 0.2, 0.3)).map((collider) => collider.id), `${index}`).toEqual([]);
      // Looking straight at the wall the screen is on.
      const [nx, nz] = faceVector(spot.face);
      const [tx, , tz] = view.target;
      const length = Math.hypot(tx - x, tz - z);
      expect(((tx - x) / length) * nx + ((tz - z) / length) * nz, `${index}`).toBeCloseTo(-1, 6);
      // The sheet of marks, from end to end and from foot to head, is in the picture; and the
      // screen is left of the middle, clear of the panel that covers the right of the screen.
      // The camera's right, looking at the wall along -n, is (nz, -nx) on the plan.
      const along = (value: number) => (nz !== 0 ? (value - tx) * nz : (value - tz) * -nx);
      const sheet = room.screen.panelWidth / 2 + MARKS.side;
      const toRight = (offset: number) => (along(nz !== 0 ? spot.x + offset : spot.z + offset) / (STUDY.distance * half * aspect));
      const ends = [toRight(-sheet), toRight(sheet)].sort((a, b) => a - b);
      expect(ends[0]!, `${index}`).toBeGreaterThan(-1);
      expect(ends[1]!, `${index}`).toBeLessThan(0.38);
      const up = (height: number) => (room.y + height - view.target[1]) / (STUDY.distance * half);
      expect(up(MARKS.head), `${index}`).toBeLessThan(1);
      expect(up(MARKS.foot), `${index}`).toBeGreaterThan(-1);
    });
    expect(studyView("sketches", room.exhibits.length)).toBeNull();
  });

  it("is a sheet of work in progress: named as one, in three languages", () => {
    for (const locale of LOCALES) {
      const words = DICTIONARIES[locale];
      expect(words.walls.sketch.trim().length, locale).toBeGreaterThan(3);
      expect(words.exhibit.frame("02"), locale).toContain("02");
    }
    // Every piece there has at least its own screen to show.
    for (const work of worksOf("sketches")) expect(work.image, work.slug).toBeTruthy();
  });
});
