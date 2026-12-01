// Runs the Blender build of the floors the lifts go to, then packs them for the site.
//
//   npm run floors:build                         every floor, full quality (1024 px atlas, 192 samples)
//   npm run floors:build -- --draft              fast iteration (512 px, 40 samples)
//   npm run floors:build -- --only=projects,lab  just those floors (the others keep what they have)
//   npm run floors:build -- --preview            also render review stills into tools/world/.cache
//   npm run floors:build -- --skip-bake          geometry only (with --preview: a look at the room)
//
// Blender is found through BLENDER_PATH, the PATH, or the default Windows install folder.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const cache = join(here, ".cache");

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((arg) => !arg.includes("=")));
const only = argv.find((arg) => arg.startsWith("--only="))?.slice("--only=".length) ?? "";
const draft = flags.has("--draft");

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

mkdirSync(cache, { recursive: true });

const args = [
  "-b",
  "--factory-startup",
  "-P",
  join(here, "build_floors.py"),
  "--",
  "--layout",
  join(root, "src/game/world/layout/hq-layout.json"),
  "--floors",
  join(root, "src/game/world/layout/floors.json"),
  "--out",
  cache,
  "--res",
  draft ? "512" : "1024",
  "--samples",
  draft ? "40" : "192",
];
if (only) args.push("--only", only);
if (flags.has("--preview")) args.push("--preview");
if (flags.has("--skip-bake")) args.push("--skip-bake");

const started = Date.now();
const blender = spawnSync(findBlender(), args, { stdio: "inherit", timeout: 60 * 60 * 1000 });
if (blender.error) throw blender.error;
if (blender.status !== 0) {
  console.error(`Blender exited with code ${blender.status}`);
  process.exit(blender.status ?? 1);
}
console.log(`Blender build finished in ${((Date.now() - started) / 1000).toFixed(0)} s`);

if (!flags.has("--skip-bake")) {
  const pack = spawnSync(process.execPath, [join(here, "pack-floors.mjs")], { stdio: "inherit" });
  process.exit(pack.status ?? 1);
}
