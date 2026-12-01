import { expect, type Page } from "@playwright/test";
import type { ExperiencePhase } from "@/store/experience";

/** Console noise that comes from libraries, not from this project. */
const IGNORED_CONSOLE = [/deprecated parameters for the initialization function/];

/** Collects everything that would show up red in DevTools. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (!IGNORED_CONSOLE.some((pattern) => pattern.test(text))) errors.push(`console: ${text}`);
  });
  return errors;
}

export const experience = (page: Page) => page.locator("main[data-phase]");
export const hud = (page: Page) => page.getByTestId("play-hud");

/**
 * True when this browser draws WebGL on the CPU. The scene then runs at about two frames a
 * second and the game falls behind the clock, so anything timed against it means nothing.
 */
export const rendersInSoftware = async (page: Page) =>
  (await experience(page).getAttribute("data-gpu")) === "software";

export async function waitForPhase(page: Page, phase: ExperiencePhase, timeout = 90_000) {
  await expect(experience(page)).toHaveAttribute("data-phase", phase, { timeout });
}

/** Loads the page and goes through the loading screen to the character selection. */
export async function enterSelection(page: Page, url = "/") {
  await page.goto(url);
  await waitForPhase(page, "ready");
  await page.keyboard.press("Enter");
  await waitForPhase(page, "select");
  await expect(page.getByTestId("loading-screen")).toHaveCount(0, { timeout: 20_000 });
}

/** From the character selection into the game, waiting for the cut to finish. */
export async function startPlaying(page: Page) {
  await page.getByTestId("start-playing").click();
  await waitForPhase(page, "playing", 30_000);
  await expect(hud(page)).toHaveAttribute("data-zone", "plaza");
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  speed: number;
  state: string;
  grounded: boolean;
  zone: string | null;
  doors: string | null;
  /** The stop of the lifts the visitor is at: "ground", or a floor's id. */
  place: string | null;
  /** Yaw of the follow camera: the keys are relative to it. */
  cameraYaw: number;
  /** Which way the body faces: 0 is +z. Standing, it is where the camera looks (its yaw + PI). */
  heading: number;
}

/** What the HUD publishes about the player (updated a few times a second). */
export async function player(page: Page): Promise<PlayerState> {
  return hud(page).evaluate((element) => {
    const data = (element as HTMLElement).dataset;
    const [x, y, z] = (data.position ?? "0,0,0").split(",").map(Number);
    return {
      x: x ?? 0,
      y: y ?? 0,
      z: z ?? 0,
      speed: Number(data.speed ?? 0),
      state: data.state ?? "",
      grounded: data.grounded === "true",
      zone: data.zone ?? null,
      doors: data.doors ?? null,
      place: data.place ?? null,
      cameraYaw: Number((data.camera ?? "0").split(",")[0]),
      heading: Number(data.heading ?? 0),
    };
  });
}

export interface CameraState {
  yaw: number;
  pitch: number;
  /** How far the camera sits from the character, and how far the visitor asked for. */
  distance: number;
  wanted: number;
}

/** The follow camera, as the HUD publishes it. */
export async function camera(page: Page): Promise<CameraState> {
  const raw = (await hud(page).getAttribute("data-camera")) ?? "";
  const [yaw = 0, pitch = 0, distance = 0, wanted = 0] = raw.split(",").map(Number);
  return { yaw, pitch, distance, wanted };
}

/**
 * Drags across the scene with the right button of the mouse, as a visitor looking around
 * without handing the mouse over would. (The left button gives the mouse to the scene: see
 * `holdMouse`.)
 */
export async function dragView(page: Page, dx: number, dy = 0) {
  const viewport = page.viewportSize()!;
  // Start on the side the drag leaves from, so it stays inside the window.
  const x = viewport.width * (dx < 0 ? 0.8 : 0.2);
  const y = viewport.height * 0.5;
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(x + dx, y + dy, { steps: 16 });
  await page.mouse.up({ button: "right" });
}

/** Whose the mouse is, as the interface says it: the scene's ("held") or the visitor's ("free"). */
export const pointerHint = (page: Page) => page.getByTestId("pointer-hint");

/** Where `holdMouse` clicks: clear of the interface, which keeps to the corners and the foot. */
export const holdPoint = (page: Page) => {
  const viewport = page.viewportSize()!;
  return { x: Math.round(viewport.width * 0.5), y: Math.round(viewport.height * 0.45) };
};

/**
 * Clicks the scene, which then takes the mouse: from here on moving it turns the view.
 * @returns false where the browser does not lock the pointer for an automated click
 */
export async function holdMouse(page: Page): Promise<boolean> {
  const { x, y } = holdPoint(page);
  await page.mouse.click(x, y);
  return page
    .waitForFunction(() => document.pointerLockElement !== null, undefined, { timeout: 4_000 })
    .then(() => true)
    .catch(() => false);
}

/** Gives the cursor back, as the visitor's Esc does (the key itself never reaches the page). */
export async function freeMouse(page: Page) {
  await page.evaluate(() => document.exitPointerLock());
  await expect(pointerHint(page)).toHaveAttribute("data-pointer", "free");
}

/**
 * Slides the held mouse by (dx, dy) whole pixels, in small steps as a hand does. The pointer
 * has no position while the scene holds it, only travel, so this says the travel itself — which
 * also lets a test say a travel no window is wide enough for. (A real move of the automation's
 * mouse turns the view just the same: play.spec.ts checks that once.)
 */
export async function slideMouse(page: Page, dx: number, dy = 0, steps = 12) {
  await page.evaluate(
    ({ dx, dy, steps }) => {
      const canvas = document.pointerLockElement;
      if (!canvas) throw new Error("The scene does not hold the mouse.");
      // An event carries whole pixels: the steps share the travel out without losing any.
      const share = (total: number, step: number) =>
        Math.round((total * (step + 1)) / steps) - Math.round((total * step) / steps);
      for (let step = 0; step < steps; step += 1) {
        canvas.dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: true,
            pointerType: "mouse",
            pointerId: 1,
            movementX: share(dx, step),
            movementY: share(dy, step),
          }),
        );
      }
    },
    { dx, dy, steps },
  );
}

type Key = "KeyW" | "KeyA" | "KeyS" | "KeyD";

/**
 * Steers the character to (x, z) with the keyboard, as a visitor would, and returns where it
 * ended up. The keys are relative to the camera, so its yaw is read on every step: with the
 * camera untouched since play began W is -z and D is +x; after a ride in the lift it is behind
 * the character, looking out of the cabin. It gives up when
 * the character is neither getting closer nor going anywhere — which is exactly how a wall
 * shows itself.
 *
 * Moving without getting closer is something else: the character walked past the mark while
 * this loop was held up (on a loaded machine one reading has taken over a second, a couple of
 * metres at a walk). The keys then point back at the target, and the loop carries on.
 *
 * @returns the final state and whether the target was reached
 */
export async function walkTo(
  page: Page,
  target: { x: number; z: number },
  options: { run?: boolean; tolerance?: number; timeout?: number } = {},
): Promise<{ reached: boolean; at: PlayerState; visited: string[] }> {
  const tolerance = options.tolerance ?? 0.5;
  const deadline = Date.now() + (options.timeout ?? 40_000);
  const held = new Set<string>();
  const visited: string[] = [];

  const hold = async (wanted: Set<string>) => {
    for (const key of [...held]) {
      if (!wanted.has(key)) {
        await page.keyboard.up(key);
        held.delete(key);
      }
    }
    for (const key of wanted) {
      if (!held.has(key)) {
        await page.keyboard.down(key);
        held.add(key);
      }
    }
  };

  let at = await player(page);
  let best = Math.hypot(target.x - at.x, target.z - at.z);
  let closerAt = Date.now();
  let movedFrom = { x: at.x, z: at.z };
  let movedAt = Date.now();
  let reached = false;

  try {
    while (Date.now() < deadline) {
      at = await player(page);
      if (at.zone && visited.at(-1) !== at.zone) visited.push(at.zone);
      const dx = target.x - at.x;
      const dz = target.z - at.z;
      const distance = Math.hypot(dx, dz);
      if (distance <= tolerance) {
        reached = true;
        break;
      }
      const now = Date.now();
      if (distance < best - 0.05) {
        best = distance;
        closerAt = now;
      }
      if (Math.hypot(at.x - movedFrom.x, at.z - movedFrom.z) > 0.15) {
        movedFrom = { x: at.x, z: at.z };
        movedAt = now;
      }
      if (now - closerAt > 2_500 && now - movedAt > 2_500) break; // pushing against something

      const wanted = new Set<string>();
      const slack = Math.min(0.25, tolerance * 0.5);
      // With yaw 0 the camera looks along -z; forward and right turn with it.
      const yaw = at.cameraYaw;
      const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
      const aside = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      if (ahead > slack) wanted.add("KeyW" satisfies Key);
      if (ahead < -slack) wanted.add("KeyS" satisfies Key);
      if (aside > slack) wanted.add("KeyD" satisfies Key);
      if (aside < -slack) wanted.add("KeyA" satisfies Key);
      // Close to the mark, walk: a sprint would overshoot between two readings.
      if (options.run && distance > 3) wanted.add("ShiftLeft");
      await hold(wanted);
      await page.waitForTimeout(90);
    }
  } finally {
    await hold(new Set());
  }

  // Let the character come to rest before reporting.
  await expect.poll(async () => (await player(page)).speed, { timeout: 5_000 }).toBeLessThan(0.05);
  at = await player(page);
  if (at.zone && visited.at(-1) !== at.zone) visited.push(at.zone);
  return { reached, at, visited };
}

/** Makes every WebGL context request fail, as on a device without hardware acceleration. */
export async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      if (type.includes("webgl")) return null;
      return (original as (...args: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });
}
