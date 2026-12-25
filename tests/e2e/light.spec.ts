import { expect, test } from "@playwright/test";
import { disableWebGL, trackErrors, waitForPhase } from "./helpers";
import SERVICES from "../../src/data/services.json";

/**
 * MILWEB / LIGHT (components/light): a clean portfolio of the work made for clients, with no 3D. It must open
 * where WebGL does not, download nothing of the building's, read in every language, and lead
 * to the building and back without ever sending anybody round in a loop.
 */
test.describe("the Light version", () => {
  test("opens without WebGL, draws nothing, and downloads none of the building's code", async ({ page }) => {
    const errors = trackErrors(page);
    await disableWebGL(page);
    const scripts: string[] = [];
    page.on("response", async (response) => {
      if (response.url().endsWith(".js")) scripts.push(await response.text().catch(() => ""));
    });
    await page.goto("/light", { waitUntil: "networkidle" });

    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator("canvas")).toHaveCount(0);
    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.filter((body) => /WebGLRenderer|ShaderMaterial|BufferGeometry/.test(body))).toEqual([]);

    // Every part the menu names is on the page, and every in-page link has somewhere to land.
    const missing = await page.evaluate(() =>
      [...document.querySelectorAll('a[href^="#"]')]
        .map((link) => link.getAttribute("href")!)
        .filter((href) => href.length > 1 && !document.getElementById(href.slice(1))),
    );
    expect(missing).toEqual([]);
    for (const id of ["trabalhos", "servicos", "processo", "sobre", "contato"]) {
      await expect(page.locator(`section#${id}`)).toHaveCount(1);
    }

    // The pictures come as the page is read, and none is broken.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 800) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
    });
    await page.waitForLoadState("networkidle");
    const broken = await page.evaluate(() => [...document.images].filter((image) => image.complete && image.naturalWidth === 0).length);
    expect(broken).toBe(0);
    expect(errors).toEqual([]);
  });

  test("reads in each language, at its own address", async ({ page }) => {
    for (const [path, lang, heading] of [
      ["/light", "pt-BR", "Feito para clientes"],
      ["/en/light", "en", "Made for clients"],
      ["/es/light", "es", "Hecho para clientes"],
    ] as const) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${path}$`));
    }
  });

  test("starts with a way past the menu for the keyboard", async ({ page }) => {
    await page.goto("/light");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#conteudo$/);
  });

  test("leads to the building and back, remembers the choice, and never loops", async ({ page }) => {
    await disableWebGL(page);
    await page.goto("/light");
    // The way back is at the top, in sight without scrolling.
    await expect(page.getByTestId("light-back")).toBeInViewport();
    await page.getByTestId("light-back").click();
    await expect(page).toHaveURL(/\/$/);
    // Without WebGL the building's own fallback offers the Light version first.
    await waitForPhase(page, "unsupported");
    expect(await page.evaluate(() => localStorage.getItem("milweb.experience"))).toBe("immersive");

    await page.getByTestId("fallback-light").click();
    await expect(page).toHaveURL(/\/light$/);
    expect(await page.evaluate(() => localStorage.getItem("milweb.experience"))).toBe("light");

    // Chosen, it is where the home takes them next time...
    await page.goto("/");
    await expect(page).toHaveURL(/\/light$/);
    // ...until they choose the building again, which then stays.
    await page.getByTestId("light-back").click();
    await expect(page).toHaveURL(/\/$/);
    await waitForPhase(page, "unsupported");
    await expect(page).toHaveURL(/\/$/);

    // The browser's own way back is a choice as well: it leads where it says, and sends nobody on again.
    await page.getByTestId("fallback-light").click();
    await expect(page).toHaveURL(/\/light$/);
    await page.goBack();
    await waitForPhase(page, "unsupported");
    await expect(page).toHaveURL(/\/$/);
    await page.reload();
    await waitForPhase(page, "unsupported");
    await expect(page).toHaveURL(/\/$/);
  });

  test("the building's loading screen offers it, and the earlier site's addresses still redirect", async ({ page, request }) => {
    await page.goto("/en");
    await expect(page.getByTestId("open-light")).toHaveAttribute("href", "/en/light");
    const old = await request.get("/en/about", { maxRedirects: 0 });
    expect(old.status()).toBe(308);
    expect(old.headers().location).toMatch(/\/en$/);
    // The earlier site's page of services is the Light version now.
    const services = await request.get("/en/services", { maxRedirects: 0 });
    expect(services.status()).toBe(308);
    expect(services.headers().location).toMatch(/\/en\/light$/);
  });

  test("the service pages answer at the earlier site's addresses, in each language, and say what they offer", async ({ page, request }) => {
    const prefix = { pt: "", en: "/en", es: "/es" } as const;
    for (const service of SERVICES) {
      for (const locale of ["pt", "en", "es"] as const) {
        const address = `${prefix[locale]}/${service.path[locale]}`;
        const response = await request.get(address, { maxRedirects: 0 });
        expect(response.status(), address).toBe(200);
      }
    }
    const errors = trackErrors(page);
    const first = SERVICES[0]!;
    await page.goto(`/${first.path.pt}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(first.title.pt);
    await expect(page.getByTestId("light-back")).toBeInViewport();
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/${first.path.pt}$`));
    // The Light page leads to each of them.
    await page.goto("/light");
    for (const service of SERVICES) await expect(page.getByTestId("light-services").locator(`a[href="/${service.path.pt}"]`)).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test("fits a phone: a menu that folds, nothing wider than the screen @responsive", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/es/light");
    const menu = page.locator("summary", { hasText: "Menú" });
    await expect(menu).toBeVisible();
    await menu.click();
    await expect(page.getByTestId("light-back-menu")).toBeVisible();
    await expect(page.getByRole("link", { name: "Trabajos" }).last()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
