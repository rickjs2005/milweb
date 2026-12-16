import { PerspectiveCamera, Plane, Texture, Vector3, Vector4 } from "three";
import { MOODS } from "@/game/world/floors/Gallery";
import { describe, expect, it } from "vitest";
import { FOLLOW_CAMERA, REST_PITCH } from "@/game/camera/follow";
import { SURFACES } from "@/game/world/exterior/contract";
import { createExteriorMaterials } from "@/game/world/exterior/materials";
import { clipProjection, PlanarReflection } from "@/game/world/exterior/planarReflection";
import { ROOM_DEPTH, WING_FRAGMENT } from "@/game/world/facade/WingGlazing";
import {
  groundHeight,
  HQ,
  inLobbyVolume,
  LOBBY_FACE_REACH,
  LOBBY_VOLUME,
  STAIRS_BOTTOM_Z,
  type Vec3,
} from "@/game/world/layout";
import { FLOORS } from "@/game/world/places";
import { zoneAt } from "@/game/world/zones";

const inBox = (point: Vec3, min: Vec3, max: Vec3) => point.every((value, axis) => value >= min[axis]! && value <= max[axis]!);
const inLobby = (point: Vec3) =>
  inBox(point, LOBBY_VOLUME.min, LOBBY_VOLUME.max) && !inBox(point, LOBBY_VOLUME.porchMin, LOBBY_VOLUME.porchMax);

describe("the lobby, as the reflections know it", () => {
  const { podium, portal, reception, lifts } = HQ;
  const floor = podium.height;

  it("is where the zones say the lobby is: the doors are the threshold, not the glass", () => {
    for (let x = -26; x <= 26; x += 0.7) {
      for (let z = -16.9; z <= 12; z += 0.37) {
        // The strip the cabins stand in, behind the lobby's east wall, is the lobby's while they
        // stand at it (the zones call a cabin "lift"; between the cabins it is solid wall).
        const zone = zoneAt(x, z);
        if (x > reception.halfWidth && x < lifts.wallX + lifts.wall + lifts.cabinDepth + 0.1) continue;
        expect(inLobby([x, floor, z]), `floor at ${x.toFixed(1)}, ${z.toFixed(2)} (${zone})`).toBe(zone === "reception");
      }
    }
  });

  it("takes the cabins of the lifts with it, and stops at their backs", () => {
    const back = lifts.wallX + lifts.wall + lifts.cabinDepth;
    for (const z of lifts.centersZ) {
      expect(inLobby([back - 0.01, floor + 1, z])).toBe(true);
      expect(inLobby([back + 0.2, floor + 1, z])).toBe(false);
    }
  });

  it("holds its own walls, floor and ceiling well inside, and leaves the porch's to the plaza", () => {
    const walls: Vec3[] = [
      [-reception.halfWidth, 5, -8],
      [reception.halfWidth, 5, -8],
      [0, 5, reception.backZ],
      [3, floor, -8],
      [3, reception.ceiling, -8],
      // The inside of the wall the glass is set in, and the outside of the porch's steel box.
      [-10, 9, -0.02],
      [portal.halfWidth + 0.18, 3, -1.2],
      [0, portal.top + 0.18, -1.2],
      [portal.halfWidth + 0.1, 3, -portal.depth],
    ];
    for (const point of walls) expect(inLobby(point), point.join(", ")).toBe(true);

    const porch: Vec3[] = [
      [-portal.halfWidth, 3, -1.2],
      [portal.halfWidth, 3, -1.2],
      [0, portal.top, -1.2],
      [0, floor, -1.2],
      // The front of the porch's box and the terrace before the glass face the plaza.
      [0, portal.top + 0.1, 0],
      [8, floor, 0.3],
    ];
    for (const point of porch) expect(inLobby(point), point.join(", ")).toBe(false);
  });

  it("takes its picture from inside the room, over everybody's head, clear of the porch", () => {
    expect(inLobby(LOBBY_VOLUME.probe)).toBe(true);
    expect(LOBBY_VOLUME.probe[1]).toBeGreaterThan(floor + 2.5);
    expect(LOBBY_VOLUME.probe[1]).toBeLessThan(reception.ceiling - 2.5);
    expect(LOBBY_VOLUME.probe[2]).toBeLessThan(-portal.depth - 2);
    expect(LOBBY_VOLUME.probe[2]).toBeGreaterThan(reception.desk.frontZ + 2);
  });
});

describe("the mirror pass", () => {
  const camera = () => {
    const view = new PerspectiveCamera(50, 16 / 9, 0.25, 2600);
    view.position.set(3, 112, -2);
    view.lookAt(-6, 108.4, -9);
    view.updateMatrixWorld();
    view.updateProjectionMatrix();
    return view;
  };
  const project = (matrix: { elements: ArrayLike<number> }, point: Vector3) => {
    const clip = new Vector4(point.x, point.y, point.z, 1).applyMatrix4(matrix as never);
    return [clip.x / clip.w, clip.y / clip.w, clip.z / clip.w] as const;
  };

  it("finds a point of the floor where its mirror image is: the camera's own place for it, left for right", () => {
    const view = camera();
    const pass = new PlanarReflection();
    const planeY = 108;
    pass.aimFrom(view, planeY, true);
    for (const [x, z] of [[-6, -9], [-10, -14], [2, -6], [-3, -4.5]] as const) {
      const onFloor = new Vector3(x, planeY, z);
      const [u, v] = project(pass.matrix, onFloor);
      const seen = onFloor.clone().project(view);
      // The mirror's picture is addressed in UV, the camera's in NDC. A point of the mirror
      // itself is at the same height in both, and on the other side: it is a mirror image.
      expect(u).toBeCloseTo(1 - (seen.x * 0.5 + 0.5), 5);
      expect(v).toBeCloseTo(seen.y * 0.5 + 0.5, 5);
    }
    pass.dispose();
  });

  it("draws nothing that is under the floor: the city below an office is not in its reflection", () => {
    const view = camera();
    const pass = new PlanarReflection();
    const planeY = 108;
    const mirror = pass.aimFrom(view, planeY, true);
    const depth = (point: Vector3) => point.clone().applyMatrix4(mirror.matrixWorldInverse).applyMatrix4(mirror.projectionMatrix).z;
    // On the floor: exactly on the near plane. Above it: in the picture. Below: cut.
    expect(depth(new Vector3(-6, planeY, -9))).toBeCloseTo(-1, 4);
    expect(depth(new Vector3(-6, planeY + 2, -9))).toBeGreaterThan(-1);
    expect(depth(new Vector3(-6, planeY + 2, -9))).toBeLessThan(1);
    expect(depth(new Vector3(-40, 20, -60))).toBeLessThan(-1);
    expect(depth(new Vector3(-6, planeY - 0.5, -9))).toBeLessThan(-1);
    pass.dispose();
  });

  it("leaves the plaza's pass as it was: no cut, the camera's own projection", () => {
    const view = camera();
    view.position.set(2, 3, 20);
    view.lookAt(0, 1, 0);
    view.updateMatrixWorld();
    const pass = new PlanarReflection();
    const mirror = pass.aimFrom(view, 0, false);
    expect(mirror.projectionMatrix.elements).toEqual(view.projectionMatrix.elements);
    expect(mirror.position.y).toBeCloseTo(-3, 6);
    pass.dispose();
  });

  it("tilts only the depth row of a projection", () => {
    const view = camera();
    const before = [...view.projectionMatrix.elements];
    const plane = new Plane(new Vector3(0.36, 0.48, -0.8), -3);
    const after = clipProjection(view.projectionMatrix.clone(), plane).elements;
    for (const index of [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15]) expect(after[index]).toBe(before[index]);
    expect(after[2]).not.toBe(before[2]);
  });

  it("is given to the rooms that have something to show in their floor: the cinema, the city's window, and the darkened gallery of projects", () => {
    // The Projects floor since 15 Dec 2026: a dark gallery whose lit stations shine in its floor
    // (Rick's references for its arrival). The sketch room and the Lab do not mirror.
    expect(FLOORS.filter((floor) => floor.mirror).map((floor) => floor.id)).toEqual(["projects", "media", "office"]);
    // The big screen, the city in the window, and the stations lit as works in a gallery.
    expect(FLOORS.find((floor) => floor.id === "media")!.bigScreen).not.toBeNull();
    expect(FLOORS.find((floor) => floor.id === "office")!.window).toBe(true);
    expect(MOODS.projects).toBeDefined();
  });
});

describe("the materials", () => {
  const mirroring = (materials: ReturnType<typeof createExteriorMaterials>) =>
    SURFACES.filter((name) => "ARCH_PLANAR" in (materials.surfaces[name].defines ?? {}));

  it("mirror on the plaza and the pools for the building, and finish them to suit", () => {
    const materials = createExteriorMaterials(new Texture(), { lobby: LOBBY_VOLUME });
    expect(mirroring(materials)).toEqual([]);
    // Without the pass the plaza is honed, so that the probe's wrong perspective does not show.
    const honed = materials.surfaces.paving.roughness;
    materials.setPlanarEnabled(true);
    expect(mirroring(materials)).toEqual(["paving", "water"]);
    expect(materials.surfaces.paving.roughness).toBeLessThan(honed);
    materials.setPlanarEnabled(false);
    expect(mirroring(materials)).toEqual([]);
    expect(materials.surfaces.paving.roughness).toBe(honed);
    materials.dispose();
  });

  it("mirror in the floor of a room that shines and nowhere else; in a gallery, nowhere", () => {
    const shining = createExteriorMaterials(new Texture(), { mirrors: ["terrace"] });
    const before = shining.surfaces.terrace.roughness;
    shining.setPlanarEnabled(true);
    expect(mirroring(shining)).toEqual(["terrace"]);
    // The floor is the same stone with or without its mirror image.
    expect(shining.surfaces.terrace.roughness).toBe(before);
    shining.dispose();

    const gallery = createExteriorMaterials(new Texture(), { mirrors: [] });
    gallery.setPlanarEnabled(true);
    expect(mirroring(gallery)).toEqual([]);
    gallery.dispose();
  });

  it("give the lobby its probe only where there is a lobby", () => {
    const probe = new Texture();
    const uniformsOf = (materials: ReturnType<typeof createExteriorMaterials>) => {
      const shader = { vertexShader: "", fragmentShader: "", uniforms: {} as Record<string, { value: unknown }> };
      // The patch refuses a shader that is not three's: the uniforms are assigned before it does.
      try {
        materials.surfaces.terrace.onBeforeCompile(shader as never, null as never);
      } catch {
        // Expected: there are no anchors in an empty shader.
      }
      return shader.uniforms;
    };

    const building = createExteriorMaterials(new Texture(), { lobby: LOBBY_VOLUME });
    expect(uniformsOf(building).uArchLobbyMix!.value).toBe(0);
    building.setLobbyProbe(probe);
    expect(uniformsOf(building).uArchLobbyMix!.value).toBe(1);
    expect(uniformsOf(building).tArchLobbyEnv!.value).toBe(probe);
    expect((uniformsOf(building).uArchLobbyProbe!.value as Vector3).toArray()).toEqual([...LOBBY_VOLUME.probe]);
    building.setLobbyProbe(null);
    expect(uniformsOf(building).uArchLobbyMix!.value).toBe(0);
    building.dispose();

    // A floor's room has one probe, the scene's: asking changes nothing.
    const room = createExteriorMaterials(new Texture());
    room.setLobbyProbe(probe);
    expect(uniformsOf(room).uArchLobbyMix!.value).toBe(0);
    expect(uniformsOf(room).tArchLobbyEnv!.value).toBeNull();
    room.dispose();
  });
});

describe("glass and its frames, in the wall between the lobby and the plaza", () => {
  const { podium, portal, doors, reception, signWall, sign } = HQ;
  /** Where the shader asks its question for a face at `point` looking along `normal`. */
  const before = (point: Vec3, normal: Vec3): Vec3 =>
    [point[0] + normal[0] * LOBBY_FACE_REACH, point[1] + normal[1] * LOBBY_FACE_REACH, point[2] + normal[2] * LOBBY_FACE_REACH];
  const inward: Vec3 = [0, 0, -1];
  const outward: Vec3 = [0, 0, 1];

  it("asks the same question the shader asks", () => {
    expect(inLobbyVolume).toBeTypeOf("function");
    for (const point of [LOBBY_VOLUME.probe, [0, 3, -1.2], [8, podium.height, 0.3], [0, 5, -8]] as Vec3[]) {
      expect(inLobbyVolume(point)).toBe(inLobby(point));
    }
  });

  it("show the lobby on the face that looks into it, and the plaza on the face that looks out", () => {
    const panes: Vec3[] = [
      // The glass wall, beside the porch and over it.
      [-10, 5, 0],
      [9, 3, 0],
      [0, 9, 0],
      // The fixed panes at the far end of the porch, either side of the doors.
      [-3, 3, -portal.depth],
      [3, 5.5, -portal.depth],
      // The two leaves, shut and slid open: they stand a hand in front of the glazing line.
      [-0.6, 2, doors.z],
      [0.6, 5, doors.z],
      [doors.leafWidth + 0.6, 2, doors.z],
    ];
    for (const pane of panes) {
      expect(inLobbyVolume(before(pane, inward)), `inside face at ${pane.join(", ")}`).toBe(true);
      expect(inLobbyVolume(before(pane, outward)), `outside face at ${pane.join(", ")}`).toBe(false);
    }
  });

  it("do the same for the frames: a mullion, a jamb and the stile of a leaf have two fronts", () => {
    const frames: [inner: Vec3, outer: Vec3][] = [
      // A mullion of the glass wall, 0.14 m deep about the glass.
      [[-9, 6, -0.07], [-9, 6, 0.07]],
      // The jamb beside the doors, 0.10 m deep about the glazing line.
      [[doors.leafWidth + 0.03, 3, -portal.depth - 0.05], [doors.leafWidth + 0.03, 3, -portal.depth + 0.05]],
      // The stile of a leaf, 0.05 m deep about the leaf.
      [[-doors.leafWidth + 0.03, 3, doors.z - 0.025], [-doors.leafWidth + 0.03, 3, doors.z + 0.025]],
    ];
    for (const [inner, outer] of frames) {
      expect(inLobbyVolume(before(inner, inward)), `inside face at ${inner.join(", ")}`).toBe(true);
      expect(inLobbyVolume(before(outer, outward)), `outside face at ${outer.join(", ")}`).toBe(false);
    }
    // The side of a mullion is cut where the glass is: its inner half is in the room.
    expect(inLobbyVolume(before([-9, 6, -0.05], [1, 0, 0]))).toBe(true);
    expect(inLobbyVolume(before([-9, 6, 0.05], [1, 0, 0]))).toBe(false);
  });

  it("reach further than the leaves stand proud of the glazing, and no further than a hand", () => {
    const proud = doors.z - -portal.depth;
    expect(LOBBY_FACE_REACH).toBeGreaterThan(proud + 0.025);
    expect(LOBBY_FACE_REACH).toBeLessThan(0.2);
    // The metal lettering on the plaza's wall is the plaza's from every side.
    const letter: Vec3 = [sign.left + 1, sign.centerY, signWall.backZ];
    for (const normal of [inward, outward, [1, 0, 0], [0, 1, 0]] as Vec3[]) {
      expect(inLobbyVolume(before(letter, normal))).toBe(false);
    }
    expect(reception.backZ).toBeLessThan(-portal.depth);
  });

  it("carry the lobby's probe on the metal and on the glass, as the stone does", () => {
    const probe = new Texture();
    const uniformsOf = (material: { onBeforeCompile: (shader: never, renderer: never) => void }) => {
      const shader = { vertexShader: "", fragmentShader: "", uniforms: {} as Record<string, { value: unknown }> };
      try {
        material.onBeforeCompile(shader as never, null as never);
      } catch {
        // Expected: there are no anchors in an empty shader.
      }
      return shader.uniforms;
    };
    const building = createExteriorMaterials(new Texture(), { lobby: LOBBY_VOLUME });
    building.setLobbyProbe(probe);
    expect(uniformsOf(building.metal).uArchLobbyMix!.value).toBe(1);
    expect(uniformsOf(building.metal).tArchLobbyEnv!.value).toBe(probe);
    // The lightmapped surfaces' other uniforms are not the metal's business.
    expect(uniformsOf(building.metal).uArchAmbient).toBeUndefined();
    building.dispose();

    // On a floor there is no lobby: the metal and the glass reflect the room.
    const room = createExteriorMaterials(new Texture());
    room.setLobbyProbe(probe);
    expect(uniformsOf(room.metal).uArchLobbyMix!.value).toBe(0);
    room.dispose();
  });
});

describe("the doors of the entrance", () => {
  const { podium, portal, doors, lobbyMark, reception, plaza } = HQ;

  it("are as tall as the vestibule: there is no beam across the doorway", () => {
    expect(podium.height + doors.height).toBeCloseTo(portal.top, 6);
  });

  it("never put their head across the monogram, for anybody walking in from the plaza", () => {
    // Whatever runs across the top of the doorway is seen against the far wall at this height.
    const panelZ = reception.backZ + lobbyMark.proud;
    const head = podium.height + doors.height;
    const markTop = lobbyMark.centerY + lobbyMark.height / 2;
    const markBottom = lobbyMark.centerY - lobbyMark.height / 2;
    const against = (eyeY: number, eyeZ: number, y: number) => eyeY + ((y - eyeY) * (eyeZ - panelZ)) / (eyeZ - doors.z);

    for (let z = plaza.farZ; z > doors.z + 1; z -= 0.5) {
      // The follow camera at rest, behind and above a visitor standing at z on the axis.
      const feet = groundHeight(0, z);
      const eyeY = feet + FOLLOW_CAMERA.pivotHeight + FOLLOW_CAMERA.defaultDistance * Math.sin(REST_PITCH);
      const eyeZ = z + FOLLOW_CAMERA.defaultDistance * Math.cos(REST_PITCH);
      expect(against(eyeY, eyeZ, head), `head of the doorway seen from z = ${z}`).toBeGreaterThanOrEqual(markTop - 1e-6);
      // And the old head, three metres up, did lie across it from the foot of the stairs.
      if (Math.abs(z - STAIRS_BOTTOM_Z) < 0.26) {
        const old = against(eyeY, eyeZ, podium.height + 3);
        expect(old).toBeGreaterThan(markBottom);
        expect(old).toBeLessThan(markTop);
      }
    }
  });
});

describe("the glass of the wing", () => {
  it("has rooms behind it a storey deep, drawn as one ray against a box", () => {
    expect(ROOM_DEPTH).toBe(HQ.wing.storey);
    expect(WING_FRAGMENT).toContain(`#define DEPTH ${HQ.wing.storey.toFixed(2)}`);
    expect(WING_FRAGMENT).toContain("normalize( vWorld - cameraPosition )");
    // The line of sight always goes into the building, and never divides by nothing.
    expect(WING_FRAGMENT).toContain("ray.z = min( ray.z, - 1e-3 );");
    expect(WING_FRAGMENT).toContain("step( vec3( 1e-4 ), abs( ray ) )");
    // In a picture of the scene (a mirror pass, a probe) the glass is flat panes again.
    expect(WING_FRAGMENT).toContain("if ( uDepth > 0.5 ) {");
    // Far off, a bay is under a pixel: the rooms give way to the storey's average, as before.
    expect(WING_FRAGMENT).toContain("clamp( 1.6 - 1.6 * pixel.x, 0.0, 1.0 )");
    const count = (text: string) => WING_FRAGMENT.split(text).length - 1;
    expect(count("{")).toBe(count("}"));
    expect(count("(")).toBe(count(")"));
  });
});
