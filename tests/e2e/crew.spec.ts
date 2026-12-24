import { expect, test, type Page } from "@playwright/test";
import { camera, enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

// The people of the media floor and the visitor: "Você dirige" and the rest of the conversation
// (src/store/crew.ts, src/game/world/floors/studio/conduct.ts).
const STRIP_Z = -9.3;
const LIFT_Z = -6.3;
const SOFTWARE = "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

const cue = (page: Page) => page.getByTestId("crew-cue");
const line = (page: Page) => page.getByTestId("crew-line");
const scene = (page: Page) => page.getByTestId("scene");
const prompt = (page: Page) => page.getByTestId("interact-prompt");

/** Keeps account of every film element the page makes, and of anybody asking for the visitor's own camera or microphone. */
async function watchThePage(page: Page) {
  await page.addInitScript(() => {
    const made: HTMLVideoElement[] = [];
    Object.assign(window, { films: made, asked: 0 });
    const create = document.createElement.bind(document);
    document.createElement = ((name: string, options?: ElementCreationOptions) => {
      const element = create(name, options);
      if (name.toLowerCase() === "video") made.push(element as HTMLVideoElement);
      return element;
    }) as typeof document.createElement;
    const devices = navigator.mediaDevices;
    if (devices?.getUserMedia)
      devices.getUserMedia = () => {
        (window as unknown as { asked: number }).asked += 1;
        return Promise.reject(new Error("not here"));
      };
  });
}
const films = (page: Page) =>
  page.evaluate(() => {
    const all = [...new Set([...(window as unknown as { films: HTMLVideoElement[] }).films, ...document.querySelectorAll("video")])];
    const held = all.filter((video) => video.getAttribute("src"));
    return { held: held.length, running: held.filter((video) => !video.paused).length, heard: held.filter((video) => !video.paused && !video.muted).length, at: held[0]?.currentTime ?? null };
  });
const decodes = (page: Page) => page.evaluate(() => document.createElement("video").canPlayType('video/mp4; codecs="avc1.64001F"') !== "");

async function ride(page: Page, place: string) {
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId(`go-${place}`).click();
  await expect(hud(page)).toHaveAttribute("data-place", place, { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
}
async function toTheMediaFloor(page: Page, url = "/") {
  await enterSelection(page, url);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await startPlaying(page);
  await ride(page, "media");
}
const walk = async (page: Page, x: number, z: number, tolerance = 0.4) => expect((await walkTo(page, { x, z }, { tolerance })).reached, `${x},${z}`).toBe(true);
/** The scene's part, as the room has it: stage, framing, what is up, the pictures. */
const take = async (page: Page) => ((await hud(page).getAttribute("data-take")) ?? "").split(":");

test("directing a scene: both framings, sent to the big screen, compared, repeated, over — the visitor, the camera and the keys as they were", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await watchThePage(page);
  await toTheMediaFloor(page);
  // Lara, from the set's door: one line, three answers, and the visitor free to walk.
  await expect(line(page)).toContainText("Quer dirigir uma cena comigo?");
  await expect(cue(page)).toHaveAttribute("data-by", "speaker");
  await expect(cue(page).locator("button")).toHaveCount(3);
  const stood = await player(page);
  const seen = await camera(page);
  await page.keyboard.press("Digit1");
  await expect(line(page)).toContainText("A porta da cabine está acesa");
  await page.getByTestId("cue-preview").click();
  await expect(scene(page)).toHaveAttribute("data-stage", "frame");
  await expect(page.getByTestId("scene-line")).toContainText("Vamos usar seu personagem");
  await expect(page.getByTestId("scene-wide")).toBeFocused();
  // Each framing, chosen and switched.
  await page.getByTestId("scene-wide").click();
  await expect(scene(page)).toHaveAttribute("data-shot", "wide");
  await page.waitForTimeout(700);
  const wide = await page.screenshot({ clip: { x: 60, y: 120, width: 700, height: 500 } });
  await page.getByTestId("scene-swap").click();
  await expect(scene(page)).toHaveAttribute("data-shot", "close");
  await page.waitForTimeout(400);
  expect((await page.screenshot({ clip: { x: 60, y: 120, width: 700, height: 500 } })).equals(wide)).toBe(false);
  // Hers is over before his begins; then the screen has it.
  await page.getByTestId("scene-send").click();
  await expect(page.getByTestId("scene-line")).toHaveAttribute("data-who", "lara");
  await expect(page.getByTestId("scene-line")).toContainText("coloca esse plano no telão");
  await expect(page.getByTestId("scene-line")).toHaveAttribute("data-who", "andre", { timeout: 8_000 });
  await expect(scene(page)).toHaveAttribute("data-stage", "result", { timeout: 8_000 });
  await expect(page.getByTestId("scene-line")).toContainText("Agora dá pra ver a expressão");
  expect(Number(await hud(page).getAttribute("data-pictures"))).toBeGreaterThanOrEqual(2);
  // Compared: they take turns by themselves; one held stays.
  await page.getByTestId("scene-compare").click();
  await expect.poll(async () => (await take(page))[2]).toBe("wide");
  await expect.poll(async () => (await take(page))[2], { timeout: 6_000 }).toBe("close");
  await page.getByTestId("scene-show-wide").click();
  await page.waitForTimeout(3200);
  expect((await take(page))[2]).toBe("wide");
  // Again, the other one; and left in the middle of it being sent.
  await page.getByTestId("scene-repeat").click();
  await expect(scene(page)).toHaveAttribute("data-stage", "frame");
  await page.getByTestId("scene-swap").click();
  await page.getByTestId("scene-send").click();
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("scene-panel")).toHaveCount(0);
  await page.waitForTimeout(3500);
  await expect(hud(page)).toHaveAttribute("data-take", "");
  await expect(hud(page)).toHaveAttribute("data-pictures", "0");
  // Where one stood, looking where one looked, and walking again.
  const now = await player(page);
  expect(Math.hypot(now.x - stood.x, now.z - stood.z)).toBeLessThan(0.2);
  expect(Math.abs((await camera(page)).yaw - seen.yaw)).toBeLessThan(0.05);
  await walk(page, 8.5, LIFT_Z);
  // Nothing was asked of the visitor's own camera or microphone.
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(0);
  expect(errors).toEqual([]);
});

test("the invitation left alone goes by itself; the visitor walks to the archive and watches, and nobody speaks over the film", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await watchThePage(page);
  await toTheMediaFloor(page);
  await expect(line(page)).toContainText("Quer dirigir");
  await walk(page, 4.4, -2.2);
  await expect(prompt(page)).toHaveAttribute("data-kind", "category");
  await page.keyboard.press("KeyE");
  await expect(cue(page)).toHaveCount(0);
  await page.getByTestId("category-film-cosmos").click().catch(async () => {
    await page.getByTestId("category-tab-edits").click();
    await page.getByTestId("category-film-cosmos").click();
  });
  await page.getByTestId("category-big").click();
  await expect(hud(page)).toHaveAttribute("data-film", "cosmos");
  if (await decodes(page)) await expect.poll(async () => (await films(page)).running, { timeout: 15_000 }).toBe(1);
  for (let look = 0; look < 6; look += 1) {
    await page.waitForTimeout(1000);
    await expect(hud(page)).toHaveAttribute("data-cue", "");
    await expect(page.getByTestId("sound-offer")).toHaveCount(0);
  }
  // Closed, one line of Andre's: another like it, by its own name, or another kind.
  await page.keyboard.press("Escape");
  await expect(line(page)).toContainText("Quer ver outro nessa linha");
  await expect(cue(page)).toHaveAttribute("data-who", "andre");
  await page.getByTestId("cue-change").click();
  await expect(page.getByTestId("crew-talk")).toHaveAttribute("data-step", "kinds");
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});

test("asked to keep quiet, they do — over the strip, and back from another floor three times — until they are called; one speaks at a time", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await watchThePage(page);
  await toTheMediaFloor(page);
  await expect(line(page)).toBeVisible();
  await page.getByTestId("cue-alone").click();
  await expect(hud(page)).toHaveAttribute("data-quiet", "true");
  await walk(page, 7, STRIP_Z);
  await page.waitForTimeout(1500);
  await expect(cue(page)).toHaveCount(0);
  for (let time = 0; time < 3; time += 1) {
    await ride(page, "sketches");
    await expect(page.getByTestId("studio-dock")).toHaveCount(0);
    await ride(page, "media");
    await page.waitForTimeout(2200);
    await expect(cue(page)).toHaveCount(0);
    await expect(page.getByTestId("studio-dock")).toHaveCount(1);
    expect(await films(page)).toMatchObject({ held: 0, running: 0 });
    await expect(hud(page)).toHaveAttribute("data-pictures", "0");
  }
  // Called from the room's bar: Lara answers, and it is she alone.
  await page.getByTestId("walk-team").click();
  await expect(line(page)).toContainText("Estou por aqui");
  await expect(cue(page)).toHaveCount(1);
  // Left on another floor in the middle of a scene, nothing of it follows, nor is waiting.
  await page.getByTestId("cue-direct").click();
  await page.getByTestId("cue-preview").click();
  await page.getByTestId("scene-close").click();
  await page.waitForTimeout(1200);
  await page.getByTestId("scene-send").click();
  await page.keyboard.press("Escape");
  await ride(page, "sketches");
  await page.waitForTimeout(3000);
  await expect(hud(page)).toHaveAttribute("data-take", "");
  await ride(page, "media");
  await expect(hud(page)).toHaveAttribute("data-pictures", "0");
  await expect(page.getByTestId("scene-panel")).toHaveCount(0);
  // And the menu's own switch.
  await page.getByTestId("menu-toggle").click();
  await expect(page.getByTestId("menu-team")).toHaveAttribute("data-quiet", "false");
  await page.getByTestId("menu-team").click();
  await expect(hud(page)).toHaveAttribute("data-quiet", "true");
  expect(errors).toEqual([]);
});

test("the booth first, then the desk: Lara asks with no hello, Andre from behind his chair; each kind puts a real film on the wall and on the screen", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await toTheMediaFloor(page);
  await walk(page, 6.6, -12.0, 0.5);
  await walk(page, 6.0, -14.5, 0.4);
  await walk(page, 2.0, -15.0, 0.5);
  await expect(prompt(page)).toHaveAttribute("data-kind", "set");
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("scene-line")).toContainText("Vamos testar dois enquadramentos com seu personagem?");
  await page.keyboard.press("Digit3");
  await expect(page.getByTestId("scene-panel")).toHaveCount(0);
  await walk(page, 6.0, -14.5, 0.4);
  await walk(page, 6.2, -10.5, 0.6);
  await walk(page, 4.1, -4.7, 0.4);
  await expect(prompt(page)).toContainText("Falar com o Andre");
  await expect(page.getByTestId("crew-near")).toHaveAttribute("data-who", "andre");
  await expect(cue(page)).toHaveCount(0);
  await page.keyboard.press("KeyE");
  const talk = page.getByTestId("crew-talk");
  await expect(page.getByTestId("crew-says")).toContainText("Prefere um comercial, uma apresentação ou um edit?");
  await page.getByTestId("talk-commercial").click();
  await expect(talk).toHaveAttribute("data-film", "kavita-comercial");
  await expect(page.getByTestId("crew-says")).toContainText("Separei Kavita Drones");
  await expect(hud(page)).toHaveAttribute("data-pick", "kavita-comercial");
  await expect(hud(page)).toHaveAttribute("data-archive", "comercial");
  await expect.poll(async () => (await hud(page).getAttribute("data-walk"))?.split(":")[0]).toBe("kavita-comercial");
  // Another of them: this one is not for walking through, and nobody offers it.
  await page.getByTestId("talk-next").click();
  await expect(talk).not.toHaveAttribute("data-film", "kavita-comercial");
  await expect(page.getByTestId("talk-explore")).toHaveCount(0);
  // How it was made: of this one there is only the result, and that is said.
  await page.getByTestId("talk-made").click();
  await expect(page.getByTestId("crew-says")).toContainText("só tenho o resultado final");
  await page.getByTestId("talk-process").click();
  await expect(page.getByTestId("making")).toHaveAttribute("data-what", "process");
  await expect(page.getByTestId("making-general")).toContainText("Não é o registro de um vídeo específico");
  await page.keyboard.press("Escape");
  // What else there is of him is a step behind, and the way back.
  await page.keyboard.press("KeyE");
  await page.getByTestId("talk-about").click();
  await expect(page.getByTestId("guide-duties")).toBeVisible();
  await page.getByTestId("guide-back").click();
  await page.getByTestId("talk-presentation").click();
  await expect(talk).toHaveAttribute("data-film", "terral-filme");
  await page.getByTestId("talk-explore").click();
  await expect(hud(page)).toHaveAttribute("data-exploring", "true", { timeout: 10_000 });
  await expect(hud(page)).toHaveAttribute("data-pick", "");
  expect(errors).toEqual([]);
});

test("a film held at a known moment: its sound compared, how it was cut, a scene directed, and it is back at that moment, held; another chosen meanwhile stays", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await watchThePage(page);
  await toTheMediaFloor(page);
  test.skip(!(await decodes(page)), "This browser does not decode the films.");
  await page.getByTestId("cue-films").click();
  await page.getByTestId("talk-commercial").click();
  await page.getByTestId("talk-watch").click();
  await expect(hud(page)).toHaveAttribute("data-film", "kavita-comercial");
  await expect.poll(async () => (await films(page)).at ?? 0, { timeout: 20_000 }).toBeGreaterThan(6);
  await page.getByTestId("film-pause").click();
  const held = (await films(page)).at!;
  await expect(page.getByTestId("sound-line")).toContainText("Quer ouvir a diferença");
  await page.getByTestId("sound-hear").click();
  await expect(page.getByTestId("sound-test")).toHaveAttribute("data-phase", "without");
  await expect.poll(async () => (await films(page)).running).toBe(1);
  expect((await films(page)).heard).toBe(0);
  await expect(page.getByTestId("sound-test")).toHaveAttribute("data-phase", "with", { timeout: 9_000 });
  await expect.poll(async () => (await films(page)).heard).toBe(1);
  await expect(page.getByTestId("sound-test")).toHaveCount(0, { timeout: 9_000 });
  await expect(hud(page)).toHaveAttribute("data-paused", "true");
  await expect.poll(async () => Math.abs(((await films(page)).at ?? 0) - held)).toBeLessThan(0.15);

  // How this one was made: the cuts looked at, lit on the board; and back.
  await page.getByTestId("film-made").click();
  await page.getByTestId("talk-edition").click();
  await expect(page.getByTestId("making-edition")).toContainText("5 cortes");
  await expect(page.getByTestId("skill-flow").locator('[data-lit="true"]')).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(hud(page)).toHaveAttribute("data-film", "kavita-comercial");

  // The team called over it, and a scene: the film makes room, and comes back where it was.
  await page.getByTestId("film-team").click();
  await expect(page.getByTestId("crew-says")).toContainText("O que você quer fazer?");
  await page.getByTestId("talk-direct").click();
  await expect(hud(page)).toHaveAttribute("data-film", "");
  await page.getByTestId("scene-close").click();
  await page.waitForTimeout(900);
  await page.getByTestId("scene-send").click();
  await expect(scene(page)).toHaveAttribute("data-stage", "result", { timeout: 9_000 });
  await page.getByTestId("scene-finish").click();
  await expect(page.getByTestId("cinema-panel")).toBeVisible();
  await expect(hud(page)).toHaveAttribute("data-film", "kavita-comercial");
  await expect(hud(page)).toHaveAttribute("data-paused", "true");
  await expect.poll(async () => Math.abs(((await films(page)).at ?? 0) - held), { timeout: 10_000 }).toBeLessThan(0.15);
  expect(await films(page)).toMatchObject({ held: 1, running: 0 });
  await expect(cue(page)).toHaveCount(0);
  // Another film chosen in the middle of it: the latest choice is the one that stays.
  await page.getByTestId("film-team").click();
  await page.getByTestId("talk-direct").click();
  await page.getByTestId("scene-films-toggle").click();
  await page.getByTestId("set-film-sede-youtube").click();
  await expect(hud(page)).toHaveAttribute("data-film", "sede-youtube");
  await page.keyboard.press("Escape");
  await expect(hud(page)).toHaveAttribute("data-film", "");
  await expect(page.getByTestId("cinema-panel")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a browser that will not play says so, and the film stays held", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = function () {
      return Promise.reject(new DOMException("not allowed", "NotAllowedError"));
    };
  });
  await toTheMediaFloor(page, "/en");
  await expect(line(page)).toContainText("Want to direct a scene with me?");
  await page.getByTestId("walk-watch").click();
  await expect(page.getByTestId("film-blocked")).toContainText("The browser held the video");
  await expect(hud(page)).toHaveAttribute("data-paused", "true");
  await page.keyboard.press("Escape");
  await expect(hud(page)).toHaveAttribute("data-film", "");
});

test("on a phone the scene is directed with a finger, the picture over the sheet; where no pictures are taken it is compared in the booth @responsive", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "the phone's own layout");
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await toTheMediaFloor(page, "/?quality=low");
  const viewport = page.viewportSize()!;
  await expect(line(page)).toContainText("Quer dirigir");
  const card = (await cue(page).boundingBox())!;
  expect(card.x).toBeGreaterThanOrEqual(0);
  expect(card.x + card.width).toBeLessThanOrEqual(viewport.width);
  await page.getByTestId("cue-direct").tap();
  await page.getByTestId("cue-preview").tap();
  const sheet = (await page.getByTestId("scene-panel").boundingBox())!;
  expect(sheet.y).toBeGreaterThan(viewport.height * 0.44);
  for (const button of await page.getByTestId("scene").locator("button").all()) if (await button.isVisible()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43);
  await page.getByTestId("scene-close").tap();
  await expect(scene(page)).toHaveAttribute("data-stills", "unavailable");
  await expect(page.getByTestId("scene-send")).toHaveCount(0);
  await expect(page.getByTestId("scene-line")).toContainText("na cabine");
  await page.getByTestId("scene-here").tap();
  await expect(scene(page)).toHaveAttribute("data-stage", "compare");
  await expect.poll(async () => (await take(page))[2], { timeout: 6_000 }).toBe("close");
  await page.getByTestId("scene-finish").tap();
  await expect(page.getByTestId("scene-panel")).toHaveCount(0);
  await expect(line(page)).toContainText("Quer ver um trabalho pronto agora?");
  expect(errors).toEqual([]);
});
