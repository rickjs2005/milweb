import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Quaternion, Vector3, type Group, type Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, it } from "vitest";
import { CAST_MODELS, CHARACTERS, RECEPTIONIST, ROSTER_MODELS, type CharacterDefinition } from "@/data/characters";
import { cleanVisitorName, typedVisitorName, VISITOR_NAME_MAX } from "@/data/visitor";
import type { CharacterModel } from "@/game/characters/assets";
import { gestureEnvelope } from "@/game/characters/CharacterAnimator";
import { CharacterAvatar, HEAD_REACH } from "@/game/characters/CharacterAvatar";
import { CHARACTER_ASSETS, OPTIONAL_CLIPS, type CharacterModelId } from "@/game/characters/contract";
import { INDICATE } from "@/game/characters/hand";
import { GREETER_SPOT, Greeter, GREETING, regard, Welcome } from "@/game/world/lobby/Greeter";
import { HQ, type Vec3 } from "@/game/world/layout";
import { zoneAt } from "@/game/world/zones";

const DT = 1 / 60;

/** Decodes a packed character file the way the browser does. */
async function load(id: CharacterModelId): Promise<CharacterModel> {
  const asset = CHARACTER_ASSETS[id];
  const bytes = readFileSync(resolve(process.cwd(), "public", `.${asset.url.split("?")[0]}`));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "");
  return { id, asset, scene: gltf.scene, clips: gltf.animations, dispose() {} };
}

/** Where a bone points, as a rotation of the world, after the whole figure has been posed. */
function worldTurn(avatar: CharacterAvatar, name: string): Quaternion {
  avatar.root.updateMatrixWorld(true);
  return avatar.root.getObjectByName(name)!.getWorldQuaternion(new Quaternion());
}

describe("the visitor's name", () => {
  it("keeps what a name is made of, in any alphabet, and nothing else", () => {
    expect(cleanVisitorName("  Ana Clara  ")).toBe("Ana Clara");
    expect(cleanVisitorName("João d'Ávila-Souza Jr.")).toBe("João d'Ávila-Souza Jr.");
    expect(cleanVisitorName("Søren")).toBe("Søren");
    expect(cleanVisitorName("Юлия")).toBe("Юлия");
    expect(cleanVisitorName("美咲")).toBe("美咲");
    // What is not a name is dropped: markup, control characters, emoji, a line break.
    expect(cleanVisitorName('<img src=x onerror="alert(1)">')).toBe("img srcx onerroralert1");
    expect(cleanVisitorName("Rick\n\tJanuário")).toBe("Rick Januário");
    expect(cleanVisitorName("Ana 🎉")).toBe("Ana");
    expect(cleanVisitorName("{{Ana}} & ${co}")).toBe("Ana co");
  });

  it("is short, and whatever is not text is nobody", () => {
    const long = "A".repeat(80);
    expect([...cleanVisitorName(long)]).toHaveLength(VISITOR_NAME_MAX);
    // Counted in characters, not in bytes of them.
    expect([...cleanVisitorName("é".repeat(80))]).toHaveLength(VISITOR_NAME_MAX);
    for (const junk of [undefined, null, 42, {}, ["Ana"]]) expect(cleanVisitorName(junk)).toBe("");
    expect(cleanVisitorName("   ")).toBe("");
  });

  it("lets a space be typed between two names, and never one in front", () => {
    expect(typedVisitorName("Ana ")).toBe("Ana ");
    expect(typedVisitorName("Ana  ")).toBe("Ana ");
    expect(typedVisitorName(" Ana")).toBe("Ana");
    expect(cleanVisitorName(typedVisitorName("Ana "))).toBe("Ana");
  });
});

describe("the cast", () => {
  it("has one receptionist, who is nobody the visitor can be", () => {
    expect(RECEPTIONIST.name).toBe("Stephany Bernardi");
    expect(CHARACTERS.some((character) => (character.id as string) === RECEPTIONIST.id)).toBe(false);
    expect(CHARACTERS.some((character) => (character.model as string) === RECEPTIONIST.model)).toBe(false);
    expect(CHARACTER_ASSETS[RECEPTIONIST.model]).toBeDefined();
    expect(RECEPTIONIST.height).toBeGreaterThan(1.5);
    expect(RECEPTIONIST.height).toBeLessThan(1.8);
  });

  it("loads the roster's models and hers, each once", () => {
    expect([...CAST_MODELS].sort()).toEqual([...new Set([...ROSTER_MODELS, RECEPTIONIST.model])].sort());
    expect(new Set(CAST_MODELS).size).toBe(CAST_MODELS.length);
  });

  it("carries a wave and a reach of the hand in every file", () => {
    for (const model of CAST_MODELS) {
      for (const clip of OPTIONAL_CLIPS) {
        expect(CHARACTER_ASSETS[model].clips[clip]?.duration, `${model} ${clip}`).toBeGreaterThan(0.8);
      }
    }
  });
});

describe("a gesture's weight", () => {
  it("is nothing before and after, whole in the middle, and eased at both ends", () => {
    const duration = 2;
    expect(gestureEnvelope(0, duration)).toBe(0);
    expect(gestureEnvelope(duration, duration)).toBe(0);
    expect(gestureEnvelope(-1, duration)).toBe(0);
    expect(gestureEnvelope(duration / 2, duration)).toBe(1);
    const early = gestureEnvelope(0.05, duration);
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(0.3);
    // The way out is the way in, backwards.
    expect(gestureEnvelope(duration - 0.05, duration)).toBeCloseTo(early, 9);
    // A gesture shorter than two blends still rises and falls, without ever being whole for long.
    expect(gestureEnvelope(0.1, 0.2)).toBe(1);
    expect(gestureEnvelope(0.02, 0.2)).toBeLessThan(0.2);
    expect(gestureEnvelope(1, 0)).toBe(0);
  });
});

describe("a character that is looked at", () => {
  let models: Record<CharacterModelId, CharacterModel>;
  const everybody: CharacterDefinition[] = [...CHARACTERS, RECEPTIONIST];

  beforeAll(async () => {
    await MeshoptDecoder.ready;
    const loaded = await Promise.all(CAST_MODELS.map(load));
    models = Object.fromEntries(loaded.map((model) => [model.id, model])) as Record<CharacterModelId, CharacterModel>;
  });

  /** Two figures of the same person, posed alike: whatever differs between them is the look. */
  const pair = (definition: CharacterDefinition, heading: number) => {
    const still = new CharacterAvatar(models[definition.model], definition);
    const looking = new CharacterAvatar(models[definition.model], definition);
    for (const avatar of [still, looking]) avatar.setHeading(heading);
    return { still, looking };
  };
  /** Where the head now faces, given that at rest it faces where the body does. */
  const facing = (still: CharacterAvatar, looking: CharacterAvatar, heading: number) => {
    const turned = worldTurn(looking, "Head").multiply(worldTurn(still, "Head").invert());
    return new Vector3(Math.sin(heading), 0, Math.cos(heading)).applyQuaternion(turned);
  };

  it("has a neck and a head to look with, whoever they are", () => {
    for (const definition of everybody) {
      expect(new CharacterAvatar(models[definition.model], definition).canLook, definition.id).toBe(true);
    }
  });

  it("turns its head by what was asked, in its own frame: left is left whichever way it stands", () => {
    for (const definition of everybody) {
      for (const heading of [0, 1.1, Math.PI, -2.2]) {
        const { still, looking } = pair(definition, heading);
        looking.setLook(0.6, 0);
        for (let step = 0; step < 90; step += 1) {
          still.update(DT, 0);
          looking.update(DT, 0);
        }
        const forward = facing(still, looking, heading);
        const label = `${definition.id} facing ${heading}`;
        // Neck and head together have turned it 0.6 rad towards its left, and not up or down.
        expect(Math.atan2(forward.x, forward.z), label).toBeCloseTo(heading + 0.6 > Math.PI ? heading + 0.6 - 2 * Math.PI : heading + 0.6, 2);
        expect(Math.abs(forward.y), label).toBeLessThan(0.01);
      }
    }
  });

  it("tips its head down for a positive pitch and up for a negative one", () => {
    const { still, looking } = pair(RECEPTIONIST, 0.7);
    looking.setLook(0, 0.3);
    for (let step = 0; step < 90; step += 1) {
      still.update(DT, 0);
      looking.update(DT, 0);
    }
    expect(facing(still, looking, 0.7).y).toBeCloseTo(-Math.sin(0.3), 2);
    looking.setLook(0, -0.3);
    for (let step = 0; step < 90; step += 1) {
      still.update(DT, 0);
      looking.update(DT, 0);
    }
    expect(facing(still, looking, 0.7).y).toBeCloseTo(Math.sin(0.3), 2);
  });

  it("gets there over a moment, stays within what a neck can do, and comes back to rest exactly", () => {
    const { still, looking } = pair(CHARACTERS[0], 0);
    looking.setLook(5, -5);
    looking.update(DT, 0);
    expect(looking.lookNow.yaw).toBeGreaterThan(0.05);
    expect(looking.lookNow.yaw).toBeLessThan(0.3);
    for (let step = 0; step < 120; step += 1) looking.update(DT, 0);
    expect(looking.lookNow.yaw).toBeCloseTo(HEAD_REACH.yaw, 3);
    expect(looking.lookNow.pitch).toBeCloseTo(-HEAD_REACH.up, 3);

    // Back to looking ahead: after a while the head is exactly where the cycle alone puts it.
    looking.setLook(0, 0);
    for (let step = 0; step < 121; step += 1) still.update(DT, 0);
    for (let step = 0; step < 600; step += 1) {
      still.update(DT, 0);
      looking.update(DT, 0);
    }
    expect(worldTurn(looking, "Head").angleTo(worldTurn(still, "Head"))).toBeLessThan(1e-3);
  });

  it("waves once over its standing cycle, and then stands as before", () => {
    const { still, looking: waving } = pair(RECEPTIONIST, 0);
    const hands = (avatar: CharacterAvatar) => {
      avatar.root.updateMatrixWorld(true);
      const at = new Vector3();
      const height = (name: string) => (avatar.root.getObjectByName(name) as Object3D).getWorldPosition(at).y;
      return Math.max(height("WristL"), height("WristR"));
    };
    expect(waving.gesturing).toBeNull();
    expect(waving.gesture("greet")).toBe(true);
    expect(waving.gesturing).toBe("greet");

    const duration = CHARACTER_ASSETS[RECEPTIONIST.model].clips.greet!.duration;
    let highest = 0;
    for (let t = 0; t < duration - 0.1; t += DT) {
      still.update(DT, 0);
      waving.update(DT, 0);
      highest = Math.max(highest, hands(waving) - hands(still));
    }
    // A hand went up, well above where a hand hangs.
    expect(highest).toBeGreaterThan(0.25);
    expect(waving.gesturing).toBe("greet");

    for (let t = 0; t < 0.5; t += DT) {
      still.update(DT, 0);
      waving.update(DT, 0);
    }
    expect(waving.gesturing).toBeNull();
    expect(Math.abs(hands(waving) - hands(still))).toBeLessThan(0.01);
  });

  it("lets go of a gesture without a jump when the body has something else to do", () => {
    const { looking: reaching } = pair(CHARACTERS[0], 0);
    expect(reaching.gesture("interact")).toBe(true);
    for (let step = 0; step < 20; step += 1) reaching.update(DT, 0);
    reaching.dropGesture();
    expect(reaching.gesturing).toBe("interact");
    for (let step = 0; step < 20; step += 1) reaching.update(DT, 1.75);
    expect(reaching.gesturing).toBeNull();
  });

  it("holds out an open hand to either side: the palm up, the hand away from the body, the feet where they were", () => {
    for (const [gesture, side] of [["indicateLeft", 1], ["indicateRight", -1]] as const) {
      const { still, looking: showing } = pair(RECEPTIONIST, 0);
      expect(showing.learnToIndicate()).toBe(true);
      const bone = (avatar: CharacterAvatar, name: string) => {
        avatar.root.updateWorldMatrix(true, true);
        return avatar.root.getObjectByName(name)!.getWorldPosition(new Vector3());
      };
      const mark = side > 0 ? "L" : "R";
      const other = side > 0 ? "R" : "L";
      expect(showing.gesture(gesture)).toBe(true);
      for (let t = 0; t < INDICATE.seconds / 2; t += DT) {
        still.update(DT, 0);
        showing.update(DT, 0);
      }
      expect(showing.gesturing).toBe(gesture);
      const [shoulder, elbow, wrist] = [`UpperArm${mark}`, `LowerArm${mark}`, `Wrist${mark}`].map((name) => bone(showing, name)) as [Vector3, Vector3, Vector3];
      // Out to its own side, about as high as the elbow, clear of the body; never over the shoulder.
      expect((wrist.x - shoulder.x) * side).toBeGreaterThan(0.2);
      expect(wrist.y).toBeGreaterThan(elbow.y - 0.02);
      expect(wrist.y).toBeLessThan(shoulder.y);
      // The arm is turned, and not stretched.
      const [upper, fore] = [elbow.distanceTo(shoulder), wrist.distanceTo(elbow)];
      expect(upper).toBeCloseTo(bone(still, `LowerArm${mark}`).distanceTo(bone(still, `UpperArm${mark}`)), 3);
      expect(fore).toBeCloseTo(bone(still, `Wrist${mark}`).distanceTo(bone(still, `LowerArm${mark}`)), 3);
      // The other arm and the feet are at rest.
      for (const name of [`Wrist${other}`, "FootL", "FootR"]) expect(bone(showing, name).distanceTo(bone(still, name)), name).toBeLessThan(0.02);
      for (let t = 0; t < INDICATE.seconds; t += DT) {
        still.update(DT, 0);
        showing.update(DT, 0);
      }
      expect(showing.gesturing).toBeNull();
      expect(bone(showing, `Wrist${mark}`).distanceTo(bone(still, `Wrist${mark}`))).toBeLessThan(0.01);
    }
  });

  it("puts the receptionist where she can be seen, with her glasses on, and lets her wave once", () => {
    const greeter = new Greeter(models);
    expect(greeter.root.position.toArray()).toEqual([...GREETER_SPOT]);
    // The glasses go with her head.
    const head = greeter.root.getObjectByName("Head")!;
    expect(head.children.some((child) => (child as Group).isGroup)).toBe(true);
    const quiet = { eye: null, noticed: false, talking: false, looking: false, quiet: false };
    const visitor = { x: 0, y: GREETER_SPOT[1], z: -6 };
    const live = (senses: Partial<typeof quiet>, seconds: number) => {
      const made = new Set<string>();
      for (let t = 0; t < seconds; t += DT) {
        greeter.update(DT, { ...quiet, visitor, ...senses });
        if (greeter.gesturing) made.add(greeter.gesturing);
      }
      return made;
    };
    // Not looked at, she goes on with her work; looked at, she waves; looked at again, she does not.
    expect(live({}, 1.5).has("greet")).toBe(false);
    expect(live({ noticed: true }, 3).has("greet")).toBe(true);
    live({}, 3);
    expect(live({ noticed: true }, 4).has("greet")).toBe(false);
    expect(greeter.brain.waves).toBe(1);
    greeter.dispose();
  });
});

describe("how somebody who keeps a room regards a visitor", () => {
  /** Somebody at the far end of the lobby's axis, facing the doors: the office's host stands so in his. */
  const SPOT: Vec3 = [0, HQ.podium.height, HQ.reception.desk.backZ - 0.8];
  const floor = SPOT[1];
  const at = (x: number, z: number, y = floor) => regard(SPOT, 0, { x, y, z });

  it("has the receptionist on the visitors' side of her desk, at its end, out of the way from the doors", () => {
    const { desk } = HQ.reception;
    expect(GREETER_SPOT[2]).toBeGreaterThan(desk.frontZ);
    expect(Math.abs(GREETER_SPOT[0])).toBeGreaterThan(desk.halfWidth);
    expect(zoneAt(GREETER_SPOT[0], GREETER_SPOT[2])).toBe("reception");
  });

  it("finds them ahead, to the left or to the right, and level", () => {
    expect(at(0, SPOT[2] + 5).yaw).toBeCloseTo(0, 9);
    // She faces +z, so +x is on her left.
    expect(at(5, SPOT[2] + 5).yaw).toBeCloseTo(Math.PI / 4, 9);
    expect(at(-5, SPOT[2] + 5).yaw).toBeCloseTo(-Math.PI / 4, 9);
    expect(at(0, SPOT[2] + 5).pitch).toBeCloseTo(0, 9);
    // On the plaza they stand lower than her lobby: her eyes go down to them.
    expect(at(0, 20, 0).pitch).toBeGreaterThan(0);
    expect(at(0, 20, 0).pitch).toBeLessThan(0.1);
  });

  it("minds them more the nearer they are, and not at all from the plaza", () => {
    expect(at(0, SPOT[2] + GREETING.attend - 0.5).attention).toBe(1);
    expect(at(0, SPOT[2] + GREETING.notice + 0.5).attention).toBe(0);
    const mid = at(0, SPOT[2] + (GREETING.attend + GREETING.notice) / 2).attention;
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.8);
    // The doors are within what she notices; the wave waits until the visitor is well inside.
    const doors = at(0, HQ.doors.z);
    expect(doors.attention).toBeGreaterThan(0);
    expect(doors.distance).toBeGreaterThan(GREETING.greet);
    // Nowhere in the lobby is far enough to be forgotten: only having left it is.
    const { reception } = HQ;
    for (const [x, z] of [[reception.halfWidth, -0.3], [-reception.halfWidth, -0.3], [reception.halfWidth + 2.5, -6.3]] as const) {
      expect(at(x, z).distance, `${x}, ${z}`).toBeLessThan(GREETING.forget);
    }
    expect(at(0, 9).distance).toBeGreaterThan(GREETING.forget);
    // Everywhere a visitor can stand in the lobby is within what her neck and shoulders reach.
    for (const [x, z] of [[14, -6.3], [14, -10.8], [-11, -8.5], [-13, -4], [13, -4]] as const) {
      expect(Math.abs(at(x, z).yaw), `${x}, ${z}`).toBeLessThan(HEAD_REACH.yaw / 0.7);
    }
  });

  it("greets once per visit", () => {
    const welcome = new Welcome();
    expect(welcome.step(null)).toBe(false);
    expect(welcome.step(GREETING.greet + 2)).toBe(false);
    expect(welcome.step(GREETING.greet - 0.1)).toBe(true);
    expect(welcome.step(GREETING.greet - 1)).toBe(false);
    expect(welcome.step(GREETING.forget - 0.5)).toBe(false);
    expect(welcome.step(GREETING.greet - 1)).toBe(false);
    expect(welcome.step(GREETING.forget + 0.5)).toBe(false);
    expect(welcome.step(GREETING.greet - 1)).toBe(true);
    // Gone altogether (a ride upstairs), then back down beside her.
    expect(welcome.step(null)).toBe(false);
    expect(welcome.step(3)).toBe(true);
  });
});
