import { expect, test, type Page } from "@playwright/test";
import { disableWebGL, experience, trackErrors, waitForPhase } from "./helpers";

const picture = (page: Page) => page.getByTestId("loading-picture");
const percent = async (page: Page) => Number(await page.getByTestId("loading-percent").textContent());

/** Holds the building's lightmap back, so the world is not ready for a while. */
async function delayWorld(page: Page, milliseconds: number) {
  await page.route("**/models/environments/*.exr*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
    await route.continue();
  });
}

test.describe("the loading screen", () => {
  test("draws the building as it arrives: the line is as long as the real progress", async ({ page }) => {
    const errors = trackErrors(page);
    await delayWorld(page, 2_500);
    await page.goto("/");
    await expect(picture(page)).toBeVisible();

    // While the lightmap is held back the drawing waits with it: part of the outline, no way in.
    const seen: number[] = [];
    const drawn: number[] = [];
    const until = Date.now() + 2_000;
    while (Date.now() < until) {
      seen.push(await percent(page));
      drawn.push(Number(await picture(page).getAttribute("data-progress")));
      await page.waitForTimeout(100);
    }
    expect(Math.max(...seen)).toBeLessThan(100);
    expect(Math.max(...seen)).toBeGreaterThan(0);
    await expect(page.getByTestId("enter")).toHaveCount(0);
    // The number and the drawing say the same thing, and neither runs backwards.
    for (let i = 1; i < seen.length; i += 1) {
      expect(seen[i]!).toBeGreaterThanOrEqual(seen[i - 1]!);
      expect(drawn[i]!).toBeGreaterThanOrEqual(drawn[i - 1]!);
    }
    expect(Math.abs(seen.at(-1)! / 100 - drawn.at(-1)!)).toBeLessThan(0.02);

    // When everything is in: the whole building, the monogram, and the way in.
    await waitForPhase(page, "ready");
    await expect(page.getByTestId("loading-percent")).toHaveText("100");
    await expect(picture(page)).toHaveAttribute("data-progress", "1.00");
    await expect(page.getByTestId("loading-state")).toHaveAttribute("data-ready", "true");
    const enter = page.getByTestId("enter");
    await expect(enter).toBeFocused();
    await enter.click();
    await waitForPhase(page, "select");
    await expect(page.getByTestId("loading-screen")).toHaveCount(0, { timeout: 20_000 });
    await expect(page.getByTestId("character-select")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("ends when the loading ends: no film stands between the visitor and the door", async ({ page }) => {
    await page.goto("/");
    await waitForPhase(page, "ready");
    // Nothing of the old journey is fetched or drawn.
    await expect(page.locator('canvas[data-testid="loading-picture"]')).toHaveCount(0);
    await expect(page.getByTestId("skip-intro")).toHaveCount(0);
    const started = Date.now();
    await page.keyboard.press("Enter");
    await waitForPhase(page, "select");
    expect(Date.now() - started).toBeLessThan(4_000);
  });

  test("says everything in the language of the address", async ({ page }) => {
    const expected = [
      { path: "/", lang: "pt-BR", ready: "A sede está pronta", enter: "Entrar", light: "https://milweb.com.br", progress: "Carregamento da sede" },
      { path: "/en", lang: "en", ready: "The headquarters is ready", enter: "Enter", light: "https://milweb.com.br/en", progress: "Loading the headquarters" },
      { path: "/es", lang: "es", ready: "La sede está lista", enter: "Entrar", light: "https://milweb.com.br/es", progress: "Carga de la sede" },
    ];
    for (const version of expected) {
      await page.goto(version.path);
      await expect(page.locator("html")).toHaveAttribute("lang", version.lang);
      await expect(page.getByRole("progressbar", { name: version.progress })).toBeAttached();
      await expect(page.getByTestId("light-site")).toHaveAttribute("href", version.light);
      await waitForPhase(page, "ready");
      await expect(page.getByTestId("loading-state")).toHaveText(version.ready);
      await expect(page.getByTestId("enter")).toHaveText(new RegExp(`^${version.enter}`));
    }
  });

  test("the three languages are one click apart, written out, with the current one marked", async ({ page }) => {
    await page.goto("/");
    const languages = page.getByTestId("locale-switch").getByRole("link");
    await expect(languages).toHaveText(["pt", "en", "es"]);
    await expect(languages.nth(0)).toHaveAttribute("aria-current", "true");
    await languages.nth(2).click();
    await expect(page).toHaveURL(/\/es$/);
    await expect(page.getByTestId("locale-switch").getByRole("link").nth(2)).toHaveAttribute("aria-current", "true");
    await expect(page.getByTestId("loading-state")).toContainText(/sede/i);
    // The choice is remembered for the light site too.
    const cookies = await page.context().cookies();
    expect(cookies.find((cookie) => cookie.name === "milweb_locale")?.value).toBe("es");
  });

  test("with reduced motion the drawing follows the loading without easing", async ({ page }) => {
    const errors = trackErrors(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await waitForPhase(page, "ready");
    await expect(picture(page)).toHaveAttribute("data-progress", "1.00");
    await page.getByTestId("enter").click();
    await waitForPhase(page, "select");
    expect(errors).toEqual([]);
  });

  test("without WebGL 2 it steps aside for the static page", async ({ page }) => {
    await disableWebGL(page);
    await page.goto("/es");
    await waitForPhase(page, "unsupported");
    await expect(page.getByTestId("loading-screen")).toHaveCount(0);
    await expect(experience(page)).toHaveAttribute("data-phase", "unsupported");
  });

  test("fits a phone: the building, the number and the way in are inside the screen @responsive", async ({ page }) => {
    for (const path of ["/", "/es"]) {
      await page.goto(path);
      await waitForPhase(page, "ready");
      const viewport = page.viewportSize()!;
      for (const id of ["enter", "loading-percent", "loading-state", "loading-picture", "light-site", "locale-switch", "open-index"]) {
        const box = (await page.getByTestId(id).boundingBox())!;
        expect(box.x, `${path} ${id}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${path} ${id}`).toBeLessThanOrEqual(viewport.width + 0.5);
        expect(box.y + box.height, `${path} ${id}`).toBeLessThanOrEqual(viewport.height + 0.5);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
