import { expect, test } from "@playwright/test";
import { enterSelection, startPlaying, waitForPhase } from "./helpers";

test.describe("when things go wrong", () => {
  test("a model that fails to download is reported, and retrying recovers", async ({ page }) => {
    let blocked = true;
    await page.route("**/models/environments/hq-exterior.glb*", (route) =>
      blocked ? route.abort("connectionfailed") : route.continue(),
    );

    await page.goto("/");
    await waitForPhase(page, "error");

    const error = page.getByTestId("scene-error");
    await expect(error).toBeVisible();
    await expect(error).toHaveAttribute("data-error-kind", "asset");
    await expect(error.getByText("Não foi possível carregar o modelo do prédio.")).toBeVisible();
    await expect(error.getByTestId("error-index")).toHaveText("Versão em texto");
    await expect(error.getByTestId("error-index")).toHaveAttribute("href", "#texto");
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.getByTestId("retry")).toBeFocused();

    blocked = false;
    await page.getByTestId("retry").click();
    await waitForPhase(page, "ready");
    await expect(page.getByTestId("scene-error")).toHaveCount(0);
    await expect(page.getByTestId("loading-percent")).toHaveText("100");
  });

  test("a missing lightmap names the file and the HTTP status", async ({ page }) => {
    await page.route("**/models/environments/hq-exterior-lightmap*", (route) =>
      route.fulfill({ status: 404, body: "not found" }),
    );

    await page.goto("/");
    await waitForPhase(page, "error");
    const error = page.getByTestId("scene-error");
    await expect(error.getByText("Não foi possível carregar a iluminação do prédio.")).toBeVisible();
    await expect(error.getByText(/hq-exterior-lightmap.*answered 404/)).toBeVisible();
  });

  test("a corrupt model is caught at decode time instead of rendering garbage", async ({ page }) => {
    await page.route("**/models/environments/hq-exterior.glb*", (route) =>
      route.fulfill({ status: 200, contentType: "model/gltf-binary", body: "this is not a glb" }),
    );

    await page.goto("/");
    await waitForPhase(page, "error");
    await expect(page.getByTestId("scene-error").getByText(/could not be parsed/i)).toBeVisible();
  });

  test("a character that fails to download stops the visitor at the door, with a way to retry", async ({ page }) => {
    let blocked = true;
    await page.route("**/models/characters/casual-man.glb*", (route) =>
      blocked ? route.fulfill({ status: 503, body: "unavailable" }) : route.continue(),
    );

    await page.goto("/");
    await waitForPhase(page, "error");
    const error = page.getByTestId("scene-error");
    await expect(error.getByText("Não foi possível carregar o modelo do personagem.")).toBeVisible();
    await expect(error.getByText(/casual-man\.glb.*answered 503/)).toBeVisible();

    blocked = false;
    await page.getByTestId("retry").click();
    await waitForPhase(page, "ready");
  });

  test("a lost graphics context becomes a retryable error, even in the middle of play", async ({ page }) => {
    await enterSelection(page);
    await startPlaying(page);

    await page.evaluate(() => {
      const gl = document.querySelector("canvas")!.getContext("webgl2")!;
      gl.getExtension("WEBGL_lose_context")!.loseContext();
    });

    await waitForPhase(page, "error");
    await expect(page.getByTestId("scene-error")).toHaveAttribute("data-error-kind", "context-lost");
    await expect(page.getByTestId("play-hud")).toHaveCount(0);

    await page.getByTestId("retry").click();
    await waitForPhase(page, "ready");
    await page.keyboard.press("Enter");
    await waitForPhase(page, "select");
    await startPlaying(page);
  });
});
