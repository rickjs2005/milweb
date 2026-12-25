import { expect, test } from "@playwright/test";
import { enterSelection, experience, trackErrors, waitForPhase } from "./helpers";

const tour = (page: import("@playwright/test").Page) => page.getByTestId("tour-overlay");
const selection = (page: import("@playwright/test").Page) => page.getByTestId("character-select");

async function openTour(page: import("@playwright/test").Page) {
  await page.getByTestId("open-tour").click();
  await waitForPhase(page, "tour", 30_000);
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
}

test.describe("arriving", () => {
  test("loads with real progress, waits for the visitor and opens on the character selection", async ({ page }) => {
    const errors = trackErrors(page);
    const assets: string[] = [];
    page.on("response", (response) => {
      if (response.url().includes("/models/")) assets.push(`${response.status()} ${new URL(response.url()).pathname}`);
    });

    await page.goto("/");
    await expect(page.getByTestId("loading-screen")).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Carregamento da sede" })).toBeAttached();
    // The loading is a drawing of the building, as long as the progress.
    await expect(page.getByTestId("loading-picture")).toHaveAttribute("data-progress", /^[01]\.\d\d$/);

    await waitForPhase(page, "ready");
    await expect(page.getByTestId("loading-percent")).toHaveText("100");
    await expect(experience(page)).toHaveAttribute("data-tier", /low|medium|high/);
    expect(assets).toContain("200 /models/environments/hq-exterior.glb");
    // Everyone on the roster is fetched up front: the selection swaps them on the spot.
    expect(assets).toContain("200 /models/characters/casual-man.glb");
    expect(assets).toContain("200 /models/characters/casual-woman.glb");
    expect(assets.some((entry) => /^200 .*hq-exterior-lightmap(-1k)?\.exr$/.test(entry))).toBe(true);

    // One scene, filling the window (the loading picture is a canvas of its own, on top of it).
    const canvas = page.locator('canvas:not([data-testid="loading-picture"])');
    await expect(canvas).toHaveCount(1);
    const box = await canvas.boundingBox();
    const viewport = page.viewportSize()!;
    expect(box?.width).toBe(viewport.width);
    expect(box?.height).toBe(viewport.height);

    await expect(page.getByTestId("enter")).toBeFocused();
    await page.keyboard.press("Enter");

    await waitForPhase(page, "select");
    await expect(page.getByTestId("loading-screen")).toHaveCount(0, { timeout: 20_000 });
    await expect(selection(page)).toBeVisible();
    await expect(page.getByTestId("start-playing")).toBeFocused();
    expect(errors).toEqual([]);
  });
});

test.describe("choosing a character", () => {
  test("offers two people, neither of them flagged provisional, and follows the keyboard", async ({ page }) => {
    const errors = trackErrors(page);
    await enterSelection(page);

    await expect(selection(page)).toHaveAttribute("data-character", "rafa");
    await expect(selection(page).getByRole("radio")).toHaveCount(2);
    await expect(page.getByTestId("provisional-note")).toHaveCount(0);
    // Whose place this is and what they do, in a sentence, where the version of a prototype used to be written.
    await expect(page.getByTestId("select-promise")).toHaveText("Rick Januário cria sites, lojas virtuais e sistemas para empresas.");
    await expect(selection(page)).not.toContainText(/prot[óo]tipo|est[áa]gio/i);
    // Nobody has to say who they are: the way in is open, and has the keyboard, with the field as it came.
    await expect(page.getByTestId("visitor-name")).toHaveValue("");
    await expect(page.getByTestId("start-playing")).toBeEnabled();
    await expect(page.getByTestId("start-playing")).toBeFocused();

    await page.keyboard.press("ArrowRight");
    await expect(selection(page)).toHaveAttribute("data-character", "nina");
    // The list wraps round, both ways.
    await page.keyboard.press("ArrowRight");
    await expect(selection(page)).toHaveAttribute("data-character", "rafa");
    await page.keyboard.press("ArrowLeft");
    await expect(selection(page)).toHaveAttribute("data-character", "nina");

    await page.getByTestId("character-rafa").click();
    await expect(selection(page)).toHaveAttribute("data-character", "rafa");
    await expect(page.getByRole("radio", { name: /Rafa/ })).toBeChecked();
    expect(errors).toEqual([]);
  });

  test("remembers the choice on the next visit", async ({ page }) => {
    await enterSelection(page);
    await page.getByTestId("character-nina").click();
    await page.reload();
    await waitForPhase(page, "ready");
    await page.keyboard.press("Enter");
    await waitForPhase(page, "select");
    await expect(selection(page)).toHaveAttribute("data-character", "nina");
  });

  test("says what is done here in the language of the address", async ({ page }) => {
    for (const [path, promise, enter] of [
      ["/en", "Rick Januário builds websites, online stores and systems for companies.", "Enter the headquarters"],
      ["/es", "Rick Januário crea sitios web, tiendas online y sistemas para empresas.", "Entrar a la sede"],
    ] as const) {
      await enterSelection(page, path);
      await expect(page.getByTestId("select-promise")).toHaveText(promise);
      await expect(page.getByTestId("start-playing")).toContainText(enter);
    }
  });

  test("draws the character and the building, not a black frame", async ({ page }) => {
    await enterSelection(page);
    // The selection frames a lit character against the lit portal: a healthy render has
    // bright pixels and real contrast. A failed lightmap, shader or camera would be flat.
    const stats = await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const source = document.querySelector("canvas")!;
      const probe = document.createElement("canvas");
      probe.width = 160;
      probe.height = 90;
      const context = probe.getContext("2d")!;
      context.drawImage(source, 0, 0, probe.width, probe.height);
      const { data } = context.getImageData(0, 0, probe.width, probe.height);
      let bright = 0;
      let dark = 0;
      for (let i = 0; i < data.length; i += 4) {
        const luma = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
        if (luma > 90) bright += 1;
        if (luma < 25) dark += 1;
      }
      const pixels = data.length / 4;
      return { bright: bright / pixels, dark: dark / pixels };
    });
    expect(stats.bright).toBeGreaterThan(0.08);
    expect(stats.dark).toBeGreaterThan(0.03);
  });

  test("fits a phone: full-bleed scene, choices and action inside the screen @responsive", async ({ page }) => {
    const errors = trackErrors(page);
    await enterSelection(page);
    const viewport = page.viewportSize()!;

    const canvasBox = (await page.locator("canvas").boundingBox())!;
    expect(canvasBox.width).toBe(viewport.width);
    expect(canvasBox.height).toBe(viewport.height);

    for (const id of ["start-playing", "open-tour", "graphics-toggle", "character-rafa", "character-nina"]) {
      const box = (await page.getByTestId(id).boundingBox())!;
      expect(box.x, id).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, id).toBeLessThanOrEqual(viewport.width);
      expect(box.y, id).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, id).toBeLessThanOrEqual(viewport.height);
      // Comfortable to hit with a thumb.
      expect(Math.min(box.width, box.height), id).toBeGreaterThanOrEqual(32);
    }
    // The sentence at the top is whole, beside the menu and clear of the choices: the figure stands between the two.
    const [promise, menu, title] = [await page.getByTestId("select-promise").boundingBox(), await page.getByTestId("graphics-toggle").boundingBox(), await page.getByTestId("character-rafa").boundingBox()];
    expect(promise!.x).toBeGreaterThanOrEqual(0);
    expect(promise!.x + promise!.width).toBeLessThanOrEqual(viewport.width);
    expect(promise!.y + promise!.height < menu!.y || promise!.x + promise!.width <= menu!.x || promise!.y >= menu!.y + menu!.height).toBe(true);
    expect(title!.y - (promise!.y + promise!.height)).toBeGreaterThan(viewport.height * 0.2);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
});

test.describe("views of the building", () => {
  test("steps through the exterior with the keyboard and the arrows, and goes back", async ({ page }) => {
    const errors = trackErrors(page);
    await enterSelection(page);
    await openTour(page);
    await expect(tour(page)).toHaveAttribute("data-shot", "approach");

    await page.keyboard.press("ArrowRight");
    await expect(tour(page)).toHaveAttribute("data-shot", "threshold");
    await expect(tour(page).getByText("Soleira")).toBeVisible();

    await page.getByTestId("shot-next").click();
    await expect(tour(page)).toHaveAttribute("data-shot", "terrace");

    await page.getByTestId("shot-previous").click();
    await page.keyboard.press("ArrowLeft");
    await expect(tour(page)).toHaveAttribute("data-shot", "approach");
    await page.keyboard.press("ArrowLeft");
    await expect(tour(page)).toHaveAttribute("data-shot", "monolith");

    await page.getByTestId("close-tour").click();
    await waitForPhase(page, "select", 30_000);
    await expect(selection(page)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("the automatic doors open as the camera reaches the threshold and close when it leaves", async ({
    page,
  }) => {
    test.slow();
    await enterSelection(page, "/?shot=threshold");
    await openTour(page);
    await expect(tour(page)).toHaveAttribute("data-shot", "threshold");

    await expect(tour(page)).toHaveAttribute("data-doors", "closed");
    await expect(tour(page)).toHaveAttribute("data-doors", "open", { timeout: 45_000 });

    await page.keyboard.press("ArrowLeft");
    await expect(tour(page)).toHaveAttribute("data-shot", "approach");
    await expect(tour(page)).toHaveAttribute("data-doors", "closed", { timeout: 20_000 });
  });

  test("holds each view still for visitors who prefer reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await enterSelection(page);
    await openTour(page);

    await page.keyboard.press("ArrowRight");
    await expect(tour(page)).toHaveAttribute("data-shot", "threshold");
    // No drift means the camera never walks up to the doors by itself.
    await page.waitForTimeout(4_000);
    await expect(tour(page)).toHaveAttribute("data-shot", "threshold");
    await expect(tour(page)).toHaveAttribute("data-doors", "closed");
  });
});
