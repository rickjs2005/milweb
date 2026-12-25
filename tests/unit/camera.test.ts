import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { DESIGN_ASPECT, verticalFov } from "@/game/camera/framing";
import {
  CASTING_HEADING,
  CASTING_SHOT,
  CASTING_SPOT,
  neighbourShot,
  PORTRAIT_ASPECT,
  shotMove,
  SHOTS,
  shotIndex,
  SPAWN,
  SPAWN_HEADING,
  type CameraPose,
  type Shot,
} from "@/game/camera/shots";
import { zoneAt } from "@/game/world/zones";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import manifest from "@/game/world/exterior/manifest.json";
import { groundHeight, HQ, insideBuildingMass, type Vec3 } from "@/game/world/layout";

const PHONE = 9 / 19.5;
/** Every move a shot can perform: the 16:9 one and, when it has one, the upright recomposition. */
const movesOf = (shot: Shot) => [
  { label: shot.id, ...shotMove(shot, 16 / 9) },
  ...(shot.portrait ? [{ label: `${shot.id} (portrait)`, ...shot.portrait }] : []),
];

const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

describe("exterior shots", () => {
  it("have unique ids, a title and a note in every language, and a positive duration", () => {
    expect(new Set(SHOTS.map((shot) => shot.id)).size).toBe(SHOTS.length);
    for (const shot of SHOTS) {
      // The shot carries no words of its own: the interface looks them up by its id.
      expect(Object.keys(shot)).not.toContain("title");
      for (const locale of LOCALES) {
        const words = DICTIONARIES[locale].shots[shot.id];
        expect(words.title.length, `${locale} ${shot.id}`).toBeGreaterThan(0);
        expect(words.note.length, `${locale} ${shot.id}`).toBeGreaterThan(0);
      }
      expect(shot.duration).toBeGreaterThan(5);
      expect(shot.fov).toBeGreaterThan(20);
      expect(shot.fov).toBeLessThan(60);
    }
  });

  it("never put the camera inside a wall, under the ground or out in the fog", () => {
    for (const move of [...SHOTS, CASTING_SHOT].flatMap(movesOf)) {
      for (let step = 0; step <= 20; step += 1) {
        const position = lerp(move.from.position, move.to.position, step / 20);
        const [x, y, z] = position;
        const label = `${move.label} @ ${step / 20}`;
        expect(insideBuildingMass(position), `${label} is inside the building`).toBe(false);
        expect(y - groundHeight(x, z), `${label} is too close to the ground`).toBeGreaterThan(1.2);
        expect(Math.hypot(x, z), `${label} is too far away`).toBeLessThan(70);
        expect(z, `${label} is behind the façade`).toBeGreaterThan(0);
      }
    }
  });

  it("always look at something in front of the camera, at the building", () => {
    const aimsAtBuilding = ({ target }: CameraPose) =>
      // The building, or the wall with its name on the edge of the terrace.
      Math.abs(target[0]) <= HQ.facade.halfWidth && target[1] > 0 && target[1] < HQ.facade.top && target[2] <= HQ.podium.frontZ + 0.1;
    for (const move of SHOTS.flatMap(movesOf)) {
      for (const pose of [move.from, move.to]) {
        expect(aimsAtBuilding(pose), `${move.label} looks away from the building`).toBe(true);
        expect(Math.hypot(...lerp(pose.position, pose.target, 1).map((v, i) => v - pose.position[i]!))).toBeGreaterThan(3);
      }
    }
  });

  it("never crops the lettering mid-word on an upright phone", () => {
    // Horizontal position of a world point in the frame: -1 is the left edge, +1 the right.
    const frameX = (pose: CameraPose, point: Vec3, fov: number) => {
      const forward = pose.target.map((v, i) => v - pose.position[i]!) as [number, number, number];
      const length = Math.hypot(...forward);
      const f = forward.map((v) => v / length) as [number, number, number];
      // right = forward x up, with up = +y
      const r: [number, number, number] = [-f[2], 0, f[0]];
      const rLength = Math.hypot(...r);
      const v = point.map((value, i) => value - pose.position[i]!);
      const x = (v[0]! * r[0] + v[2]! * r[2]) / rLength;
      const depth = v[0]! * f[0] + v[1]! * f[1] + v[2]! * f[2];
      const halfWidth = Math.tan((verticalFov(fov, PHONE) * Math.PI) / 360) * PHONE;
      return depth > 0 ? x / depth / halfWidth : Number.POSITIVE_INFINITY;
    };

    const { sign } = manifest;
    const y = HQ.sign.centerY;
    const z = HQ.podium.frontZ + 0.13;
    const left: Vec3 = [sign.left, y, z];
    const right: Vec3 = [sign.left + sign.width, y, z];

    for (const shot of SHOTS) {
      const move = shotMove(shot, PHONE);
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const pose: CameraPose = {
          position: lerp(move.from.position, move.to.position, t),
          target: lerp(move.from.target, move.to.target, t),
        };
        const a = frameX(pose, left, shot.fov);
        const b = frameX(pose, right, shot.fov);
        const whollyIn = Math.abs(a) < 0.94 && Math.abs(b) < 0.94;
        const whollyOut = Math.min(Math.abs(a), Math.abs(b)) > 1.02 && Math.sign(a) === Math.sign(b);
        expect(whollyIn || whollyOut, `${shot.id} @ ${t}: lettering spans ${a.toFixed(2)}..${b.toFixed(2)}`).toBe(true);
      }
    }
    expect(PHONE).toBeLessThan(PORTRAIT_ASPECT);
  });

  it("brings the threshold shot within reach of the door sensor and no other", () => {
    const doorDistance = (position: Vec3) => Math.hypot(position[0], position[2] - HQ.doors.z);
    const threshold = SHOTS[shotIndex("threshold")]!;
    expect(doorDistance(threshold.from.position)).toBeGreaterThan(8.5);
    expect(doorDistance(threshold.to.position)).toBeLessThan(7);
    for (const move of SHOTS.filter((candidate) => candidate.id !== "threshold").flatMap(movesOf)) {
      for (let step = 0; step <= 20; step += 1) {
        expect(doorDistance(lerp(move.from.position, move.to.position, step / 20)), move.label).toBeGreaterThan(8.5);
      }
    }
  });

  it("cycle in both directions and wrap around", () => {
    const first = SHOTS[0].id;
    const last = SHOTS[SHOTS.length - 1]!.id;
    expect(neighbourShot(first, -1)).toBe(last);
    expect(neighbourShot(last, 1)).toBe(first);
    expect(neighbourShot(first, SHOTS.length)).toBe(first);
    expect(neighbourShot(first, 1)).toBe(SHOTS[1]!.id);
  });
});

describe("casting and spawn", () => {
  it("stands the candidate on the terrace, facing the plaza, out of the door sensor's reach", () => {
    const [x, y, z] = CASTING_SPOT;
    expect(zoneAt(x, z)).toBe("terrace");
    expect(y).toBe(groundHeight(x, z));
    expect(CASTING_HEADING).toBe(0); // +z: towards the plaza and the camera
    // The doors must stay shut behind whoever is being chosen (sensor opens at 7 m).
    expect(Math.hypot(x, z - HQ.doors.z)).toBeGreaterThan(7.3);
  });

  it("looks at the candidate from in front, from below their head", () => {
    for (const move of movesOf(CASTING_SHOT)) {
      for (const pose of [move.from, move.to]) {
        const [cx, cy, cz] = pose.position;
        expect(cz, move.label).toBeGreaterThan(CASTING_SPOT[2] + 3); // on the plaza side
        expect(cy, move.label).toBeLessThan(CASTING_SPOT[1] + 1.75);
        expect(Math.hypot(cx - CASTING_SPOT[0], cz - CASTING_SPOT[2]), move.label).toBeLessThan(9);
        expect(pose.target[2]).toBe(CASTING_SPOT[2]);
      }
    }
    // At 16:9 the aim is chest height, give or take: the candidate is the middle of the frame.
    const wide = shotMove(CASTING_SHOT, 16 / 9);
    for (const pose of [wide.from, wide.to]) {
      expect(pose.target[1]).toBeGreaterThan(CASTING_SPOT[1] + 0.8);
      expect(pose.target[1]).toBeLessThan(CASTING_SPOT[1] + 1.5);
    }
  });

  it("on an upright screen stands the candidate in the upper half, clear of the choices below", () => {
    // Where a point lands down the screen: 0 is the top edge, 1 the bottom.
    const down = (pose: CameraPose, point: Vec3): number => {
      const forward = pose.target.map((value, i) => value - pose.position[i]!);
      const length = Math.hypot(...forward);
      const f = forward.map((value) => value / length);
      const flat = Math.hypot(f[0]!, f[2]!);
      // The camera's up vector, for a camera that does not roll.
      const up = [(-f[0]! * f[1]!) / flat, flat, (-f[2]! * f[1]!) / flat];
      const v = point.map((value, i) => value - pose.position[i]!);
      const depth = v[0]! * f[0]! + v[1]! * f[1]! + v[2]! * f[2]!;
      const height = v[0]! * up[0]! + v[1]! * up[1]! + v[2]! * up[2]!;
      const half = Math.tan((verticalFov(CASTING_SHOT.fov, PHONE) * Math.PI) / 360);
      return 0.5 - height / depth / half / 2;
    };
    const feet: Vec3 = [...CASTING_SPOT];
    const head: Vec3 = [CASTING_SPOT[0], CASTING_SPOT[1] + 1.8, CASTING_SPOT[2]];

    const move = shotMove(CASTING_SHOT, PHONE);
    expect(move).toBe(CASTING_SHOT.portrait);
    for (const pose of [move.from, move.to]) {
      // Under the header, and with the feet above the middle: the list starts just below it.
      expect(down(pose, head)).toBeGreaterThan(0.2);
      expect(down(pose, feet)).toBeLessThan(0.5);
      // The terrace is still seen from above, however slightly: the feet stand on something.
      expect(pose.position[1]).toBeGreaterThan(CASTING_SPOT[1] + 0.2);
    }
  });

  it("keeps the candidate inside the frame on desktop and on a phone", () => {
    const chest: Vec3 = [CASTING_SPOT[0], CASTING_SPOT[1] + 1.1, CASTING_SPOT[2]];
    for (const aspect of [16 / 9, PHONE]) {
      const move = shotMove(CASTING_SHOT, aspect);
      for (const pose of [move.from, move.to]) {
        const forward = pose.target.map((v, i) => v - pose.position[i]!);
        const length = Math.hypot(...forward);
        const f = forward.map((v) => v / length);
        const rLength = Math.hypot(f[2]!, f[0]!);
        const v = chest.map((value, i) => value - pose.position[i]!);
        const x = (v[0]! * -f[2]! + v[2]! * f[0]!) / rLength;
        const depth = v[0]! * f[0]! + v[1]! * f[1]! + v[2]! * f[2]!;
        const half = Math.tan((verticalFov(CASTING_SHOT.fov, aspect) * Math.PI) / 360) * aspect;
        expect(Math.abs(x / depth / half), `aspect ${aspect.toFixed(2)}`).toBeLessThan(0.75);
      }
    }
  });

  it("leaves the face and the monogram clear of the glass's posts, whole, on every shape of screen, with whoever receives in sight", () => {
    const { doors, portal, reception, lobbyMark, reception: { guide } } = HQ;
    const middle = (doors.leafWidth + portal.halfWidth) / 2;
    /** The upright steel at the doors: a jamb with the leaf's own stile, the post between it and the porch, and the porch's end. */
    const posts = [-1, 1].flatMap((side) => [[side * (doors.leafWidth - 0.06), side * (doors.leafWidth + 0.07)], [side * (middle - 0.025), side * (middle + 0.025)], [side * (portal.halfWidth - 0.07), side * portal.halfWidth]].map(([a, b]) => [Math.min(a!, b!), Math.max(a!, b!)] as const));
    const wall = reception.backZ + lobbyMark.proud;
    for (const [width, height] of [[1440, 900], [1920, 870], [1280, 720], [1024, 768], [390, 844], [360, 740]] as const) {
      const aspect = width / height;
      const move = shotMove(CASTING_SHOT, aspect);
      for (const pose of [move.from, move.to]) {
        const [cx, , cz] = pose.position;
        /** Where the line to a point crosses the doors. */
        const crosses = (x: number, z: number) => cx + ((x - cx) * (cz - doors.z)) / (cz - z);
        const clear = (x: number, z: number, half: number, label: string) => {
          const [a, b] = [crosses(x - half, z), crosses(x + half, z)];
          for (const [p, q] of posts) expect(b < p || a > q, `${width}x${height}: a post (${p.toFixed(2)}) over ${label} (${a.toFixed(2)} to ${b.toFixed(2)})`).toBe(true);
        };
        clear(CASTING_SPOT[0], CASTING_SPOT[2], 0.14, "the face");
        clear(0, wall, lobbyMark.width / 2, "the monogram");
        clear(guide.post.x, guide.post.z, 0.12, "whoever receives");

        const lens = new PerspectiveCamera(verticalFov(CASTING_SHOT.fov, aspect), aspect, 0.1, 100);
        lens.position.set(...pose.position);
        lens.lookAt(...pose.target);
        lens.updateMatrixWorld();
        const across = (x: number, y: number, z: number) => (new Vector3(x, y, z).project(lens).x + 1) / 2;
        const down = (x: number, y: number, z: number) => (1 - new Vector3(x, y, z).project(lens).y) / 2;
        const mark = { left: across(-lobbyMark.width / 2, lobbyMark.centerY, wall), right: across(lobbyMark.width / 2, lobbyMark.centerY, wall), top: down(0, lobbyMark.centerY + lobbyMark.height / 2, wall) };
        const figure = across(CASTING_SPOT[0], CASTING_SPOT[1] + 1.4, CASTING_SPOT[2]);
        expect(mark.right, `${width}x${height}`).toBeLessThan(0.985);
        expect(mark.top, `${width}x${height}`).toBeGreaterThan(0.03);
        // Beside the figure, and not behind it.
        expect(mark.left - figure, `${width}x${height}`).toBeGreaterThan(0.12);
        // From the head to the shoes; and, on a wide screen, with the left third left to the choices.
        expect(down(CASTING_SPOT[0], CASTING_SPOT[1], CASTING_SPOT[2]), `${width}x${height}`).toBeLessThan(0.95);
        expect(down(CASTING_SPOT[0], CASTING_SPOT[1] + 1.8, CASTING_SPOT[2]), `${width}x${height}`).toBeGreaterThan(0.08);
        if (aspect > 1) expect(across(CASTING_SPOT[0] - 0.4, CASTING_SPOT[1] + 1, CASTING_SPOT[2]), `${width}x${height}`).toBeGreaterThan(0.4);
      }
    }
  });

  it("starts play on the plaza axis, looking at the building", () => {
    expect(zoneAt(SPAWN[0], SPAWN[2])).toBe("plaza");
    expect(SPAWN[1]).toBe(0);
    expect(SPAWN[0]).toBe(0);
    expect(SPAWN_HEADING).toBe(Math.PI); // -z: the façade
  });
});

describe("verticalFov", () => {
  it("keeps the designed lens at 16:9 and wider", () => {
    expect(verticalFov(40, DESIGN_ASPECT)).toBe(40);
    expect(verticalFov(40, 21 / 9)).toBe(40);
  });

  it("opens up progressively as the viewport gets narrower", () => {
    const landscape = verticalFov(40, 4 / 3);
    const square = verticalFov(40, 1);
    const phone = verticalFov(40, 9 / 19.5);
    expect(landscape).toBeGreaterThan(40);
    expect(square).toBeGreaterThan(landscape);
    expect(phone).toBeGreaterThan(square);
  });

  it("never becomes a fisheye, and survives nonsense input", () => {
    expect(verticalFov(46, 0.3)).toBeLessThanOrEqual(78);
    expect(verticalFov(40, 0)).toBe(40);
    expect(verticalFov(40, Number.NaN)).toBe(40);
  });

  it("shows less width on a phone than on a desktop, but more than a plain crop would", () => {
    const horizontal = (vertical: number, aspect: number) =>
      2 * Math.atan(Math.tan((vertical * Math.PI) / 360) * aspect) * (180 / Math.PI);
    const phoneAspect = 9 / 19.5;
    const desktop = horizontal(40, DESIGN_ASPECT);
    const cropped = horizontal(40, phoneAspect);
    const adapted = horizontal(verticalFov(40, phoneAspect), phoneAspect);
    expect(adapted).toBeGreaterThan(cropped * 1.5);
    expect(adapted).toBeLessThan(desktop);
  });
});
