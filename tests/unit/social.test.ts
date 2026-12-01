import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { CAST_MODELS, HOST, RECEPTIONIST } from "@/data/characters";
import { OFFICE } from "@/data/portfolio";
import { isNetworkId, NETWORKS, OPEN_NETWORKS, PHOTO_WALL_PICTURES, SCREEN_STILL, SOCIAL, socialUrl } from "@/data/social";
import type { CharacterModel } from "@/game/characters/assets";
import { CHARACTER_ASSETS, OPTIONAL_CLIPS, type CharacterModelId } from "@/game/characters/contract";
import { interactablesAt, withinReach } from "@/game/interaction/interactables";
import { placedSocial, pointedAt, POINTING_RANGE, rayBox } from "@/game/interaction/pointing";
import { CHARACTER_CAPSULE } from "@/game/physics/RapierCharacterBody";
import { exteriorColliders, floorColliders, HOST_POST, overlapsBody } from "@/game/physics/colliders";
import { HQ } from "@/game/world/layout";
import { Welcome } from "@/game/world/lobby/Greeter";
import { Host, HOST_HEADING, HOSTING, hostSpot } from "@/game/world/office/Host";
import { floorById, floorLevel, PLACES, RECEPTION_PHONE, ROOM, socialAt } from "@/game/world/places";
import { SocialMarks } from "@/game/world/social/SocialMarks";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

const { radius, height } = CHARACTER_CAPSULE;
const everything = [...exteriorColliders(), ...floorColliders()];
const blockedAt = (x: number, y: number, z: number) =>
  everything.filter((collider) => overlapsBody(collider, x, y, z, radius, height)).map((collider) => collider.id);

const office = floorById("office");
const thing = (network: string) => [...socialAt("office"), ...socialAt("ground")].find((item) => item.network === network)!;

describe("Rick's networks", () => {
  it("are five, each with an address that opens or none at all: nothing is made up", () => {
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
    expect(SOCIAL.youtube).toBe(OFFICE.youtube);
    // What has no address is left out of the lists that are nothing but links.
    expect(OPEN_NETWORKS).toEqual(NETWORKS.filter((id) => SOCIAL[id] !== null));
    expect(OPEN_NETWORKS.length).toBeGreaterThanOrEqual(4);
  });

  it("start a WhatsApp conversation with what the visitor would say, and add nothing to the others", () => {
    expect(socialUrl("whatsapp", "Olá, Rick! Sou a Ana & vim da sede.")).toBe(
      `https://wa.me/${OFFICE.whatsapp}?text=${encodeURIComponent("Olá, Rick! Sou a Ana & vim da sede.")}`,
    );
    expect(socialUrl("whatsapp")).toBe(`https://wa.me/${OFFICE.whatsapp}`);
    expect(socialUrl("github", "ignored")).toBe(OFFICE.github);
    for (const id of NETWORKS) if (SOCIAL[id] === null) expect(socialUrl(id, "x")).toBeNull();
  });

  it("have their words in the three languages, and something to show in the office", () => {
    for (const locale of LOCALES) {
      const { social, menu, host, interact } = DICTIONARIES[locale];
      for (const id of NETWORKS) {
        const words = social.networks[id];
        for (const text of [words.name, words.lead, words.line, words.action]) expect(text.trim().length, `${locale} ${id}`).toBeGreaterThan(2);
      }
      expect(social.soon.length).toBeGreaterThan(3);
      expect(menu.networks.length).toBeGreaterThan(3);
      expect(interact.prompts.social.length).toBeGreaterThan(2);
      // Rick's hello reads well with a name and without one.
      expect(host.hello("")).toContain("Rick");
      expect(host.hello("")).not.toMatch(/undefined|\s{2}|,\s*!/);
      expect(host.hello("Ana")).toContain("Ana");
    }
    // Six frames, six pictures of work that exists; and a still for the screen.
    expect(PHOTO_WALL_PICTURES).toHaveLength(6);
    for (const picture of PHOTO_WALL_PICTURES) expect(picture).toMatch(/^\/portfolio\/[a-z0-9-]+\.webp$/);
    expect(new Set(PHOTO_WALL_PICTURES).size).toBe(6);
    expect(SCREEN_STILL).toMatch(/^\/portfolio\/clip-[a-z]+\.webp$/);
  });
});

describe("the things that lead to them", () => {
  it("are four in the office and the phone on the reception's desk, and nowhere else", () => {
    expect(socialAt("office").map((item) => item.network)).toEqual(["github", "youtube", "instagram", "linkedin"]);
    expect(socialAt("ground").map((item) => item.network)).toEqual(["whatsapp"]);
    for (const place of PLACES) if (place !== "office" && place !== "ground") expect(socialAt(place)).toEqual([]);
    // Every network is somewhere, once.
    expect(PLACES.flatMap((place) => socialAt(place).map((item) => item.network)).sort()).toEqual([...NETWORKS].sort());
  });

  it("stand inside their rooms, on what the layout says carries them", () => {
    const { shelving } = office.furniture;
    for (const item of socialAt("office")) {
      const { box } = item;
      expect(box.x0).toBeLessThan(box.x1);
      expect(box.y0).toBeLessThan(box.y1);
      expect(box.z0).toBeLessThan(box.z1);
      expect(box.x0).toBeGreaterThan(ROOM.west);
      expect(box.x1).toBeLessThan(ROOM.east);
      expect(box.z0).toBeGreaterThanOrEqual(ROOM.back);
      expect(box.z1).toBeLessThan(ROOM.front);
      expect(box.y0).toBeGreaterThan(0.5);
      expect(box.y1).toBeLessThan(office.ceiling);
    }
    // The computer is on the desk; the screen is in the shelving, within its height.
    const desk = office.blocks.find((block) => block.id === "desk")!;
    const computer = thing("github").box;
    expect(computer.y0).toBeCloseTo(desk.height, 6);
    expect(computer.x0).toBeGreaterThan(desk.x0);
    expect(computer.x1).toBeLessThan(desk.x1);
    expect(computer.z0).toBeGreaterThan(desk.z0);
    expect(computer.z1).toBeLessThanOrEqual(desk.z1 + 0.05);
    const screen = thing("youtube");
    expect(screen.box.x0).toBeGreaterThan(shelving!.x0);
    expect(screen.box.x1).toBeLessThan(shelving!.x1);
    expect(screen.box.y1).toBeLessThan(shelving!.height);
    expect(screen.box.z1).toBeCloseTo(ROOM.back + shelving!.depth, 6);
    const [pane] = screen.panes;
    expect(pane!.x0).toBeGreaterThanOrEqual(screen.box.x0);
    expect(pane!.x1).toBeLessThanOrEqual(screen.box.x1);
    expect(pane!.y0).toBeGreaterThanOrEqual(screen.box.y0);
    expect(pane!.y1).toBeLessThanOrEqual(screen.box.y1);
    // Six square frames, none over another, clear of the bench under them and of the plate beside.
    const photos = thing("instagram");
    expect(photos.panes).toHaveLength(6);
    for (const frame of photos.panes) expect(frame.x1 - frame.x0).toBeCloseTo(frame.y1 - frame.y0, 6);
    photos.panes.forEach((a, index) => {
      for (const b of photos.panes.slice(index + 1)) {
        expect(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-6 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1e-6).toBe(false);
      }
    });
    const bench = office.blocks.find((block) => block.id === "bench-back")!;
    expect(photos.box.y0).toBeGreaterThan(bench.height + 0.6);
    expect(thing("linkedin").box.x0).toBeGreaterThan(photos.box.x1 + 0.5);
    expect(photos.box.x0).toBeGreaterThan(shelving!.x1 + 0.5);
    // The phone lies on the counter, at the end the lifts are on, and looks up.
    const { desk: counter } = HQ.reception;
    expect(RECEPTION_PHONE.face).toBe("+y");
    expect(RECEPTION_PHONE.box.y0).toBeCloseTo(counter.height, 6);
    expect(RECEPTION_PHONE.box.x0).toBeGreaterThan(0);
    expect(RECEPTION_PHONE.box.x1).toBeLessThan(counter.halfWidth);
    expect(RECEPTION_PHONE.box.z0).toBeGreaterThan(counter.backZ);
    expect(RECEPTION_PHONE.box.z1).toBeLessThan(counter.frontZ);
  });

  it("have a mark that frames them, flat the way they face", () => {
    for (const place of ["office", "ground"] as const) {
      for (const item of socialAt(place)) {
        const { mark, box, face } = item;
        if (face === "+y") {
          expect(mark.y0).toBe(mark.y1);
          expect(mark.x0).toBeLessThan(box.x0 + 0.06);
          expect(mark.z1).toBeGreaterThan(box.z1 - 0.06);
        } else {
          expect(mark.z0).toBe(mark.z1);
          expect(mark.x1 - mark.x0).toBeGreaterThan(0.3);
          expect(mark.y1 - mark.y0).toBeGreaterThan(0.3);
        }
      }
    }
  });

  it("can each be walked up to: a free spot, the thing within reach there, the way from the lifts open", () => {
    const social = PLACES.flatMap((place) => interactablesAt(place).filter((item) => item.kind === "social"));
    // One spot each, and a second for the computer: the far side of the desk.
    expect(social.map((item) => item.id).sort()).toEqual(
      ["social:github", "social:github:2", "social:instagram", "social:linkedin", "social:whatsapp", "social:youtube"].sort(),
    );
    for (const item of social) {
      const [x, y, z] = item.position;
      expect(y).toBe(floorLevel(item.place));
      expect(blockedAt(x, y, z), item.id).toEqual([]);
      expect(withinReach(item.place, x, z)?.slug, item.id).toBe(item.slug);
    }
    // Standing where one talks to somebody still offers the talk, not the thing beside it.
    const contact = interactablesAt("office").find((item) => item.kind === "contact")!;
    expect(withinReach("office", contact.position[0], contact.position[2])?.kind).toBe("contact");
    const reception = interactablesAt("ground").find((item) => item.kind === "reception")!;
    expect(withinReach("ground", reception.position[0], reception.position[2])?.kind).toBe("reception");
    // The aisle in front of the lifts is as free as it was.
    expect(blockedAt(8, office.y, -3)).toEqual([]);
    expect(blockedAt(8, office.y, -15)).toEqual([]);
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

  it("finds the thing a ray from the middle of the room goes to, and nothing through empty wall", () => {
    // A spot in the lounge's aisle from which all four are near enough to be pointed at.
    const eye = [1, office.y + 1.6, -8] as const;
    const feet = { x: 1, z: -8 };
    for (const placed of placedSocial("office")) {
      expect(Math.hypot(placed.thing.stand.x - feet.x, placed.thing.stand.z - feet.z), placed.thing.network).toBeLessThan(POINTING_RANGE);
    }
    for (const placed of placedSocial("office")) {
      const centre = placed.min.map((value, axis) => (value + placed.max[axis]!) / 2);
      const towards = centre.map((value, axis) => value - eye[axis]!) as [number, number, number];
      expect(pointedAt("office", eye, towards, feet)?.thing.network, placed.thing.network).toBe(placed.thing.network);
    }
    // Up at the ceiling, and at the west wall where only the floor's name is.
    expect(pointedAt("office", eye, [0, 1, 0], feet)).toBeNull();
    expect(pointedAt("office", eye, [-1, 0.05, 0], feet)).toBeNull();
    // On the ground the same ray finds nothing of the office, and the phone is found from the lobby.
    expect(pointedAt("ground", eye, [0, 0, -1], feet)).toBeNull();
    const [phone] = placedSocial("ground");
    const from = [phone!.thing.stand.x, floorLevel("ground") + 1.6, phone!.thing.stand.z] as const;
    const down = phone!.min.map((value, axis) => (value + phone!.max[axis]!) / 2 - from[axis]!) as [number, number, number];
    expect(pointedAt("ground", from, down, { x: from[0], z: from[2] })?.thing.network).toBe("whatsapp");
  });

  it("only from near enough to be the visitor's to use", () => {
    const photos = placedSocial("office").find((placed) => placed.thing.network === "instagram")!;
    const centre = photos.min.map((value, axis) => (value + photos.max[axis]!) / 2);
    const eye = [-13, office.y + 1.6, -2] as const;
    const towards = centre.map((value, axis) => value - eye[axis]!) as [number, number, number];
    const far = { x: eye[0], z: eye[2] };
    expect(Math.hypot(photos.thing.stand.x - far.x, photos.thing.stand.z - far.z)).toBeGreaterThan(POINTING_RANGE);
    expect(pointedAt("office", eye, towards, far)).toBeNull();
    expect(pointedAt("office", eye, towards, photos.thing.stand)?.thing.network).toBe("instagram");
  });
});

describe("their marks", () => {
  it("are unseen at rest, come up for the thing that is hot, answer a use, and then stop working", () => {
    const marks = new SocialMarks(socialAt("office"), office.y);
    expect(marks.root.children).toHaveLength(4);
    for (const mesh of marks.root.children) expect(mesh.visible).toBe(false);
    // At rest a frame changes nothing.
    marks.update(1 / 60);
    expect(marks.levelOf("github")).toBe(0);

    marks.setHot("github");
    for (let frame = 0; frame < 90; frame += 1) marks.update(1 / 60);
    expect(marks.levelOf("github")).toBe(1);
    expect(marks.levelOf("youtube")).toBe(0);
    const github = marks.root.getObjectByName("Mark:github")!;
    expect(github.visible).toBe(true);
    expect(github.scale.x).toBeCloseTo(1, 3);
    // It frames the screen, in the room's own frame.
    const computer = thing("github").mark;
    expect(github.position.x).toBeCloseTo((computer.x0 + computer.x1) / 2, 6);
    expect(github.position.y).toBeCloseTo(office.y + (computer.y0 + computer.y1) / 2, 6);

    // Used, it closes in for a moment — also a thing that was not lit.
    marks.pulse("youtube");
    marks.update(1 / 60);
    const youtube = marks.root.getObjectByName("Mark:youtube")!;
    expect(youtube.visible).toBe(true);
    expect(youtube.scale.x).toBeLessThan(1);

    marks.setHot(null);
    for (let frame = 0; frame < 240; frame += 1) marks.update(1 / 60);
    for (const mesh of marks.root.children) expect(mesh.visible).toBe(false);
    marks.dispose();
    expect(marks.root.children).toHaveLength(0);
  });

  it("lie flat on the counter for the phone", () => {
    const marks = new SocialMarks(socialAt("ground"), floorLevel("ground"));
    const phone = marks.root.getObjectByName("Mark:whatsapp")!;
    expect(phone.rotation.x).toBeCloseTo(-Math.PI / 2, 9);
    expect(phone.position.y).toBeCloseTo(floorLevel("ground") + HQ.reception.desk.height + 0.004, 6);
    marks.dispose();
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
