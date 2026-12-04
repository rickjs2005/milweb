// When each foot comes down in a locomotion cycle: node .audit/footfalls.mjs
// Prints, for every packed character and for walk and run, the phase (0..1 of the clip) at
// which each foot lands — the moment its height falls back to the ground after the swing.
// The footsteps of the sound are fired at these phases (src/game/audio/steps.ts).
import { readFileSync, readdirSync } from "node:fs";
import { AnimationMixer, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "meshoptimizer";

await MeshoptDecoder.ready;
const folder = "public/models/characters";
const at = new Vector3();
const SAMPLES = 240;

for (const file of readdirSync(folder).filter((name) => name.endsWith(".glb"))) {
  const bytes = readFileSync(`${folder}/${file}`);
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
  const mixer = new AnimationMixer(gltf.scene);
  for (const name of ["walk", "run"]) {
    const clip = gltf.animations.find((candidate) => candidate.name === name);
    if (!clip) continue;
    const landings = {};
    for (const foot of ["FootL", "FootR"]) {
      const bone = gltf.scene.getObjectByName(foot);
      if (!bone) continue;
      const heights = [];
      for (let i = 0; i < SAMPLES; i += 1) {
        mixer.stopAllAction();
        mixer.clipAction(clip).play();
        mixer.setTime((clip.duration * i) / SAMPLES);
        gltf.scene.updateMatrixWorld(true);
        bone.getWorldPosition(at);
        heights.push(at.y);
      }
      const low = Math.min(...heights);
      const high = Math.max(...heights);
      const ground = low + (high - low) * 0.12;
      // The landing: the first sample on the ground after a stretch in the air.
      const phases = [];
      for (let i = 0; i < SAMPLES; i += 1) {
        const before = heights[(i - 1 + SAMPLES) % SAMPLES];
        if (before > ground && heights[i] <= ground) phases.push(i / SAMPLES);
      }
      landings[foot] = phases.map((phase) => phase.toFixed(3)).join(", ");
    }
    console.log(`${file.padEnd(18)} ${name.padEnd(5)} ${clip.duration.toFixed(3)} s   L: ${landings.FootL}   R: ${landings.FootR}`);
  }
}
