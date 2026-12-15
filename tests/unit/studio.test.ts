import { describe, expect, it } from "vitest";
import { CATEGORIES, WALL_PICKS } from "@/data/categories";
import { CLIPS, FILM_SECTIONS, FILMS, PLATFORMS } from "@/data/portfolio";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { CATEGORY_WALL, categoryPanels, floorById, ROOM } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

const media = floorById("media");
const solid = floorColliders().filter((collider) => collider.id.startsWith("media-"));
const blocked = (x: number, z: number) => solid.filter((collider) => overlapsBody(collider, x, media.y, z, 0.32, 1.75)).map((collider) => collider.id);

describe("the Media Studio's Central Audiovisual", () => {
  it("puts every film of the room in one of five categories, by what it is for", () => {
    expect(CATEGORIES.map((category) => category.id)).toEqual([...FILM_SECTIONS]);
    expect(CATEGORIES.map((category) => category.number)).toEqual(["01", "02", "03", "04", "05"]);
    const listed = CATEGORIES.flatMap((category) => category.films.map((film) => film.slug));
    expect(listed.sort()).toEqual(CLIPS.map((clip) => clip.slug).sort());
    for (const category of CATEGORIES) {
      expect(category.films.length, category.id).toBeGreaterThan(2);
      expect(category.minutes, category.id).toBeGreaterThan(0);
      // Its panel shows as many of its films as its layout has spots, each with a picture.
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

  it("hangs a panel for each category on its station, each opened from a free spot in front of it", () => {
    const station = media.stations.find((item) => item.id === "creator")!;
    const panels = categoryPanels(station);
    expect(panels.map((panel) => panel.category)).toEqual([...FILM_SECTIONS]);
    for (const panel of panels) {
      expect(panel.x - CATEGORY_WALL.panel.width / 2, panel.category).toBeGreaterThan(station.x0);
      expect(panel.x + CATEGORY_WALL.panel.width / 2, panel.category).toBeLessThan(station.x1);
      const item = interactablesAt("media").find((thing) => thing.kind === "category" && thing.slug === panel.category)!;
      expect(item, panel.category).toBeDefined();
      expect(blocked(item.position[0], item.position[2]), panel.category).toEqual([]);
      expect(withinReach("media", item.position[0], item.position[2])?.id, panel.category).toBe(item.id);
    }
    // Two panels never touch, and they are read left to right as one faces the wall.
    for (let index = 1; index < panels.length; index += 1) {
      expect(Math.abs(panels[index]!.x - panels[index - 1]!.x)).toBeGreaterThan(CATEGORY_WALL.panel.width);
    }
    // Under the station's name, over the floor.
    expect(CATEGORY_WALL.panel.centre + CATEGORY_WALL.panel.height / 2).toBeLessThan(station.label.centre - station.label.height / 2);
    expect(CATEGORY_WALL.panel.centre - CATEGORY_WALL.panel.height / 2).toBeGreaterThan(0.5);
  });
});

describe("the Media Studio's Editing Technology", () => {
  it("shows the skill as its repository describes it", () => {
    const skill = FILMS.skill;
    expect(skill.url).toBe("https://github.com/rickjs2005/milweb-video-studio");
    expect(skill.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(skill.licence).toBe("MIT");
    expect(skill.does.length).toBeGreaterThanOrEqual(4);
    expect(skill.flow.map((step) => step.en)).toEqual(["Briefing", "Research", "Direction", "Script", "Scenes", "Editing", "Audio", "Review"]);
    for (const locale of LOCALES) {
      expect(skill.kind[locale].length, locale).toBeGreaterThan(40);
      for (const line of skill.does) expect(line[locale].length, locale).toBeGreaterThan(20);
    }
  });

  it("is opened from a free spot in front of its station, near the main station", () => {
    const station = media.stations.find((item) => item.id === "technology")!;
    const item = interactablesAt("media").find((thing) => thing.kind === "skill")!;
    expect(item).toBeDefined();
    expect(blocked(item.position[0], item.position[2])).toEqual([]);
    expect(withinReach("media", item.position[0], item.position[2])?.kind).toBe("skill");
    // Nearer the main screen (the west wall) than the Central Audiovisual is.
    const creator = media.stations.find((thing) => thing.id === "creator")!;
    expect(station.x0 - ROOM.west).toBeLessThan(creator.x0 - ROOM.west);
  });

  it("speaks the three languages", () => {
    for (const locale of LOCALES) {
      const { studio, interact } = DICTIONARIES[locale];
      for (const words of [studio.suite, studio.watch, studio.back, studio.big, studio.previous, studio.next, studio.flow, studio.tools, studio.does, studio.install, studio.github]) {
        // "Ver" is the shortest (Spanish for "watch").
        expect(words.trim().length, locale).toBeGreaterThan(2);
      }
      for (const id of FILM_SECTIONS) {
        const words = studio.categories[id];
        expect(words.name.length, `${locale} ${id}`).toBeGreaterThan(5);
        expect(words.line.length, `${locale} ${id}`).toBeGreaterThan(20);
        expect(words.about.length, `${locale} ${id}`).toBeGreaterThan(40);
      }
      expect(Object.values(studio.facts).every((label) => label.length > 3), locale).toBe(true);
      expect(studio.count(18)).toContain("18");
      expect(studio.position(2, 14)).toBe("02 / 14");
      expect(studio.licence("MIT")).toContain("MIT");
      expect(interact.prompts.category.length).toBeGreaterThan(3);
      expect(interact.prompts.skill.length).toBeGreaterThan(3);
    }
  });
});
