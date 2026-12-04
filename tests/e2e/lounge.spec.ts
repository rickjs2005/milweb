import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, walkTo } from "./helpers";

// Numbers from src/game/world/layout/floors.json (the office's `lounge`).
const LIFT = { z: [-6.3, -10.8] };
/** Where one asks for the conversation: beside the guest's armchair. */
const APPROACH = { x: -11.3, z: -3.55 };
/** A point on the way there that keeps clear of the desk. */
const ROUND_THE_DESK = { x: -10.7, z: -6.2 };
const WHATSAPP = /^https:\/\/wa\.me\/\d{10,15}\?text=/;
const QUESTIONS = ["process", "time", "tech", "budget", "payment", "support", "maintenance", "hire"] as const;

const SOFTWARE =
  "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

const panel = (page: Page) => page.getByTestId("lounge-panel");
const prompt = (page: Page) => page.getByTestId("interact-prompt");

/** Nothing of this suite goes out to WhatsApp: it answers from here. */
async function stubNetworks(context: BrowserContext) {
  await context.route(/^https:\/\/([a-z0-9-]+\.)?(wa\.me|whatsapp\.com)\//, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>stub</title>" }),
  );
}

/** Does something that opens a tab, and says where the tab went. The tab is shut again. */
async function opened(page: Page, act: () => Promise<unknown>): Promise<string> {
  const [tab] = await Promise.all([page.context().waitForEvent("page", { timeout: 15_000 }), act()]);
  await tab.waitForLoadState("domcontentloaded").catch(() => {});
  const url = tab.url();
  await tab.close();
  await page.bringToFront();
  return url;
}

/** By the menu to the office, out of the cabin, and across the room to the lounge. */
async function toTheLounge(page: Page, touch = false) {
  const press = (id: string) => (touch ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("menu-toggle");
  await press("go-office");
  await expect(hud(page)).toHaveAttribute("data-place", "office", { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
  expect((await walkTo(page, { x: 10, z: LIFT.z[0] })).reached).toBe(true);
  expect((await walkTo(page, ROUND_THE_DESK, { run: true })).reached).toBe(true);
  expect((await walkTo(page, APPROACH, { tolerance: 0.6 })).reached).toBe(true);
}

test.describe("the lounge of the office", () => {
  test.beforeEach(async ({ page, context }) => {
    await stubNetworks(context);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("a visitor sits down with Rick, asks, reads, goes back, and is let go", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheLounge(page);
    // By the armchairs the key offers the conversation, and nothing else.
    await expect(prompt(page)).toHaveAttribute("data-kind", "lounge");
    await expect(prompt(page)).toContainText("Sentar e conversar");
    const stood = await player(page);

    await page.keyboard.press("KeyE");
    await expect(panel(page)).toBeVisible();
    await expect(panel(page)).toContainText("Uma conversa com o Rick");
    // He has to walk over and sit down first: until he has, the panel says so and asks nothing.
    await expect(page.getByTestId("lounge-coming")).toContainText("Rick");
    await expect(page.getByTestId("lounge-questions")).toHaveCount(0);
    await expect(page.getByTestId("lounge-questions")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("lounge-coming")).toHaveCount(0);

    // The eight questions, in order; the first has the keyboard.
    const asks = page.getByTestId("lounge-questions").locator("ul button");
    await expect(asks).toHaveCount(QUESTIONS.length);
    for (const [index, question] of QUESTIONS.entries()) {
      await expect(asks.nth(index)).toHaveAttribute("data-testid", `lounge-ask-${question}`);
    }
    await expect(asks.first()).toBeFocused();
    await expect(asks.first()).toContainText("Como funciona o desenvolvimento de um projeto?");

    // Asked how long, he answers in the light site's words; and there is a way back.
    await page.getByTestId("lounge-ask-time").click();
    const answer = page.getByTestId("lounge-answer");
    await expect(answer).toHaveAttribute("data-question", "time");
    await expect(answer).toContainText("Quanto tempo demora para criar um site?");
    await expect(page.getByTestId("lounge-answer-text")).toContainText("Depende do escopo");
    await expect(page.getByTestId("lounge-questions")).toHaveCount(0);
    await page.getByTestId("lounge-back").click();
    await expect(page.getByTestId("lounge-questions")).toBeVisible();

    // How a project goes is told step by step.
    await page.getByTestId("lounge-ask-process").click();
    await expect(page.getByTestId("lounge-answer-steps").locator("li")).toHaveCount(4);
    await expect(page.getByTestId("lounge-answer-steps")).toContainText("Descoberta");
    // With the keyboard alone: Enter on the way back, down the list, Enter on a question.
    await page.getByTestId("lounge-back").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("lounge-questions")).toBeVisible();

    // A question nobody has written the answer to is not answered with something made up.
    await page.getByTestId("lounge-ask-maintenance").click();
    await expect(page.getByTestId("lounge-unanswered")).toContainText("depende do seu projeto");
    await expect(page.getByTestId("lounge-answer-text")).toHaveCount(0);

    // The way out of the building is the last thing offered, from the answer and from the list.
    const quote = page.getByTestId("lounge-quote");
    await expect(quote).toHaveAttribute("href", WHATSAPP);
    await expect(quote).toHaveAttribute("target", "_blank");
    await expect(quote).toHaveAttribute("rel", /noopener/);
    await expect(quote).toContainText("Pedir orçamento pelo WhatsApp");
    const chat = await opened(page, () => quote.click());
    expect(chat).toMatch(WHATSAPP);
    expect(decodeURIComponent(chat)).toContain("Vim da sede da MilWeb");
    await page.getByTestId("lounge-back").click();
    await expect(page.getByTestId("lounge-quote")).toHaveAttribute("href", WHATSAPP);

    // All the while the visitor's body has stayed where it stood: only what is drawn sat down.
    const during = await player(page);
    expect(Math.hypot(during.x - stood.x, during.z - stood.z)).toBeLessThan(0.05);

    // Ending the conversation gives the room back: no panel, the same spot, and legs that walk.
    await page.getByTestId("lounge-end").click();
    await expect(panel(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "lounge", { timeout: 10_000 });
    expect((await walkTo(page, { x: -10.7, z: -5.6 }, { tolerance: 0.4 })).reached).toBe(true);
    expect(errors).toEqual([]);
  });

  test("Escape ends it at any moment, even while he is still on his way", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await toTheLounge(page);
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("lounge-coming")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    // Asked again at once, he turns round and comes; and the questions do arrive.
    await expect(prompt(page)).toHaveAttribute("data-kind", "lounge", { timeout: 10_000 });
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("lounge-questions")).toBeVisible({ timeout: 20_000 });
    await page.getByTestId("lounge-ask-hire").click();
    await expect(page.getByTestId("lounge-answer-text")).toContainText("WhatsApp");
    await page.getByTestId("panel-close").click();
    await expect(panel(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("on a phone", () => {
  test("the conversation fits the screen, with targets a finger can hit @responsive", async ({ page, context }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's own layout");
    test.slow();
    await stubNetworks(context);
    const errors = trackErrors(page);
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
    await toTheLounge(page, true);

    await page.getByTestId("interact-prompt").tap();
    await expect(page.getByTestId("lounge-questions")).toBeVisible({ timeout: 20_000 });
    const viewport = page.viewportSize()!;
    const box = (await panel(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    for (const question of QUESTIONS) {
      const ask = (await page.getByTestId(`lounge-ask-${question}`).boundingBox())!;
      expect(ask.height, question).toBeGreaterThanOrEqual(44);
      expect(ask.x + ask.width, question).toBeLessThanOrEqual(viewport.width);
    }
    await page.getByTestId("lounge-ask-payment").tap();
    await expect(page.getByTestId("lounge-answer-text")).toContainText("pagamento");
    const quote = page.getByTestId("lounge-quote");
    await quote.scrollIntoViewIfNeeded();
    expect((await quote.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(quote).toHaveAttribute("href", WHATSAPP);
    await page.getByTestId("lounge-back").tap();
    await page.getByTestId("lounge-end").scrollIntoViewIfNeeded();
    await page.getByTestId("lounge-end").tap();
    await expect(panel(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
