import { describe, expect, it } from "vitest";
import { CLIPS, FILMS } from "@/data/portfolio";
import { cellOf, MEDIA_WALL, wallRows } from "@/game/world/floors/MediaWall";
import { floorById, screenAt } from "@/game/world/places";

const media = floorById("media");

describe("the media floor's video wall", () => {
  it("runs over the Content Wall's posters, under the ceiling, its rows clear of each other", () => {
    const tallest = Math.max(...media.exhibits.map((spot) => {
      const screen = screenAt(media.screen, spot);
      return screen.centre + screen.panelHeight / 2;
    }));
    expect(MEDIA_WALL.bottom).toBeGreaterThan(tallest + 0.15);
    expect(MEDIA_WALL.top).toBeLessThan(media.ceiling - 0.15);
    const rows = wallRows();
    expect(rows).toHaveLength(MEDIA_WALL.rows);
    for (const y of rows) {
      expect(y - MEDIA_WALL.tile.height / 2).toBeGreaterThanOrEqual(MEDIA_WALL.bottom - 1e-9);
      expect(y + MEDIA_WALL.tile.height / 2).toBeLessThanOrEqual(MEDIA_WALL.top + 1e-9);
    }
    for (let index = 1; index < rows.length; index += 1) expect(rows[index - 1]! - rows[index]!).toBeGreaterThan(MEDIA_WALL.tile.height);
    // Its rows run both ways.
    expect(new Set(MEDIA_WALL.speeds.map(Math.sign)).size).toBe(2);
  });

  it("reads three frames of every film of the room from one picture", () => {
    const wall = FILMS.wall!;
    expect(wall).not.toBeNull();
    expect(wall.order).toEqual(CLIPS.filter((clip) => clip.video).map((clip) => clip.slug));
    expect(wall.columns * wall.rows).toBeGreaterThanOrEqual(wall.order.length * wall.frames);
    expect(wall.atlas).toMatch(/^\/portfolio\/films\/.+\.webp$/);
  });

  it("shows every film's frames in turn, and another film after each lap", () => {
    const atlas = { films: 62, frames: 3 };
    expect(cellOf(0, 0, 0, atlas)).toBe(0);
    expect(cellOf(0, 0, 1, atlas)).toBe(1);
    expect(cellOf(0, 0, 3, atlas)).toBe(0);
    expect(cellOf(0, 1, 0, atlas)).toBe(MEDIA_WALL.stride * 3);
    expect(cellOf(61, 1, 2, atlas)).toBe(((61 + MEDIA_WALL.stride) % 62) * 3 + 2);
    // Going back (a row running the other way) stays in the picture.
    expect(cellOf(0, -1, -1, atlas)).toBeGreaterThanOrEqual(0);
    expect(cellOf(0, -1, -1, atlas)).toBeLessThan(62 * 3);
  });
});
