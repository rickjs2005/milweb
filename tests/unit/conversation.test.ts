import { PerspectiveCamera, Vector3 } from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { PLAZA_PITCH } from "@/game/camera/arrival";
import { FollowCamera } from "@/game/camera/follow";
import { verticalFov } from "@/game/camera/framing";
import { FOLLOW_FOV } from "@/game/camera/rig";
import { interactablesAt, MEMORIAL_STAND, withinReach } from "@/game/interaction/interactables";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { exteriorColliders, overlapsBody } from "@/game/physics/colliders";
import { HQ, type Vec3 } from "@/game/world/layout";
import { CALL, cameInside, comesIn, doorwayReach, entered, ENTRY, inMiniature, INVITE, KEYS, looksIn, LOW_SCREEN, MARK, miniatureView, MODEL, MODEL_STAND, NOTICE, POST, talkingView } from "@/game/world/lobby/plan";
import { keyFace } from "@/game/world/lobby/cutaway/plan";
import { FIELD } from "@/game/world/lobby/Memorial";
import { REFLECTIONS } from "@/game/world/lobby/sentences";
import { cabinAt, cabinSpot, FLOORS } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { GROUPS, LEADS, LINES, REQUESTS, ROOTS, useLobby } from "@/store/lobby";

const H = HQ.podium.height;
const colliders = exteriorColliders();
const now = () => useLobby.getState();

describe("what has been decided, and what is only looked at", () => {
  const { confirm, look, cancel, callLift, liftReady, dropCall, depart, greet, leaveAlone, accompany, leave, say, back, miss, tell, visit } = useLobby.getState();
  beforeEach(() => {
    leave();
    useLobby.setState({ met: false, quiet: false, lost: null, last: null, visited: null, owned: false, line: "open", trail: [], turn: 0, parted: 0, said: { here: false, follow: false }, chosen: { from: "model", at: null, count: 0 } });
  });

  it("keeps the preview apart from the destination, and puts the destination back when it goes", () => {
    look("lab");
    expect(now().destination).toBeNull();
    confirm("projects", "model", null);
    look("media");
    expect(now()).toMatchObject({ destination: "projects", preview: "media" });
    look(null);
    expect(now()).toMatchObject({ destination: "projects", preview: null });
    expect(now().chosen.count).toBe(1);
  });

  it("has one destination at a time, and no ghost of it once it is given up", () => {
    look("lab");
    confirm("projects", "model", null);
    greet();
    expect(now()).toMatchObject({ destination: "projects", preview: null, line: "marked" });
    confirm("office", "guide", { x: 1, z: 2 });
    expect(now()).toMatchObject({ destination: "office", last: "office", chosen: { from: "guide", at: { x: 1, z: 2 }, count: 2 } });
    // The same again is no new choice.
    confirm("office", "guide", { x: 0, z: 0 });
    expect(now().chosen.count).toBe(2);
    callLift(1);
    cancel();
    expect(now()).toMatchObject({ destination: null, preview: null, call: null, last: "office" });
    greet();
    expect(now().line).toBe("again");
  });

  it("keeps the lift that has answered when the visitor changes floor before stepping in", () => {
    confirm("projects", "call", null);
    callLift(0);
    liftReady();
    confirm("lab", "call", null);
    expect(now()).toMatchObject({ destination: "lab", call: { cabin: 0, ready: true } });
  });

  it("ends a conversation without ending the destination, and clears both when a ride begins", () => {
    greet();
    confirm("lab", "guide", { x: 0, z: 0 });
    say("more");
    back();
    expect(now().destination).toBe("lab");
    depart();
    expect(now()).toMatchObject({ destination: null, preview: null, call: null, caption: null, escort: false });
  });

  it("begins by what has happened: who she is once, what is sought from the menu, the way that is marked, another floor on coming back", () => {
    greet();
    expect(now().line).toBe("open");
    greet();
    expect(now().line).toBe("again");
    greet("menu");
    expect(now().line).toBe("called");
    visit("media");
    greet();
    expect(now().line).toBe("returned");
    // Said once of a visit: she does not go on about it.
    greet();
    expect(now().line).toBe("again");
    miss("lab");
    greet();
    expect(now()).toMatchObject({ line: "unavailable", lost: "lab" });
    // Said once too; the list of the floors goes on saying which it was, until it is decided on again.
    say("floors");
    expect(now().lost).toBe("lab");
    greet();
    expect(now()).toMatchObject({ line: "again", lost: "lab" });
    miss("ground");
    expect(now().lost).toBe("lab");
    confirm("lab", "guide", null);
    expect(now().lost).toBeNull();
    greet("menu");
    expect(now().line).toBe("marked");
  });

  it("goes back by the way it came, and never to a second introduction", () => {
    greet();
    say("more");
    say("quote");
    say("works");
    back();
    expect(now().line).toBe("quote");
    back();
    expect(now().line).toBe("more");
    back();
    expect(now()).toMatchObject({ line: "again", trail: [] });
    back();
    expect(now().line).toBe("again");
    // Begun again, it has nothing behind it.
    say("hurry");
    greet();
    expect(now().trail).toEqual([]);
  });

  it("does not go back to a way that has been given up, nor to a lift that has gone", () => {
    confirm("lab", "guide", null);
    greet();
    expect(now().line).toBe("marked");
    say("floors");
    cancel();
    back();
    expect(now()).toMatchObject({ line: "again", destination: null });
    // The lift that is there is spoken of, whoever it is for; gone, what is still so is said in its place.
    confirm("projects", "guide", null);
    callLift(1);
    greet("menu");
    expect(now().line).toBe("marked");
    liftReady();
    greet("menu");
    expect(now()).toMatchObject({ line: "ready", call: { cabin: 1 } });
    say("contacts");
    back();
    expect(now().line).toBe("ready");
    say("floors");
    dropCall();
    back();
    expect(now().line).toBe("marked");
    cancel();
  });

  it("leaves alone whoever asks, across floors and across a call of theirs, until they go somewhere with her", () => {
    leaveAlone();
    expect(now()).toMatchObject({ quiet: true, parted: 1, caption: { id: "alone" } });
    depart();
    leave();
    greet("menu");
    expect(now().quiet).toBe(true);
    leaveAlone(true);
    expect(now()).toMatchObject({ parted: 2, caption: { id: "away" } });
    accompany();
    expect(now()).toMatchObject({ quiet: false, escort: true, caption: { id: "come" } });
  });

  it("says of the miniature and of the line once in a visit, and not again", () => {
    tell("here");
    expect(now().caption?.id).toBe("here");
    now().hush();
    tell("here");
    expect(now().caption).toBeNull();
    tell("follow");
    now().hush();
    tell("follow");
    expect(now().caption).toBeNull();
    // Where the door is may be asked as often as one likes.
    tell("door");
    now().hush();
    tell("door");
    expect(now().caption?.id).toBe("door");
  });

  it("numbers every turn: what an older one asked for finds another number", () => {
    greet();
    const { turn } = now();
    say("tour");
    say("floors");
    back();
    expect(now().turn).toBe(turn + 3);
  });
});

describe("the reception's words", () => {
  it("are all there in the three languages: short, without a dash, one question at a time", () => {
    for (const locale of LOCALES) {
      const { lobby } = DICTIONARIES[locale];
      const lines = [...Object.values(lobby.lines), lobby.open("Stephany", "Ana"), lobby.open("Stephany", ""), ...FLOORS.map((floor) => lobby.marked(lobby.to[floor.id]))];
      const others = [
        ...Object.values(lobby.answers).map((words) => (typeof words === "string" ? words : words("Lab"))),
        ...Object.values(lobby.requests),
        ...Object.values(lobby.groups),
        ...Object.values(lobby.captions),
        ...Object.values(lobby.floors),
        ...Object.values(lobby.directory),
        ...Object.values(lobby.lift.wait),
        ...Object.values(lobby.lift.enter),
        ...Object.values(lobby.ready),
        lobby.lift.call,
        lobby.lift.callFor("01"),
        lobby.together("Stephany"),
        lobby.way("01"),
        lobby.signs.headline,
        lobby.signs.read,
        lobby.kind,
      ];
      for (const words of [...lines, ...others]) {
        expect(words.trim().length, `${locale}: ${words}`).toBeGreaterThan(3);
        expect(words, locale).not.toMatch(/[—–]|undefined|\s{2}/);
      }
      for (const words of lines) {
        expect(words.length, `${locale}: ${words}`).toBeLessThan(175);
        expect((words.match(/\?/g) ?? []).length, words).toBeLessThanOrEqual(1);
        expect(words.split(/[.!?](?:\s|$)/).filter((part) => part.trim()).length, `${locale}: ${words}`).toBeLessThanOrEqual(3);
      }
      expect(LINES.every((line) => line === "open" || line === "marked" || line === "ready" || lobby.lines[line].length > 0)).toBe(true);
      expect(REQUESTS.every((id) => lobby.requests[id].length > 0)).toBe(true);
    }
  });

  it("have everything a visitor could already ask for, in three short groups, each once", () => {
    expect(new Set(REQUESTS).size).toBe(REQUESTS.length);
    for (const asked of ["recommend", "sites", "videos", "ai", "artistic", "recruiting", "contacts", "quote", "hurry", "exit", "nature"] as const) expect(REQUESTS).toContain(asked);
    for (const group of Object.values(GROUPS)) expect(group.length).toBeLessThanOrEqual(6);
    expect(REQUESTS).toHaveLength(15);
    for (const root of ROOTS) expect(REQUESTS as readonly string[]).not.toContain(root);
  });

  it("greets by the name the visitor gave, as they wrote it, or by none, with no comma left over", () => {
    for (const locale of LOCALES) {
      const { open } = DICTIONARIES[locale].lobby;
      expect(open("Stephany", "")).toContain("Stephany");
      expect(open("Stephany", "")).not.toMatch(/,\s*[.!]/);
      for (const name of ["ana", "João d'Ávila-Souza", "Maria Aparecida dos Santos Lima"]) expect(open("Stephany", name)).toContain(`${name}!`);
    }
    const { lobby } = DICTIONARIES.pt;
    expect(lobby.open("Stephany", "Ana")).toBe("Oi, Ana! Eu sou a Stephany. Quer ver o que o Rick faz ou dar uma volta pela sede?");
    expect(lobby.open("Stephany", "")).toBe("Oi! Sou a Stephany, guia da MilWeb. Por onde você quer começar?");
    expect(lobby.marked(lobby.to.projects)).toBe("Seu caminho para Projetos já está marcado. Quer seguir por ele ou trocar de andar?");
    expect(lobby.ready.left).toBe("A cabine da esquerda está pronta.");
  });

  it("speaks of Rick, and never as him: nothing is promised in his name", () => {
    const firstPerson = { pt: /\b(meu|minha|meus|minhas|faço|desenvolvo|respondo|cobro|entrego)\b/i, en: /\b(my|I build|I deliver|I charge|I answer)\b/, es: /\b(mi|mis|hago|desarrollo|respondo|cobro|entrego)\b/i };
    for (const locale of LOCALES) {
      const { lines } = DICTIONARIES[locale].lobby;
      for (const line of ["does", "process", "redo", "quote", "recruiting", "contacts", "nature", "hurry"] as const) expect(lines[line], `${locale} ${line}`).not.toMatch(firstPerson[locale]);
      expect(lines.quote).toContain("Rick");
      expect(Object.values(lines).join(" ")).not.toMatch(/R\$|US\$|\d+ (dias|days|días|semanas|weeks)/);
    }
  });

  it("names a floor as the floor is named there, by the level it is on", () => {
    // In English and in Spanish by its number, as the lifts have it: "first floor" is the street's to half of those who read it.
    const by = (word: string) => [1, 2, 3, 4, 5].map((level) => `${word} ${level}`);
    const level = { pt: ["primeiro", "segundo", "terceiro", "quarto", "quinto"], en: by("floor"), es: by("piso") };
    for (const locale of LOCALES) {
      const { lobby, floors } = DICTIONARIES[locale];
      for (const [line, floor] of [["videos", "media"], ["ai", "lab"], ["artistic", "sketches"]] as const) {
        expect(LEADS[line]).toBe(floor);
        expect(lobby.lines[line].toLowerCase(), `${locale} ${line}`).toContain(floors[floor].name.toLowerCase());
      }
      for (const [line, floor] of [["works", "projects"], ["sites", "projects"], ["videos", "media"], ["ai", "lab"]] as const) {
        expect(lobby.lines[line].toLowerCase(), `${locale} ${line}`).toContain(level[locale][FLOORS.find((item) => item.id === floor)!.level - 1]!);
      }
      for (const floor of FLOORS) {
        const words = floors[floor.id].name.toLowerCase();
        expect(lobby.to[floor.id].toLowerCase(), locale).toContain(words);
      }
    }
  });

  it("quotes nobody in the slab's headline, and keeps the four sentences, each with its author and source", () => {
    for (const locale of LOCALES) {
      const { lobby, memorial, sentences } = DICTIONARIES[locale];
      expect(lobby.signs.headline).not.toMatch(/["“”]/);
      expect(lobby.signs.headline).not.toMatch(/Jobs|Turing|Huang|Ng\b/);
      const kept = REFLECTIONS.map((id) => (id === "jobs" ? memorial : sentences[id]));
      expect(kept).toHaveLength(4);
      for (const words of kept) expect(words.author.length > 3 && words.source.length > 3 && words.quote.length > 40).toBe(true);
    }
  });
});

describe("what can be used in the lobby", () => {
  const { table, reading: { stand, book } } = HQ.reception.decor;

  it("offers each thing where one stands for it, and one of them at a time", () => {
    const kinds = interactablesAt("ground").map((item) => item.kind).sort();
    expect(kinds).toEqual(["call", "journal", "lift", "lift", "memorial", "model", "reception"]);
    expect(withinReach("ground", MODEL_STAND.x, MODEL_STAND.z)?.kind).toBe("model");
    expect(withinReach("ground", CALL.stand.x, CALL.stand.z)?.kind).toBe("call");
    expect(withinReach("ground", stand.x, stand.z)?.kind).toBe("journal");
    // From any side of its table: from the sofa by the glass, and from the way to the miniature.
    for (const [x, z] of [[(table.x0 + table.x1) / 2, table.z1 + 0.6], [table.x1, table.z0 - 0.5]] as const) expect(withinReach("ground", x, z)?.kind, `${x}, ${z}`).toBe("journal");
    expect(withinReach("ground", MEMORIAL_STAND.x, MEMORIAL_STAND.z)?.kind).toBe("memorial");
    // Open floor, where one can be.
    for (const at of [stand, MEMORIAL_STAND]) expect(colliders.filter((item) => overlapsBody(item, at.x, H, at.z, CHARACTER_CAPSULE.radius, CHARACTER_CAPSULE.height)).map((item) => item.id)).toEqual([]);
    // Walking straight into either lift goes by nothing that asks for the key.
    HQ.lifts.centersZ.forEach((z, cabin) => {
      for (let x = 8; x < HQ.lifts.wallX; x += 0.2) expect(withinReach("ground", x, z)?.kind ?? null, `${x}, ${z}`).toBeNull();
      const [cx, , cz] = cabinSpot("ground", cabin);
      expect(withinReach("ground", cx, cz)?.kind).toBe("lift");
      expect(cabinAt(cx, cz)).toBe(cabin);
    });
  });

  it("does not go back and forth where the table's reach meets the miniature's: what is offered stays until the other is clearly nearer", () => {
    // Down the way between the two, a centimetre at a time, and up it again.
    const steps = Array.from({ length: 420 }, (_, index) => -4.6 - index * 0.01);
    let changes = 0;
    let held = withinReach("ground", stand.x - 0.2, steps[0]!);
    for (const z of [...steps, ...[...steps].reverse()]) {
      const next = withinReach("ground", stand.x - 0.2, z, held);
      if (next?.kind !== held?.kind) changes += 1;
      held = next;
    }
    expect(changes).toBeLessThanOrEqual(4);
    // Trembling on the spot where one gives way to the other, it gives way once, and that is all.
    const meets = steps.find((z) => withinReach("ground", stand.x - 0.2, z)?.kind === "model")!;
    held = withinReach("ground", stand.x - 0.2, meets);
    let trembles = 0;
    for (let index = 0; index < 60; index += 1) {
      const next = withinReach("ground", stand.x - 0.2, meets + (index % 2 ? 0.06 : -0.06), held);
      if (next?.kind !== held?.kind) trembles += 1;
      held = next;
    }
    expect(trembles).toBeLessThanOrEqual(1);
    expect(book.z).toBeGreaterThan(MODEL.z1);
  });

  it("does not offer what the visitor has their back to", () => {
    expect(withinReach("ground", MODEL_STAND.x, MODEL_STAND.z, null, [], () => false)).toBeNull();
    expect(withinReach("ground", MODEL_STAND.x, MODEL_STAND.z, null, [], (item) => item.kind === "model")?.kind).toBe("model");
  });

  it("offers a talk from near, and stops from further: nobody is called at from across the room", () => {
    expect(INVITE.near).toBeLessThan(INVITE.leave);
    expect(INVITE.leave).toBeLessThanOrEqual(3);
    expect(INVITE.quiet).toBeLessThan(INVITE.near);
    expect(NOTICE.dwell).toBeGreaterThanOrEqual(0.25);
    expect(NOTICE.dwell).toBeLessThanOrEqual(0.4);
  });
});

describe("the pictures one stops at", () => {
  type View = ReturnType<typeof miniatureView>;
  const camera = new PerspectiveCamera();
  /** Where a point lands: from the left and from the top of the picture, 0 to 1. */
  const lands = (view: View, aspect: number, at: Vec3): readonly [number, number] => {
    camera.fov = view.fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.position.set(...view.position);
    camera.lookAt(...view.target);
    camera.updateMatrixWorld();
    const p = new Vector3(...at).project(camera);
    expect(p.z).toBeLessThan(1);
    return [(p.x + 1) / 2, (1 - p.y) / 2];
  };
  const WIDE = [[1440, 900], [1920, 870], [1908, 872], [1280, 720], [1366, 768]] as const;
  /** Her outline, from the hands she holds apart to her head and her shoes. */
  const outline = (at: { x: number; z: number }, view: View): Vec3[] => {
    const [dx, dz] = [view.position[0] - at.x, view.position[2] - at.z];
    const long = Math.hypot(dx, dz);
    const aside = [-dz / long, dx / long] as const;
    return [-0.42, 0.42].flatMap((s) => [0, 1, 1.72].map((y): Vec3 => [at.x + aside[0] * s, H + y, at.z + aside[1] * s]));
  };

  it("have her whole on the right, hands and shoes and all, clear of the card with the words", () => {
    for (const [width, height] of WIDE) {
      const aspect = width / height;
      // PanelShell, layout "guide": 29rem and its margin.
      const card = (40 + 464) / width;
      for (const showing of [false, true]) {
        const view = talkingView(POST, aspect, showing);
        for (const at of outline(POST, view)) {
          const [x, y] = lands(view, aspect, at);
          expect(x, `${width}x${height}`).toBeGreaterThan(card + 0.02);
          expect(x, `${width}x${height}`).toBeLessThan(0.97);
          expect(y, `${width}x${height}`).toBeGreaterThan(0.05);
          expect(y, `${width}x${height}`).toBeLessThan(0.97);
        }
        // Three quarters: she is not seen from straight ahead of the desk, nor from behind it.
        expect(view.position[2]).toBeGreaterThan(HQ.reception.desk.frontZ + 0.3);
      }
      // Speaking of the miniature, it is in the picture, on the other side from her and over the card.
      const view = talkingView(POST, aspect, true);
      for (const x of [HQ.wing.west, HQ.slab.east]) {
        const [across, down] = lands(view, aspect, inMiniature([x, 10, 0]));
        expect(across).toBeGreaterThan(0.02);
        expect(across).toBeLessThan(0.62);
        expect(down).toBeLessThan(0.5);
      }
    }
    // On a phone held upright: her face and her hands, over the choices.
    const aspect = 390 / 844;
    const view = talkingView(POST, aspect, false);
    for (const at of outline(POST, view).filter(([, y]) => y > H + 0.5)) {
      const [x, y] = lands(view, aspect, at);
      expect(x).toBeGreaterThan(0.05);
      expect(x).toBeLessThan(0.95);
      expect(y).toBeGreaterThan(0.06);
      expect(y).toBeLessThan(0.46);
    }
  });

  it("have the whole miniature, down to its five keys, beside the list of its floors", () => {
    for (const [width, height] of WIDE) {
      const aspect = width / height;
      const view = miniatureView(aspect);
      // PanelShell, layout "aside": 400 pixels and its margin.
      const list = 1 - 440 / width;
      const strip = [-1, 1].map((side): Vec3 => [MODEL.x1, MODEL.top, MODEL.origin.z + (side * MODEL.strip.length) / 2]);
      for (const at of [inMiniature([HQ.wing.west, HQ.wing.tipY, 0]), inMiniature([HQ.slab.east, HQ.slab.summitY, 0]), inMiniature([HQ.arch.apexX, HQ.arch.outerApexY, 0]), ...strip]) {
        const [x, y] = lands(view, aspect, at);
        expect(x, `${width}x${height}`).toBeGreaterThan(0.005);
        expect(x, `${width}x${height}`).toBeLessThan(list);
        expect(y, `${width}x${height}`).toBeGreaterThan(0.08);
        expect(y, `${width}x${height}`).toBeLessThan(0.92);
      }
      // One looks into the trays: from over the topmost, and not from so high that each hides the next.
      expect(view.position[1]).toBeGreaterThan(inMiniature([0, 13.7, 0])[1]);
      expect(view.position[1]).toBeLessThan(MODEL.top + 1.3);
    }
    // The sentence on the wall behind is out of it, all of it, however wide the screen.
    const ends = new Vector3(-HQ.reception.halfWidth + HQ.memorial.thickness, H + FIELD.foot + 0.8, HQ.memorial.nearZ - FIELD.near - FIELD.width);
    for (const [width, height] of WIDE) expect(lands(miniatureView(width / height), width / height, ends.toArray() as Vec3)[0], `${width}x${height}`).toBeLessThan(0);
    // On a phone held upright the opening is in the upper half, over the list; held sideways, left of it.
    const upright = 390 / 844;
    for (const y of [1, 17]) expect(lands(miniatureView(upright), upright, inMiniature([0, y, 0]))[1]).toBeLessThan(0.46);
    // From edge to edge of it: the whole opening, the mark on the slab, and every key.
    const { left, right } = HQ.arch;
    for (const [width, height] of [[360, 740], [390, 844], [412, 839]] as const) {
      const [aspect, across] = [width / height, HQ.monogram.width / 2];
      const marks = [-across, across].map((side) => inMiniature([HQ.monogram.centerX + side, HQ.monogram.centerY, HQ.slab.frontZ]));
      const keys = Array.from({ length: KEYS.count }, (_, index) => keyFace(index)).flat();
      for (const at of [inMiniature([left.innerX, 0, 0]), inMiniature([right.innerX, 0, 0]), ...marks, ...keys]) {
        const [x, y] = lands(miniatureView(aspect), aspect, at);
        expect(x * width, `${width}x${height}`).toBeGreaterThan(8);
        expect(x * width, `${width}x${height}`).toBeLessThan(width - 8);
        expect(y, `${width}x${height}`).toBeLessThan(0.46);
      }
    }
    const short = 844 / LOW_SCREEN;
    expect(lands(miniatureView(short, true), short, inMiniature([HQ.arch.right.innerX, 1, 0]))[0]).toBeLessThan(0.5);
  });

  it("are taken from inside the room, with nothing in the way", () => {
    for (const aspect of [1908 / 872, 1440 / 900, 390 / 844, 844 / 390]) {
      for (const view of [talkingView(POST, aspect, false), talkingView(POST, aspect, true), talkingView(MARK, aspect, false), miniatureView(aspect), miniatureView(aspect, true)]) {
        const [x, y, z] = view.position;
        expect(cameInside({ x, z }), `${aspect}`).toBe(true);
        expect(y).toBeLessThan(H + 3);
        // Over the desk is open air; inside anything solid is not.
        expect(colliders.filter((item) => item.kind === "solid" && Math.abs(x - item.center[0]) < item.halfExtents[0] && Math.abs(y - item.center[1]) < item.halfExtents[1] && Math.abs(z - item.center[2]) < item.halfExtents[2]).map((item) => item.id)).toEqual([]);
        expect(view.fov).toBeGreaterThan(18);
        expect(view.fov).toBeLessThan(68);
      }
    }
  });
});

describe("the first picture of the lobby", () => {
  it("is for somebody come in through the doors and looking ahead, and lets go only when they clearly turn or go", () => {
    expect(comesIn({ x: 0, z: -5 }, 0, false)).toBe(true);
    expect(comesIn({ x: 0, z: 2 }, 0, false)).toBe(false);
    expect(comesIn({ x: 0, z: -5 }, Math.PI / 2, false)).toBe(false);
    expect(comesIn({ x: 8, z: -5 }, 0, false)).toBe(false);
    // The angle and the place that begin it are narrower than those that end it.
    for (const [at, yaw] of [[{ x: 0, z: -5 }, ENTRY.within + 0.06], [{ x: ENTRY.half + 0.3, z: -5 }, 0], [{ x: 0, z: ENTRY.deep[1] - 0.3 }, 0]] as const) {
      expect(comesIn(at, yaw, false)).toBe(false);
      expect(comesIn(at, yaw, true)).toBe(true);
    }
    // In the doorway the camera goes straight through; further in it has gone all of its step.
    expect(entered(-3.4, 2.6).aside).toBe(0);
    expect(entered(-5.4, 2.6).aside).toBe(0);
    expect(entered(-7.8, 4).aside).toBe(1);
    expect(entered(-9, 5.4).up).toBe(1);
    expect(entered(-4, 1).up).toBeGreaterThan(0);
  });

  it("lets her see somebody from the open doorway, where the camera still is, and through no glass", () => {
    // Two steps in and turned to her: the camera is between the leaves of the door.
    expect(looksIn({ x: 0.45, z: -2.59 })).toBe(true);
    expect(cameInside({ x: 0.45, z: -2.59 })).toBe(false);
    // Beside the opening it is behind a pane; further out, on the porch.
    expect(looksIn({ x: 1.6, z: -2.59 })).toBe(false);
    expect(looksIn({ x: 0, z: -1.9 })).toBe(false);
    expect(looksIn({ x: 0, z: 3 })).toBe(false);
    expect(looksIn({ x: -8, z: -3 })).toBe(true);
  });

  it("never puts the lamp of the desk on the visitor's head, however they come in", () => {
    const { lamp, height: deskHigh } = HQ.reception.desk;
    for (const [width, height] of [[1440, 900], [1920, 870], [1280, 720]] as const) {
      for (const speed of [1.75, 4.4]) {
        const feet = new Vector3(0, H, 1.5);
        const camera = new FollowCamera();
        camera.snapBehind(feet, Math.PI, PLAZA_PITCH);
        const out = { position: new Vector3(), target: new Vector3() };
        let held = false;
        let least = Infinity;
        while (feet.z > -9.4) {
          feet.z -= speed / 60;
          held = comesIn({ x: 0, z: feet.z }, 0, held) && Math.hypot(POST.x, POST.z - feet.z) > ENTRY.near;
          const { aside, up } = entered(feet.z, camera.actualDistance);
          camera.local = held ? { side: ENTRY.side * aside, lift: ENTRY.lift * up, cap: 5.4, pitch: PLAZA_PITCH, slack: ENTRY.slack, wide: ENTRY.wide } : null;
          camera.update(feet, 1 / 60, doorwayReach, out);
          const lens = new PerspectiveCamera(verticalFov(FOLLOW_FOV + camera.widened, width / height), width / height, 0.1, 100);
          lens.position.copy(out.position);
          lens.lookAt(out.target);
          lens.updateMatrixWorld();
          const across = (x: number, y: number, z: number) => ((new Vector3(x, y, z).project(lens).x + 1) / 2) * width;
          const shade = across(lamp.x - lamp.radius, H + deskHigh + lamp.height, lamp.z);
          if (feet.z < -2.9) least = Math.min(least, shade - across(0.17, H + 1.7, feet.z));
        }
        expect(least, `${width}x${height} at ${speed} m/s`).toBeGreaterThan(24);
      }
    }
  });

  it("has the monogram whole over the desk, whoever receives left of it, the blades over both and the visitor on the right", () => {
    const { lobbyMark, reception: { backZ, desk, sculpture } } = HQ;
    for (const [width, height] of [[1440, 900], [1920, 870], [1280, 720], [390, 844]] as const) {
      const aspect = width / height;
      const upright = aspect < 1;
      const feet = new Vector3(0, H, -8.2);
      const camera = new FollowCamera();
      camera.snapBehind(feet, Math.PI, PLAZA_PITCH);
      const { side, lift } = upright ? ENTRY.upright : ENTRY;
      const { aside, up } = entered(feet.z, 5);
      camera.local = { side: side * aside, lift: lift * up, cap: 5.4, pitch: PLAZA_PITCH, slack: ENTRY.slack, wide: upright ? 0 : ENTRY.wide };
      const out = { position: new Vector3(), target: new Vector3() };
      for (let t = 0; t < 4; t += 1 / 60) camera.update(feet, 1 / 60, doorwayReach, out);
      const lens = new PerspectiveCamera(verticalFov(FOLLOW_FOV + camera.widened, aspect), aspect, 0.1, 100);
      lens.position.copy(out.position);
      lens.lookAt(out.target);
      lens.updateMatrixWorld();
      const at = (x: number, y: number, z: number) => {
        const p = new Vector3(x, y, z).project(lens);
        return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
      };
      const wall = backZ + lobbyMark.proud;
      const mark = [-1, 1].map((s) => at((s * lobbyMark.width) / 2, lobbyMark.centerY + (s * lobbyMark.height) / 2, wall));
      const label = `${width}x${height}`;
      for (const { x, y } of mark) {
        expect(x, label).toBeGreaterThan(0.04);
        expect(x, label).toBeLessThan(0.96);
        expect(y, label).toBeGreaterThan(0.06);
      }
      expect(mark[0]!.y, label).toBeLessThan(at(0, H + desk.height, desk.frontZ).y);
      const her = at(POST.x, H + 1.4, POST.z);
      expect(her.x, label).toBeGreaterThan(0.02);
      expect(her.x, label).toBeLessThan(at(-desk.halfWidth, H + desk.height, desk.frontZ).x);
      const mine = at(0, H + 1.6, feet.z);
      expect(mine.x, label).toBeGreaterThan(0.54);
      expect(mine.x, label).toBeGreaterThan(her.x + 0.2);
      expect(at(0, H, feet.z).y, label).toBeLessThan(1.02);
      if (!upright) for (const [x, y] of [[sculpture.x0, sculpture.low], [sculpture.x1, sculpture.high]] as const) expect(at(x, y, sculpture.z).y, label).toBeGreaterThan(-0.005);
    }
  });
});
