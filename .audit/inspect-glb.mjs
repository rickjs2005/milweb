// What is inside a character file: node .audit/inspect-glb.mjs <file.glb> [more.glb ...] [--bones]
// Clips, materials (colour, texture), triangles, draw calls, skeleton size, standing height.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { getBounds } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer";

const files = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const showBones = process.argv.includes("--bones");

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });

for (const file of files) {
  const document = await io.read(file);
  const root = document.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const bounds = getBounds(scene);

  let triangles = 0;
  let primitives = 0;
  for (const mesh of root.listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      primitives += 1;
      const indices = primitive.getIndices();
      triangles += (indices ? indices.getCount() : primitive.getAttribute("POSITION").getCount()) / 3;
    }
  }

  console.log(`\n${file}`);
  console.log(`  generator   ${root.getAsset().generator ?? "?"}`);
  console.log(`  extensions  ${root.listExtensionsUsed().map((extension) => extension.extensionName).join(", ") || "none"}`);
  console.log(`  size        ${bounds.max.map((value, i) => (value - bounds.min[i]).toFixed(3)).join(" × ")}  (min y ${bounds.min[1].toFixed(3)})`);
  console.log(`  geometry    ${triangles} triangles, ${primitives} primitives in ${root.listMeshes().length} meshes`);
  console.log(`  skins       ${root.listSkins().map((skin) => `${skin.listJoints().length} joints`).join(", ") || "none"}`);
  console.log(`  textures    ${root.listTextures().map((texture) => `${texture.getName() || "?"} ${texture.getMimeType()} ${(texture.getImage()?.byteLength ?? 0) >> 10} KB`).join(", ") || "none"}`);
  console.log("  materials");
  for (const material of root.listMaterials()) {
    const colour = material.getBaseColorFactor().map((value) => value.toFixed(3)).join(", ");
    const texture = material.getBaseColorTexture() ? " +texture" : "";
    console.log(`    ${material.getName().padEnd(18)} rgba(${colour})${texture}  metal ${material.getMetallicFactor()} rough ${material.getRoughnessFactor().toFixed(2)}`);
  }
  console.log("  clips");
  for (const animation of root.listAnimations()) {
    let duration = 0;
    for (const sampler of animation.listSamplers()) {
      const input = sampler.getInput();
      if (input) duration = Math.max(duration, input.getMax([])[0] ?? 0);
    }
    console.log(`    ${animation.getName().padEnd(22)} ${duration.toFixed(2)} s, ${animation.listChannels().length} channels`);
  }
  if (process.argv.includes("--prims")) {
    console.log("  primitives");
    for (const node of root.listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      for (const primitive of mesh.listPrimitives()) {
        const semantics = primitive.listSemantics().join(" ");
        const vertices = primitive.getAttribute("POSITION").getCount();
        console.log(
          `    ${node.getName().padEnd(16)} skin=${node.getSkin() ? root.listSkins().indexOf(node.getSkin()) : "-"} ${(primitive.getMaterial()?.getName() ?? "?").padEnd(14)} ${String(vertices).padStart(5)} v  ${semantics}`,
        );
      }
    }
  }
  if (showBones) {
    const joints = root.listSkins()[0]?.listJoints() ?? [];
    console.log(`  bones       ${joints.map((joint) => joint.getName()).join(" ")}`);
  }
}
