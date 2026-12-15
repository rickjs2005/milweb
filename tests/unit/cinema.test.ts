import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { MeshBasicMaterial, PerspectiveCamera, Vector3, type BufferAttribute } from "three";
import { describe, expect, it } from "vitest";
import { CLIPS, clipAfter, FILM_SECTIONS, FILMS, FOYER, tintAt, type Clip } from "@/data/portfolio";
import { interactablesAt } from "@/game/interaction/interactables";
import { verticalFov } from "@/game/camera/framing";
import { approach, CINEMA, frameAt, frameNumber, GlyphRow, loudness, runtime, shotsOf, timecode, type GlyphAtlas } from "@/game/world/floors/Cinema";
import { floorById, ROOM } from "@/game/world/places";
import { LOCALES } from "@/i18n/config";
import { EXTRA_FILMS } from "../../tools/content/films";

const media = floorById("media");
const cinema = media.cinema!;
const field = media.bigScreen!;
const boards = media.boards!;
const desk = media.blocks.find((block) => block.id === "desk-editing")!;
const chair = media.furniture.chairs.find((item) => item.id === "desk-editing-chair")!;

/** A camera where the cinema puts it, at a picture's shape: the room's own field of view for it, as the rig works it out. */
function seatCamera(aspect: number): PerspectiveCamera {
  const { position, target, fov } = aspect < 1 ? cinema.upright : cinema.camera;
  const camera = new PerspectiveCamera(verticalFov(fov, aspect), aspect, 0.1, 100);
  camera.position.set(position[0], media.y + position[1], position[2]);
  camera.lookAt(target[0], media.y + target[1], target[2]);
  camera.updateMatrixWorld(true);
  return camera;
}

/** Where a point of the room falls in the picture: -1 to 1 across and up, and whether it is in front. */
function onPicture(camera: PerspectiveCamera, x: number, y: number, z: number) {
  const ahead = new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse).z < 0;
  const at = new Vector3(x, y, z).project(camera);
  return { x: at.x, y: at.y, ahead };
}

/** The four corners of a field on the west wall: centred on z, `centre` above the floor. */
function corners(z: number, width: number, height: number, centre: number) {
  return [-1, 1].flatMap((side) => [-1, 1].map((up) => [ROOM.west + 0.2, media.y + centre + (up * height) / 2, z + (side * width) / 2] as const));
}

describe("the cinema of the media floor", () => {
  it("is upright, as its films are: the screen and its posters are nine wide to sixteen tall", () => {
    expect(field.width / field.height).toBeCloseTo(9 / 16, 6);
    expect(media.screen.width / media.screen.height).toBeCloseTo(9 / 16, 6);
    // Under the ceiling, with its field of steel round it.
    expect(field.centre + field.height / 2 + 0.36).toBeLessThan(media.ceiling);
    expect(field.centre - field.height / 2).toBeGreaterThan(0.2);
  });

  it("has a board on each side of the screen, clear of it and of the walls", () => {
    const half = boards.width / 2;
    const screen = [field.z - field.width / 2 - 0.45, field.z + field.width / 2 + 0.45];
    expect(boards.near - half).toBeGreaterThan(screen[1]!);
    expect(boards.far + half).toBeLessThan(screen[0]!);
    expect(boards.near + half).toBeLessThan(ROOM.front);
    expect(boards.far - half).toBeGreaterThan(ROOM.back);
    expect(boards.centre + boards.height / 2).toBeLessThan(media.ceiling);
  });

  it("has an editing desk facing the screen, its three monitors facing the editor, and the middle of the room free", () => {
    // Across the room in front of the screen, on its middle line, with room to walk round it.
    expect((desk.z0 + desk.z1) / 2).toBeCloseTo(field.z, 6);
    expect(desk.x0 - ROOM.west).toBeGreaterThan(3);
    const monitors = media.furniture.screens.filter((screen) => screen.id.startsWith("desk-editing-"));
    expect(monitors).toHaveLength(3);
    for (const monitor of monitors) {
      expect(monitor.face, monitor.id).toBe("+x");
      expect(monitor.x0 >= desk.x0 && monitor.x1 <= desk.x1 && monitor.z0 >= desk.z0 && monitor.z1 <= desk.z1, monitor.id).toBe(true);
      expect(monitor.y0, monitor.id).toBeGreaterThanOrEqual(desk.height);
    }
    // Nothing stands in the middle of the room: what there is stands at its walls, or at the desk.
    for (const block of media.blocks.filter((item) => item !== desk)) {
      const atWall = block.z0 - ROOM.back < 1 || ROOM.front - block.z1 < 1;
      expect(atWall, block.id).toBe(true);
    }
  });

  it("sits the visitor in the editor's chair, square to the screen, and asks them to sit from behind it", () => {
    // They stand in front of the chair, between it and the desk, and sit back into it.
    expect(chair.facing).toBe("-x");
    const hips = cinema.seat.x + cinema.fit.back;
    expect(Math.abs(hips - chair.x)).toBeLessThan(media.furniture.chair.depth / 2);
    expect(cinema.seat.x).toBeGreaterThan(desk.x1);
    expect(cinema.seat.z).toBeCloseTo(chair.z, 6);
    expect(Math.abs(cinema.seat.z - field.z)).toBeLessThan(0.1);
    // Facing the screen: -x.
    expect(Math.sin(cinema.heading)).toBeCloseTo(-1, 6);
    // Where one asks to sit: behind the chair, in the room.
    expect(cinema.stand.x).toBeGreaterThan(chair.x + 0.3);
    for (const block of media.blocks) {
      const inside = cinema.stand.x > block.x0 && cinema.stand.x < block.x1 && cinema.stand.z > block.z0 && cinema.stand.z < block.z1;
      expect(inside, block.id).toBe(false);
    }
    const seats = interactablesAt("media").find((item) => item.kind === "cinema");
    expect(seats?.slug).toBe(CLIPS[0]!.slug);
  });

  it("puts the camera behind the visitor's seat, the whole screen and both boards in the picture, their head against the screen", () => {
    const camera = seatCamera(16 / 9);
    for (const [x, y, z] of [...corners(field.z, field.width, field.height, field.centre), ...corners(boards.near, boards.width, boards.height, boards.centre), ...corners(boards.far, boards.width, boards.height, boards.centre)]) {
      const at = onPicture(camera, x, y, z);
      expect(at.ahead).toBe(true);
      expect(Math.abs(at.x)).toBeLessThan(1);
      expect(Math.abs(at.y)).toBeLessThan(1);
    }
    // The bar of whoever watches lies along the foot of the picture (a quarter of it, and a
    // little more): the whole screen is above it, and so is the visitor's head, at the desk.
    const screen = corners(field.z, field.width, field.height, field.centre).map(([x, y, z]) => onPicture(camera, x, y, z));
    expect(Math.min(...screen.map((at) => at.y))).toBeGreaterThan(-0.4);
    const head = onPicture(camera, cinema.seat.x + cinema.fit.back, media.y + 1.15, cinema.seat.z);
    expect(head.ahead).toBe(true);
    expect(head.y).toBeLessThan(-0.2);
    expect(head.y).toBeGreaterThan(-0.42);
    expect(Math.abs(head.x)).toBeLessThan(0.3);
    // On a phone held upright the bar takes the lower half of the picture: the screen fills
    // the upper half, whole, as tall as it can be there.
    const phone = seatCamera(393 / 852);
    const upright = corners(field.z, field.width, field.height, field.centre).map(([x, y, z]) => onPicture(phone, x, y, z));
    for (const at of upright) {
      expect(at.ahead).toBe(true);
      expect(Math.abs(at.x)).toBeLessThan(1);
      expect(at.y).toBeLessThan(0.95);
      expect(at.y).toBeGreaterThan(-0.1);
    }
    expect(Math.max(...upright.map((at) => at.y)) - Math.min(...upright.map((at) => at.y))).toBeGreaterThan(0.8);
  });

  it("hangs the Content Wall along the north wall, each poster in its film's shape, each read from a free spot", () => {
    for (const spot of media.exhibits) {
      expect(spot.face).toBe("+z");
      expect(spot.z).toBe(ROOM.back);
    }
    // Upright and wide in turn.
    media.exhibits.forEach((spot, index) => expect(Boolean(spot.wide), String(index)).toBe(index % 2 === 1));
    for (const item of interactablesAt("media").filter((thing) => thing.kind === "clip")) {
      for (const block of media.blocks) {
        const [x, , z] = item.position;
        expect(x > block.x0 - 0.3 && x < block.x1 + 0.3 && z > block.z0 - 0.3 && z < block.z1 + 0.3, `${item.id} ${block.id}`).toBe(false);
      }
    }
  });
});

describe("the films", () => {
  it("are each a file with its sound where it has one, a poster in its own shape, and their measure", async () => {
    expect(CLIPS.length).toBeGreaterThan(0);
    for (const clip of CLIPS) {
      expect(clip.video, clip.slug).toMatch(/^\/portfolio\/films\/.+\.mp4$/);
      expect(existsSync(path.join("public", clip.video!)), clip.slug).toBe(true);
      expect(clip.image, clip.slug).toMatch(/^\/portfolio\/films\/.+-poster\.webp$/);
      // In the film's own shape.
      const { width, height } = await sharp(path.join("public", clip.image!)).metadata();
      expect(width! / height!, clip.slug).toBeCloseTo(clip.wide ? 16 / 9 : 9 / 16, 2);
      // As many frames as the film is long at its rate, to a frame or so (a renderer's file may
      // say its picture runs a little past its last frame).
      expect(clip.fps).toBeGreaterThan(0);
      expect(Math.abs(clip.frames! - clip.duration! * clip.fps!), clip.slug).toBeLessThanOrEqual(3);
    }
    // At least one is heard: the room has films with their sound.
    expect(CLIPS.some((clip) => clip.sound)).toBe(true);
  });

  it("carry their colour as they go, measured from their file, a few times a second", () => {
    for (const clip of CLIPS) {
      expect(clip.tint, clip.slug).not.toBeNull();
      const measures = clip.tint!.colours.length / 6;
      expect(clip.tint!.colours).toMatch(/^([0-9a-f]{6})+$/);
      expect(Math.abs(measures - clip.duration! * clip.tint!.rate), clip.slug).toBeLessThanOrEqual(2);
    }
    // Between two measures, the colour goes from one to the other; past the ends it stays.
    const film = { ...CLIPS[0]!, tint: { rate: 2, colours: "000000ff8000" } } as Clip;
    expect(tintAt(film, 0)).toEqual([0, 0, 0]);
    const half = tintAt(film, 0.25)!;
    expect(half[0]).toBeCloseTo(0.5, 6);
    expect(half[1]).toBeCloseTo(128 / 255 / 2, 6);
    expect(tintAt(film, 9)).toEqual([1, 128 / 255, 0]);
    expect(tintAt(film, -1)).toEqual([0, 0, 0]);
    expect(tintAt({ ...film, tint: null }, 1)).toBeNull();
  });

  it("carry their timeline, measured from their file: where they cut, and how loud they are as they go", () => {
    for (const clip of CLIPS) {
      // Cuts inside the film, in order, a quarter of a second apart at least.
      for (const [index, cut] of clip.cuts.entries()) {
        expect(cut, clip.slug).toBeGreaterThan(0);
        expect(cut, clip.slug).toBeLessThan(clip.duration! + 0.05);
        if (index > 0) expect(cut - clip.cuts[index - 1]!, clip.slug).toBeGreaterThanOrEqual(0.25);
      }
      // A film with sound has its loudness in 240 stretches; one without, none.
      if (clip.sound) expect(clip.wave, clip.slug).toMatch(/^[0-9a-z]{240}$/);
      else expect(clip.wave, clip.slug).toBe("");
    }
    // Films cut to music cut: the room's edits are not all dissolves and moves.
    expect(CLIPS.filter((clip) => clip.cuts.length > 5).length).toBeGreaterThanOrEqual(8);
    // Its shots run from one cut to the next, the first from the start, the last to the end.
    expect(shotsOf([2, 5], 8)).toEqual([[0, 2], [2, 5], [5, 8]]);
    expect(shotsOf([], 8)).toEqual([[0, 8]]);
    expect(shotsOf([0, 9], 8)).toEqual([[0, 8]]);
    expect(loudness("0hz", 0)).toBe(0);
    expect(loudness("0hz", 2)).toBe(1);
    expect(loudness("0hz", 1)).toBeCloseTo(17 / 35, 6);
    expect(loudness("", 3)).toBe(0);
  });

  it("have the light site's words about them, in the three languages", () => {
    for (const locale of LOCALES) {
      for (const words of [FILMS.title, FILMS.highlight, FILMS.sub, FILMS.madeWith, FILMS.call.title, FILMS.call.message, FILMS.call.button]) {
        expect(words[locale].length, locale).toBeGreaterThan(3);
      }
    }
  });

  it("are the light site's and Rick's own it does not show, each once, a fan's concept saying so", () => {
    const own = EXTRA_FILMS.map((film) => film.slug);
    expect(new Set(CLIPS.map((clip) => clip.slug)).size).toBe(CLIPS.length);
    for (const slug of own) expect(CLIPS.filter((clip) => clip.slug === slug), slug).toHaveLength(1);
    // The light site's films are films made in code (Edits & Motion), nobody's brand, and none is a fan's piece.
    const light = CLIPS.filter((clip) => !own.includes(clip.slug));
    expect(light.length).toBeGreaterThan(0);
    for (const clip of light) {
      expect(clip.unofficial, clip.slug).toBe(false);
      expect(clip.section, clip.slug).toBe("edits");
      expect(clip.brand, clip.slug).toBeNull();
    }
    for (const film of EXTRA_FILMS) {
      const clip = CLIPS.find((candidate) => candidate.slug === film.slug)!;
      expect(clip.unofficial, film.slug).toBe(film.unofficial);
      expect(clip.section, film.slug).toBe(film.section);
      expect(clip.brand, film.slug).toBe(film.brand);
      for (const locale of LOCALES) expect(clip.description[locale].length, `${film.slug} ${locale}`).toBeGreaterThan(40);
    }
    // A fan's piece says so, and none is a commercial: those sell somebody's own product.
    for (const clip of CLIPS.filter((candidate) => candidate.unofficial)) expect(clip.section, clip.slug).not.toBe("comercial");
  });

  it("are shown in parts, in order; the wide ones are marked, and only upright ones hang in the foyer", () => {
    const order = CLIPS.map((clip) => FILM_SECTIONS.indexOf(clip.section));
    expect(order.every((section) => section >= 0)).toBe(true);
    for (let index = 1; index < order.length; index += 1) expect(order[index]!).toBeGreaterThanOrEqual(order[index - 1]!);
    for (const section of FILM_SECTIONS) expect(CLIPS.some((clip) => clip.section === section), section).toBe(true);
    // The long talks for YouTube, the sites filmed a minute each and the iPhone ident are wide; the rest are made for a phone.
    const sites = CLIPS.filter((clip) => clip.slug.endsWith("-filme")).map((clip) => clip.slug);
    expect(sites.length).toBeGreaterThan(0);
    for (const slug of sites) expect(CLIPS.find((clip) => clip.slug === slug)!.section, slug).toBe("apresentacoes");
    expect(CLIPS.filter((clip) => clip.wide).map((clip) => clip.slug).sort()).toEqual(
      ["novela-nvidia", "resumo-html-css", "resumo-logica", "sede-youtube", "iphone-vinheta", ...sites].sort(),
    );
    // A poster for each spot of the Content Wall, in the shape its spot is; each plays its film
    // with its sound to whoever stands at it (a site filmed whole was made silent).
    expect(media.exhibits).toHaveLength(FOYER.length);
    FOYER.forEach((clip, index) => expect(clip.wide, clip.slug).toBe(Boolean(media.exhibits[index]!.wide)));
    expect(FOYER.filter((clip) => !clip.slug.endsWith("-filme")).every((clip) => clip.sound)).toBe(true);
    expect(new Set(FOYER).size).toBe(FOYER.length);
    // The films of lyrics typed as code are heard with their song.
    const lyrics = CLIPS.filter((candidate) => candidate.slug.endsWith("-code"));
    expect(lyrics.length).toBeGreaterThan(0);
    for (const clip of lyrics) expect(clip.sound, clip.slug).toBe(true);
    // The skill the films are made with, public on GitHub.
    expect(FILMS.skill.url).toMatch(/^https:\/\/github\.com\/rickjs2005\//);
    for (const locale of LOCALES) expect(FILMS.skill.description[locale].length).toBeGreaterThan(20);
  });

  it("turn the big screen on its side for a wide film, between the two boards", () => {
    const wide = { width: CINEMA.wide, height: (CINEMA.wide * 9) / 16 };
    // As wide as the room between the boards, a hand clear of each, and on the screen's own middle, under the ceiling.
    expect(wide.width).toBeLessThan(boards.near - boards.far - boards.width);
    expect(field.centre + wide.height / 2).toBeLessThan(media.ceiling - 0.3);
    expect(field.centre - wide.height / 2).toBeGreaterThan(0.6);
    // Seen from the seats, it is all in the picture, on a desk's screen and on a phone's.
    for (const aspect of [16 / 9, 390 / 844]) {
      const camera = seatCamera(aspect);
      for (const z of [field.z - wide.width / 2, field.z + wide.width / 2]) {
        for (const y of [field.centre - wide.height / 2, field.centre + wide.height / 2]) {
          const at = onPicture(camera, ROOM.west + 0.2, media.y + y, z);
          expect(at.ahead, `${aspect} ${z} ${y}`).toBe(true);
          expect(Math.abs(at.x), `${aspect} ${z} ${y}`).toBeLessThan(1);
          expect(Math.abs(at.y), `${aspect} ${z} ${y}`).toBeLessThan(1);
          // On a phone held upright the bar takes the lower half: the screen stays above it.
          if (aspect < 1) expect(at.y, `${aspect} ${z} ${y}`).toBeGreaterThan(-0.1);
        }
      }
    }
  });

  it("follow one another in the programme, round again at its ends", () => {
    expect(clipAfter(CLIPS[0]!.slug, 1)?.slug).toBe(CLIPS[1]!.slug);
    expect(clipAfter(CLIPS.at(-1)!.slug, 1)?.slug).toBe(CLIPS[0]!.slug);
    expect(clipAfter(CLIPS[0]!.slug, -1)?.slug).toBe(CLIPS.at(-1)!.slug);
    expect(clipAfter(null, 1)?.slug).toBe(CLIPS[0]!.slug);
    expect(clipAfter(null, -1)?.slug).toBe(CLIPS.at(-1)!.slug);
  });
});

describe("the cinema's counters", () => {
  it("write time as a cinema's counter does, and a film's length short", () => {
    expect(timecode(0)).toBe("00:00");
    expect(timecode(6.9)).toBe("00:06");
    expect(timecode(65)).toBe("01:05");
    expect(timecode(-3)).toBe("00:00");
    expect(runtime(30.017)).toBe("0:30");
    expect(runtime(58.2)).toBe("0:58");
    expect(runtime(null)).toBe("");
  });

  it("count frames from the first, never past the last, with as many figures as the last", () => {
    expect(frameAt(0, 60, 1800)).toBe(1);
    expect(frameAt(1 / 60 - 1e-9, 60, 1800)).toBe(1);
    expect(frameAt(1 / 60, 60, 1800)).toBe(2);
    expect(frameAt(6.85, 60, 1800)).toBe(412);
    expect(frameAt(31, 60, 1800)).toBe(1800);
    expect(frameAt(-1, 60, 1800)).toBe(1);
    expect(frameNumber(412, 1800)).toBe("0412");
    expect(frameNumber(7, 1162)).toBe("0007");
    expect(frameNumber(7, 980)).toBe("007");
  });

  it("bring the lights down slowly and up again faster, and stop where they are asked to", () => {
    let light = 1;
    let seconds = 0;
    while (light > CINEMA.dark) {
      light = approach(light, CINEMA.dark, 1 / 60, CINEMA.up, CINEMA.down);
      seconds += 1 / 60;
    }
    expect(light).toBe(CINEMA.dark);
    const down = seconds;
    expect(down).toBeGreaterThan(1);
    seconds = 0;
    while (light < 1) {
      light = approach(light, 1, 1 / 60, CINEMA.up, CINEMA.down);
      seconds += 1 / 60;
    }
    expect(light).toBe(1);
    expect(seconds).toBeLessThan(down);
  });
});

describe("the frame counter", () => {
  it("is a row of glyphs that change which cell of the atlas they show, and show nothing past the text", () => {
    // The atlas is a strip of eleven cells: the ten figures, then the colon.
    const row = new GlyphRow({ advance: 0.6 } as GlyphAtlas, 5, 0.78, new MeshBasicMaterial());
    const cell = (at: number) => Array.from((row.mesh.geometry.getAttribute("uv") as BufferAttribute).array.slice(at * 8, at * 8 + 8));
    row.set("0412");
    expect(cell(0)[0]).toBeCloseTo(0, 6);
    expect(cell(1)[0]).toBeCloseTo(4 / 11, 6);
    expect(cell(1)[2]).toBeCloseTo(5 / 11, 6);
    expect(cell(3)[0]).toBeCloseTo(2 / 11, 6);
    // The fifth place is empty: a cell of no width.
    expect(cell(4)[0]).toBe(cell(4)[2]);
    row.set("00:06");
    expect(cell(2)[0]).toBeCloseTo(10 / 11, 6);
    expect(cell(4)[0]).toBeCloseTo(6 / 11, 6);
    // Each glyph as wide as the type's advance, at the size asked for.
    expect(GlyphRow.width({ advance: 0.6 } as GlyphAtlas, 4, 0.78)).toBeCloseTo(4 * 0.6 * 0.78, 6);
    row.dispose();
  });
});
