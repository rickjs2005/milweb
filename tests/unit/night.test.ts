import { readFileSync } from "node:fs";
import { MeshoptDecoder } from "meshoptimizer";
import { PerspectiveCamera, Texture, Vector3, Vector4, type Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { afterEach, describe, expect, it } from "vitest";
import { buildDistrict } from "@/game/world/city/district";
import { patchArchShader, WALL_KIND, type ArchUniforms } from "@/game/world/exterior/archShader";
import { createExteriorMaterials } from "@/game/world/exterior/materials";
import { cutWall, onWall, WALL_FINISH, WALL_LIGHT } from "@/game/world/exterior/wall";
import { HQ } from "@/game/world/layout";
import { MONOGRAM } from "@/game/world/layout/massing";
import { Airliner } from "@/game/world/night/Airliner";
import { METEOR, MeteorWatch, type MeteorPath, type Watching } from "@/game/world/night/meteors";
import { createMoonMap, MOON_MAP, moonFace } from "@/game/world/night/moonFace";
import { MOON, MOON_DIRECTION, nightLink, passNight, skyDirection } from "@/game/world/night/night";
import { gazeAtMoon } from "@/game/world/night/NightWatch";
import { SkySight } from "@/game/world/night/sight";
import { SKY_FRAGMENT } from "@/game/world/night/sky";
import { ShaderLib } from "three";

const RAD = Math.PI / 180;
const FRAME = 1 / 60;
const PATH: MeteorPath = { from: skyDirection(6, 19), to: skyDirection(0, 14.5) };
const LOOKING: Watching = { present: true, still: true, gaze: 2, moon: true };

/** Runs the watch for some seconds and says how many stars set out. */
function run(watch: MeteorWatch, seconds: number, watching: Watching = LOOKING, find: () => MeteorPath | null = () => PATH): number {
  const before = watch.count;
  for (let step = 0; step < Math.round(seconds / FRAME); step += 1) watch.update(FRAME, watching, find);
  return watch.count - before;
}

/** The terrace's camera: behind somebody at (x, z) who looks down the avenue, as the follow camera puts it. */
function terraceView(x: number, z: number, pitch: number, aspect = 1.6, fov = 46): PerspectiveCamera {
  const camera = new PerspectiveCamera(fov, aspect, 0.25, 2600);
  const pivot = new Vector3(x, HQ.podium.height + 1.45, z);
  camera.position.set(pivot.x, pivot.y + Math.sin(pitch) * 5.4, pivot.z - Math.cos(pitch) * 5.4);
  camera.lookAt(pivot);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

describe("the first falling star", () => {
  it("goes by after five seconds of looking at the Moon, and not before", () => {
    const watch = new MeteorWatch(() => 0.5);
    expect(run(watch, 4.9)).toBe(0);
    expect(watch.seen).toBe(false);
    expect(run(watch, 0.2)).toBe(1);
    expect(watch.seen).toBe(true);
  });

  it("starts the count again whenever the look is broken", () => {
    for (const broken of [{ still: false }, { moon: false }, { present: false }, { gaze: METEOR.leave + 0.5 }]) {
      const watch = new MeteorWatch(() => 0.5);
      expect(run(watch, 4)).toBe(0);
      run(watch, 0.1, { ...LOOKING, ...broken });
      expect(watch.focused, JSON.stringify(broken)).toBe(0);
      expect(run(watch, 4.8)).toBe(0);
      expect(run(watch, 0.4)).toBe(1);
    }
  });

  it("forgives a hand that trembles, once it is looking", () => {
    const watch = new MeteorWatch(() => 0.5);
    // Between the two limits it does not begin to count...
    expect(run(watch, 6, { ...LOOKING, gaze: 7 })).toBe(0);
    expect(watch.focused).toBe(0);
    // ...but it does not stop either.
    run(watch, 2);
    run(watch, 2, { ...LOOKING, gaze: 7 });
    expect(watch.focused).toBeGreaterThan(3.9);
  });

  it("happens once a visit, however long somebody goes on looking, and wherever they go in between", () => {
    const watch = new MeteorWatch(() => 0);
    run(watch, 5.2);
    expect(run(watch, METEOR.interval.min - 1)).toBe(0);
    watch.clear();
    expect(watch.seen).toBe(true);
    run(watch, 6, { ...LOOKING, present: false });
    // Back on the terrace: the wait goes on from where it was.
    expect(run(watch, 0.5)).toBe(0);
    expect(run(watch, 2)).toBe(1);
  });

  it("waits, without losing the look, when there is no open sky to fall through", () => {
    const watch = new MeteorWatch(() => 0.5);
    expect(run(watch, 8, LOOKING, () => null)).toBe(0);
    expect(watch.seen).toBe(false);
    expect(run(watch, METEOR.retry + 0.05)).toBe(1);
  });

  it("owes nothing for the time the page was away", () => {
    const watch = new MeteorWatch(() => 0.5);
    run(watch, 4.5);
    watch.update(60, LOOKING, () => PATH);
    expect(watch.focused).toBe(0);
    expect(watch.count).toBe(0);
    run(watch, 5.2);
    const due = watch.due;
    watch.update(600, LOOKING, () => PATH);
    expect(watch.count).toBe(1);
    expect(watch.due).toBeCloseTo(due, 5);
  });
});

describe("the falling stars after it", () => {
  it("are 45 to 90 seconds of the terrace apart, one at a time", () => {
    for (const roll of [0, 0.5, 0.999]) {
      const watch = new MeteorWatch(() => roll);
      run(watch, 5.2);
      const { min, max } = METEOR.interval;
      const wait = min + (max - min) * roll;
      expect(run(watch, wait - 1.2)).toBe(0);
      expect(run(watch, 1.6)).toBe(1);
      // Away from the terrace the wait stands still.
      expect(run(watch, 200, { ...LOOKING, present: false })).toBe(0);
    }
  });

  it("do not need anybody to stand still, and one with nowhere to be seen is let go of", () => {
    const watch = new MeteorWatch(() => 0);
    run(watch, 5.2);
    const walking: Watching = { present: true, still: false, gaze: 90, moon: false };
    expect(run(watch, METEOR.interval.min + 1, walking, () => null)).toBe(0);
    // It does not come late: another wait begins.
    expect(run(watch, METEOR.interval.min - 5, walking)).toBe(0);
    expect(run(watch, 6, walking)).toBe(1);
  });
});

describe("a falling star", () => {
  it("lasts 0.73 s, trails less than it travels, and leaves nothing behind", () => {
    const watch = new MeteorWatch(() => 0.5);
    run(watch, 5.0);
    if (!watch.flying) run(watch, FRAME * 2);
    const head = new Vector3();
    const tail = new Vector3();
    const travel = PATH.from.angleTo(PATH.to) / RAD;
    let longest = 0;
    let lit = 0;
    for (let step = 0; step < 120; step += 1) {
      const level = watch.draw(head, tail);
      if (level > 0) {
        lit += 1;
        longest = Math.max(longest, head.angleTo(tail) / RAD);
        expect(head.length()).toBeCloseTo(1, 6);
      }
      watch.update(FRAME, LOOKING, () => PATH);
    }
    expect(lit * FRAME).toBeGreaterThan(0.6);
    expect(lit * FRAME).toBeLessThan(0.78);
    expect(longest).toBeGreaterThan(MOON.radius * 2);
    expect(longest).toBeLessThan(travel);
    expect(watch.flying).toBe(false);
    expect(watch.draw(head, tail)).toBe(0);
  });
});

describe("the sky from the terrace", () => {
  const sight = new SkySight(buildDistrict());

  it("has the Moon between the towers from anywhere on the terrace, and not behind the building", () => {
    expect(MOON_DIRECTION.length()).toBeCloseTo(1, 6);
    expect(MOON_DIRECTION.z).toBeGreaterThan(0.9);
    for (const x of [-10, -5, 0, 5, 10]) {
      expect(sight.moonFrom(terraceView(x, 4.5, 0.06).position), `x ${x}`).toBe(1);
    }
  });

  it("loses it behind a tower, a tree or the visitor's own head", () => {
    // Out to the side of the plaza the row of towers closes in front of it.
    expect(sight.moonFrom(new Vector3(45, 1.7, 40))).toBeLessThan(0.5);
    const camera = terraceView(0, 4.5, 0);
    expect(sight.moonFrom(camera.position, new Vector3(0, HQ.podium.height, 4.5))).toBe(1);
    // Straight in line with the Moon, from low behind them, the character is all there is to see.
    const body = new Vector3(0, HQ.podium.height, 4.5);
    const behind = new Vector3(0, HQ.podium.height + 1.55, 4.5).addScaledVector(MOON_DIRECTION, -2.2);
    expect(sight.moonFrom(behind, body)).toBeLessThan(0.5);
  });

  it("finds a path over the Moon and to its right, coming down to the left, clear of the disc", () => {
    const camera = terraceView(0, 4.5, 0);
    sight.look(camera);
    const path = sight.path("discovery", camera.position, null, () => 0.5)!;
    expect(path).not.toBeNull();
    // Right of somebody looking down the avenue is -x.
    expect(path.from.x).toBeLessThan(MOON_DIRECTION.x);
    expect(path.from.y).toBeGreaterThan(path.to.y);
    expect(path.to.x).toBeGreaterThan(path.from.x);
    expect(path.to.y).toBeGreaterThan(MOON_DIRECTION.y);
    for (let step = 0; step <= 20; step += 1) {
      const at = new Vector3().lerpVectors(path.from, path.to, step / 20).normalize();
      expect(at.angleTo(MOON_DIRECTION) / RAD).toBeGreaterThan(MOON.radius * 1.5);
    }
  });

  it("finds one from most of the terrace, on a computer's picture and on a phone's", () => {
    for (const [aspect, fov] of [[1.6, 48], [2.19, 46], [0.46, 78]] as const) {
      for (const x of [-8, 0, 8]) {
        const camera = terraceView(x, 4.5, -0.04, aspect, fov);
        sight.look(camera);
        expect(sight.path("discovery", camera.position, null, () => 0.5), `${aspect} at ${x}`).not.toBeNull();
      }
    }
  });

  it("finds none for somebody who faces the building", () => {
    const camera = terraceView(0, 4.5, 0);
    camera.lookAt(0, 6, -40);
    camera.updateMatrixWorld();
    sight.look(camera);
    expect(sight.path("ambient", camera.position, null, () => 0.5)).toBeNull();
  });
});

describe("looking at the Moon", () => {
  it("is having it over the character's head, not under it", () => {
    // The view of the brief, and a little lower and higher.
    for (const pitch of [0.08, 0.06, 0, -0.06, -0.14]) expect(gazeAtMoon(terraceView(0, 4.5, pitch)), `pitch ${pitch}`).toBeLessThan(METEOR.enter);
    // The camera as it rests looks down: the Moon is at the edge of the picture, and nobody is looking at it.
    expect(gazeAtMoon(terraceView(0, 4.5, 0.2))).toBeGreaterThan(METEOR.leave);
  });

  it("stops counting when the view turns away, and never counts behind", () => {
    const camera = terraceView(0, 4.5, 0);
    camera.rotateY(12 * RAD);
    camera.updateMatrixWorld();
    expect(gazeAtMoon(camera)).toBeGreaterThan(METEOR.leave);
    camera.rotateY(150 * RAD);
    camera.updateMatrixWorld();
    expect(gazeAtMoon(camera)).toBeGreaterThan(90);
  });

  it("is within reach of a phone's taller picture", () => {
    expect(gazeAtMoon(terraceView(0, 4.5, 0.1, 0.46, 78))).toBeLessThan(METEOR.enter);
  });
});

describe("the night's clock", () => {
  afterEach(() => {
    nightLink.calm = false;
  });

  it("goes on by frames, drops the time the page was away, and stands still for whoever asked for calm", () => {
    const start = nightLink.seconds;
    passNight(0.016);
    expect(nightLink.seconds).toBeCloseTo(start + 0.016, 6);
    passNight(45);
    expect(nightLink.seconds).toBeCloseTo(start + 0.016, 6);
    nightLink.calm = true;
    passNight(0.016);
    expect(nightLink.seconds).toBeCloseTo(start + 0.016, 6);
  });
});

describe("the airliner", () => {
  it("is rare, crosses once, and does not set out while a star may be about to fall", () => {
    const plane = new Airliner(() => 0.5);
    for (let second = 0; second < 400; second += 1) plane.update(1, false, 900);
    expect(plane.flying).toBe(false);
    plane.update(1, true, 900);
    expect(plane.flying).toBe(true);
    expect(plane.points.visible).toBe(true);
    let seconds = 0;
    while (plane.flying && seconds < 200) {
      plane.update(0.1, true, 900);
      seconds += 0.1;
    }
    expect(seconds).toBeGreaterThan(40);
    expect(seconds).toBeLessThan(80);
    expect(plane.points.visible).toBe(false);
    for (let second = 0; second < 100; second += 1) plane.update(1, true, 900);
    expect(plane.flying).toBe(false);
    plane.dispose();
  });

  it("goes out when a star is expected", () => {
    const plane = new Airliner(() => 0.5);
    for (let second = 0; second < 130; second += 1) plane.update(1, true, 900);
    expect(plane.flying).toBe(true);
    for (let step = 0; step < 180; step += 1) plane.update(FRAME, false, 900);
    expect(plane.flying).toBe(false);
    plane.dispose();
  });
});

describe("the wall with the monogram", () => {
  const load = async () => {
    const bytes = readFileSync("public/models/environments/hq-exterior.glb");
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, "")).scene;
  };
  const middles = (mesh: Mesh): Vector3[] => {
    const { index } = mesh.geometry;
    const position = mesh.geometry.getAttribute("position");
    const found: Vector3[] = [];
    for (let at = 0; at < index!.count; at += 3) {
      const middle = new Vector3();
      for (const step of [0, 1, 2]) middle.add(new Vector3().fromBufferAttribute(position, index!.getX(at + step)).applyMatrix4(mesh.matrixWorld));
      found.push(middle.divideScalar(3));
    }
    return found;
  };

  it("is taken out of the steel whole, and leaves the vestibule and the lifts' cabins as they were", async () => {
    const scene = await load();
    const materials = createExteriorMaterials(new Texture());
    let steel: Mesh | null = null;
    scene.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.isMesh && (mesh.material as { name: string }).name === "steel") {
        mesh.material = materials.surfaces.steel;
        steel = mesh;
      }
    });
    const before = steel!.geometry.index!.count;
    const wall = cutWall(scene, materials.surfaces.steel)!;
    expect(wall).not.toBeNull();
    expect(wall.geometry.index!.count + steel!.geometry.index!.count).toBe(before);
    // Every triangle on its own side, and the same vertices for both.
    for (const middle of middles(wall)) expect(onWall(middle)).toBe(true);
    for (const middle of middles(steel!)) expect(onWall(middle)).toBe(false);
    expect(wall.geometry.getAttribute("position")).toBe(steel!.geometry.getAttribute("position"));
    // Nothing of what is left is outside: the steel that remains is the vestibule's and the lifts'.
    for (const { x, z } of middles(steel!)) {
      expect(z).toBeLessThan(0.5);
      expect(Math.abs(x)).toBeLessThan(18);
    }
    // And the front is there: the monogram has something behind it.
    const front = middles(wall).filter(({ z }) => Math.abs(z - HQ.slab.frontZ) < 0.02);
    expect(front.length).toBeGreaterThanOrEqual(3);
    materials.dispose();
  });

  it("is matt and lighter than the sky, and its lamps stand where the wall is seen", () => {
    expect(WALL_FINISH.roughness).toBeGreaterThan(0.8);
    for (const x of WALL_LIGHT.lamps) {
      expect(x).toBeGreaterThan(HQ.arch.right.outerX);
      expect(x).toBeLessThan(HQ.slab.east);
    }
    // Its darkest, at the summit, against the sky behind it there.
    const summit = WALL_FINISH.albedo[0] * WALL_LIGHT.glow.summit;
    expect(summit).toBeGreaterThan(0.0082 * 1.4);
    // The monogram sits inside one course of its panels: no joint crosses a stroke's end.
    const ys = MONOGRAM.map(([, y]) => y);
    expect(Math.floor(Math.min(...ys) / 5.4)).toBe(Math.floor(Math.max(...ys) / 5.4));
  });

  it("goes down with the rest of the building's light, and patches the installed three", () => {
    const materials = createExteriorMaterials(new Texture());
    materials.setPower(0.25);
    expect(materials.wall.lightMapIntensity).toBeCloseTo(Math.PI * 0.25, 6);
    expect(materials.wall.defines!.ARCH_KIND).toBe(WALL_KIND);
    expect(materials.wall.metalness).toBe(0);
    materials.dispose();
    const shader = { vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {} };
    patchArchShader(shader, {} as ArchUniforms);
    expect(shader.fragmentShader).toContain(`ARCH_KIND == ${WALL_KIND}`);
    expect(shader.fragmentShader.indexOf("vec3 archWallLight(")).toBeLessThan(shader.fragmentShader.indexOf("irradiance += archWallLight("));
  });
});

describe("the face of the Moon", () => {
  it("has its seas darker than its lands, where they are, and no dark side", () => {
    // Turned back to north up: the map is drawn as it hangs in the sky, leaning.
    const at = (x: number, y: number) => moonFace(x * Math.cos(0.42) - y * Math.sin(0.42), x * Math.sin(0.42) + y * Math.cos(0.42));
    const seas = [at(0.24, 0.43), at(0.43, 0.13), at(-0.3, 0.5)];
    const lands = [at(0.1, -0.6), at(0.25, -0.75), at(0, 0.02)];
    expect(Math.max(...seas)).toBeLessThan(Math.min(...lands) * 0.8);
    for (let turn = 0; turn < 12; turn += 1) expect(moonFace(Math.cos(turn) * 0.97, Math.sin(turn) * 0.97)).toBeGreaterThan(0.12);
    const map = createMoonMap();
    expect(map.image.width).toBe(MOON_MAP);
    expect(Math.max(...(map.image.data as Uint8Array))).toBeLessThan(255);
    map.dispose();
  });
});

describe("the Moon on the stone", () => {
  it("is the building's: a floor's room is given none", () => {
    const read = (materials: ReturnType<typeof createExteriorMaterials>) => {
      const shader = { vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {} as Record<string, { value: unknown }> };
      materials.surfaces.terrace.onBeforeCompile(shader as never, null as never);
      return shader.uniforms.uArchMoon!;
    };
    const room = createExteriorMaterials(new Texture());
    expect((read(room).value as Vector4).w).toBe(0);
    const moon = { value: new Vector4(0, 0, 1, 1) };
    const building = createExteriorMaterials(new Texture(), { moon });
    expect(read(building)).toBe(moon);
    room.dispose();
    building.dispose();
  });

  it("is drawn once: one disc in the sky's shader, sized as an angle", () => {
    expect(SKY_FRAGMENT.match(/textureLod\( tMoon/g)).toHaveLength(1);
    const share = Math.tan(MOON.radius * RAD) / Math.tan(23 * RAD);
    expect(share).toBeGreaterThan(0.05);
    expect(share).toBeLessThan(0.07);
  });
});
