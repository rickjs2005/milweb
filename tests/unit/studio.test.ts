import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { CATEGORIES, WALL_PICKS } from "@/data/categories";
import { CLIPS, FILM_SECTIONS, FILMS, PLATFORMS, WALKS } from "@/data/portfolio";
import { interactableById, interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { forgetGreetings, Crew } from "@/game/staff/crew";
import { filmClock } from "@/game/world/floors/film";
import { rowOf, sheetGrid } from "@/game/world/floors/studio/Archive";
import { walkLink } from "@/game/world/floors/studio/link";
import {
  ARCHIVE,
  ARCHIVE_TABS,
  categoryAt,
  cellOf,
  CHAIRS,
  frameOf,
  onStrip,
  pointAt,
  progressOf,
  progressOn,
  STRIP,
  STRIP_AREA,
  STUDIO,
  timeOf,
} from "@/game/world/floors/studio/plan";
import { stripFrames } from "@/game/world/floors/studio/Strip";
import { SET_LENS } from "@/game/world/floors/studio/views";
import { floorById, ROOM } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { useInteraction } from "@/store/interaction";
import { WALKS as SOURCE } from "../../tools/content/films";

const media = floorById("media");
const solid = floorColliders().filter((collider) => collider.id.startsWith("media-"));
const blocked = (x: number, z: number) => solid.filter((collider) => overlapsBody(collider, x, media.y, z, 0.32, 1.75)).map((collider) => collider.id);
const state = () => useInteraction.getState();

describe("walking through a film: the strip", () => {
  it("runs from the way in to the foot of the screen, on the right of the desk, level with the floor", () => {
    expect(STRIP.a.x).toBeGreaterThan(8);
    expect(STRIP.b.x - ROOM.west).toBeLessThan(1.8);
    expect(STRIP.a.x - STRIP.b.x).toBeGreaterThan(20);
    // Facing the screen (-x) the right hand is -z: the strip is past the desk's end, with room to pass between.
    expect(STUDIO.desk.z0 - STRIP_AREA.z1).toBeGreaterThan(0.7);
    // It has no collider: nothing of it is among what stops a body.
    expect(solid.some((collider) => collider.id.includes("strip"))).toBe(false);
    // And beyond it a way for whoever only wants to look, as wide as three people.
    expect(STRIP_AREA.z0 - STUDIO.set.z).toBeGreaterThan(2);
  });

  it("can be walked from end to end: a body stands at its start, at its end and everywhere between", () => {
    for (let step = 0; step <= 40; step += 1) {
      const at = pointAt(step / 40);
      expect(blocked(at.x, at.z), `${step}/40`).toEqual([]);
    }
  });

  it("says where one is by projection: at its ends, in its middle, to either side of it, and held at the ends beyond them", () => {
    expect(progressOn(STRIP.a)).toBe(0);
    expect(progressOn(STRIP.b)).toBe(1);
    const middle = { x: (STRIP.a.x + STRIP.b.x) / 2, z: STRIP.a.z };
    expect(progressOn(middle)).toBeCloseTo(0.5, 9);
    // Off its middle line the same place along it.
    for (const aside of [-0.9, 0.6]) expect(progressOn({ x: middle.x, z: middle.z + aside })).toBeCloseTo(0.5, 9);
    expect(progressOn({ x: STRIP.a.x + 3, z: STRIP.a.z })).toBe(0);
    expect(progressOn({ x: STRIP.b.x - 3, z: STRIP.a.z })).toBe(1);
    // Towards the screen forward, away from it back; and any line, not only one along an axis.
    expect(progressOn({ x: middle.x - 1, z: middle.z })).toBeGreaterThan(0.5);
    expect(progressOn({ x: middle.x + 1, z: middle.z })).toBeLessThan(0.5);
    expect(progressOn({ x: 1, z: 1 }, { x: 0, z: 0 }, { x: 2, z: 2 })).toBeCloseTo(0.5, 9);
    // Two ends in one place are no line: never a division by nothing.
    expect(progressOn({ x: 5, z: 5 }, { x: 1, z: 1 }, { x: 1, z: 1 })).toBe(0);
  });

  it("turns that into a moment inside the excerpt, and back", () => {
    for (const walk of WALKS) {
      expect(timeOf(walk, 0)).toBe(walk.from);
      expect(timeOf(walk, 1)).toBe(walk.to);
      expect(timeOf(walk, -4)).toBe(walk.from);
      expect(timeOf(walk, 7)).toBe(walk.to);
      for (const at of [0, 0.21, 0.5, 1]) expect(progressOf(walk, timeOf(walk, at))).toBeCloseTo(at, 9);
      // The film played past the excerpt: the line stands at its end.
      expect(progressOf(walk, walk.to + 20)).toBe(1);
      expect(progressOf(walk, 0)).toBe(0);
      expect(frameOf(walk, 0)).toBe(0);
      expect(frameOf(walk, 1)).toBe(walk.frames - 1);
      expect(frameOf(walk, 0.5)).toBe(walk.frames / 2);
    }
    // The first frame is the sheet's top left; the last its bottom right.
    expect(cellOf({ columns: 6, rows: 8 }, 0)).toEqual({ u: 0, v: 1 - 1 / 8, w: 1 / 6, h: 1 / 8 });
    const last = cellOf({ columns: 6, rows: 8 }, 47);
    expect(last.u).toBeCloseTo(5 / 6, 9);
    expect(last.v).toBeCloseTo(0, 9);
  });

  it("lays its frames along it in order, inside it, never one over another", () => {
    for (const walk of WALKS) {
      const frames = stripFrames(walk, walk.clip.wide);
      expect(frames.length, walk.slug).toBeGreaterThan(14);
      frames.forEach((frame, index) => {
        expect(frame.s0).toBeGreaterThanOrEqual(0);
        expect(frame.s1).toBeLessThanOrEqual(STRIP.a.x - STRIP.b.x + 1e-9);
        expect(frame.t1).toBeLessThan(2 * STRIP.half);
        // In the film's shape.
        expect((frame.t1 - frame.t0) / (frame.s1 - frame.s0)).toBeCloseTo(walk.clip.wide ? 16 / 9 : 9 / 16, 6);
        const before = frames[index - 1];
        if (before) {
          expect(frame.s0).toBeGreaterThan(before.s1);
          expect(frame.frame).toBeGreaterThan(before.frame);
        }
      });
    }
  });

  it("is within reach anywhere on it, gives way to what is nearer, and is not beside it", () => {
    for (const at of [0, 0.3, 0.75, 1]) {
      const { x, z } = pointAt(at);
      expect(withinReach("media", x, z)?.kind, String(at)).toBe("walk");
    }
    // Up against the screen, past its last frame, one is still on it.
    expect(onStrip({ x: ROOM.west + 0.3, z: STRIP.a.z })).toBe(true);
    expect(onStrip({ x: 0, z: STRIP_AREA.z0 - 0.2 })).toBe(false);
    // Exploring, half a step off it is still it.
    expect(onStrip({ x: 0, z: STRIP_AREA.z0 - 0.2 }, STRIP.leave)).toBe(true);
    expect(onStrip({ x: 0, z: STRIP_AREA.z0 - 0.6 }, STRIP.leave)).toBe(false);
    expect(withinReach("media", 4, STRIP_AREA.z0 - 1)?.kind).not.toBe("walk");
  });
});

describe("the films that can be walked through", () => {
  it("are one from each category, Terral first, each with its pictures and what was measured of it", async () => {
    expect(WALKS[0]!.slug).toBe("terral-filme");
    expect(WALKS.map((walk) => walk.clip.section).sort()).toEqual([...FILM_SECTIONS].sort());
    for (const walk of WALKS) {
      const { clip } = walk;
      expect(walk.from, walk.slug).toBeGreaterThanOrEqual(0);
      expect(walk.to, walk.slug).toBeGreaterThan(walk.from);
      expect(walk.to, walk.slug).toBeLessThanOrEqual(clip.duration!);
      expect(walk.columns * walk.rows).toBe(walk.frames);
      for (const picture of [walk.sheet, walk.still]) expect(existsSync(path.join("public", picture)), picture).toBe(true);
      const sheet = await sharp(path.join("public", walk.sheet)).metadata();
      expect(sheet.width! / walk.columns / (sheet.height! / walk.rows), walk.slug).toBeCloseTo(clip.wide ? 16 / 9 : 9 / 16, 2);
      // Small enough for a phone's GPU, light enough to be fetched on the ride.
      expect(Math.max(sheet.width!, sheet.height!)).toBeLessThanOrEqual(4096);
      const still = await sharp(path.join("public", walk.still)).metadata();
      expect(still.width! / still.height!, walk.slug).toBeCloseTo(clip.wide ? 16 / 9 : 9 / 16, 2);
      expect(walk.trace, walk.slug).toMatch(/^[0-9a-z]{320}$/);
    }
  });

  it("claim nothing that is not in the film: a silent one's trace is its movement, and cuts are only those looked at", () => {
    for (const walk of WALKS) {
      expect(walk.traces, walk.slug).toBe(walk.clip.sound ? "sound" : "motion");
      const said = SOURCE.find((item) => item.slug === walk.slug)!;
      expect(walk.cuts).toEqual(said.cuts);
      for (const cut of walk.cuts) {
        expect(cut, walk.slug).toBeGreaterThan(walk.from);
        expect(cut, walk.slug).toBeLessThan(walk.to);
        // Each was measured first, then looked at.
        expect(walk.clip.cuts.some((measured) => Math.abs(measured - cut) < 0.02), `${walk.slug} ${cut}`).toBe(true);
      }
    }
    // Terral is one take, and silent: the room says both.
    expect(WALKS[0]!.cuts).toEqual([]);
    expect(WALKS[0]!.clip.sound).toBe(false);
    // And there is a film with a soundtrack to compare with and without.
    expect(WALKS.filter((walk) => walk.clip.sound && walk.cuts.length > 0).length).toBeGreaterThanOrEqual(2);
  });
});

describe("what the visitor does with it", () => {
  beforeEach(() => {
    state().reset();
    state().chooseWalk(WALKS[0]!.slug);
    Object.assign(walkLink, { slug: WALKS[0]!.slug, progress: 0, time: WALKS[0]!.from, source: "rest", hand: null, start: null });
    Object.assign(filmClock, { loop: null, mute: false, seek: null });
  });

  it("is watched from its start by whoever has not touched it, and from the moment they are at by whoever has", () => {
    state().watchWalk();
    expect(state().film).toBe("terral-filme");
    expect(state().panel?.kind).toBe("clip");
    expect(walkLink.start).toBe(0);
    state().close();
    expect(state().film).toBeNull();
    Object.assign(walkLink, { source: "feet", progress: 0.5, time: 13 });
    state().setExploring(true);
    state().watchWalk();
    expect(walkLink.start).toBe(13);
    // Watching, nobody is exploring any more.
    expect(state().exploring).toBe(false);
  });

  it("is played round and round at the desk, with or without its sound, and is whole again when watched", () => {
    state().chooseWalk("kavita-comercial");
    // Only at the desk.
    state().playExcerpt(4, true);
    expect(state().film).toBeNull();
    state().use(interactableById("compare")!);
    expect(state().heard).toBe(false);
    const walk = WALKS.find((item) => item.slug === "kavita-comercial")!;
    state().playExcerpt(4, false);
    expect(state().film).toBe(walk.slug);
    expect(filmClock.loop).toEqual({ from: walk.from, to: walk.to });
    expect(filmClock.mute).toBe(true);
    state().playExcerpt(8, true);
    expect(filmClock.mute).toBe(false);
    expect(filmClock.seek).toBe(8);
    // Another film on the desk does not start by itself.
    state().chooseWalk("novela-nvidia");
    expect(state().film).toBeNull();
    state().playExcerpt(21, false);
    state().watchWalk();
    expect(filmClock.loop).toBeNull();
    expect(filmClock.mute).toBe(false);
    state().close();
    expect(state().film).toBeNull();
    // A name that is not one of them changes nothing.
    state().chooseWalk("quem-e-o-xerex");
    expect(state().walk).toBe("novela-nvidia");
  });

  it("leaves the desk with nothing playing", () => {
    state().chooseWalk("cosmos");
    state().use(interactableById("compare")!);
    state().playExcerpt(3, true);
    expect(state().film).toBe("cosmos");
    state().close();
    expect(state().film).toBeNull();
    expect(state().panel).toBeNull();
  });
});

describe("the archive on the left wall", () => {
  it("puts every film of the room in one of five categories, by what it is for", () => {
    expect(CATEGORIES.map((category) => category.id)).toEqual([...FILM_SECTIONS]);
    expect(CATEGORIES.map((category) => category.number)).toEqual(["01", "02", "03", "04", "05"]);
    const listed = CATEGORIES.flatMap((category) => category.films.map((film) => film.slug));
    expect(listed.sort()).toEqual(CLIPS.map((clip) => clip.slug).sort());
    for (const category of CATEGORIES) {
      expect(category.films.length, category.id).toBeGreaterThan(2);
      expect(category.minutes, category.id).toBeGreaterThan(0);
      expect(category.wall.length, category.id).toBe(WALL_PICKS[category.id].length);
      for (const film of category.wall) expect(film.image, film.slug).not.toBeNull();
    }
  });

  it("says of each film what it is for, and of where it went only what a record shows", () => {
    for (const clip of CLIPS) {
      for (const locale of LOCALES) expect(clip.objective[locale].length, `${clip.slug} ${locale}`).toBeGreaterThan(15);
      for (const on of clip.madeFor) expect(PLATFORMS, clip.slug).toContain(on);
      if (clip.date) expect(clip.date, clip.slug).toMatch(/^2026-\d{2}-\d{2}$/);
    }
    // The one film posted on record: the first of the Xerex case, on Gojinho Dev's Instagram.
    expect(CLIPS.filter((clip) => clip.posted.length > 0).map((clip) => clip.slug)).toEqual(["quem-e-o-xerex"]);
    expect(CLIPS.find((clip) => clip.slug === "quem-e-o-xerex")!.posted).toEqual([{ on: "instagram", account: "@gojinhodev", date: "2026-12-13" }]);
  });

  it("shows a few at a time, whole, at reading height, in the row between the two lines", () => {
    const { pictures } = ARCHIVE;
    expect(pictures.middle - pictures.height / 2).toBeGreaterThan(STUDIO.archive.line_foot);
    expect(pictures.middle + pictures.height / 2).toBeLessThan(STUDIO.archive.line_top);
    // Eyes are at 1.6: the row is about them.
    expect(Math.abs(pictures.middle - 1.75)).toBeLessThan(0.3);
    for (const category of CATEGORIES) {
      const tab = ARCHIVE_TABS.find((item) => item.category === category.id)!;
      const row = rowOf(category.wall, tab.x);
      // It is before whoever stands at the category: some picture of it within a step and a half of them.
      expect(Math.min(...row.map((place) => Math.max(0, Math.abs(place.x - tab.x) - place.width / 2))), category.id).toBeLessThan(0.3);
      expect(row.length, category.id).toBeLessThanOrEqual(8);
      row.forEach((place, index) => {
        expect(place.width / pictures.height).toBeCloseTo(category.wall[index]!.wide ? 16 / 9 : 9 / 16, 6);
        expect(place.x + place.width / 2).toBeLessThanOrEqual(ARCHIVE.left + 1e-9);
        expect(place.x - place.width / 2, category.id).toBeGreaterThanOrEqual(ARCHIVE.right - 1e-9);
      });
    }
  });

  it("opens the category in front of the visitor, each from a free spot; at its end, all of them", () => {
    expect(ARCHIVE_TABS.map((tab) => tab.category)).toEqual([...FILM_SECTIONS]);
    // Read from left to right: facing the wall, the left is the greater x.
    for (let index = 1; index < ARCHIVE_TABS.length; index += 1) expect(ARCHIVE_TABS[index]!.x).toBeLessThan(ARCHIVE_TABS[index - 1]!.x);
    for (const tab of ARCHIVE_TABS) {
      const item = interactableById(`category:${tab.category}`)!;
      expect(blocked(item.position[0], item.position[2]), tab.category).toEqual([]);
      expect(withinReach("media", item.position[0], item.position[2])?.id).toBe(item.id);
      expect(categoryAt({ x: item.position[0], z: item.position[2] })).toBe(tab.category);
    }
    const all = interactableById("category:all")!;
    expect(all.slug).toBe("all");
    expect(blocked(all.position[0], all.position[2])).toEqual([]);
    expect(withinReach("media", all.position[0], all.position[2])?.id).toBe("category:all");
    // From the middle of the room the wall is not answered.
    expect(categoryAt({ x: 0, z: -8 })).toBeNull();
  });

  it("has every film of the room on its last sheet, once, from the picture the sync made", () => {
    const wall = FILMS.wall!;
    expect(wall.order).toEqual(CLIPS.filter((clip) => clip.video).map((clip) => clip.slug));
    expect(wall.columns * wall.rows).toBeGreaterThanOrEqual(wall.order.length * wall.frames);
    const grid = sheetGrid(wall.order.length);
    expect(grid.columns * grid.rows).toBeGreaterThanOrEqual(wall.order.length);
    expect(grid.columns * grid.cell.width).toBeLessThanOrEqual(ARCHIVE.sheet.width + 1e-9);
    expect(grid.rows * grid.cell.height).toBeLessThanOrEqual(ARCHIVE.sheet.height + 1e-9);
    expect(grid.cell.width).toBeGreaterThan(0.09);
  });
});

describe("the desk, the set and the skill", () => {
  it("has the desk in the middle of the room, left of the screen's axis, with a way past either end", () => {
    const { desk } = STUDIO;
    expect(Math.abs((desk.x0 + desk.x1) / 2)).toBeLessThan(3);
    // Left of the axis, as one faces the screen: towards +z.
    expect((desk.z0 + desk.z1) / 2).toBeGreaterThan(media.bigScreen!.z + 1.5);
    expect(ROOM.front - desk.z1).toBeGreaterThan(2);
    const block = media.blocks.find((item) => item.id === "desk-editing")!;
    expect([block.x0, block.x1, block.z0, block.z1]).toEqual([desk.x0, desk.x1, desk.z0, desk.z1]);
    // The empty chair says where: from behind it one compares cuts.
    const item = interactableById("compare")!;
    expect(blocked(item.position[0], item.position[2])).toEqual([]);
    expect(withinReach("media", item.position[0], item.position[2])?.id).toBe("compare");
    expect(Math.hypot(item.position[0] - CHAIRS.visitor.x, item.position[2] - CHAIRS.visitor.z)).toBeLessThan(1.2);
  });

  it("can be walked into the set by its door, and out; nobody walks through its glass or what stands in it", () => {
    const { set } = STUDIO;
    const door = (set.door[0] + set.door[1]) / 2;
    for (let x = set.x1 + 1; x > set.camera.x + 1.4; x -= 0.2) expect(blocked(x, door), x.toFixed(1)).toEqual([]);
    expect(blocked(0, set.z)).toContain("media-set-glass");
    expect(blocked(set.camera.x, set.camera.z)).toContain("media-set-camera");
    for (const item of interactablesAt("media").filter((thing) => thing.kind === "set")) {
      expect(blocked(item.position[0], item.position[2]), item.id).toEqual([]);
      expect(withinReach("media", item.position[0], item.position[2])?.kind, item.id).toBe("set");
    }
    // What its camera frames is the stool, from inside the room, with nothing of the set in between.
    expect(SET_LENS.position[0]).toBeGreaterThan(set.stool.x + 2.5);
    expect(SET_LENS.position[2]).toBeGreaterThan(ROOM.back + 1);
    // And there is something real to see there.
    expect(CATEGORIES.find((category) => category.id === "bastidores")!.films.some((film) => film.slug === "sede-youtube")).toBe(true);
  });

  it("shows the skill as its repository describes it, from a free spot by the way in", () => {
    const skill = FILMS.skill;
    expect(skill.url).toBe("https://github.com/rickjs2005/milweb-video-studio");
    expect(skill.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(skill.licence).toBe("MIT");
    expect(skill.flow.map((step) => step.en)).toEqual(["Briefing", "Research", "Direction", "Script", "Scenes", "Editing", "Audio", "Review"]);
    const item = interactableById("skill")!;
    expect(blocked(item.position[0], item.position[2])).toEqual([]);
    expect(withinReach("media", item.position[0], item.position[2])?.kind).toBe("skill");
  });

  it("speaks the three languages", () => {
    for (const locale of LOCALES) {
      const { studio, interact } = DICTIONARIES[locale];
      const words = [
        ...Object.values(studio.archive),
        ...Object.values(studio.everything),
        studio.monitor.bin, studio.monitor.motion, studio.monitor.cuts(0), studio.monitor.cuts(3),
        studio.walk.hint, studio.walk.here, studio.walk.take, studio.walk.all(75), studio.walk.at("00:12", "00:23"),
        studio.compare.soundNote, studio.compare.silentNote, studio.compare.oneTake, studio.compare.raw, studio.compare.cut("00:05,5"),
        studio.set.all, studio.crew.scene.note,
        interact.prompts.walk, interact.prompts.compare, interact.prompts.set, interact.prompts.category, interact.prompts.skill,
        studio.watch, studio.back, studio.big, studio.flow, studio.tools, studio.does, studio.install, studio.github,
      ];
      // "Ver" is the shortest (Spanish for "watch").
      for (const text of words) expect(text.trim().length, `${locale}: ${text}`).toBeGreaterThan(2);
      expect(studio.walk.all(75)).toContain("75");
      expect(studio.monitor.cuts(3)).toContain("3");
      for (const id of FILM_SECTIONS) {
        expect(studio.categories[id].name.length, `${locale} ${id}`).toBeGreaterThan(5);
        expect(studio.categories[id].about.length, `${locale} ${id}`).toBeGreaterThan(40);
      }
      expect(studio.position(2, 14)).toBe("02 / 14");
      expect(studio.licence("MIT")).toContain("MIT");
    }
  });
});

describe("Andre at the desk", () => {
  const crew = () => {
    forgetGreetings();
    return new Crew("media", { canSit: () => true, seed: 5 });
  };
  const run = (team: Crew, seconds: number, visitor: { x: number; y: number; z: number } | null) => {
    for (let time = 0; time < seconds; time += 1 / 30) team.update(1 / 30, visitor, null, false);
  };
  /** The angle between two headings. */
  const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  it("sits editing, goes on with it while somebody comes in, and turns his chair to whoever comes to his desk", () => {
    const team = crew();
    const { director } = team;
    let hellos = 0;
    team.listen((id) => {
      if (id === "andre") hellos += 1;
    });
    run(team, 0.5, null);
    expect(director.seat).toBe(1);
    expect(apart(director.heading, -Math.PI / 2)).toBeLessThan(0.1);
    // Out of the lift: the hello is Lara's; he works on.
    run(team, 4, { x: 13.6, y: media.y, z: -6.3 });
    expect(hellos).toBe(0);
    expect(apart(director.heading, -Math.PI / 2)).toBeLessThan(0.15);
    // Behind his chair, and stopped: he turns to them, seated, and greets them once.
    const by = { x: 4.4, y: media.y, z: -5.3 };
    run(team, 3.4, by);
    expect(hellos).toBe(1);
    expect(director.seat).toBe(1);
    const chair = CHAIRS.andre;
    expect(apart(director.heading, Math.atan2(by.x - chair.x, by.z - chair.z))).toBeLessThan(0.35);
    // In his chair the whole time: his feet go round it, no further.
    expect(Math.hypot(director.where.x - chair.x, director.where.z - chair.z)).toBeCloseTo(0.36, 1);
    run(team, 12, { x: 13.6, y: media.y, z: -6.3 });
    expect(hellos).toBe(1);
    expect(apart(director.heading, -Math.PI / 2)).toBeLessThan(0.15);
  });

  it("does not leave it: whoever has something to say comes to him", () => {
    const team = crew();
    for (let minute = 0; minute < 6; minute += 1) {
      run(team, 60, null);
      expect(Math.hypot(team.director.where.x - CHAIRS.andre.x, team.director.where.z - CHAIRS.andre.z)).toBeLessThan(0.5);
    }
  });
});
