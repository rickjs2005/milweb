import { describe, expect, it } from "vitest";
import { worksOf } from "@/data/portfolio";
import { canonicalTech, TECH, techGraph, techId } from "@/data/tech";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { CORE_VIEW, coreView } from "@/game/world/floors/study";
import { coreFocus } from "@/game/world/floors/TechCore";
import { ARMS, armBase, BENCH_FRONT, CHANNELS, channelAngle, CORE_STAND, DECK, GALLERY, HOLE_CHANNEL, LEON, PIT, POST, RAIL, RING, thumbX, walkable, WORKSHOP } from "@/game/world/floors/lab/plan";
import { HQ } from "@/game/world/layout";
import { floorById, FLOORS, ROOM, STATION_IDS } from "@/game/world/places";
import layout from "@/game/world/layout/floors.json";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

const lab = floorById("lab");
const core = lab.core!;
const solid = floorColliders().filter((collider) => collider.id.startsWith("lab-"));
/** The ids of the Lab's props, as the layout has them (the beams over the room are props). */
const FLOORS_PROPS: readonly string[] = (layout.floors.find((floor) => floor.id === "lab")!.props ?? []).map((prop: { id: string }) => prop.id);
const blocked = (x: number, z: number, radius = 0.32) =>
  solid.filter((collider) => overlapsBody(collider, x, lab.y, z, radius, 1.75)).map((collider) => collider.id);

describe("what the building's pieces were made with", () => {
  it("names a technology one way, whatever version or plugin a page names", () => {
    expect(canonicalTech("Next.js 16")).toEqual(["Next.js"]);
    expect(canonicalTech("Next.js")).toEqual(["Next.js"]);
    expect(canonicalTech("React 19")).toEqual(["React"]);
    expect(canonicalTech("Tailwind v4")).toEqual(["Tailwind CSS"]);
    expect(canonicalTech("Tailwind 4")).toEqual(["Tailwind CSS"]);
    expect(canonicalTech("GSAP ScrollTrigger")).toEqual(["GSAP"]);
    expect(canonicalTech("ScrollTrigger")).toEqual(["GSAP"]);
    expect(canonicalTech("Three.js · R3F")).toEqual(["Three.js", "React Three Fiber"]);
    expect(canonicalTech("TypeScript")).toEqual(["TypeScript"]);
    expect(canonicalTech("React Native")).toEqual(["React Native"]);
  });

  it("is a map of every piece once, and of every technology with the pieces that use it", () => {
    const slugs = new Set((["projects", "sketches", "lab"] as const).flatMap((floor) => worksOf(floor).map((work) => work.slug)));
    expect(TECH.pieces.map((piece) => piece.slug).sort()).toEqual([...slugs].sort());
    expect(new Set(TECH.techs.map((tech) => tech.name)).size).toBe(TECH.techs.length);
    for (const tech of TECH.techs) {
      expect(tech.count, tech.name).toBe(tech.pieces.length);
      for (const slug of tech.pieces) expect(TECH.pieces.find((piece) => piece.slug === slug)?.techs, `${tech.name} ${slug}`).toContain(tech.name);
      // One name for one technology: no versions left in it.
      expect(tech.name, tech.name).not.toMatch(/^(next\.?js|react|tailwind)( css)? v?\d/i);
      expect(techId(tech.name)).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
    // Most used first.
    for (let index = 1; index < TECH.techs.length; index += 1) expect(TECH.techs[index - 1]!.count).toBeGreaterThanOrEqual(TECH.techs[index]!.count);
    for (const piece of TECH.pieces) expect(piece.techs.length, piece.slug).toBeGreaterThan(0);
    // The same pieces, read again, make the same map.
    expect(techGraph()).toEqual(TECH);
  });

  it("lights a piece and what it was made with, or a technology and every piece made with it", () => {
    const piece = TECH.pieces.find((candidate) => candidate.slug === "terral")!;
    const bySlug = coreFocus(TECH, "terral", null);
    expect([...bySlug.pieces]).toEqual(["terral"]);
    expect([...bySlug.techs].sort()).toEqual([...piece.techs].sort());
    const byTech = coreFocus(TECH, "terral", "Three.js");
    expect([...byTech.techs]).toEqual(["Three.js"]);
    expect([...byTech.pieces].sort()).toEqual([...TECH.techs.find((tech) => tech.name === "Three.js")!.pieces].sort());
    expect(coreFocus(TECH, null, null).techs.size).toBe(0);
    expect(coreFocus(TECH, "nobody", "Nothing.js").pieces.size).toBe(0);
  });
});

describe("the Lab as a cavern", () => {
  const pieces = worksOf("lab");
  const things = interactablesAt("lab");
  const stands = things.filter((thing) => thing.kind === "showcase");

  it("is a hall in the rock: no stations, racks or blocks of the old room, the lifts where they always are", () => {
    expect(lab.cavern).toBe(true);
    expect(lab.stations).toHaveLength(0);
    expect(lab.racks).toHaveLength(0);
    expect(lab.blocks).toHaveLength(0);
    expect(FLOORS_PROPS).toHaveLength(0);
    // Its own ceiling is high, and still well under the floor above.
    const above = FLOORS.find((floor) => floor.level === lab.level + 1)!;
    expect(lab.y + lab.ceiling + 1).toBeLessThanOrEqual(above.y - 0.5);
  });

  it("shows its experiments in one gallery on the workshop's front: a long panel, the six in small on a bench, stood at from a free spot", () => {
    // No terminal is left on the wall: the experiments are the gallery's.
    expect(lab.exhibits).toHaveLength(0);
    expect(things.filter((thing) => thing.kind === "exhibit")).toHaveLength(0);
    // The panel is on the workshop's front, inside its width, over every head.
    expect(GALLERY.z).toBeGreaterThan(WORKSHOP.z);
    expect(GALLERY.x - GALLERY.width / 2).toBeGreaterThan(WORKSHOP.x0);
    expect(GALLERY.x + GALLERY.width / 2).toBeLessThan(WORKSHOP.x1);
    expect(GALLERY.bottom).toBeGreaterThan(1.5);
    // The six small pictures fit the bench, in the floor's order from the reader's left (the west).
    const xs = pieces.map((_, index) => thumbX(index));
    for (let index = 1; index < xs.length; index += 1) expect(xs[index]! - xs[index - 1]!).toBeCloseTo(GALLERY.thumb.pitch, 6);
    expect(GALLERY.thumb.pitch).toBeGreaterThan(GALLERY.thumb.width);
    expect(xs[0]! - GALLERY.thumb.width / 2).toBeGreaterThan(GALLERY.x - GALLERY.bench.width / 2);
    expect(xs[xs.length - 1]! + GALLERY.thumb.width / 2).toBeLessThan(GALLERY.x + GALLERY.bench.width / 2);
    // One thing, stood at from anywhere along the bench: on the floor, nothing in the way, the bench between.
    expect(stands.length).toBeGreaterThan(0);
    expect(stands.map((thing) => thing.id)[0]).toBe("showcase:lab");
    for (const thing of stands) {
      const [x, , z] = thing.position;
      expect(z).toBeGreaterThan(BENCH_FRONT + 0.6);
      expect(walkable(x, z, 0.3), thing.id).toBe(true);
      expect(blocked(x, z), thing.id).toEqual([]);
      expect(withinReach("lab", x, z)?.kind, thing.id).toBe("showcase");
    }
    // The bench stops a body.
    expect(blocked(GALLERY.x, BENCH_FRONT - 0.3)).toContain("lab-gallery-bench");
    expect(walkable(GALLERY.x, BENCH_FRONT - 0.3)).toBe(false);
  });

  it("closes the pit with its railing: nobody walks into it, and the ways round it and from the lifts stay open", () => {
    // Inside the rim, everywhere, a body is stopped.
    for (let r = 0; r < PIT.rim - 0.1; r += 0.7) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 9) {
        const x = PIT.x + Math.cos(a) * r;
        const z = PIT.z + Math.sin(a) * r;
        expect(walkable(x, z)).toBe(false);
        expect(blocked(x, z, 0.05).some((id) => id.startsWith("lab-pit-")), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
      }
    }
    // From each lift to the railing, nothing in the way.
    for (const z of HQ.lifts.centersZ) {
      for (let x = 13.4; x > PIT.x + PIT.rim + 0.5; x -= 0.5) expect(blocked(x, z), `${x}, ${z}`).toEqual([]);
    }
    // Round the pit: north, south (in front of the workshop), west.
    for (const [x, z] of [[PIT.x, PIT.z + PIT.rim + 1.1], [PIT.x, -14.9], [PIT.x - PIT.rim - 1.1, PIT.z], [PIT.x + PIT.rim + 1.1, PIT.z]] as const) {
      expect(walkable(x, z, 0.32), `${x}, ${z}`).toBe(true);
      expect(blocked(x, z), `${x}, ${z}`).toEqual([]);
    }
  });

  it("is asked about from the railing, on the line from the lifts, facing the intelligence; and shown whole from there", () => {
    expect(core.x).toBeCloseTo(PIT.x, 6);
    expect(core.z).toBeCloseTo(PIT.z, 6);
    expect(core.stand.x).toBeCloseTo(CORE_STAND.x, 6);
    expect(Math.hypot(core.stand.x - PIT.x, core.stand.z - PIT.z) - PIT.rim).toBeGreaterThan(0.5);
    expect(blocked(core.stand.x, core.stand.z)).toEqual([]);
    // At the stand the key opens the Neural Core (neural.test.ts), and from it the exercise in Python (lab-hole.test.ts); the
    // technologies are a panel of the same place, opened by the people of the floor.
    const tech = things.find((thing) => thing.kind === "tech")!;
    expect(withinReach("lab", core.stand.x, core.stand.z)?.id).toBe("neural:lab");
    expect(tech.position).toEqual([core.stand.x, lab.y, core.stand.z]);
    const view = coreView("lab")!;
    // The camera stays in the room, over the floor, and looks at the middle of the intelligence.
    expect(view.position[0]).toBeGreaterThan(ROOM.west);
    expect(view.position[0]).toBeLessThan(ROOM.east);
    expect(view.position[1]).toBeGreaterThan(lab.y + 1);
    expect(view.target[1]).toBeCloseTo(lab.y + core.centre + CORE_VIEW.rise, 6);
  });

  it("builds its ring in the mouth of the pit: four housings in the brief's proportions, the gaps on the hall's axes", () => {
    // The line the housings are wound round, and how thick they are across it, against the pit's free radius.
    expect(RING.radius / PIT.edge).toBeGreaterThanOrEqual(0.72);
    expect(RING.radius / PIT.edge).toBeLessThanOrEqual(0.8);
    expect((2 * RING.band) / PIT.edge).toBeGreaterThanOrEqual(0.12);
    expect((2 * RING.band) / PIT.edge).toBeLessThanOrEqual(0.18);
    expect(RING.tube).toBeLessThan(RING.band);
    // Four of them, one to a quadrant, each an arc of about sixty degrees.
    expect(RING.middles).toHaveLength(4);
    const degrees = (RING.arc * 180) / Math.PI;
    expect(degrees).toBeGreaterThanOrEqual(55);
    expect(degrees).toBeLessThanOrEqual(65);
    const quadrants = new Set(RING.middles.map((middle) => `${Math.sign(Math.cos(middle))}:${Math.sign(Math.sin(middle))}`));
    expect(quadrants.size).toBe(4);
    // The gaps are on the axes: the copper's line and the one across it are clear of every housing.
    for (let axis = 0; axis < 4; axis += 1) {
      for (const middle of RING.middles) {
        const off = Math.abs(Math.atan2(Math.sin(middle - (axis * Math.PI) / 2), Math.cos(middle - (axis * Math.PI) / 2)));
        expect(off, `axis ${axis}`).toBeGreaterThan(RING.arc / 2 + 0.1);
      }
    }
    // In the pit's mouth, inside its wall, its top under the railing's bar.
    expect(RING.radius + RING.band).toBeLessThan(PIT.edge - 0.3);
    expect(RING.y + RING.band).toBeLessThan(RAIL.height);
    expect(RING.y - RING.band).toBeGreaterThan(-DECK.thickness);
    // The pit goes down past three levels, each a walkway that the housings' columns stand on.
    expect(PIT.levels).toHaveLength(3);
    for (let i = 1; i < PIT.levels.length; i += 1) expect(PIT.levels[i]!).toBeLessThan(PIT.levels[i - 1]! - 2);
    expect(PIT.levels[PIT.levels.length - 1]!).toBeGreaterThan(-PIT.depth);
    expect(PIT.edge - PIT.walk).toBeGreaterThan(RING.radius);
  });

  it("keeps one light for each experiment inside the track, in the catalogue's order", () => {
    expect(CHANNELS.count).toBe(pieces.length);
    expect(CHANNELS.count).toBe(6);
    // Inside the housings, clear of them.
    expect(CHANNELS.radius).toBeLessThan(RING.radius - RING.band - 0.2);
    // Each its own arc, none touching the next.
    expect(CHANNELS.arc).toBeLessThan((2 * Math.PI) / CHANNELS.count - 0.1);
    const angles = Array.from({ length: CHANNELS.count }, (_, index) => channelAngle(index));
    for (let i = 0; i < angles.length; i += 1) {
      const next = angles[(i + 1) % angles.length]!;
      const step = Math.atan2(Math.sin(next - angles[i]!), Math.cos(next - angles[i]!));
      expect(step, `channel ${i}`).toBeCloseTo((2 * Math.PI) / CHANNELS.count, 9);
    }
    // The one that lights while a black hole is made is the black hole's own experiment.
    expect(pieces[HOLE_CHANNEL]!.slug).toBe("buraco-negro");
  });

  it("stands its two arms on the floor outside the railing, with room to pass behind each", () => {
    for (const [name, arm] of [["placer", ARMS.placer], ["checker", ARMS.checker]] as const) {
      const base = armBase(arm.angle);
      const out = Math.hypot(base.x - PIT.x, base.z - PIT.z);
      // Outside the railing, on the floor, its flange whole on the deck.
      expect(out - ARMS.foot, name).toBeGreaterThan(PIT.rim + 0.01);
      expect(walkable(base.x, base.z), name).toBe(false);
      expect(blocked(base.x, base.z).some((id) => id.startsWith(`lab-arm-${name}`)), name).toBe(true);
      // Behind it, away from the pit: room for the visitor and somebody of the floor to pass each other.
      const edge = base.z > PIT.z ? DECK.front : DECK.back;
      expect(Math.abs(edge - base.z) - ARMS.foot, name).toBeGreaterThan(1.5);
      const behind = base.z + Math.sign(base.z - PIT.z) * (ARMS.foot + 0.5);
      for (const x of [base.x - 1.6, base.x, base.x + 1.6]) {
        expect(walkable(x, behind, 0.32), `${name} ${x}`).toBe(true);
        expect(blocked(x, behind), `${name} ${x}`).toEqual([]);
      }
      // Clear of the lifts' two ways in, and of the workshop's front.
      for (const z of HQ.lifts.centersZ) expect(Math.abs(base.z - z) - ARMS.foot, name).toBeGreaterThan(1.2);
      expect(base.x - ARMS.foot, name).toBeGreaterThan(WORKSHOP.x1);
    }
  });

  it("stands its command post in the railing where the copper arrives, and leaves the visitor room in front of it", () => {
    expect(POST.z).toBeCloseTo(PIT.z, 9);
    // Just outside the railing: integrated in it, not inside the pit.
    expect(POST.x - POST.depth / 2).toBeGreaterThan(PIT.x + PIT.rim);
    expect(POST.x - POST.depth / 2 - (PIT.x + PIT.rim)).toBeLessThan(0.25);
    expect(POST.height).toBeGreaterThan(RAIL.height);
    expect(walkable(POST.x, POST.z)).toBe(false);
    expect(blocked(POST.x, POST.z, 0.05)).toContain("lab-post");
    // Whoever uses it stands in front of it, on the copper's line, nothing in their way.
    expect(CORE_STAND.x - 0.32).toBeGreaterThan(POST.x + POST.depth / 2);
    expect(CORE_STAND.x - POST.x).toBeLessThan(1);
    expect(blocked(CORE_STAND.x, CORE_STAND.z)).toEqual([]);
  });

  it("has its director receive left of the way in, by the crystals, clear of the way from the lifts", () => {
    expect(lab.guide!.x).toBeCloseTo(LEON.x, 6);
    expect(lab.guide!.z).toBeCloseTo(LEON.z, 6);
    expect(LEON.z).toBeGreaterThan(HQ.lifts.centersZ[0]! + 1);
    expect(walkable(LEON.x, LEON.z, 0.4)).toBe(true);
  });
});

describe("the Lab's station words", () => {
  it("names its stations in the three languages: the names the same in each, what they do in each its own", () => {
    for (const id of STATION_IDS) {
      const names = LOCALES.map((locale) => DICTIONARIES[locale].stations[id].name);
      expect(new Set(names).size, id).toBe(1);
      const lines = LOCALES.map((locale) => DICTIONARIES[locale].stations[id].line);
      for (const line of lines) expect(line.length, id).toBeGreaterThan(10);
      expect(new Set(lines).size, id).toBe(3);
    }
    for (const locale of LOCALES) expect(DICTIONARIES[locale].lab.core).toBe("Experimental Core");
  });
});

describe("the core of the Lab", () => {
  it("is named in the three languages", () => {
    for (const locale of LOCALES) {
      const words = DICTIONARIES[locale];
      expect(words.interact.prompts.tech.trim().length).toBeGreaterThan(5);
      expect(words.walls.experiment.trim().length).toBeGreaterThan(5);
      expect(words.technologies.title.trim().length).toBeGreaterThan(5);
      expect(words.technologies.total(40, 37)).toMatch(/40.*37/);
      expect(words.technologies.used(1)).not.toBe(words.technologies.used(2).replace("2", "1"));
      expect(words.technologies.used(12)).toContain("12");
    }
  });
});
