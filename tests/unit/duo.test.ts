import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DUET, inDuet, pictureOf, sideAt, VERSIONS } from "@/data/duet";
import { worksOf } from "@/data/portfolio";
import { SCRIPTS } from "@/data/scripts";
import { NO_FILTER, STAGE, stageOf } from "@/data/stage";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { playerLink } from "@/game/player/link";
import { Crew, forgetGreetings, navigationOf } from "@/game/staff/crew";
import { ShowConduct } from "@/game/world/floors/projects/conduct";
import { HUB, lengthOf, WAYS } from "@/game/world/floors/projects/FloorLine";
import { onPanel } from "@/game/world/floors/projects/outline";
import { markOf, placesOnTrip, TRIP } from "@/game/world/floors/projects/props/boards";
import { admit, LONGEST, optionsOf, SILENCE, spoken } from "@/game/world/floors/projects/reply";
import { hasHappened, TRIES } from "@/game/world/floors/projects/tries";
import { duetView, inDuetPicture, inStagePicture, PLACES, SHEET, SHOW_ARRIVAL } from "@/game/world/floors/projects/views";
import { HQ } from "@/game/world/layout";
import { floorById } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { useCrew } from "@/store/crew";
import { useInteraction } from "@/store/interaction";
import { cannotCompare, REST, simOf, useShow, type Turn } from "@/store/show";
import { useWorld } from "@/store/world";

/**
 * Sofia, Caio and the visitor (23 Dec 2026, Rick's brief "Projetos 03"): one voice at a time, a colleague who comes
 * only when asked, a remark made only after what it speaks of has happened, and a floor that is left in silence by
 * whoever wants it so. All of it without a renderer and without a model of language: the floor has none.
 */
const works = worksOf("projects");
const floor = floorById("projects");
const show = floor.show!;
const state = () => useShow.getState();
const turn = () => state().turn;
const panel = () => useInteraction.getState().panel;
const wait = (ms = REST + 20) => vi.advanceTimersByTime(ms);

beforeEach(() => {
  vi.useFakeTimers();
  useInteraction.getState().reset();
  useCrew.setState({ quiet: false });
  useWorld.setState({ place: "projects" });
  playerLink.position.set(show.stand.x, floor.y, show.stand.z);
  state().leave();
  useShow.setState({ slug: "terral", before: null, version: 0, met: false, begun: false, duet: { at: 0.5, device: "desktop", refused: false, seen: [], lost: [] }, archive: { filter: NO_FILTER, scroll: 0 } });
});

describe("the 27 scripts", () => {
  it("are one for each work, each with its own condition, in three languages, short enough to be said and with nothing nobody can check", () => {
    expect(Object.keys(SCRIPTS).sort()).toEqual(works.map((work) => work.slug).sort());
    expect(Object.keys(TRIES).sort()).toEqual(Object.keys(SCRIPTS).sort());
    const claims = /convers[ãa]o|conversion|fatur|revenue|segur[oa]\b|secure|mais r[áa]pid|faster|garant|R\$|https?:|vercel/i;
    for (const [slug, script] of Object.entries(SCRIPTS))
      for (const locale of LOCALES)
        for (const text of [script.opens, script.tries, script.shows, script.phone].map((line) => line[locale])) {
          expect(text.length, slug).toBeGreaterThan(10);
          expect(text.length, `${slug}: ${text}`).toBeLessThanOrEqual(LONGEST);
          expect(text, slug).not.toMatch(/[—–]/);
          expect(text, slug).not.toMatch(claims);
        }
  });

  it("remark on nothing before it is touched, and each can be made to happen", () => {
    const rest = (slug: string) => ({ slug, step: -1, progress: 0, sim: simOf(slug), plan: false, part: null, compared: false });
    for (const { slug } of STAGE) expect(hasHappened(rest(slug), new Set()), slug).toBe(false);
    const at = (slug: string, id: string) => stageOf(slug)!.steps.findIndex((step) => step.id === id);
    const done: Record<string, [Partial<ReturnType<typeof rest>>, string[]?]> = {
      terral: [{ step: at("terral", "terreiro") }, ["step:tambor"]],
      "kavita-drones": [{ step: at("kavita-drones", "resumo"), sim: { view: 1, count: 0, moved: true } }],
      "mabrouk-zanzibar": [{ step: 1, sim: { view: 0, count: markOf("stone-town"), moved: true } }],
      "debby-tour": [{ step: 1, progress: 1 }],
      "ace-diving-miami": [{ step: 1, progress: 0.33 }],
      "legends-of-hollywood-tours": [{ step: 0, sim: { view: 0, count: 0, moved: true } }],
      "serengeti-wildlife-safaris": [{ step: at("serengeti-wildlife-safaris", "pico") }],
      "samira-store": [{ progress: 0.6, step: 1 }],
      rjjstore: [{ step: 1, progress: 1 }],
      "rjs-laticinios": [{ sim: { view: 0, count: 2, moved: false } }],
      "loja-joias": [{ step: at("loja-joias", "escala") }],
      millead: [{ sim: { view: 0, count: 0, moved: true } }],
      inkvision: [{ step: 1, progress: 1 }],
      "ecommerce-do-agro": [{ sim: { view: 2, count: 0, moved: false } }],
      ecoa: [{ sim: { view: 2, count: 0, moved: false } }],
      "alva-odontologia": [{ step: 6, progress: 1 }],
      "atelier-vertex": [{ step: 0, progress: 0, plan: true }],
      "lumen-architecture": [{ step: 1 }],
      "logistics-demo": [{ step: 1, progress: 0.45 }],
      "aurex-timepieces": [{ step: 0, progress: 0 }, ["part"]],
      "aurex-motors": [{ step: 1, compared: true }],
      rockverse: [{ step: 1, progress: 0.33 }],
      milweb: [{ step: 1, progress: 0.5 }],
      "kavita-institucional": [{}, ["duet:product", "duet:company"]],
      "said-zanzibar": [{}, ["dossier"]],
      "loja-de-iphone": [{ progress: 0.45, step: 1 }, ["far"]],
      "loja-iphone": [{ sim: { view: 0, count: 1, moved: true } }],
    };
    for (const { slug } of STAGE) expect(hasHappened({ ...rest(slug), ...done[slug]![0] }, new Set(done[slug]![1] ?? [])), slug).toBe(true);
  });
});

describe("what goes through the gate", () => {
  const now: Turn = { id: 7, phase: "guide", voice: "sofia", line: "ask", about: "terral", passage: null };
  const asked = { turn: 7, voice: "sofia", options: ["product", "company"], passage: null } as const;
  const good = { fala: "Dois sites para a mesma empresa.", gesto: "indicar_obra", opcoes: ["product"], passagem: null };

  it("is a line, a known gesture and choices that are on offer; as an object or as its text", () => {
    expect(admit(good, asked, now)).toEqual(good);
    expect(admit(JSON.stringify(good), asked, now)).toEqual(good);
    expect(admit({ fala: "", gesto: "neutro", opcoes: [], passagem: null }, asked, now)).toEqual(SILENCE);
  });

  it("is refused when it is broken, late, somebody else's, or says more than it was asked", () => {
    const no = (raw: unknown, about = asked as Parameters<typeof admit>[1], when: Pick<Turn, "id" | "voice"> = now) => expect(admit(raw, about, when), JSON.stringify(raw)).toBeNull();
    no("{ fala: ");
    no(null);
    no([good]);
    no({ ...good, abrir: "https://x" });
    no({ ...good, fala: "Veja em https://said-demo.vercel.app" });
    no({ ...good, fala: "<b>oi</b>" });
    no({ ...good, fala: "a".repeat(LONGEST + 1) });
    no({ ...good, gesto: "dançar" });
    no({ ...good, opcoes: ["said-private"] });
    no({ ...good, opcoes: ["product", "product"] });
    no({ ...good, passagem: "caio" });
    no(good, asked, { id: 8, voice: "sofia" });
    no(good, asked, { id: 7, voice: "caio" });
    expect(admit({ ...good, opcoes: [], passagem: "caio" }, { ...asked, passage: "caio" }, now)?.passagem).toBe("caio");
  });

  it("lets every line of the floor through, in the three languages, with at most three answers", () => {
    const lines = ["opens", "tries", "shows", "phone", "chosen", "both", "coming", "again", "screens", "layers", "noticed", "ask", "offer", "test"] as const;
    for (const locale of LOCALES)
      for (const { slug } of STAGE)
        for (const line of lines)
          for (const voice of ["sofia", "caio"] as const) {
            const said: Turn = { id: 1, phase: "demo", voice, line, about: slug, passage: null };
            const options = optionsOf(said, state().duet, line === "ask" || line === "offer");
            expect(options.length).toBeLessThanOrEqual(3);
            expect(spoken(said, options, locale, DICTIONARIES[locale].stage.lines).fala.length, `${slug} ${line} ${locale}`).toBeGreaterThan(5);
          }
  });
});

describe("Sofia, then Caio, on the stage", () => {
  it("she opens; he comes when asked, with no second question, and has the word only once he is there", () => {
    state().open("terral");
    expect(turn()).toMatchObject({ voice: "sofia", line: "opens", phase: "guide" });
    state().callCaio();
    expect(turn()).toMatchObject({ voice: "caio", line: "coming", passage: "caio", about: "terral" });
    state().arrive(turn().id);
    expect(turn()).toMatchObject({ voice: "caio", line: "tries", passage: null });
  });

  it("he remarks once what he asked for has come to rest, and only once", () => {
    state().open("terral");
    state().callCaio();
    state().arrive(turn().id);
    state().go(1);
    wait();
    expect(turn().line).toBe("tries");
    state().go(2);
    state().go(1);
    // Not while it is still moving; and passing through the drum too fast to see it is not having seen it.
    expect(turn().line).toBe("tries");
    wait();
    expect(turn().line).toBe("tries");
    state().go(2);
    wait();
    state().go(1);
    wait();
    expect(turn().line).toBe("shows");
    state().go(2);
    wait();
    state().go(1);
    wait();
    expect(turn().line).toBe("shows");
    state().reset();
    expect(turn().line).toBe("again");
  });

  it("ten quick drags are one place come to rest: nothing is said while a hand is on it, and one thing after", () => {
    state().open("ace-diving-miami");
    state().callCaio();
    state().arrive(turn().id);
    const said: (string | null)[] = [];
    const stop = useShow.subscribe((now, before) => { if (now.turn.line !== before.turn.line) said.push(now.turn.line); });
    state().grab(true);
    for (let pull = 0; pull < 10; pull += 1) {
      state().drag(pull % 2 ? 0.1 : 0.7);
      wait(900);
    }
    expect(said).toEqual([]);
    state().grab(false);
    wait();
    stop();
    expect(said).toEqual([]);
    state().drag(0.7);
    wait();
    expect(turn().line).toBe("shows");
  });

  it("asked and then another work chosen, his answer is nobody's: late, it changes nothing", () => {
    state().open("terral");
    state().callCaio();
    const old = turn().id;
    state().open("rockverse");
    expect(turn()).toMatchObject({ voice: "sofia", about: "rockverse", line: "opens" });
    state().arrive(old);
    expect(turn()).toMatchObject({ voice: "sofia", about: "rockverse", line: "opens" });
    // And out of the floor with him on his way.
    state().callCaio();
    const last = turn().id;
    state().leave();
    useInteraction.getState().reset();
    state().arrive(last);
    wait(5000);
    expect(turn()).toMatchObject({ voice: null, line: null });
  });

  it("in silence nobody speaks of a work; Caio, called, answers what he was asked and no more", () => {
    useCrew.setState({ quiet: true });
    state().open("millead");
    expect(turn().voice).toBeNull();
    state().callCaio();
    state().arrive(turn().id);
    expect(turn().line).toBe("tries");
    state().simulate({ moved: true });
    wait();
    expect(turn().line).toBe("tries");
    state().dismiss();
    expect(turn()).toMatchObject({ voice: null, phase: "back" });
  });

  it("asked for by name from across the room, he comes with the work; told to stop, everybody does", () => {
    state().open("aurex-motors", "caio");
    expect(turn()).toMatchObject({ voice: "caio", line: "coming", about: "aurex-motors" });
    state().hush();
    expect(turn().voice).toBeNull();
    expect(useCrew.getState().quiet).toBe(true);
    state().open("terral");
    expect(turn().voice).toBeNull();
  });

  it("says nothing of the portfolio's own two versions, unless he is asked", () => {
    state().open("milweb");
    expect(turn().voice).toBeNull();
    state().drag(0.5);
    wait();
    expect(turn().voice).toBeNull();
    state().callCaio();
    state().arrive(turn().id);
    expect(turn().line).toBe("shows");
  });

  it("back from Said's public sheet, says what is public; the private demo is in none of it", () => {
    state().open("said-zanzibar");
    state().callCaio();
    state().arrive(turn().id);
    state().toDossier();
    expect(turn().line).toBe("tries");
    useInteraction.getState().close();
    wait();
    expect(panel()).toMatchObject({ kind: "exhibit", slug: "said-zanzibar" });
    expect(turn().line).toBe("shows");
    expect(JSON.stringify(SCRIPTS["said-zanzibar"])).not.toMatch(/https?:|vercel/);
  });

  it("back from the bench the work is as it was, and nobody asks again", () => {
    state().open("terral");
    state().go(3);
    state().toBench();
    expect(turn()).toMatchObject({ voice: "caio", line: "screens" });
    state().setDevice("phone");
    expect(turn().line).toBe("phone");
    useInteraction.getState().close();
    expect(state().step).toBe(3);
    expect(turn()).toMatchObject({ voice: null, phase: "back" });
  });
});

describe("two paints of one car", () => {
  beforeEach(() => state().open("aurex-motors"));

  it("the first touched is A, another is B, and only then can they be compared, in the same view", () => {
    state().compare(true);
    expect(state().paints).toEqual({ a: null, b: null, on: false });
    state().go(2);
    expect(state().paints).toEqual({ a: 2, b: null, on: false });
    state().go(2);
    expect(state().paints.b).toBeNull();
    state().go(0);
    expect(state().paints).toEqual({ a: 2, b: 0, on: false });
    state().compare(true);
    expect(state()).toMatchObject({ progress: 0.5, paints: { a: 2, b: 0, on: true } });
    state().drag(0.2);
    expect(state()).toMatchObject({ step: 0, progress: 0.2 });
    state().go(1);
    expect(state().paints).toEqual({ a: 2, b: 1, on: true });
  });

  it("is remarked on when they are side by side, and not before", () => {
    state().callCaio();
    state().arrive(turn().id);
    state().go(2);
    wait();
    state().go(0);
    wait();
    expect(turn().line).toBe("tries");
    state().compare(true);
    wait();
    expect(turn().line).toBe("shows");
  });

  it("a sample whose picture does not come gives way to the one that is really up", () => {
    state().go(0);
    state().report("step:0", null);
    state().go(1);
    state().report("step:0", "step:1");
    expect(state()).toMatchObject({ step: 0, trouble: true, paints: { a: 0, b: null, on: false } });
    state().go(2);
    expect(state().trouble).toBe(false);
  });
});

describe("Kavita's two pages on the bench", () => {
  it("point at what each picture has there: inside it, and on the shape it really is", async () => {
    for (const page of DUET) {
      expect(works.some((work) => work.slug === page.slug && work.client)).toBe(true);
      for (const device of ["desktop", "phone"] as const) {
        const file = path.join(process.cwd(), "public", pictureOf(page, device));
        expect(existsSync(file)).toBe(true);
        const { width, height } = await sharp(file).metadata();
        expect(width! / height!, `${page.slug} ${device}`).toBeCloseTo(device === "desktop" ? 1.6 : 480 / 1040, 2);
        const { x0, x1, y0, y1 } = page.at[device];
        expect(x0 < x1 && y0 < y1 && x0 >= 0 && x1 <= 1 && y0 >= 0 && y1 <= 1).toBe(true);
      }
    }
    for (const place of VERSIONS) expect(onPanel(place, 1.6, 16 / 9)).not.toBeNull();
  });

  it("she asks, shows the one chosen, offers him once; declined, it is not offered again and nothing else opens", () => {
    state().toDuet();
    expect(panel()?.kind).toBe("duet");
    expect(turn()).toMatchObject({ voice: "sofia", line: "ask" });
    expect(sideAt(state().duet.at)).toBeNull();
    state().face("product");
    expect(turn().line).toBe("ask");
    wait();
    expect(turn()).toMatchObject({ line: "chosen", about: "kavita-drones" });
    expect(optionsOf(turn(), state().duet, true)).toContain("phone");
    state().askPhone();
    expect(turn()).toMatchObject({ voice: "sofia", line: "offer", phase: "offer" });
    state().answerPhone(false);
    expect(turn()).toMatchObject({ voice: "sofia", line: "chosen" });
    expect(state().duet).toMatchObject({ refused: true, device: "desktop" });
    expect(optionsOf(turn(), state().duet, true)).not.toContain("phone");
    state().askPhone();
    expect(turn().line).toBe("chosen");
    state().face("company");
    wait();
    expect(turn()).toMatchObject({ line: "chosen", about: "kavita-institucional" });
  });

  it("accepted, he has the word: what a phone changes, and the two compared once both have been seen", () => {
    state().toDuet();
    state().face("product");
    wait();
    state().askPhone();
    state().answerPhone(true);
    expect(turn()).toMatchObject({ voice: "caio", line: "coming", passage: "caio" });
    state().arrive(turn().id);
    expect(turn().line).toBe("test");
    expect(state().duet.device).toBe("desktop");
    state().setDuetDevice("phone");
    wait();
    expect(turn()).toMatchObject({ line: "phone", about: "kavita-drones" });
    state().face("company");
    wait();
    expect(turn()).toMatchObject({ line: "phone", about: "kavita-institucional" });
    state().setDuetDevice("desktop");
    wait();
    expect(turn().line).toBe("both");
  });

  it("does not offer a phone's page where there is no picture of one, and never makes one page look like two", () => {
    state().toDuet();
    state().face("product");
    wait();
    expect(optionsOf(turn(), state().duet, true, false)).not.toContain("phone");
    // Caio already there, and the phone's page does not come: the computer's stays, and he asks instead of telling.
    state().callCaio();
    state().arrive(turn().id);
    state().setDuetDevice("phone");
    state().reportDuet(["product:phone"]);
    expect(state().duet.device).toBe("desktop");
    expect(turn()).toMatchObject({ voice: "caio", line: "noticed" });
    // One of the two pages missing: nobody speaks of a comparison, and nobody is left on his way.
    state().callCaio();
    state().reportDuet(["company:desktop"]);
    expect(turn()).toMatchObject({ voice: null, passage: null });
    expect(cannotCompare(state().duet)).toBe(true);
  });

  it("straight to him, from either page, without having spoken to her; and out of it, the page one came from is as it was", () => {
    state().open("kavita-institucional");
    state().go(2);
    state().callCaio();
    expect(panel()?.kind).toBe("duet");
    expect(turn()).toMatchObject({ voice: "caio", passage: "caio" });
    expect(sideAt(state().duet.at)).toBe("company");
    useInteraction.getState().close();
    expect(panel()).toMatchObject({ kind: "exhibit", slug: "kavita-institucional" });
    expect(state().step).toBe(2);
    expect(turn().voice).toBeNull();
    useInteraction.getState().close();
    expect(panel()).toBeNull();
    // From the room, the work on the stage is not touched by it.
    state().open("terral");
    useInteraction.getState().close();
    state().toDuet();
    useInteraction.getState().close();
    expect(state().slug).toBe("terral");
    expect(inDuet("terral")).toBe(false);
  });
});

describe("the way there", () => {
  it("is lit to what was chosen, goes out when they arrive, wander off or open something else, and never has to be walked", () => {
    const conduct = new ShowConduct();
    const tick = (x: number, z: number, seconds = 0.5) => {
      for (let t = 0; t < seconds; t += 1 / 30) conduct.tick(1 / 30, { at: { x, z }, speed: 1, panel: panel()?.kind ?? null, inSight: false, ready: true }, null);
    };
    state().leadTo({ to: "bench", wants: "duet" });
    expect(state().cue).toMatchObject({ id: "way" });
    tick(9, -9);
    expect(state().lead).not.toBeNull();
    tick(show.bench.stand.x, show.bench.stand.z);
    expect(state()).toMatchObject({ lead: null, cue: null, awaits: "duet" });
    state().leadTo({ to: "bench", wants: "duet" });
    tick(9, -9);
    tick(4, -3);
    expect(state()).toMatchObject({ lead: null, awaits: null });
    state().leadTo({ to: "bench", wants: "duet" });
    state().openLead();
    expect(panel()?.kind).toBe("duet");
    useInteraction.getState().close();
    state().leadTo({ to: "bench", wants: "duet" });
    state().open("ecoa");
    expect(state()).toMatchObject({ lead: null, cue: null });
  });

  it("runs over open floor, from the ring, and stops short of what is there", () => {
    const mine = floorColliders().filter((collider) => collider.id.startsWith("projects-"));
    for (const [to, way] of Object.entries(WAYS)) {
      expect(way[0]).toEqual(HUB);
      expect(lengthOf(way), to).toBeGreaterThan(3);
      for (let index = 1; index < way.length; index += 1)
        for (let t = 0; t <= 1; t += 0.1) {
          const [x, z] = [0, 1].map((axis) => way[index - 1]![axis]! + (way[index]![axis]! - way[index - 1]![axis]!) * t) as [number, number];
          expect(mine.some((collider) => overlapsBody(collider, x, floor.y, z, 0.05, 1.7)), `${to} ${x},${z}`).toBe(false);
        }
    }
  });
});

describe("where the two of them stand", () => {
  const mine = floorColliders().filter((collider) => collider.id.startsWith("projects-"));

  it("is open floor they can walk to from their own places, out of what is looked at", () => {
    const navigation = navigationOf("projects");
    const post = { x: floor.guide!.x, z: floor.guide!.z };
    for (const [name, { x, z }] of Object.entries(PLACES)) {
      expect(mine.some((collider) => overlapsBody(collider, x, floor.y, z, 0.24, CHARACTER_CAPSULE.height)), name).toBe(false);
      for (const from of [post, show.bench.keeper]) expect(navigation.route(from, { x, z }), name).not.toBeNull();
      expect(inStagePicture(x, z), name).toBe(false);
    }
    expect(inDuetPicture(show.bench.stand.x, show.bench.stand.z)).toBe(true);
  });

  it("is in the picture of the two pages, beside the sheet, at every shape of a wide screen", () => {
    for (const [width, height] of [[1440, 900], [1920, 1080], [1366, 768], [1440, 810]] as const) {
      const view = duetView(width / height);
      const across = (x: number, z: number) => (x - view.position[0]) / (Math.tan((view.fov * Math.PI) / 360) * (view.position[2] - z) * (width / height));
      expect(across(PLACES.sofiaAtBench.x, PLACES.sofiaAtBench.z), `${width} sofia`).toBeGreaterThan(-0.94);
      expect(across(PLACES.caioAtBench.x, PLACES.caioAtBench.z), `${width} caio`).toBeLessThan(1 - 2 * SHEET.wide + 0.04);
    }
  });

  /** The two of them on the floor, with the store and their conduct, second by second. */
  function room(visitor = { x: show.stand.x, z: show.stand.z }) {
    forgetGreetings();
    const crew = new Crew("projects", { canSit: () => false, seed: 5 });
    const conduct = new ShowConduct();
    const run = (seconds: number, ready = true) => {
      for (let t = 0; t < seconds; t += 1 / 30) {
        const kind = panel()?.kind ?? null;
        conduct.tick(1 / 30, { at: visitor, speed: 0, panel: kind, inSight: true, ready }, crew);
        crew.update(1 / 30, { ...visitor, y: floor.y }, null, kind !== null);
      }
    };
    return { crew, run };
  }

  it("Caio walks over when he is asked and she makes room; let go, each goes back to their own place", () => {
    const { crew, run } = room();
    run(2);
    state().open("terral");
    run(1);
    expect(crew.director.isAt("post")).toBe(true);
    state().callCaio();
    run(1);
    expect(turn().line).toBe("coming");
    const midway = crew.specialist.where;
    expect(Math.hypot(midway.x - PLACES.caioAtStage.x, midway.z - PLACES.caioAtStage.z)).toBeGreaterThan(1);
    run(6);
    expect(turn().line).toBe("tries");
    expect(crew.specialist.isAt("demo")).toBe(true);
    expect(crew.director.isAt("aside")).toBe(true);
    state().dismiss();
    run(9);
    expect(crew.specialist.isAt("bench")).toBe(true);
    expect(crew.director.isAt("post")).toBe(true);
  });

  it("he waits for what he needs to be up: nothing is said of a picture that is not there", () => {
    const { run } = room();
    state().open("terral");
    state().callCaio();
    run(9, false);
    expect(turn().line).toBe("coming");
    run(0.2, true);
    expect(turn().line).toBe("tries");
  });

  it("both come to the bench for the two pages, whoever stands before it, and leave it when it is closed", () => {
    const { crew, run } = room({ x: show.bench.stand.x, z: show.bench.stand.z });
    state().toDuet();
    run(9);
    expect(crew.director.isAt("duet-left")).toBe(true);
    expect(crew.specialist.isAt("duet-right")).toBe(true);
    useInteraction.getState().close();
    run(10);
    expect(crew.specialist.isAt("bench")).toBe(true);
    expect(["post", "aside"]).toContain(crew.director.spot?.id ?? "post");
  });

  it("she waves once, asks only somebody who stops, and neither when they run past or want to be alone", () => {
    const waves = (speed: number, quiet: boolean, z: number) => {
      forgetGreetings();
      useCrew.setState({ quiet });
      useShow.setState({ met: false, cue: null });
      const crew = new Crew("projects", { canSit: () => false, seed: 5 });
      let seen = 0;
      crew.listen(() => { seen += 1; });
      const conduct = new ShowConduct();
      for (let t = 0; t < 6; t += 1 / 30) {
        conduct.tick(1 / 30, { at: { x: SHOW_ARRIVAL, z }, speed, panel: null, inSight: true, ready: true }, crew);
        crew.update(1 / 30, { x: SHOW_ARRIVAL, y: floor.y, z }, null, false);
      }
      return { seen, asked: state().cue?.id ?? null };
    };
    // Where the lifts really leave them, by either door.
    for (const z of HQ.lifts.centersZ) {
      expect(waves(0, false, z), `${z}`).toEqual({ seen: 1, asked: "welcome" });
      expect(waves(4.5, false, z), `${z}`).toEqual({ seen: 0, asked: null });
      expect(waves(1.6, false, z), `${z}`).toEqual({ seen: 1, asked: null });
      expect(waves(0, true, z), `${z}`).toEqual({ seen: 0, asked: null });
    }
  });
});

describe("what is put together here", () => {
  it("keeps the places marked in the page's order, and nothing else", () => {
    expect(placesOnTrip({ view: 0, count: markOf("costa") | markOf("stone-town"), moved: true }).map((step) => step.id)).toEqual(["stone-town", "costa"]);
    expect(TRIP.every((id) => stageOf("mabrouk-zanzibar")!.steps.some((step) => step.id === id))).toBe(true);
    expect(markOf("memorias")).toBe(0);
  });

  it("the archive is as it was left", () => {
    state().toArchive();
    state().keepArchive({ filter: { ...NO_FILTER, text: "aurex" }, scroll: 0 });
    state().keepArchive({ scroll: 240 });
    state().open("aurex-timepieces");
    expect(state().archive).toEqual({ filter: { ...NO_FILTER, text: "aurex" }, scroll: 240 });
  });
});
