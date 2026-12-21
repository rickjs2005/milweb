import { expect, test, type Page } from "@playwright/test";
import { camera, dragView, enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

/**
 * Project Genesis in the Lab (the briefs of 20 Dec 2026, "A descoberta do Genesis" and "Acesso ao
 * Genesis 07"): the arrival out of the lift with the visitor whole; the shut door, asked once at its
 * reader, that opens, lets the visitor through, waits while anybody is by it and shuts behind them;
 * the room, Iara's one line, the sheet — opened, closed and opened again — and what it never does: ask
 * for a camera or a microphone, or call anything that answers.
 */

const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";
const LIFT_WALL = 14.4;
/** From the lifts round the pit's far arm to the door's front. */
const TO_THE_DOOR = [
  { x: 6.0, z: -8.0 },
  { x: 4.0, z: -13.0 },
  { x: 1.3, z: -15.6 },
  { x: -1.2, z: -15.6 },
];
/** Through the door, down the way, round the wall, to the stand. */
const IN = [
  { x: -1.2, z: -18.6 },
  { x: -1.2, z: -21.6 },
  { x: 1.6, z: -21.7 },
  { x: 3.55, z: -21.55 },
];
const prompt = (page: Page) => page.getByTestId("interact-prompt");
const sheet = (page: Page) => page.getByTestId("genesis-panel");
/** The door as the HUD has it: its state, whether anybody is by it, how many times the reader has granted access. */
const door = async (page: Page) => {
  const [state = "", occupied = "0", grants = "0"] = ((await hud(page).getAttribute("data-genesis-door")) ?? "").split(":");
  return { state, occupied: occupied === "1", grants: Number(grants) };
};

/** Turns the view to look along `yaw` (0 along -z, π/2 along -x), dragging as a visitor does. */
async function face(page: Page, yaw: number) {
  for (let turn = 0; turn < 8; turn += 1) {
    const now = (await camera(page)).yaw - yaw;
    const by = Math.atan2(Math.sin(now), Math.cos(now));
    if (Math.abs(by) < 0.08) return;
    await dragView(page, Math.max(-420, Math.min(420, Math.round(by / 0.0046))));
    await page.waitForTimeout(250);
  }
}

async function toTheLab(page: Page) {
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("go-lab").click();
  await expect(hud(page)).toHaveAttribute("data-place", "lab", { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
}

/** To the shut door, looking at it: its one prompt is there. */
async function toTheDoor(page: Page) {
  for (const step of TO_THE_DOOR) expect((await walkTo(page, step, { run: true, tolerance: 0.4 })).reached, `${step.x}, ${step.z}`).toBe(true);
  await face(page, 0);
  await expect(prompt(page)).toHaveAttribute("data-kind", "genesisDoor");
}

async function inToTheStand(page: Page, touch = false) {
  await toTheDoor(page);
  await expect(prompt(page)).toContainText("Entrar no Genesis");
  if (touch) await prompt(page).tap();
  else await page.keyboard.press("KeyE");
  await expect.poll(async () => (await door(page)).state, { timeout: 5_000 }).toBe("open");
  for (const step of IN) expect((await walkTo(page, step, { tolerance: 0.35 })).reached, `${step.x}, ${step.z}`).toBe(true);
  await expect(prompt(page)).toHaveAttribute("data-kind", "genesis");
}

test.describe("Project Genesis", () => {
  test.beforeEach(async ({ page, context }) => {
    // Nothing of it asks for a camera or a microphone: the page would say so here.
    await context.addInitScript(() => {
      (window as unknown as { __asked: string[] }).__asked = [];
      const media = navigator.mediaDevices;
      if (media?.getUserMedia) {
        media.getUserMedia = () => {
          (window as unknown as { __asked: string[] }).__asked.push("getUserMedia");
          return Promise.reject(new Error("not here"));
        };
      }
    });
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("the doors open on the visitor out on the hall's floor, whole and opaque, the camera behind them in the hall", async ({ page }) => {
    const errors = trackErrors(page);
    await toTheLab(page);
    const at = await player(page);
    expect(at.x).toBeLessThan(LIFT_WALL - 4);
    // The camera has the room it asks for: far enough that the character is drawn whole (not thinned out).
    await expect.poll(async () => (await camera(page)).distance, { timeout: 5_000 }).toBeGreaterThan(4.5);
    expect(errors).toEqual([]);
  });

  test("the door: asked once, it grants once, opens, waits while anybody is by it, shuts behind, opens again for whoever comes while it shuts, and lets out without asking", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheLab(page);
    await toTheDoor(page);
    expect(await door(page)).toMatchObject({ state: "closed" });
    // Standing at it from the hall is not asking: it stays shut, and stops the visitor.
    const before = (await door(page)).grants;
    expect((await walkTo(page, { x: -1.2, z: -17.6 }, { tolerance: 0.3, timeout: 4_000 })).reached).toBe(false);
    expect((await player(page)).z).toBeGreaterThan(-17.15);
    expect((await door(page)).state).toBe("closed");
    expect((await walkTo(page, { x: -1.2, z: -15.6 }, { tolerance: 0.4 })).reached).toBe(true);
    await face(page, 0);
    // Asked twice in a row: the reader grants once.
    await page.keyboard.press("KeyE");
    await page.keyboard.press("KeyE");
    await expect.poll(async () => (await door(page)).state, { timeout: 5_000 }).toBe("open");
    expect((await door(page)).grants).toBe(before + 1);
    // On the sill a while: it stays open, and says somebody is by it.
    expect((await walkTo(page, { x: -1.2, z: -17.3 }, { tolerance: 0.25 })).reached).toBe(true);
    await page.waitForTimeout(3_500);
    expect(await door(page)).toMatchObject({ state: "open", occupied: true });
    // In, down the way and turned to the room: two seconds after the last one through, it shuts behind.
    // Not while the camera, behind them in the hall, still sees them through it; and Iara comes along to
    // show the room, from the far side of the hall — it waits for her too.
    expect((await walkTo(page, { x: -1.2, z: -21.6 }, { tolerance: 0.35 })).reached).toBe(true);
    await page.waitForTimeout(3_000);
    expect((await door(page)).state).toBe("open");
    await face(page, -Math.PI / 2);
    await expect.poll(async () => (await door(page)).state, { timeout: 40_000 }).toBe("closed");
    // Coming back to it from inside: it opens without asking, and the reader is not asked.
    await face(page, Math.PI);
    expect((await walkTo(page, { x: -1.2, z: -18.6 }, { tolerance: 0.35 })).reached).toBe(true);
    await expect.poll(async () => (await door(page)).state, { timeout: 5_000 }).toBe("open");
    expect((await door(page)).grants).toBe(before + 1);
    // Out into the hall, then back to the sill as it shuts: it opens again from where it was.
    expect((await walkTo(page, { x: -1.2, z: -15.4 }, { tolerance: 0.35 })).reached).toBe(true);
    expect((await walkTo(page, { x: 0.9, z: -15.6 }, { tolerance: 0.4 })).reached).toBe(true);
    // (Iara, done showing the room, may still be on her way out through it: it waits for her first.)
    await expect.poll(async () => (await door(page)).state, { timeout: 40_000, intervals: [50] }).toBe("closing");
    expect((await walkTo(page, { x: -1.2, z: -17.0 }, { run: true, tolerance: 0.35 })).reached).toBe(true);
    await expect.poll(async () => (await door(page)).state, { timeout: 4_000 }).toMatch(/opening|open/);
    // Five times in and out: nobody stuck, the reader never twice for one asking.
    for (let time = 0; time < 5; time += 1) {
      expect((await walkTo(page, { x: -1.2, z: -19.2 }, { tolerance: 0.4, timeout: 15_000 })).reached, `in ${time}`).toBe(true);
      expect((await walkTo(page, { x: -1.2, z: -15.6 }, { tolerance: 0.4, timeout: 15_000 })).reached, `out ${time}`).toBe(true);
    }
    expect((await door(page)).grants).toBe(before + 1);
    expect(errors).toEqual([]);
  });

  test("through its door, round its wall, Iara's one line, and its sheet: planned, nothing working, back to the room", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    const calls: string[] = [];
    page.on("request", (request) => {
      if (/anthropic|openai|\/api\/(chat|ai|claude)/i.test(request.url())) calls.push(request.url());
    });
    await toTheLab(page);
    await inToTheStand(page);
    await expect(prompt(page)).toContainText("Conhecer o conceito");
    // Iara comes along, points at the chamber and says what Genesis is — once.
    await expect(page.getByTestId("genesis-says")).toContainText("E se o Claude pudesse habitar um corpo virtual? É essa a ideia do Genesis.", { timeout: 60_000 });
    await page.keyboard.press("KeyE");
    await expect(sheet(page)).toBeVisible({ timeout: 10_000 });
    await expect(sheet(page)).toContainText("Em planejamento");
    await expect(sheet(page)).toContainText("Project Genesis");
    await expect(page.getByTestId("genesis-question")).toHaveText("E se o Claude pudesse habitar um corpo virtual?");
    await expect(page.getByTestId("genesis-body")).toContainText("Ainda não há um protótipo funcional.");
    await expect(page.getByTestId("genesis-themes")).toHaveText("Percepção visual, memória e autonomia.");
    // Nothing on it to pick or run: its only buttons go back.
    await expect(page.getByTestId("genesis-close")).toHaveText("Voltar à sala");
    // The camera steps back to the chamber; the character steps out of the picture.
    await expect.poll(async () => (await camera(page)).distance, { timeout: 10_000 }).toBeGreaterThan(4);
    const before = await player(page);
    await page.getByTestId("genesis-close").click();
    await expect(sheet(page)).toHaveCount(0);
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.15);
    await expect(prompt(page)).toHaveAttribute("data-kind", "genesis");
    // Ten times more: by the key and Escape, one of them shut before the camera got there.
    for (let time = 0; time < 10; time += 1) {
      await page.keyboard.press("KeyE");
      await expect(sheet(page)).toBeVisible({ timeout: 10_000 });
      if (time !== 3) await page.waitForTimeout(400);
      await page.keyboard.press("Escape");
      await expect(sheet(page)).toHaveCount(0);
    }
    // And by a click on the scene beside it.
    await page.keyboard.press("KeyE");
    await expect(sheet(page)).toBeVisible({ timeout: 10_000 });
    await page.mouse.click(80, 400);
    await expect(sheet(page)).toHaveCount(0);
    // Out of the floor and back: it is all still there, and Iara does not say her line again this visit.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-media").click();
    await expect(hud(page)).toHaveAttribute("data-place", "media", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    await toTheLab(page);
    await inToTheStand(page);
    await page.waitForTimeout(4_000);
    await expect(page.getByTestId("genesis-says")).toHaveCount(0);
    await page.keyboard.press("KeyE");
    await expect(sheet(page)).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __asked: string[] }).__asked)).toEqual([]);
    expect(calls).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe("Project Genesis on a phone", () => {
  test("its door is opened with a tap; its sheet is the foot of the screen, the figure's head over it, and folds to its head @responsive", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheLab(page);
    await inToTheStand(page, true);
    await expect(prompt(page)).toContainText("Conhecer o conceito");
    const target = (await prompt(page).boundingBox())!;
    expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
    await prompt(page).tap();
    await expect(sheet(page)).toBeVisible({ timeout: 10_000 });
    const viewport = page.viewportSize()!;
    const open = (await sheet(page).boundingBox())!;
    expect(open.y).toBeGreaterThanOrEqual(viewport.height * 0.4);
    expect(open.x).toBeGreaterThanOrEqual(0);
    expect(open.x + open.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(open.y + open.height).toBeLessThanOrEqual(viewport.height + 1);
    for (const id of ["genesis-fold", "panel-close"]) {
      const box = (await page.getByTestId(id).first().boundingBox())!;
      expect(box.height, id).toBeGreaterThanOrEqual(44);
    }
    await page.getByTestId("genesis-fold").tap();
    await expect(page.getByTestId("genesis-sheet")).toHaveAttribute("data-folded", "true");
    await expect(page.getByTestId("genesis-body")).toHaveCount(0);
    const folded = (await sheet(page).boundingBox())!;
    expect(folded.y).toBeGreaterThan(open.y + 80);
    await page.getByTestId("genesis-fold").tap();
    await expect(page.getByTestId("genesis-body")).toBeVisible();
    await page.getByTestId("panel-close").first().tap();
    await expect(sheet(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
