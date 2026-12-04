import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { CAST_MODELS, HOST, RECEPTIONIST } from "@/data/characters";
import { COMMITS, STACK } from "@/data/office";
import { OFFICE } from "@/data/portfolio";
import { BRAND_COLOURS, isNetworkId, NETWORKS, OPEN_NETWORKS, SOCIAL, socialUrl } from "@/data/social";
import type { CharacterModel } from "@/game/characters/assets";
import { CHARACTER_ASSETS, OPTIONAL_CLIPS, type CharacterModelId } from "@/game/characters/contract";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { placedSocial, pointedAt, POINTING_RANGE, rayBox } from "@/game/interaction/pointing";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { exteriorColliders, floorColliders, HOST_POST, overlapsBody } from "@/game/physics/colliders";
import { Welcome } from "@/game/world/lobby/Greeter";
import { cellSpot, COMMIT_SHADES, commitCells } from "@/game/world/office/CommitWall";
import { Host, HOST_HEADING, HOSTING, hostSpot } from "@/game/world/office/Host";
import {
  ICON_IDS,
  iconExtent,
  isIconId,
  NetworkTokens,
  TOKENS_FILE,
  tokensFrom,
  Trophies,
  type TokenSet,
} from "@/game/world/office/Tokens";
import { floorById, floorLevel, PLACES, ROOM, socialAt } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import rawFloors from "@/game/world/layout/floors.json";

const { radius, height } = CHARACTER_CAPSULE;
const everything = [...exteriorColliders(), ...floorColliders()];
const blockedAt = (x: number, y: number, z: number) =>
  everything.filter((collider) => overlapsBody(collider, x, y, z, radius, height)).map((collider) => collider.id);

const office = floorById("office");
const desk = office.blocks.find((block) => block.id === "desk")!;
const table = office.blocks.find((block) => block.id === "holo-table")!;
const TAU = Math.PI * 2;
/** How far a turn is from face on, whichever way round. */
const offFront = (turn: number) => Math.min(turn, TAU - turn);

/** Decodes the tokens' file the way the browser does. */
async function loadTokenSet(): Promise<TokenSet> {
  const bytes = readFileSync(resolve(process.cwd(), "public", `.${TOKENS_FILE.url.split("?")[0]}`));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "");
  return tokensFrom(gltf.scene);
}

describe("Rick's networks", () => {
  it("are five, each with an address that opens: the light site's, or the one Rick gave", () => {
    expect([...NETWORKS]).toEqual(["github", "youtube", "instagram", "whatsapp", "linkedin"]);
    for (const id of NETWORKS) {
      const url = SOCIAL[id];
      if (url !== null) expect(url, id).toMatch(/^https:\/\/[a-z0-9.-]+\//);
      expect(isNetworkId(id)).toBe(true);
    }
    expect(isNetworkId("orkut")).toBe(false);
    // The ones the light site gives are its own, to the letter.
    expect(SOCIAL.github).toBe(OFFICE.github);
    expect(SOCIAL.linkedin).toBe(OFFICE.linkedin);
    expect(SOCIAL.instagram).toBe(OFFICE.instagram);
    expect(SOCIAL.whatsapp).toBe(`https://wa.me/${OFFICE.whatsapp}`);
    // The channel: the light site's when it lists one; until then the address Rick gave.
    expect(SOCIAL.youtube).toBe(OFFICE.youtube ?? "https://www.youtube.com/@rickjs2000");
    // What has no address is left out of the lists that are nothing but links: today, nothing.
    expect(OPEN_NETWORKS).toEqual(NETWORKS.filter((id) => SOCIAL[id] !== null));
    expect(OPEN_NETWORKS).toEqual([...NETWORKS]);
  });

  it("start a WhatsApp conversation with what the visitor would say, and add nothing to the others", () => {
    expect(socialUrl("whatsapp", "Olá, Rick! Sou a Ana & vim da sede.")).toBe(
      `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent("Olá, Rick! Sou a Ana & vim da sede.")}`,
    );
    expect(socialUrl("whatsapp")).toBe(`https://wa.me/${OFFICE.whatsapp}`);
    expect(socialUrl("github", "ignored")).toBe(OFFICE.github);
    for (const id of NETWORKS) if (SOCIAL[id] === null) expect(socialUrl(id, "x")).toBeNull();
  });

  it("have their words in the three languages, and the office has its own", () => {
    for (const locale of LOCALES) {
      const { social, menu, host, interact, office: words } = DICTIONARIES[locale];
      for (const id of NETWORKS) {
        const said = social.networks[id];
        for (const text of [said.name, said.lead, said.line, said.action]) expect(text.trim().length, `${locale} ${id}`).toBeGreaterThan(2);
      }
      expect(social.soon.length).toBeGreaterThan(3);
      expect(menu.networks.length).toBeGreaterThan(3);
      expect(interact.prompts.social.length).toBeGreaterThan(2);
      // Rick's hello reads well with a name and without one.
      expect(host.hello("")).toContain("Rick");
      expect(host.hello("")).not.toMatch(/undefined|\s{2}|,\s*!/);
      expect(host.hello("Ana")).toContain("Ana");
      // His sentence: one, short enough for the steel to carry it large.
      expect(words.statement.length, locale).toBeGreaterThan(15);
      expect(words.statement.length, locale).toBeLessThan(130);
      expect(words.statement, locale).toMatch(/^[^.!?]+\.$/);
      expect(words.statement, locale).not.toMatch(/\s{2}|undefined/);
    }
    // What is written on the wall of commits begins with the number, whatever the language.
    for (const locale of LOCALES) {
      const { commits } = DICTIONARIES[locale].office;
      expect(commits.total("3.017").startsWith("3.017 ")).toBe(true);
      expect(commits.asOf("1 dez 2026")).toContain("1 dez 2026");
      for (const text of [commits.label, commits.less, commits.more]) expect(text.trim().length, locale).toBeGreaterThan(2);
    }
  });
});

describe("the tokens of his networks", () => {
  it("are one for each network, in the networks' order from the left of whoever faces their table, and nowhere else", () => {
    expect(office.icons.map((icon) => icon.network)).toEqual([...NETWORKS]);
    // Whoever faces the table from the room looks along +z: their left is +x.
    for (let index = 1; index < office.icons.length; index += 1) {
      expect(office.icons[index]!.x).toBeLessThan(office.icons[index - 1]!.x);
    }
    expect(socialAt("office").map((item) => item.network)).toEqual([...NETWORKS]);
    for (const place of PLACES) if (place !== "office") expect(socialAt(place)).toEqual([]);
    // The Blender build sets a lamp into the table under each: as many as there are networks.
    const laid = rawFloors.floors.find((floor) => floor.id === "office")!.icons!;
    expect(laid.count).toBe(NETWORKS.length);
    expect(laid.table).toBe("holo-table");
  });

  it("float over a table of their own, beside the desk and clear of it, each over its lamp", () => {
    // The table is not the desk: his desk is left to him.
    expect(table.x0).toBeGreaterThan(desk.x1 + 1.2);
    const middle = office.icons.reduce((sum, icon) => sum + icon.x, 0) / office.icons.length;
    expect(middle).toBeCloseTo((table.x0 + table.x1) / 2, 6);
    office.icons.forEach((icon, index) => {
      const half = icon.size / 2;
      expect(icon.x - half).toBeGreaterThan(table.x0);
      expect(icon.x + half).toBeLessThan(table.x1);
      expect(icon.z).toBeCloseTo((table.z0 + table.z1) / 2, 6);
      expect(icon.foot).toBeCloseTo(table.height, 6);
      // It floats: a hand and more of air between the table and its lowest point, and it stays
      // under the eyes of whoever stands by it.
      expect(icon.y - half - icon.foot).toBeGreaterThan(0.2);
      expect(icon.y + half).toBeLessThan(1.75);
      expect(icon.lamp).toBeLessThan(icon.size);
      const next = office.icons[index + 1];
      // Turning, each sweeps a circle as wide as itself.
      if (next) expect(icon.x - next.x).toBeGreaterThan(icon.size + 0.08);
    });
    const things = socialAt("office");
    things.forEach((item, index) => {
      const icon = office.icons[index]!;
      const { box } = item;
      expect(box.x0).toBeLessThan(icon.x - icon.size / 2);
      expect(box.x1).toBeGreaterThan(icon.x + icon.size / 2);
      expect(box.y0).toBeGreaterThan(table.height);
      expect(box.y1).toBeGreaterThan(icon.y + icon.size / 2);
      expect(box.y1).toBeLessThan(office.ceiling);
      expect(box.x0).toBeGreaterThan(ROOM.west);
      expect(box.x1).toBeLessThan(ROOM.east);
      // What one points at for one token is never what one points at for the next.
      const next = things[index + 1];
      if (next) expect(next.box.x1).toBeLessThan(box.x0);
      // It is used from the room's side of the table, and from the window's side as well.
      expect(item.stand.z).toBeLessThan(table.z0);
      expect(item.also).toHaveLength(1);
      expect(item.also[0]!.z).toBeGreaterThan(table.z1);
      expect(item.also[0]!.z).toBeLessThan(ROOM.front - 0.6);
    });
  });

  it("can each be walked up to, from either side: a free spot, the token within reach there, the ways open", () => {
    const social = PLACES.flatMap((place) => interactablesAt(place).filter((item) => item.kind === "social"));
    expect(social.map((item) => item.id)).toEqual(NETWORKS.flatMap((id) => [`social:${id}`, `social:${id}:2`]));
    for (const item of social) {
      const [x, y, z] = item.position;
      expect(item.place).toBe("office");
      expect(y).toBe(floorLevel(item.place));
      expect(blockedAt(x, y, z), item.id).toEqual([]);
      expect(withinReach(item.place, x, z)?.slug, item.id).toBe(item.slug);
    }
    // Standing where one talks to somebody still offers the talk, and nothing of the table.
    const contact = interactablesAt("office").find((item) => item.kind === "contact")!;
    expect(withinReach("office", contact.position[0], contact.position[2])?.kind).toBe("contact");
    // Downstairs the desk is the receptionist's, and nothing there leads out any more.
    const reception = interactablesAt("ground").find((item) => item.kind === "reception")!;
    expect(withinReach("ground", reception.position[0], reception.position[2])?.kind).toBe("reception");
    expect(interactablesAt("ground").some((item) => item.kind === "social")).toBe(false);
    // The aisle in front of the lifts is as free as it was.
    expect(blockedAt(8, office.y, -3)).toEqual([]);
    expect(blockedAt(8, office.y, -15)).toEqual([]);
  });

  it("each take their owner's colour, as their owner gives it", () => {
    for (const id of NETWORKS) {
      const colours = BRAND_COLOURS[id];
      expect(colours.length, id).toBeGreaterThan(0);
      for (const colour of colours) expect(colour, id).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(BRAND_COLOURS.youtube).toEqual(["#ff0000"]);
    expect(BRAND_COLOURS.whatsapp).toEqual(["#25d366"]);
    expect(BRAND_COLOURS.linkedin).toEqual(["#0a66c2"]);
    // GitHub's mark has no colour: white, in a dark room. Instagram's is filled with a run of them.
    expect(BRAND_COLOURS.github).toEqual(["#ffffff"]);
    expect(BRAND_COLOURS.instagram.length).toBeGreaterThan(2);
  });
});

describe("the console on his desk", () => {
  it("stands on the desk between him and the room: three panes, keys in front of him, a model at one end", () => {
    const { panes, keys, model } = office.console!;
    const host = office.host!;
    // The middle pane is in front of him, over the desk, clear of its top and under his eyes.
    expect(panes.x).toBeCloseTo(host.x, 6);
    expect(panes.z).toBeGreaterThan(desk.z0);
    expect(panes.z).toBeLessThan(desk.z1);
    expect(panes.y - panes.height / 2).toBeGreaterThan(desk.height + 0.04);
    expect(panes.y + panes.height / 2).toBeLessThan(1.7);
    // The wings fold towards him, and the whole of it stays over the desk.
    expect(panes.fold).toBeGreaterThan(0.2);
    expect(panes.fold).toBeLessThan(1);
    const reach = panes.width / 2 + panes.wing * Math.cos(panes.fold);
    expect(panes.x - reach).toBeGreaterThan(desk.x0);
    expect(panes.x + reach).toBeLessThan(desk.x1);
    expect(panes.z + panes.wing * Math.sin(panes.fold)).toBeLessThan(desk.z1);
    // The keys are on the desk's top, on his side of the panes.
    expect(keys.y).toBeCloseTo(desk.height, 6);
    expect(keys.z0).toBeGreaterThan(panes.z);
    expect(keys.z1).toBeLessThan(desk.z1);
    expect(keys.x0).toBeGreaterThan(desk.x0);
    expect(keys.x1).toBeLessThan(desk.x1);
    // The model turns over the end of the desk nearer the lifts, clear of the panes.
    expect(model.x - model.size / 2).toBeGreaterThan(panes.x + reach);
    expect(model.x + model.size / 2).toBeLessThan(desk.x1 + 0.2);
    expect(model.y).toBeGreaterThan(desk.height);
    for (const floor of ["projects", "media", "sketches", "lab"] as const) expect(floorById(floor).console).toBeNull();
  });
});

describe("pointing at them", () => {
  const min = [0, 0, 0] as const;
  const max = [1, 2, 3] as const;

  it("meets a box where a ray enters it, and misses one it does not cross", () => {
    expect(rayBox([-2, 1, 1.5], [1, 0, 0], min, max)).toBeCloseTo(2, 9);
    expect(rayBox([0.5, 5, 1.5], [0, -1, 0], min, max)).toBeCloseTo(3, 9);
    // Parallel to a face and outside it, behind it, or pointing away.
    expect(rayBox([-2, 3, 1.5], [1, 0, 0], min, max)).toBeNull();
    expect(rayBox([-2, 1, 1.5], [-1, 0, 0], min, max)).toBeNull();
    expect(rayBox([-2, 1, 1.5], [1, 2, 0], min, max)).toBeNull();
    // From inside, the box is met at once.
    expect(rayBox([0.5, 1, 1], [0, 0, 1], min, max)).toBe(0);
    // The direction need not be a unit vector: the answer is in its lengths.
    expect(rayBox([-2, 1, 1.5], [2, 0, 0], min, max)).toBeCloseTo(1, 9);
  });

  it("finds the token a ray from the room goes to, and nothing through empty air", () => {
    const eye = [-1, office.y + 1.7, -9] as const;
    const feet = { x: -1, z: -9 };
    expect(placedSocial("office")).toHaveLength(NETWORKS.length);
    for (const placed of placedSocial("office")) {
      const centre = placed.min.map((value, axis) => (value + placed.max[axis]!) / 2);
      const towards = centre.map((value, axis) => value - eye[axis]!) as [number, number, number];
      expect(pointedAt("office", eye, towards, feet)?.thing.network, placed.thing.network).toBe(placed.thing.network);
    }
    // Up at the ceiling, at the west wall where only the floor's name is, and at the shelving.
    expect(pointedAt("office", eye, [0, 1, 0], feet)).toBeNull();
    expect(pointedAt("office", eye, [-1, 0.05, 0], feet)).toBeNull();
    expect(pointedAt("office", eye, [0, 0, -1], feet)).toBeNull();
    // On the ground there is nothing to point at.
    expect(placedSocial("ground")).toEqual([]);
    expect(pointedAt("ground", eye, [0, 0, 1], feet)).toBeNull();
  });

  it("only from near enough to be the visitor's to use", () => {
    const [first] = placedSocial("office");
    const centre = first!.min.map((value, axis) => (value + first!.max[axis]!) / 2);
    // Just out of the lift, at the far end of the room.
    const eye = [11.5, office.y + 1.7, -13] as const;
    const towards = centre.map((value, axis) => value - eye[axis]!) as [number, number, number];
    const far = { x: eye[0], z: eye[2] };
    expect(Math.hypot(first!.thing.stand.x - far.x, first!.thing.stand.z - far.z)).toBeGreaterThan(POINTING_RANGE);
    expect(pointedAt("office", eye, towards, far)).toBeNull();
    expect(pointedAt("office", eye, towards, first!.thing.stand)?.thing.network).toBe(first!.thing.network);
  });
});

describe("the tools he works with", () => {
  it("are the ones his résumé leads with, one to a plinth, each with a logo of its own", () => {
    expect(STACK.map((tool) => tool.name)).toEqual(["Python", "FastAPI", "Django", "PostgreSQL", "React", "TypeScript", "AWS", "Docker"]);
    expect(new Set(STACK.map((tool) => tool.id)).size).toBe(STACK.length);
    for (const tool of STACK) expect(isIconId(tool.id), tool.id).toBe(true);
    expect(office.trophies).toHaveLength(STACK.length);
    const laid = rawFloors.floors.find((floor) => floor.id === "office")!.trophies!;
    expect(laid.count).toBe(STACK.length);
  });

  it("stand in an alcove of the shelving: over the cabinet, between two uprights, in front of the steel", () => {
    const { shelving } = office.furniture;
    const { opening, panel } = office.alcove!;
    expect(opening.x0).toBeGreaterThan(shelving!.x0);
    expect(opening.x1).toBeLessThan(shelving!.x1);
    expect(opening.y0).toBeGreaterThan(0.6);
    expect(opening.y1).toBeLessThan(shelving!.height);
    expect(opening.z1).toBeCloseTo(ROOM.back + shelving!.depth, 6);
    // The steel is in front of the wall and behind the shelving's face; the words are on it.
    expect(panel.z).toBeGreaterThan(ROOM.back + 0.03);
    expect(panel.z).toBe(opening.z0);
    expect(opening.z1 - opening.z0).toBeGreaterThan(0.25);
    // It is what the sofas look at: it reaches from one of them to the other.
    const [west, east] = office.furniture.sofas;
    expect(opening.x0).toBeLessThan(west!.x1);
    expect(opening.x1).toBeGreaterThan(east!.x0);

    const laid = rawFloors.floors.find((floor) => floor.id === "office")!.trophies!;
    office.trophies.forEach((spot, index) => {
      const half = spot.size / 2;
      expect(spot.x - half).toBeGreaterThan(opening.x0);
      expect(spot.x + half).toBeLessThan(opening.x1);
      expect(spot.y).toBeCloseTo(opening.y0 + laid.plinth.height, 6);
      // The plinth, and the token on it (a fifth as thick as it is wide), inside the alcove.
      expect(spot.z - laid.plinth.depth / 2).toBeGreaterThan(opening.z0);
      expect(spot.z + laid.plinth.depth / 2).toBeLessThan(opening.z1);
      // Room over it for its name and for the sentence.
      expect(spot.y + spot.size).toBeLessThan(opening.y0 + (opening.y1 - opening.y0) * 0.4);
      const next = office.trophies[index + 1];
      if (next) expect(next.x - spot.x).toBeGreaterThan(spot.size + 0.2);
    });
    for (const floor of ["projects", "media", "sketches", "lab"] as const) {
      expect(floorById(floor).alcove).toBeNull();
      expect(floorById(floor).trophies).toEqual([]);
      expect(floorById(floor).icons).toEqual([]);
    }
  });
});

describe("the wall of commits", () => {
  const DAY = 86_400_000;

  it("shows a year of the account the portfolio names, day by day, as its public profile gave it", () => {
    expect(OFFICE.github).toBe(`https://github.com/${COMMITS.login}`);
    expect(COMMITS.source).toBe(`https://github.com/users/${COMMITS.login}/contributions`);
    for (const date of [COMMITS.fetched, COMMITS.from, COMMITS.to]) expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // A year, a day for every count, the days one after another.
    const days = (Date.parse(`${COMMITS.to}T00:00:00Z`) - Date.parse(`${COMMITS.from}T00:00:00Z`)) / DAY + 1;
    expect(days).toBe(COMMITS.counts.length);
    expect(COMMITS.levels).toHaveLength(COMMITS.counts.length);
    expect(days).toBeGreaterThanOrEqual(364);
    expect(days).toBeLessThanOrEqual(372);
    expect(COMMITS.to <= COMMITS.fetched).toBe(true);
    // The number written on the wall is the sum of its days, and a day is dark only if it had nothing.
    expect(COMMITS.counts.reduce((sum, count) => sum + count, 0)).toBe(COMMITS.total);
    COMMITS.counts.forEach((count, index) => {
      const level = COMMITS.levels[index]!;
      expect(Number.isInteger(count) && count >= 0, `day ${index}`).toBe(true);
      expect(level >= 0 && level <= 4, `day ${index}`).toBe(true);
      expect(count === 0, `day ${index}`).toBe(level === 0);
    });
  });

  it("lays the days out as the profile does: a column a week, Sunday at the top, the oldest week on the left", () => {
    const { cells, weeks } = commitCells(COMMITS);
    expect(cells).toHaveLength(COMMITS.counts.length);
    expect(weeks).toBeGreaterThanOrEqual(52);
    expect(weeks).toBeLessThanOrEqual(54);
    expect(cells[0]!.date).toBe(COMMITS.from);
    expect(cells.at(-1)!.date).toBe(COMMITS.to);
    expect(cells[0]!.row).toBe(new Date(`${COMMITS.from}T00:00:00Z`).getUTCDay());
    expect(cells[0]!.column).toBe(0);
    expect(cells.at(-1)!.column).toBe(weeks - 1);
    cells.forEach((cell, index) => {
      expect(cell.row).toBe(new Date(`${cell.date}T00:00:00Z`).getUTCDay());
      const before = cells[index - 1];
      if (before) expect(cell.column - before.column).toBe(cell.row === 0 ? 1 : 0);
      expect(cell.count).toBe(COMMITS.counts[index]);
    });
    // Two made-up years: one that begins on a Wednesday, and an empty one.
    const short = commitCells({ ...COMMITS, from: "2026-01-07", counts: [1, 0, 2, 0, 0], levels: [1, 0, 2, 0, 0] });
    expect(short.cells.map((cell) => [cell.column, cell.row])).toEqual([[0, 3], [0, 4], [0, 5], [0, 6], [1, 0]]);
    expect(short.weeks).toBe(2);
    expect(commitCells({ ...COMMITS, counts: [], levels: [] }).weeks).toBe(0);
  });

  it("stands on the back wall over the bench, every square on the steel, with room for what is written", () => {
    const field = office.commits!;
    const { pane, cell, pitch } = field;
    const { shelving } = office.furniture;
    const bench = office.blocks.find((block) => block.id === "bench-back")!;
    const tree = office.furniture.planters.find((pot) => pot.id === "tree-se")!;
    // Between the shelving and the tree by the lifts, centred on the bench, over the heads of whoever sits there.
    expect(pane.x0).toBeGreaterThan(shelving!.x1);
    expect(pane.x1).toBeLessThan(tree.x - tree.size / 2);
    expect((pane.x0 + pane.x1) / 2).toBeCloseTo((bench.x0 + bench.x1) / 2, 6);
    expect(pane.y0).toBeGreaterThan(bench.height + 0.8);
    expect(pane.y1).toBeLessThan(office.ceiling - 1);
    expect(pane.z).toBeGreaterThan(ROOM.back);
    expect(pane.z).toBeLessThan(ROOM.back + 0.1);
    expect(cell).toBeLessThan(pitch);
    const { cells, weeks } = commitCells(COMMITS);
    for (const day of [cells[0]!, cells.at(-1)!, { column: 0, row: 6 }, { column: weeks - 1, row: 0 }]) {
      const spot = cellSpot(field, weeks, day);
      expect(spot.x - cell / 2).toBeGreaterThan(pane.x0 + 0.1);
      expect(spot.x + cell / 2).toBeLessThan(pane.x1 - 0.1);
      // Over the first row, the heading; under the last, the months.
      expect(spot.y + cell / 2).toBeLessThan(pane.y1 - 0.3);
      expect(spot.y - cell / 2).toBeGreaterThan(pane.y0 + 0.2);
    }
    // The oldest week is on the left of whoever faces the wall (who looks along -z: their left is -x).
    expect(cellSpot(field, weeks, { column: 0, row: 0 }).x).toBeLessThan(cellSpot(field, weeks, { column: 1, row: 0 }).x);
    expect(cellSpot(field, weeks, { column: 0, row: 0 }).y).toBeGreaterThan(cellSpot(field, weeks, { column: 0, row: 1 }).y);
    for (const floor of ["projects", "media", "sketches", "lab"] as const) expect(floorById(floor).commits).toBeNull();
  });

  it("burns with more of the one colour the more a day had", () => {
    expect(COMMIT_SHADES).toHaveLength(5);
    for (let shade = 1; shade < COMMIT_SHADES.length; shade += 1) {
      expect(COMMIT_SHADES[shade]!.r).toBeGreaterThan(COMMIT_SHADES[shade - 1]!.r);
    }
    // Nothing is the steel's own dark; the most is the colour itself.
    expect(COMMIT_SHADES[0]!.r).toBeLessThan(0.05);
    expect(COMMIT_SHADES[4]!.r).toBeGreaterThan(0.9);
    expect(COMMIT_SHADES[4]!.b).toBeLessThan(0.05);
  });
});

describe("the tokens' file", () => {
  it("holds a logo for every network and every tool, each inside its square, and is not heavy", () => {
    for (const id of [...NETWORKS, ...STACK.map((tool) => tool.id)]) {
      expect(isIconId(id), id).toBe(true);
      if (!isIconId(id)) continue;
      const { x, y } = iconExtent(id);
      expect(x[0]).toBeGreaterThanOrEqual(-0.51);
      expect(x[1]).toBeLessThanOrEqual(0.51);
      expect(y[0]).toBeGreaterThanOrEqual(-0.51);
      expect(y[1]).toBeLessThanOrEqual(0.51);
      // A logo fills its square one way at least.
      expect(Math.max(x[1]! - x[0]!, y[1]! - y[0]!)).toBeGreaterThan(0.9);
    }
    expect(ICON_IDS).toHaveLength(NETWORKS.length + STACK.length);
    expect(isIconId("orkut")).toBe(false);
    const file = resolve(process.cwd(), "public", `.${TOKENS_FILE.url.split("?")[0]}`);
    expect(statSync(file).size).toBe(TOKENS_FILE.bytes);
    expect(TOKENS_FILE.bytes).toBeLessThan(320_000);
    expect(TOKENS_FILE.triangles).toBeLessThan(30_000);
  });

  it("turns over the table: slowly at rest, round to whoever points, in its owner's colour, and answers a use", async () => {
    const set = await loadTokenSet();
    const tokens = new NetworkTokens(office.icons, office.y, set, false);
    // The five tokens, and the one mesh of their beams.
    expect(tokens.root.children).toHaveLength(NETWORKS.length + 1);
    expect(tokens.root.getObjectByName("TokenBeams")).toBeDefined();
    office.icons.forEach((icon) => {
      const mesh = tokens.root.getObjectByName(`Token:${icon.network}`)!;
      expect(mesh.position.x).toBeCloseTo(icon.x, 6);
      expect(mesh.position.z).toBeCloseTo(icon.z, 6);
      expect(mesh.scale.x).toBeCloseTo(icon.size, 6);
    });
    // At rest they turn — not as one: each is a little ahead of the one to its left.
    const before = NETWORKS.map((id) => tokens.turnOf(id));
    expect(new Set(before.map((turn) => turn.toFixed(2))).size).toBe(NETWORKS.length);
    for (let frame = 0; frame < 30; frame += 1) tokens.update(1 / 60);
    NETWORKS.forEach((id, index) => expect(tokens.turnOf(id), id).not.toBeCloseTo(before[index]!, 3));
    expect(tokens.levelOf("github")).toBe(0);

    // Pointed at with nobody about, one comes round to face the room, rises and takes its owner's
    // colour — YouTube's is red; the others go on turning.
    type Seen = { position: { y: number }; scale: { x: number }; material: { color: { r: number; g: number; b: number } } };
    const seen = (id: string) => tokens.root.getObjectByName(`Token:${id}`) as unknown as Seen;
    tokens.setHot("youtube");
    const others = tokens.turnOf("github");
    for (let frame = 0; frame < 120; frame += 1) tokens.update(1 / 60);
    expect(tokens.levelOf("youtube")).toBe(1);
    expect(offFront(tokens.turnOf("youtube"))).toBeLessThan(0.01);
    expect(tokens.levelOf("github")).toBe(0);
    expect(tokens.turnOf("github")).not.toBeCloseTo(others, 3);
    const rest = office.icons.find((icon) => icon.network === "youtube")!;
    expect(seen("youtube").position.y).toBeGreaterThan(office.y + rest.y + 0.02);
    expect(seen("youtube").material.color.r).toBeGreaterThan(0.95);
    expect(seen("youtube").material.color.g).toBeLessThan(0.05);
    // With somebody standing on the window's side of the table, it turns its face to them there.
    tokens.face({ x: rest.x, z: rest.z + 2 });
    for (let frame = 0; frame < 120; frame += 1) tokens.update(1 / 60);
    expect(offFront(tokens.turnOf("youtube"))).toBeGreaterThan(Math.PI - 0.02);
    tokens.face({ x: rest.x - 2, z: rest.z });
    for (let frame = 0; frame < 120; frame += 1) tokens.update(1 / 60);
    expect(offFront(tokens.turnOf("youtube"))).toBeCloseTo(Math.PI / 2, 1);
    tokens.face(null);
    // The others' colours: green, blue, white — and for Instagram a run painted on its vertices.
    tokens.setHot("whatsapp");
    for (let frame = 0; frame < 120; frame += 1) tokens.update(1 / 60);
    expect(seen("whatsapp").material.color.g).toBeGreaterThan(seen("whatsapp").material.color.r * 3);
    expect(seen("youtube").material.color.r).toBeLessThan(seen("youtube").material.color.b * 1.3);
    tokens.setHot("linkedin");
    for (let frame = 0; frame < 120; frame += 1) tokens.update(1 / 60);
    expect(seen("linkedin").material.color.b).toBeGreaterThan(seen("linkedin").material.color.r * 3);
    tokens.setHot("instagram");
    for (let frame = 0; frame < 120; frame += 1) tokens.update(1 / 60);
    const painted = (tokens.root.getObjectByName("Token:instagram") as unknown as { geometry: { getAttribute(name: string): { array: Float32Array } } }).geometry.getAttribute("color").array;
    expect(Math.min(...painted)).toBeLessThan(0.2);
    expect(new Set(Array.from(painted, (value) => value.toFixed(1))).size).toBeGreaterThan(4);
    tokens.setHot("github");
    for (let frame = 0; frame < 120; frame += 1) tokens.update(1 / 60);
    expect(Math.min(...painted)).toBeCloseTo(1, 6);
    const github = seen("github");
    expect(github.material.color.r).toBeCloseTo(1, 3);
    expect(github.material.color.b).toBeCloseTo(1, 3);

    // Used, it swells for a moment — also one that was not lit.
    tokens.pulse("youtube");
    tokens.update(1 / 60);
    const youtube = tokens.root.getObjectByName("Token:youtube")!;
    expect(youtube.scale.x).toBeGreaterThan(rest.size * 1.05);
    for (let frame = 0; frame < 240; frame += 1) tokens.update(1 / 60);
    expect(youtube.scale.x).toBeCloseTo(rest.size, 6);

    // Let go, it is metal again and goes on turning.
    tokens.setHot(null);
    const letGo = tokens.turnOf("github");
    for (let frame = 0; frame < 240; frame += 1) tokens.update(1 / 60);
    expect(tokens.levelOf("github")).toBe(0);
    expect(tokens.turnOf("github")).not.toBeCloseTo(letGo, 2);
    expect(github.material.color.r).toBeLessThan(0.7);
    tokens.dispose();
    expect(tokens.root.children).toHaveLength(0);

    // For a visitor who asked for less motion they stand face on, and still answer.
    const still = new NetworkTokens(office.icons, office.y, set, true);
    for (let frame = 0; frame < 120; frame += 1) still.update(1 / 60);
    for (const id of NETWORKS) expect(still.turnOf(id), id).toBeCloseTo(0, 9);
    const steady = still.root.getObjectByName("Token:whatsapp")!.position.y;
    for (let frame = 0; frame < 45; frame += 1) still.update(1 / 60);
    expect(still.root.getObjectByName("Token:whatsapp")!.position.y).toBe(steady);
    still.setHot("whatsapp");
    for (let frame = 0; frame < 120; frame += 1) still.update(1 / 60);
    expect(still.levelOf("whatsapp")).toBe(1);
    still.dispose();
    set.dispose();
  });

  it("stands in the alcove as trophies do: one mesh, every logo on its plinth", async () => {
    const set = await loadTokenSet();
    const cups = new Trophies(
      office.trophies,
      office.y,
      STACK.map((tool) => tool.id),
      set,
    );
    const { opening } = office.alcove!;
    const box = cups.mesh.geometry.boundingBox!;
    // The lowest of them stands on the plinths' top, a hair over it; none reaches the sentence.
    expect(box.min.y - (office.y + office.trophies[0]!.y)).toBeGreaterThan(0);
    expect(box.min.y - (office.y + office.trophies[0]!.y)).toBeLessThan(0.006);
    expect(box.max.y).toBeLessThan(office.y + opening.y0 + (opening.y1 - opening.y0) * 0.4);
    expect(box.min.x).toBeGreaterThan(opening.x0);
    expect(box.max.x).toBeLessThan(opening.x1);
    expect(box.min.z).toBeGreaterThan(opening.z0);
    expect(box.max.z).toBeLessThan(opening.z1);
    const triangles = cups.mesh.geometry.getIndex()!.count / 3;
    expect(triangles).toBeGreaterThan(STACK.length * 100);
    expect(triangles).toBeLessThan(TOKENS_FILE.triangles);
    // A name the file has not got leaves its plinth empty, and breaks nothing.
    const fewer = new Trophies(office.trophies, office.y, ["python", "cobol"], set);
    expect(fewer.mesh.geometry.getIndex()!.count).toBeLessThan(cups.mesh.geometry.getIndex()!.count);
    fewer.dispose();
    cups.dispose();
    set.dispose();
  });
});

describe("the host of the office", () => {
  /** Decodes a packed character file the way the browser does. */
  async function load(id: CharacterModelId): Promise<CharacterModel> {
    const asset = CHARACTER_ASSETS[id];
    const bytes = readFileSync(resolve(process.cwd(), "public", `.${asset.url.split("?")[0]}`));
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "");
    return { id, asset, scene: gltf.scene, clips: gltf.animations, dispose() {} };
  }

  it("is a figure of his own, fetched with the floor and not before the building opens", () => {
    expect(HOST.name).toBe("Rick");
    expect(HOST.model).not.toBe(RECEPTIONIST.model);
    expect(CAST_MODELS).not.toContain(HOST.model);
    const asset = CHARACTER_ASSETS[HOST.model];
    expect(asset.drawCalls).toBe(1);
    expect(asset.triangles).toBeLessThan(30_000);
    expect(asset.credit).toMatch(/CC0/);
    for (const clip of ["idle", "walk", "run", ...OPTIONAL_CLIPS]) expect(asset.clips[clip], clip).toBeDefined();
  });

  it("stands behind his desk, between it and the window, where nobody walks through him", () => {
    const spot = hostSpot(office)!;
    const desk = office.blocks.find((block) => block.id === "desk")!;
    expect(spot[1]).toBe(office.y);
    expect(spot[0]).toBeGreaterThan(desk.x0);
    expect(spot[0]).toBeLessThan(desk.x1);
    expect(spot[2]).toBeGreaterThan(desk.z1);
    expect(spot[2]).toBeLessThan(ROOM.front);
    expect(blockedAt(spot[0], spot[1], spot[2])).toEqual(["office-host"]);
    const post = floorColliders().find((collider) => collider.id === "office-host")!;
    expect(post.kind).toBe("bounds");
    expect(post.halfExtents[0] * 2).toBeCloseTo(HOST_POST, 6);
    // A body can still pass between him and the glass, and between him and his chair.
    expect(blockedAt(spot[0], spot[1], ROOM.front - 0.6)).toEqual([]);
    for (const floor of ["projects", "media", "sketches", "lab"] as const) expect(hostSpot(floorById(floor))).toBeNull();
  });

  it("looks at whoever is in the room, waves once, and greets one visit once", async () => {
    const model = await load(HOST.model);
    const spot = hostSpot(office)!;
    const host = new Host(model, spot);
    let greetings = 0;
    host.listen(() => {
      greetings += 1;
    });
    const at = (x: number, z: number) => ({ x, y: office.y, z });
    const settle = (visitor: { x: number; y: number; z: number } | null, frames = 120) => {
      for (let frame = 0; frame < frames; frame += 1) host.update(1 / 60, visitor);
    };

    // Out of the lift, at the far end: too far to wave at.
    settle(at(13, -6.3));
    expect(greetings).toBe(0);
    expect(host.gesturing).toBeNull();

    // In front of the desk, a little to his left (he faces the room: -z; his left is +x... seen
    // from the room, the visitor's right): his head has turned that way.
    settle(at(spot[0] + 3, spot[2] - 4), 20);
    expect(greetings).toBe(1);
    expect(host.gesturing).toBe("greet");
    settle(at(spot[0] + 3, spot[2] - 4));
    expect(host.gesturing).toBeNull();
    expect(host.looking.yaw).not.toBe(0);
    const towardsEast = host.looking.yaw;
    settle(at(spot[0] - 3, spot[2] - 4));
    expect(Math.sign(host.looking.yaw)).toBe(-Math.sign(towardsEast));

    // To the lifts and back is the same visit; nobody about, and the next one is greeted again.
    settle(at(13, -10.8));
    settle(at(spot[0], spot[2] - 4));
    expect(greetings).toBe(1);
    settle(null, 10);
    settle(at(spot[0], spot[2] - 4));
    expect(greetings).toBe(2);
    expect(HOST_HEADING).toBeCloseTo(Math.PI, 9);
    host.dispose();
  });

  it("notices from across his room, and never twice within it", () => {
    const corner = Math.hypot(ROOM.east + 4 - office.host!.x, ROOM.back - office.host!.z);
    expect(HOSTING.forget).toBeGreaterThan(corner);
    expect(HOSTING.greet).toBeLessThan(HOSTING.attend);
    expect(HOSTING.attend).toBeLessThan(HOSTING.notice);
    const welcome = new Welcome(HOSTING);
    expect(welcome.step(HOSTING.greet + 1)).toBe(false);
    expect(welcome.step(HOSTING.greet - 1)).toBe(true);
    expect(welcome.step(corner)).toBe(false);
    expect(welcome.step(HOSTING.greet - 1)).toBe(false);
  });
});
