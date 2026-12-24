import { describe, expect, it } from "vitest";
import { clipBySlug, worksOf } from "@/data/portfolio";
import { sealsOf } from "@/data/seals";
import { chaptersOf } from "@/components/interface/play/ProjectPanels";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { FEATURED, PROJECT_FILMS } from "../../tools/content/floors";

const projects = worksOf("projects");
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
});

describe("the 3D Projects Experience: the building", () => {
  it("offers each screen to whoever stands before it: it is what puts the work on the stage", () => {
    for (const item of interactablesAt("projects").filter((thing) => thing.kind === "exhibit")) {
      expect(withinReach("projects", item.position[0], item.position[2])?.id, item.slug).toBe(item.id);
    }
  });

  it("speaks the three languages", () => {
    for (const locale of LOCALES) {
      const { project, interact, menu } = DICTIONARIES[locale];
      for (const id of ["overview", "challenge", "experience", "making", "contact"] as const) expect(project.chapters[id].length, locale).toBeGreaterThan(4);
      expect(project.position("Destaques", "01", "27")).toContain("01");
      for (const line of [project.previous, project.next, project.keys, project.quoteHint, interact.enter, menu.projects]) {
        expect(line.length, locale).toBeGreaterThan(4);
      }
    }
  });
});
