import { expect, test } from "@playwright/test";
import { disableWebGL, experience, trackErrors, waitForPhase } from "./helpers";

test.describe("application shell", () => {
  test("falls back to a static page when WebGL 2 is unavailable", async ({ page }) => {
    const errors = trackErrors(page);
    await disableWebGL(page);
    await page.goto("/");

    await waitForPhase(page, "unsupported");
    const fallback = page.getByTestId("static-fallback");
    await expect(fallback).toBeVisible();
    await expect(fallback.getByTestId("fallback-open")).toHaveAttribute("href", "#texto");
    await expect(fallback.getByTestId("fallback-open")).toContainText(/em texto/i);
    // Under the message, everything the building would have shown, as a page of text — once.
    const index = fallback.getByTestId("site-index");
    await expect(index.getByRole("heading", { level: 1 })).toHaveText("Sede MilWeb: sites e sistemas de Rick Januário");
    await expect(index.getByRole("heading", { name: "Kavita Drones", exact: true })).toBeVisible();
    await expect(index.getByTestId("index-contact")).toContainText("WhatsApp");
    await expect(page.getByTestId("site-index")).toHaveCount(1);
    await index.getByTestId("index-contact").scrollIntoViewIfNeeded();
    await expect(index.getByTestId("index-contact")).toBeInViewport();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.getByTestId("loading-screen")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("serves a 404 with the project's identity and keeps it out of search", async ({ page }) => {
    const response = await page.goto("/this-floor-does-not-exist");
    expect(response?.status()).toBe(404);

    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    await expect(page.getByText("Este andar não está na planta.", { exact: false })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    await page.getByRole("link", { name: "Voltar à entrada", exact: true }).click();
    await expect(experience(page)).toBeVisible();
  });

  test("404 fits a phone screen @responsive", async ({ page }) => {
    await page.goto("/nowhere");
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
