import type { GuideFloor } from "@/data/characters";
import { worksOf } from "@/data/portfolio";
import { interactablesAt } from "@/game/interaction/interactables";
import { floorById, type CategoryId, type StationId } from "@/game/world/places";

/**
 * What the guide of a floor offers when spoken to (interface/play/GuidePanel.tsx): the ways into
 * what that floor has, each a thing the building already has — a piece's screen, a category of
 * film, a station of the Lab, its core, the counter, the cinema's seats — that the visitor is
 * taken to and that opens (`match` is its id, or an exhibit's slug: store/interaction.ts, visit).
 * Sofia shows the featured project, every project and the counter; Andre the cinema, each
 * category of film and the skill; Leon the black hole made with a line of Python, the core's technologies, the gallery of the experiments and each of them
 * (an experiment is shown at the gallery, chosen: WorldDirector, visit); Maya each concept.
 */
export type GuideWay =
  | { readonly id: string; readonly kind: "featured"; readonly match: string; readonly name: string }
  | { readonly id: string; readonly kind: "index" }
  | { readonly id: string; readonly kind: "quote" | "cinema" | "core" | "skill" | "gallery" | "hole"; readonly match: string }
  | { readonly id: string; readonly kind: "category"; readonly match: string; readonly category: CategoryId }
  | { readonly id: string; readonly kind: "station"; readonly match: string; readonly station: StationId; readonly name: string }
  | { readonly id: string; readonly kind: "piece"; readonly match: string; readonly name: string };

/** The ways a floor's guide offers, in the order it offers them; only to what the floor has. */
export function guideWays(floor: GuideFloor): GuideWay[] {
  const things = interactablesAt(floor);
  const has = (id: string) => things.some((thing) => thing.id === id);
  const shown = (slug: string) => things.some((thing) => thing.kind === "exhibit" && thing.slug === slug);
  const ways: GuideWay[] = [];
  if (floor === "projects") {
    const works = worksOf("projects");
    const featured = works.find((work) => work.featured) ?? works[0];
    if (featured && shown(featured.slug)) ways.push({ id: "featured", kind: "featured", match: featured.slug, name: featured.title });
    ways.push({ id: "index", kind: "index" });
    if (has("quote:projects")) ways.push({ id: "quote", kind: "quote", match: "quote:projects" });
  }
  if (floor === "media") {
    if (has("cinema:media")) ways.push({ id: "cinema", kind: "cinema", match: "cinema:media" });
    const categories = things.filter((thing) => thing.kind === "category").sort((a, b) => a.index - b.index);
    for (const thing of categories) ways.push({ id: `category-${thing.slug}`, kind: "category", match: thing.id, category: thing.slug as CategoryId });
    if (has("skill")) ways.push({ id: "skill", kind: "skill", match: "skill" });
  }
  if (floor === "lab") {
    // What the floor is for, first: a black hole made with a line of Python, at the pit's railing.
    if (has("hole:lab")) ways.push({ id: "hole", kind: "hole", match: "hole:lab" });
    if (has("tech:lab")) ways.push({ id: "core", kind: "core", match: "tech:lab" });
    const works = worksOf("lab");
    // A Lab of stations offers each station; the cavern offers its gallery, and each experiment in it.
    const gallery = things.find((thing) => thing.kind === "showcase");
    if (gallery) ways.push({ id: "gallery", kind: "gallery", match: gallery.id });
    const stations = [...floorById("lab").stations].sort((a, b) => a.number - b.number);
    for (const station of stations) {
      const piece = works[station.first];
      if (piece && shown(piece.slug)) ways.push({ id: `station-${station.id}`, kind: "station", match: piece.slug, station: station.id, name: piece.title });
    }
    if (stations.length === 0) for (const piece of works) if (shown(piece.slug) || gallery) ways.push({ id: `piece-${piece.slug}`, kind: "piece", match: piece.slug, name: piece.title });
  }
  if (floor === "sketches") {
    for (const piece of worksOf("sketches")) if (shown(piece.slug)) ways.push({ id: `piece-${piece.slug}`, kind: "piece", match: piece.slug, name: piece.title });
  }
  return ways;
}

/**
 * What a floor's specialist offers when spoken to, after calling the director over: the part of
 * the floor that is their own work. Caio opens every project; Lara the edits and the skill they
 * are made with; Iara the gallery of her prototypes, each of them, and the core of technologies
 * they are built on; Theo the concepts he draws with Maya.
 */
export function specialistWays(floor: GuideFloor): GuideWay[] {
  const all = guideWays(floor);
  const keep: Record<GuideFloor, (way: GuideWay) => boolean> = {
    projects: (way) => way.kind === "index",
    media: (way) => way.id === "category-edits" || way.kind === "skill",
    lab: (way) => way.kind === "hole" || way.kind === "gallery" || way.kind === "piece" || way.kind === "core",
    sketches: (way) => way.kind === "piece",
  };
  return all.filter(keep[floor]);
}
