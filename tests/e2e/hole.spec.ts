import { expect, test, type Page } from "@playwright/test";
import { camera, dragView, enterSelection, experience, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

/**
 * The Lab's exercise (4 · Lab): at the railing of the pit the visitor finishes one line of Python
 * with a number, and a black hole is made over the pit. It is gone to from the Neural Core that hangs
 * there, one of whose six forms it is (neural.spec.ts), or straight, by whoever of the floor is asked. Python is real here: the site's own
 * worker and the interpreter it serves, in this browser. Run against a production build
 * (HQ_E2E_PROD=1): the content security policy is the production one.
 */

/** Past the lift's doors, on the first cabin's line; and the railing in front of the pit (lab/plan.ts CORE_STAND). */
const OUT_OF_THE_LIFT = { x: 10.6, z: -6.3 };
const RAILING = { x: 3.75, z: -8.55 };
/** In front of Leon, in the cavern (floors.json `guide`). */
const LEON_TALK = { x: 9.77, z: -5.16 };
const PIT = { x: -2.6, z: -8.55, rim: 5.4 };
const SOFTWARE = "the scene is drawn on the CPU here: nothing timed against it means anything";
const WORKER = "/python/horizon.worker.mjs";
const WASM = "**/python/micropython-*/micropython.wasm";

const prompt = (page: Page) => page.getByTestId("interact-prompt");
const panel = (page: Page) => page.getByTestId("hole-panel");
const core = (page: Page) => page.getByTestId("neural-panel");
const field = (page: Page) => page.getByTestId("hole-mass");
const body = (page: Page) => page.getByTestId("hole-body");

/** What the store holds of the last run: the mass asked, the radius Python returned, and how many runs there have been. */
async function made(page: Page) {
  const [mass = "", radius = "", runs = "0"] = ((await hud(page).getAttribute("data-hole")) ?? "::0").split(":");
  return { mass: mass === "" ? null : Number(mass), radius: radius === "" ? null : Number(radius), runs: Number(runs) };
}

/** What the scene is drawing: how much of itself the hole is, the horizon's radius as drawn (km), runs begun, and whether one is under way. */
async function drawn(page: Page) {
  const [presence = 0, km = 0, formations = 0, forming = 0] = ((await hud(page).getAttribute("data-hole-on")) ?? "0:0:0:0").split(":").map(Number);
  return { presence, km, formations, forming };
}

/** The interpreter: its state, how many times it has been started, and how many workers are alive. */
async function python(page: Page) {
  const [status = "idle", starts = "0", alive = "0"] = ((await hud(page).getAttribute("data-python")) ?? "idle:0:0").split(":");
  return { status, starts: Number(starts), alive: Number(alive) };
}

/** The swells of a disc forming: how many have been begun, and whether one is sounding. */
async function swell(page: Page) {
  const [count = 0, live = 0] = ((await hud(page).getAttribute("data-swell")) ?? "0:0").split(":").map(Number);
  return { count, live };
}

const pythonWorkers = (page: Page) => page.workers().filter((worker) => new URL(worker.url()).pathname === WORKER);

/** By the menu to the Lab, and out of the cabin into the hall. */
async function intoTheLab(page: Page, touch = false) {
  const press = (id: string) => (touch ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("menu-toggle");
  await press("go-lab");
  await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
  expect((await walkTo(page, OUT_OF_THE_LIFT)).reached).toBe(true);
}

async function toTheRailing(page: Page, touch = false) {
  await intoTheLab(page, touch);
  expect((await walkTo(page, RAILING, { tolerance: 0.45 })).reached).toBe(true);
  await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
}

/** From the railing: the key opens the core, and the exercise is one step from it. */
async function openExercise(page: Page, touch = false) {
  if (touch) await prompt(page).tap();
  else await page.keyboard.press("KeyE");
  await expect(core(page)).toBeVisible();
  const way = page.getByTestId("neural-python");
  if (touch) await way.tap();
  else await way.click();
  await expect(panel(page)).toBeVisible();
}

/** Out of the core, once the exercise has gone back to it: the hall. */
async function leaveCore(page: Page) {
  await expect(panel(page)).toHaveCount(0);
  await expect(core(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(core(page)).toHaveCount(0);
}

/** Types a mass over whatever is in the field, and runs the line with Enter. */
async function run(page: Page, mass: string) {
  await field(page).fill(mass);
  await page.keyboard.press("Enter");
}

/** Waits until the hole stands whole at the radius Python returned. */
async function settled(page: Page, km: number) {
  await expect
    .poll(async () => {
      const now = await drawn(page);
      return now.presence > 0.99 && now.forming === 0 && Math.abs(now.km - km) < 0.01;
    }, { timeout: 15_000, intervals: [100] })
    .toBe(true);
}

/**
 * How wide the hole's shadow is on the screen, in pixels: a capture of the page, read back in
 * the page, and the black that is joined to the darkest spot over the pit measured. It is the
 * picture that is measured, not a number the page says of itself.
 */
async function shadowWidth(page: Page): Promise<number> {
  const png = (await page.screenshot()).toString("base64");
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const { width, height } = canvas;
    const pixels = context.getImageData(0, 0, width, height).data;
    const light = (x: number, y: number) => Math.max(pixels[(y * width + x) * 4]!, pixels[(y * width + x) * 4 + 1]!, pixels[(y * width + x) * 4 + 2]!);
    // Where the disc is: the box of what is as bright and as warm as it, over the pit, in the upper half of the screen
    // (the gallery's own picture of one is further right; the coils' lamps are lower).
    const warm = (x: number, y: number) => pixels[(y * width + x) * 4]! >= 200 && pixels[(y * width + x) * 4]! - pixels[(y * width + x) * 4 + 2]! >= 70;
    const lit = (x: number, y: number) => {
      for (let i = x - 6; i <= x + 6; i += 1) if (i >= 0 && i < width && warm(i, y)) return true;
      return false;
    };
    // The seed: the middle of the longest stretch of black that has the disc's light at both its ends — the shadow, across
    // its widest. (The gas turns, its arms dimmer than the rest, and points of light go round the hole: neither is that.)
    let seed = { x: -1, y: -1, long: 0 };
    for (let y = Math.round(height * 0.06); y < Math.round(height * 0.5); y += 2) {
      let from = -1;
      for (let x = Math.round(width * 0.32); x <= Math.round(width * 0.68); x += 1) {
        if (light(x, y) < 14) {
          if (from < 0) from = x;
          continue;
        }
        if (from >= 0 && x - from > seed.long && lit(from - 1, y) && lit(x, y)) seed = { x: Math.round((from + x - 1) / 2), y, long: x - from };
        from = -1;
      }
    }
    if (seed.long === 0) return 0;
    const seen = new Uint8Array(width * height);
    const queue = [seed.y * width + seed.x];
    seen[queue[0]!] = 1;
    let left = seed.x;
    let right = seed.x;
    for (let at = 0; at < queue.length && queue.length < 400_000; at++) {
      const spot = queue[at]!;
      const x = spot % width;
      const y = (spot - x) / width;
      left = Math.min(left, x);
      right = Math.max(right, x);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (seen[next] || light(nx, ny) >= 14) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
    return right - left + 1;
  }, png);
}

test.describe("a black hole with a line of Python", () => {
  test.beforeEach(async ({ page }) => {
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("at the railing: what is not a mass is refused with a sentence, and Python's own number is what is said and what is drawn", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    const served = new Map<string, { status: number; type: string }>();
    page.on("response", (response) => {
      const path = new URL(response.url()).pathname;
      if (path.startsWith("/python/")) served.set(path, { status: response.status(), type: response.headers()["content-type"] ?? "" });
    });

    // Out of the lift nothing of Python has been asked for: it is not part of the building's load.
    await intoTheLab(page);
    expect(await python(page)).toEqual({ status: "idle", starts: 0, alive: 0 });
    expect([...served.keys()]).toEqual([]);

    // Coming near the railing begins it: the site's own worker, and the interpreter it serves.
    expect((await walkTo(page, RAILING, { tolerance: 0.45 })).reached).toBe(true);
    await expect.poll(async () => (await python(page)).status, { timeout: 20_000 }).toBe("ready");
    expect(await python(page)).toEqual({ status: "ready", starts: 1, alive: 1 });
    expect(served.get(WORKER)?.status).toBe(200);
    expect(served.get("/python/micropython-1.29.0-6/micropython.mjs")?.status).toBe(200);
    expect(served.get("/python/micropython-1.29.0-6/micropython.wasm")).toEqual({ status: 200, type: "application/wasm" });
    expect(pythonWorkers(page)).toHaveLength(1);

    await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
    await expect(prompt(page)).toContainText("Explorar o núcleo");
    expect(await made(page)).toEqual({ mass: null, radius: null, runs: 0 });
    expect((await drawn(page)).presence).toBe(0);
    const before = await player(page);
    await openExercise(page);

    // A small terminal in the corner: the middle of the picture is the scene's, and nothing is over the pit yet.
    await expect(panel(page)).toBeVisible();
    await expect(panel(page)).toHaveAccessibleName(/Crie um buraco negro com Python/);
    await expect(page.getByTestId("hole-file")).toHaveText("buraco_negro.py");
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue("");
    await expect(field(page)).toHaveAttribute("placeholder", "10");
    await expect(field(page)).toHaveAttribute("inputmode", "numeric");
    await expect(field(page)).toHaveAccessibleName("Massa, em massas solares (número inteiro de 5 a 30)");
    await expect(page.getByTestId("hole-leon")).toHaveText("Digite 10 e aperte Enter.");
    await expect(page.getByTestId("hole-line")).toHaveText("raio_km = 2.95 * massa");
    await expect(page.getByTestId("hole-hint")).toHaveText("O sinal = guarda o valor em massa.");
    await expect(page.getByTestId("hole-run")).toHaveText("Executar ↵");
    const viewport = page.viewportSize()!;
    const box = (await panel(page).boundingBox())!;
    expect(box.width).toBeGreaterThan(300);
    expect(box.width).toBeLessThanOrEqual(400);
    expect(box.x + box.width).toBeLessThan(viewport.width * 0.3);
    expect(box.y).toBeGreaterThan(viewport.height * 0.5);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect((await drawn(page)).presence).toBe(0);

    // The keyboard goes round the exercise and stays in it; there is always a way back in sight.
    const stops: (string | null)[] = [];
    for (let step = 0; step < 5; step++) {
      await page.keyboard.press("Tab");
      stops.push(await page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? null));
    }
    // (The two arrows are the core's: the exercise is one of its six forms.)
    expect([...stops].sort()).toEqual(["hole-mass", "hole-run", "neural-next", "neural-previous", "panel-close"]);
    expect(stops[4]).toBe("hole-mass");
    // The terminal's own button, in its head, with a name: the way back while the line is edited.
    await expect(page.getByTestId("panel-close")).toBeVisible();
    await expect(page.getByTestId("panel-close")).toHaveAccessibleName("Fechar");

    // Nothing typed.
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("hole-problem")).toHaveText("Digite uma massa. Experimente 10.");
    // What is not a whole number from 5 to 30: one sentence, no traceback, and nothing is run.
    for (const bad of ["0", "31", "-1", "1.5", "1e1", "dez", "4", "010", "+10", "10 20", "0x10", "١٠"]) {
      await run(page, bad);
      await expect(page.getByTestId("hole-problem"), bad).toHaveText("Use um número inteiro de 5 a 30.");
      await expect(field(page), bad).toHaveAttribute("aria-invalid", "true");
      await expect(field(page), bad).toBeFocused();
    }
    await expect(panel(page)).not.toContainText(/Traceback|ValueError|Error/);
    expect(await made(page)).toEqual({ mass: null, radius: null, runs: 0 });
    expect((await drawn(page)).formations).toBe(0);

    // The building's keys do not hear what is typed here: nobody walks, the sound stays as it was.
    await field(page).fill("");
    await page.keyboard.type("wasdmce");
    await expect(field(page)).toHaveValue("wasdmce");
    await expect(experience(page)).toHaveAttribute("data-audio", "running");
    await expect(panel(page)).toBeVisible();

    // Ten Suns. The line lights, what it did is said in the place of what it was, and the result follows.
    await run(page, "10");
    await expect(page.getByTestId("hole-line")).toHaveAttribute("data-lit", "1");
    await expect(page.getByTestId("hole-hint")).toHaveText("O asterisco multiplica a massa por 2,95.");
    await expect(page.getByTestId("hole-leon")).toHaveText("Digite 10 e aperte Enter.");
    await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 10_000 });
    const result = page.getByTestId("hole-result");
    await expect(page.getByTestId("hole-suns")).toHaveText("10 massas solares");
    await expect(page.getByTestId("hole-radius")).toHaveText("Raio do horizonte ≈ 29,5 km");
    await expect(page.getByTestId("hole-note")).toHaveText("Visualização artística");
    await expect(result).toHaveAttribute("aria-live", "polite");
    expect(Number(await result.getAttribute("data-radius"))).toBeCloseTo(29.5, 9);
    await expect(page.getByTestId("hole-leon")).toContainText("E se você dobrar a massa?");
    // The terminal has folded away: the result is written over the floor, the scene is what is shown.
    await expect(page.getByTestId("hole-form")).toHaveCount(0);
    await expect(page.getByTestId("hole-file")).toBeHidden();
    await expect(page.getByTestId("hole-change")).toBeFocused();
    await expect(page.getByTestId("hole-back")).toHaveText("Voltar ao núcleo");
    const first = await made(page);
    expect(first.mass).toBe(10);
    expect(first.radius).toBeCloseTo(29.5, 9);
    expect(first.runs).toBe(1);
    // What the worker returned is what the scene draws.
    await settled(page, 29.5);
    const ten = await shadowWidth(page);
    expect(ten).toBeGreaterThan(40);

    // Twice the mass, from the same place: the field comes back with the last mass selected.
    await page.getByTestId("hole-change").click();
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue("10");
    expect(await field(page).evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd])).toEqual([0, 2]);
    await expect(page.getByTestId("hole-leon")).toContainText("E se você dobrar a massa?");
    await page.keyboard.type("20");
    await page.keyboard.press("Enter");
    await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 10_000 });
    await expect(page.getByTestId("hole-suns")).toHaveText("10 → 20 massas solares");
    await expect(page.getByTestId("hole-radius")).toHaveText("29,5 → 59 km");
    await expect(page.getByTestId("hole-leon")).toContainText("Agora tente 10 e compare os dois raios.");
    expect((await made(page)).radius).toBeCloseTo(59, 9);
    await settled(page, 59);
    // Seen from where it was seen, it is twice as wide on the screen.
    const twenty = await shadowWidth(page);
    expect(twenty / ten).toBeGreaterThan(1.85);
    expect(twenty / ten).toBeLessThan(2.2);

    // The ends of the range.
    for (const [mass, km, suns, radius] of [
      ["5", 14.75, "20 → 5 massas solares", "59 → 14,75 km"],
      ["30", 88.5, "5 → 30 massas solares", "14,75 → 88,5 km"],
    ] as const) {
      await page.getByTestId("hole-change").click();
      await page.keyboard.type(mass);
      await page.keyboard.press("Enter");
      await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 10_000 });
      await expect(page.getByTestId("hole-suns")).toHaveText(suns);
      await expect(page.getByTestId("hole-radius")).toHaveText(radius);
      expect(Number(await result.getAttribute("data-radius"))).toBeCloseTo(km, 9);
      await settled(page, km);
    }
    expect((await made(page)).runs).toBe(4);

    // The same number again: it is made again. And Enter held down is one Enter.
    await page.getByTestId("hole-change").click();
    await expect(field(page)).toHaveValue("30");
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await made(page)).runs).toBe(5);
    await expect.poll(async () => (await drawn(page)).forming).toBe(1);
    await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 10_000 });
    await expect(result).toContainText("5 → 30 massas solares");
    await page.getByTestId("hole-change").click();
    await page.keyboard.type("12");
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 10_000 });
    await expect(page.getByTestId("hole-suns")).toHaveText("30 → 12 massas solares");
    await expect(page.getByTestId("hole-radius")).toHaveText("88,5 → 35,4 km");
    await settled(page, 35.4);
    expect((await made(page)).runs).toBe(6);
    expect((await drawn(page)).formations).toBe(6);
    // The sound is the visitor's all the while: M is heard with the result on the screen.
    await page.keyboard.press("KeyM");
    await expect(experience(page)).toHaveAttribute("data-audio", "off");
    await page.keyboard.press("KeyM");
    await expect(experience(page)).toHaveAttribute("data-audio", "running");

    // Out, by the core it was gone to from: the hall as it was, the visitor where they stood, one worker still.
    await page.keyboard.press("Escape");
    await leaveCore(page);
    await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
    await expect.poll(async () => (await drawn(page)).presence, { timeout: 10_000 }).toBe(0);
    expect(await made(page)).toEqual({ mass: null, radius: null, runs: 0 });
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
    expect(await python(page)).toEqual({ status: "ready", starts: 1, alive: 1 });
    expect(pythonWorkers(page)).toHaveLength(1);

    // The building's keys are the building's again: the camera is turned and asked back, the
    // visitor walks away and comes back, and the exercise opens as new.
    await dragView(page, 320);
    const turned = await camera(page);
    await page.keyboard.press("KeyC");
    await expect.poll(async () => Math.abs((await camera(page)).yaw - turned.yaw) + Math.abs((await camera(page)).pitch - turned.pitch), { timeout: 10_000 }).toBeGreaterThan(0.05);
    expect((await walkTo(page, { x: 6.6, z: RAILING.z })).reached).toBe(true);
    expect((await walkTo(page, RAILING, { tolerance: 0.45 })).reached).toBe(true);
    await openExercise(page);
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue("");
    await expect(page.getByTestId("hole-leon")).toHaveText("Digite 10 e aperte Enter.");
    await page.getByTestId("panel-close").click();
    await leaveCore(page);

    // The lift still takes the visitor away, and the interpreter is let go with the floor.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-sketches").click();
    await expect(hud(page)).toHaveAttribute("data-place", "sketches", { timeout: 60_000 });
    await expect.poll(async () => (await python(page)).alive).toBe(0);
    await expect.poll(() => pythonWorkers(page).length).toBe(0);
    expect(errors).toEqual([]);
  });

  test("Enter before Python has loaded waits for it: one request, the last one asked", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    // The interpreter is slow to come.
    await page.route(WASM, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 9000));
      await route.continue();
    });
    await toTheRailing(page);
    await openExercise(page);
    await expect(field(page)).toBeFocused();
    expect((await python(page)).status).toBe("loading");

    // The visitor types and runs meanwhile: it is said that Python is being got ready, and nothing is made up.
    await run(page, "10");
    await expect(page.getByTestId("hole-status")).toHaveText("Preparando Python…");
    await expect(body(page)).toHaveAttribute("data-waiting", "1");
    await expect(page.getByTestId("hole-line")).toHaveAttribute("data-lit", "0");
    expect(await made(page)).toEqual({ mass: null, radius: null, runs: 0 });
    // Asked again with another number, and with Enter held: still one request, for the last number.
    await field(page).fill("20");
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(page.getByTestId("hole-status")).toHaveText("Preparando Python…");
    expect((await python(page)).status).toBe("loading");

    await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 30_000 });
    await expect(page.getByTestId("hole-suns")).toHaveText("20 massas solares");
    await expect(page.getByTestId("hole-radius")).toHaveText("Raio do horizonte ≈ 59 km");
    const once = await made(page);
    expect(once.mass).toBe(20);
    expect(once.radius).toBeCloseTo(59, 9);
    expect(once.runs).toBe(1);
    await settled(page, 59);
    expect((await drawn(page)).formations).toBe(1);
    expect(await python(page)).toEqual({ status: "ready", starts: 1, alive: 1 });
    expect(errors).toEqual([]);
  });

  test("Esc while Python is working, and Esc in the middle of the reveal: nothing appears by itself, the hall comes back", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.route(WASM, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 6000));
      await route.continue();
    });
    await toTheRailing(page);
    const before = await player(page);
    await openExercise(page);
    await run(page, "10");
    await expect(page.getByTestId("hole-status")).toHaveText("Preparando Python…");
    // Left while it waits: Python arrives afterwards, and its answer is nobody's — not the core's either, which stays whole.
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(core(page)).toBeVisible();
    await expect.poll(async () => (await python(page)).status, { timeout: 30_000 }).toBe("ready");
    await page.waitForTimeout(2500);
    expect(await made(page)).toEqual({ mass: null, radius: null, runs: 0 });
    expect(await drawn(page)).toEqual({ presence: 0, km: 0, formations: 0, forming: 0 });
    expect(await swell(page)).toEqual({ count: 0, live: 0 });
    expect(Number(((await hud(page).getAttribute("data-neural")) ?? "").split(":")[2])).toBe(0);
    await page.keyboard.press("Escape");
    await expect(core(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "neural");

    // Opened again, it works; and left at four moments of the reveal, the hall comes back each time.
    for (const [index, wait] of [150, 700, 1500, 2500].entries()) {
      await openExercise(page);
      await expect(field(page)).toBeFocused();
      await expect(field(page)).toHaveValue("");
      await run(page, "30");
      await expect.poll(async () => (await made(page)).runs).toBe(1);
      await page.waitForTimeout(wait);
      await page.keyboard.press("Escape");
      await leaveCore(page);
      await expect.poll(async () => (await drawn(page)).presence, { timeout: 5000 }).toBe(0);
      await expect.poll(async () => (await swell(page)).live, { timeout: 5000 }).toBe(0);
      expect(await made(page)).toEqual({ mass: null, radius: null, runs: 0 });
      expect((await drawn(page)).formations).toBe(index + 1);
      await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
    }
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
    expect((await walkTo(page, { x: 6.6, z: RAILING.z })).reached).toBe(true);
    expect(await python(page)).toEqual({ status: "ready", starts: 1, alive: 1 });
    expect(errors).toEqual([]);
  });

  test("Python that cannot be had is said, with a way to try again and a way back — and never a made-up result", async ({ page }) => {
    test.slow();
    // The refused requests are this test's own doing; anything else on the console is not.
    const errors = trackErrors(page);
    // (The interpreter itself says "falling back to ArrayBuffer instantiation" when its download is cut.)
    const unexpected = () => errors.filter((error) => !/python|wasm|ERR_FAILED|Failed to (load|fetch)|worker|Aborted|falling back to ArrayBuffer/i.test(error));
    await page.route("**/python/**", (route) => route.abort());
    await toTheRailing(page);
    await expect.poll(async () => (await python(page)).status, { timeout: 20_000 }).toBe("failed");
    const before = await player(page);
    await openExercise(page);

    const failed = page.getByTestId("hole-failed");
    await expect(failed).toBeVisible();
    await expect(failed).toContainText("Não foi possível iniciar Python");
    await expect(page.getByTestId("hole-retry")).toHaveText("Tentar novamente");
    await expect(page.getByTestId("hole-retry")).toBeFocused();
    await expect(page.getByTestId("hole-back")).toHaveText("Voltar ao núcleo");
    await expect(page.getByTestId("hole-gallery")).toContainText("Ver o buraco negro em WebGL na galeria");
    await expect(page.getByTestId("hole-form")).toHaveCount(0);
    await expect(page.getByTestId("hole-result")).toHaveText("");
    expect(await made(page)).toEqual({ mass: null, radius: null, runs: 0 });
    expect((await drawn(page)).presence).toBe(0);
    // It is not tried over and over behind the visitor's back.
    await page.waitForTimeout(1500);
    expect(await python(page)).toEqual({ status: "failed", starts: 1, alive: 0 });

    // The way back.
    await page.getByTestId("hole-back").click();
    await leaveCore(page);
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);

    // The worker comes now, the interpreter does not: tried again, it is said again.
    await page.unroute("**/python/**");
    await page.route(WASM, (route) => route.abort());
    await openExercise(page);
    await expect(failed).toBeVisible();
    await page.getByTestId("hole-retry").click();
    await expect.poll(async () => (await python(page)).starts).toBe(2);
    await expect.poll(async () => (await python(page)).status, { timeout: 20_000 }).toBe("failed");
    await expect(failed).toBeVisible();
    expect(await made(page)).toEqual({ mass: null, radius: null, runs: 0 });

    // The network back: tried again, Python is there and the exercise is the exercise.
    await page.unroute(WASM);
    await page.getByTestId("hole-retry").click();
    await expect.poll(async () => (await python(page)).status, { timeout: 20_000 }).toBe("ready");
    await expect(field(page)).toBeVisible();
    await run(page, "10");
    await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 10_000 });
    await expect(page.getByTestId("hole-radius")).toHaveText("Raio do horizonte ≈ 29,5 km");
    await settled(page, 29.5);
    expect(await python(page)).toEqual({ status: "ready", starts: 3, alive: 1 });
    expect(pythonWorkers(page)).toHaveLength(1);
    expect(unexpected()).toEqual([]);
  });

  test("thirty runs and exits, some in the middle of the reveal: one worker, one swell at most, the keys still the visitor's", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheRailing(page);
    await expect.poll(async () => (await python(page)).status, { timeout: 20_000 }).toBe("ready");
    const before = await player(page);
    const heap = () => page.evaluate(() => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0);
    const heapBefore = await heap();
    const waits = [0, 120, 400, 900, 1500, 2400];
    for (let visit = 0; visit < 30; visit++) {
      await openExercise(page);
      await expect(field(page)).toBeFocused();
      await page.keyboard.type(String(5 + ((visit * 7) % 26)));
      await page.keyboard.press("Enter");
      await page.waitForTimeout(waits[visit % waits.length]!);
      await page.keyboard.press("Escape");
      await leaveCore(page);
      await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
      // Never more than one swell sounding, and never more than one worker.
      expect((await python(page)).alive).toBe(1);
    }
    await expect.poll(async () => (await drawn(page)).presence, { timeout: 10_000 }).toBe(0);
    await expect.poll(async () => (await swell(page)).live, { timeout: 10_000 }).toBe(0);
    expect(await made(page)).toEqual({ mass: null, radius: null, runs: 0 });
    expect((await drawn(page)).forming).toBe(0);
    expect((await swell(page)).count).toBeLessThanOrEqual(30);
    expect(await python(page)).toEqual({ status: "ready", starts: 1, alive: 1 });
    expect(pythonWorkers(page)).toHaveLength(1);
    // The keyboard is not lost in something that is gone: the building hears it.
    expect(await page.evaluate(() => document.activeElement === null || document.activeElement.isConnected)).toBe(true);
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
    expect((await walkTo(page, { x: 6.6, z: RAILING.z })).reached).toBe(true);
    // Nothing piles up: thirty visits do not leave the page tens of megabytes heavier.
    const grown = ((await heap()) - heapBefore) / 1_048_576;
    test.info().annotations.push({ type: "heap", description: `${grown.toFixed(1)} MB after 30 visits` });
    expect(grown).toBeLessThan(40);
    expect(errors).toEqual([]);
  });

  test("Leon invites to it out of the lift, and takes the visitor to the railing where it is done", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheLab(page);
    await expect(page.getByTestId("guide-hello")).toContainText("Quer criar um buraco negro com Python? Vem até o painel na grade.");
    expect((await walkTo(page, LEON_TALK, { tolerance: 0.4 })).reached).toBe(true);
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("guide-intro")).toContainText("Python");
    const way = page.getByTestId("guide-way-hole");
    await expect(way).toContainText("Criar um buraco negro com uma linha de Python");
    await expect(way).toBeFocused();
    await way.click();
    // Walked there, the exercise opens with nothing made yet; taking the way has begun Python.
    await expect(panel(page)).toBeVisible({ timeout: 25_000 });
    await expect(field(page)).toBeFocused();
    const stood = await player(page);
    expect(Math.hypot(stood.x - PIT.x, stood.z - PIT.z)).toBeGreaterThan(PIT.rim);
    expect((await drawn(page)).presence).toBe(0);
    await run(page, "10");
    await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 20_000 });
    await expect(page.getByTestId("hole-radius")).toHaveText("Raio do horizonte ≈ 29,5 km");
    await settled(page, 29.5);
    // Come to straight, it closes to the hall; from its result there is the core to go to.
    await expect(page.getByTestId("neural-line")).toHaveCount(0);
    await page.getByTestId("hole-back").click();
    await expect(core(page)).toBeVisible();
    await expect.poll(async () => Number(((await hud(page).getAttribute("data-neural")) ?? "").split(":")[2]), { timeout: 5000 }).toBe(0);
    await page.keyboard.press("Escape");
    await expect(core(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("a black hole with a line of Python, otherwise", () => {
  test("with reduced motion the result is there at once: no pulse, no spiral, no camera coming in", async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheRailing(page);
    await expect.poll(async () => (await python(page)).status, { timeout: 20_000 }).toBe("ready");
    await openExercise(page);
    await expect(field(page)).toBeFocused();
    await field(page).fill("10");
    const asked = Date.now();
    await page.keyboard.press("Enter");
    await expect(body(page)).toHaveAttribute("data-view", "result");
    await expect(page.getByTestId("hole-radius")).toHaveText("Raio do horizonte ≈ 29,5 km");
    await settled(page, 29.5);
    // The reveal takes three seconds; this did not wait for it.
    expect(Date.now() - asked).toBeLessThan(1500);
    await page.getByTestId("hole-change").click();
    await page.keyboard.type("20");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("hole-suns")).toHaveText("10 → 20 massas solares");
    await expect(page.getByTestId("hole-radius")).toHaveText("29,5 → 59 km");
    await settled(page, 59);
    await page.keyboard.press("Escape");
    await leaveCore(page);
    await expect.poll(async () => (await drawn(page)).presence, { timeout: 5000 }).toBe(0);
    expect(errors).toEqual([]);
  });

  for (const [path, words] of [
    ["/en", { prompt: "Explore the core", leon: "Type 10 and press Enter.", hint: "The = sign stores the value in massa.", name: "Mass, in solar masses (a whole number from 5 to 30)", run: "Run ↵", invalid: "Use a whole number from 5 to 30.", suns: "10 solar masses", radius: "Horizon radius ≈ 29.5 km", note: "Artistic visualisation", ask: "What if you double the mass?", sunsCompared: "10 → 5 solar masses", radiusCompared: "29.5 → 14.75 km", back: "Back to the core" }],
    ["/es", { prompt: "Explorar el núcleo", leon: "Escribe 10 y pulsa Enter.", hint: "El signo = guarda el valor en massa.", name: "Masa, en masas solares (número entero de 5 a 30)", run: "Ejecutar ↵", invalid: "Usa un número entero de 5 a 30.", suns: "10 masas solares", radius: "Radio del horizonte ≈ 29,5 km", note: "Visualización artística", ask: "¿Y si duplicas la masa?", sunsCompared: "10 → 5 masas solares", radiusCompared: "29,5 → 14,75 km", back: "Volver al núcleo" }],
  ] as const) {
    test(`in another language (${path}) the words change and the code does not`, async ({ page }) => {
      test.slow();
      const errors = trackErrors(page);
      await enterSelection(page, path);
      test.skip(await rendersInSoftware(page), SOFTWARE);
      await startPlaying(page);
      await toTheRailing(page);
      await expect(prompt(page)).toContainText(words.prompt);
      await openExercise(page);
      await expect(page.getByTestId("hole-file")).toHaveText("buraco_negro.py");
      await expect(page.getByTestId("hole-leon")).toHaveText(words.leon);
      await expect(page.getByTestId("hole-hint")).toHaveText(words.hint);
      await expect(field(page)).toHaveAccessibleName(words.name);
      await expect(page.getByTestId("hole-run")).toHaveText(words.run);
      // The code is Python in every language: its names, and its decimal point.
      await expect(page.getByTestId("hole-form")).toContainText("massa =");
      await expect(page.getByTestId("hole-line")).toHaveText("raio_km = 2.95 * massa");
      await run(page, "1,5");
      await expect(page.getByTestId("hole-problem")).toHaveText(words.invalid);
      await run(page, "10");
      await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 20_000 });
      await expect(page.getByTestId("hole-suns")).toHaveText(words.suns);
      await expect(page.getByTestId("hole-radius")).toHaveText(words.radius);
      await expect(page.getByTestId("hole-note")).toHaveText(words.note);
      await expect(page.getByTestId("hole-leon")).toContainText(words.ask);
      await expect(page.getByTestId("hole-back")).toHaveText(words.back);
      await page.getByTestId("hole-change").click();
      await page.keyboard.type("5");
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("hole-suns")).toHaveText(words.sunsCompared);
      await expect(page.getByTestId("hole-radius")).toHaveText(words.radiusCompared);
      await settled(page, 14.75);
      expect(errors).toEqual([]);
    });
  }
});

test.describe("on a phone", () => {
  test("the exercise is the foot of the screen, the scene above it; no keyboard unasked, and the button runs it @responsive", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheRailing(page, true);
    await expect(prompt(page)).toContainText("Explorar o núcleo");
    // What C does on a keyboard has a button for a finger, as large as a finger needs; it goes while a panel is open.
    const reframe = page.getByTestId("touch-reframe");
    await expect(reframe).toBeVisible();
    await expect(reframe).toHaveAccessibleName("reenquadrar o núcleo");
    const target = (await reframe.boundingBox())!;
    expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
    await reframe.tap();
    await openExercise(page, true);

    await expect(reframe).toHaveCount(0);
    const viewport = page.viewportSize()!;
    const box = (await panel(page).boundingBox())!;
    // The scene keeps the upper part of the screen; nothing runs off its sides or its foot.
    expect(box.y).toBeGreaterThanOrEqual(viewport.height * 0.45);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
    // Opening it does not open the keyboard: the field is not focused until it is touched.
    await expect(field(page)).not.toBeFocused();
    await expect(page.getByTestId("hole-file")).toBeFocused();
    // To a finger, what to do is said for a finger.
    await expect(page.getByTestId("hole-leon")).toHaveText("Digite 10 e toque em Executar.");
    for (const id of ["hole-mass", "hole-run", "panel-close"]) {
      const target = (await page.getByTestId(id).first().boundingBox())!;
      expect(target.height, id).toBeGreaterThanOrEqual(44);
      expect(target.x, id).toBeGreaterThanOrEqual(0);
      expect(target.x + target.width, id).toBeLessThanOrEqual(viewport.width);
      expect(target.y + target.height, id).toBeLessThanOrEqual(viewport.height);
    }
    // The button with nothing typed says what to type — and still does not open the keyboard.
    await page.getByTestId("hole-run").tap();
    await expect(page.getByTestId("hole-problem")).toHaveText("Digite uma massa. Experimente 10.");
    await expect(field(page)).not.toBeFocused();

    // Touched, the field has the keyboard. A keyboard on the screen is stood on, not under: here it
    // is played by a visual viewport 300 px shorter (a browser under test has no keyboard of its own).
    await field(page).tap();
    await expect(field(page)).toBeFocused();
    await page.evaluate(() => {
      const view = window.visualViewport!;
      Object.defineProperty(view, "height", { configurable: true, get: () => window.innerHeight - 300 });
      view.dispatchEvent(new Event("resize"));
    });
    await expect.poll(async () => { const now = (await panel(page).boundingBox())!; return Math.round(now.y + now.height); }).toBeLessThanOrEqual(viewport.height - 299);
    const raised = (await panel(page).boundingBox())!;
    expect(raised.y).toBeGreaterThanOrEqual(0);
    for (const id of ["hole-mass", "hole-run"]) {
      const target = (await page.getByTestId(id).first().boundingBox())!;
      expect(target.y, id).toBeGreaterThanOrEqual(0);
      expect(target.y + target.height, id).toBeLessThanOrEqual(viewport.height - 299);
    }
    await page.keyboard.type("10");
    // The keyboard goes away again.
    await page.evaluate(() => {
      const view = window.visualViewport!;
      delete (view as unknown as { height?: number }).height;
      view.dispatchEvent(new Event("resize"));
    });
    await page.getByTestId("hole-run").tap();
    await expect(body(page)).toHaveAttribute("data-view", "result", { timeout: 20_000 });
    await expect(page.getByTestId("hole-radius")).toHaveText("Raio do horizonte ≈ 29,5 km");
    await settled(page, 29.5);
    const folded = (await panel(page).boundingBox())!;
    expect(folded.y).toBeGreaterThanOrEqual(viewport.height * 0.5);
    for (const id of ["hole-change", "hole-back", "panel-close"]) {
      const target = (await page.getByTestId(id).first().boundingBox())!;
      expect(target.height, id).toBeGreaterThanOrEqual(44);
      expect(target.y + target.height, id).toBeLessThanOrEqual(viewport.height);
    }

    // Changed with a finger, and left with one.
    await page.getByTestId("hole-change").tap();
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveValue("10");
    await page.keyboard.type("20");
    await page.getByTestId("hole-run").tap();
    await expect(page.getByTestId("hole-suns")).toHaveText("10 → 20 massas solares");
    await expect(page.getByTestId("hole-radius")).toHaveText("29,5 → 59 km");
    await settled(page, 59);
    await page.getByTestId("hole-back").tap();
    await expect(panel(page)).toHaveCount(0);
    await expect(core(page)).toBeVisible();
    await page.getByTestId("neural-close").tap();
    await expect(core(page)).toHaveCount(0);
    await expect.poll(async () => (await drawn(page)).presence, { timeout: 10_000 }).toBe(0);
    // The stick and the prompt are the finger's again.
    await expect(page.getByTestId("touch-stick")).toBeVisible();
    await expect(prompt(page)).toHaveAttribute("data-kind", "neural");
    expect(errors).toEqual([]);
  });
});
