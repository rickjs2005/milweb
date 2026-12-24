import { existsSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { worksOf } from "@/data/portfolio";
import { COLLECTIONS, natureOf, NO_FILTER, ROUTES, routeWorks, searchWorks, STAGE, stageOf, wayInto } from "@/data/stage";
import { BOARD, SIMS } from "@/data/stage-words";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { ShowConduct } from "@/game/world/floors/projects/conduct";
import { LAYERS } from "@/game/world/floors/projects/layers";
import { cellPart, frameAt, lay } from "@/game/world/floors/projects/panel";
import { BOARDS, orderLine } from "@/game/world/floors/projects/props/boards";
import { awayAt, phaseAt, placeAt, WATCH_PARTS, WORKS_FLOORS } from "@/game/world/floors/projects/props/objects";
import { atStage, benchView, inBenchPicture, inStagePicture, SHEET, stageView, STAGE_STAND } from "@/game/world/floors/projects/views";
import { floorById } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { playerLink } from "@/game/player/link";
import { useCrew } from "@/store/crew";
import { useInteraction } from "@/store/interaction";
import { nextOnRoute, simOf, useShow } from "@/store/show";
import { useWorld } from "@/store/world";

/**
 * The Projects floor as an exhibition (22 Dec 2026, Rick's brief "Andar 01, Projetos v2"): one work at a time on
 * the stage, each with something of its own to try; Caio's bench; an archive that is found by what is written.
 */
const works = worksOf("projects");
const floor = floorById("projects");
const show = floor.show!;
const published = (url: string) => existsSync(path.join(process.cwd(), "public", url));

describe("what each work does on the stage", () => {
  it("is said once for each of the floor's works, and for nothing else", () => {
    expect(STAGE.map((item) => item.slug).sort()).toEqual(works.map((work) => work.slug).sort());
    expect(new Set(STAGE.map((item) => item.slug)).size).toBe(STAGE.length);
  });

  it("has its pictures in the house: none is asked of another address", () => {
    for (const item of STAGE) {
      for (const step of item.steps) if (step.image) expect(published(step.image), `${item.slug} ${step.id}`).toBe(true);
      if (item.sheet) {
        expect(published(item.sheet.src), item.slug).toBe(true);
        expect(item.sheet.frames, item.slug).toBeLessThanOrEqual(item.sheet.columns * item.sheet.rows);
      }
      for (const device of ["desktop", "tablet", "phone"]) expect(published(`/portfolio/devices/${item.slug}-${device}.webp`), `${item.slug} ${device}`).toBe(true);
    }
    for (const [slug, { layers }] of Object.entries(LAYERS)) for (const layer of layers) expect(layer.image.startsWith("#") || published(layer.image), slug).toBe(true);
  });

  it("speaks in the three languages, in a line or two, without a dash and without a claim nobody can check", () => {
    const claims = /convers[ãa]o|conversion|fatur|revenue|segur[oa]|secure|mais r[áa]pid|faster|garant/i;
    for (const item of STAGE)
      for (const locale of LOCALES)
        for (const text of [item.context[locale], item.next.why[locale], ...item.steps.map((step) => step.label[locale])]) {
          expect(text.trim().length, item.slug).toBeGreaterThan(1);
          expect(text.length, `${item.slug}: ${text}`).toBeLessThan(150);
          expect(text, item.slug).not.toMatch(/[—–]/);
          expect(text, item.slug).not.toMatch(claims);
        }
    for (const sim of Object.values(SIMS)) for (const words of [sim.act, sim.undo, sim.before, sim.after]) for (const locale of LOCALES) expect(words[locale]).not.toMatch(/[—–]/);
  });

  it("leads each work to another, never to itself and never to one that is not there", () => {
    for (const item of STAGE) {
      expect(item.next.slug, item.slug).not.toBe(item.slug);
      expect(stageOf(item.next.slug), item.slug).not.toBeNull();
    }
    for (const { id } of ROUTES) expect(routeWorks(id), id).toHaveLength(3);
  });

  it("has a board for each simulation, drawn from words of its own: nobody's data", () => {
    const drawn = STAGE.filter((item) => item.control === "sim" || item.prop === "skin");
    for (const item of drawn) {
      expect(BOARDS[item.slug], item.slug).toBeDefined();
      expect(SIMS[item.slug], item.slug).toBeDefined();
      expect(item.example, item.slug).toBe(true);
    }
    const said = JSON.stringify([BOARD, SIMS]);
    for (const work of works) if (typeof work.client === "string") expect(said).not.toContain(work.client);
    expect(said).not.toMatch(/https?:|@|\+?\d{2}\s?\d{4,}/);
    expect(orderLine({ view: 1, count: 3, moved: false }, "pt")).toBe("3 x Iogurte natural, 1 L");
  });

  it("opens only an address the catalogue has: Said's demo is private, and stays so", () => {
    for (const work of works) {
      const way = wayInto(work);
      expect(way === "site" || way === "demo", work.slug).toBe(work.live !== null && work.live !== undefined && work.live !== "");
    }
    const said = works.find((work) => work.slug === "said-zanzibar")!;
    expect(said.live).toBeFalsy();
    expect(wayInto(said)).toBe("summary");
    expect(JSON.stringify(stageOf("said-zanzibar"))).not.toMatch(/https?:|vercel/);
    expect(JSON.stringify(said)).not.toMatch(/vercel\.app/);
  });
});

describe("the archive", () => {
  it("finds a work by its name without its accents, by its client, by a theme and by what it is made with", () => {
    const found = (text: string) => searchWorks({ ...NO_FILTER, text }).map((work) => work.slug);
    expect(found("aurea")).toEqual(["loja-joias"]);
    expect(found("AURÉA")).toEqual(["loja-joias"]);
    expect(found("iphone").sort()).toEqual(["loja-de-iphone", "loja-iphone"]);
    expect(found("kavita").sort()).toEqual(["kavita-drones", "kavita-institucional"]);
    expect(found("aurex").sort()).toEqual(["aurex-motors", "aurex-timepieces"]);
    expect(found("webgl")).toContain("lumen-architecture");
    expect(found("turismo zanzibar")).toContain("mabrouk-zanzibar");
    expect(found("nada disso existe")).toEqual([]);
    expect(found("  ")).toHaveLength(works.length);
  });

  it("asks theme and nature apart, and every work has one of each", () => {
    let all = 0;
    for (const collection of COLLECTIONS) {
      const inside = searchWorks({ ...NO_FILTER, collection });
      expect(inside.length, collection).toBeGreaterThan(0);
      all += inside.length;
      for (const work of inside) expect(searchWorks({ text: "", collection, nature: natureOf(work) }).map((each) => each.slug)).toContain(work.slug);
    }
    expect(all).toBe(works.length);
    for (const work of works.filter((each) => each.client)) expect(natureOf(work), work.slug).toBe("client");
    // A tool in use, a product being made and a study are three things, and are said as three.
    const nature = (slug: string) => natureOf(works.find((work) => work.slug === slug)!);
    expect(["millead", "inkvision", "ecommerce-do-agro", "debby-tour", "said-zanzibar", "terral"].map(nature)).toEqual(["internal", "development", "study", "proposal", "presale", "own"]);
  });
});

describe("the stage in the room", () => {
  const mine = floorColliders().filter((collider) => collider.id.startsWith("projects-"));
  const hits = (x: number, z: number) => mine.some((collider) => overlapsBody(collider, x, floor.y, z, CHARACTER_CAPSULE.radius, CHARACTER_CAPSULE.height));

  it("is opened from before it, and leaves room to go round both of its ends", () => {
    expect(withinReach("projects", show.stand.x, show.stand.z)?.kind).toBe("stage");
    expect(withinReach("projects", show.bench.stand.x, show.bench.stand.z)?.kind).toBe("inspect");
    expect(withinReach("projects", show.board.stand.x, show.board.stand.z)?.kind).toBe("projects");
    for (const [x, z] of [[show.stand.x, show.stand.z], [STAGE_STAND.x, STAGE_STAND.z], [show.bench.stand.x, show.bench.stand.z], [show.board.stand.x, show.board.stand.z]]) expect(hits(x!, z!), `${x}, ${z}`).toBe(false);
    // Two bodies side by side, at either end, all along the stage's depth.
    const [wall] = floor.blocks.filter((block) => block.id === "stage-wall");
    const wide = 4 * CHARACTER_CAPSULE.radius;
    for (const x of [wall!.x0, (wall!.x0 + show.plinth.x1) / 2, show.plinth.x1])
      for (let step = 0; step <= 1; step += 0.25) {
        expect(hits(x, Math.max(wall!.z1, show.plinth.z1) + CHARACTER_CAPSULE.radius + 0.02 + step * (wide - 2 * CHARACTER_CAPSULE.radius)), `front ${x}`).toBe(false);
        expect(hits(x, Math.min(wall!.z0, show.plinth.z0) - CHARACTER_CAPSULE.radius - 0.02 - step * (wide - 2 * CHARACTER_CAPSULE.radius)), `back ${x}`).toBe(false);
      }
  });

  it("is seen whole beside its sheet, at every shape of screen, with the character at the picture's left", () => {
    for (const [width, height] of [[1440, 900], [1920, 1080], [1366, 768], [1280, 720], [390, 844]] as const) {
      const aspect = width / height;
      const view = stageView(aspect);
      const depth = view.position[0] - show.panel.x;
      const half = Math.tan((view.fov * Math.PI) / 360) * depth * aspect;
      // Across the picture, -1 at its left edge and 1 at its right: whoever looks west has the smaller z at their right.
      const across = (z: number) => (view.position[2] - z) / half;
      const [left, right] = [across(show.panel.z + show.panel.width / 2), across(show.panel.z - show.panel.width / 2)];
      expect(left, `${width} left`).toBeGreaterThan(-1);
      expect(right, `${width} right`).toBeLessThan(aspect < 1 ? 1 : 1 - 2 * SHEET.wide + 0.06);
      if (aspect > 1) {
        const at = Math.tan((view.fov * Math.PI) / 360) * (view.position[0] - STAGE_STAND.x) * aspect;
        const stand = (view.position[2] - STAGE_STAND.z) / at;
        expect(stand, `${width} character`).toBeGreaterThan(-1);
        expect(stand, `${width} character`).toBeLessThan(-1 / 3);
      }
    }
    // Always the same place for the same screen: another work moves nothing.
    expect(stageView(16 / 9)).toEqual(stageView(16 / 9));
    expect(benchView(16 / 9).position[2]).toBeGreaterThan(show.bench.z1 + 2);
  });

  it("keeps its people out of its pictures, and each at their own place", () => {
    const { x, z } = floor.guide!;
    expect(inStagePicture(x, z)).toBe(false);
    expect(inStagePicture(show.stand.x + 1, show.stand.z)).toBe(true);
    expect(inBenchPicture(show.bench.keeper.x, show.bench.keeper.z)).toBe(false);
    expect(atStage(show.stand.x, show.stand.z)).toBe(true);
    expect(atStage(show.bench.stand.x, show.bench.stand.z)).toBe(false);
  });
});

describe("one control from an end to the other", () => {
  it("is on a frame of the film for every place of it, and on the same one either way", () => {
    expect([0, 0.5, 1].map((at) => frameAt(at, 16))).toEqual([0, 8, 15]);
    expect(frameAt(-3, 16)).toBe(0);
    expect(frameAt(9, 16)).toBe(15);
    const last = cellPart(4, 4, 15);
    expect(last.u + last.w).toBeLessThanOrEqual(1);
    expect(last.v).toBeGreaterThanOrEqual(0);
  });

  it("never pulls a picture out of its own shape", () => {
    for (const shape of [0.46, 0.75, 1, 1.6, 1.78, 2.5])
      for (const whole of [true, false]) {
        const { x, y } = lay(shape, 16 / 9, whole);
        // The panel's width holds `x` of the picture's, its height `y` of it: what is drawn is as wide over tall as the picture is.
        expect(((16 / 9) * y) / x, `${shape} ${whole}`).toBeCloseTo(shape, 6);
      }
  });

  it("opens the watch part by part and closes it on the very same place", () => {
    for (const [name, part] of Object.entries(WATCH_PARTS)) {
      expect(placeAt(part, 0).at, name).toEqual([...part.home]);
      expect(placeAt(part, 0).turn.map((v) => v + 0), name).toEqual([0, 0, 0]);
      placeAt(part, 0.7);
      expect(placeAt(part, 0).at, name).toEqual([...part.home]);
      expect(awayAt(part, 1), name).toBeCloseTo(1, 6);
      let before = 0;
      for (let open = 0; open <= 1; open += 0.05) {
        const now = awayAt(part, open);
        expect(now, name).toBeGreaterThanOrEqual(before);
        before = now;
      }
    }
    // The glass goes first, the movement last.
    expect(awayAt(WATCH_PARTS.crystal, 0.3)).toBeGreaterThan(0.9);
    expect(awayAt(WATCH_PARTS.tourbillon, 0.3)).toBe(0);
  });

  it("raises the building in its order: what holds, what closes, what is seen", () => {
    expect(phaseAt(0, 0)).toBe(0);
    expect(phaseAt(1, 2)).toBe(1);
    for (const at of [0.2, 0.5, 0.8]) {
      expect(phaseAt(at, 0)).toBeGreaterThanOrEqual(phaseAt(at, 1));
      expect(phaseAt(at, 1)).toBeGreaterThanOrEqual(phaseAt(at, 2));
    }
    expect(WORKS_FLOORS).toBeGreaterThan(4);
  });
});

describe("what the visitor does", () => {
  beforeEach(() => {
    useInteraction.getState().reset();
    useCrew.setState({ quiet: false });
    useWorld.setState({ place: "projects" });
    playerLink.position.set(show.stand.x, floor.y, show.stand.z);
    useShow.getState().leave();
    useShow.setState({ slug: "terral", version: 0, met: false, cue: null });
  });
  const panel = () => useInteraction.getState().panel;

  it("starts on Terral, and one work follows another as they stand; from across the room they are brought to it", () => {
    useShow.getState().open("terral");
    expect(panel()).toMatchObject({ kind: "exhibit", slug: "terral" });
    useShow.getState().open("atelier-vertex");
    expect(useShow.getState()).toMatchObject({ slug: "atelier-vertex", version: 1, step: -1, progress: 0 });
    useInteraction.getState().close();
    playerLink.position.set(12, floor.y, -13);
    useShow.getState().open("ecoa");
    expect(panel()).toBeNull();
    expect(useInteraction.getState().visit).toMatchObject({ place: "projects", match: "ecoa" });
    expect(useShow.getState().slug).toBe("atelier-vertex");
  });

  it("goes to any place of a work at once, in any order, and back to how it was", () => {
    const { go, drag, reset } = useShow.getState();
    useShow.getState().open("terral");
    for (const step of [4, 0, 3, 1]) {
      go(step);
      expect(useShow.getState().step).toBe(step);
    }
    go(99);
    expect(useShow.getState().step).toBe(4);
    useShow.getState().open("ace-diving-miami");
    drag(0.66);
    expect(useShow.getState()).toMatchObject({ progress: 0.66, step: 2 });
    drag(7);
    expect(useShow.getState().progress).toBe(1);
    drag(Number.NaN);
    expect(useShow.getState().progress).toBe(1);
    reset();
    expect(useShow.getState()).toMatchObject({ progress: 0, step: -1 });
  });

  it("gives the stage back after the bench and the sheet, one step at a time, and then the room", () => {
    useShow.getState().open("kavita-drones");
    useShow.getState().go(1);
    useShow.getState().toBench();
    expect(panel()?.kind).toBe("inspect");
    useInteraction.getState().close();
    expect(panel()).toMatchObject({ kind: "exhibit", slug: "kavita-drones" });
    expect(useShow.getState().step).toBe(1);
    useShow.getState().toDossier();
    useShow.getState().turnTo("kavita-institucional");
    expect(panel()).toMatchObject({ kind: "dossier", slug: "kavita-institucional" });
    useInteraction.getState().close();
    expect(panel()).toMatchObject({ kind: "exhibit", slug: "kavita-institucional" });
    useInteraction.getState().close();
    expect(panel()).toBeNull();
  });

  it("walks a route stop by stop, leaves it whenever they like, and what they choose by hand wins", () => {
    useShow.getState().startRoute("objects");
    expect(useShow.getState()).toMatchObject({ route: "objects", slug: "aurex-timepieces" });
    expect(nextOnRoute("objects", "aurex-timepieces")).toBe("aurex-motors");
    useShow.getState().onRoute();
    useShow.getState().onRoute();
    expect(useShow.getState().slug).toBe("lumen-architecture");
    useShow.getState().onRoute();
    expect(useShow.getState().route).toBeNull();
    useShow.getState().startRoute("systems");
    useShow.getState().open("rockverse");
    expect(useShow.getState()).toMatchObject({ route: null, slug: "rockverse" });
  });

  it("changes an example and takes it back, and nothing of it is anywhere else", () => {
    useShow.getState().open("loja-iphone");
    expect(useShow.getState().sim).toEqual(simOf("loja-iphone"));
    useShow.getState().simulate({ moved: true });
    expect(useShow.getState().sim.moved).toBe(true);
    useShow.getState().simulate({ moved: false });
    expect(useShow.getState().sim).toEqual(simOf("loja-iphone"));
  });

  it("is asked once by Sofia, and not at all if they would rather be alone or are already at something", () => {
    const tick = (conduct: ShowConduct, seconds: number, panelKind: "exhibit" | null = null) => {
      for (let t = 0; t < seconds; t += 1 / 30) conduct.tick(1 / 30, { at: { x: 11, z: -6.3 }, speed: 0, panel: panelKind, inSight: true, ready: true }, null);
    };
    const conduct = new ShowConduct();
    tick(conduct, 1);
    expect(useShow.getState().cue).toBeNull();
    tick(conduct, 1);
    expect(useShow.getState().cue).toMatchObject({ id: "welcome", who: "sofia" });
    // It has its time and is gone, and is not said again.
    tick(conduct, 20);
    expect(useShow.getState().cue).toBeNull();
    tick(conduct, 20);
    expect(useShow.getState().cue).toBeNull();

    useShow.setState({ met: false });
    useCrew.setState({ quiet: true });
    tick(new ShowConduct(), 5);
    expect(useShow.getState().cue).toBeNull();

    useCrew.setState({ quiet: false });
    useShow.getState().open("terral");
    tick(new ShowConduct(), 5, "exhibit");
    expect(useShow.getState().cue).toBeNull();
  });

  it("finds nothing late on the floor once they have left it", () => {
    useShow.getState().open("milweb");
    useShow.getState().toBench();
    // As the director does (WorldDirector): the exhibition first, or closing the bench would give the stage back.
    useShow.getState().leave();
    useInteraction.getState().reset();
    expect(useShow.getState()).toMatchObject({ trail: [], route: null, cue: null, step: -1 });
    expect(panel()).toBeNull();
  });
});

describe("the words of the exhibition", () => {
  it("name every theme, nature and device in the three languages, with no dash", () => {
    for (const locale of LOCALES) {
      const words = DICTIONARIES[locale].stage;
      for (const collection of COLLECTIONS) expect(words.collections[collection].length).toBeGreaterThan(2);
      expect(JSON.stringify(words)).not.toMatch(/[—–]/);
      expect(words.parts).toHaveLength(5);
    }
    expect(interactablesAt("projects").filter((item) => ["stage", "inspect", "projects"].includes(item.kind)).map((item) => item.id).sort()).toEqual(["archive:projects", "bench:projects", "sight:projects", "stage:projects"]);
  });
});
