import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { HOST } from "@/data/characters";
import { isAnswered, isLoungeQuestion, LOUNGE_ANSWERS, LOUNGE_QUESTIONS, LOUNGE_UNANSWERED } from "@/data/lounge";
import { OFFICE } from "@/data/portfolio";
import type { CharacterModel } from "@/game/characters/assets";
import { CHARACTER_ASSETS } from "@/game/characters/contract";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { floorColliders, overlapsBody } from "@/game/physics/colliders";
import { Host, HOST_HEADING, HOST_SIT_SECONDS, HOST_WALK, hostRoute, hostSpot } from "@/game/world/office/Host";
import { faceVector, floorById, FLOORS, ROOM, sofaFootprint } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

const office = floorById("office");
const lounge = office.lounge!;
const { y } = office;
const colliders = floorColliders().filter((collider) => collider.id.startsWith("office-"));
/** What a body of a given girth standing at (x, z) would be inside of. */
const hits = (x: number, z: number, radius = 0.32) =>
  colliders.filter((collider) => overlapsBody(collider, x, y, z, radius, 1.75)).map((collider) => collider.id);
const chair = (id: string) => office.furniture.sofas.find((sofa) => sofa.id === id)!;
const middle = (a: number, b: number) => (a + b) / 2;

async function hostModel(): Promise<CharacterModel> {
  const asset = CHARACTER_ASSETS[HOST.model];
  const bytes = readFileSync(resolve(process.cwd(), "public", `.${asset.url.split("?")[0]}`));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "");
  return { id: HOST.model, asset, scene: gltf.scene, clips: gltf.animations, dispose() {} };
}

describe("the lounge of the office", () => {
  it("takes the place of the tree by the desk: two armchairs across a small table, a lamp, a small plant", () => {
    const { planters, sofas, lamps } = office.furniture;
    // The big tree in the corner by the desk is gone; what grows there now is a hand high.
    expect(planters.map((pot) => pot.id)).toEqual(["plant-lounge", "tree-ne", "tree-sw", "tree-se"]);
    const plant = planters[0]!;
    expect(plant.tree).toBeLessThan(1.6);
    expect(plant.size).toBeLessThan(0.7);
    for (const tree of planters.slice(1)) expect(tree.tree).toBeGreaterThan(3);
    expect(sofas.map((sofa) => sofa.id)).toContain("armchair-host");
    expect(sofas.map((sofa) => sofa.id)).toContain("armchair-guest");
    expect(lamps.map((lamp) => lamp.id)).toContain("lamp-lounge");
    const table = office.blocks.find((block) => block.id === "lounge-table")!;
    expect(table.height).toBeLessThan(0.45);

    // In the corner between the west wall, the glass and the desk; and on no other floor.
    const desk = office.blocks.find((block) => block.id === "desk")!;
    const host = chair("armchair-host");
    const guest = chair("armchair-guest");
    for (const seat of [host, guest]) {
      expect(seat.x0).toBeGreaterThan(ROOM.west + 0.5);
      expect(sofaFootprint(seat, office.furniture.sofa.backDepth).x1).toBeLessThan(desk.x0);
      expect(seat.z1).toBeLessThan(ROOM.front - 1);
      // An armchair, not a sofa: one seat wide.
      expect(seat.z1 - seat.z0).toBeLessThan(1);
    }
    // They face each other across the table: each one's back is on the far side of the other.
    expect(faceVector(host.back)[0]).toBe(-1);
    expect(faceVector(guest.back)[0]).toBe(1);
    expect(host.x1).toBeLessThan(table.x0);
    expect(guest.x0).toBeGreaterThan(table.x1);
    expect(middle(table.z0, table.z1)).toBeCloseTo(middle(host.z0, host.z1), 6);
    // Legs fit between a seat and the table.
    expect(table.x0 - host.x1).toBeGreaterThan(0.45);
    expect(guest.x0 - table.x1).toBeGreaterThan(0.45);
    for (const floor of FLOORS) if (floor.id !== "office") expect(floor.lounge).toBeNull();
  });

  it("stands each of the two in front of their chair, back to it, feet on the floor that is free", () => {
    const depth = office.furniture.sofa.backDepth;
    const seats = [
      { who: lounge.host, seat: chair("armchair-host") },
      { who: lounge.guest, seat: chair("armchair-guest") },
    ];
    for (const { who, seat } of seats) {
      const [bx] = faceVector(seat.back);
      // Facing away from the chair's back, square to it.
      expect(Math.sin(who.heading)).toBeCloseTo(-bx, 6);
      expect(Math.cos(who.heading)).toBeCloseTo(0, 6);
      expect(who.stand.z).toBeCloseTo(middle(seat.z0, seat.z1), 6);
      // Just in front of the seat's edge: close enough that sitting back lands on it.
      const edge = bx < 0 ? seat.x1 : seat.x0;
      const out = (who.stand.x - edge) * -bx;
      expect(out).toBeGreaterThan(0.05);
      expect(out).toBeLessThan(0.3);
      // Seated, the hips are over the cushion, clear of the back.
      const hips = who.stand.x + bx * lounge.fit.back;
      expect(hips).toBeGreaterThan(seat.x0 + 0.1);
      expect(hips).toBeLessThan(seat.x1 - 0.1);
      expect(sofaFootprint(seat, depth).x0).toBeLessThanOrEqual(seat.x0);
    }
    // The seat they are fitted to is the room's own: the sofa's cushion.
    expect(lounge.fit.seat).toBeCloseTo(office.furniture.sofa.seat + office.furniture.sofa.cushion, 6);
    expect(lounge.fit.back).toBeGreaterThan(0.3);
    expect(lounge.fit.back).toBeLessThan(0.55);
    // They look at each other.
    expect(Math.abs(Math.sin(lounge.host.heading) + Math.sin(lounge.guest.heading))).toBeLessThan(1e-6);
  });

  it("is asked for from a free spot beside the armchairs, and by nothing else in the room", () => {
    const asked = interactablesAt("office").filter((item) => item.kind === "lounge");
    expect(asked).toHaveLength(1);
    const [x, , z] = asked[0]!.position;
    expect(asked[0]!.radius).toBe(lounge.approach.reach);
    expect(hits(x, z)).toEqual([]);
    expect(withinReach("office", x, z)?.kind).toBe("lounge");
    // At the desk it is still the talk; by the tokens, the tokens; in the lifts' aisle, nothing of it.
    const contact = interactablesAt("office").find((item) => item.kind === "contact")!;
    expect(withinReach("office", contact.position[0], contact.position[2])?.kind).toBe("contact");
    for (const item of interactablesAt("office").filter((candidate) => candidate.kind === "social")) {
      expect(withinReach("office", item.position[0], item.position[2])?.kind).toBe("social");
    }
    expect(withinReach("office", 8, -3)).toBeNull();
    expect(interactablesAt("ground").some((item) => item.kind === "lounge")).toBe(false);
  });

  it("gives the host a way from his desk to his chair that goes through no furniture", () => {
    const route = hostRoute(hostSpot(office)!, lounge);
    expect(route[0]).toEqual({ x: office.host!.x, z: office.host!.z });
    expect(route.at(-1)).toEqual(lounge.host.stand);
    expect(route.length).toBeGreaterThanOrEqual(3);
    let walked = 0;
    for (let leg = 1; leg < route.length; leg += 1) {
      const from = route[leg - 1]!;
      const to = route[leg]!;
      const far = Math.hypot(to.x - from.x, to.z - from.z);
      walked += far;
      const steps = Math.ceil(far / 0.05);
      for (let step = 0; step <= steps; step += 1) {
        const t = step / steps;
        const x = from.x + (to.x - from.x) * t;
        const z = from.z + (to.z - from.z) * t;
        // His own post at the desk is his, and on the last stretch he walks up to his own chair
        // until his calves are against it; nothing else is in his way, shoulders and all.
        const his = leg === route.length - 1 ? ["office-host", "office-armchair-host"] : ["office-host"];
        expect(hits(x, z, 0.2).filter((id) => !his.includes(id)), `leg ${leg} at ${x.toFixed(2)}, ${z.toFixed(2)}`).toEqual([]);
      }
    }
    // A walk across a corner of a room, not a hike.
    expect(walked).toBeGreaterThan(3);
    expect(walked).toBeLessThan(9);
  });

  it("sits the camera beside them: in the room, clear of everything, looking between the two", () => {
    const { position, target, fov } = lounge.camera;
    expect(position[0]).toBeGreaterThan(ROOM.west);
    expect(position[2]).toBeLessThan(ROOM.front - 0.4);
    expect(position[1]).toBeGreaterThan(1.3);
    expect(position[1]).toBeLessThan(2.1);
    expect(hits(position[0], position[2], 0.15)).toEqual([]);
    expect(fov).toBeGreaterThan(30);
    expect(fov).toBeLessThan(55);
    // It looks down a little, at a point between the host's chair and the guest's.
    expect(target[1]).toBeLessThan(position[1]);
    expect(target[0]).toBeGreaterThan(chair("armchair-host").x0);
    expect(target[0]).toBeLessThan(chair("armchair-guest").x1);
    // On the guest's side: the guest is nearer the camera than the host, who is seen over their shoulder.
    const near = Math.hypot(lounge.guest.stand.x - position[0], lounge.guest.stand.z - position[2]);
    const far = Math.hypot(lounge.host.stand.x - position[0], lounge.host.stand.z - position[2]);
    expect(near).toBeLessThan(far);
    expect(far).toBeLessThan(5);
    // And it is off the host's way to his chair: he does not walk through it.
    const route = hostRoute(hostSpot(office)!, lounge);
    for (let leg = 1; leg < route.length; leg += 1) {
      const from = route[leg - 1]!;
      const to = route[leg]!;
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      const t = Math.min(1, Math.max(0, ((position[0] - from.x) * (to.x - from.x) + (position[2] - from.z) * (to.z - from.z)) / (length * length)));
      const off = Math.hypot(position[0] - (from.x + (to.x - from.x) * t), position[2] - (from.z + (to.z - from.z) * t));
      expect(off, `leg ${leg}`).toBeGreaterThan(0.45);
    }
  });
});

describe("what is asked there, and what Rick answers", () => {
  it("is eight questions, each worded in the three languages", () => {
    expect([...LOUNGE_QUESTIONS]).toEqual(["process", "time", "tech", "budget", "payment", "support", "maintenance", "hire"]);
    expect(isLoungeQuestion("time")).toBe(true);
    expect(isLoungeQuestion("price")).toBe(false);
    for (const locale of LOCALES) {
      const words = DICTIONARIES[locale].lounge;
      const asked = LOUNGE_QUESTIONS.map((question) => words.questions[question]);
      expect(new Set(asked).size).toBe(LOUNGE_QUESTIONS.length);
      for (const text of asked) expect(text, locale).toMatch(/\?$/);
      expect(words.title(HOST.name)).toContain(HOST.name);
      expect(words.coming(HOST.name)).toContain(HOST.name);
      for (const text of [words.label, words.lead, words.asked, words.back, words.end, words.quote]) expect(text.trim().length).toBeGreaterThan(3);
      expect(words.quote).toMatch(/WhatsApp/);
      expect(DICTIONARIES[locale].interact.prompts.lounge.length).toBeGreaterThan(5);
    }
  });

  it("answers in the light site's own words, or says the question is still open: nothing is made up here", () => {
    for (const question of LOUNGE_QUESTIONS) {
      const answer = LOUNGE_ANSWERS[question];
      expect(answer.source.length, question).toBeGreaterThan(5);
      if (answer.text) for (const locale of LOCALES) expect(answer.text[locale].trim().length, `${question} ${locale}`).toBeGreaterThan(20);
      expect(isAnswered(question), question).toBe(answer.text !== null || answer.steps.length > 0);
    }
    // They are the synced content itself, not copies of it.
    expect(LOUNGE_ANSWERS.process.steps).toBe(OFFICE.process);
    expect(LOUNGE_ANSWERS.process.steps.length).toBeGreaterThanOrEqual(3);
    for (const question of ["time", "tech", "budget", "payment", "support", "maintenance", "hire"] as const) {
      expect(LOUNGE_ANSWERS[question].text).toBe(OFFICE.answers[question]);
    }
    // Different questions, different answers.
    const said = LOUNGE_QUESTIONS.map((question) => LOUNGE_ANSWERS[question].text?.pt).filter(Boolean);
    expect(new Set(said).size).toBe(said.length);
    // What the light site has not written is open here too — today, how maintenance works — and
    // the lounge has its line for that.
    expect(LOUNGE_QUESTIONS.filter((question) => !isAnswered(question))).toEqual(["maintenance"]);
    expect(LOUNGE_UNANSWERED).toBe(OFFICE.answers.unanswered);
    for (const locale of LOCALES) expect(LOUNGE_UNANSWERED[locale].length).toBeGreaterThan(20);
  });
});

describe("the host, asked to sit down with a visitor", () => {
  const frame = 1 / 60;
  /** Runs him until `done` says so; fails if it takes longer than `seconds`. */
  const until = (host: Host, done: () => boolean, seconds: number) => {
    let elapsed = 0;
    while (!done()) {
      host.update(frame, null);
      elapsed += frame;
      if (elapsed > seconds) throw new Error(`still "${host.posture}" after ${seconds} s`);
    }
    return elapsed;
  };

  it("walks to his armchair, turns his back to it, sits; and when it is over gets up and goes back", async () => {
    const spot = hostSpot(office)!;
    const host = new Host(await hostModel(), spot, lounge);
    expect(host.sits).toBe(true);
    expect(host.posture).toBe("desk");
    expect(host.seated).toBe(false);
    let greeted = 0;
    host.listen(() => {
      greeted += 1;
    });

    host.attend(true);
    host.update(frame, null);
    expect(host.posture).toBe("going");
    // He never leaves his way, and never goes faster than he walks.
    const route = hostRoute(spot, lounge);
    let last = { ...host.where };
    const walking = until(host, () => {
      const now = host.where;
      expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThanOrEqual(HOST_WALK.speed * frame + 1e-6);
      last = { ...now };
      return host.posture !== "going";
    }, 12);
    const length = route.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - route[index]!.x, point.z - route[index]!.z), 0);
    expect(walking).toBeGreaterThan(length / HOST_WALK.speed - 0.2);
    expect(host.posture).toBe("sitting");
    expect(host.where.x).toBeCloseTo(lounge.host.stand.x, 6);
    expect(host.where.z).toBeCloseTo(lounge.host.stand.z, 6);
    expect(host.where.seat).toBe(0);

    // He squares up to the room before he lowers himself, and is then seated.
    const sitting = until(host, () => host.seated, 5);
    expect(sitting).toBeGreaterThanOrEqual(HOST_SIT_SECONDS - 0.05);
    expect(host.where.seat).toBe(1);
    expect(Math.abs(Math.sin(host.where.facing - lounge.host.heading))).toBeLessThan(0.15);
    expect(host.root.position.x).toBeCloseTo(lounge.host.stand.x, 6);
    // Seated, he stays for as long as he is wanted, and a visitor walking about is not waved at.
    for (let step = 0; step < 240; step += 1) host.update(frame, { x: -11, y, z: -4 });
    expect(host.seated).toBe(true);
    expect(greeted).toBe(0);

    host.attend(false);
    host.update(frame, null);
    expect(host.posture).toBe("rising");
    until(host, () => host.posture === "returning", 3);
    expect(host.where.seat).toBe(0);
    until(host, () => host.posture === "desk", 14);
    expect(host.where.x).toBeCloseTo(spot[0], 6);
    expect(host.where.z).toBeCloseTo(spot[2], 6);
    expect(host.root.position.x).toBeCloseTo(spot[0], 6);
    expect(Math.abs(Math.sin(host.where.facing - HOST_HEADING))).toBeLessThan(0.15);
    host.dispose();
  });

  it("turns back at once when the visitor changes their mind, either way", async () => {
    const spot = hostSpot(office)!;
    const host = new Host(await hostModel(), spot, lounge);
    host.attend(true);
    for (let step = 0; step < 90; step += 1) host.update(frame, null);
    expect(host.posture).toBe("going");
    const out = Math.hypot(host.where.x - spot[0], host.where.z - spot[2]);
    expect(out).toBeGreaterThan(1);
    host.attend(false);
    host.update(frame, null);
    expect(host.posture).toBe("returning");
    for (let step = 0; step < 30; step += 1) host.update(frame, null);
    expect(Math.hypot(host.where.x - spot[0], host.where.z - spot[2])).toBeLessThan(out);
    // And asked again on his way home, he comes.
    host.attend(true);
    until(host, () => host.seated, 14);
    // Half-way up, he sits down again.
    host.attend(false);
    for (let step = 0; step < 20; step += 1) host.update(frame, null);
    expect(host.posture).toBe("rising");
    host.attend(true);
    until(host, () => host.seated, 3);
    host.dispose();
  });

  it("stays at his desk on a floor that has no lounge", async () => {
    const host = new Host(await hostModel(), hostSpot(office)!);
    expect(host.sits).toBe(false);
    host.attend(true);
    for (let step = 0; step < 120; step += 1) host.update(frame, null);
    expect(host.posture).toBe("desk");
    expect(host.seated).toBe(false);
    host.dispose();
  });
});
