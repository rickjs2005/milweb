import type { GuideFloor } from "@/data/characters";
import { isCategoryId } from "@/data/categories";
import { DUET_SLUGS } from "@/data/duet";
import { worksOf } from "@/data/portfolio";
import { ROUTES, routeWorks, stageOf, type RouteId } from "@/data/stage";
import { interactablesAt } from "@/game/interaction/interactables";
import { floorById, type CategoryId, type StationId } from "@/game/world/places";

/**
 * What the guide of a floor offers when spoken to (interface/play/GuidePanel.tsx): the ways into
 * what that floor has, each a thing the building already has — a piece's screen, a category of
 * film, a station of the Lab, its core, the counter, the cinema's seats — that the visitor is
 * taken to and that opens (`match` is its id, or an exhibit's slug: store/interaction.ts, visit).
 * Sofia takes whoever wants a client's work to Kavita's two pages, or goes a short way with them (3D, systems, a story),
 * calls Caio, and shows every project and the counter; Andre the strip, the cinema, each
 * category of film and the skill; Leon the black hole made with a line of Python, the core's technologies, the gallery of the experiments and each of them
 * (an experiment is shown at the gallery, chosen: WorldDirector, visit); Maya each concept.
 */
export type GuideWay =
  | { readonly id: string; readonly kind: "featured"; readonly match: string; readonly name: string }
  | { readonly id: string; readonly kind: "index" }
  | { readonly id: string; readonly kind: "quote" | "cinema" | "walk" | "core" | "skill" | "gallery" | "hole"; readonly match: string }
  | { readonly id: string; readonly kind: "category"; readonly match: string; readonly category: CategoryId }
  | { readonly id: string; readonly kind: "station"; readonly match: string; readonly station: StationId; readonly name: string }
  | { readonly id: string; readonly kind: "piece"; readonly match: string; readonly name: string }
  /** The atelier's artist: to the bench of concepts, to the bench of a skill to try, or nowhere (the visitor explores alone). */
  | { readonly id: string; readonly kind: "bench"; readonly match: string; readonly topic: "concepts" | "skill" }
  | { readonly id: "alone"; readonly kind: "alone" }
  /** The exhibition's: the two pages of one client, or Caio called over (Sofia); a short route through it (Sofia); or something to try (Caio): a page, an object, a system, the screens of the work on the stage. */
  | { readonly id: string; readonly kind: "want"; readonly want: "client" | "caio" }
  | { readonly id: string; readonly kind: "route"; readonly route: RouteId; readonly match: string }
  | { readonly id: string; readonly kind: "inside"; readonly what: "page" | "object" | "system" | "screens"; readonly match: string };

/** The ways a floor's guide offers, in the order it offers them; only to what the floor has. */
export function guideWays(floor: GuideFloor): GuideWay[] {
  const things = interactablesAt(floor);
  const has = (id: string) => things.some((thing) => thing.id === id);
  const shown = (slug: string) => things.some((thing) => thing.kind === "exhibit" && thing.slug === slug);
  const ways: GuideWay[] = [];
  if (floor === "projects") {
    const works = worksOf("projects");
    const show = floorById(floor).show !== null;
    if (show && DUET_SLUGS.every(shown)) ways.push({ id: "client", kind: "want", want: "client" });
    if (show) for (const { id } of ROUTES) if (routeWorks(id).length > 1) ways.push({ id: `route-${id}`, kind: "route", route: id, match: routeWorks(id)[0]! });
    const featured = works.find((work) => work.featured) ?? works[0];
    if (!show && featured && shown(featured.slug)) ways.push({ id: "featured", kind: "featured", match: featured.slug, name: featured.title });
    if (show) ways.push({ id: "caio", kind: "want", want: "caio" });
    ways.push({ id: "index", kind: "index" });
    if (floorById(floor).show) ways.push({ id: "alone", kind: "alone" });
    if (has("quote:projects")) ways.push({ id: "quote", kind: "quote", match: "quote:projects" });
  }
  if (floor === "media") {
    // The strip first: going through a film with one's feet is what the floor is for.
    if (has("walk")) ways.push({ id: "walk", kind: "walk", match: "walk" });
    if (has("cinema:media")) ways.push({ id: "cinema", kind: "cinema", match: "cinema:media" });
    const categories = things.filter((thing) => thing.kind === "category" && isCategoryId(thing.slug)).sort((a, b) => a.index - b.index);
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
  if (floor === "sketches" && floorById("sketches").atelier) {
    // The atelier's artist (the brief of 20 Dec 2026): the pencil line leads to the bench chosen. The
    // sketches on the benches are her colleague's to show (specialistWays).
    const concepts = things.find((thing) => thing.kind === "draft" && thing.slug === "imperio-cafe");
    if (concepts) ways.push({ id: "concepts", kind: "bench", match: concepts.id, topic: "concepts" });
    if (has("wave:sketches")) ways.push({ id: "skill", kind: "bench", match: "wave:sketches", topic: "skill" });
    ways.push({ id: "alone", kind: "alone" });
  } else if (floor === "sketches") ways.push(...sketchPieces());
  return ways;
}

/** Every sketch that hangs where somebody can be taken to it: a way to each. */
function sketchPieces(): GuideWay[] {
  const things = interactablesAt("sketches");
  return worksOf("sketches")
    .filter((piece) => things.some((thing) => (thing.kind === "exhibit" || thing.kind === "draft") && thing.slug === piece.slug))
    .map((piece) => ({ id: `piece-${piece.slug}`, kind: "piece", match: piece.slug, name: piece.title }));
}

/**
 * What a floor's specialist offers when spoken to, after calling the director over: the part of
 * the floor that is their own work. Caio opens every project; Lara the edits and the skill they
 * are made with; Iara the gallery of her prototypes, each of them, and the core of technologies
 * they are built on; Theo the concepts he draws with Maya.
 */
export function specialistWays(floor: GuideFloor): GuideWay[] {
  // In the atelier Theo shows the collection too: each sketch on its bench, after the bench of concepts.
  const all = floor === "sketches" && floorById("sketches").atelier ? [...guideWays(floor), ...sketchPieces()] : guideWays(floor);
  // With Caio there is always something to do: two pages to compare, two paints, a card to move, the screens of the work on the stage.
  if (floor === "projects" && floorById(floor).show) {
    const inside: GuideWay[] = [];
    const works = worksOf("projects");
    if (DUET_SLUGS.every((slug) => works.some((work) => work.slug === slug))) inside.push({ id: "page", kind: "inside", what: "page", match: DUET_SLUGS[0]! });
    const car = works.find((work) => stageOf(work.slug)?.prop === "paint");
    if (car) inside.push({ id: "object", kind: "inside", what: "object", match: car.slug });
    const [system] = routeWorks("systems");
    if (system) inside.push({ id: "system", kind: "inside", what: "system", match: system });
    inside.push({ id: "screens", kind: "inside", what: "screens", match: "" });
    return [...inside, ...all.filter((way) => way.kind === "index")];
  }
  const keep: Record<GuideFloor, (way: GuideWay) => boolean> = {
    projects: (way) => way.kind === "index",
    media: (way) => way.id === "category-edits" || way.kind === "skill",
    lab: (way) => way.kind === "hole" || way.kind === "gallery" || way.kind === "piece" || way.kind === "core",
    sketches: (way) => way.kind === "piece" || (way.kind === "bench" && way.topic === "concepts"),
  };
  return all.filter(keep[floor]);
}
