import { describe, expect, it } from "vitest";
import { clipBySlug, worksOf } from "@/data/portfolio";
import { sealsOf } from "@/data/seals";
import { bayOf, chaptersOf } from "@/components/interface/play/ProjectPanels";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { FEATURED as STATION, platePlace } from "@/game/world/floors/Featured";
import { projectView } from "@/game/world/floors/study";
import { floorById, ROOM, screenAt } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { FEATURED, PROJECT_FILMS } from "../../tools/content/floors";

const projects = worksOf("projects");
const floor = floorById("projects");
const words = { client: "Cliente real", concept: "Conceito não oficial" };

describe("the 3D Projects Experience: the data", () => {
  it("has one featured project, hung first, in front of the lifts", () => {
    expect(projects.filter((work) => work.featured).map((work) => work.slug)).toEqual([FEATURED]);
    expect(projects[0]!.slug).toBe(FEATURED);
    // Nothing on the other floors is featured.
    for (const work of [...worksOf("sketches"), ...worksOf("lab")]) expect(work.featured, work.slug).toBe(false);
  });

  it("plays only films the room already has, the site filmed whole first", () => {
    for (const work of projects) {
      expect(work.films, work.slug).toEqual(PROJECT_FILMS[work.slug] ?? []);
      for (const film of work.films) expect(clipBySlug(film)?.video, `${work.slug} ${film}`).toMatch(/^\/portfolio\/films\/.+\.mp4$/);
    }
    expect(projects[0]!.films[0]).toBe("terral-filme");
  });

  it("says what each piece is as seals, from its own data only", () => {
    const terral = sealsOf(projects[0]!, "pt", words);
    expect(terral[0]).toEqual({ text: "no ar", tone: "live" });
    expect(terral.map((seal) => seal.text)).toContain("Projeto autoral");
    const kavita = sealsOf(projects.find((work) => work.slug === "kavita-drones")!, "pt", words);
    expect(kavita.some((seal) => seal.tone === "client")).toBe(true);
    for (const work of projects.filter((piece) => piece.unofficial)) {
      expect(sealsOf(work, "pt", words).some((seal) => seal.tone === "concept"), work.slug).toBe(true);
    }
  });

  it("presents each piece in the chapters its data can fill, the first and the last always", () => {
    expect(chaptersOf(projects[0]!)).toEqual(["overview", "challenge", "experience", "making", "contact"]);
    for (const work of projects) {
      const chapters = chaptersOf(work);
      expect(chapters[0], work.slug).toBe("overview");
      expect(chapters.at(-1), work.slug).toBe("contact");
      expect(chapters.includes("challenge"), work.slug).toBe(Boolean(work.problem || work.result));
    }
  });

  it("knows the bay of each piece, by its place in the floor's list", () => {
    expect(bayOf(0)).toBe("highlights");
    expect(bayOf(3)).toBe("tourism");
    expect(bayOf(26)).toBe("more");
    expect(projects.every((_, index) => bayOf(index) !== null && bayOf(index) !== "quote")).toBe(true);
  });
});

describe("the 3D Projects Experience: the building", () => {
  it("hangs the featured project's plate on the same face of the fin as its screen, clear of the panel and of the fin's ends", () => {
    const spot = floor.exhibits[0]!;
    const screen = screenAt(floor.screen, spot);
    const plate = platePlace(spot, screen);
    // The fin that faces the lifts runs from z = -5.4 to 0 (floors.json, fin-front-east).
    const half = STATION.plate.width / 2;
    expect(plate.x).toBeCloseTo(spot.x, 5);
    expect(plate.z - half).toBeGreaterThan(spot.z + screen.panelWidth / 2);
    expect(plate.z + half).toBeLessThan(0);
    expect(plate.centre + STATION.plate.height / 2).toBeLessThanOrEqual(screen.centre + screen.panelHeight / 2 + 1e-9);
    expect(plate.centre - STATION.plate.height / 2).toBeGreaterThan(0.6);
  });

  it("steps the camera up to an open project's station, inside the room, looking at its screen", () => {
    for (const item of interactablesAt("projects").filter((thing) => thing.kind === "exhibit")) {
      const view = projectView("projects", item.index)!;
      expect(view, item.slug).not.toBeNull();
      const [x, , z] = view.position;
      expect(x, item.slug).toBeGreaterThan(ROOM.west);
      expect(x, item.slug).toBeLessThan(ROOM.east);
      expect(z, item.slug).toBeLessThan(ROOM.front);
      expect(z, item.slug).toBeGreaterThan(ROOM.back);
      // The visitor stood at a station's prompt, the station is what is within reach (the index takes them there).
      expect(withinReach("projects", item.position[0], item.position[2])?.id, item.slug).toBe(item.id);
    }
    expect(projectView("sketches", 0)).toBeNull();
  });

  it("speaks the three languages", () => {
    for (const locale of LOCALES) {
      const { project, interact, walls, menu } = DICTIONARIES[locale];
      for (const id of ["overview", "challenge", "experience", "making", "contact"] as const) expect(project.chapters[id].length, locale).toBeGreaterThan(4);
      expect(project.position("Destaques", "01", "27")).toContain("01");
      expect(project.index.lead(27, 7)).toContain("27");
      for (const line of [project.previous, project.next, project.keys, project.quoteHint, interact.enter, walls.featured, menu.projects]) {
        expect(line.length, locale).toBeGreaterThan(4);
      }
    }
  });
});
