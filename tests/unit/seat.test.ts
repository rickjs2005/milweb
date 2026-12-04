import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Group, Vector3 } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { CAST_MODELS, HOST } from "@/data/characters";
import { seatedWeight } from "@/game/characters/CharacterAnimator";
import { CHARACTER_ASSETS, type CharacterModelId } from "@/game/characters/contract";
import { middleJoint, seatedPose } from "@/game/characters/seat";
import { floorById } from "@/game/world/places";

const fit = floorById("office").lounge!.fit;

/** A figure's file standing in the world as an avatar stands it: feet on the origin, a given height tall. */
async function stand(id: CharacterModelId, tall: number) {
  const asset = CHARACTER_ASSETS[id];
  const bytes = readFileSync(resolve(process.cwd(), "public", `.${asset.url.split("?")[0]}`));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "");
  const stage = new Group();
  stage.scale.setScalar(tall / asset.height);
  gltf.scene.position.y = -asset.feetY;
  stage.add(gltf.scene);
  stage.updateWorldMatrix(true, true);
  return { figure: gltf.scene, idle: gltf.animations.find((clip) => clip.name === "idle")! };
}

describe("the joint between two bones whose ends are fixed", () => {
  it("is as far from each end as its bone is long, and bends the way it is told", () => {
    const hip = new Vector3(0, 1, 0);
    const foot = new Vector3(0, 0.1, 0.4);
    const knee = middleJoint(hip, foot, 0.5, 0.55, new Vector3(0, 0, 1));
    expect(knee.distanceTo(hip)).toBeCloseTo(0.5, 6);
    expect(knee.distanceTo(foot)).toBeCloseTo(0.55, 6);
    // Bent forwards: in front of the line from the hip to the foot; told to bend back, behind it.
    const back = middleJoint(hip, foot, 0.5, 0.55, new Vector3(0, 0, -1));
    expect(knee.z).toBeGreaterThan(back.z);
    expect(back.distanceTo(hip)).toBeCloseTo(0.5, 6);
  });

  it("straightens for ends that are too far apart, and never stretches a bone", () => {
    const from = new Vector3(0, 0, 0);
    const far = new Vector3(0, 0, 3);
    const joint = middleJoint(from, far, 0.5, 0.5, new Vector3(0, 1, 0));
    expect(joint.distanceTo(from)).toBeCloseTo(0.5, 4);
    expect(joint.z).toBeCloseTo(0.5, 2);
    expect(Math.abs(joint.y)).toBeLessThan(0.02);
  });
});

describe("how much of a figure is seated", () => {
  it("is weighed so that the mixer's average is where the figure is between standing and seated", () => {
    expect(seatedWeight(0)).toBe(0);
    expect(seatedWeight(-1)).toBe(0);
    // Half-way down: as much seated as standing.
    expect(seatedWeight(0.5)).toBeCloseTo(1, 9);
    expect(seatedWeight(0.75) / (1 + seatedWeight(0.75))).toBeCloseTo(0.75, 9);
    expect(seatedWeight(1)).toBeGreaterThan(100);
    for (let step = 1; step <= 20; step += 1) expect(seatedWeight(step / 20)).toBeGreaterThan(seatedWeight((step - 1) / 20));
  });
});

describe("the seated pose, worked out from a figure's own skeleton", () => {
  const sitters: readonly { id: CharacterModelId; tall: number }[] = [
    { id: HOST.model, tall: HOST.height },
    // Whoever the visitor is sits across from him.
    ...CAST_MODELS.map((id) => ({ id, tall: 1.78 })),
  ];

  for (const { id, tall } of sitters) {
    it(`seats ${id}: hips over the seat, feet where they stood, no bone longer or shorter`, async () => {
      const { figure, idle } = await stand(id, tall);
      const thigh = figure.getObjectByName("UpperLegL");
      // Not every figure of the building has this skeleton (the receptionist wears a dress):
      // one that has not is not asked to sit, and the pose says so (see the last test).
      if (!thigh || !figure.getObjectByName("FootL")) {
        expect(seatedPose(figure, idle, new Vector3(), fit)).toBeNull();
        return;
      }
      const before = thigh.quaternion.clone();

      const pose = seatedPose(figure, idle, new Vector3(0, 0, 0), fit)!;
      expect(pose).not.toBeNull();
      const { hips, knees, feet, hands, limbs, stood } = pose.measured;
      const standingHip = stood.hips;
      const standingFoot = stood.feet[0];

      // The body's own lengths are what they were.
      for (const limb of limbs) expect(limb.seated).toBeCloseTo(limb.standing, 3);
      // The hips: a hand over the seat, and behind where they stood by what the chair asks.
      expect(hips.y).toBeGreaterThan(fit.seat + 0.05);
      expect(hips.y).toBeLessThan(fit.seat + 0.12);
      expect(standingHip.z - hips.z).toBeCloseTo(fit.back, 2);
      expect(Math.abs(hips.x)).toBeLessThan(0.01);
      // The feet stay on the floor where they stood, a little apart.
      for (const [index, foot] of feet.entries()) {
        expect(foot.y).toBeCloseTo(stood.feet[index]!.y, 3);
        expect(Math.abs(foot.z - stood.feet[index]!.z)).toBeLessThan(0.01);
      }
      expect(feet[0].x).toBeGreaterThan(standingFoot.x);
      // The knees: in front of the hips by about a thigh, near the height of the seat, over the feet.
      for (const [index, knee] of knees.entries()) {
        expect(knee.z - hips.z).toBeGreaterThan(0.3);
        expect(knee.y).toBeGreaterThan(fit.seat - 0.12);
        expect(knee.y).toBeLessThan(hips.y + 0.08);
        expect(Math.abs(knee.z - feet[index]!.z)).toBeLessThan(0.2);
      }
      // The hands rest over the thighs: above the seat, below the chest, between hip and knee.
      for (const [index, hand] of hands.entries()) {
        expect(hand.y).toBeGreaterThan(fit.seat + 0.05);
        expect(hand.y).toBeLessThan(hips.y + 0.22);
        expect(hand.z).toBeGreaterThan(hips.z);
        expect(hand.z).toBeLessThan(knees[index]!.z);
        expect(Math.sign(hand.x)).toBe(index === 0 ? 1 : -1);
      }

      // It is a cycle like the standing one, with every bone that one moves, and nothing in it is not a number.
      expect(pose.clip.name).toBe("seated");
      expect(pose.clip.duration).toBe(idle.duration);
      const names = new Set(pose.clip.tracks.map((track) => track.name));
      for (const track of idle.tracks) expect(names.has(track.name), track.name).toBe(true);
      for (const name of ["Body.position", "UpperLegL.quaternion", "LowerLegR.quaternion", "FootL.position", "UpperArmR.quaternion", "LowerArmL.quaternion"]) {
        expect(names.has(name), name).toBe(true);
      }
      for (const track of pose.clip.tracks) for (const value of track.values) expect(Number.isFinite(value), track.name).toBe(true);
      // And the figure itself is left standing as it stood (to within what a mixer's single precision keeps).
      expect(thigh.quaternion.angleTo(before)).toBeLessThan(2e-3);
    });
  }

  it("says so when a figure has not got the bones for it", async () => {
    const { idle } = await stand(HOST.model, HOST.height);
    expect(seatedPose(new Group(), idle, new Vector3(), fit)).toBeNull();
  });
});
