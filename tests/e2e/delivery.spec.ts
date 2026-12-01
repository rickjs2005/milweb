import { expect, test, type Worker } from "@playwright/test";
import { enterSelection, rendersInSoftware, startPlaying, trackErrors, waitForPhase, walkTo } from "./helpers";

const PROD = process.env.HQ_E2E_PROD === "1";
const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

/**
 * The longest the page may hold the browser still while somebody walks, in milliseconds. A
 * frame of this scene on an integrated GPU is 20 to 40 ms; a "long task" is anything over 50.
 * What this guards against is the frame that stops — something built, compiled or decoded in
 * the middle of a walk, down to the few tens of milliseconds of building something inside a
 * click. Each limit is the longest task measured on the walk (Intel UHD, 30/11/2026: 108 ms on
 * the dev server) and half as much again; a build never gets more than 150.
 */
const LONGEST_TASK = PROD ? 150 : 165;

/*
 * What arrives, and how: the page as the server writes it, the files it asks for, and whether
 * the walk through the door is a walk or a slide show.
 */
test.describe("what the server sends", () => {
  test("a page before it is a scene: the whole building is in the HTML, in each language", async ({ request }) => {
    const pages = [
      ["/", "Ver o site sem 3D", "O que há no prédio"],
      ["/en", "See the site without 3D", "What is in the building"],
      ["/es", "Ver el sitio sin 3D", "Qué hay en el edificio"],
    ] as const;
    for (const [path, light, title] of pages) {
      const response = await request.get(path);
      expect(response.ok(), path).toBe(true);
      const html = await response.text();
      expect(html, path).toContain('data-testid="site-index"');
      expect(html.match(/<h1/g), path).toHaveLength(1);
      expect(html, path).toContain(light);
      expect(html, path).toContain(title);
      for (const work of ["Kavita Drones", "TERRAL", "InkVision", "Lumen", "Akatsuki"]) expect(html, `${path} ${work}`).toContain(work);
      expect(html.match(/data-floor="/g), path).toHaveLength(5);

      const data = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
      expect(data, path).not.toBeNull();
      const person = JSON.parse(data![1]!) as Record<string, unknown>;
      expect(person["@type"]).toBe("Person");
      expect(person.worksFor).toMatchObject({ name: "MilWeb" });
    }
  });

  test("the text is there for whoever reads the page, and shows itself to a keyboard that walks into it", async ({ page }) => {
    await page.goto("/");
    await waitForPhase(page, "ready");
    const index = page.locator(".hq-index");
    await expect(index.getByRole("heading", { level: 1 })).toHaveText("MilWeb Headquarters");
    // Read, not seen: a pixel, clipped.
    expect((await index.boundingBox())!.width).toBeLessThanOrEqual(1);
    // A link that has the focus is never invisible: the page comes up over the scene.
    await index.getByTestId("index-light").focus();
    await expect.poll(async () => (await index.boundingBox())!.width).toBeGreaterThan(300);
    await expect(index.getByTestId("index-light")).toBeInViewport();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await expect.poll(async () => (await index.boundingBox())!.width).toBeLessThanOrEqual(1);
  });

  test("asks for each of the building's files once", async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/models/environments/hq-exterior")) asked.push(pathname);
    });
    const errors = trackErrors(page);
    await page.goto("/");
    await waitForPhase(page, "ready");
    // Asked for early, by the page's first script, and taken by the scene when it arrives.
    expect(asked.filter((path) => path.endsWith(".glb"))).toHaveLength(1);
    expect(asked.filter((path) => path.endsWith(".exr"))).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("walks in without a frame that stops", async ({ page }) => {
    test.slow();
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await page.evaluate(() => {
      const tasks: number[] = [];
      (window as unknown as { __longTasks: number[] }).__longTasks = tasks;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) tasks.push(Math.round(entry.duration));
      }).observe({ type: "longtask" });
    });

    // Across the plaza, up the stairs, through the doors as they open, into the lobby: the
    // stretch where the first step sounds, the doors move and the lobby is first seen.
    expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 0, z: -8 }, { run: true })).reached).toBe(true);
    await page.waitForTimeout(500);

    const tasks = await page.evaluate(() => (window as unknown as { __longTasks: number[] }).__longTasks);
    const worst = Math.max(0, ...tasks);
    const longest = [...tasks].sort((a, b) => b - a).slice(0, 8).join(", ");
    test.info().annotations.push({
      type: "long tasks",
      description: `${tasks.length} over 50 ms, the longest ${worst} ms (limit ${LONGEST_TASK})`,
    });
    console.log(`[long tasks] ${tasks.length} over 50 ms; the longest, in ms: ${longest || "none"}`);
    expect(worst).toBeLessThan(LONGEST_TASK);
  });

  test("breaks none of its own content security policy", async ({ page }) => {
    test.skip(!PROD, "The policy is only sent by the production server.");
    test.slow();
    await page.addInitScript(() => {
      const broken: string[] = [];
      (window as unknown as { __csp: string[] }).__csp = broken;
      document.addEventListener("securitypolicyviolation", (event) => {
        broken.push(`${event.violatedDirective} <- ${event.blockedURI || "inline"}`);
      });
    });
    // A report made inside a worker is the worker's own: it never reaches the document. The
    // browser also writes every report to the console, wherever it was made.
    const errors = trackErrors(page);
    const workers: Worker[] = [];
    page.on("worker", (worker) => {
      workers.push(worker);
      void worker
        .evaluate(() => {
          const scope = self as unknown as { __csp: string[] };
          scope.__csp = [];
          self.addEventListener("securitypolicyviolation", (event) => {
            const report = event as SecurityPolicyViolationEvent;
            scope.__csp.push(`${report.violatedDirective} <- ${report.blockedURI || "inline"}`);
          });
        })
        .catch(() => {});
    });
    const response = await page.goto("/");
    expect(response!.headers()["content-security-policy-report-only"]).toContain("script-src 'self'");
    await waitForPhase(page, "ready");
    await page.keyboard.press("Enter");
    await waitForPhase(page, "select");
    if (!(await rendersInSoftware(page))) {
      // Into the game: the physics engine and the characters arrive here.
      await startPlaying(page);
      expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    }
    expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
    for (const worker of workers) {
      const reports = await worker.evaluate(() => (self as unknown as { __csp?: string[] }).__csp ?? []).catch(() => []);
      expect(reports).toEqual([]);
    }
    expect(errors.filter((line) => /content security policy/i.test(line))).toEqual([]);
  });
});
