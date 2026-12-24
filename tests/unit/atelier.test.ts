import { describe, expect, it } from "vitest";
import { CLIPS, worksOf } from "@/data/portfolio";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { macawGeometry, matterAt, STAGE_REST } from "@/game/world/floors/atelier/Macaw";
import { ARRIVAL, ARTIST, atelierBoxes, BENCH_SPECS, benchNameAt, benchStand, BENCHES, collection, COLUMNS, INSCRIPTION, LINE, NOTEBOOK, onWall, pageTab, pencilPath, wallStand, ROOM, SCULPT, SHEET, SKYLIGHT, STANDS, SUN, TABLE, walkable } from "@/game/world/floors/atelier/plan";
import { sculptFrame } from "@/game/world/floors/atelier/SculptedMacaw";
import { atelierView, benchView } from "@/game/world/floors/atelier/views";
import { guideWays, specialistWays } from "@/game/interaction/guideWays";
import { BENCH_IDS, draftAction, PRESENTATION, titleParts, type BenchId } from "@/data/atelier";
import { ART } from "@/game/world/floors/atelier/art";
import { collectionObjects } from "@/game/world/floors/atelier/objects";
import { CHAIN, WaveRow } from "@/game/world/floors/atelier/Wave";
import { floorById } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { Vector3 } from "three";

/**
 * The sketch room as an atelier (Rick's brief of 20 Dec 2026, "O Ateliê do Impossível", and its
 * complement "A arara de papel"): the room's plan, the macaw's three matters, the wave's chain, the
 * views of what is looked into, and every sketch still within reach.
 */

const floor = floorById("sketches");
const solid = floorColliders().filter((collider) => collider.id.startsWith("sketches-") && collider.kind !== "bounds");
const blocked = (x: number, z: number) => solid.filter((collider) => overlapsBody(collider, x, floor.y, z, CHARACTER_CAPSULE.radius, CHARACTER_CAPSULE.height)).map((collider) => collider.id);

describe("the atelier's plan", () => {
  it("is the sketch room's floor, with a ceiling twice the other floors' and a skylight in it", () => {
    expect(floor.atelier).toBe(true);
    expect(floor.ceiling).toBe(ROOM.ceiling);
    expect(ROOM.ceiling).toBeGreaterThanOrEqual(8);
    expect(SKYLIGHT.x0).toBeGreaterThan(ROOM.west);
    expect(SKYLIGHT.x1).toBeLessThan(ROOM.east);
    // The sun comes from high over the back wall, through the skylight, onto the floor in the middle.
    expect(SUN.y).toBeGreaterThan(0.8);
    expect(SUN.z).toBeLessThan(0);
  });

  it("keeps its tables and benches in the room, and the stands to use its things on free floor within reach", () => {
    for (const box of atelierBoxes()) {
      expect(box.x0, box.id).toBeGreaterThan(ROOM.west);
      expect(box.x1, box.id).toBeLessThan(ROOM.east);
      expect(box.z0, box.id).toBeGreaterThan(ROOM.back);
      expect(box.z1, box.id).toBeLessThan(ROOM.front);
    }
    for (const [name, stand] of Object.entries(STANDS)) {
      expect(walkable(stand.x, stand.z), name).toBe(true);
      expect(blocked(stand.x, stand.z), name).toEqual([]);
    }
    for (const thing of interactablesAt("sketches").filter((each) => ["macaw", "wave", "sketchIndex", "draft"].includes(each.kind))) {
      expect(withinReach("sketches", thing.position[0], thing.position[2])?.id, thing.id).toBe(thing.id);
    }
  });

  it("opens the lifts on the visitor out on the floor, and draws its pencil line from them to the table round nothing", () => {
    expect(walkable(ARRIVAL.x, -6.3)).toBe(true);
    expect(walkable(ARRIVAL.x, -10.8)).toBe(true);
    expect(LINE[0]!.x).toBeGreaterThan(13);
    const end = LINE[LINE.length - 1]!;
    expect(end.x).toBeGreaterThan(TABLE.x1);
    expect(end.x - TABLE.x1).toBeLessThan(0.8);
    for (let i = 1; i < LINE.length; i += 1) {
      for (let t = 0; t <= 1; t += 0.1) {
        const x = LINE[i - 1]!.x + (LINE[i]!.x - LINE[i - 1]!.x) * t;
        const z = LINE[i - 1]!.z + (LINE[i]!.z - LINE[i - 1]!.z) * t;
        expect(walkable(x, z, 0.05), `${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(true);
      }
    }
    // The notebook the macaw rises from is on the table.
    expect(NOTEBOOK.x).toBeGreaterThan(TABLE.x0);
    expect(NOTEBOOK.x).toBeLessThan(TABLE.x1);
    expect(NOTEBOOK.z).toBeGreaterThan(TABLE.z0);
    expect(NOTEBOOK.z).toBeLessThan(TABLE.z1);
  });

  it("draws the artist's line from her to the bench she sends the visitor to, round every table, never under one", () => {
    const fromHer = { x: -9.2, z: -4.4 };
    for (const stand of [benchStand("games", 0), STANDS.wave, benchStand("archives", 1), STANDS.index]) {
      const path = pencilPath(fromHer, stand);
      expect(path[0]).toEqual(fromHer);
      expect(path[path.length - 1]).toEqual(stand);
      for (let i = 1; i < path.length; i += 1) {
        for (let t = 0; t <= 1; t += 0.05) {
          const x = path[i - 1]!.x + (path[i]!.x - path[i - 1]!.x) * t;
          const z = path[i - 1]!.z + (path[i]!.z - path[i - 1]!.z) * t;
          // Off the furniture (the ends are where people stand, nearer to it).
          if (i === path.length - 1 && t > 0.8) continue;
          expect(walkable(x, z, 0.15), `${stand.x},${stand.z} at ${x.toFixed(2)},${z.toFixed(2)}`).toBe(true);
        }
      }
    }
    // The wave is round the big table from her: the line bends.
    expect(pencilPath(fromHer, STANDS.wave).length).toBeGreaterThan(2);
  });

  it("hangs the macaw over the table, above anybody's head, in the room", () => {
    const frame = sculptFrame();
    const body = new Vector3().setFromMatrixPosition(frame);
    expect(body.y).toBeGreaterThan(2.4);
    expect(body.y).toBeLessThan(ROOM.ceiling - 2);
    // Its wings are about twelve metres across: about half the picture out of the lifts.
    const scale = new Vector3().setFromMatrixScale(frame).x;
    expect(975 * scale).toBeGreaterThan(10);
    expect(975 * scale).toBeLessThan(14);
    expect(SCULPT.x).toBeGreaterThan(TABLE.x0 - 1);
  });
});

describe("the collection's four benches (Rick's brief of 21 Dec 2026, \"Os projetos do ateliê\")", () => {
  const works = worksOf("sketches");
  const shown = collection(works);
  const drafts = interactablesAt("sketches").filter((thing) => thing.kind === "draft");

  it("shows every sketch of the catalogue: on a sheet of its bench, or in the notebook of every sketch; none twice", () => {
    const slugs = works.map((work) => work.slug);
    const onSheets = shown.sheets.map((sheet) => sheet.slug);
    expect(new Set(onSheets).size).toBe(onSheets.length);
    expect([...onSheets, ...shown.loose].sort()).toEqual([...slugs].sort());
    // Today every one has a bench, and its own object under its sheet.
    expect(shown.loose).toEqual([]);
    expect(shown.sheets.every((sheet) => sheet.own && sheet.page === 0)).toBe(true);
    // Where the brief puts them.
    const on = (bench: BenchId) => shown.sheets.filter((sheet) => sheet.bench === bench).map((sheet) => sheet.slug).sort();
    expect(on("games")).toEqual(["imperio-cafe", "panico-de-estado"]);
    expect(on("stories")).toEqual(["age-of-dragons", "one-piece", "spiderman-bnd", "vingadores-doutor-destino"]);
    expect(on("archives")).toEqual(["as-copas", "atlas-politico", "real-madrid-legacy"]);
    expect(on("showcases")).toEqual(["akatsuki", "nexus-geek"]);
    // Each opens its own notebook, numbered as the catalogue orders it.
    expect(drafts.map((thing) => thing.slug).sort()).toEqual(onSheets.sort());
    for (const thing of drafts) expect(thing.index, thing.id).toBe(works.findIndex((work) => work.slug === thing.slug));
    // The presentation names nothing the catalogue does not have.
    for (const slug of Object.keys(PRESENTATION)) expect(slugs, slug).toContain(slug);
  });

  it("gives a new sketch a place by itself: one with no bench is in the notebook of every sketch, one with a bench and no object takes a free slot, a full bench goes on to a second page (a fixture: the catalogue is untouched)", () => {
    const fixture = [...works, { slug: "rascunho-de-teste" }];
    const loose = collection(fixture);
    expect(loose.loose).toEqual(["rascunho-de-teste"]);
    expect(loose.sheets).toHaveLength(shown.sheets.length);
    const presentation = { ...PRESENTATION, "rascunho-de-teste": { bench: "showcases" as const } };
    const placed = collection(fixture, presentation);
    const mine = placed.sheets.find((sheet) => sheet.slug === "rascunho-de-teste")!;
    expect(mine).toMatchObject({ bench: "showcases", page: 0, own: false });
    expect(placed.sheets.filter((sheet) => sheet.bench === "showcases" && sheet.page === 0).map((sheet) => sheet.slot).sort()).toEqual([0, 1, 2]);
    // Three more than its slots: a second page, its slots used once each; nobody lost.
    const crowd = [...fixture, { slug: "teste-2" }, { slug: "teste-3" }, { slug: "teste-4" }];
    const crowded = collection(crowd, { ...presentation, "teste-2": { bench: "showcases" }, "teste-3": { bench: "showcases" }, "teste-4": { bench: "showcases" } });
    expect(crowded.pages.showcases).toBe(2);
    const second = crowded.sheets.filter((sheet) => sheet.bench === "showcases" && sheet.page === 1);
    expect(second.map((sheet) => sheet.slug)).toEqual(["teste-2", "teste-3", "teste-4"]);
    expect(new Set(second.map((sheet) => sheet.slot)).size).toBe(3);
    expect(crowded.sheets.map((sheet) => sheet.slug).sort()).toEqual(crowd.map((work) => work.slug).sort());
    expect(new Set(crowded.sheets.map((sheet) => sheet.slug)).size).toBe(crowded.sheets.length);
  });

  it("turns a full bench's sheets at a tab past its rail's last slot, before free floor; no bench needs one today", () => {
    expect(interactablesAt("sketches").some((thing) => thing.kind === "leaf")).toBe(false);
    for (const bench of BENCH_IDS) {
      const spec = BENCH_SPECS[bench];
      const along = pageTab(bench);
      const tab = onWall(spec.wall, along, spec.rail, SHEET.off);
      expect(tab.x, bench).toBeGreaterThan(ROOM.west);
      expect(tab.x, bench).toBeLessThan(ROOM.east);
      expect(tab.z, bench).toBeGreaterThan(ROOM.back);
      expect(tab.z, bench).toBeLessThan(ROOM.front);
      for (const slot of spec.slots) expect(Math.abs(along - slot), bench).toBeGreaterThan(SHEET.width / 2 + 0.1);
      const stand = wallStand(bench, along);
      expect(walkable(stand.x, stand.z), bench).toBe(true);
    }
  });

  it("hangs every sheet on its own wall in the room, clear of its neighbours, over its bench's objects and under the far wall's name", () => {
    for (const spec of Object.values(BENCH_SPECS)) {
      const slots = [...spec.slots].sort((a, b) => a - b);
      for (let i = 1; i < slots.length; i += 1) expect(slots[i]! - slots[i - 1]!, spec.id).toBeGreaterThan(SHEET.width + 0.12);
      // Never behind one of the long walls' steel columns.
      if (spec.wall !== "far") for (const along of spec.slots) for (const column of COLUMNS.xs) expect(Math.abs(along - column), `${spec.id} ${along}`).toBeGreaterThan(SHEET.width / 2 + 0.22);
      for (const along of spec.slots) {
        const top = onWall(spec.wall, along, spec.rail, SHEET.off);
        expect(top.x, spec.id).toBeGreaterThan(ROOM.west);
        expect(top.x, spec.id).toBeLessThan(ROOM.east);
        expect(top.z, spec.id).toBeGreaterThan(ROOM.back);
        expect(top.z, spec.id).toBeLessThan(ROOM.front);
        // Its foot over what stands on the bench under it; its top under the far wall's name.
        expect(spec.rail - SHEET.height, spec.id).toBeGreaterThan(BENCHES.concepts.height + 0.5);
        expect(spec.rail + 0.6, spec.id).toBeLessThan(INSCRIPTION.y - INSCRIPTION.height / 2);
      }
    }
    // The far wall's name stands between its two benches.
    expect(INSCRIPTION.z).toBeLessThan(BENCHES.stories.z0);
    expect(INSCRIPTION.z).toBeGreaterThan(BENCHES.archives.z1);
  });

  it("gives each sketch its own illustration, as Rick's package of 22 Dec 2026 pairs them, and keeps a drawing for when it does not come", () => {
    expect(Object.fromEntries(Object.entries(PRESENTATION).map(([slug, { art }]) => [slug, art]))).toEqual({
      "as-copas": "estadio",
      "one-piece": "navio",
      akatsuki: "caixa",
      "nexus-geek": "orbita",
      "age-of-dragons": "dragao",
      "spiderman-bnd": "nova-york",
      "real-madrid-legacy": "trofeu",
      "vingadores-doutor-destino": "mundos",
      "panico-de-estado": "cidade",
      "imperio-cafe": "cafe",
      "atlas-politico": "atlas",
    });
    // Twelve places in two pictures of three by two, none shared: the twelfth is the index's macaw.
    expect(new Set(Object.values(ART).map((place) => place.join()))).toHaveProperty("size", 12);
    for (const [sheet, column, row] of Object.values(ART)) expect(["a", "b"].includes(sheet) && column < 3 && row < 2).toBe(true);
    for (const [slug, { drawing }] of Object.entries(PRESENTATION)) expect(drawing, slug).not.toBe("print");
  });

  it("says a title in its two parts where it has two", () => {
    expect(titleParts("Spider-Man: Brand New Day")).toEqual(["Spider-Man", "Brand New Day"]);
    expect(titleParts("Real Madrid — The Eternal Club")).toEqual(["Real Madrid", "The Eternal Club"]);
    expect(titleParts("Império do Café")).toEqual(["Império do Café", null]);
  });

  it("paints each bench's name over its own rail, with no steel column in front of it", () => {
    for (const spec of Object.values(BENCH_SPECS)) {
      const name = benchNameAt(spec.id);
      expect(name, spec.id).toBeGreaterThan(Math.min(...spec.slots) - SHEET.width / 2);
      expect(name, spec.id).toBeLessThan(Math.max(...spec.slots) + SHEET.width / 2);
      if (spec.wall !== "far") for (const column of COLUMNS.xs) expect(Math.abs(name - column), spec.id).toBeGreaterThan(0.85);
    }
  });

  it("stands each piece's object on its bench, big enough to be told from where it is offered, under its sheet and clear of its neighbours", () => {
    for (const sheet of shown.sheets) {
      const spec = BENCH_SPECS[sheet.bench];
      if (spec.id === "games") continue;
      const geometry = collectionObjects((slug) => slug === sheet.slug)!;
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      const bench = BENCHES[spec.id];
      expect(min.y, sheet.slug).toBeGreaterThan(bench.height - 0.02);
      expect(max.y, sheet.slug).toBeLessThan(spec.rail - SHEET.height);
      expect(max.y - bench.height, sheet.slug).toBeGreaterThan(0.36);
      for (const side of ["x", "z"] as const) {
        expect(min[side], `${sheet.slug} ${side}`).toBeGreaterThan(bench[`${side}0`] - 0.01);
        expect(max[side], `${sheet.slug} ${side}`).toBeLessThan(bench[`${side}1`] + 0.01);
      }
      // Along the wall, within its slot's share of the bench.
      const along = spec.wall === "far" ? "z" : "x";
      const slot = spec.slots[sheet.slot]!;
      expect(Math.max(max[along] - slot, slot - min[along]), sheet.slug).toBeLessThan(0.56);
      geometry.dispose();
    }
  });

  it("is used from free floor before each sheet, offered one at a time, and takes nothing else's place", () => {
    for (const thing of drafts) {
      expect(walkable(thing.position[0], thing.position[2]), thing.id).toBe(true);
      expect(blocked(thing.position[0], thing.position[2]), thing.id).toEqual([]);
      expect(withinReach("sketches", thing.position[0], thing.position[2])?.id, thing.id).toBe(thing.id);
    }
    for (const thing of interactablesAt("sketches").filter((each) => each.kind !== "lift")) {
      expect(withinReach("sketches", thing.position[0], thing.position[2])?.id, thing.id).toBe(thing.id);
    }
    // The artist works in her corner, out of every sheet's reach.
    for (const thing of drafts) expect(Math.hypot(thing.position[0] - ARTIST.x, thing.position[2] - ARTIST.z), thing.id).toBeGreaterThan(thing.radius + 1);
  });

  it("is shown by the artist's colleague, a sketch at a time; the artist keeps her three ways, the first to the coffee farm's sheet", () => {
    const maya = guideWays("sketches");
    expect(maya.map((way) => way.id)).toEqual(["concepts", "skill", "alone"]);
    expect(maya[0]!.kind === "bench" && maya[0]!.match).toBe("draft:sketches:imperio-cafe");
    const theo = specialistWays("sketches");
    expect(theo[0]?.id).toBe("concepts");
    expect(theo.filter((way) => way.kind === "piece").map((way) => (way.kind === "piece" ? way.match : "")).sort()).toEqual(drafts.map((thing) => thing.slug!).sort());
  });

  it("opens a notebook on its bench, the camera before the sheet, from inside the room", () => {
    for (const sheet of shown.sheets) {
      const spec = BENCH_SPECS[sheet.bench];
      const middle = onWall(spec.wall, spec.slots[sheet.slot]!, spec.rail - SHEET.height / 2, SHEET.off);
      for (const aspect of [16 / 9, 390 / 844]) {
        const view = benchView(middle, aspect, floor.y);
        const [x, y, z] = view.position;
        expect(x, sheet.slug).toBeGreaterThan(ROOM.west + 1);
        expect(x, sheet.slug).toBeLessThan(ROOM.east - 0.2);
        expect(z, sheet.slug).toBeGreaterThan(ROOM.back + 1);
        expect(z, sheet.slug).toBeLessThan(ROOM.front - 1);
        expect(y - floor.y, sheet.slug).toBeGreaterThan(1.4);
      }
    }
  });

  it("offers last only what each sketch's records allow: the game online to play, the atlas online to open, the others' film", () => {
    const action = Object.fromEntries(works.map((work) => [work.slug, draftAction(work)]));
    expect(action["panico-de-estado"]).toBe("play");
    expect(action["atlas-politico"]).toBe("open");
    for (const work of works) {
      if (work.live) expect(["play", "open"], work.slug).toContain(action[work.slug]);
      // Every sketch has its own film of a minute (21 Dec 2026), and it is a film the room has.
      else expect(action[work.slug], work.slug).toBe("demo");
      expect(work.films.some((slug) => CLIPS.some((clip) => clip.slug === slug && clip.video)), work.slug).toBe(true);
      // Three frames of it, in their order, inside its length.
      const clip = CLIPS.find((each) => work.films.includes(each.slug) && each.video)!;
      expect(clip.moments, work.slug).toHaveLength(3);
      const seconds = clip.moments!.map((moment) => moment.at);
      expect([...seconds].sort((a, b) => a - b), work.slug).toEqual(seconds);
      expect(seconds[2]!, work.slug).toBeLessThan(clip.duration!);
    }
    // The atlas keeps its caveat while it is under review.
    const atlas = works.find((work) => work.slug === "atlas-politico")!;
    expect(atlas.status?.pt).toMatch(/revisão humana pendente/);
    // The question the brief gives NEXUS, and one for every other sketch, in every language, with no long dash.
    expect(PRESENTATION["nexus-geek"]!.question.pt).toBe("Como fazer a luz se curvar no navegador?");
    for (const [slug, presentation] of Object.entries(PRESENTATION)) {
      expect(BENCH_IDS, slug).toContain(presentation.bench);
      for (const locale of LOCALES) {
        expect(presentation.question[locale].trim().endsWith("?"), `${slug} ${locale}`).toBe(true);
        expect(presentation.question[locale], `${slug} ${locale}`).not.toContain("—");
      }
    }
  });
});

describe("the macaw's three matters", () => {
  it("are all legible at rest: drawing on the left wing, folded paper in the middle, feathers on the right", () => {
    const [drawing] = matterAt(0.1, STAGE_REST);
    const [, folded] = matterAt(0.48, STAGE_REST);
    const [, , feathers] = matterAt(0.9, STAGE_REST);
    expect(drawing).toBeCloseTo(1, 3);
    expect(folded).toBeCloseTo(1, 3);
    expect(feathers).toBeCloseTo(1, 3);
  });

  it("go all to the drawing at one end of the hand's stroke and all to the feathers at the other, and back", () => {
    for (const g of [0, 0.25, 0.5, 0.75, 1]) {
      expect(matterAt(g, 0)[0], `${g}`).toBeCloseTo(1, 3);
      expect(matterAt(g, 1)[2], `${g}`).toBeCloseTo(1, 3);
      const [a, b, c] = matterAt(g, 0.37);
      expect(a + b + c).toBeCloseTo(1, 6);
    }
  });

  it("draws its own bird when the model cannot be had: every corner told where it is across the bird", () => {
    const geometry = macawGeometry();
    const global = geometry.getAttribute("aGlobal");
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < global.count; i += 1) {
      min = Math.min(min, global.getX(i));
      max = Math.max(max, global.getX(i));
    }
    expect(min).toBeLessThan(0.05);
    expect(max).toBeGreaterThan(0.95);
    geometry.dispose();
  });
});

describe("the wave of wooden balls", () => {
  it("passes a push along the row, each ball a little after the one before, and stops by itself", () => {
    const row = new WaveRow(13);
    row.push(12, -2.4);
    const started: number[] = Array.from({ length: 13 }, () => -1);
    let time = 0;
    while (time < 3) {
      row.step(1 / 60);
      time += 1 / 60;
      for (let i = 0; i < 13; i += 1) if (started[i] === -1 && Math.abs(row.offsets[i]!) > 0.01) started[i] = time;
    }
    // The push reaches the far end, and later than the near one.
    expect(started[12]).toBeGreaterThanOrEqual(0);
    expect(started[6]).toBeGreaterThan(started[12]!);
    expect(started[0]).toBeGreaterThan(started[6]!);
    // Nothing goes past its thread's reach.
    for (const offset of row.offsets) expect(Math.abs(offset)).toBeLessThanOrEqual(CHAIN.reach);
    // And the energy drains away until the row is still.
    const early = row.energy;
    for (let t = 0; t < 30; t += 1 / 60) row.step(1 / 60);
    expect(row.energy).toBeLessThan(early * 0.02);
  });

  it("moves half as far and stops sooner for a visitor who asked for less motion", () => {
    const lively = new WaveRow(13);
    const calm = new WaveRow(13, true);
    lively.push(12, -2.4);
    calm.push(12, -2.4);
    let most = { lively: 0, calm: 0 };
    for (let t = 0; t < 2; t += 1 / 60) {
      lively.step(1 / 60);
      calm.step(1 / 60);
      most = { lively: Math.max(most.lively, Math.abs(lively.offsets[6]!)), calm: Math.max(most.calm, Math.abs(calm.offsets[6]!)) };
    }
    expect(most.calm).toBeLessThan(most.lively * 0.5);
    expect(calm.energy).toBeLessThan(lively.energy * 0.2);
  });

  it("follows a ball held by the hand, and lets it go with the hand's speed, no more than a quick hand's", () => {
    const row = new WaveRow(13);
    row.held = 5;
    row.target = 0.2;
    for (let t = 0; t < 1; t += 1 / 60) row.step(1 / 60);
    expect(row.offsets[5]).toBeGreaterThan(0.12);
    row.held = -1;
    row.push(5, 100);
    expect(Math.abs(row.velocities[5]!)).toBeLessThanOrEqual(3);
  });
});

describe("what is looked into", () => {
  it("is seen from inside the room, never from inside a table or a wall", () => {
    for (const thing of ["macaw", "book", "wave", "city"] as const) {
      for (const aspect of [16 / 9, 390 / 844]) {
        const view = atelierView(thing, aspect, floor.y, { x: 0, y: 0 });
        const [x, y, z] = view.position;
        expect(x, thing).toBeGreaterThan(ROOM.west + 0.2);
        expect(x, thing).toBeLessThan(ROOM.east - 0.2);
        expect(z, thing).toBeGreaterThan(ROOM.back + 0.2);
        expect(z, thing).toBeLessThan(ROOM.front - 0.1);
        expect(y - floor.y, thing).toBeLessThan(ROOM.ceiling - 0.5);
        for (const box of atelierBoxes()) {
          const inside = x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1 && y - floor.y < box.height;
          expect(inside, `${thing} in ${box.id}`).toBe(false);
        }
      }
    }
  });

  it("keeps every sketch within reach: each is in the notebook, in one of its two tabs", () => {
    const works = worksOf("sketches");
    const concepts = works.filter((work) => work.unofficial);
    const own = works.filter((work) => !work.unofficial);
    expect(concepts.length + own.length).toBe(works.length);
    expect(works.map((work) => work.slug)).toContain("imperio-cafe");
    expect(works.map((work) => work.slug)).toContain("panico-de-estado");
  });

  it("says everything new in every language, and credits the macaw's model as its licence asks", () => {
    for (const locale of LOCALES) {
      const { atelier, interact } = DICTIONARIES[locale];
      for (const kind of ["macaw", "book", "wave", "city", "sketchIndex", "draft", "leaf"] as const) expect(interact.prompts[kind], `${locale} ${kind}`).toBeTruthy();
      for (const bench of BENCH_IDS) expect(atelier.benches[bench], `${locale} ${bench}`).toBeTruthy();
      expect(atelier.every("11")).toContain("11");
      for (const words of [atelier.draft.reveal, atelier.draft.vellum, atelier.draft.toRoom, atelier.draft.toIndex, ...Object.values(atelier.draft.actions)]) expect(words.trim().length, locale).toBeGreaterThan(2);
      expect(atelier.macaw.stages).toHaveLength(3);
      expect(atelier.artist.ways.concepts && atelier.artist.ways.skill && atelier.artist.ways.alone).toBeTruthy();
      expect(atelier.macaw.credit.adapted.length).toBeGreaterThan(20);
      // No long dash in the room's copy (Rick's rule).
      expect(JSON.stringify(atelier)).not.toContain("—");
    }
    expect(DICTIONARIES.pt.atelier.artist.says).toBe("Aqui dentro, até as ideias que deram errado ganharam vida. Cuidado com o que você toca.");
  });
});
