import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { describe, expect, it } from "vitest";
import { characterById, CHARACTERS, DEFAULT_CHARACTER, isCharacterId, ROSTER_MODELS } from "@/data/characters";
import {
  CHARACTER_ASSETS,
  CHARACTER_MODEL_IDS,
  FIGURE_MATERIAL,
  LOCOMOTION_CLIPS,
  OPTIONAL_CLIPS,
} from "@/game/characters/contract";
import { cycleRate, Locomotion } from "@/game/characters/locomotion";
import { PLAYER_MOTOR } from "@/game/player/motor";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";

const DT = 1 / 60;
const speeds = { walkSpeed: PLAYER_MOTOR.walkSpeed, runSpeed: PLAYER_MOTOR.runSpeed };

/** Holds a speed for a while and returns the state it settles in. */
function settle(locomotion: Locomotion, speed: number, seconds = 0.5) {
  for (let t = 0; t < seconds; t += DT) locomotion.update(speed, DT);
  return locomotion.state;
}

describe("Locomotion", () => {
  it("picks idle, walk and run for standing, walking and running speeds", () => {
    const locomotion = new Locomotion(speeds);
    expect(settle(locomotion, 0)).toBe("idle");
    expect(settle(locomotion, PLAYER_MOTOR.walkSpeed)).toBe("walk");
    expect(settle(locomotion, PLAYER_MOTOR.runSpeed)).toBe("run");
    expect(settle(locomotion, PLAYER_MOTOR.walkSpeed)).toBe("walk");
    expect(settle(locomotion, 0)).toBe("idle");
  });

  it("goes straight from standing to running when the speed calls for it", () => {
    const locomotion = new Locomotion(speeds);
    expect(settle(locomotion, PLAYER_MOTOR.runSpeed)).toBe("run");
    expect(settle(locomotion, 0)).toBe("idle");
  });

  it("does not chatter at the walk/run boundary", () => {
    const locomotion = new Locomotion(speeds);
    settle(locomotion, PLAYER_MOTOR.runSpeed);
    const boundary = PLAYER_MOTOR.walkSpeed + (PLAYER_MOTOR.runSpeed - PLAYER_MOTOR.walkSpeed) * 0.35;
    let changes = 0;
    let previous = locomotion.state;
    for (let i = 0; i < 600; i += 1) {
      const state = locomotion.update(boundary + (i % 2 === 0 ? 0.15 : -0.15), DT);
      if (state !== previous) changes += 1;
      previous = state;
    }
    expect(changes).toBe(0);
  });

  it("holds a new state for a moment before changing again", () => {
    const locomotion = new Locomotion(speeds);
    settle(locomotion, 0);
    locomotion.update(PLAYER_MOTOR.walkSpeed, DT);
    expect(locomotion.state).toBe("walk");
    locomotion.update(0, DT);
    expect(locomotion.state).toBe("walk");
    expect(settle(locomotion, 0)).toBe("idle");
  });
});

describe("cycleRate", () => {
  it("matches the stride to the ground covered, within sane limits", () => {
    expect(cycleRate(1.5, 1.5)).toBe(1);
    expect(cycleRate(1.8, 1.5)).toBeCloseTo(1.2, 9);
    expect(cycleRate(9, 1.5)).toBe(2);
    expect(cycleRate(0.1, 1.5)).toBe(0.7);
    expect(cycleRate(2, 0)).toBe(1);
  });
});

describe("character roster", () => {
  it("offers a real choice: different people, each with a name, a line and a height", () => {
    expect(CHARACTERS.length).toBeGreaterThanOrEqual(2);
    expect(new Set(CHARACTERS.map((character) => character.id)).size).toBe(CHARACTERS.length);
    expect(new Set(CHARACTERS.map((character) => character.name)).size).toBe(CHARACTERS.length);
    // Not one model in several coats of paint: every entry is somebody else.
    expect(new Set(CHARACTERS.map((character) => character.model)).size).toBe(CHARACTERS.length);
    for (const character of CHARACTERS) {
      // The line under the name is said in the visitor's language; the name is the same in all.
      for (const locale of LOCALES) {
        expect(DICTIONARIES[locale].characters[character.id].line.length, `${locale} ${character.id}`).toBeGreaterThan(8);
      }
      expect(character.height).toBeGreaterThan(1.5);
      expect(character.height).toBeLessThan(2);
      expect(CHARACTER_ASSETS[character.model]).toBeDefined();
    }
  });

  it("loads each model the roster needs once", () => {
    expect([...ROSTER_MODELS].sort()).toEqual([...new Set(CHARACTERS.map((character) => character.model))].sort());
    for (const model of ROSTER_MODELS) expect(CHARACTER_MODEL_IDS).toContain(model);
  });

  it("at the game's speeds, plays every stride without sliding feet", () => {
    for (const character of CHARACTERS) {
      const asset = CHARACTER_ASSETS[character.model];
      const scale = character.height / asset.height;
      for (const [clip, speed] of [["walk", PLAYER_MOTOR.walkSpeed], ["run", PLAYER_MOTOR.runSpeed]] as const) {
        const authored = asset.clips[clip]!.speed! * scale;
        // Inside the limits the rate is exactly speed / authored: stride and ground agree.
        expect(cycleRate(speed, authored), `${character.id} ${clip}`).toBeCloseTo(speed / authored, 9);
      }
    }
  });

  it("resolves ids safely", () => {
    expect(isCharacterId(DEFAULT_CHARACTER)).toBe(true);
    expect(isCharacterId("someone-else")).toBe(false);
    expect(isCharacterId(undefined)).toBe(false);
    expect(characterById(DEFAULT_CHARACTER).id).toBe(DEFAULT_CHARACTER);
  });
});

describe("character assets", () => {
  it.each(Object.entries(CHARACTER_ASSETS))("%s is the file the manifest describes and honours the contract", async (id, asset) => {
    const file = resolve(process.cwd(), "public", `.${asset.url.split("?")[0]}`);
    expect(existsSync(file), `${file} is missing — run npm run characters:pack`).toBe(true);
    expect(statSync(file).size).toBe(asset.bytes);

    await MeshoptDecoder.ready;
    const io = new NodeIO()
      .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
      .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
    const root = (await io.read(file)).getRoot();

    const clips = root.listAnimations().map((animation) => animation.getName());
    for (const clip of LOCOMOTION_CLIPS) {
      expect(clips, `${id} clip ${clip}`).toContain(clip);
      expect(asset.clips[clip]?.duration).toBeGreaterThan(0.2);
    }
    expect(asset.clips.walk?.speed).toBeGreaterThan(0);
    expect(asset.clips.run!.speed!).toBeGreaterThan(asset.clips.walk!.speed!);

    // One mesh in one material, coloured by its vertices: a single draw call, no textures.
    expect(root.listMaterials().map((material) => material.getName())).toEqual([FIGURE_MATERIAL]);
    expect(root.listTextures()).toHaveLength(0);
    expect(root.listSkins()).toHaveLength(1);
    const primitives = root.listMeshes().flatMap((mesh) => mesh.listPrimitives());
    expect(primitives).toHaveLength(1);
    expect(primitives[0]!.listSemantics()).toContain("COLOR_0");
    expect(asset.drawCalls).toBe(1);

    // Only the clips the game names: the rest of a library file's animations stay behind.
    for (const clip of clips) expect([...LOCOMOTION_CLIPS, ...OPTIONAL_CLIPS]).toContain(clip);

    expect(asset.triangles).toBeLessThanOrEqual(30_000);
    expect(asset.bytes).toBeLessThan(300 * 1024);
    expect(asset.height).toBeGreaterThan(0);
    // Feet on the ground in the idle pose, within 1% of the height.
    expect(Math.abs(asset.feetY)).toBeLessThan(asset.height * 0.01);
    expect(asset.credit).toMatch(/CC0/);
  });

  it("has no stand-in left: nothing on the roster is flagged provisional", () => {
    for (const character of CHARACTERS) expect(CHARACTER_ASSETS[character.model].provisional).toBe(false);
  });
});
