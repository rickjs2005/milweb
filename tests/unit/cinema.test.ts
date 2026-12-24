import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CLIPS, clipAfter, FILM_SECTIONS, FILMS, tintAt, type Clip } from "@/data/portfolio";
import { interactablesAt } from "@/game/interaction/interactables";
import { verticalFov } from "@/game/camera/framing";
import { approach, CINEMA, fitted, frameAt, frameNumber, loudness, runtime, timecode } from "@/game/world/floors/Cinema";
import { floorById, ROOM } from "@/game/world/places";
import { LOCALES } from "@/i18n/config";
import { EXTRA_FILMS, ONE_TAKE } from "../../tools/content/films";

const media = floorById("media");
const cinema = media.cinema!;
const field = media.bigScreen!;
const chair = media.furniture.chairs.find((item) => item.id === "desk-visitor-chair")!;
const desk = media.blocks.find((block) => block.id === "desk-editing")!;

/** A camera where the studio puts it for whoever watches, at a picture's shape. */
function seatCamera(aspect: number): PerspectiveCamera {
  const { position, target, fov } = aspect < 1 ? cinema.upright : cinema.camera;
  const camera = new PerspectiveCamera(verticalFov(fov, aspect), aspect, 0.1, 100);
  camera.position.set(position[0], media.y + position[1], position[2]);
  camera.lookAt(target[0], media.y + target[1], target[2]);
  camera.updateMatrixWorld(true);
  return camera;
}

/** The four corners of the picture on the big screen, in the view of a camera: -1 to 1 across and up. */
function picture(camera: PerspectiveCamera, wide: boolean) {
  const { width, height } = fitted(field, wide);
  return [-1, 1].flatMap((side) =>
    [-1, 1].map((up) => {
      const point = new Vector3(ROOM.west + 0.2, media.y + field.centre + (up * height) / 2, field.z + (side * width) / 2);
      const ahead = point.clone().applyMatrix4(camera.matrixWorldInverse).z < 0;
      const at = point.project(camera);
      return { x: at.x, y: at.y, ahead };
    }),
  );
}

describe("the big screen of the media floor", () => {
  it("is wide, the largest thing of its wall, under the baffles of the ceiling", () => {
    expect(field.width / field.height).toBeCloseTo(16 / 9, 2);
    expect(field.width).toBeGreaterThan(8.5);
    expect(field.centre + field.height / 2 + 0.14).toBeLessThan(media.ceiling - 0.45);
    expect(field.centre - field.height / 2).toBeGreaterThan(0.3);
  });

  it("shows every film whole and in its own shape, never cropped or stretched", () => {
    const wide = fitted(field, true);
    expect(wide.width / wide.height).toBeCloseTo(16 / 9, 6);
    const upright = fitted(field, false);
    expect(upright.width / upright.height).toBeCloseTo(9 / 16, 6);
    for (const size of [wide, upright]) {
      expect(size.width).toBeLessThanOrEqual(field.width + 1e-9);
      expect(size.height).toBeLessThanOrEqual(field.height + 1e-9);
    }
    // Each fills it one way.
    expect(upright.height).toBeCloseTo(field.height, 6);
  });

  it("is all in the picture of whoever watches, above their bar, on a wide screen and on a phone held upright", () => {
    for (const wide of [true, false]) {
      for (const at of picture(seatCamera(16 / 9), wide)) {
        expect(at.ahead).toBe(true);
        expect(Math.abs(at.x)).toBeLessThan(1);
        expect(at.y).toBeLessThan(0.95);
        // The bar takes the foot of the picture: a third of it.
        expect(at.y).toBeGreaterThan(-0.31);
      }
      for (const at of picture(seatCamera(393 / 852), wide)) {
        expect(at.ahead).toBe(true);
        expect(Math.abs(at.x)).toBeLessThan(1);
        expect(at.y).toBeLessThan(0.95);
        expect(at.y).toBeGreaterThan(-0.1);
      }
    }
    // It has the hierarchy: more than half the picture's width.
    const across = picture(seatCamera(16 / 9), true).map((at) => at.x);
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(1);
  });

  it("is watched from the desk's second chair, square to the desk", () => {
    expect(chair.facing).toBe("-x");
    const hips = cinema.seat.x + cinema.fit.back;
    expect(Math.abs(hips - chair.x)).toBeLessThan(media.furniture.chair.depth / 2);
    expect(cinema.seat.x).toBeGreaterThan(desk.x1);
    expect(cinema.seat.z).toBeCloseTo(chair.z, 6);
    expect(Math.sin(cinema.heading)).toBeCloseTo(-1, 6);
    // Where one asks to sit: behind the chair, in the room.
    expect(cinema.stand.x).toBeGreaterThan(chair.x + 0.3);
    // The programme is where Andre takes whoever asks him: never within reach by itself (the chair is for comparing cuts).
    const seats = interactablesAt("media").find((item) => item.kind === "cinema");
    expect(seats?.slug).toBe(CLIPS[0]!.slug);
    expect(seats?.radius).toBe(0);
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
    // The ones looked at from end to end and found to be a single take have none, whatever the measure said.
    for (const slug of ONE_TAKE) expect(CLIPS.find((clip) => clip.slug === slug)!.cuts, slug).toEqual([]);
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

  it("are shown in parts, in order; the wide ones are marked", () => {
    const order = CLIPS.map((clip) => FILM_SECTIONS.indexOf(clip.section));
    expect(order.every((section) => section >= 0)).toBe(true);
    for (let index = 1; index < order.length; index += 1) expect(order[index]!).toBeGreaterThanOrEqual(order[index - 1]!);
    for (const section of FILM_SECTIONS) expect(CLIPS.some((clip) => clip.section === section), section).toBe(true);
    // The long talks for YouTube, the sites filmed a minute each and the iPhone ident are wide; the rest are made for a phone.
    const sites = CLIPS.filter((clip) => /-(filme|60s)$/.test(clip.slug)).map((clip) => clip.slug);
    expect(sites.length).toBeGreaterThan(0);
    for (const slug of sites) expect(CLIPS.find((clip) => clip.slug === slug)!.section, slug).toBe("apresentacoes");
    expect(CLIPS.filter((clip) => clip.wide).map((clip) => clip.slug).sort()).toEqual(
      ["novela-nvidia", "resumo-html-css", "resumo-logica", "sede-youtube", "iphone-vinheta", ...sites].sort(),
    );
    // The films of lyrics typed as code are heard with their song.
    const lyrics = CLIPS.filter((candidate) => candidate.slug.endsWith("-code"));
    expect(lyrics.length).toBeGreaterThan(0);
    for (const clip of lyrics) expect(clip.sound, clip.slug).toBe(true);
    // The skill the films are made with, public on GitHub.
    expect(FILMS.skill.url).toMatch(/^https:\/\/github\.com\/rickjs2005\//);
    for (const locale of LOCALES) expect(FILMS.skill.description[locale].length).toBeGreaterThan(20);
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
