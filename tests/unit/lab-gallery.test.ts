import { describe, expect, it } from "vitest";
import { compose, composeClearOf, looms, MARGINS, turnTowards } from "@/game/camera/compose";
import { FOLLOW_CAMERA } from "@/game/camera/follow";
import { verticalFov } from "@/game/camera/framing";
import { worksOf } from "@/data/portfolio";
import { guideWays, specialistWays } from "@/game/interaction/guideWays";
import { interactablesAt } from "@/game/interaction/interactables";
import { routineOf } from "@/game/staff/routines";
import { CLEAR_OF_PIT, galleryLens, gallerySurface, galleryView, INSTALLATION, project, SHARE, type Rect } from "@/game/world/floors/lab/galleryView";
import { posesOf, reach } from "@/game/world/floors/lab/armPoses";
import { ARMS, ARRIVAL, BENCH_FRONT, BENCH_SLOPE, conduit, copperRun, CORE_ROUND, coreVolume, GALLERY, GALLERY_SIDE, HOLE, HOLE_CHANNEL, HOLE_PIECE, labBoxes, madeAtPit, PIT, RAIL, STATION, stationStand, thumbCorners, thumbX, walkable, WORKSHOP } from "@/game/world/floors/lab/plan";
import { HQ } from "@/game/world/layout";
import { cabinSpot, floorById, LIFT_HEADING, ROOM } from "@/game/world/places";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { FIRST_EXPERIMENT, useInteraction } from "@/store/interaction";

const lab = floorById("lab");
const pieces = worksOf("lab");

/** The screens the gallery is tried at: Rick's wide one, a laptop, an old 4:3, a phone held upright, a phone on its side. */
const SCREENS: readonly (readonly [string, number, number])[] = [
  ["1908 × 872", 1908, 872],
  ["2560 × 1080", 2560, 1080],
  ["1366 × 768", 1366, 768],
  ["1024 × 768", 1024, 768],
  ["390 × 844", 390, 844],
  ["844 × 390", 844, 390],
];

/** The yaw and the pitch of a view, as galleryView's own projection takes them. */
function aim(view: { position: readonly number[]; target: readonly number[] }): { yaw: number; pitch: number } {
  const dx = view.target[0]! - view.position[0]!;
  const dy = view.target[1]! - view.position[1]!;
  const dz = view.target[2]! - view.position[2]!;
  return { yaw: Math.atan2(dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

describe("the gallery's camera", () => {
  const half = INSTALLATION.width / 2;
  const bench = GALLERY.bench.width / 2;
  // What is to be seen whole: the panel between its fins to over the frame's head, at the panel's
  // face (and the floor under them); and the bench from the floor to its lip, at its foot.
  const face: [number, number, number][] = [];
  const foot: [number, number, number][] = [];
  for (const side of [-1, 1]) {
    for (const y of [INSTALLATION.low, INSTALLATION.high]) face.push([GALLERY.x + side * half, lab.y + y, GALLERY.z]);
    for (const y of [0, GALLERY.bench.lip]) foot.push([GALLERY.x + side * bench, lab.y + y, BENCH_FRONT]);
  }

  for (const [name, width, height] of SCREENS) {
    const aspect = width / height;
    it(`stands square before the panel, in the hall, at ${name}`, () => {
      const view = galleryView(aspect, lab.y);
      const { yaw, pitch } = aim(view);
      // Square to the panel: not turned, not tilted, opposite its middle. The lens is its own.
      expect(view.exact).toBe(true);
      expect(Math.abs(yaw)).toBeLessThan(1e-9);
      expect(Math.abs(pitch)).toBeLessThan(1e-9);
      expect(view.position[0]).toBe(GALLERY.x);
      const { tanHalf, distance, fov } = galleryLens(aspect);
      expect(view.fov).toBe(fov);
      expect(fov).toBeGreaterThanOrEqual(50 - 1e-6);
      expect(fov).toBeLessThanOrEqual(66 + 1e-6);
      expect(view.position[2]).toBeCloseTo(GALLERY.z + distance, 9);
      // In the hall: in front of the bench, over the floor, under the rock, and outside the pit's railing.
      const eye = view.position;
      expect(eye[2]).toBeGreaterThan(BENCH_FRONT + 3);
      expect(eye[2]).toBeLessThan(-0.6);
      expect(eye[1] - lab.y).toBeGreaterThan(1.4);
      expect(eye[1] - lab.y).toBeLessThan(lab.ceiling - 0.5);
      expect(Math.hypot(eye[0] - PIT.x, eye[2] - PIT.z)).toBeGreaterThanOrEqual(CLEAR_OF_PIT);
      expect(walkable(eye[0], eye[2], 0.2)).toBe(true);
      if (aspect < 1.2) return;
      // On a screen wider than it is tall the installation is whole in the picture, every corner of it…
      const seen = face.map((corner) => project(corner, eye, yaw, pitch, tanHalf, aspect));
      for (const at of [...seen, ...foot.map((corner) => project(corner, eye, yaw, pitch, tanHalf, aspect))]) {
        expect(at.depth).toBeGreaterThan(1);
        expect(at.u).toBeGreaterThan(0.02);
        expect(at.u).toBeLessThan(0.98);
        expect(at.v).toBeGreaterThan(0.04);
        expect(at.v).toBeLessThan(0.96);
      }
      // …and large in it: fin to fin across what the lens is asked for, or the floor to the frame's head up it.
      const wide = Math.max(...seen.map((at) => at.u)) - Math.min(...seen.map((at) => at.u));
      const tall = Math.max(...seen.map((at) => at.v)) - Math.min(...seen.map((at) => at.v));
      expect(Math.max(wide / SHARE.wide, tall / SHARE.tall)).toBeGreaterThan(0.97);
      expect(wide).toBeLessThanOrEqual(SHARE.wide + 1e-6);
      expect(tall).toBeLessThanOrEqual(SHARE.tall + 1e-6);
    });
  }

  it("says where the panel and the six small pictures fall in the picture: the interface is laid on them", () => {
    for (const [width, height] of [
      [1908, 872],
      [1440, 810],
      [1366, 768],
    ] as const) {
      const { panel, thumbs } = gallerySurface(width / height, lab.y, pieces.length);
      // The panel is a rectangle of the panel's own shape: the camera is square to it.
      expect((panel.width * width) / (panel.height * height)).toBeCloseTo(GALLERY.width / GALLERY.height, 3);
      expect(panel.left).toBeGreaterThan(0.04);
      expect(panel.left + panel.width).toBeLessThan(0.96);
      expect(panel.top).toBeGreaterThan(0.1);
      // In the middle of the picture, side to side.
      expect(panel.left + panel.width / 2).toBeCloseTo(0.5, 6);
      // Wide enough to work on at the two sizes it is asked to be judged at.
      if (width >= 1440) expect(panel.width * width).toBeGreaterThan(860);
      // The six: one row under the panel, left to right, none over another, each in the picture and large enough for a hand.
      // (The bench stands nearer than the panel: its row is a little wider in the picture than the panel is.)
      expect(thumbs).toHaveLength(pieces.length);
      thumbs.forEach((thumb, index) => {
        expect(thumb.top).toBeGreaterThan(panel.top + panel.height);
        expect(thumb.top + thumb.height).toBeLessThan(0.95);
        expect(thumb.left).toBeGreaterThan(0.03);
        expect(thumb.left + thumb.width).toBeLessThan(0.97);
        expect(thumb.left).toBeGreaterThan(panel.left - 0.06);
        expect(thumb.left + thumb.width).toBeLessThan(panel.left + panel.width + 0.06);
        expect(thumb.width * width).toBeGreaterThan(110);
        expect(thumb.height * height).toBeGreaterThan(44);
        if (index > 0) expect(thumb.left).toBeGreaterThan(thumbs[index - 1]!.left + thumbs[index - 1]!.width);
      });
    }
    // The same picture whatever the floor's height: it is measured from the floor.
    const ground = gallerySurface(16 / 9, 0, 6);
    const high = gallerySurface(16 / 9, 40, 6);
    for (const [a, b] of [[ground.panel, high.panel], ...ground.thumbs.map((thumb, index) => [thumb, high.thumbs[index]!])] as [Rect, Rect][]) {
      for (const side of ["left", "top", "width", "height"] as const) expect(a[side]).toBeCloseTo(b[side], 9);
    }
  });

  it("has a bench whose top slants to whoever comes, the six small pictures lying on it and nothing of it across them", () => {
    // The top rises from the lip, back to under the panel.
    expect(BENCH_SLOPE.rise).toBeGreaterThan(0.5);
    expect(BENCH_SLOPE.topZ).toBeLessThan(BENCH_FRONT);
    expect(GALLERY.bench.back).toBeLessThan(GALLERY.bottom);
    pieces.forEach((_, index) => {
      const [lowLeft, lowRight, highLeft, highRight] = thumbCorners(index) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]];
      // Level side to side, its top higher and further back than its foot: it faces up and towards the hall.
      expect(lowLeft[1]).toBeCloseTo(lowRight[1], 9);
      expect(highLeft[1]).toBeGreaterThan(lowLeft[1] + 0.5);
      expect(highLeft[2]).toBeLessThan(lowLeft[2] - 0.3);
      expect(highRight[0] - highLeft[0]).toBeCloseTo(GALLERY.thumb.width, 9);
      // On the slanted top, a hair proud of it: between the lip and the bench's head, never over the panel's foot.
      for (const [, y, z] of [lowLeft, highLeft]) {
        const along = (BENCH_FRONT - z) / BENCH_SLOPE.run;
        const top = GALLERY.bench.lip + along * BENCH_SLOPE.rise;
        expect(y - top).toBeGreaterThan(0);
        expect(y - top).toBeLessThan(0.04);
        expect(along).toBeGreaterThanOrEqual(0);
        expect(along).toBeLessThanOrEqual(1);
      }
      expect(highLeft[1]).toBeLessThan(GALLERY.bottom);
      // Inside the bench, end to end.
      expect(lowLeft[0]).toBeGreaterThan(GALLERY.x - GALLERY.bench.width / 2);
      expect(lowRight[0]).toBeLessThan(GALLERY.x + GALLERY.bench.width / 2);
    });
  });

  it("is offered from far enough for its panel to be read whole: the stands are a step back from the bench", () => {
    for (const spot of GALLERY.stand.spots) {
      expect(walkable(spot.x, spot.z, 0.34)).toBe(true);
      expect(spot.z - BENCH_FRONT).toBeGreaterThan(1.2);
    }
    // Opposite the panel's middle, it is offered from where the panel is seen whole over one's shoulder.
    expect(GALLERY.stand.spots[0]!.x).toBe(GALLERY.x);
    expect(GALLERY.stand.spots[0]!.z - BENCH_FRONT).toBeGreaterThan(1.8);
    // Within reach of one stand or another all along the bench, at its foot: the end by the pit too, which a visitor from the lifts reaches first.
    for (let x = GALLERY.x - GALLERY.bench.width / 2; x <= GALLERY.x + GALLERY.bench.width / 2; x += 0.5) {
      const reached = GALLERY.stand.spots.some((spot) => Math.hypot(x - spot.x, BENCH_FRONT + 0.5 - spot.z) < GALLERY.stand.reach);
      expect(reached, `x ${x.toFixed(1)}`).toBe(true);
    }
  });
});

describe("the gallery on the plan", () => {
  it("joins the black hole's picture, and no other, to the pit's rim with a line of copper that stays on the floor", () => {
    // Rick, 20 Dec 2026: "porque os outros projetos vão para nucleo sendo apenas o buraco negro tem como fazer no nucleo".
    expect(pieces[HOLE_CHANNEL]!.slug).toBe(HOLE_PIECE);
    const path = conduit();
    expect(path.length).toBeGreaterThanOrEqual(3);
    // Out of the bench under the black hole's own picture.
    expect(path[0]!.x).toBeCloseTo(thumbX(HOLE_CHANNEL), 6);
    expect(path[0]!.z).toBeCloseTo(BENCH_FRONT, 6);
    const end = path[path.length - 1]!;
    expect(Math.hypot(end.x - PIT.x, end.z - PIT.z)).toBeGreaterThan(PIT.rim);
    expect(Math.hypot(end.x - PIT.x, end.z - PIT.z)).toBeLessThan(PIT.rim + 0.3);
    for (let step = 1; step < path.length; step += 1) {
      // It goes on towards the pit at each turn: never back along the bench.
      expect(path[step]!.x).toBeGreaterThanOrEqual(path[step - 1]!.x - 1e-6);
      for (let t = 0; t <= 1; t += 0.1) {
        const x = path[step - 1]!.x + (path[step]!.x - path[step - 1]!.x) * t;
        const z = path[step - 1]!.z + (path[step]!.z - path[step - 1]!.z) * t;
        expect(Math.hypot(x - PIT.x, z - PIT.z)).toBeGreaterThan(PIT.rim);
        expect(z).toBeGreaterThanOrEqual(BENCH_FRONT - 1e-6);
        expect(walkable(x, z) || z <= BENCH_FRONT + 1e-6).toBe(true);
      }
    }
  });

  it("runs that copper for the black hole alone: to the pit when it is chosen at the bench, back when the visitor is brought to it", () => {
    expect(pieces.filter((piece) => madeAtPit(piece.slug)).map((piece) => piece.slug)).toEqual([HOLE_PIECE]);
    for (const piece of pieces) {
      const pit = piece.slug === HOLE_PIECE;
      expect(copperRun(piece.slug, "bench"), piece.slug).toBe(pit ? "to-pit" : null);
      expect(copperRun(piece.slug, "core"), piece.slug).toBe(pit ? "to-bench" : null);
    }
    // No experiment at all is not the black hole.
    expect(madeAtPit(null)).toBe(false);
    expect(madeAtPit(undefined)).toBe(false);
    expect(madeAtPit("")).toBe(false);
    expect(copperRun("nobody", "bench")).toBeNull();
  });

  it("is presented from its left end: beside the bench, on the floor, in the picture and over none of its buttons", () => {
    for (const spot of GALLERY_SIDE) {
      expect(walkable(spot.x, spot.z, 0.26)).toBe(true);
      expect(spot.x).toBeLessThan(GALLERY.x - GALLERY.bench.width / 2 - 0.26);
      for (const [width, height] of [
        [1908, 872],
        [1440, 810],
      ] as const) {
        const aspect = width / height;
        const view = galleryView(aspect, lab.y);
        const { tanHalf } = galleryLens(aspect);
        const { panel, thumbs } = gallerySurface(aspect, lab.y, pieces.length);
        // Whoever presents it, a shoulder's width each way: seen, and left of the panel and of the first small picture.
        for (const [dx, y] of [
          [-0.28, 1.75],
          [0.28, 1.75],
          [0.28, 0.9],
          [-0.28, 0],
        ] as const) {
          const at = project([spot.x + dx, lab.y + y, spot.z], view.position, 0, 0, tanHalf, aspect);
          expect(at.u).toBeGreaterThan(0);
          expect(at.u).toBeLessThan(panel.left);
          expect(at.u).toBeLessThan(thumbs[0]!.left);
        }
      }
    }
  });

  it("has a technical station on the railing by the arm that checks the plate, worked at from the floor outside it", () => {
    const stand = stationStand();
    const out = Math.hypot(stand.x - PIT.x, stand.z - PIT.z);
    expect(out).toBeGreaterThan(PIT.rim + 0.3);
    expect(walkable(stand.x, stand.z, 0.26)).toBe(true);
    // Its face is on the pit's side of the railing, within reach of a hand, a little over the rail.
    const face = Math.hypot(stand.face.x - PIT.x, stand.face.z - PIT.z);
    expect(face).toBeLessThan(PIT.rim);
    expect(out - face).toBeLessThan(1);
    expect(STATION.low).toBeGreaterThan(RAIL.height);
    expect(STATION.high).toBeLessThan(1.5);
  });
});

describe("one experiment chosen on the floor", () => {
  it("starts on My Company AI, changes to an experiment of the Lab only, and is kept when a panel closes", () => {
    const store = useInteraction.getState();
    expect(FIRST_EXPERIMENT).toBe("my-company-ai");
    expect(pieces.some((piece) => piece.slug === FIRST_EXPERIMENT)).toBe(true);
    const before = useInteraction.getState().chosen.count;
    store.chooseExperiment("nobody");
    expect(useInteraction.getState().experiment).toBe(FIRST_EXPERIMENT);
    expect(useInteraction.getState().chosen.count).toBe(before);
    store.chooseExperiment("milclip", "bench");
    expect(useInteraction.getState().experiment).toBe("milclip");
    expect(useInteraction.getState().chosen).toEqual({ from: "bench", count: before + 1 });
    // The same one, from the same place: nothing happened.
    store.chooseExperiment("milclip", "bench");
    expect(useInteraction.getState().chosen.count).toBe(before + 1);
    // The same one, from somewhere else: told again (the scene runs the copper for the black hole only: copperRun).
    store.chooseExperiment("milclip", "core");
    expect(useInteraction.getState().chosen).toEqual({ from: "core", count: before + 2 });
    // Open, with how it was made over it and the interface laid on the panel; closed: both go, the experiment stays.
    const gallery = interactablesAt("lab").find((thing) => thing.kind === "showcase")!;
    store.use(gallery);
    useInteraction.getState().setSheet(true);
    useInteraction.getState().setSurface(true);
    expect(useInteraction.getState().sheet).toBe(true);
    expect(useInteraction.getState().surface).toBe(true);
    useInteraction.getState().close();
    expect(useInteraction.getState().panel).toBeNull();
    expect(useInteraction.getState().sheet).toBe(false);
    expect(useInteraction.getState().surface).toBe(false);
    expect(useInteraction.getState().experiment).toBe("milclip");
    // Come back to: the gallery opens on the one that was left, with nothing over it.
    useInteraction.getState().use(gallery);
    expect(useInteraction.getState().experiment).toBe("milclip");
    expect(useInteraction.getState().sheet).toBe(false);
    useInteraction.getState().close();
    // A pulse asked for (the black hole leads to the pit) is one more choice from the bench, of the same experiment.
    const pulses = useInteraction.getState().chosen.count;
    useInteraction.getState().pulseExperiment();
    expect(useInteraction.getState().chosen).toEqual({ from: "bench", count: pulses + 1 });
    expect(useInteraction.getState().experiment).toBe("milclip");
    useInteraction.getState().reset();
    expect(useInteraction.getState().experiment).toBe("milclip");
    store.chooseExperiment(FIRST_EXPERIMENT, "bench");
  });

  it("is offered by the floor's people: the gallery and each experiment, by the director and by whoever keeps it", () => {
    const leon = guideWays("lab");
    expect(leon.map((way) => way.id)).toEqual(["hole", "core", "gallery", ...pieces.map((piece) => `piece-${piece.slug}`)]);
    const iara = specialistWays("lab");
    expect(iara.map((way) => way.id)).toEqual(["hole", "core", "gallery", ...pieces.map((piece) => `piece-${piece.slug}`)]);
    // What is said of each is in every language, and says nothing a catalogue of six does not have.
    for (const locale of LOCALES) {
      const { showcase, interact } = DICTIONARIES[locale];
      expect(Object.keys(showcase.invites).sort()).toEqual(pieces.map((piece) => piece.slug).sort());
      for (const line of Object.values(showcase.invites)) expect(line.trim().endsWith("?")).toBe(true);
      expect(interact.prompts.showcase.length).toBeGreaterThan(3);
      expect(showcase.is("04")).toContain("04");
    }
  });
});

describe("the camera composed on the machine", () => {
  const volume = coreVolume();

  // Until 24 Dec 2026 it was the ring and the arms to their bases. With the Neural Core over the pit it is
  // the core that is to be large, whole, and both arms to their elbows (the brief of the core, part 3).
  it("takes the core whole, and the two arms to their elbows, under the hall's roof", () => {
    expect(volume.x).toBe(PIT.x);
    for (const which of ["placer", "checker"] as const) {
      // To either side of the core, which is what the picture's width is for.
      const [, , z] = reach(ARMS[which].angle, posesOf(which).wait).elbow;
      expect(Math.abs(z - PIT.z), which).toBeLessThanOrEqual(volume.radius);
      expect(Math.abs(z - PIT.z), which).toBeGreaterThan(volume.radius - 0.4);
    }
    expect(volume.radius).toBeGreaterThan(CORE_ROUND);
    expect(volume.radius).toBeLessThan(PIT.rim + 0.2);
    expect(volume.top).toBeGreaterThan(HOLE.y + CORE_ROUND * 0.9);
    expect(volume.top).toBeLessThan(lab.ceiling);
  });

  it("is the core by itself on a phone held upright: the arms go out of the sides of that picture", () => {
    const upright = coreVolume(390 / 844);
    expect(upright.radius).toBeGreaterThan(CORE_ROUND);
    expect(upright.radius).toBeLessThan(PIT.rim);
    expect(upright.top).toBe(volume.top);
    // A tablet upright, a square window, a desktop: the elbows too.
    for (const aspect of [3 / 4, 1, 16 / 9, 1908 / 872]) expect(coreVolume(aspect).radius).toBe(volume.radius);
  });

  for (const [name, width, height] of SCREENS) {
    const aspect = width / height;
    it(`shows it whole over the visitor a few steps out of the lift, at ${name}`, () => {
      const volume = coreVolume(aspect);
      for (const cabin of [0, 1]) {
        const spot = cabinSpot("lab", cabin);
        const feet = { x: 9.4, z: spot[2] };
        const start = LIFT_HEADING + Math.PI;
        const made = compose(volume, { feet, yaw: start, distance: FOLLOW_CAMERA.defaultDistance, aspect, fov: 46, pivot: FOLLOW_CAMERA.pivotHeight, centre: false });
        expect(made.distance).toBeGreaterThanOrEqual(FOLLOW_CAMERA.minDistance);
        expect(made.distance).toBeLessThanOrEqual(FOLLOW_CAMERA.maxDistance + 1e-9);
        expect(made.pitch).toBeGreaterThanOrEqual(0);
        // The camera as the follow camera will put it.
        const back = made.distance * Math.cos(made.pitch);
        const eye: [number, number, number] = [feet.x + Math.sin(made.yaw) * back, FOLLOW_CAMERA.pivotHeight + made.distance * Math.sin(made.pitch), feet.z + Math.cos(made.yaw) * back];
        const yaw = made.yaw + Math.PI;
        const pitch = Math.atan2(FOLLOW_CAMERA.pivotHeight + made.lift - eye[1], back);
        const tanHalf = Math.tan((verticalFov(46, aspect) * Math.PI) / 360);
        // galleryView's projection takes a yaw from looking at -z: the follow camera's is from +z.
        const see = (point: [number, number, number]) => project(point, eye, Math.PI - yaw, pitch, tanHalf, aspect);
        // The core's crown, at its nearest: in the picture, with room over it.
        const towards = Math.atan2(volume.x - eye[0], volume.z - eye[2]);
        const near = Math.hypot(volume.x - eye[0], volume.z - eye[2]) - volume.crown;
        const top = see([eye[0] + Math.sin(towards) * near, volume.top, eye[2] + Math.cos(towards) * near]);
        expect(top.v, `cabin ${cabin}`).toBeLessThanOrEqual(1 - MARGINS.top + 0.005);
        // Its two sides.
        for (const side of [-1, 1]) {
          const edge = see([volume.x + Math.cos(towards) * volume.radius * side, 3, volume.z - Math.sin(towards) * volume.radius * side]);
          expect(edge.u, `cabin ${cabin}`).toBeGreaterThan(MARGINS.side - 0.01);
          expect(edge.u, `cabin ${cabin}`).toBeLessThan(1 - MARGINS.side + 0.01);
        }
        // The visitor's feet, and their head with air over it.
        const feetAt = see([feet.x, 0, feet.z]);
        expect(feetAt.v, `cabin ${cabin}`).toBeGreaterThanOrEqual(MARGINS.foot - 0.005);
        expect(see([feet.x, 1.8, feet.z]).v, `cabin ${cabin}`).toBeLessThan(0.8);
        // Arriving, the camera is turned no more than it takes: on a wide screen, not at all.
        if (aspect > 1.5) expect(Math.abs(Math.atan2(Math.sin(made.yaw - start), Math.cos(made.yaw - start)))).toBeLessThan(0.02);
      }
    });
  }

  it("is composed from inside the hall only: never while the camera would still be in the lift, looking through its doorway", () => {
    const inHall = (x: number, z: number) => x < HQ.lifts.wallX - 0.5 && x > ROOM.west + 0.5 && z < ROOM.front - 0.5 && z > ROOM.back + 0.5;
    for (const [name, width, height] of SCREENS) {
      const aspect = width / height;
      for (const cabin of [0, 1]) {
        const z = cabinSpot("lab", cabin)[2];
        const ask = (x: number) => compose(volume, { feet: { x, z }, yaw: LIFT_HEADING + Math.PI, distance: FOLLOW_CAMERA.defaultDistance, aspect, fov: 46, pivot: FOLLOW_CAMERA.pivotHeight, centre: false, keep: inHall });
        // A step out of the lift, the camera is still in it: nothing there is called whole.
        expect(ask(12.8).whole, name).toBe(false);
        expect(ask(11.4).whole, name).toBe(false);
        // On the way to the railing it is, the camera in the hall with the visitor.
        const steps = Array.from({ length: 22 }, (_, step) => 9.4 - step * 0.3);
        const at = steps.find((x) => ask(x).whole);
        const cameraOf = (x: number) => {
          const made = ask(x);
          const back = made.distance * Math.cos(made.pitch);
          return { x: x + Math.sin(made.yaw) * back, z: z + Math.cos(made.yaw) * back };
        };
        // (So it is on a phone held upright, which the two arms' bases were too wide for.)
        expect(at, `${name}, cabin ${cabin}`).toBeDefined();
        const eye = cameraOf(at!);
        expect(inHall(eye.x, eye.z), name).toBe(true);
        // Asked for where there is no room for it, the nearest to it is still given, and not called whole.
        const forced = compose(volume, { feet: { x: 13, z }, yaw: LIFT_HEADING + Math.PI, distance: 5.4, aspect, fov: 46, pivot: FOLLOW_CAMERA.pivotHeight, centre: true, keep: inHall });
        expect(forced.whole).toBe(false);
        expect(Number.isFinite(forced.yaw + forced.pitch + forced.distance + forced.lift)).toBe(true);
      }
    }
  });

  it("has the core whole in the very first picture, where the lifts let the visitor out: the camera a little nearer them than it follows", () => {
    const inHall = (x: number, z: number) => x < HQ.lifts.wallX - 0.5 && x > ROOM.west + 0.5 && z < ROOM.front - 0.5 && z > ROOM.back + 0.5;
    for (const [name, width, height] of SCREENS) {
      const aspect = width / height;
      for (const cabin of [0, 1]) {
        const feet = { x: ARRIVAL.x, z: cabinSpot("lab", cabin)[2] };
        const ask = { feet, yaw: LIFT_HEADING + Math.PI, aspect, fov: 46, pivot: FOLLOW_CAMERA.pivotHeight, centre: false, keep: inHall };
        // From where it follows, the wall of the lifts is in the way of it.
        expect(compose(coreVolume(aspect), { ...ask, distance: FOLLOW_CAMERA.defaultDistance }).whole, `${name}, cabin ${cabin}`).toBe(false);
        expect(compose(coreVolume(aspect), { ...ask, distance: Math.min(FOLLOW_CAMERA.defaultDistance, ARRIVAL.nearest) }).whole, `${name}, cabin ${cabin}`).toBe(true);
      }
    }
  });

  it("puts the intelligence in the middle when asked to, from wherever the visitor stands", () => {
    for (const feet of [{ x: 8, z: -2 }, { x: -2.6, z: -1.2 }, { x: -11, z: -8.55 }, { x: 4, z: -14 }]) {
      const made = compose(volume, { feet, yaw: 0.4, distance: 5.4, aspect: 16 / 9, fov: 46, pivot: FOLLOW_CAMERA.pivotHeight, centre: true });
      const back = made.distance * Math.cos(made.pitch);
      const eye = { x: feet.x + Math.sin(made.yaw) * back, z: feet.z + Math.cos(made.yaw) * back };
      // The camera, the visitor and the intelligence are on one line, the visitor between.
      const toFeet = Math.atan2(feet.x - eye.x, feet.z - eye.z);
      const toCore = Math.atan2(volume.x - eye.x, volume.z - eye.z);
      expect(Math.abs(Math.atan2(Math.sin(toFeet - toCore), Math.cos(toFeet - toCore)))).toBeLessThan(1e-6);
      expect(Math.hypot(volume.x - eye.x, volume.z - eye.z)).toBeGreaterThan(Math.hypot(volume.x - feet.x, volume.z - feet.z));
      expect(Number.isFinite(made.lift)).toBe(true);
    }
  });

  it("goes a little to one side, asked for with somebody between the camera and the visitor — where it is still had whole", () => {
    // The director at his post, the visitor a few steps into the hall with their back to him (as it was seen).
    const person = routineOf("lab").spots.find((spot) => spot.id === "post")!;
    const inHall = (x: number, z: number) => x < HQ.lifts.wallX - 0.5 && x > ROOM.west + 0.5 && z < ROOM.front - 0.5 && z > ROOM.back + 0.5;
    const askAt = (feet: { x: number; z: number }, aspect: number) => ({ feet, yaw: 0.4, distance: 5.4, aspect, fov: 46, pivot: FOLLOW_CAMERA.pivotHeight, centre: true as const, keep: inHall });
    const eyeOf = (feet: { x: number; z: number }, made: ReturnType<typeof compose>) => {
      const back = made.distance * Math.cos(made.pitch);
      return { x: feet.x + Math.sin(made.yaw) * back, z: feet.z + Math.cos(made.yaw) * back };
    };
    const off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

    // Where there is room for it: a little to one side, the machine still whole, nobody looming.
    // (The machine with its two arms is wider than what hung over the pit before it: the camera
    // stands further back for it, and has that room a step nearer the lifts than it did.)
    const feet = { x: 6.8, z: -6.3 };
    const ask = askAt(feet, 16 / 9);
    const straight = compose(volume, ask);
    expect(straight.whole).toBe(true);
    expect(looms(person, eyeOf(feet, straight), feet, 46, 16 / 9)).toBe(true);
    const made = composeClearOf(volume, ask, [person]);
    expect(made.whole).toBe(true);
    expect(looms(person, eyeOf(feet, made), feet, 46, 16 / 9)).toBe(false);
    expect(off(made.yaw, straight.yaw)).toBeGreaterThan(0.1);
    expect(off(made.yaw, straight.yaw)).toBeLessThan(0.5);

    // Where there is none: exactly as if nobody were there — the intelligence is never given up for it.
    for (const [x, z, aspect] of [[5.2, -6.2, 1908 / 872], [5.2, -6.2, 16 / 9], [8, -2, 390 / 844]] as const) {
      const hard = askAt({ x, z }, aspect);
      const alone = compose(volume, hard);
      const kept = composeClearOf(volume, hard, [person]);
      const moved = kept.yaw !== alone.yaw || kept.distance !== alone.distance || kept.pitch !== alone.pitch;
      if (moved) {
        expect(kept.whole).toBe(true);
        expect(looms(person, eyeOf(hard.feet, kept), hard.feet, 46, aspect)).toBe(false);
      } else expect(kept).toEqual(alone);
    }
    // Nobody on the floor: the line through the visitor, as before.
    expect(composeClearOf(volume, ask, [])).toEqual(straight);
    // Somebody beside the visitor is part of the picture, and somebody behind the camera is not in it.
    const eye = eyeOf(feet, straight);
    expect(looms({ x: feet.x + 0.2, z: feet.z + 1.4 }, eye, feet, 46, 16 / 9)).toBe(false);
    expect(looms({ x: eye.x + (eye.x - feet.x) * 0.4, z: eye.z + (eye.z - feet.z) * 0.4 }, eye, feet, 46, 16 / 9)).toBe(false);
  });

  it("turns the camera towards it in the cabin, a little, the way the intelligence is from each lift", () => {
    const turns = [0, 1].map((cabin) => {
      const spot = cabinSpot("lab", cabin);
      return turnTowards(volume, { x: spot[0], z: spot[2] }, LIFT_HEADING);
    });
    for (const turn of turns) expect(Math.abs(turn)).toBeLessThan(0.3);
    expect(Math.sign(turns[0]!)).toBe(-Math.sign(turns[1]!));
  });
});

describe("the workshop behind the gallery", () => {
  // 20 Dec 2026: its front was a slab as thick as the glass (0.4 m), and the room's own back wall
  // is 0.7 m behind it — a body's width. A visitor who hugged that wall from the east walked in
  // behind the gallery and stood inside the workshop.
  it("is solid as deep as it goes: nobody fits between its front and the room's back wall", () => {
    const front = labBoxes().find((box) => box.id === "workshop-front")!;
    expect(front.kind).toBe("solid");
    expect(front.z1).toBe(WORKSHOP.z);
    expect(front.z0).toBeLessThanOrEqual(ROOM.back);
    expect(front.x0).toBe(WORKSHOP.x0);
    expect(front.x1).toBe(WORKSHOP.x1);
    // And the people's map of the floor agrees: nothing behind the front is ground.
    for (let x = WORKSHOP.x0 + 0.5; x < WORKSHOP.x1; x += 1) {
      for (let z = ROOM.back + 0.1; z < WORKSHOP.z; z += 0.2) expect(walkable(x, z, 0), `${x},${z}`).toBe(false);
    }
  });
});
