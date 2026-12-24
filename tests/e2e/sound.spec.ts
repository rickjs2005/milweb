import { expect, test, type Page } from "@playwright/test";
import { enterSelection, experience, hud, player, rendersInSoftware, startPlaying, trackErrors, waitForPhase, walkTo } from "./helpers";

const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

const steps = (page: Page) => async () => Number((await hud(page).getAttribute("data-steps")) ?? 0);
const toggle = (page: Page) => page.getByTestId("sound-toggle");

/*
 * A test cannot hear. What it can check is everything round the loudspeaker: that the sound
 * waits for a gesture, that the visitor's switch is obeyed and remembered, that the engine is
 * told the right scene for where the visitor stands, and that a foot is counted for every foot
 * that lands. The levels themselves are measured offline (node .audit/audio-probe.mjs).
 */
test.describe("the building's sound", () => {
  test("waits for the visitor to go in, and starts with them", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await waitForPhase(page, "ready");
    // Loaded, and nothing has been touched: a page may not make a sound yet.
    await expect(experience(page)).toHaveAttribute("data-audio", "locked");
    await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
    await expect(toggle(page)).toContainText("Som");

    await page.keyboard.press("Enter");
    await waitForPhase(page, "select");
    await expect(experience(page)).toHaveAttribute("data-audio", "running");

    // One key stops it and starts it again, wherever the visitor is.
    await page.keyboard.press("KeyM");
    await expect(experience(page)).toHaveAttribute("data-audio", "off");
    await page.keyboard.press("KeyM");
    await expect(experience(page)).toHaveAttribute("data-audio", "running");
    expect(errors).toEqual([]);
  });

  test("obeys the switch on the loading screen, and remembers it", async ({ page }) => {
    await page.goto("/");
    await waitForPhase(page, "ready");
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
    await expect(toggle(page)).toContainText("desligado");
    await expect(experience(page)).toHaveAttribute("data-audio", "off");

    // The focus is on the switch now, so the visitor goes in by the button.
    await page.getByTestId("enter").click();
    await waitForPhase(page, "select");
    await expect(experience(page)).toHaveAttribute("data-audio", "off");

    // The same visitor, another day.
    await page.reload();
    await waitForPhase(page, "ready");
    await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
    await expect(experience(page)).toHaveAttribute("data-audio", "off");
    // Turning it back on is itself the gesture the browser asks for.
    await toggle(page).click();
    await expect(experience(page)).toHaveAttribute("data-audio", "running");
  });

  test("follows the visitor: a scene for each place, a sound for each foot", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await expect(hud(page)).toHaveAttribute("data-soundscape", "ground:plaza");

    // Standing still, no foot lands.
    const atRest = await steps(page)();
    await page.waitForTimeout(800);
    expect(await steps(page)()).toBe(atRest);

    // Walking: about two feet a second, each one counted when it lands.
    const before = await player(page);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(3000);
    await page.keyboard.up("KeyW");
    await expect.poll(async () => (await player(page)).speed).toBeLessThan(0.05);
    const walked = Math.hypot((await player(page)).x - before.x, (await player(page)).z - before.z);
    const landed = (await steps(page)()) - atRest;
    expect(walked).toBeGreaterThan(3);
    // A stride of this walk is between 0.6 and 1.1 metres.
    expect(landed).toBeGreaterThanOrEqual(Math.floor(walked / 1.1) - 1);
    expect(landed).toBeLessThanOrEqual(Math.ceil(walked / 0.6) + 1);

    // Up the stairs, through the doors: each threshold is another scene.
    expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    await expect(hud(page)).toHaveAttribute("data-soundscape", "ground:terrace");
    expect((await walkTo(page, { x: 0, z: -8 }, { run: true })).reached).toBe(true);
    await expect(hud(page)).toHaveAttribute("data-soundscape", "ground:reception");

    // The menu's switch is the same switch.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("menu-panel").getByTestId("sound-toggle").click();
    await expect(experience(page)).toHaveAttribute("data-audio", "off");
    await page.getByTestId("menu-panel").getByTestId("sound-toggle").click();
    await expect(experience(page)).toHaveAttribute("data-audio", "running");
    expect(errors).toEqual([]);
  });

  test("plays the music inside the building, not on the plaza", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    // The recording's element is made by the engine and never put in the page: count it here.
    await page.addInitScript(() => {
      const made: HTMLAudioElement[] = [];
      (window as unknown as { __music: HTMLAudioElement[] }).__music = made;
      const Native = window.Audio;
      window.Audio = function (src?: string) {
        const element = src === undefined ? new Native() : new Native(src);
        made.push(element);
        return element;
      } as unknown as typeof Audio;
    });
    const music = () =>
      page.evaluate(() =>
        (window as unknown as { __music: HTMLAudioElement[] }).__music.map((element) => ({
          src: new URL(element.src, location.href).pathname,
          paused: element.paused,
          time: element.currentTime,
        })),
      );

    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await expect(hud(page)).toHaveAttribute("data-soundscape", "ground:plaza");
    // On the plaza the city has the air: the recording is ready (made inside the gesture), not playing.
    await expect(hud(page)).toHaveAttribute("data-music", "silent");
    const outside = await music();
    expect(outside).toHaveLength(1);
    expect(outside[0]!.src).toBe("/audio/music/late-night-radio.m4a");
    expect(outside[0]!.paused).toBe(true);

    // Up the stairs, under the portal (still the city's), through the doors: the music starts, and plays on.
    expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    await expect(hud(page)).toHaveAttribute("data-music", "silent");
    expect((await walkTo(page, { x: 0, z: -8 }, { run: true })).reached).toBe(true);
    await expect(hud(page)).toHaveAttribute("data-soundscape", "ground:reception");
    await expect(hud(page)).toHaveAttribute("data-music", "playing");
    const first = (await music())[0]!.time;
    await page.waitForTimeout(1500);
    expect((await music())[0]!.time).toBeGreaterThan(first + 1);
    // Its credit is under its switch, in the menu.
    await page.getByTestId("menu-toggle").click();
    await expect(page.getByTestId("menu-panel").getByTestId("music-credit")).toContainText("Late Night Radio");
    await page.getByTestId("menu-panel").getByTestId("music-toggle").click();
    await expect(hud(page)).toHaveAttribute("data-music", "silent");
    await page.getByTestId("menu-panel").getByTestId("music-toggle").click();
    await expect(hud(page)).toHaveAttribute("data-music", "playing");
    expect(errors).toEqual([]);
  });

  test("goes up with the lift: the cabin, then the floor's own air", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await page.getByTestId("menu-toggle").click();
    // The office's doors open on a visitor still in the cabin (the Lab's, on one already out in the hall).
    await page.getByTestId("go-office").click();
    await expect(hud(page)).toHaveAttribute("data-place", "office", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    await expect(hud(page)).toHaveAttribute("data-soundscape", "office:lift");
    expect((await walkTo(page, { x: 10, z: -6.3 })).reached).toBe(true);
    await expect(hud(page)).toHaveAttribute("data-soundscape", "office");
    expect(errors).toEqual([]);
  });
});
