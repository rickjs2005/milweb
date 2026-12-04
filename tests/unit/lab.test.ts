import { describe, expect, it } from "vitest";
import { worksOf } from "@/data/portfolio";
import { canonicalTech, TECH, techGraph, techId } from "@/data/tech";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { CORE_VIEW, coreView } from "@/game/world/floors/study";
import { STATION_WORK, stationLight } from "@/game/world/floors/Research";
import { coreFocus, HUNG, nearness } from "@/game/world/floors/TechCore";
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

describe("the Lab as a research lab", () => {
  const stations = lab.stations;
  const desks = lab.blocks.filter((block) => block.id.startsWith("desk-"));

  it("has four stations, in the order one meets them from the lifts, each framed between two fins against its wall", () => {
    expect(stations.map((station) => station.id)).toEqual(STATION_IDS.slice(0, 4));
    expect(stations.map((station) => station.number)).toEqual([1, 2, 3, 4]);
    for (const station of stations) {
      expect(station.z, station.id).toBe(station.face === "+z" ? ROOM.back : ROOM.front);
      expect(station.x1 - station.x0, station.id).toBeGreaterThan(5);
      // Its fins are solid, floor to ceiling, and stand out of its wall.
      for (const end of ["west", "east"]) {
        const fin = solid.find((collider) => collider.id === `lab-${station.id}-fin-${end}`);
        expect(fin, `${station.id} ${end}`).toBeDefined();
      }
    }
    // Two on each long wall, across from each other: the fins and the beams over the room are one frame.
    const spans = (face: string) => stations.filter((station) => station.face === face).map((station) => [station.x0, station.x1]);
    expect(spans("+z").sort()).toEqual(spans("-z").sort());
    for (const station of stations) {
      for (const x of [station.x0, station.x1]) expect(FLOORS_PROPS, `${station.id} ${x}`).toContain(`beam-${x >= 0 ? "+" : ""}${x.toFixed(1)}`);
    }
    // The Media Studio has two of its own (its Creator Station and its Editing Technology); no other floor has any.
    for (const floor of FLOORS) {
      if (floor.id === "lab") continue;
      expect(floor.stations.map((station) => station.id), floor.id).toEqual(floor.id === "media" ? ["creator", "technology"] : []);
    }
  });

  it("hangs each piece on the screens of one station, in the floor's order, and names it over them", () => {
    expect(stations.reduce((sum, station) => sum + station.pieces, 0)).toBe(lab.exhibits.length);
    let next = 0;
    for (const station of stations) {
      expect(station.first, station.id).toBe(next);
      for (const spot of lab.exhibits.slice(station.first, station.first + station.pieces)) {
        expect(spot.face, station.id).toBe(station.face);
        expect(spot.x - lab.screen.panelWidth / 2, station.id).toBeGreaterThan(station.x0);
        expect(spot.x + lab.screen.panelWidth / 2, station.id).toBeLessThan(station.x1);
      }
      next += station.pieces;
      // Its name: on its panel, over its screens, under the ceiling, inside its fins.
      const { label } = station;
      expect(label.centre - label.height / 2, station.id).toBeGreaterThan(lab.screen.centre + lab.screen.panelHeight / 2);
      expect(label.centre + label.height / 2, station.id).toBeLessThan(lab.ceiling - 0.4);
      expect(label.width, station.id).toBeLessThan(station.x1 - station.x0);
    }
    // Development, Intelligence, Creative Engineering, Systems: what hangs in each is of its kind.
    const works = worksOf("lab");
    const at = (id: string) => {
      const station = stations.find((candidate) => candidate.id === id)!;
      return works.slice(station.first, station.first + station.pieces).map((work) => work.slug);
    };
    expect(at("development")).toEqual(["llm-interview-academy"]);
    expect(at("intelligence")).toEqual(["my-company-ai", "rick-clone"]);
    expect(at("creative")).toEqual(["buraco-negro", "vorcaro-film"]);
    expect(at("systems")).toEqual(["milclip"]);
  });

  it("has a desk in each station, two monitors on it that face the room, under its screens, and a chair", () => {
    expect(desks).toHaveLength(stations.length);
    for (const station of stations) {
      const desk = desks.find((block) => block.id === `desk-${station.id}`)!;
      expect(desk.x0 > station.x0 && desk.x1 < station.x1, station.id).toBe(true);
      expect(Math.min(Math.abs(desk.z0 - station.z), Math.abs(desk.z1 - station.z)), station.id).toBeLessThan(0.1);
      const monitors = lab.furniture.screens.filter((screen) => screen.id.startsWith(`${desk.id}-`));
      expect(monitors, station.id).toHaveLength(2);
      for (const monitor of monitors) {
        expect(monitor.face, monitor.id).toBe(station.face);
        expect(monitor.x0 >= desk.x0 && monitor.x1 <= desk.x1, monitor.id).toBe(true);
        expect(monitor.y0, monitor.id).toBeGreaterThanOrEqual(desk.height);
        expect(monitor.y1, monitor.id).toBeLessThan(lab.screen.centre - lab.screen.panelHeight / 2);
      }
      expect(lab.furniture.chairs.some((chair) => chair.id === `${desk.id}-chair`), station.id).toBe(true);
      // What its monitors show is its own kind of work.
      expect(STATION_WORK[station.id]).toHaveLength(2);
    }
  });

  it("lights a station for whoever stands in front of it, from a free spot, and not from across the room", () => {
    for (const station of stations) {
      expect(blocked(station.stand.x, station.stand.z), station.id).toEqual([]);
      expect(stationLight(0, station.reach)).toBe(1);
      expect(stationLight(station.reach, station.reach)).toBeCloseTo(1, 9);
      expect(stationLight(station.reach + 0.6, station.reach)).toBeCloseTo(0.5, 6);
      expect(stationLight(station.reach + 1.1, station.reach)).toBeGreaterThan(0);
      expect(stationLight(station.reach + 1.3, station.reach)).toBe(0);
      // From its own stand, no other station is lit.
      for (const other of stations) {
        if (other === station) continue;
        expect(stationLight(Math.hypot(station.stand.x - other.stand.x, station.stand.z - other.stand.z), other.reach), `${station.id} ${other.id}`).toBe(0);
      }
    }
  });

  it("keeps its racks in the Systems station, solid, and no robot", () => {
    const systems = stations.find((station) => station.id === "systems")!;
    expect(lab.racks.length).toBeGreaterThanOrEqual(4);
    for (const rack of lab.racks) {
      expect(rack.x0 >= systems.x0 && rack.x1 <= systems.x1, rack.id).toBe(true);
      expect(Math.min(Math.abs(rack.z0 - systems.z), Math.abs(rack.z1 - systems.z)), rack.id).toBeLessThan(0.1);
      expect(rack.height, rack.id).toBeLessThan(lab.ceiling - 1);
      expect(solid.some((collider) => collider.id === `lab-${rack.id}`), rack.id).toBe(true);
    }
    for (const floor of FLOORS) if (floor.id !== "lab") expect(floor.racks.length, floor.id).toBe(0);
  });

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
  it("hangs over a low dais in the middle of the room, under the ceiling, clear of everything, and answers whoever comes near", () => {
    const dais = lab.blocks.find((block) => block.id === "core-dais")!;
    expect((dais.x0 + dais.x1) / 2).toBeCloseTo(core.x, 6);
    expect((dais.z0 + dais.z1) / 2).toBeCloseTo(core.z, 6);
    expect(dais.height).toBe(core.plinth);
    expect(core.hung).toBe(true);
    // A dais, not a table: too high to step onto, low enough not to be a piece of furniture; wider than the ring on it.
    expect(core.plinth).toBeGreaterThan(0.2);
    expect(core.plinth).toBeLessThan(0.5);
    expect(Math.min(dais.x1 - dais.x0, dais.z1 - dais.z0) / 2).toBeGreaterThan(0.95);
    // The frame round it, well clear of the dais and of the ceiling it hangs from.
    const frame = core.radius * HUNG.frame;
    expect(core.centre - frame).toBeGreaterThan(core.plinth + 0.6);
    expect(core.centre + frame).toBeLessThan(lab.ceiling - 0.5);
    // Whatever else stands in the room is well clear of it.
    const others = [...lab.blocks.filter((block) => block !== dais), ...lab.racks];
    for (const thing of others) {
      const gap = Math.max(thing.x0 - core.x, core.x - thing.x1, thing.z0 - core.z, core.z - thing.z1) - frame;
      expect(gap, thing.id).toBeGreaterThan(0.8);
    }
    expect(lab.pylons).toEqual([]);
    // Only the Lab has one.
    for (const floor of FLOORS) if (floor.id !== "lab") expect(floor.core, floor.id).toBeNull();
    // How near somebody is: nothing from across the room, all the way at its dais, smoothly between.
    expect(nearness(HUNG.near.from + 1)).toBe(0);
    expect(nearness(HUNG.near.to)).toBe(1);
    expect(nearness(1)).toBe(1);
    const half = nearness((HUNG.near.from + HUNG.near.to) / 2);
    expect(half).toBeCloseTo(0.5, 6);
    expect(nearness(4)).toBeGreaterThan(nearness(5));
  });

  it("is asked about from a free spot in front of it, and leaves the way from the lifts open", () => {
    expect(blocked(core.stand.x, core.stand.z)).toEqual([]);
    expect(withinReach("lab", core.stand.x, core.stand.z)?.kind).toBe("tech");
    expect(interactablesAt("lab").filter((item) => item.kind === "tech")).toHaveLength(1);
    // Out of either lift and down the room, nothing stands in the way.
    for (const door of HQ.lifts.centersZ) {
      for (let x = ROOM.east - 1; x > -10; x -= 0.1) expect(blocked(x, door, 0.36), `${x.toFixed(1)}, ${door}`).toEqual([]);
    }
    // A screen of the Lab still offers its own piece, not the core.
    for (const item of interactablesAt("lab").filter((candidate) => candidate.kind === "exhibit")) {
      expect(withinReach("lab", item.position[0], item.position[2])?.id).toBe(item.id);
    }
  });

  it("is shown whole when asked about: the camera in the room, clear of everything, the sphere and its plinth left of the panel", () => {
    const view = coreView("lab")!;
    const [x, y, z] = view.position;
    expect(x).toBeGreaterThan(ROOM.west + 0.5);
    expect(x).toBeLessThan(ROOM.east - 0.5);
    expect(z).toBeGreaterThan(ROOM.back + 0.5);
    expect(z).toBeLessThan(ROOM.front - 0.5);
    expect(y - lab.y).toBeLessThan(lab.ceiling - 0.3);
    expect(solid.filter((collider) => overlapsBody(collider, x, y - 0.15, z, 0.2, 0.3))).toEqual([]);
    const half = Math.tan(((CORE_VIEW.fov / 2) * Math.PI) / 180);
    const distance = Math.hypot(view.target[0] - x, view.target[2] - z);
    expect(distance).toBeCloseTo(CORE_VIEW.distance, 6);
    // Up and down: the sphere's top, and the plinth's top.
    const up = (height: number) => (lab.y + height - view.target[1]) / (distance * half);
    expect(up(core.centre + core.radius)).toBeLessThan(0.95);
    expect(up(core.plinth)).toBeGreaterThan(-0.95);
    // Across: the camera looks from the side one asks from, and the core is left of the middle.
    const [nx, nz] = [(x - view.target[0]) / distance, (z - view.target[2]) / distance];
    const right = (px: number, pz: number) => ((px - view.target[0]) * nz + (pz - view.target[2]) * -nx) / (distance * half * (16 / 9));
    expect(right(core.x, core.z) + core.radius / (distance * half * (16 / 9))).toBeLessThan(0.3);
    expect(right(core.x, core.z) - core.radius / (distance * half * (16 / 9))).toBeGreaterThan(-1);
    expect(coreView("office")).toBeNull();
  });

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
