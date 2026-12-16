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
import { dedup, joinPrimitives, mergeDocuments, meshopt, prune, resample } from "@gltf-transform/functions";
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
const GRAPHITE = [0.05, 0.051, 0.056];
const BLACK_HAIR = [0.014, 0.011, 0.01];
/** Leaves a material the colour its author gave it. */
const KEEP = null;
// The guides of the departments (15 Dec 2026): a charcoal like a tailored jacket, a white like a
// lab's, and the hair and skin of four different people.
const CHARCOAL = [0.04, 0.041, 0.047];
const LAB_WHITE = [0.6, 0.6, 0.58];
const CHESTNUT = [0.085, 0.032, 0.014];
const COPPER = [0.3, 0.085, 0.026];
const COPPER_DEEP = [0.11, 0.032, 0.011];
const SILVER = [0.3, 0.3, 0.29];
const SILVER_BROWS = [0.16, 0.16, 0.155];
const SKIN_WARM = [0.36, 0.2, 0.11];
const SKIN_DEEP = [0.15, 0.08, 0.045];
// The specialists (16 Dec 2026): a mid grey for a hoodie.
const SLATE = [0.13, 0.13, 0.135];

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
  // Not a visitor either: the figure that stands for Rick in his office. The pack is modular —
  // one skeleton, four parts that swap — so he is the casual man's body (a T-shirt, as in the
  // picture of him the light site shows) with the head of the man in the hoodie: short dark
  // hair, and not the face of the man a visitor can walk in as. A black T-shirt, graphite
  // trousers, pale trainers. It is a stand-in of his build and dress, not a likeness.
  {
    id: "tee-man",
    source: "source/quaternius-casual-man/Casual.glb",
    swap: [{ source: "source/quaternius-hoodie-man/Hoodie.glb", part: "Casual_Head", replaces: "Casual2_Head" }],
    credit: "Casual man with the head of the man in a hoodie, both from the Ultimate Modular Men Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      LightBrown: INK, // T-shirt
      LightBlue: GRAPHITE, // trousers
      Red_Dark: PAPER, // trainers
      White: SOLE,
      Skin: KEEP,
      Eyebrows: BLACK_HAIR,
      Eye: KEEP,
      Hair: BLACK_HAIR,
    },
    feet: MODULAR_FEET,
  },
  // The guides of the departments (15 Dec 2026): one for each floor nobody receives on. Nobody
  // plays them, and each is a person of their own, put together from the same modular packs —
  // not a visitor, not the receptionist, not the figure that stands for Rick. What they hold
  // (a tablet, headphones, glasses, a sketchbook) is drawn by the game, not packed here.
  //
  // Sofia, the Projects floor's project manager: the casual woman's body in a charcoal top and
  // black trousers, with the head of the woman in the dress (her hair up), chestnut.
  {
    id: "sofia",
    source: "source/quaternius-casual-woman/Casual.glb",
    swap: [{ source: "source/quaternius-dress-woman/Dress.glb", part: "Formad_Head", replaces: "Casual_Head" }],
    credit: "Casual woman with the head of the woman in a dress, both from the Ultimate Modular Women Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      White: CHARCOAL, // top
      Orange: INK, // trousers
      Grey: PAPER, // shoes
      Skin: SKIN_WARM,
      Red: CHESTNUT, // hair, done up
      Brown: KEEP, // eyes and eyebrows
    },
    feet: MODULAR_FEET,
  },
  // Andre, the media floor's director: the man in the hoodie, all in black, the one colour on his
  // trainers.
  {
    id: "andre",
    source: "source/quaternius-hoodie-man/Hoodie.glb",
    credit: "Man in a hoodie from the Ultimate Modular Men Pack by Quaternius — CC0 1.0",
    // His body was exported 6.6 mm higher than his other parts, and its bind pose moved to match
    // (7e-5): noise of the export, not another skeleton. Joined, it sits where the rest does.
    slack: { bind: 1e-4, place: 0.01 },
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      Purple: INK, // hoodie
      LightBlue: GRAPHITE, // trousers
      White: SIGNAL, // trainers
      Skin: SKIN_DEEP,
      Eyebrows: BLACK_HAIR,
      Eye: KEEP,
      Hair: BLACK_HAIR,
    },
    feet: MODULAR_FEET,
  },
  // Leon, the Lab's researcher: the hoodie as a white lab jacket, with the casual man's head,
  // silver-haired.
  {
    id: "leon",
    source: "source/quaternius-hoodie-man/Hoodie.glb",
    swap: [{ source: "source/quaternius-casual-man/Casual.glb", part: "Casual2_Head", replaces: "Casual_Head" }],
    slack: { bind: 1e-4, place: 0.01 }, // the hoodie's body, as Andre's
    credit: "Man in a hoodie with the head of the casual man, both from the Ultimate Modular Men Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      Purple: LAB_WHITE, // jacket
      LightBlue: GRAPHITE, // trousers
      White: INK, // trainers
      Skin: KEEP,
      Skin_Darker: KEEP,
      Eyebrows: SILVER_BROWS,
      Eye: KEEP,
      Hair: SILVER,
    },
    feet: MODULAR_FEET,
  },
  // Maya, the sketch room's creative director: the dress in black with the one colour as a belt,
  // and the casual woman's head, her hair loose, copper.
  {
    id: "maya",
    source: "source/quaternius-dress-woman/Dress.glb",
    swap: [{ source: "source/quaternius-casual-woman/Casual.glb", part: "Casual_Head", replaces: "Formad_Head" }],
    credit: "Woman in a dress with the head of the casual woman, both from the Ultimate Modular Women Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      LimeGreen: INK, // dress
      Gold: SIGNAL, // belt
      Red: INK, // shoes
      Skin: KEEP,
      Brown: KEEP, // eyes and eyebrows
      Hair_Blond: COPPER,
      Hair_Brown: COPPER_DEEP,
    },
    feet: MODULAR_FEET,
  },
  // The specialists of the departments (16 Dec 2026): one on each of those floors, answering to its
  // director. Again the same packs, again a person of their own — and not the director of their
  // floor, so that the two are told apart across the room.
  //
  // Caio, the Projects floor's developer: the man in the hoodie, the hoodie a mid grey, brown-haired.
  {
    id: "caio",
    source: "source/quaternius-hoodie-man/Hoodie.glb",
    credit: "Man in a hoodie from the Ultimate Modular Men Pack by Quaternius — CC0 1.0",
    slack: { bind: 1e-4, place: 0.01 }, // the hoodie's body, as Andre's
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      Purple: SLATE, // hoodie
      LightBlue: INK, // trousers
      White: PAPER, // trainers
      Skin: KEEP,
      Eyebrows: DARK_HAIR,
      Eye: KEEP,
      Hair: DARK_HAIR,
    },
    feet: MODULAR_FEET,
  },
  // Lara, the media floor's video editor: the casual woman in a pale top and black trousers, her hair
  // loose and black.
  {
    id: "lara",
    source: "source/quaternius-casual-woman/Casual.glb",
    credit: "Casual woman from the Ultimate Modular Women Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      White: PAPER, // top
      Orange: INK, // trousers
      Grey: INK, // shoes
      Skin: SKIN_DEEP,
      Hair_Blond: BLACK_HAIR,
      Hair_Brown: BLACK_HAIR,
      Brown: KEEP, // eyes and eyebrows
    },
    feet: MODULAR_FEET,
  },
  // Iara, the Lab's prototype engineer: the casual woman's body in white, as a lab's, with the head
  // of the woman in the dress, her dark hair up.
  {
    id: "iara",
    source: "source/quaternius-casual-woman/Casual.glb",
    swap: [{ source: "source/quaternius-dress-woman/Dress.glb", part: "Formad_Head", replaces: "Casual_Head" }],
    credit: "Casual woman with the head of the woman in a dress, both from the Ultimate Modular Women Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      White: LAB_WHITE, // top
      Orange: GRAPHITE, // trousers
      Grey: SIGNAL, // shoes
      Skin: KEEP,
      Red: DARK_HAIR, // hair, done up
      Brown: KEEP, // eyes and eyebrows
    },
    feet: MODULAR_FEET,
  },
  // Theo, the sketch room's concept designer: the casual man in a rust T-shirt and graphite trousers,
  // black-haired.
  {
    id: "theo",
    source: "source/quaternius-casual-man/Casual.glb",
    credit: "Casual man from the Ultimate Modular Men Pack by Quaternius — CC0 1.0",
    provisional: false,
    clips: MODULAR_CLIPS,
    colours: {
      LightBrown: COPPER, // T-shirt
      LightBlue: GRAPHITE, // trousers
      Red_Dark: INK, // trainers
      White: SOLE,
      Skin: SKIN_WARM,
      Skin_Darker: KEEP,
      Eyebrows: BLACK_HAIR,
      Eye: KEEP,
      Hair: BLACK_HAIR,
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

/** True when two skins pose the same joints from the same bind pose (within `tolerance`). */
function sameSkeleton(a, b, tolerance = 1e-5) {
  const jointsA = a.listJoints();
  const jointsB = b.listJoints();
  if (jointsA.length !== jointsB.length || jointsA.some((joint, index) => joint !== jointsB[index])) return false;
  const bindA = a.getInverseBindMatrices()?.getArray();
  const bindB = b.getInverseBindMatrices()?.getArray();
  if (!bindA || !bindB || bindA.length !== bindB.length) return false;
  return bindA.every((value, index) => Math.abs(value - bindB[index]) < tolerance);
}

/**
 * Swaps parts of a character for the same parts of another file of the same modular pack: the
 * donor's part is hung on this file's skeleton, in the place of this file's own, and the rest
 * of the donor (its bones, its clips, its other parts) is thrown away. It refuses unless the
 * two skeletons are the same bones in the same bind pose — which is what makes a pack modular.
 */
async function swapParts(document, character) {
  const gltfRoot = document.getRoot();
  for (const { source, part, replaces } of character.swap ?? []) {
    // A part is called by its file's own name for it: "Casual2_Head" here, "Casual_Head" there.
    const own = gltfRoot.listNodes().find((node) => node.getName() === replaces && node.getMesh() && node.getSkin());
    if (!own) fail(`${character.id}: the file has no skinned part "${replaces}" to swap`);
    const skin = own.getSkin();
    const parent = own.getParentNode();
    const matrix = own.getMatrix();

    const donor = await io.read(join(here, source));
    const donorPart = donor.getRoot().listNodes().find((node) => node.getName() === part && node.getMesh() && node.getSkin());
    if (!donorPart) fail(`${character.id}: "${source}" has no skinned part "${part}"`);
    const names = (candidate) => candidate.listJoints().map((joint) => joint.getName());
    const binds = (candidate) => [...(candidate.getInverseBindMatrices()?.getArray() ?? [])];
    const [mine, theirs] = [skin, donorPart.getSkin()];
    const sameBones = names(mine).join("|") === names(theirs).join("|");
    const [a, b] = [binds(mine), binds(theirs)];
    const samePose = a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) < 1e-4);
    if (!sameBones || !samePose) fail(`${character.id}: "${source}" hangs on another skeleton: its "${part}" cannot be swapped in`);
    if (donorPart.getMatrix().some((value, index) => Math.abs(value - matrix[index]) > 1e-6)) {
      fail(`${character.id}: "${part}" of "${source}" is placed differently from this file's`);
    }

    // Everything of the donor comes over; then only its part is kept.
    const before = {
      nodes: new Set(gltfRoot.listNodes()),
      skins: new Set(gltfRoot.listSkins()),
      animations: new Set(gltfRoot.listAnimations()),
      scenes: new Set(gltfRoot.listScenes()),
    };
    const copies = mergeDocuments(document, donor);
    const incoming = copies.get(donorPart);
    if (!incoming) fail(`${character.id}: could not bring "${part}" over from "${source}"`);
    incoming.setSkin(skin);
    if (parent) parent.addChild(incoming);
    else for (const scene of before.scenes) scene.addChild(incoming);

    for (const animation of gltfRoot.listAnimations()) {
      if (before.animations.has(animation)) continue;
      for (const channel of animation.listChannels()) channel.dispose();
      for (const sampler of animation.listSamplers()) sampler.dispose();
      animation.dispose();
    }
    // A part that goes takes its mesh with it: left behind, the mesh would still be counted.
    const drop = (node) => {
      const mesh = node.getMesh();
      node.dispose();
      if (mesh && mesh.listParents().every((holder) => holder === gltfRoot)) mesh.dispose();
    };
    for (const node of gltfRoot.listNodes()) {
      if (!before.nodes.has(node) && node !== incoming) drop(node);
    }
    for (const candidate of gltfRoot.listSkins()) {
      if (!before.skins.has(candidate)) candidate.dispose();
    }
    for (const scene of gltfRoot.listScenes()) {
      if (!before.scenes.has(scene)) scene.dispose();
    }
    drop(own);
  }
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
    const slack = character.slack ?? { bind: 1e-5, place: 1e-6 };
    if (!sameSkeleton(first.getSkin(), node.getSkin(), slack.bind)) fail(`${character.id}: "${node.getName()}" hangs on another skeleton`);
    const [a, b] = [first.getMatrix(), node.getMatrix()];
    if (a.some((value, index) => Math.abs(value - b[index]) > slack.place)) {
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
  // Before anything else: a donor's clips must be gone before this file's are counted.
  await swapParts(document, character);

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
