// Where the hands, head and feet are in a clip: node .audit/pose-probe.mjs <file.glb> <clip> [clip ...]
// Tells a relaxed idle from a fighting stance without rendering anything.
import { readFileSync } from "node:fs";
import { AnimationMixer, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "meshoptimizer";

const [file, ...wanted] = process.argv.slice(2);
await MeshoptDecoder.ready;
const bytes = readFileSync(file);
const gltf = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
const mixer = new AnimationMixer(gltf.scene);
const bones = ["Head", "WristL", "WristR", "LowerArmL", "Hips", "FootL", "FootR"];
const at = new Vector3();

for (const clip of gltf.animations) {
  if (wanted.length > 0 && !wanted.some((name) => clip.name.includes(name))) continue;
  console.log(`${clip.name}  (${clip.duration.toFixed(2)} s)`);
  for (const fraction of [0, 0.5]) {
    mixer.stopAllAction();
    mixer.clipAction(clip).play();
    mixer.setTime(clip.duration * fraction);
    gltf.scene.updateMatrixWorld(true);
    const row = bones
      .map((name) => {
        const bone = gltf.scene.getObjectByName(name);
        if (!bone) return `${name} ?`;
        bone.getWorldPosition(at);
        return `${name} ${at.x.toFixed(2)},${at.y.toFixed(2)},${at.z.toFixed(2)}`;
      })
      .join("  ");
    console.log(`  t=${fraction}  ${row}`);
  }
}
