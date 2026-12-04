import { describe, expect, it } from "vitest";
import { CHANNELS, handleOf } from "@/data/channels";
import { FILMS } from "@/data/portfolio";
import { SOCIAL } from "@/data/social";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { CREATOR, creatorCards, floorById, ROOM } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

const media = floorById("media");
const solid = floorColliders().filter((collider) => collider.id.startsWith("media-"));
const blocked = (x: number, z: number) => solid.filter((collider) => overlapsBody(collider, x, media.y, z, 0.32, 1.75)).map((collider) => collider.id);

describe("the Media Studio's Creator Station", () => {
  it("shows Rick's channels with the addresses the building has, and none it has not", () => {
    expect(CHANNELS.youtube.url).toBe(SOCIAL.youtube);
    expect(CHANNELS.instagram.url).toBe(SOCIAL.instagram);
    expect(CHANNELS.youtube.handle).toBe(handleOf(SOCIAL.youtube));
    expect(CHANNELS.instagram.handle).toBe(handleOf(SOCIAL.instagram));
    // TikTok's address is written nowhere in his projects: the card says so, and links nowhere.
    expect(CHANNELS.tiktok.url).toBeNull();
    expect(CHANNELS.tiktok.handle).toBeNull();
    expect(handleOf("https://www.youtube.com/@rickjs2000")).toBe("@rickjs2000");
    expect(handleOf("https://www.instagram.com/milweb01/")).toBe("@milweb01");
    expect(handleOf(null)).toBeNull();
  });

  it("puts on each card the room's films in its channel's shape", () => {
    for (const channel of Object.values(CHANNELS)) {
      expect(channel.films.length, channel.id).toBeGreaterThan(2);
      for (const film of channel.films) expect(film.wide, `${channel.id} ${film.slug}`).toBe(channel.wide);
    }
    expect(CHANNELS.youtube.wide).toBe(true);
  });

  it("hangs a card for each channel on its station, each opened from a free spot in front of it", () => {
    const station = media.stations.find((item) => item.id === "creator")!;
    const cards = creatorCards(station);
    expect(cards.map((card) => card.channel)).toEqual([...CREATOR.channels]);
    for (const card of cards) {
      expect(card.x - CREATOR.card.width / 2, card.channel).toBeGreaterThan(station.x0);
      expect(card.x + CREATOR.card.width / 2, card.channel).toBeLessThan(station.x1);
      const item = interactablesAt("media").find((thing) => thing.kind === "creator" && thing.slug === card.channel)!;
      expect(item, card.channel).toBeDefined();
      expect(blocked(item.position[0], item.position[2]), card.channel).toEqual([]);
      expect(withinReach("media", item.position[0], item.position[2])?.id, card.channel).toBe(item.id);
    }
    // Under the station's name, over the floor.
    expect(CREATOR.card.centre + CREATOR.card.height / 2).toBeLessThan(station.label.centre - station.label.height / 2);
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
    // Nearer the main screen (the west wall) than the Creator Station is.
    const creator = media.stations.find((thing) => thing.id === "creator")!;
    expect(station.x0 - ROOM.west).toBeLessThan(creator.x0 - ROOM.west);
  });

  it("speaks the three languages", () => {
    for (const locale of LOCALES) {
      const { studio, interact } = DICTIONARIES[locale];
      for (const words of [studio.suite, studio.noAddress, studio.inRoom, studio.watch, studio.flow, studio.tools, studio.does, studio.install, studio.github]) {
        expect(words.trim().length, locale).toBeGreaterThan(3);
      }
      expect(studio.open("YouTube")).toContain("YouTube");
      expect(studio.licence("MIT")).toContain("MIT");
      expect(interact.prompts.creator.length).toBeGreaterThan(3);
      expect(interact.prompts.skill.length).toBeGreaterThan(3);
    }
  });
});
