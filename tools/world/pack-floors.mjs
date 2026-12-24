// Packs the floors for the site: Meshopt-compresses each GLB, copies its lightmaps, checks the
// asset contract and writes the one manifest the runtime imports. Every floor the layout names
// must have been built: a manifest with a floor missing would be a lift with a button to nowhere.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, prune, quantize, reorder } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const cache = join(here, ".cache");
const publicDir = join(root, "public/models/environments");
const manifestPath = join(root, "src/game/world/floors/manifest.json");
const layout = JSON.parse(readFileSync(join(root, "src/game/world/layout/floors.json"), "utf8"));

/** What a floor's GLB may contain. The runtime matches materials by name. */
const SURFACES = ["concrete", "blackstone", "paving", "terrace", "steel", "plaster", "asphalt", "water", "rug", "wood", "felt"];
const LIGHTS = ["light_cove", "light_interior", "light_line", "light_ground", "light_window"];
const KNOWN = new Set([...SURFACES, ...LIGHTS, "metal", "glass"]);
const NODES = new Set(["Floor_Static", "Floor_Lights", "Floor_Glass", "Floor_Frames"]);

const fail = (message) => {
  console.error(`[pack] ${message}`);
  process.exit(1);
};

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

function checkContract(doc, label) {
  const gltf = doc.getRoot();
  const names = gltf.listNodes().map((node) => node.getName());
  for (const required of ["Floor_Static", "Floor_Lights"]) {
    if (!names.includes(required)) fail(`contract (${label}): node "${required}" is missing`);
  }
  for (const name of names) {
    if (!NODES.has(name)) fail(`contract (${label}): unexpected node "${name}"`);
  }
  for (const material of gltf.listMaterials()) {
    if (!KNOWN.has(material.getName())) fail(`contract (${label}): unknown material "${material.getName()}"`);
  }
  const staticMesh = gltf
    .listNodes()
    .find((node) => node.getName() === "Floor_Static")
    .getMesh();
  for (const primitive of staticMesh.listPrimitives()) {
    const name = primitive.getMaterial()?.getName();
    if (!SURFACES.includes(name)) fail(`contract (${label}): Floor_Static carries "${name}", which is not a surface`);
    if (!primitive.getAttribute("TEXCOORD_0")) fail(`contract (${label}): "${name}" has no lightmap UVs`);
  }
}

const describe = (file, url) => {
  const hash = createHash("sha1").update(readFileSync(file)).digest("hex").slice(0, 10);
  return { url: `${url}?v=${hash}`, bytes: statSync(file).size };
};

mkdirSync(publicDir, { recursive: true });
mkdirSync(dirname(manifestPath), { recursive: true });

const floors = {};
let shared = null;
for (const spec of layout.floors) {
  const id = spec.id;
  const rawGlb = join(cache, `floor-${id}.raw.glb`);
  const rawFull = join(cache, `floor-${id}-lightmap.exr`);
  const rawHalf = join(cache, `floor-${id}-lightmap-half.exr`);
  const reportPath = join(cache, `floor-${id}.build.json`);
  for (const file of [rawGlb, rawFull, rawHalf, reportPath]) {
    if (!existsSync(file)) fail(`missing ${file} — run "npm run floors:build" first`);
  }
  const build = JSON.parse(readFileSync(reportPath, "utf8"));

  const document = await io.read(rawGlb);
  checkContract(document, `${id}, Blender output`);
  await document.transform(
    dedup({ keepUniqueNames: true }),
    prune({ keepAttributes: true }),
    reorder({ encoder: MeshoptEncoder, level: "medium" }),
    quantize({ pattern: /^(NORMAL|TEXCOORD_\d+)$/, quantizeNormal: 10, quantizeTexcoord: 16 }),
  );
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

  let triangles = 0;
  let primitives = 0;
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      primitives += 1;
      const indices = primitive.getIndices();
      triangles += (indices ? indices.getCount() : primitive.getAttribute("POSITION").getCount()) / 3;
    }
  }

  const glbOut = join(publicDir, `floor-${id}.glb`);
  await io.write(glbOut, document);
  checkContract(await io.read(glbOut), `${id}, packed file`);
  const fullOut = join(publicDir, `floor-${id}-lightmap.exr`);
  const halfOut = join(publicDir, `floor-${id}-lightmap-half.exr`);
  copyFileSync(rawFull, fullOut);
  copyFileSync(rawHalf, halfOut);

  floors[id] = {
    level: build.level,
    model: { ...describe(glbOut, `/models/environments/floor-${id}.glb`), triangles, primitives },
    lightmap: {
      full: { ...describe(fullOut, `/models/environments/floor-${id}-lightmap.exr`), size: build.lightmap.resolution },
      half: {
        ...describe(halfOut, `/models/environments/floor-${id}-lightmap-half.exr`),
        size: build.lightmap.resolution / 2,
      },
      texelsPerMetre: Number(build.lightmap.texelsPerMetre.toFixed(2)),
      samples: build.lightmap.samples,
    },
  };
  shared ??= { skyAmbient: Number(build.skyAmbient.toFixed(5)), albedo: build.albedo, lightColor: build.lightColor };

  const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;
  console.log(
    `[pack] ${id.padEnd(9)} glb ${kb(floors[id].model.bytes)} (${triangles} triangles, ${primitives} draw calls) · ` +
      `lightmap ${kb(floors[id].lightmap.full.bytes)} · half ${kb(floors[id].lightmap.half.bytes)}`,
  );
}

const manifest = {
  $comment: "Generated by tools/world/pack-floors.mjs — do not edit. Rebuild with `npm run floors:build`.",
  ...shared,
  floors,
};
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
