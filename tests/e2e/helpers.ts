import { expect, type Page } from "@playwright/test";
import type { ExperiencePhase } from "@/store/experience";
import HQ from "../../src/game/world/layout/hq-layout.json";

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

/**
 * Whose the mouse is, as the interface says it upstairs: the scene's ("held") or the visitor's ("free"). On the ground
 * floor nothing is written about it (FirstSteps.tsx says one thing at a time there); the HUD publishes it everywhere, as
 * `data-pointer`.
 */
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
  await expect(hud(page)).toHaveAttribute("data-pointer", "free");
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

/* ------------------------------------------------------------------ the ground floor */

const { guide, model: pedestal, call, decor } = HQ.reception;

/**
 * The lobby on the plan: what stands where, and where one stands for it. The measures are the building's own file, which the
 * game and the Blender build read too; how near is near enough is interactables.ts's and lobby/plan.ts's.
 */
export const LOBBY = {
  /** Whoever receives, at her desk; near enough to be spoken to (2.2 m); and where she goes once the miniature is the visitor's. */
  her: guide.post,
  byHer: { x: guide.post.x + 0.6, z: guide.post.z + 1.6 },
  aside: guide.aside,
  model: pedestal.origin,
  byModel: { x: pedestal.stand.x + 0.5, z: pedestal.stand.z },
  /** The table with the notebook on it; and the near end of the slab that keeps the sentences, which one faces to the west. */
  book: { x: decor.reading.book.x, z: decor.reading.book.z },
  byBook: { x: decor.reading.stand.x + 0.35, z: decor.reading.stand.z },
  bySentences: { x: -11.7, z: -6.75 },
  /** The panel between the lifts, and what one looks at from it. */
  byPanel: call.stand,
  lifts: { x: HQ.lifts.wallX, z: call.stand.z + 0.5 },
  /** The middle of each doorway: 0 is on the right of whoever faces the two, 1 on the left. The wall they are in stands at x 14.4. */
  doors: [HQ.lifts.centersZ[0]!, HQ.lifts.centersZ[1]!] as const,
} as const;

export interface LobbyState {
  /** The floor decided on, and the one only looked at. */
  destination: string;
  preview: string;
  /** What whoever receives says, or said last; and whether the visitor would rather be left alone. */
  line: string;
  quiet: boolean;
  /** The lift that was called ("" for none), and whether it is there; and whether she is on her way to the miniature with the visitor. */
  cabin: string;
  ready: boolean;
  escort: boolean;
}

/** What has been decided and called in the lobby, as the HUD publishes it (store/lobby.ts). */
export async function lobby(page: Page): Promise<LobbyState> {
  const [destination = "", preview = "", line = "", quiet = "", cabin = "", escort = "", ready = ""] = ((await hud(page).getAttribute("data-lobby")) ?? "").split(":");
  return { destination, preview, line, quiet: quiet === "1", cabin, escort: escort === "1", ready: ready === "1" };
}

export interface ReceptionState {
  /** What she is doing (lobby/reception.ts, Duty), and where. */
  duty: string;
  x: number;
  z: number;
  /** How many times she has waved, whether she is being looked at, and the gesture her hands are making. */
  waves: number;
  noticed: boolean;
  gesture: string;
  /** How much of the way in the floor is lit, "0.00" to "1.00"; "" with no floor decided on. */
  way: string;
}

/** Whoever receives, as the scene has her (lobby/link.ts). */
export async function reception(page: Page): Promise<ReceptionState> {
  const [duty = "", at = "0,0", waves = "0", noticed = "0", gesture = "", way = ""] = ((await hud(page).getAttribute("data-reception")) ?? "").split(":");
  const [x = 0, z = 0] = at.split(",").map(Number);
  return { duty, x, z, waves: Number(waves), noticed: noticed === "1", gesture, way };
}

/** How far she is from a point of the plan (metres). */
export const herFrom = async (page: Page, at: { x: number; z: number }) => {
  const { x, z } = await reception(page);
  return Math.hypot(x - at.x, z - at.z);
};

/** The miniature: how far open it is (0 to 1), the tray that is out and how far, and the floor its edge is lit for. */
export async function miniature(page: Page) {
  const [open = "0", tray = "", out = "0", destination = ""] = ((await hud(page).getAttribute("data-model")) ?? "").split(":");
  return { open: Number(open), tray, out: Number(out), destination };
}

/** Turns the view until it looks at a point of the plan (or along a yaw), as somebody dragging the scene does. */
export async function lookAt(page: Page, at: { x: number; z: number } | number, pitch = 0.12) {
  const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));
  for (let turn = 0; turn < 18; turn += 1) {
    const [view, feet] = [await camera(page), await player(page)];
    const yaw = typeof at === "number" ? at : Math.atan2(at.x - feet.x, at.z - feet.z) + Math.PI;
    const off = Math.atan2(Math.sin(yaw - view.yaw), Math.cos(yaw - view.yaw));
    if (Math.abs(off) < 0.03 && Math.abs(pitch - view.pitch) < 0.04) return;
    // 0.0046 is what a dragged pixel turns (camera/follow.ts).
    await dragView(page, clamp(-off / 0.0046, 800), clamp((pitch - view.pitch) / 0.0046, 200));
    await page.waitForTimeout(260);
  }
}

/** Puts the mouse where nothing of the interface is: what is under it afterwards is what the test puts there, and nothing else. */
export async function restMouse(page: Page) {
  await page.mouse.move(Math.round(page.viewportSize()!.width * 0.49), 120);
}

/** From the plaza, up the stairs and through the doors as they open, to the middle of the lobby. The view is not turned. */
export async function intoTheHall(page: Page) {
  expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
  expect((await walkTo(page, { x: 0, z: -7.4 }, { run: true })).reached).toBe(true);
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
