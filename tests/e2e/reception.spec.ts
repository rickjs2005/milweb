import { expect, test, type Page } from "@playwright/test";
import { SPAWN } from "@/game/camera/shots";
import {
  camera,
  enterSelection,
  herFrom,
  hud,
  intoTheHall,
  lobby,
  LOBBY,
  lookAt,
  miniature,
  player,
  pointerHint,
  reception,
  rendersInSoftware,
  restMouse,
  startPlaying,
  trackErrors,
  waitForPhase,
  walkTo,
} from "./helpers";

/*
 * The reception (23 Dec 2026, Rick's brief "Recepção 01"; 24 Dec 2026, "Fachada e térreo" and "Stephany Bernardi"): the ways
 * through it, each as a visit goes. What can be asked of her one thing after another, held down, given up or done ten times
 * is ground.spec.ts's. Where things stand is helpers.ts's, LOBBY.
 */
const SOFTWARE = "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";
const prompt = (page: Page) => page.getByTestId("interact-prompt");
const panel = (page: Page) => page.getByTestId("reception-panel");
const says = (page: Page) => page.getByTestId("reception-says");
const lift = (page: Page) => page.getByTestId("lift-says");

/** Comes to her and begins the conversation, with the key. */
async function talkToHer(page: Page) {
  expect((await walkTo(page, LOBBY.byHer, { tolerance: 0.35 })).reached).toBe(true);
  await lookAt(page, LOBBY.her);
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
  await page.keyboard.press("KeyE");
  await expect(panel(page)).toBeVisible();
}

/** Into a cabin whose door is open: to before it, and in. A ride may begin under the last step, so where it ends is for whoever asked. */
async function stepInto(page: Page, cabin: 0 | 1) {
  await walkTo(page, { x: 12.6, z: LOBBY.doors[cabin] }, { tolerance: 0.35 });
  await walkTo(page, { x: 15.6, z: LOBBY.doors[cabin] }, { tolerance: 0.5, timeout: 9_000 }).catch(() => null);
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
    await lookAt(page, -0.72);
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
    await lookAt(page, -1.35);
    const theirs = (await camera(page)).yaw;
    expect((await walkTo(page, { x: 8, z: LOBBY.doors[0] }, { run: true })).reached).toBe(true);
    await watch;
    expect(heard).toEqual([]);
    expect((await reception(page)).waves).toBe(0);
    // It came nearer through the doorway, never against the visitor, and has its distance back; and nobody turned it for them.
    expect(nearest).toBeGreaterThan(1.4);
    await expect.poll(async () => (await camera(page)).distance, { timeout: 6_000 }).toBeGreaterThan(5);
    expect((await camera(page)).yaw).toBeCloseTo(theirs, 2);

    // Nothing stands between the doors and a floor. Walked right up to, a lift needs no call: it opens, and says it is the one.
    expect((await walkTo(page, { x: 13.3, z: LOBBY.doors[0] }, { run: true, tolerance: 0.4 })).reached).toBe(true);
    await expect(lift(page)).toHaveText("Entre pela direita");
    await expect(lift(page)).toHaveAttribute("data-ready", "true");
    expect((await walkTo(page, { x: 15.6, z: LOBBY.doors[0] }, { tolerance: 0.35 })).reached).toBe(true);
    await expect(prompt(page)).toHaveAttribute("data-kind", "lift");
    await expect(prompt(page)).toContainText("Escolher andar");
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
    await lookAt(page, LOBBY.her);
    await expect.poll(async () => (await reception(page)).waves, { timeout: 8_000 }).toBe(1);
    // Away, back; out to the terrace, in again: the same visit.
    await lookAt(page, LOBBY.lifts);
    await lookAt(page, LOBBY.her);
    await lookAt(page, 0, 0.2);
    expect((await walkTo(page, { x: 0, z: 0.6 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, { x: 0, z: -7.4 }, { run: true })).reached).toBe(true);
    await lookAt(page, LOBBY.her);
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
    await expect(page.getByTestId("reception-who")).toHaveText("Stephany Bernardi · Guia virtual");
    await expect(says(page)).toHaveText("Oi! Sou a Stephany, guia da MilWeb. Por onde você quer começar?");
    // Three ways, and the rest of them in words under these; nothing of how one walks or looks is left over them.
    await expect(page.getByTestId("reception-answers").getByRole("button")).toHaveText([/Ver projetos$/, /Conhecer a sede$/, /Falar com o Rick$/]);
    for (const [id, words] of [["say-more", "Mais opções"], ["say-floor", "Escolher andar"], ["say-alone", "Explorar por conta própria"]] as const) await expect(page.getByTestId(id)).toHaveText(words);
    await expect(page.getByTestId("first-steps")).toHaveCount(0);
    await expect(pointerHint(page)).toHaveCount(0);
    // The press that opened it has answered nothing; the first answer has the focus.
    await expect(page.getByTestId("reception-body")).toHaveAttribute("data-line", "open");
    await expect(page.getByTestId("say-works")).toBeFocused();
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
    await expect(prompt(page)).toContainText("Falar com Stephany");
    await page.keyboard.press("KeyE");
    await expect(says(page)).toHaveText("Quer escolher um andar ou falar com o Rick?");
    expect(errors).toEqual([]);
  });

  test("shows the building to whoever asks: goes with them, waits if they stop, and leaves them to it", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheHall(page);
    await talkToHer(page);
    await page.keyboard.press("Digit2");
    await expect(says(page)).toHaveText("Viu a miniatura ali do lado? Dá para abrir o prédio e espiar cada andar.");
    await expect.poll(async () => (await reception(page)).gesture, { timeout: 6_000 }).toMatch(/^indicate/);
    await page.getByTestId("say-walk").click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId("lobby-says")).toContainText("Vamos por aqui.");
    await expect(page.getByTestId("lobby-together")).toContainText("Stephany vai com você");
    // She gives them a moment to set off, and then goes ahead; the visitor stays, and is waited for a few steps on.
    await expect.poll(async () => (await reception(page)).x, { timeout: 12_000 }).toBeLessThan(-3.6);
    await expect.poll(async () => (await reception(page)).duty, { timeout: 15_000 }).toBe("waiting");
    expect((await reception(page)).x).toBeGreaterThan(-10);
    // They come along. What there is to say of the miniature is said there, once.
    const [walked] = await Promise.all([
      walkTo(page, LOBBY.byModel, { tolerance: 0.45 }),
      expect(page.getByTestId("lobby-says")).toContainText("Reconheceu a entrada? Aqui dá para abrir o prédio por dentro.", { timeout: 30_000 }),
    ]);
    expect(walked.reached).toBe(true);
    // They are there: nobody is walking with anybody any longer, and nothing says so.
    await expect(page.getByTestId("lobby-together")).toHaveCount(0);
    // It is theirs: the key is the miniature's, and she goes out of the picture of it.
    await lookAt(page, LOBBY.model);
    await expect(prompt(page)).toHaveAttribute("data-kind", "model");
    await expect.poll(() => herFrom(page, LOBBY.aside), { timeout: 20_000 }).toBeLessThan(0.3);
    await expect.poll(async () => (await reception(page)).duty, { timeout: 5_000 }).toBe("handing");
    // They go to the lifts instead: nobody holds them, and she walks back to her post.
    expect((await walkTo(page, { x: 9, z: -8.4 }, { run: true })).reached).toBe(true);
    await expect.poll(() => herFrom(page, LOBBY.her), { timeout: 30_000 }).toBeLessThan(0.2);
    expect((await lobby(page)).escort).toBe(false);
    await expect(page.getByTestId("lobby-together")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("has the same floors at the miniature, without talking to anybody: looking decides nothing, and one floor is decided on at a time", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheHall(page);
    expect((await walkTo(page, LOBBY.byModel, { run: true })).reached).toBe(true);
    await lookAt(page, LOBBY.model);
    await expect(prompt(page)).toContainText("Explorar maquete");
    const at = await player(page);
    await page.keyboard.press("KeyE");
    const model = page.getByTestId("model-panel");
    const list = page.getByTestId("lobby-directory");
    await expect(model.getByRole("radio")).toHaveCount(5);
    await expect(page.getByTestId("floor-projects")).toBeFocused();
    await expect.poll(async () => (await miniature(page)).open).toBe(1);
    // Pointed at: said, and its tray comes out of the building. Nothing is lit in the floor, nobody moves.
    await page.getByTestId("floor-lab").hover();
    await expect(list).toHaveAttribute("data-preview", "lab");
    await expect(page.getByTestId("floor-preview")).toHaveText("Prévia");
    await expect(page.getByTestId("floor-lab")).toContainText("Descubra experimentos de tecnologia e inteligência artificial.");
    await expect.poll(async () => await miniature(page)).toMatchObject({ tray: "lab", out: 1, destination: "" });
    expect(await lobby(page)).toMatchObject({ destination: "", preview: "lab" });
    expect((await reception(page)).way).toBe("");
    // Decided on, with a button of its own: the list goes, there is nothing more to confirm, and the way lights to the lifts.
    await page.getByTestId("floor-projects").hover();
    await page.getByTestId("floor-trace").click();
    await expect(model).toHaveCount(0);
    expect(await lobby(page)).toMatchObject({ destination: "projects", preview: "" });
    await expect.poll(async () => (await reception(page)).way, { timeout: 6_000 }).toBe("1.00");

    // Opened again, the destination is written on its row; another one looked at and left, it is still the one.
    await expect(prompt(page)).toHaveAttribute("data-kind", "model");
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("floor-projects").getByTestId("floor-destination")).toHaveText("Destino");
    await page.getByTestId("floor-media").hover();
    await expect.poll(async () => await lobby(page)).toMatchObject({ destination: "projects", preview: "media" });
    await restMouse(page);
    await expect.poll(async () => (await lobby(page)).preview).not.toBe("media");
    expect((await lobby(page)).destination).toBe("projects");
    // Another decided on: only the last one.
    await page.getByTestId("floor-office").click();
    await page.getByTestId("floor-trace").click();
    await expect(model).toHaveCount(0);
    await expect.poll(async () => (await lobby(page)).destination).toBe("office");
    await expect(page.getByTestId("lobby-way")).toHaveText(/^Destino: 05 · Escritório/);
    await expect(prompt(page)).toHaveAttribute("data-kind", "model");
    await page.keyboard.press("KeyE");
    await expect(list).toHaveAttribute("data-destination", "office");
    await expect(model.locator('[data-chosen="true"]')).toHaveCount(1);
    await page.getByTestId("model-cancel").click();
    await expect.poll(async () => (await reception(page)).way, { timeout: 4_000 }).toBe("");
    expect((await lobby(page)).destination).toBe("");
    // Nobody has been taken anywhere, and the building closes.
    const now = await player(page);
    expect(Math.hypot(now.x - at.x, now.z - at.z)).toBeLessThan(0.05);
    expect(now.place).toBe("ground");
    await page.keyboard.press("Escape");
    await expect(model).toHaveCount(0);
    await expect.poll(async () => (await miniature(page)).open).toBe(0);
    expect(errors).toEqual([]);
  });

  test("leads to the panel between the lifts, says which one to wait for and then which to step into, and does not ask twice", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await intoTheHall(page);
    await talkToHer(page);
    await page.keyboard.press("Digit1");
    await expect(says(page)).toHaveText("No primeiro andar estão os sites e sistemas que o Rick desenvolveu.");
    await page.getByTestId("say-trace").click();
    // The way asked for is the answer: the conversation goes with it, and the destination stays. Before a call, no lift is said to be coming.
    await expect(panel(page)).toHaveCount(0);
    const note = page.getByTestId("lobby-way");
    await expect(note).toHaveText(/^Destino: 01 · Projetos/);
    await expect(note).toHaveAttribute("data-cabin", "");
    await expect(page.getByTestId("lobby-says")).toContainText("É só seguir a linha até o painel dos elevadores.");
    await lookAt(page, LOBBY.lifts);
    expect((await walkTo(page, LOBBY.byPanel, { run: true, tolerance: 0.4 })).reached).toBe(true);
    await lookAt(page, LOBBY.lifts);
    await expect(prompt(page)).toHaveAttribute("data-kind", "call");
    await expect(prompt(page)).toContainText("Chamar para 01 · Projetos");
    await expect(page.getByTestId("lift-other")).toContainText("Trocar destino");
    await expect(lift(page)).toHaveCount(0);
    await page.keyboard.press("KeyE");
    await expect(lift(page)).toHaveText(/^Aguarde o elevador da (esquerda|direita)$/);
    const cabin = Number(await lift(page).getAttribute("data-cabin")) as 0 | 1;
    await expect(lift(page)).toHaveText(cabin === 1 ? "Entre pela esquerda" : "Entre pela direita");
    await expect(note).toHaveAttribute("data-cabin", String(cabin));
    expect((await player(page)).place).toBe("ground");
    // Into it: the ride, with nothing asked again.
    await stepInto(page, cabin);
    await expect(hud(page)).toHaveAttribute("data-place", "projects", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    await expect(note).toHaveCount(0);

    // Back on the ground: the way is out, nothing is said, and she waits to be called.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("go-ground").click();
    await expect(hud(page)).toHaveAttribute("data-place", "ground", { timeout: 60_000 });
    await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
    expect(await lobby(page)).toMatchObject({ destination: "", preview: "", cabin: "", escort: false });
    expect((await reception(page)).way).toBe("");
    expect(await herFrom(page, LOBBY.her)).toBeLessThan(0.1);
    await expect(page.getByTestId("lobby-says")).toHaveCount(0);
    // Out of the cabin the menu's ride came down in, and across the hall.
    expect((await walkTo(page, { x: 11.4, z: LOBBY.doors[0] })).reached).toBe(true);
    expect((await walkTo(page, { x: 4, z: -9 }, { run: true })).reached).toBe(true);
    await lookAt(page, LOBBY.her);
    await page.waitForTimeout(1_500);
    expect((await reception(page)).waves).toBeLessThanOrEqual(1);
    await expect(prompt(page)).toHaveCount(0);
    // Called, she knows where they have been.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("menu-reception").click();
    await expect(says(page)).toHaveText("Quer conhecer outro andar?");
    expect(errors).toEqual([]);
  });

  test("leaves alone whoever asks for it, and is there when they call", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheHall(page);
    await talkToHer(page);
    await page.getByTestId("say-alone").click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId("lobby-says")).toContainText("Fique à vontade. Se precisar, estou no balcão.");
    expect((await lobby(page)).quiet).toBe(true);
    await expect(page.getByTestId("lobby-says")).toHaveCount(0, { timeout: 9_000 });
    // As near as she would have been offered from before, and looking at her: nothing is. The miniature still is.
    expect((await walkTo(page, { x: -2.1, z: -10.1 }, { tolerance: 0.3 })).reached).toBe(true);
    await lookAt(page, LOBBY.her);
    await page.waitForTimeout(1_200);
    await expect(prompt(page)).toHaveCount(0);
    expect((await walkTo(page, LOBBY.byModel, { run: true })).reached).toBe(true);
    await lookAt(page, LOBBY.model);
    await expect(prompt(page)).toHaveAttribute("data-kind", "model");
    // Called from the menu, looking elsewhere: she asks what is wanted, and has not taken back that they would rather go alone.
    await page.getByTestId("menu-toggle").click();
    await page.getByTestId("menu-reception").click();
    await expect(says(page)).toHaveText("O que você quer encontrar?");
    expect((await lobby(page)).quiet).toBe(true);
    // Rick's channels are one answer away, each a link for whoever wants it: none of them opens by itself.
    await page.getByTestId("say-contact").click();
    await expect(page.getByTestId("reception-whatsapp")).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=/);
    await expect(page.getByTestId("reception-email")).toHaveAttribute("href", /^mailto:/);
    await expect(page.getByTestId("reception-linkedin")).toHaveAttribute("href", /linkedin\.com/);
    await page.getByTestId("say-back").click();
    await expect(says(page)).toHaveText("O que você quer encontrar?");
    await page.getByTestId("say-more").click();
    await page.getByTestId("ask-ai").click();
    await expect(says(page)).toHaveText("Os experimentos de inteligência artificial ficam no Laboratório, no quarto andar.");
    await page.getByTestId("say-trace").click();
    await expect(panel(page)).toHaveCount(0);
    expect((await lobby(page)).destination).toBe("lab");
    expect(page.context().pages()).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("keeps the four sentences by the waiting area, one at a time, and nobody walks through her", async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await intoTheHall(page);
    // She has a body: the visitor goes round it.
    const into = await walkTo(page, LOBBY.her, { tolerance: 0.2, timeout: 7_000 });
    expect(into.reached).toBe(false);
    expect(Math.hypot(into.at.x - LOBBY.her.x, into.at.z - LOBBY.her.z)).toBeGreaterThan(0.4);
    // The working side of the desk is not the visitors'.
    expect((await walkTo(page, { x: 4.4, z: -11 }, { run: true })).reached).toBe(true);
    const behind = await walkTo(page, { x: 0, z: -14.3 }, { timeout: 9_000 });
    expect(behind.reached).toBe(false);
    expect(behind.at.x).toBeGreaterThan(2.9);

    // Between the miniature and the reading table, before the end of the slab: its sentences, and neither of the other two.
    expect((await walkTo(page, { x: -5.6, z: -7 }, { run: true })).reached).toBe(true);
    expect((await walkTo(page, LOBBY.bySentences, { tolerance: 0.4 })).reached).toBe(true);
    await lookAt(page, { x: -14, z: LOBBY.bySentences.z });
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
  // Straight to the panel between the lifts. With no floor in mind it calls one; to choose a floor there is the second thing to do at it, and calls one as well.
  expect((await walkTo(page, LOBBY.byPanel, { run: true, tolerance: 0.4 })).reached).toBe(true);
  await lookAt(page, LOBBY.lifts);
  await expect(prompt(page)).toContainText("Chamar elevador");
  await expect(page.getByTestId("lift-other")).toContainText("Escolher andar");
  await page.keyboard.press("Digit2");
  await page.getByTestId("lift-stop-lab").click();
  await expect(page.getByTestId("lift-panel")).toHaveCount(0);
  await expect(page.getByTestId("lobby-way")).toHaveAttribute("data-destination", "lab");
  await expect(lift(page)).toHaveAttribute("data-ready", "true");
  const cabin = Number(await lift(page).getAttribute("data-cabin")) as 0 | 1;
  await stepInto(page, cabin);
  // The ride ends where it began, with the reason on the screen, nothing lit and no lift said to be coming.
  await expect(page.getByTestId("travel-failed")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 30_000 });
  await expect(hud(page)).toHaveAttribute("data-place", "ground");
  await expect(page.getByTestId("lobby-way")).toHaveCount(0);
  expect((await reception(page)).way).toBe("");
  expect((await walkTo(page, { x: 9, z: LOBBY.doors[cabin] }, { run: true })).reached).toBe(true);
  await expect(lift(page)).toHaveCount(0);
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("menu-reception").click();
  await expect(says(page)).toHaveText("Esse andar não abriu agora. Quer escolher outro?");
  await page.getByTestId("say-floor").click();
  await expect(page.getByTestId("lobby-directory").getByRole("radio")).toHaveCount(5);
});

test("the reception answers a finger: one tap opens, one looks, one decides; and nothing runs off the screen @responsive", async ({ page, isMobile }) => {
  test.slow();
  await enterSelection(page);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await page.getByTestId("visitor-name").fill("Maria Aparecida Souza L");
  await startPlaying(page);
  const errors = trackErrors(page);
  await intoTheHall(page);
  expect((await walkTo(page, LOBBY.byHer, { tolerance: 0.35 })).reached).toBe(true);
  await lookAt(page, LOBBY.her);
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
  const press = async (id: string) => (isMobile ? page.getByTestId(id).tap() : page.getByTestId(id).click());
  await press("interact-prompt");
  // The second tap of a hurried finger, in the same place: it opens nothing and answers nothing.
  if (isMobile) await page.touchscreen.tap(page.viewportSize()!.width / 2, page.viewportSize()!.height * 0.75);
  await expect(says(page)).toHaveText("Oi, Maria Aparecida Souza L! Eu sou a Stephany. Quer ver o que o Rick faz ou dar uma volta pela sede?");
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
  for (const id of ["say-works", "say-tour", "say-contact", "say-more", "say-floor", "say-alone"]) await inside(id);
  expect(await panel(page).evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.waitForTimeout(400);
  await press("say-floor");
  await expect(says(page)).toHaveText("Qual andar você quer conhecer?");
  // One tap on a row looks at it. Deciding is another button: in the row on a wide screen, at the foot of the list under a thumb.
  await press("floor-sketches");
  await expect.poll(async () => await lobby(page)).toMatchObject({ destination: "", preview: "sketches" });
  const decide = isMobile ? "floor-trace-foot" : "floor-trace";
  await inside(decide);
  await press(decide);
  await expect(panel(page)).toHaveCount(0);
  await expect.poll(async () => (await lobby(page)).destination).toBe("sketches");
  await expect(page.getByTestId("lobby-way")).toHaveText(/^Destino: 03 · Sala de rascunho/);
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
  await expect(says(page)).toHaveText("Hi, ana! I'm Stephany. Would you like to see what Rick does, or take a look around?");
  await page.keyboard.press("Digit1");
  await expect(says(page)).toHaveText("Floor 1 has the websites and systems Rick has built.");
  await page.getByTestId("say-trace").click();
  // All of it, as soon as it is asked for: the light does not run along the floor (it takes nearly two seconds when it does).
  await expect.poll(async () => (await reception(page)).way, { timeout: 1_200 }).toBe("1.00");
  await expect(page.getByTestId("lobby-way")).toHaveText(/^Destination: 01 · Projects/);
  await page.getByTestId("lobby-way-cancel").click();
  await expect(page.getByTestId("lobby-way")).toHaveCount(0);
  await expect.poll(async () => (await reception(page)).way, { timeout: 1_200 }).toBe("");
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
  expect((await player(page)).z).toBeCloseTo(SPAWN[2], 1);
  await page.getByTestId("menu-toggle").click();
  await expect(page.getByTestId("menu-visitor")).toHaveText("Ana Clara, como Rafa");
  await page.keyboard.press("Escape");

  await intoTheHall(page);
  await talkToHer(page);
  await expect(says(page)).toHaveText("Oi, Ana Clara! Eu sou a Stephany. Quer ver o que o Rick faz ou dar uma volta pela sede?");
  await page.keyboard.press("Escape");
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
  await page.keyboard.press("KeyE");
  await expect(says(page)).toHaveText("Quer escolher um andar ou falar com o Rick?");

  // The name is kept in this browser, and only there: it is in the field on the next visit.
  await page.reload();
  await waitForPhase(page, "ready");
  await page.keyboard.press("Enter");
  await waitForPhase(page, "select");
  await expect(page.getByTestId("visitor-name")).toHaveValue("Ana Clara");
  expect(errors).toEqual([]);
});
