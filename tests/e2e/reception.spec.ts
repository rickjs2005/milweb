import { expect, test, type Page } from "@playwright/test";
import { camera, dragView, enterSelection, hud, player, rendersInSoftware, startPlaying, trackErrors, waitForPhase, walkTo } from "./helpers";

/*
 * The reception (23 Dec 2026, Rick's brief "Recepção 01"): the ways through it that its table of tests asks for. Numbers from
 * src/game/world/layout/hq-layout.json (reception.guide, reception.model, reception.call).
 */
const HER = { x: -3.1, z: -12 };
const MARK = { x: -10.75, z: -11.2 };
const MODEL = { x: -12, z: -9 };
const BEFORE_MODEL = { x: -9.2, z: -9 };
const CALL = { x: 13.1, z: -9 };
const LIFTS = { x: 14.4, z: -8.5 };
const CABINS = [-6.3, -10.8] as const;

const SOFTWARE = "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";
const prompt = (page: Page) => page.getByTestId("interact-prompt");
const panel = (page: Page) => page.getByTestId("reception-panel");
const says = (page: Page) => page.getByTestId("reception-says");

/** What the scene says of her: what she does, where she is, how many times she has waved, whether she is looked at, and how much of the way is lit. */
async function reception(page: Page) {
  const [duty = "", at = "0,0", waves = "0", noticed = "0", gesture = "", way = ""] = ((await hud(page).getAttribute("data-reception")) ?? "").split(":");
  const [x = 0, z = 0] = at.split(",").map(Number);
  return { duty, x, z, waves: Number(waves), noticed: noticed === "1", gesture, way };
}
/** The state of the lobby: the floor decided on, the one looked at, the line being said, silence, the lift that answered, and whether she is with the visitor. */
async function lobby(page: Page) {
  const [destination = "", preview = "", line = "", quiet = "", call = "", escort = ""] = ((await hud(page).getAttribute("data-lobby")) ?? "").split(":");
  return { destination, preview, line, quiet: quiet === "1", call, escort: escort === "1" };
}

/** Turns the view until it looks at a point of the plan (or a yaw), as somebody dragging the scene does. */
async function look(page: Page, at: { x: number; z: number } | number, pitch = 0.12) {
  for (let turn = 0; turn < 18; turn += 1) {
    const [view, feet] = [await camera(page), await player(page)];
    const yaw = typeof at === "number" ? at : Math.atan2(at.x - feet.x, at.z - feet.z) + Math.PI;
    const off = Math.atan2(Math.sin(yaw - view.yaw), Math.cos(yaw - view.yaw));
    if (Math.abs(off) < 0.03 && Math.abs(pitch - view.pitch) < 0.04) return;
    const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));
    await dragView(page, clamp(-off / 0.0046, 800), clamp((pitch - view.pitch) / 0.0046, 200));
    await page.waitForTimeout(260);
  }
}

async function intoTheHall(page: Page) {
  expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
  expect((await walkTo(page, { x: 0, z: -7.4 }, { run: true })).reached).toBe(true);
}

/** Comes to her and begins the conversation, with the key. */
async function talkToHer(page: Page) {
  expect((await walkTo(page, { x: -1.9, z: -9.6 })).reached).toBe(true);
  await look(page, HER);
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
  await page.keyboard.press("KeyE");
  await expect(panel(page)).toBeVisible();
}

test.describe("the reception", () => {
  test.beforeEach(async ({ page }) => {
    await enterSelection(page);
    test.skip(await rendersInSoftware(page), SOFTWARE);
    await startPlaying(page);
  });

  test("lets somebody who looks at the lifts go by in silence, with the camera free of the doors, straight to a floor", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: -0.5, z: -1.7 }, { tolerance: 0.35 })).reached).toBe(true);
    // Eyes on the lifts from before the doors, and in at them, slanting across.
    await look(page, -0.72);
    const heard: string[] = [];
    let nearest = 99;
    const watch = (async () => {
      for (let turn = 0; turn < 40; turn += 1) {
        const spoken = await page.locator('[data-testid="lobby-says"], [data-testid="reception-panel"], [data-kind="reception"]').count();
        if (spoken > 0) heard.push(String(turn));
        nearest = Math.min(nearest, (await camera(page)).distance);
        await page.waitForTimeout(110);
      }
    })();
    expect((await walkTo(page, { x: 1.8, z: -4.6 })).reached).toBe(true);
    await look(page, -1.35);
    expect((await walkTo(page, { x: 8, z: CABINS[0] }, { run: true })).reached).toBe(true);
    await watch;
    expect(heard).toEqual([]);
    expect((await reception(page)).waves).toBe(0);
    // It came nearer through the doorway, never against the visitor, and has its distance back.
    expect(nearest).toBeGreaterThan(1.4);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 6_000 }).toBeGreaterThan(5);

    // Nothing stands between the doors and a floor: into the cabin, the list, and up.
    expect((await walkTo(page, { x: 12.2, z: CABINS[0] }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 15.6, z: CABINS[0] }, { tolerance: 0.35 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "lift");
    await expect(prompt(page)).toContainText("Escolher o andar");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("lift-panel")).toBeVisible();
    await expect(page.getByTestId("lift-stop-projects")).toBeEnabled();
    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
  });

  test("answers a look with one wave a visit, and talks only to somebody who comes to talk", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheHall(page);
    await look(page, HER);
    await expect.poll(async () => (await reception(page)).waves, { timeout: 8_000 }).toBe(1);
    // Away, back; out to the terrace, in again: the same visit.
    await look(page, LIFTS);
    await look(page, HER);
    await look(page, 0, 0.2);
    expect((await walkTo(page, { x: 0, z: 0.6 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 0, z: -7.4 }, { run: true })).reached).toBe(true);
    await look(page, HER);
    await page.waitForTimeout(1_600);
    expect((await reception(page)).waves).toBe(1);
    await expect(page.getByTestId("lobby-says")).toHaveCount(0);
    await expect(panel(page)).toHaveCount(0);

    // The keys of the answers do nothing while nothing is asked.
    await page.keyboard.press("Digit1");
    await page.keyboard.press("Digit3");
    await expect(panel(page)).toHaveCount(0);
    expect((await lobby(page)).quiet).toBe(false);

    await talkToHer(page);
    await expect(page.getByTestId("reception-who")).toContainText("Stephany Bernardi");
    await expect(page.getByTestId("reception-who")).toContainText("Guia virtual");
    await expect(says(page)).toHaveText("Oi! Sou a Stephany. Como você prefere começar?");
    // The press that opened it has answered nothing; the first answer has the focus.
    await expect(page.getByTestId("reception-body")).toHaveAttribute("data-line", "open");
    await expect(page.getByTestId("say-tour")).toBeFocused();
    // The character stands still while it lasts.
    const before = await player(page);
    await page.keyboard.down("KeyS");
    await page.waitForTimeout(500);
    await page.keyboard.up("KeyS");
    const after = await player(page);
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    // Called again, she does not begin again.
    await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
    await page.keyboard.press("KeyE");
    await expect(says(page)).toHaveText("Em que posso ajudar?");
    expect(errors).toEqual([]);
  });

  test("shows the building to whoever asks: walks beside them, waits if they stop, and leaves them free", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheHall(page);
    await talkToHer(page);
    await page.keyboard.press("Digit1");
    await expect(says(page)).toHaveText("Está vendo a miniatura da entrada? Por ali você pode conhecer cada andar.");
    await expect.poll(async () => (await reception(page)).gesture, { timeout: 6_000 }).toMatch(/^indicate/);
    await page.getByTestId("say-walk").click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId("lobby-says")).toContainText("Vamos até a miniatura");
    // She sets off; the visitor stays, and is waited for.
    await expect.poll(async () => (await reception(page)).x, { timeout: 12_000 }).toBeLessThan(-4.2);
    await expect.poll(async () => (await reception(page)).duty, { timeout: 15_000 }).toBe("waiting");
    const waiting = await reception(page);
    expect(waiting.x).toBeGreaterThan(MARK.x + 0.5);
    // They come along: she goes on to her side of the miniature, shows it, and stands out of the way of it.
    expect((await walkTo(page, BEFORE_MODEL, { tolerance: 0.45 })).reached).toBe(true);
    await expect.poll(async () => { const her = await reception(page); return Math.hypot(her.x - MARK.x, her.z - MARK.z); }, { timeout: 20_000 }).toBeLessThan(0.2);
    await look(page, MODEL);
    await expect(prompt(page)).toHaveAttribute("data-kind", "model");
    // They go to the lifts instead: nobody holds them, and she goes back to her post.
    expect((await walkTo(page, { x: 9, z: -8.4 }, { run: true })).reached).toBe(true);
    await expect.poll(async () => { const her = await reception(page); return Math.hypot(her.x - HER.x, her.z - HER.z); }, { timeout: 30_000 }).toBeLessThan(0.2);
    expect((await lobby(page)).escort).toBe(false);
    expect(errors).toEqual([]);
  });

  test("has the same floors at the miniature, without talking to anybody: looking decides nothing, and one choice is lit at a time", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheHall(page);
    expect((await walkTo(page, BEFORE_MODEL, { run: true })).reached).toBe(true);
    await look(page, MODEL);
    await expect(prompt(page)).toContainText("Ver andares");
    await page.keyboard.press("KeyE");
    const model = page.getByTestId("model-panel");
    await expect(model.getByRole("listitem")).toHaveCount(5);
    await expect(page.getByTestId("floor-projects")).toBeFocused();
    // Pointed at: said, and written on the strip as a preview. Nothing is lit, nobody moves.
    const at = await player(page);
    await page.getByTestId("floor-lab").hover();
    await expect(page.getByTestId("floor-about")).toContainText("Prévia · 04 · Laboratório");
    expect(await lobby(page)).toMatchObject({ destination: "", preview: "lab" });
    expect((await reception(page)).way).toBe("");
    // Decided on: the way lights, from the miniature to the lifts.
    await page.getByTestId("floor-projects").click();
    await expect.poll(async () => await lobby(page)).toMatchObject({ destination: "projects", preview: "" });
    await expect(page.getByTestId("model-follow")).toBeFocused();
    await expect.poll(async () => (await reception(page)).way, { timeout: 6_000 }).toBe("1.00");
    // Another looked at, and left: the first is still the one.
    await page.getByTestId("floor-media").hover();
    await expect.poll(async () => (await lobby(page)).preview).toBe("media");
    expect((await lobby(page)).destination).toBe("projects");
    await page.mouse.move(700, 120);
    await expect.poll(async () => (await lobby(page)).preview).toBe("");
    await expect(page.getByTestId("floor-about")).toContainText("Destino · 01 · Projetos");
    // Another decided on: only the last one.
    await page.getByTestId("floor-office").click();
    await expect.poll(async () => (await lobby(page)).destination).toBe("office");
    await expect(page.getByTestId("lobby-directory")).toHaveAttribute("data-destination", "office");
    await expect(model.locator('[aria-current="true"]')).toHaveCount(1);
    await page.getByTestId("model-cancel").click();
    await expect.poll(async () => (await reception(page)).way, { timeout: 4_000 }).toBe("");
    expect((await lobby(page)).destination).toBe("");
    // Nobody has been taken anywhere.
    const now = await player(page);
    expect(Math.hypot(now.x - at.x, now.z - at.z)).toBeLessThan(0.05);
    expect(now.place).toBe("ground");
    await page.keyboard.press("Escape");
    await expect(model).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("leads to the panel between the lifts, says which one answered only once it has, and does not ask twice", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await intoTheHall(page);
    await talkToHer(page);
    await page.keyboard.press("Digit2");
    await expect(says(page)).toHaveText("Qual andar você quer visitar?");
    await page.getByTestId("floor-projects").click();
    await expect(says(page)).toHaveText("A linha no piso leva ao elevador. É só confirmar no painel.");
    await page.getByTestId("say-follow").click();
    // Closing the conversation keeps the destination. Before a call, no lift is said to have come.
    const note = page.getByTestId("lobby-way");
    await expect(note).toHaveAttribute("data-destination", "projects");
    await expect(note).toHaveAttribute("data-cabin", "");
    await expect(note).toContainText("01 · Projetos · Use o painel entre os elevadores");
    await look(page, LIFTS);
    expect((await walkTo(page, CALL, { run: true, tolerance: 0.4 })).reached).toBe(true);
    await look(page, LIFTS);
    await expect(prompt(page)).toHaveAttribute("data-kind", "call");
    await expect(prompt(page)).toContainText("Chamar para 01 · Projetos");
    await expect(note).toHaveAttribute("data-cabin", "");
    await page.keyboard.press("KeyE");
    await expect(note).toHaveAttribute("data-cabin", /^[01]$/);
    const cabin = Number(await note.getAttribute("data-cabin")) as 0 | 1;
    await expect(note).toContainText(cabin === 1 ? "Entre no elevador da esquerda" : "Entre no elevador da direita");
    expect((await player(page)).place).toBe("ground");
    // Into it: the ride, with nothing asked again.
    await walkTo(page, { x: 12.6, z: CABINS[cabin] }, { tolerance: 0.35 });
    await walkTo(page, { x: 15.6, z: CABINS[cabin] }, { tolerance: 0.5, timeout: 9_000 }).catch(() => null);
    await expect(hud(page)).toHaveAttribute("data-place", "projects", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    await expect(note).toHaveCount(0);

    // Back on the ground: the way is out, nothing is said, and she waits to be called.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-ground").click();
    await expect(hud(page)).toHaveAttribute("data-place", "ground", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    expect(await lobby(page)).toMatchObject({ destination: "", preview: "", call: "", escort: false });
    const her = await reception(page);
    expect(her.way).toBe("");
    expect(Math.hypot(her.x - HER.x, her.z - HER.z)).toBeLessThan(0.1);
    await expect(page.getByTestId("lobby-says")).toHaveCount(0);
    // Out of the cabin the menu's ride came down in, and across the hall.
    expect((await walkTo(page, { x: 11.4, z: CABINS[0] })).reached).toBe(true);
    expect((await walkTo(page, { x: 4, z: -9 }, { run: true })).reached).toBe(true);
    await look(page, HER);
    await page.waitForTimeout(1_500);
    expect((await reception(page)).waves).toBeLessThanOrEqual(1);
    await expect(prompt(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("leaves alone whoever asks for it, and is there when they call", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheHall(page);
    await talkToHer(page);
    await page.keyboard.press("Digit3");
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId("lobby-says")).toContainText("Fique à vontade. Se precisar, estou aqui.");
    expect((await lobby(page)).quiet).toBe(true);
    await expect(page.getByTestId("lobby-says")).toHaveCount(0, { timeout: 9_000 });
    // Two steps back, and looking at her: nothing is offered. The miniature still is.
    expect((await walkTo(page, { x: -1.2, z: -9.2 }, { tolerance: 0.35 })).reached).toBe(true);
    await look(page, HER);
    await page.waitForTimeout(1_200);
    await expect(prompt(page)).toHaveCount(0);
    expect((await walkTo(page, BEFORE_MODEL, { run: true })).reached).toBe(true);
    await look(page, MODEL);
    await expect(prompt(page)).toHaveAttribute("data-kind", "model");
    // Called from the menu, looking elsewhere.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("menu-reception").click();
    await expect(says(page)).toHaveText("Em que posso ajudar?");
    expect((await lobby(page)).quiet).toBe(false);
    // What a visitor may be after: each is answered, and none of them opens a channel by itself.
    await page.getByTestId("say-request").click();
    await page.getByTestId("ask-contacts").click();
    await expect(page.getByTestId("reception-whatsapp")).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=/);
    await expect(page.getByTestId("reception-email")).toHaveAttribute("href", /^mailto:/);
    await expect(page.getByTestId("reception-linkedin")).toHaveAttribute("href", /linkedin\.com/);
    await page.getByTestId("say-back").click();
    await page.getByTestId("say-request").click();
    await page.getByTestId("ask-ai").click();
    await expect(says(page)).toContainText("Laboratório");
    await page.getByTestId("say-yes").click();
    expect((await lobby(page)).destination).toBe("lab");
    // What "in a hurry" used to open is still here: Rick's own words on how he works.
    await page.getByTestId("say-change").click();
    await page.getByTestId("say-hurry").click();
    await expect(page.getByTestId("reception-quick")).toContainText("Depende do escopo");
    expect(page.context().pages()).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("keeps the four sentences by the waiting area, one at a time, and nobody walks through her", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheHall(page);
    // She has a body: the visitor goes round it.
    const into = await walkTo(page, HER, { tolerance: 0.2, timeout: 7_000 });
    expect(into.reached).toBe(false);
    expect(Math.hypot(into.at.x - HER.x, into.at.z - HER.z)).toBeGreaterThan(0.4);
    // The working side of the desk is not the visitors'.
    expect((await walkTo(page, { x: 4.4, z: -11 }, { run: true })).reached).toBe(true);
    const behind = await walkTo(page, { x: 0, z: -14.3 }, { timeout: 9_000 });
    expect(behind.reached).toBe(false);
    expect(behind.at.x).toBeGreaterThan(2.9);

    expect((await walkTo(page, { x: -5.6, z: -7 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: -12.2, z: -6.75 }, { tolerance: 0.4 })).reached).toBe(true);
    await look(page, { x: -14, z: -6.75 });
    await expect(prompt(page)).toHaveAttribute("data-kind", "memorial");
    await expect(prompt(page)).toContainText("Ler reflexões");
    await page.keyboard.press("KeyE");
    const read = page.getByTestId("memorial-panel");
    for (const [id, author, year, said] of [
      ["turing", "Alan Turing", "1950", "We can only see a short distance ahead"],
      ["jobs", "Steve Jobs", "1995", "teaches you how to think"],
      ["ng", "Andrew Ng", "2017", "Just as electricity transformed almost everything 100 years ago"],
      ["huang", "Jensen Huang", "2025", "someone who uses AI"],
    ] as const) {
      await expect(read.locator("[data-sentence]")).toHaveAttribute("data-sentence", id);
      await expect(read).toContainText(author);
      await expect(read).toContainText(year);
      await expect(read.locator('[lang="en"]')).toContainText(said);
      await page.keyboard.press("ArrowRight");
    }
    await expect(page.getByTestId("reflection-at")).toHaveText("1 de 4");
    await page.keyboard.press("Escape");
    await expect(read).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test("a floor that will not open is said so, and the way to it goes out", async ({ page }) => {
  test.slow();
  await page.route("**/models/environments/floor-lab*", (route) => route.abort());
  await enterSelection(page);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await startPlaying(page);
  await intoTheHall(page);
  // Straight to the panel between the lifts, and a floor chosen there: one list, one choice, and the lift that answers.
  expect((await walkTo(page, CALL, { run: true, tolerance: 0.4 })).reached).toBe(true);
  await look(page, LIFTS);
  await expect(prompt(page)).toContainText("Chamar o elevador");
  await page.keyboard.press("KeyE");
  await page.getByTestId("lift-stop-lab").click();
  await expect(page.getByTestId("lift-panel")).toHaveCount(0);
  const note = page.getByTestId("lobby-way");
  await expect(note).toHaveAttribute("data-cabin", /^[01]$/);
  const cabin = Number(await note.getAttribute("data-cabin")) as 0 | 1;
  await walkTo(page, { x: 12.6, z: CABINS[cabin] }, { tolerance: 0.35 });
  await walkTo(page, { x: 15.6, z: CABINS[cabin] }, { tolerance: 0.5, timeout: 9_000 }).catch(() => null);
  // The ride ends where it began, with nothing lit and no lift said to be coming.
  await expect(note).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 30_000 });
  await expect(hud(page)).toHaveAttribute("data-place", "ground");
  expect((await reception(page)).way).toBe("");
  expect((await walkTo(page, { x: 9, z: CABINS[cabin] }, { run: true })).reached).toBe(true);
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("menu-reception").click();
  await expect(says(page)).toHaveText("Esse espaço não está disponível agora. Quer ver os andares abertos?");
  await page.getByTestId("say-directory").click();
  await expect(page.getByTestId("lobby-directory").getByRole("listitem")).toHaveCount(5);
});

test("the reception answers a finger: one tap opens, one looks, one decides; and nothing runs off the screen @responsive", async ({ page, isMobile }) => {
  test.slow();
  await enterSelection(page);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await page.getByTestId("visitor-name").fill("Maria Aparecida Souza L");
  await startPlaying(page);
  const errors = trackErrors(page);
  await intoTheHall(page);
  expect((await walkTo(page, { x: -1.9, z: -9.6 })).reached).toBe(true);
  await look(page, HER);
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
  const press = async (id: string) => (isMobile ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("interact-prompt");
  // The second tap of a hurried finger, in the same place: it opens nothing and answers nothing.
  if (isMobile) await page.touchscreen.tap(page.viewportSize()!.width / 2, page.viewportSize()!.height * 0.75);
  await expect(says(page)).toHaveText("Oi, Maria Aparecida Souza L! Sou a Stephany. Como você prefere começar?");
  await expect(page.getByTestId("reception-body")).toHaveAttribute("data-line", "open");
  const { width, height } = page.viewportSize()!;
  const inside = async (id: string, tall = 44) => {
    await page.getByTestId(id).scrollIntoViewIfNeeded();
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.x, id).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, id).toBeLessThanOrEqual(width + 0.5);
    expect(box.y + box.height, id).toBeLessThanOrEqual(height + 0.5);
    expect(box.height, id).toBeGreaterThanOrEqual(tall);
  };
  for (const id of ["say-tour", "say-floor", "say-alone"]) await inside(id);
  expect(await page.getByTestId("reception-panel").evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.waitForTimeout(400);
  await press("say-floor");
  await expect(says(page)).toHaveText("Qual andar você quer visitar?");
  if (isMobile) {
    await press("floor-sketches");
    await expect.poll(async () => await lobby(page)).toMatchObject({ destination: "", preview: "sketches" });
    await inside("floor-confirm");
    await press("floor-confirm");
  } else await press("floor-sketches");
  await expect.poll(async () => (await lobby(page)).destination).toBe("sketches");
  await expect(says(page)).toHaveText("A linha no piso leva ao elevador. É só confirmar no painel.");
  await press("say-follow");
  await expect(page.getByTestId("lobby-way")).toContainText("03 · Sala de rascunho");
  expect(errors).toEqual([]);
});

test("the reception in another language, with less movement: the floors by their names there, and the way lit at once", async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await enterSelection(page, "/en");
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await page.getByTestId("visitor-name").fill("ana");
  await startPlaying(page);
  const errors = trackErrors(page);
  await intoTheHall(page);
  await talkToHer(page);
  // As they wrote it.
  await expect(says(page)).toHaveText("Hi, ana! I'm Stephany. How would you like to start?");
  await page.keyboard.press("Digit2");
  await page.getByTestId("floor-sketches").click();
  await expect(says(page)).toHaveText("The line on the floor leads to the lift. Just confirm on the panel.");
  expect((await reception(page)).way).toBe("1.00");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("lobby-way")).toContainText("03 · Sketch room · Use the panel between the lifts");
  await page.getByTestId("lobby-way-cancel").click();
  await expect(page.getByTestId("lobby-way")).toHaveCount(0);
  expect(errors).toEqual([]);
});

// Kept by the name the visitor gave: the field, the browser that remembers it, and her first words.
test("the receptionist calls the visitor by the name they gave, once, and nobody by a name they did not", async ({ page }) => {
  test.slow();
  await enterSelection(page);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await startPlaying(page);
  const errors = trackErrors(page);
  await page.getByTestId("menu-toggle").click();
  await expect(page.getByTestId("menu-visitor")).toHaveText("Rafa");
  await page.getByTestId("change-character").click();
  await waitForPhase(page, "select", 30_000);
  const field = page.getByTestId("visitor-name");
  await expect(field).toHaveValue("");
  // A name is short, and what is not part of one does not get in.
  await field.fill("A".repeat(40));
  await expect(field).toHaveValue("A".repeat(24));
  await field.fill("<Ana> 🎉 Clara");
  await expect(field).toHaveValue("Ana Clara");
  // Enter in the field walks in, as the button does.
  await field.press("Enter");
  await waitForPhase(page, "playing", 30_000);
  await expect(hud(page)).toHaveAttribute("data-zone", "plaza");
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
  // The keys were the field's while it was being typed in: nobody has moved or muted anything.
  expect((await player(page)).z).toBeCloseTo(30, 1);
  await page.getByTestId("menu-toggle").click();
  await expect(page.getByTestId("menu-visitor")).toHaveText("Ana Clara, como Rafa");
  await page.keyboard.press("Escape");

  await intoTheHall(page);
  await talkToHer(page);
  await expect(says(page)).toHaveText("Oi, Ana Clara! Sou a Stephany. Como você prefere começar?");
  await page.keyboard.press("Escape");
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
  await page.keyboard.press("KeyE");
  await expect(says(page)).toHaveText("Em que posso ajudar?");

  // The name is kept in this browser, and only there: it is in the field on the next visit.
  await page.reload();
  await waitForPhase(page, "ready");
  await page.keyboard.press("Enter");
  await waitForPhase(page, "select");
  await expect(page.getByTestId("visitor-name")).toHaveValue("Ana Clara");
  expect(errors).toEqual([]);
});
