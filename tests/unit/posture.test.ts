import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AnimationMixer, Quaternion, Vector3, type AnimationClip, type BufferAttribute, type Object3D, type SkinnedMesh } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, it } from "vitest";
import { CAST_MODELS, CHARACTERS, RECEPTIONIST, type CharacterDefinition } from "@/data/characters";
import type { CharacterModel } from "@/game/characters/assets";
import { CharacterAvatar, HEAD_REACH, shouldersFor } from "@/game/characters/CharacterAvatar";
import { CHARACTER_ASSETS, type CharacterModelId, type StanceName } from "@/game/characters/contract";
import { castingStance, CASTING, easeStance, GESTURES, leanOf, listenStance, POSES, STEPS, workStance } from "@/game/characters/posture";
import { HER_REACH } from "@/game/world/lobby/reception";
import { HQ } from "@/game/world/layout";

const DT = 1 / 60;
const DEGREE = Math.PI / 180;

async function load(id: CharacterModelId): Promise<CharacterModel> {
  const asset = CHARACTER_ASSETS[id];
  const bytes = readFileSync(resolve(process.cwd(), "public", `.${asset.url.split("?")[0]}`));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "");
  return { id, asset, scene: gltf.scene, clips: gltf.animations, dispose() {} };
}

const models = {} as Record<CharacterModelId, CharacterModel>;
beforeAll(async () => {
  await MeshoptDecoder.ready;
  for (const model of await Promise.all(CAST_MODELS.map(load))) models[model.id] = model;
});

/** Where a bone is in the world. */
const at = (root: Object3D, name: string) => root.getObjectByName(name)!.getWorldPosition(new Vector3());
/** How far from straight a joint between three bones is bent (radians). */
const bend = (root: Object3D, a: string, b: string, c: string) => Math.PI - at(root, a).sub(at(root, b)).angleTo(at(root, c).sub(at(root, b)));
const LIMBS = [["UpperLegL", "LowerLegL"], ["LowerLegL", "FootL"], ["UpperLegR", "LowerLegR"], ["LowerLegR", "FootR"], ["UpperArmL", "LowerArmL"], ["LowerArmL", "WristL"], ["UpperArmR", "LowerArmR"], ["LowerArmR", "WristR"]] as const;
const lengths = (root: Object3D) => LIMBS.map(([a, b]) => at(root, a).distanceTo(at(root, b)));

/** Somebody on their feet at the origin, facing +z, and the model in them, which a clip can be played on by itself. */
function stand(who: CharacterDefinition): { avatar: CharacterAvatar; figure: Object3D; idle: AnimationClip } {
  const avatar = new CharacterAvatar(models[who.model], who);
  avatar.setState("idle", true);
  avatar.update(0, 0);
  avatar.root.updateMatrixWorld(true);
  return { avatar, figure: avatar.root.getObjectByName("CharacterArmature")!.parent!.parent!, idle: models[who.model].clips.find((clip) => clip.name === "idle")! };
}
/** How a figure's file has each of its bones: the standing clip leaves some of them alone, and says nothing of them. */
const FILED = new WeakMap<Object3D, Map<Object3D, Quaternion>>();
/** Puts a figure as a clip has it at a moment, and as its file does where the clip says nothing. */
function strike(figure: Object3D, clip: AnimationClip, time: number): void {
  if (!FILED.has(figure)) {
    const filed = new Map<Object3D, Quaternion>();
    figure.traverse((bone) => filed.set(bone, bone.quaternion.clone()));
    FILED.set(figure, filed);
  }
  for (const [bone, turn] of FILED.get(figure)!) bone.quaternion.copy(turn);
  const mixer = new AnimationMixer(figure);
  mixer.clipAction(clip).play();
  mixer.setTime(time);
  figure.updateMatrixWorld(true);
}

const skinOf = (root: Object3D): SkinnedMesh => {
  let found: SkinnedMesh | null = null;
  root.traverse((object) => {
    if ((object as SkinnedMesh).isSkinnedMesh) found = object as SkinnedMesh;
  });
  return found!;
};
const ARM = /^(UpperArm|LowerArm|Wrist|Index|Middle|Ring|Pinky|Thumb)/;
/** How much of a vertex is moved by the bones a name fits. */
function partOf(skin: SkinnedMesh, which: (name: string) => boolean): (vertex: number) => number {
  const [joints, weights] = ["skinIndex", "skinWeight"].map((name) => skin.geometry.getAttribute(name) as BufferAttribute) as [BufferAttribute, BufferAttribute];
  const mine = skin.skeleton.bones.map((bone) => which(bone.name));
  return (vertex) => [0, 1, 2, 3].reduce((sum, k) => sum + (mine[joints.getComponent(vertex, k)] ? weights.getComponent(vertex, k) : 0), 0);
}
/**
 * How far outside the body (its trunk, its clothes, its legs) points are, looked at level from the body's own middle line:
 * less than nothing is inside. The body is the skin itself, as it is posed, without the arms.
 */
function outside(root: Object3D, points: readonly Vector3[]): number[] {
  const skin = skinOf(root);
  root.updateMatrixWorld(true);
  const arm = partOf(skin, (name) => ARM.test(name));
  const index = skin.geometry.index!;
  const triangles: [Vector3, Vector3, Vector3][] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((k) => index.getX(i + k));
    if (corners.some((corner) => arm(corner) > 0.35)) continue;
    triangles.push(corners.map((corner) => skin.getVertexPosition(corner, new Vector3()).applyMatrix4(skin.matrixWorld)) as [Vector3, Vector3, Vector3]);
  }
  const [low, high] = [at(root, "Body"), at(root, "Chest")];
  return points.map((point) => {
    const up = Math.max(0, (point.y - low.y) / (high.y - low.y));
    const from = new Vector3(low.x + (high.x - low.x) * up, point.y, low.z + (high.z - low.z) * up + 0.01);
    const way = point.clone().sub(from);
    const far = way.length();
    way.normalize();
    // The last triangle a ray from the middle leaves by is the body's surface there.
    let surface = 0;
    for (const [a, b, c] of triangles) {
      if ((a.y - point.y > 0) === (b.y - point.y > 0) && (a.y - point.y > 0) === (c.y - point.y > 0)) continue;
      const [ab, ac] = [b.clone().sub(a), c.clone().sub(a)];
      const p = way.clone().cross(ac);
      const det = ab.dot(p);
      if (Math.abs(det) < 1e-12) continue;
      const t = from.clone().sub(a);
      const u = t.dot(p) / det;
      const q = t.cross(ab);
      const v = way.dot(q) / det;
      const hit = ac.dot(q) / det;
      if (u >= 0 && v >= 0 && u + v <= 1 && hit > surface) surface = hit;
    }
    return far - surface;
  });
}
/** Points all over a hand: some of its skin, as it is posed. */
function handOf(root: Object3D, side: "L" | "R", every = 12): Vector3[] {
  const skin = skinOf(root);
  root.updateMatrixWorld(true);
  const hand = partOf(skin, (name) => /^(Wrist|Index|Middle|Ring|Pinky|Thumb)/.test(name) && name.endsWith(side));
  const points: Vector3[] = [];
  let count = 0;
  for (let vertex = 0; vertex < skin.geometry.getAttribute("position").count; vertex += 1) {
    if (hand(vertex) < 0.6) continue;
    if (count % every === 0) points.push(skin.getVertexPosition(vertex, new Vector3()).applyMatrix4(skin.matrixWorld));
    count += 1;
  }
  return points;
}

const HERS = { ease: easeStance, listen: listenStance, work: workStance } as const;
const STANDING: readonly { readonly who: CharacterDefinition; readonly name: StanceName; readonly on: 1 | -1; readonly shift: number }[] = [
  ...(["ease", "listen", "work"] as const).map((name) => ({ who: RECEPTIONIST as CharacterDefinition, name, on: POSES[name].on, shift: POSES[name].shift })),
  ...CHARACTERS.map((who) => ({ who: who as CharacterDefinition, name: "casting" as const, on: CASTING[who.model]!.on, shift: CASTING[who.model]!.shift })),
];
const make = (figure: Object3D, idle: AnimationClip, who: CharacterDefinition, name: StanceName) => (name === "casting" ? castingStance(figure, idle, who.model) : HERS[name](figure, idle))!;

describe("the ways of standing, worked out from a figure's own skeleton", () => {
  for (const { who, name, on, shift } of STANDING) {
    it(`${who.id}, ${name}: the weight on one leg, both feet where they stood, no bone longer or shorter`, () => {
      const { avatar, figure, idle } = stand(who);
      const clip = make(figure, idle, who, name);
      expect(clip.duration).toBe(idle.duration);
      for (const track of clip.tracks) for (const value of track.values) expect(Number.isFinite(value), track.name).toBe(true);
      const names = new Set(clip.tracks.map((track) => track.name));
      for (const track of idle.tracks) expect(names.has(track.name), track.name).toBe(true);

      for (const moment of [0, 0.31, 0.62, 0.93]) {
        const time = idle.duration * moment;
        strike(figure, idle, time);
        const [stood, was, foot] = [lengths(avatar.root), at(avatar.root, "Body"), avatar.root.getObjectByName("FootL")!.getWorldQuaternion(new Quaternion())];
        const feet = [at(avatar.root, "FootL"), at(avatar.root, "FootR")];
        strike(figure, clip, time);
        lengths(avatar.root).forEach((length, index) => expect(Math.abs(length - stood[index]!), `${LIMBS[index]!.join("-")} at ${moment}`).toBeLessThan(0.0015));
        // The feet have not moved, nor turned: they are what everything else is worked out from.
        for (const [index, side] of ["FootL", "FootR"].entries()) expect(at(avatar.root, side).distanceTo(feet[index]!)).toBeLessThan(0.001);
        expect(avatar.root.getObjectByName("FootL")!.getWorldQuaternion(new Quaternion()).angleTo(foot)).toBeLessThan(0.01);
        // The hips are over one of them, by four or five centimetres, and hardly lower.
        const hips = at(avatar.root, "Body");
        expect((hips.x - was.x) * on).toBeCloseTo(shift, 3);
        expect(shift).toBeGreaterThan(0.039);
        expect(shift).toBeLessThan(0.052);
        expect(was.y - hips.y).toBeGreaterThan(-0.004);
        expect(was.y - hips.y).toBeLessThan(0.03);
      }

      strike(figure, clip, 0);
      const { root } = avatar;
      // The hip that carries the weight is the higher one, and the shoulder over it the lower.
      const [hips, shoulders] = [at(root, "UpperLegL").sub(at(root, "UpperLegR")), at(root, "UpperArmL").sub(at(root, "UpperArmR"))];
      expect(Math.atan2(hips.y, hips.x) * on).toBeGreaterThan(3 * DEGREE);
      expect(Math.atan2(shoulders.y, Math.abs(shoulders.x)) * on).toBeLessThan(-1.5 * DEGREE);
      // The knee of that leg is hardly bent, and not locked; the other is loose, and further forward.
      const [loaded, free] = on > 0 ? ["L", "R"] : ["R", "L"];
      const knee = (side: string) => bend(root, `UpperLeg${side}`, `LowerLeg${side}`, `Foot${side}`);
      expect(knee(loaded!)).toBeGreaterThan(6 * DEGREE);
      expect(knee(loaded!)).toBeLessThan(14 * DEGREE);
      expect(knee(free!)).toBeGreaterThan(knee(loaded!) + 8 * DEGREE);
      expect(at(root, `LowerLeg${free}`).z).toBeGreaterThan(at(root, `LowerLeg${loaded}`).z + 0.015);
      // The face is as level as it was: hardly inclined, and looking ahead.
      strike(figure, idle, 0);
      const level = root.getObjectByName("Head")!.getWorldQuaternion(new Quaternion());
      strike(figure, clip, 0);
      expect(root.getObjectByName("Head")!.getWorldQuaternion(new Quaternion()).angleTo(level)).toBeLessThan(5 * DEGREE);
    });

    it(`${who.id}, ${name}: two arms that are not alike, neither of them straight, and outside the body`, () => {
      const { avatar, figure, idle } = stand(who);
      strike(figure, make(figure, idle, who, name), 0);
      const { root } = avatar;
      const elbows = ["L", "R"].map((side) => bend(root, `UpperArm${side}`, `LowerArm${side}`, `Wrist${side}`));
      for (const elbow of elbows) {
        expect(elbow).toBeGreaterThan(8 * DEGREE);
        expect(elbow).toBeLessThan(130 * DEGREE);
      }
      expect(Math.abs(elbows[0]! - elbows[1]!)).toBeGreaterThan(8 * DEGREE);
      const [left, right] = [at(root, "WristL"), at(root, "WristR")];
      expect(Math.abs(left.y - right.y)).toBeGreaterThan(0.025);
      // The wrists and the elbows are clear of the body; so are her hands, all over (his is in his pocket, and Nina's lies on her hip).
      for (const gap of outside(root, [left, right, at(root, "LowerArmL"), at(root, "LowerArmR")])) expect(gap).toBeGreaterThan(0.02);
      if (name !== "casting") for (const side of ["L", "R"] as const) expect(Math.min(...outside(root, handOf(root, side)))).toBeGreaterThan(-0.006);
    });
  }

  it("listens with a hand laid by the other wrist, and leaves the other arm free to show", () => {
    const { avatar, figure, idle } = stand(RECEPTIONIST);
    strike(figure, listenStance(figure, idle)!, 0);
    const { root } = avatar;
    // The left forearm goes across in front of the waist, and its hand is on the right arm, just over the wrist.
    expect(at(root, "WristL").z).toBeGreaterThan(at(root, "Hips").z + 0.08);
    expect(at(root, "LowerArmL").x - at(root, "WristL").x).toBeGreaterThan(0.15);
    expect(at(root, "Middle2L").distanceTo(at(root, "WristR"))).toBeLessThan(0.12);
    expect(at(root, "WristL").y).toBeGreaterThan(at(root, "WristR").y + 0.05);
    // Nothing is before her face: neither hand is over her chest.
    for (const side of ["L", "R"]) expect(at(root, `Wrist${side}`).y).toBeLessThan(at(root, "Torso").y);
  });

  it("has Rafa with a hand in his pocket and the thumb out of it, and Nina with one on her hip", () => {
    const rafa = stand(CHARACTERS[0]);
    strike(rafa.figure, castingStance(rafa.figure, rafa.idle, CHARACTERS[0].model)!, 0);
    const part = (root: Object3D, which: RegExp) => {
      const skin = skinOf(root);
      root.updateMatrixWorld(true);
      const mine = partOf(skin, (name) => which.test(name));
      return Array.from({ length: skin.geometry.getAttribute("position").count }, (_, vertex) => vertex)
        .filter((vertex) => mine(vertex) > 0.6 && vertex % 4 === 0)
        .map((vertex) => skin.getVertexPosition(vertex, new Vector3()).applyMatrix4(skin.matrixWorld));
    };
    const tips = outside(rafa.avatar.root, part(rafa.avatar.root, /^(Index|Middle|Ring|Pinky)4L$/));
    expect(Math.max(...tips)).toBeLessThan(0);
    const thumb = part(rafa.avatar.root, /^Thumb[23]L$/);
    expect(outside(rafa.avatar.root, thumb).filter((gap) => gap > 0).length / thumb.length).toBeGreaterThan(0.75);
    // The waist of his trousers is where the shirt ends, a little under a metre up.
    for (const point of thumb) {
      expect(point.y).toBeGreaterThan(0.88);
      expect(point.y).toBeLessThan(1.02);
    }

    const nina = stand(CHARACTERS[1]);
    strike(nina.figure, castingStance(nina.figure, nina.idle, CHARACTERS[1].model)!, 0);
    const { root } = nina.avatar;
    const [shoulder, elbow, wrist] = ["UpperArmL", "LowerArmL", "WristL"].map((name) => at(root, name)) as [Vector3, Vector3, Vector3];
    expect(elbow.x - shoulder.x).toBeGreaterThan(0.12);
    expect(wrist.x).toBeLessThan(elbow.x - 0.05);
    expect(Math.abs(wrist.y - at(root, "Hips").y)).toBeLessThan(0.16);
    expect(outside(root, [wrist])[0]!).toBeLessThan(0.07);
    expect(Math.min(...outside(root, handOf(root, "L")))).toBeGreaterThan(-0.05);
  });

  it("goes on breathing: what the standing clip moves it moves too, and the cycle closes on itself", () => {
    const { avatar, figure, idle } = stand(RECEPTIONIST);
    const clip = easeStance(figure, idle)!;
    const crown = (one: AnimationClip, time: number) => {
      strike(figure, one, time);
      return at(avatar.root, "UpperArmL");
    };
    const moved = (one: AnimationClip) => Math.max(...[0.2, 0.4, 0.6, 0.8].map((moment) => crown(one, moment * one.duration).distanceTo(crown(one, 0))));
    expect(moved(clip)).toBeGreaterThan(moved(idle) * 0.6);
    expect(crown(clip, 0).distanceTo(crown(clip, clip.duration * 0.9999))).toBeLessThan(0.001);
  });

  it("lets nobody else have one that is not theirs, and leaves a figure as it found it", () => {
    const { avatar, figure, idle } = stand(CHARACTERS[0]);
    const before = LIMBS.map(([, name]) => at(avatar.root, name));
    expect(castingStance(figure, idle, RECEPTIONIST.model)).toBeNull();
    expect(castingStance(figure, idle, CHARACTERS[0].model)).not.toBeNull();
    avatar.root.updateMatrixWorld(true);
    LIMBS.forEach(([, name], index) => expect(at(avatar.root, name).distanceTo(before[index]!)).toBeLessThan(1e-6));
    // Her own trunk leans at the screen, and nowhere else by much.
    expect(leanOf("work")).toBeGreaterThan(6 * DEGREE);
    expect(leanOf("listen")).toBeLessThan(2 * DEGREE);
  });
});

/** Her, with all she has been taught, standing some way. */
function her(stance: StanceName | null = "ease"): CharacterAvatar {
  const { avatar } = stand(RECEPTIONIST);
  avatar.setReach(HER_REACH);
  for (const name of ["work", "ease", "listen"] as const) expect(avatar.learnStance(name)).toBe(true);
  expect(avatar.learnToIndicate() && avatar.learnToWave() && avatar.learnToTurn()).toBe(true);
  avatar.setStance(stance, true);
  avatar.update(DT, 0);
  return avatar;
}
const joints = (avatar: CharacterAvatar) => {
  avatar.root.updateMatrixWorld(true);
  return new Map(["FootL", "FootR", "LowerLegL", "LowerLegR", "Body", "WristL", "WristR", "Head"].map((name) => [name, at(avatar.root, name)]));
};

describe("going from one way of standing to another", () => {
  it("passes between them without a jump, the feet still, the shins ending where the feet are", () => {
    const avatar = her("ease");
    let last = joints(avatar);
    const feet = [last.get("FootL")!, last.get("FootR")!];
    const shin = last.get("LowerLegL")!.distanceTo(feet[0]!);
    // Changed again before it has got there, and again: it goes on from where it is.
    const asked: [StanceName | null, number][] = [["listen", 0.8], ["work", 0.8], ["ease", 0.2], ["listen", 0.3], ["work", 0.25], [null, 0.8], ["ease", 0.8]];
    for (const [name, seconds] of asked) {
      avatar.setStance(name);
      for (let t = 0; t < seconds; t += DT) {
        avatar.update(DT, 0);
        const now = joints(avatar);
        for (const [bone, place] of now) expect(place.distanceTo(last.get(bone)!), `${bone} to ${name}`).toBeLessThan(bone.startsWith("Wrist") ? 0.055 : 0.012);
        expect(now.get("FootL")!.distanceTo(feet[0]!)).toBeLessThan(0.002);
        expect(now.get("FootR")!.distanceTo(feet[1]!)).toBeLessThan(0.002);
        // Half way between two legs the shin still ends at its foot, to within a centimetre.
        expect(Math.abs(now.get("LowerLegL")!.distanceTo(feet[0]!) - shin)).toBeLessThan(0.01);
        last = now;
      }
    }
    expect(avatar.stance).toBe("ease");
  });

  it("takes about half a second, lets go of it to walk, and takes it up again when the legs stop", () => {
    const avatar = her(null);
    const plain = joints(avatar).get("Body")!.x;
    avatar.setStance("ease");
    const over = () => joints(avatar).get("Body")!.x - plain;
    for (let t = 0; t < 0.25; t += DT) avatar.update(DT, 0);
    expect(over()).toBeGreaterThan(0.012);
    expect(over()).toBeLessThan(0.036);
    for (let t = 0; t < 0.35; t += DT) avatar.update(DT, 0);
    expect(over()).toBeCloseTo(POSES.ease.shift, 2);

    // Walking, she walks as her file has her walk: nothing of the pose is left in it.
    const walking = stand(RECEPTIONIST).avatar;
    for (const one of [avatar, walking]) one.setState("walk");
    for (let t = 0; t < 1; t += DT) for (const one of [avatar, walking]) one.update(DT, 1.1);
    const [mine, theirs] = [joints(avatar), joints(walking)];
    for (const [bone, place] of mine) expect(place.distanceTo(theirs.get(bone)!), bone).toBeLessThan(0.002);
    expect(avatar.stance).toBe("ease");
    avatar.setState("idle");
    for (let t = 0; t < 1; t += DT) avatar.update(DT, 0);
    expect(over()).toBeCloseTo(POSES.ease.shift, 2);
  });

  it("leaves no trace on somebody who has been chosen and goes in: they stand, reach out and walk as if they never had", () => {
    const [chosen, other] = [stand(CHARACTERS[1]).avatar, stand(CHARACTERS[1]).avatar];
    expect(chosen.learnStance("casting")).toBe(true);
    chosen.setStance("casting", true);
    // For a whole breath, so that the two go on from the same moment of it.
    const breath = CHARACTER_ASSETS[CHARACTERS[1].model].clips.idle!.duration;
    for (let t = 0; t < 40; t += 1) chosen.update(breath / 40, 0);
    chosen.setStance(null, true);
    const live = (seconds: number, speed: number) => {
      for (let t = 0; t < seconds; t += DT) {
        for (const one of [chosen, other]) one.update(DT, speed);
        const [a, b] = [joints(chosen), joints(other)];
        for (const [bone, place] of a) expect(place.distanceTo(b.get(bone)!), bone).toBeLessThan(0.0015);
      }
    };
    live(0.3, 0);
    for (const one of [chosen, other]) expect(one.gesture("interact")).toBe(true);
    live(1.7, 0);
    for (const one of [chosen, other]) one.setState("walk");
    live(1, 1.75);
    for (const one of [chosen, other]) one.setState("idle");
    live(0.6, 0);
  });

  it("lifts one foot and then the other to turn on the spot, and stands as it stood when it is over", () => {
    const avatar = her("ease");
    const still = joints(avatar);
    avatar.setSteps(1);
    const highest = { FootL: 0, FootR: 0 };
    for (let t = 0; t < STEPS.seconds * 2; t += DT) {
      avatar.update(DT, 0);
      const now = joints(avatar);
      const up = (["FootL", "FootR"] as const).map((name) => {
        const over = now.get(name)!.y - still.get(name)!.y;
        highest[name] = Math.max(highest[name], over);
        return over;
      });
      expect(Math.min(...up)).toBeLessThan(0.004);
      // What is over the hips goes on as it was: the hands are where the way she stands has them.
      expect(now.get("WristR")!.distanceTo(still.get("WristR")!)).toBeLessThan(0.09);
    }
    for (const over of Object.values(highest)) {
      expect(over).toBeGreaterThan(0.03);
      expect(over).toBeLessThan(0.06);
    }
    avatar.setSteps(0);
    for (let t = 0; t < 0.2; t += DT) avatar.update(DT, 0);
    expect(joints(avatar).get("FootR")!.distanceTo(still.get("FootR")!)).toBeLessThan(0.002);
  });
});

describe("where she looks", () => {
  it("turns her face at most thirty degrees on her shoulders, and tips it twelve; the shoulders come after it", () => {
    const avatar = her("ease");
    avatar.setLook(2, 0.9);
    let begun = { head: Infinity, shoulders: Infinity };
    for (let t = 0; t < 2.5; t += DT) {
      avatar.update(DT, 0);
      const { yaw, pitch, shoulders } = avatar.lookNow;
      expect(Math.abs(yaw)).toBeLessThanOrEqual(30 * DEGREE + 1e-9);
      expect(Math.abs(pitch)).toBeLessThanOrEqual(12 * DEGREE + 1e-9);
      expect(Math.abs(shoulders)).toBeLessThanOrEqual(HER_REACH.shoulders + 1e-9);
      if (yaw > 10 * DEGREE) begun = { ...begun, head: Math.min(begun.head, t) };
      if (shoulders > 10 * DEGREE) begun = { ...begun, shoulders: Math.min(begun.shoulders, t) };
    }
    expect(begun.head).toBeLessThan(0.15);
    expect(begun.shoulders).toBeGreaterThan(begun.head + 0.15);
    const { yaw, shoulders } = avatar.lookNow;
    expect(yaw).toBeCloseTo(30 * DEGREE, 2);
    expect(shoulders).toBeCloseTo(HER_REACH.shoulders, 2);
    // Her face is where the two of them put it; her feet have not moved.
    const plain = her("ease");
    for (let t = 0; t < 2.5; t += DT) plain.update(DT, 0);
    avatar.setLook(2, 0);
    for (let t = 0; t < 2.5; t += DT) for (const one of [avatar, plain]) one.update(DT, 0);
    avatar.root.updateMatrixWorld(true);
    plain.root.updateMatrixWorld(true);
    const turn = avatar.root.getObjectByName("Head")!.getWorldQuaternion(new Quaternion()).multiply(plain.root.getObjectByName("Head")!.getWorldQuaternion(new Quaternion()).invert());
    const forward = new Vector3(0, 0, 1).applyQuaternion(turn);
    expect(Math.atan2(forward.x, forward.z)).toBeCloseTo(HER_REACH.yaw + HER_REACH.shoulders, 1);
    expect(at(avatar.root, "FootL").distanceTo(at(plain.root, "FootL"))).toBeLessThan(1e-3);
    // And back to rest, whole: nothing is left of a look.
    avatar.setLook(0, 0);
    for (let t = 0; t < 5; t += DT) for (const one of [avatar, plain]) one.update(DT, 0);
    const [a, b] = [joints(avatar), joints(plain)];
    for (const [bone, place] of a) expect(place.distanceTo(b.get(bone)!), bone).toBeLessThan(0.002);
  });

  it("goes down with her trunk where she leans, and no further on it than anywhere else", () => {
    const avatar = her("work");
    avatar.setLook(0, 1);
    for (let t = 0; t < 2; t += DT) {
      avatar.setLook(0, 1);
      avatar.update(DT, 0);
    }
    expect(avatar.lookNow.pitch).toBeCloseTo(leanOf("work") + HER_REACH.down, 2);
  });

  it("leaves everybody else's neck as it was, and their shoulders where they are", () => {
    const { avatar } = stand(CHARACTERS[0]);
    avatar.setLook(5, -5);
    for (let t = 0; t < 2; t += DT) avatar.update(DT, 0);
    expect(avatar.lookNow.yaw).toBeCloseTo(HEAD_REACH.yaw, 3);
    expect(avatar.lookNow.pitch).toBeCloseTo(-HEAD_REACH.up, 3);
    expect(avatar.lookNow.shoulders).toBe(0);
    expect(shouldersFor(1.1, HEAD_REACH)).toBe(0);
    expect(shouldersFor(-0.4, HER_REACH)).toBeLessThan(0);
  });
});

describe("what her hands do", () => {
  const { desk, guide } = HQ.reception;
  const reach = Math.hypot(desk.terminal.x - guide.post.x, desk.terminal.z - guide.post.z);
  /** The screen, for somebody who stands at her post and has it this far round to her left. */
  const aside = 0.6;
  const screen = { at: [Math.sin(aside) * reach, desk.height + 0.07, Math.cos(aside) * reach] as const, shoulders: shouldersFor(aside, HER_REACH) };
  /** Whether a point of hers is over the desk, turned as she is turned there. */
  const heading = Math.atan2(desk.terminal.x - guide.post.x, desk.terminal.z - guide.post.z) - aside;
  const overTheDesk = ({ x, z }: Vector3) =>
    guide.post.x + x * Math.cos(heading) + z * Math.sin(heading) > -desk.halfWidth && guide.post.z - x * Math.sin(heading) + z * Math.cos(heading) < desk.frontZ;

  it("goes to the screen as far as her arm goes, with small touches of a finger, and comes back", () => {
    const avatar = her("work");
    const short = avatar.learnToTouch(screen)!;
    // A hand's breadth from it at the most, and it says so.
    expect(short).toBeGreaterThanOrEqual(0);
    expect(short).toBeLessThan(0.05);
    avatar.setLook(aside, 0.4);
    for (let t = 0; t < 2.5; t += DT) avatar.update(DT, 0);
    const [resting, arm] = [joints(avatar).get("WristL")!, lengths(avatar.root)];
    expect(avatar.gesture("touch")).toBe(true);
    const target = new Vector3(...screen.at);
    const near: number[] = [];
    const heights: number[] = [];
    let last = resting;
    for (let t = 0; t < GESTURES.touch.seconds + 0.1; t += DT) {
      avatar.update(DT, 0);
      avatar.root.updateMatrixWorld(true);
      const finger = at(avatar.root, "Index4L").lerp(at(avatar.root, "WristL"), -0.12);
      near.push(finger.distanceTo(target));
      if (t > 0.42 && t < 1.16) heights.push(finger.y);
      const wrist = at(avatar.root, "WristL");
      expect(wrist.distanceTo(last)).toBeLessThan(0.05);
      last = wrist;
      // Never stretched, never straight; and over the desk, over its top.
      lengths(avatar.root).slice(4).forEach((length, index) => expect(Math.abs(length - arm[index + 4]!)).toBeLessThan(0.0015));
      expect(bend(avatar.root, "UpperArmL", "LowerArmL", "WristL")).toBeGreaterThan(8 * DEGREE);
      for (const point of handOf(avatar.root, "L", 40).concat(finger)) if (overTheDesk(point)) expect(point.y, `at ${t.toFixed(2)}`).toBeGreaterThan(desk.height);
    }
    expect(overTheDesk(target)).toBe(true);
    expect(Math.min(...near)).toBeLessThan(short + 0.012);
    // Down on it two or three times, a couple of centimetres each: the wrist, and no more.
    const touches = heights.filter((y, index) => index > 0 && index < heights.length - 1 && y <= heights[index - 1]! && y < heights[index + 1]!);
    expect(touches.length).toBeGreaterThanOrEqual(2);
    expect(touches.length).toBeLessThanOrEqual(3);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.01);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.05);
    expect(avatar.gesturing).toBeNull();
    for (let t = 0; t < 0.2; t += DT) avatar.update(DT, 0);
    expect(joints(avatar).get("WristL")!.distanceTo(resting)).toBeLessThan(0.02);
  });

  it("waves small: the elbow by the body, the hand by the face, twice to and fro, in about a second", () => {
    expect(GESTURES.wave.seconds).toBeLessThan(1.5);
    const avatar = her("ease");
    const still = joints(avatar);
    expect(avatar.gesture("wave")).toBe(true);
    const tips: number[] = [];
    let highest = 0;
    let last = still.get("WristR")!;
    for (let t = 0; t < GESTURES.wave.seconds - DT; t += DT) {
      avatar.update(DT, 0);
      const now = joints(avatar);
      expect(now.get("WristR")!.distanceTo(last), `${t}`).toBeLessThan(0.07);
      last = now.get("WristR")!;
      highest = Math.max(highest, at(avatar.root, "Middle4R").y);
      if (t > 0.3 && t < 1) tips.push(at(avatar.root, "Middle4R").x);
      // Nothing else of her moves for it.
      for (const bone of ["WristL", "FootL", "FootR", "Body"]) expect(now.get(bone)!.distanceTo(still.get(bone)!), bone).toBeLessThan(0.015);
      expect(at(avatar.root, "LowerArmR").distanceTo(at(avatar.root, "Chest"))).toBeLessThan(0.3);
    }
    const eyes = 1.55;
    expect(highest).toBeGreaterThan(eyes - 0.2);
    expect(highest).toBeLessThan(eyes + 0.12);
    // To and fro: the turns of the hand's way, one or two swings of them.
    const turns = tips.filter((x, index) => index > 0 && index < tips.length - 1 && (x - tips[index - 1]!) * (tips[index + 1]! - x) < 0).length;
    expect(turns).toBeGreaterThanOrEqual(2);
    expect(turns).toBeLessThanOrEqual(4);
  });

  it("holds out an open hand to the thing itself, the palm up, the other arm where it was", () => {
    for (const [gesture, side, mark, other] of [["indicateLeft", 1, "L", "R"], ["indicateRight", -1, "R", "L"]] as const) {
      for (const round of [0.85, 1.3, 1.5]) {
        const avatar = her("listen");
        const still = joints(avatar);
        avatar.aimHand(side * round);
        expect(avatar.gesture(gesture)).toBe(true);
        for (let t = 0; t < 1.4; t += DT) avatar.update(DT, 0);
        avatar.root.updateMatrixWorld(true);
        const [shoulder, elbow, wrist] = [`UpperArm${mark}`, `LowerArm${mark}`, `Wrist${mark}`].map((name) => at(avatar.root, name)) as [Vector3, Vector3, Vector3];
        const line = wrist.clone().sub(elbow);
        expect(Math.atan2(line.x, line.z), `${gesture} ${round}`).toBeCloseTo(side * round, 0);
        expect(Math.abs(Math.atan2(line.x, line.z) - side * round)).toBeLessThan(0.12);
        const across = at(avatar.root, `Index2${mark}`).sub(at(avatar.root, `Pinky2${mark}`));
        const palm = at(avatar.root, `Middle2${mark}`).sub(wrist).cross(across).multiplyScalar(side).normalize();
        expect(palm.y).toBeGreaterThan(0.8);
        expect(wrist.y).toBeGreaterThan(elbow.y);
        expect(wrist.y).toBeLessThan(shoulder.y);
        expect(bend(avatar.root, `UpperArm${mark}`, `LowerArm${mark}`, `Wrist${mark}`)).toBeGreaterThan(45 * DEGREE);
        expect(joints(avatar).get(`Wrist${other}`)!.distanceTo(still.get(`Wrist${other}`)!)).toBeLessThan(0.02);
      }
    }
  });

  it("comes down from wherever it is, when it is let go of or asked for something else", () => {
    const avatar = her("ease");
    avatar.aimHand(-1.4);
    avatar.gesture("indicateRight");
    let last = joints(avatar).get("WristR")!;
    const live = (seconds: number) => {
      for (let t = 0; t < seconds; t += DT) {
        avatar.update(DT, 0);
        const now = joints(avatar).get("WristR")!;
        expect(now.distanceTo(last)).toBeLessThan(0.07);
        last = now;
      }
    };
    // Dropped half way up, with nothing to point at any more; then a wave from there; then dropped again.
    live(0.22);
    avatar.dropGesture();
    avatar.aimHand(null);
    live(0.1);
    expect(avatar.gesture("wave")).toBe(true);
    live(0.5);
    avatar.dropGesture();
    live(0.6);
    expect(avatar.gesturing).toBeNull();
    const still = her("ease");
    expect(last.distanceTo(joints(still).get("WristR")!)).toBeLessThan(0.02);
  });
});
