import { expect, test, type Page } from "@playwright/test";
import { enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

// Numbers from src/game/world/layout/floors.json (media: studio).
const STRIP = { z: -9.3, start: 9.6, end: -13, half: 0.95 };
const LIFT_Z = -6.3;
const SOFTWARE = "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

const prompt = (page: Page) => page.getByTestId("interact-prompt");

/** Keeps account of every film element the page makes: they are never in the document. */
async function countFilms(page: Page) {
  await page.addInitScript(() => {
    const made: HTMLVideoElement[] = [];
    (window as unknown as { films: HTMLVideoElement[] }).films = made;
    const create = document.createElement.bind(document);
    document.createElement = ((name: string, options?: ElementCreationOptions) => {
      const element = create(name, options);
      if (name.toLowerCase() === "video") made.push(element as HTMLVideoElement);
      return element;
    }) as typeof document.createElement;
  });
}
/** The films that hold a file, the ones running, and the ones heard. */
const films = (page: Page) =>
  page.evaluate(() => {
    const all = [...new Set([...(window as unknown as { films: HTMLVideoElement[] }).films, ...document.querySelectorAll("video")])];
    const held = all.filter((video) => video.getAttribute("src"));
    return { held: held.length, running: held.filter((video) => !video.paused).length, heard: held.filter((video) => !video.paused && !video.muted).length };
  });

/** What the room says of the strip: its film, who moved it last, how far along, the moment, and whether the film's own frame is up. */
async function strip(page: Page) {
  const [slug = "", source = "", progress = "0", time = "0", settled = "0"] = ((await hud(page).getAttribute("data-walk")) ?? "").split(":");
  return { slug, source, progress: Number(progress), time: Number(time), settled: settled === "1" };
}

async function toTheMediaFloor(page: Page, url = "/") {
  await enterSelection(page, url);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await startPlaying(page);
  await ride(page, "media");
}

async function ride(page: Page, place: string) {
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId(`go-${place}`).click();
  await expect(hud(page)).toHaveAttribute("data-place", place, { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
}

const along = async (page: Page, x: number, tolerance = 0.3) => expect((await walkTo(page, { x, z: STRIP.z }, { tolerance })).reached, `strip at ${x}`).toBe(true);
const decodes = (page: Page) => page.evaluate(() => document.createElement("video").canPlayType('video/mp4; codecs="avc1.64001F"') !== "");

test("the strip is walked from its start to the screen and back, the film is watched from there, and closing it gives the room back", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await countFilms(page);
  await toTheMediaFloor(page);
  // Lara invites once, from the set's door; walked on from, it is over. Nothing is playing, nothing is held.
  await expect(page.getByTestId("crew-line")).toContainText("Quer dirigir uma cena comigo?");
  expect(await films(page)).toEqual({ held: 0, running: 0, heard: 0 });
  expect((await strip(page)).source).toBe("rest");

  // At its start: offered, and nothing moves until it is taken.
  await along(page, STRIP.start);
  await expect(prompt(page)).toHaveAttribute("data-kind", "walk");
  await expect(prompt(page)).toContainText("Explorar a edição");
  await along(page, 8.4);
  expect((await strip(page)).source).toBe("rest");
  await page.keyboard.press("KeyE");
  await expect(hud(page)).toHaveAttribute("data-exploring", "true");
  await expect(page.getByTestId("walk-hint")).toContainText("Ande até a tela");

  // Its middle; then on, forward; then back, and it rewinds.
  await along(page, -1.7);
  await expect.poll(async () => (await strip(page)).source).toBe("feet");
  const middle = await strip(page);
  const feet = await player(page);
  expect(Math.abs(middle.progress - (STRIP.start - feet.x) / (STRIP.start - STRIP.end))).toBeLessThan(0.03);
  expect(middle.time).toBeCloseTo(3 + 20 * middle.progress, 1);
  await along(page, -6);
  expect((await strip(page)).progress).toBeGreaterThan(middle.progress + 0.1);
  await along(page, -3);
  const back = await strip(page);
  expect(back.progress).toBeLessThan(0.62);
  // Stopped, the film's own frame comes up at that moment, from one element that is not playing.
  if (await decodes(page)) await expect.poll(async () => (await strip(page)).settled, { timeout: 15_000 }).toBe(true);
  expect(await films(page)).toMatchObject({ held: 1, running: 0, heard: 0 });

  // Its very end: a body gets there before the wall stops it.
  await along(page, STRIP.end, 0.35);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(700);
  await page.keyboard.up("KeyW");
  await expect.poll(async () => (await strip(page)).progress).toBe(1);

  // Back a little, and watched from there: the bar has the line now; one film, playing.
  await along(page, -7, 0.4);
  await page.waitForTimeout(400);
  const left = await strip(page);
  await expect(prompt(page)).toContainText("Assistir daqui");
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("cinema-panel")).toBeVisible();
  await expect(hud(page)).toHaveAttribute("data-film", "terral-filme");
  await expect(hud(page)).toHaveAttribute("data-exploring", "false");
  await expect.poll(async () => (await strip(page)).source).toBe("player");
  if (await decodes(page)) {
    await expect.poll(async () => Number(await page.getByTestId("film-seek").getAttribute("data-time")), { timeout: 15_000 }).toBeGreaterThan(left.time + 0.3);
    expect(await films(page)).toMatchObject({ held: 1, running: 1 });
    // Held, sent back by its bar, and let go on.
    await page.getByTestId("film-pause").click();
    await expect(hud(page)).toHaveAttribute("data-paused", "true");
    expect(await films(page)).toMatchObject({ held: 1, running: 0 });
    await page.getByTestId("film-pause").click();
  }
  // Escape: the film ends, the lights come up, the visitor is where they stood, free to walk; the strip keeps its moment.
  const stood = await player(page);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("cinema-panel")).toHaveCount(0);
  await expect(hud(page)).toHaveAttribute("data-film", "");
  await expect(hud(page)).toHaveAttribute("data-lights", "up", { timeout: 15_000 });
  expect(await films(page)).toEqual({ held: 0, running: 0, heard: 0 });
  expect((await strip(page)).progress).toBeGreaterThan(0.5);
  const now = await player(page);
  expect(Math.hypot(now.x - stood.x, now.z - stood.z)).toBeLessThan(0.3);
  await along(page, -4, 0.4);

  // Off its side the walk is over; the film is not taken back to its start.
  await along(page, -2, 0.4);
  await page.keyboard.press("KeyE");
  await expect(hud(page)).toHaveAttribute("data-exploring", "true");
  expect((await walkTo(page, { x: -2, z: STRIP.z - 2.2 }, { tolerance: 0.4 })).reached).toBe(true);
  await expect(hud(page)).toHaveAttribute("data-exploring", "false");
  expect((await strip(page)).progress).toBeGreaterThan(0.3);
  expect(errors).toEqual([]);
});

test("without walking: the bar goes anywhere in the excerpt by keyboard, watches it, changes its film; and leaving the floor twice leaves nothing behind", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await countFilms(page);
  await toTheMediaFloor(page);
  // The bar is a press away: folded, it is the film's name and three ways in.
  const seek = page.getByTestId("walk-seek");
  await expect(seek).toHaveCount(0);
  await page.getByTestId("cue-alone").click();
  await page.getByTestId("walk-fold").click();
  await seek.focus();
  await page.keyboard.press("End");
  await expect.poll(async () => (await strip(page)).progress).toBe(1);
  await page.keyboard.press("Home");
  await expect.poll(async () => (await strip(page)).progress).toBe(0);
  for (let press = 0; press < 5; press += 1) await page.keyboard.press("PageUp");
  await expect.poll(async () => (await strip(page)).progress).toBeCloseTo(0.5, 1);
  expect((await strip(page)).source).toBe("bar");
  await expect(seek).toHaveAttribute("aria-valuetext", "00:13 de 00:23");
  // The keys were the bar's: the character has not moved. Escape gives them back.
  const before = await player(page);
  await page.keyboard.press("Escape");
  await expect(seek).not.toBeFocused();
  expect((await walkTo(page, { x: before.x - 2.5, z: LIFT_Z }, { tolerance: 0.4 })).reached).toBe(true);
  expect((await player(page)).x).toBeLessThan(before.x - 1.5);

  // Another film, upright and with sound: the strip and the desk change with it.
  await page.getByTestId("walk-next").click();
  await expect.poll(async () => (await strip(page)).slug).toBe("cosmos");
  await page.getByTestId("walk-watch").click();
  await expect(hud(page)).toHaveAttribute("data-film", "cosmos");
  if (await decodes(page)) await expect.poll(async () => (await films(page)).running, { timeout: 15_000 }).toBe(1);
  expect((await films(page)).held).toBe(1);

  // Away in the lift with the film on, and back; twice. Never two films, never one heard from another floor.
  for (let time = 0; time < 2; time += 1) {
    await page.keyboard.press("Escape");
    await page.getByTestId("walk-watch").click();
    await expect(hud(page)).toHaveAttribute("data-film", "cosmos");
    await page.keyboard.press("Escape");
    await ride(page, "sketches");
    await expect(page.getByTestId("studio-dock")).toHaveCount(0);
    expect(await films(page)).toEqual({ held: 0, running: 0, heard: 0 });
    await ride(page, "media");
    await expect(page.getByTestId("studio-dock")).toBeVisible();
    // The film chosen before is still the one on the strip, back at its start.
    await expect.poll(async () => (await strip(page)).slug).toBe("cosmos");
    expect(await films(page)).toEqual({ held: 0, running: 0, heard: 0 });
  }
  // Asked to keep quiet, the team has: not a word on coming back.
  await expect(hud(page)).toHaveAttribute("data-quiet", "true");
  await expect(page.getByTestId("crew-cue")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the desk compares what there is of a film; the set shows real making-of films and asks for no camera", async ({ page, context }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await countFilms(page);
  await page.addInitScript(() => {
    (window as unknown as { asked: number }).asked = 0;
    const devices = navigator.mediaDevices;
    if (devices?.getUserMedia) devices.getUserMedia = () => {
      (window as unknown as { asked: number }).asked += 1;
      return Promise.reject(new Error("not here"));
    };
  });
  await context.clearPermissions();
  await toTheMediaFloor(page);
  expect((await walkTo(page, { x: 5.4, z: -6.3 }, { run: true, tolerance: 0.4 })).reached).toBe(true);
  expect((await walkTo(page, { x: 3.75, z: -6.3 }, { tolerance: 0.3 })).reached).toBe(true);
  await expect(prompt(page)).toHaveAttribute("data-kind", "compare");
  await page.keyboard.press("KeyE");
  const desk = page.getByTestId("compare");
  // Terral is one take and silent: said so, and nothing offered that is not there.
  await expect(desk).toHaveAttribute("data-film", "terral-filme");
  await expect(page.getByTestId("compare-one-take")).toBeVisible();
  await expect(page.getByTestId("compare-silent")).toBeVisible();
  await expect(page.getByTestId("compare-with")).toHaveCount(0);
  expect((await films(page)).running).toBe(0);
  // A film with sound and cuts: silent until its sound is asked for.
  await page.getByTestId("compare-film-kavita-comercial").click();
  await expect(desk).toHaveAttribute("data-film", "kavita-comercial");
  await expect(page.getByTestId("compare-cuts").locator("button")).toHaveCount(5);
  await page.getByTestId("compare-cut-10.23").click();
  await expect.poll(async () => (await strip(page)).time).toBeCloseTo(10.14, 1);
  await page.getByTestId("compare-after").click();
  await expect.poll(async () => (await strip(page)).time).toBeCloseTo(10.28, 1);
  await page.getByTestId("compare-play").click();
  await expect(hud(page)).toHaveAttribute("data-film", "kavita-comercial");
  if (await decodes(page)) {
    await expect.poll(async () => (await films(page)).running, { timeout: 15_000 }).toBe(1);
    expect((await films(page)).heard).toBe(0);
    await page.getByTestId("compare-with").click();
    await expect.poll(async () => (await films(page)).heard).toBe(1);
    // The same moment goes on: with and without are one film.
    const at = (await strip(page)).time;
    await page.getByTestId("compare-without").click();
    await expect.poll(async () => (await films(page)).heard).toBe(0);
    expect((await strip(page)).time - at).toBeLessThan(3);
    expect((await films(page)).held).toBe(1);
  }
  // At the desk the lights stay up.
  await expect(hud(page)).toHaveAttribute("data-lights", "up");
  await page.keyboard.press("Escape");
  await expect(desk).toHaveCount(0);
  await expect(hud(page)).toHaveAttribute("data-film", "");

  // The set, from outside its glass.
  expect((await walkTo(page, { x: 5.6, z: -11.9 }, { run: true, tolerance: 0.5 })).reached).toBe(true);
  expect((await walkTo(page, { x: -1.5, z: -12.5 }, { tolerance: 0.4 })).reached).toBe(true);
  await expect(prompt(page)).toHaveAttribute("data-kind", "set");
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("scene-panel")).toBeVisible();
  // Walked straight to: the question is about the scene, not a hello.
  await expect(page.getByTestId("scene-line")).toContainText("Vamos testar dois enquadramentos");
  await expect(page.getByTestId("scene-note")).toContainText("Nada é gravado");
  await page.getByTestId("scene-close").click();
  await expect(page.getByTestId("scene")).toHaveAttribute("data-shot", "close");
  await page.getByTestId("scene-leave").click();
  await expect(page.getByTestId("scene-panel")).toHaveCount(0);
  // Out at once, where one stood.
  expect(Math.abs((await player(page)).x + 1.5)).toBeLessThan(0.6);
  await page.keyboard.press("KeyE");
  // The real making-of films are still there, under it.
  await page.getByTestId("scene-films-toggle").click();
  await expect(page.getByTestId("set-films").locator("button")).toHaveCount(3);
  await page.getByTestId("set-film-sede-youtube").click();
  await expect(hud(page)).toHaveAttribute("data-film", "sede-youtube");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(0);
  expect(errors).toEqual([]);
});

test("the archive opens the category in front of the visitor, every category and all of them, and plays wide and upright films", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await countFilms(page);
  await toTheMediaFloor(page);
  expect((await walkTo(page, { x: 4.4, z: -2 }, { run: true, tolerance: 0.4 })).reached).toBe(true);
  const gallery = page.getByTestId("category-panel");
  // Along the wall: the third of its five stretches is the commercials.
  expect((await walkTo(page, { x: -0.7, z: -1.9 }, { tolerance: 0.35 })).reached).toBe(true);
  await expect(prompt(page)).toHaveAttribute("data-kind", "category");
  await expect.poll(async () => hud(page).getAttribute("data-archive")).toBe("comercial");
  await page.keyboard.press("KeyE");
  await expect(gallery.locator("[data-category]")).toHaveAttribute("data-category", "comercial");
  // An upright film, in its own shape, with what is known of it.
  await page.getByTestId("category-film-kavita-mineiro").click();
  await expect(page.getByTestId("category-player")).toHaveAttribute("data-film", "kavita-mineiro");
  await expect(page.getByTestId("category-facts").locator('[data-fact="format"]')).toContainText("9:16");
  // Escape goes back to the gallery, the film still chosen and focused; then out.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("category-player")).toHaveCount(0);
  await expect(page.getByTestId("category-film-kavita-mineiro")).toBeFocused();
  // Every shelf, each with its films; the total is the sum of the five.
  let sum = 0;
  for (const id of ["edits", "apresentacoes", "comercial", "social", "bastidores"]) {
    await page.getByTestId(`category-tab-${id}`).click();
    await expect(gallery.locator("[data-category]")).toHaveAttribute("data-category", id);
    sum += await page.getByTestId("category-gallery").locator("li").count();
  }
  await page.getByTestId("category-tab-all").click();
  await expect(page.getByTestId("category-gallery").locator("li")).toHaveCount(sum);
  // A wide film; one that can be walked through goes to the strip.
  await page.getByTestId("category-film-novela-nvidia").click();
  await expect(page.getByTestId("category-facts").locator('[data-fact="format"]')).toContainText("16:9");
  await page.getByTestId("category-strip").click();
  await expect(gallery).toHaveCount(0);
  await expect.poll(async () => (await strip(page)).slug).toBe("novela-nvidia");
  // One that cannot, does not offer it; it still goes on the big screen.
  await page.getByTestId("walk-all").click();
  await page.getByTestId("category-film-quem-e-o-xerex").click();
  await expect(page.getByTestId("category-strip")).toHaveCount(0);
  await expect(page.getByTestId("category-facts").locator('[data-fact="posted"]')).toContainText("@gojinhodev");
  await page.getByTestId("category-big").click();
  await expect(hud(page)).toHaveAttribute("data-film", "quem-e-o-xerex");
  expect((await films(page)).held).toBeLessThanOrEqual(1);
  // The programme, from the bar: its five parts.
  await page.getByTestId("film-programme-toggle").click();
  await expect(page.getByTestId("film-programme").locator("h3")).toHaveCount(5);
  await page.getByTestId("film-programme-toggle").click();
  await page.keyboard.press("Escape");
  await expect(hud(page)).toHaveAttribute("data-film", "");
  // At the archive's end, every film.
  expect((await walkTo(page, { x: -7.25, z: -1.9 }, { tolerance: 0.4 })).reached).toBe(true);
  await page.keyboard.press("KeyE");
  await expect(gallery.locator("[data-category]")).toHaveAttribute("data-category", "all");
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});

test("a film's file that does not come leaves the strip working on its frames, and the room whole; in English it speaks English", async ({ page }) => {
  test.setTimeout(150_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await countFilms(page);
  await page.route(/\/portfolio\/films\/terral-filme\.mp4/, (route) => route.abort());
  await page.route(/\/portfolio\/films\/cosmos-(walk|still)\.webp/, (route) => route.abort());
  await toTheMediaFloor(page, "/en");
  await expect(page.getByTestId("crew-line")).toContainText("Want to direct a scene with me?");
  await along(page, 8);
  // Stopped on the strip, she says how it goes.
  await expect(page.getByTestId("crew-line")).toContainText("Walk to the screen to go forward");
  await expect(prompt(page)).toContainText("Explore the edit");
  await page.keyboard.press("KeyE");
  await along(page, 0, 0.4);
  await page.waitForTimeout(1500);
  const at = await strip(page);
  expect(at.source).toBe("feet");
  expect(at.progress).toBeGreaterThan(0.3);
  // The film's own frame never came: the sheet's stays.
  expect(at.settled).toBe(false);
  // Asked to play, nothing breaks; Escape gives the room back.
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("cinema-panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(hud(page)).toHaveAttribute("data-film", "");
  // A film whose pictures do not come: the strip still carries it (its trace, its seconds), and it still plays.
  await along(page, 1, 0.5);
  await page.getByTestId("walk-next").click();
  await expect.poll(async () => (await strip(page)).slug).toBe("cosmos");
  await page.getByTestId("walk-watch").click();
  await expect(hud(page)).toHaveAttribute("data-film", "cosmos");
  await page.keyboard.press("Escape");
  expect(pageErrors).toEqual([]);
});

test("on a phone everything is a finger away from the lift: the bar, watching, every film, and the strip itself @responsive", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "the phone's own layout");
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await countFilms(page);
  await toTheMediaFloor(page);
  const viewport = page.viewportSize()!;
  const dock = page.getByTestId("studio-dock");
  await expect(dock).toBeVisible();
  const box = (await dock.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  // It keeps to the top: the stick and the prompt have the foot of the screen.
  expect(box.y + box.height).toBeLessThan(viewport.height * 0.45);
  await expect(page.getByTestId("cue-alone")).toBeVisible();
  for (const id of ["walk-watch", "walk-all", "walk-team", "cue-direct", "cue-films", "cue-alone"]) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(43);
  await page.getByTestId("cue-alone").tap();
  await page.getByTestId("walk-fold").tap();
  for (const id of ["walk-watch", "walk-all", "walk-next"]) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(44);
  // A touch on the bar goes there.
  const bar = (await page.getByTestId("walk-seek").boundingBox())!;
  await page.touchscreen.tap(bar.x + bar.width * 0.7, bar.y + bar.height / 2);
  await expect.poll(async () => (await strip(page)).progress).toBeGreaterThan(0.6);
  await page.getByTestId("walk-watch").tap();
  await expect(page.getByTestId("cinema-panel")).toBeVisible();
  await page.getByTestId("panel-close").tap();
  await page.getByTestId("walk-all").tap();
  await expect(page.getByTestId("category-panel")).toBeVisible();
  await page.getByTestId("panel-close").tap();
  // And the strip, walked.
  await along(page, 8.4, 0.4);
  await prompt(page).tap();
  await expect(hud(page)).toHaveAttribute("data-exploring", "true");
  await along(page, 2, 0.4);
  expect((await strip(page)).source).toBe("feet");
  expect(errors).toEqual([]);
});
