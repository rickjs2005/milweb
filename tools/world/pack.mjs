// Packs the Blender output for the site: Meshopt-compresses the GLB, copies the lightmaps,
// checks the asset contract and writes the manifest the runtime imports.
//
// Geometry positions stay float32 on purpose: the ground plane makes the bounding box huge,
// and quantizing against it would move walls by millimetres — enough to sink the luminaires
// that sit 6 mm proud of them. Normals and lightmap UVs are quantized (losslessly enough).
//
//   node tools/world/pack.mjs                          from the build's cache into the site
//   node tools/world/pack.mjs --from <dir> --to <dir>  a trial: from another build, into another
//                                                      folder (the manifest too), the site untouched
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
const option = (name) => (process.argv.includes(name) ? resolve(process.argv[process.argv.indexOf(name) + 1]) : null);
const trial = option("--to");
const cache = option("--from") ?? join(here, ".cache");
const publicDir = trial ?? join(root, "public/models/environments");
const manifestPath = trial ? join(trial, "manifest.json") : join(root, "src/game/world/exterior/manifest.json");

/** The contract between the 3D asset and the runtime. A replacement asset must honour it. */
const REQUIRED_NODES = ["HQ_Static", "HQ_Lights", "HQ_Glass", "HQ_Frames", "HQ_Sign", "Door_L", "Door_R"];
const LIGHTMAPPED = ["concrete", "blackstone", "paving", "terrace", "steel", "plaster", "asphalt", "water"];
const REQUIRED_MATERIALS = [
  ...LIGHTMAPPED,
  "light_cove",
  "light_interior",
  "light_line",
  "light_ground",
  "light_base",
  "light_window",
  "metal",
  "glass",
];

const fail = (message) => {
  console.error(`[pack] ${message}`);
  process.exit(1);
};

const rawGlb = join(cache, "hq-exterior.raw.glb");
const rawLightmap = join(cache, "hq-exterior-lightmap.exr");
const rawLightmapHalf = join(cache, "hq-exterior-lightmap-1k.exr");
const buildReport = join(cache, "hq-exterior.build.json");
for (const file of [rawGlb, rawLightmap, rawLightmapHalf, buildReport]) {
  if (!existsSync(file)) fail(`missing ${file} — run "npm run world:build" first`);
}
const build = JSON.parse(readFileSync(buildReport, "utf8"));

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

/** Fails the pack when a GLB breaks the contract. Run on the file that ships, not the input. */
function checkContract(doc, label) {
  const root = doc.getRoot();
  const nodeNames = root.listNodes().map((node) => node.getName());
  for (const name of REQUIRED_NODES) {
    if (!nodeNames.includes(name)) fail(`contract (${label}): node "${name}" is missing`);
  }
  const materialNames = root.listMaterials().map((material) => material.getName());
  for (const name of REQUIRED_MATERIALS) {
    if (!materialNames.includes(name)) fail(`contract (${label}): material "${name}" is missing`);
  }
  const staticMesh = root
    .listNodes()
    .find((node) => node.getName() === "HQ_Static")
    .getMesh();
  const surfaces = staticMesh.listPrimitives().map((primitive) => primitive.getMaterial()?.getName());
  for (const name of LIGHTMAPPED) {
    if (!surfaces.includes(name)) fail(`contract (${label}): HQ_Static has no "${name}" surface`);
  }
  for (const primitive of staticMesh.listPrimitives()) {
    if (!primitive.getAttribute("TEXCOORD_0")) {
      fail(`contract (${label}): "${primitive.getMaterial()?.getName()}" in HQ_Static has no lightmap UVs`);
    }
  }
}

const document = await io.read(rawGlb);
const gltfRoot = document.getRoot();
checkContract(document, "Blender output");

await document.transform(
  // Materials are identified by name: identical placeholders must not be merged.
  dedup({ keepUniqueNames: true }),
  // The lightmap UVs are not referenced by any texture in the file: keep them anyway.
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
for (const mesh of gltfRoot.listMeshes()) {
  for (const primitive of mesh.listPrimitives()) {
    primitives += 1;
    const indices = primitive.getIndices();
    triangles += (indices ? indices.getCount() : primitive.getAttribute("POSITION").getCount()) / 3;
  }
}

mkdirSync(publicDir, { recursive: true });
mkdirSync(dirname(manifestPath), { recursive: true });

const glbOut = join(publicDir, "hq-exterior.glb");
await io.write(glbOut, document);
checkContract(await io.read(glbOut), "packed file");
const lightmapOut = join(publicDir, "hq-exterior-lightmap.exr");
const lightmapHalfOut = join(publicDir, "hq-exterior-lightmap-1k.exr");
copyFileSync(rawLightmap, lightmapOut);
copyFileSync(rawLightmapHalf, lightmapHalfOut);

const describe = (file, url) => {
  const hash = createHash("sha1").update(readFileSync(file)).digest("hex").slice(0, 10);
  return { url: `${url}?v=${hash}`, bytes: statSync(file).size };
};

const manifest = {
  $comment: "Generated by tools/world/pack.mjs — do not edit. Rebuild with `npm run world:build`.",
  model: {
    ...describe(glbOut, "/models/environments/hq-exterior.glb"),
    triangles,
    primitives,
  },
  lightmap: {
    // Scene-linear irradiance / pi, half-float EXR, stored in glTF UV orientation.
    full: { ...describe(lightmapOut, "/models/environments/hq-exterior-lightmap.exr"), size: build.lightmap.resolution },
    half: {
      ...describe(lightmapHalfOut, "/models/environments/hq-exterior-lightmap-1k.exr"),
      size: build.lightmap.resolution / 2,
    },
    texelsPerMetre: Number(build.lightmap.texelsPerMetre.toFixed(2)),
    samples: build.lightmap.samples,
    skyAmbient: Number(build.skyAmbient.toFixed(5)),
    stats: build.lightmap.stats,
  },
  albedo: build.albedo,
  lightColor: build.lightColor,
  sign: build.sign,
};
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;
console.log(
  `[pack] glb ${kb(manifest.model.bytes)} (${triangles} triangles, ${primitives} draw calls) · ` +
    `lightmap ${kb(manifest.lightmap.full.bytes)} · half ${kb(manifest.lightmap.half.bytes)}`,
);
