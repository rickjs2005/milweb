// Runs the Blender build of the exterior, then packs the result for the site.
//
//   npm run world:build                     full quality (2048 px atlas, 192 samples)
//   npm run world:build -- --draft          fast iteration (1024 px, 48 samples)
//   npm run world:build -- --preview        also render review stills into tools/world/.cache
//   npm run world:build -- --skip-bake      geometry only (with --preview: massing check)
//   npm run world:build -- --reuse-bake     redo only the atlas clean-up from the cached raw bake
//
// Blender is found through BLENDER_PATH, the PATH, or the default Windows install folder.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const cache = join(here, ".cache");
const layout = join(root, "src/game/world/layout/hq-layout.json");

const flags = new Set(process.argv.slice(2));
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
  join(here, "build_exterior.py"),
  "--",
  "--layout",
  layout,
  "--out",
  cache,
  "--res",
  draft ? "1024" : "2048",
  "--samples",
  draft ? "48" : "192",
];
if (flags.has("--preview")) args.push("--preview");
if (flags.has("--skip-bake")) args.push("--skip-bake");
if (flags.has("--reuse-bake")) args.push("--reuse-bake");

const started = Date.now();
const blender = spawnSync(findBlender(), args, { stdio: "inherit", timeout: 45 * 60 * 1000 });
if (blender.error) throw blender.error;
if (blender.status !== 0) {
  console.error(`Blender exited with code ${blender.status}`);
  process.exit(blender.status ?? 1);
}
console.log(`Blender build finished in ${((Date.now() - started) / 1000).toFixed(0)} s`);

if (!flags.has("--skip-bake")) {
  const pack = spawnSync(process.execPath, [join(here, "pack.mjs")], { stdio: "inherit" });
  process.exit(pack.status ?? 1);
}
