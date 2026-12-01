// Packs character sources into public/models/characters and writes the manifest the
// runtime imports. Run with `npm run characters:pack`.
//
// A character enters the game through this file: add an entry to CHARACTERS that maps the
// source's own clip names onto the contract (src/game/characters/contract.ts) and says what
// colour each of its materials is to be. The script keeps only the mapped clips, bakes the
// colours into the vertices and joins everything that shares a skeleton into one mesh — a
// whole character is then a single draw call with no textures — compresses the file with
// Meshopt, and finally loads the result with three.js to measure what the runtime needs to
// know: standing height and the ground speed each locomotion cycle was animated for (so
// feet do not slide).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, joinPrimitives, meshopt, prune, resample } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { AnimationMixer, Box3, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const outDir = join(root, "public/models/characters");
const manifestPath = join(root, "src/game/characters/manifest.json");

const REQUIRED_CLIPS = ["idle", "walk", "run"];
const FIGURE = "figure";

// Scene-linear colours. Clothes follow the site's palette — paper, ink, and the signal colour on
// the feet only — so the two visitors belong to the building they walk into.
const PAPER = [0.46, 0.45, 0.42];
const INK = [0.022, 0.023, 0.026];
const SIGNAL = [0.86, 0.11, 0.0]; // the interface's orange, a little under full strength: it is leather, not a lamp
const SOLE = [0.5, 0.49, 0.46];
const DARK_HAIR = [0.035, 0.022, 0.014];
/** Leaves a material the colour its author gave it. */
const KEEP = null;

// Both come from Quaternius's modular people packs and share one skeleton and one clip list.
const MODULAR_CLIPS = {
  idle: "CharacterArmature|Idle_Neutral",
  walk: "CharacterArmature|Walk",
  run: "CharacterArmature|Run",
  greet: "CharacterArmature|Wave",
  interact: "CharacterArmature|Interact",
};
// Node names as three.js sees them (it strips dots): used to measure stride speed.
const MODULAR_FEET = ["FootL", "FootR"];

const CHARACTERS = [
  {
    id: "casual-man",
    source: "source/quaternius-casual-man/Casual.glb",
    credit: "Casual man from the Ultimate Modular Men Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      LightBrown: PAPER, // T-shirt
      LightBlue: INK, // jeans
      Red_Dark: SIGNAL, // trainers
      White: SOLE,
      Skin: KEEP,
      Skin_Darker: KEEP,
      Eyebrows: KEEP,
      Eye: KEEP,
      Hair: KEEP,
    },
    feet: MODULAR_FEET,
  },
  {
    id: "casual-woman",
    source: "source/quaternius-casual-woman/Casual.glb",
    credit: "Casual woman from the Ultimate Modular Women Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      White: INK, // top
      Orange: PAPER, // trousers
      Grey: SIGNAL, // shoes
      Skin: KEEP,
      Hair_Blond: KEEP,
      Hair_Brown: KEEP,
      Brown: KEEP,
    },
    feet: MODULAR_FEET,
  },
  // Not a visitor: the receptionist. A dress the colour of the site's paper, so that she stands
  // out against the dark stone behind the desk, and the one colour as a belt.
  {
    id: "dress-woman",
    source: "source/quaternius-dress-woman/Dress.glb",
    credit: "Woman in a dress from the Ultimate Modular Women Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      LimeGreen: PAPER, // dress
      Gold: SIGNAL, // belt
      Red: DARK_HAIR, // hair, done up, and the shoes
      Skin: KEEP,
      Brown: KEEP, // eyes and eyebrows
    },
    feet: MODULAR_FEET,
  },
];

const fail = (message) => {
  console.error(`[characters] ${message}`);
  process.exit(1);
};

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

/** True when two skins pose the same joints from the same bind pose. */
function sameSkeleton(a, b) {
  const jointsA = a.listJoints();
  const jointsB = b.listJoints();
  if (jointsA.length !== jointsB.length || jointsA.some((joint, index) => joint !== jointsB[index])) return false;
  const bindA = a.getInverseBindMatrices()?.getArray();
  const bindB = b.getInverseBindMatrices()?.getArray();
  if (!bindA || !bindB || bindA.length !== bindB.length) return false;
  return bindA.every((value, index) => Math.abs(value - bindB[index]) < 1e-5);
}

/**
 * Colour moves from materials to vertices, and every part hung on the same skeleton becomes
 * one primitive of one mesh.
 */
function unifyFigure(document, character) {
  const gltfRoot = document.getRoot();
  const figure = document
    .createMaterial(FIGURE)
    .setBaseColorFactor([1, 1, 1, 1])
    .setMetallicFactor(0)
    .setRoughnessFactor(0.8);

  const seen = new Set();
  for (const mesh of gltfRoot.listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const name = primitive.getMaterial()?.getName() ?? "";
      if (!(name in character.colours)) {
        fail(`${character.id}: material "${name}" is not listed in the entry's colours (give it one, or KEEP)`);
      }
      seen.add(name);
      const [r, g, b] = character.colours[name] ?? primitive.getMaterial().getBaseColorFactor();
      const count = primitive.getAttribute("POSITION").getCount();
      // 16 bits: the darkest cloth is 2% reflectance, where 8 bits would have six steps.
      const colours = new Uint16Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        colours[i * 3] = Math.round(Math.min(1, r) * 65535);
        colours[i * 3 + 1] = Math.round(Math.min(1, g) * 65535);
        colours[i * 3 + 2] = Math.round(Math.min(1, b) * 65535);
      }
      const accessor = document.createAccessor().setType("VEC3").setArray(colours).setNormalized(true);
      primitive.setAttribute("COLOR_0", accessor);
      primitive.setAttribute("TEXCOORD_0", null);
      primitive.setMaterial(figure);
    }
  }
  for (const name of Object.keys(character.colours)) {
    if (!seen.has(name)) fail(`${character.id}: the entry colours "${name}", which the file does not have`);
  }

  // Parts are separate skinned nodes over the same bones: fold them into the first.
  const skinned = gltfRoot.listNodes().filter((node) => node.getMesh() && node.getSkin());
  const [first, ...rest] = skinned;
  if (!first) fail(`${character.id}: no skinned mesh`);
  for (const node of rest) {
    if (!sameSkeleton(first.getSkin(), node.getSkin())) fail(`${character.id}: "${node.getName()}" hangs on another skeleton`);
    const [a, b] = [first.getMatrix(), node.getMatrix()];
    if (a.some((value, index) => Math.abs(value - b[index]) > 1e-6)) {
      fail(`${character.id}: "${node.getName()}" is placed differently from "${first.getName()}"`);
    }
    for (const primitive of node.getMesh().listPrimitives()) first.getMesh().addPrimitive(primitive);
    node.dispose();
  }
  const mesh = first.getMesh();
  const parts = mesh.listPrimitives();
  const joined = joinPrimitives(parts);
  for (const part of parts) {
    mesh.removePrimitive(part);
    part.dispose();
  }
  mesh.addPrimitive(joined);
  first.setName("Figure");
  mesh.setName("Figure");
}

/** Loads a packed GLB the way the browser will, and measures it. */
async function measure(file, character) {
  const bytes = readFileSync(file);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "");
  const scene = gltf.scene;
  const mixer = new AnimationMixer(scene);
  const clipByName = Object.fromEntries(gltf.animations.map((clip) => [clip.name, clip]));

  const pose = (name, time) => {
    mixer.stopAllAction();
    const action = mixer.clipAction(clipByName[name]);
    action.play();
    mixer.setTime(time);
    scene.updateMatrixWorld(true);
  };

  // Standing size, in the idle pose.
  pose("idle", 0);
  const bounds = new Box3();
  const box = new Box3();
  let drawCalls = 0;
  scene.traverse((object) => {
    if (!object.isMesh) return;
    drawCalls += 1;
    if (object.material.name !== FIGURE) fail(`${character.id}: packed mesh wears "${object.material.name}"`);
    if (!object.geometry.getAttribute("color")) fail(`${character.id}: packed mesh has no vertex colours`);
    if (object.isSkinnedMesh) {
      object.computeBoundingBox();
      box.copy(object.boundingBox).applyMatrix4(object.matrixWorld);
    } else {
      object.geometry.computeBoundingBox();
      box.copy(object.geometry.boundingBox).applyMatrix4(object.matrixWorld);
    }
    bounds.union(box);
  });

  // Ground speed of a locomotion cycle: while a foot is planted it moves backwards, relative
  // to the body, at exactly the speed the body is meant to travel.
  const feet = character.feet.map((name) => scene.getObjectByName(name));
  if (feet.some((foot) => !foot)) fail(`${character.id}: foot nodes ${character.feet.join(", ")} not found`);
  const strideSpeed = (name) => {
    const clip = clipByName[name];
    const steps = 120;
    const position = new Vector3();
    const samples = feet.map(() => []);
    for (let i = 0; i <= steps; i += 1) {
      pose(name, (clip.duration * i) / steps);
      feet.forEach((foot, index) => samples[index].push(foot.getWorldPosition(position).clone()));
    }
    const dt = clip.duration / steps;
    const planted = [];
    for (const track of samples) {
      const heights = track.map((p) => p.y);
      const low = Math.min(...heights);
      const range = Math.max(...heights) - low;
      for (let i = 1; i < track.length; i += 1) {
        const onGround = track[i].y - low < range * 0.12 && track[i - 1].y - low < range * 0.12;
        const backwards = (track[i - 1].z - track[i].z) / dt;
        if (onGround && backwards > 0) planted.push(backwards);
      }
    }
    if (planted.length === 0) fail(`${character.id}: could not find a planted foot in "${name}"`);
    planted.sort((a, b) => a - b);
    return planted[Math.floor(planted.length / 2)];
  };

  const clips = {};
  for (const clip of gltf.animations) {
    clips[clip.name] = { duration: Number(clip.duration.toFixed(4)) };
  }
  for (const name of ["walk", "run"]) clips[name].speed = Number(strideSpeed(name).toFixed(4));

  return {
    drawCalls,
    height: Number((bounds.max.y - bounds.min.y).toFixed(4)),
    feetY: Number(bounds.min.y.toFixed(4)),
    radius: Number((Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) / 2).toFixed(4)),
    clips,
  };
}

mkdirSync(outDir, { recursive: true });
mkdirSync(dirname(manifestPath), { recursive: true });
const manifest = {
  $comment: "Generated by tools/characters/pack.mjs — do not edit. Rebuild with `npm run characters:pack`.",
  characters: {},
};

for (const character of CHARACTERS) {
  const document = await io.read(join(here, character.source));
  const gltfRoot = document.getRoot();

  // Clips: keep what the contract names, under the contract's names. Source names are compared
  // trimmed: exporters leave stray spaces in them.
  const wanted = new Map(Object.entries(character.clips).map(([contract, source]) => [source.trim(), contract]));
  for (const animation of gltfRoot.listAnimations()) {
    const contractName = wanted.get(animation.getName().trim());
    if (contractName) {
      animation.setName(contractName);
      continue;
    }
    // Channels and samplers first: left behind, they keep every keyframe of the dropped clip
    // in the file (it was twice its size until this was noticed).
    for (const channel of animation.listChannels()) channel.dispose();
    for (const sampler of animation.listSamplers()) sampler.dispose();
    animation.dispose();
  }
  const clipNames = gltfRoot.listAnimations().map((animation) => animation.getName());
  for (const name of Object.keys(character.clips)) {
    if (!clipNames.includes(name)) fail(`${character.id}: clip "${character.clips[name]}" (${name}) is not in the file`);
  }
  for (const name of REQUIRED_CLIPS) {
    if (!clipNames.includes(name)) fail(`${character.id}: required clip "${name}" is missing`);
  }

  unifyFigure(document, character);

  await document.transform(
    dedup({ keepUniqueNames: true }),
    prune({ keepAttributes: true }),
    resample(),
    // Twelve bits of colour: the default eight would give the darkest cloth six steps.
    meshopt({ encoder: MeshoptEncoder, level: "medium", quantizeColor: 12 }),
  );

  let triangles = 0;
  for (const mesh of gltfRoot.listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const indices = primitive.getIndices();
      triangles += (indices ? indices.getCount() : primitive.getAttribute("POSITION").getCount()) / 3;
    }
  }

  const file = join(outDir, `${character.id}.glb`);
  await io.write(file, document);
  const measured = await measure(file, character);
  const hash = createHash("sha1").update(readFileSync(file)).digest("hex").slice(0, 10);

  manifest.characters[character.id] = {
    url: `/models/characters/${character.id}.glb?v=${hash}`,
    bytes: statSync(file).size,
    triangles,
    provisional: character.provisional,
    credit: character.credit,
    ...measured,
  };
  console.log(
    `[characters] ${character.id}: ${(statSync(file).size / 1024).toFixed(0)} KB, ${triangles} triangles, ` +
      `${measured.drawCalls} draw call(s), height ${measured.height}, walk ${measured.clips.walk.speed}/s, ` +
      `run ${measured.clips.run.speed}/s (native units)`,
  );
}

// Files of characters that left the roster would otherwise keep being deployed.
const packed = new Set(CHARACTERS.map((character) => `${character.id}.glb`));
for (const name of readdirSync(outDir)) {
  if (name.endsWith(".glb") && !packed.has(name)) {
    unlinkSync(join(outDir, name));
    console.log(`[characters] removed ${name} (no longer in the roster)`);
  }
}

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
