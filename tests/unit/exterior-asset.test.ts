import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { NodeIO, type Document } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { beforeAll, describe, expect, it } from "vitest";
import { BUILDING_SURFACES, GLASS, LIGHT_ROLES, METAL, NODE, SURFACES } from "@/game/world/exterior/contract";
import manifest from "@/game/world/exterior/manifest.json";

/**
 * Checks the files that actually ship in public/ against the contract the runtime relies on
 * and against the budgets that keep the scene light. If someone swaps the GLB by hand, or
 * a pipeline change strips an attribute, this fails before a browser ever opens.
 */
const publicPath = (url: string) => resolve(process.cwd(), "public", `.${url.split("?")[0]}`);

let document: Document;

beforeAll(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  document = await io.read(publicPath(manifest.model.url));
});

describe("exterior asset", () => {
  it("is the file the manifest describes", () => {
    for (const entry of [manifest.model, manifest.lightmap.full, manifest.lightmap.half]) {
      const file = publicPath(entry.url);
      expect(existsSync(file), `${file} is missing`).toBe(true);
      expect(statSync(file).size, `${file} differs from the manifest — run npm run world:pack`).toBe(entry.bytes);
      expect(entry.url).toMatch(/\?v=[0-9a-f]{10}$/);
    }
  });

  it("has every node the runtime looks up", () => {
    const names = document.getRoot().listNodes().map((node) => node.getName());
    for (const name of Object.values(NODE)) expect(names, `node ${name}`).toContain(name);
  });

  it("names its materials after the contract and nothing else", () => {
    const names = document.getRoot().listMaterials().map((material) => material.getName()).sort();
    expect(names).toEqual([...BUILDING_SURFACES, ...LIGHT_ROLES, METAL, GLASS].sort());
  });

  it("gives every lightmapped surface normals and lightmap UVs inside the atlas", () => {
    const mesh = document.getRoot().listNodes().find((node) => node.getName() === NODE.static)!.getMesh()!;
    const surfaces = mesh.listPrimitives().map((primitive) => primitive.getMaterial()!.getName());
    expect(surfaces.sort()).toEqual([...BUILDING_SURFACES].sort());

    for (const primitive of mesh.listPrimitives()) {
      const label = primitive.getMaterial()!.getName();
      expect(primitive.getAttribute("NORMAL"), `${label} normals`).not.toBeNull();
      const uv = primitive.getAttribute("TEXCOORD_0");
      expect(uv, `${label} lightmap UVs`).not.toBeNull();
      const min = uv!.getMinNormalized([]);
      const max = uv!.getMaxNormalized([]);
      for (const value of [...min, ...max]) {
        expect(value, `${label} UV range`).toBeGreaterThanOrEqual(0);
        expect(value, `${label} UV range`).toBeLessThanOrEqual(1);
      }
    }
  });

  it("puts the door leaves where the layout says the doors are, closed", async () => {
    const { HQ } = await import("@/game/world/layout");
    const position = (name: string) =>
      document.getRoot().listNodes().find((node) => node.getName() === name)!.getTranslation();
    const left = position(NODE.doorLeft);
    const right = position(NODE.doorRight);
    expect(left[0]).toBeCloseTo(-HQ.doors.leafWidth / 2, 2);
    expect(right[0]).toBeCloseTo(HQ.doors.leafWidth / 2, 2);
    for (const door of [left, right]) {
      expect(door[1]).toBeCloseTo(HQ.podium.height, 3);
      expect(door[2]).toBeCloseTo(HQ.doors.z, 3);
    }
  });

  it("stays within the geometry and download budgets", () => {
    expect(manifest.model.triangles).toBeLessThan(20_000);
    expect(manifest.model.primitives).toBeLessThanOrEqual(24);
    expect(manifest.model.bytes).toBeLessThan(300 * 1024);
    // First visit on medium/high, and on low (half-size atlas).
    expect(manifest.model.bytes + manifest.lightmap.full.bytes).toBeLessThan(5 * 1024 * 1024);
    expect(manifest.model.bytes + manifest.lightmap.half.bytes).toBeLessThan(2 * 1024 * 1024);
  });

  it("carries the numbers the materials need", () => {
    // Every surface, the floors' own included: the one set of materials is made from this file.
    for (const name of SURFACES) {
      const albedo = (manifest.albedo as Record<string, number[]>)[name];
      expect(albedo, `${name} albedo`).toHaveLength(3);
      for (const channel of albedo!) {
        expect(channel).toBeGreaterThan(0);
        expect(channel).toBeLessThan(1);
      }
    }
    for (const role of LIGHT_ROLES) {
      expect((manifest.lightColor as Record<string, number[]>)[role], `${role} colour`).toHaveLength(3);
    }
    expect(manifest.lightmap.skyAmbient).toBeGreaterThan(0);
    expect(manifest.lightmap.half.size * 2).toBe(manifest.lightmap.full.size);
  });
});
