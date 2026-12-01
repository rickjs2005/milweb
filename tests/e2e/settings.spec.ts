import { expect, test } from "@playwright/test";
import { enterSelection, experience, startPlaying, trackErrors, waitForPhase } from "./helpers";

test.describe("graphics quality", () => {
  test("can be changed live, shows the frame rate and is remembered", async ({ page }) => {
    const errors = trackErrors(page);
    await enterSelection(page);

    await page.getByTestId("graphics-toggle").click();
    const panel = page.getByTestId("graphics-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("radio", { name: /Automática/ })).toBeChecked();
    await expect(page.getByTestId("render-stats")).toHaveText(/(\d+ fps|medindo) · \d,\d\d× pixels/);

    await panel.getByText("Alta", { exact: true }).click();
    await expect(experience(page)).toHaveAttribute("data-tier", "high");
    await expect(panel.getByRole("radio", { name: /Alta/ })).toBeChecked();
    // Switching tiers rebuilds reflections in place; the scene must stay up.
    await expect(experience(page)).toHaveAttribute("data-phase", "select");

    await panel.getByText("Baixa", { exact: true }).click();
    await expect(experience(page)).toHaveAttribute("data-tier", "low");

    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    // Every tier ran, mirror pass included: none of them may have upset the renderer.
    expect(errors).toEqual([]);

    await page.reload();
    await waitForPhase(page, "ready");
    await expect(experience(page)).toHaveAttribute("data-tier", "low");
  });

  test("is reachable from the game's menu too", async ({ page }) => {
    await enterSelection(page);
    await startPlaying(page);
    await page.getByTestId("menu-toggle").click();
    const panel = page.getByTestId("menu-panel");
    await panel.getByText("Média", { exact: true }).click();
    await expect(experience(page)).toHaveAttribute("data-tier", "medium");
    await expect(experience(page)).toHaveAttribute("data-phase", "playing");
  });

  test("?quality= overrides the saved choice for one visit without overwriting it", async ({ page }) => {
    await enterSelection(page, "/?quality=medium");
    await expect(experience(page)).toHaveAttribute("data-tier", "medium");

    await page.getByTestId("graphics-toggle").click();
    await expect(page.getByTestId("graphics-panel").getByText("Definida pela URL: média")).toBeVisible();

    const saved = await page.evaluate(() => window.localStorage.getItem("milweb-hq.settings.v1"));
    expect(saved === null || JSON.parse(saved).state.quality === "auto").toBe(true);
  });
});

test.describe("leaving the 3D experience", () => {
  test("the light site is one link away from the first screen, and it is alive", async ({ page, request }) => {
    await page.goto("/");
    const link = page.getByTestId("loading-screen").getByTestId("light-site");
    await expect(link).toHaveAttribute("href", "https://milweb.com.br");

    let status: number;
    try {
      status = (await request.get("https://milweb.com.br", { timeout: 20_000, maxRedirects: 5 })).status();
    } catch {
      test.skip(true, "No network access to milweb.com.br from this machine.");
      return;
    }
    expect(status).toBeLessThan(400);
  });
});
