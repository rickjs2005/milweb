// Builds the tokens of metal the office shows: the logos of Rick's networks (they turn on his
// desk) and of the tools he works with (they stand in the shelving, as trophies do).
//
//   npm run icons:build
//
// Blender gives each flat logo a thickness (build_icons.py); this script then packs the lot
// into one file, public/models/props/icons.glb, and writes the manifest the runtime imports.
// A logo enters the building through ICONS below: its name in the game, and the file it is
// drawn in. Who shows which is not decided here (src/data/social.ts, src/data/stack.ts).
//
// Blender is found through BLENDER_PATH, the PATH, or the default Windows install folder.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const cache = join(root, "tools/world/.cache/icons");
const outFile = join(root, "public/models/props/icons.glb");
const manifestPath = join(root, "src/game/world/office/icons.json");

// Every source is a file of Simple Icons 9.21.0 (CC0 1.0): see source/README.md. The logos
// themselves remain the marks of whoever owns them; they are shown here to say "this network"
// and "this tool", which is what they are for.
const SOURCE = "source/simple-icons";
const ICONS = [
  { id: "github", file: "github.svg" },
  { id: "youtube", file: "youtube.svg" },
  { id: "instagram", file: "instagram.svg" },
  { id: "whatsapp", file: "whatsapp.svg" },
  { id: "linkedin", file: "linkedin.svg" },
  { id: "python", file: "python.svg" },
  { id: "fastapi", file: "fastapi.svg" },
  { id: "django", file: "django.svg" },
  { id: "postgresql", file: "postgresql.svg" },
  { id: "react", file: "react.svg" },
  { id: "typescript", file: "typescript.svg" },
  { id: "aws", file: "amazonaws.svg" },
  { id: "docker", file: "docker.svg" },
];

function fail(message) {
  console.error(`[icons] ${message}`);
  process.exit(1);
}

function findBlender() {
  const candidates = [
    process.env.BLENDER_PATH,
    "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe",
    "/Applications/Blender.app/Contents/MacOS/Blender",
    "blender",
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (candidate === "blender" || existsSync(candidate)) return candidate;
  }
  throw new Error("Blender not found. Set BLENDER_PATH to the blender executable.");
}

for (const icon of ICONS) {
  if (!existsSync(join(here, SOURCE, icon.file))) fail(`${icon.id}: ${SOURCE}/${icon.file} is not there`);
}

mkdirSync(cache, { recursive: true });
mkdirSync(dirname(outFile), { recursive: true });
const raw = join(cache, "icons-raw.glb");

const blender = spawnSync(
  findBlender(),
  [
    "-b",
    "--factory-startup",
    "-P",
    join(here, "build_icons.py"),
    "--",
    "--source",
    join(here, SOURCE),
    "--out",
    raw,
    "--scratch",
    join(cache, "framed"),
    "--icons",
    // The file a logo is drawn in, and the name it goes by in the game.
    ICONS.map((icon) => `${icon.file.replace(/\.svg$/, "")}:${icon.id}`).join(","),
  ],
  { stdio: "inherit", timeout: 10 * 60 * 1000 },
);
if (blender.error) throw blender.error;
if (blender.status !== 0) fail(`Blender exited with code ${blender.status}`);

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

const document = await io.read(raw);
const gltf = document.getRoot();
await document.transform(dedup({ keepUniqueNames: true }), weld(), prune({ keepAttributes: true }));

// What the runtime is told about each token: how many triangles, and how much of its square
// the logo fills (a wide logo is short; whoever stands it on something needs to know).
const icons = {};
let total = 0;
for (const icon of ICONS) {
  const node = gltf.listNodes().find((candidate) => candidate.getName() === icon.id);
  const mesh = node?.getMesh();
  if (!mesh) fail(`${icon.id}: Blender's file has no mesh by that name`);
  const [primitive, ...others] = mesh.listPrimitives();
  if (!primitive || others.length > 0) fail(`${icon.id}: expected one primitive`);
  const position = primitive.getAttribute("POSITION");
  if (!primitive.getAttribute("NORMAL")) fail(`${icon.id}: no normals`);
  const min = position.getMin([0, 0, 0]);
  const max = position.getMax([0, 0, 0]);
  const triangles = (primitive.getIndices()?.getCount() ?? position.getCount()) / 3;
  total += triangles;
  const round = (value) => Math.round(value * 1000) / 1000;
  icons[icon.id] = {
    triangles,
    // Edges of the logo in its own square, which runs from -0.5 to 0.5 both ways.
    x: [round(min[0]), round(max[0])],
    y: [round(min[1]), round(max[1])],
    depth: round(max[2] - min[2]),
  };
  if (max[0] - min[0] > 1.01 || max[1] - min[1] > 1.01) fail(`${icon.id}: the logo is larger than its square`);
}
if (gltf.listMeshes().length !== ICONS.length) fail(`the file holds ${gltf.listMeshes().length} meshes, not ${ICONS.length}`);

await document.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await io.write(outFile, document);

const bytes = statSync(outFile).size;
const hash = createHash("sha1").update(readFileSync(outFile)).digest("hex").slice(0, 10);
const manifest = {
  $comment: "Generated by tools/icons/build.mjs — do not edit. Rebuild with `npm run icons:build`.",
  url: `/models/props/icons.glb?v=${hash}`,
  bytes,
  triangles: total,
  credit: "Logos drawn by Simple Icons 9.21.0 — CC0 1.0; each remains the mark of its owner",
  icons,
};
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`[icons] ${ICONS.length} tokens, ${total} triangles, ${(bytes / 1024).toFixed(0)} KB -> ${outFile}`);
