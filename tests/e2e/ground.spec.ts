import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  camera,
  dragView,
  enterSelection,
  experience,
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
import { HQ } from "@/game/world/layout";

/*
 * The two lists of rehearsals of 24 Dec 2026 (Rick's briefs "Fachada e térreo", 6, and "Stephany Bernardi", 7), as far as a
 * browser can rehearse them: names, keys held down, every request, a mind changed, a door left, ten times over, a finger.
 * The visits themselves, each as it goes, are reception.spec.ts's; what can be told without a browser is held by the unit
 * tests (lobby, conversation, calls, reception). Where things stand is helpers.ts's, LOBBY.
 *
 * What cannot be rehearsed here: a tab really in the background (an automated page is never hidden: its frames go on), a
 * phone's own keyboard (it is played), how anything looks, and how it runs on the machine it is for.
 */
const SOFTWARE = "This browser draws WebGL in software (about 2 fps): the game falls behind the clock. Gameplay needs a GPU.";

// One after another, in one browser: the machine has one graphics card. Each stands by itself, and one that fails stops no other.
test.describe.configure({ mode: "default", timeout: 150_000 });

const prompt = (page: Page) => page.getByTestId("interact-prompt");
const card = (page: Page) => page.getByTestId("reception-panel");
const says = (page: Page) => page.getByTestId("reception-says");
const body = (page: Page) => page.getByTestId("reception-body");
const model = (page: Page) => page.getByTestId("model-panel");
const lift = (page: Page) => page.getByTestId("lift-says");
const note = (page: Page) => page.getByTestId("lobby-way");
const lesson = (page: Page) => page.getByTestId("first-steps");

/** From the address onto the plaza, as somebody who says what to be called, or does not. */
async function arrive(page: Page, { path = "/", name = "" }: { path?: string; name?: string } = {}) {
  await enterSelection(page, path);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  if (name) await page.getByTestId("visitor-name").fill(name);
  await startPlaying(page);
}

/** To where she is spoken to, looking at her. */
async function comeToHer(page: Page) {
  expect((await walkTo(page, LOBBY.byHer, { tolerance: 0.35 })).reached).toBe(true);
  await lookAt(page, LOBBY.her);
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
}

async function talkToHer(page: Page) {
  await comeToHer(page);
  await page.keyboard.press("KeyE");
  await expect(card(page)).toBeVisible();
}

/** She is called from the menu, from wherever in her lobby. */
async function callHer(page: Page) {
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("menu-reception").click();
  await expect(card(page)).toBeVisible();
}

async function comeToTheModel(page: Page) {
  expect((await walkTo(page, LOBBY.byModel, { run: true, tolerance: 0.45 })).reached).toBe(true);
  await lookAt(page, LOBBY.model);
  await expect(prompt(page)).toHaveAttribute("data-kind", "model");
}

async function comeToTheLifts(page: Page) {
  await lookAt(page, LOBBY.lifts);
  expect((await walkTo(page, LOBBY.byPanel, { run: true, tolerance: 0.4 })).reached).toBe(true);
  await lookAt(page, LOBBY.lifts);
  await expect(page.getByTestId("lift-other")).toBeVisible();
}

/** The lift that has answered and is there: 1 is the one on the left. */
async function whichCabin(page: Page): Promise<0 | 1> {
  await expect(lift(page)).toHaveAttribute("data-ready", "true");
  return Number(await lift(page).getAttribute("data-cabin")) as 0 | 1;
}

/** In at an open door, quite inside. A ride may begin under the last step: what comes of it is for whoever asked. */
async function stepInto(page: Page, cabin: 0 | 1) {
  await walkTo(page, { x: 12.6, z: LOBBY.doors[cabin] }, { tolerance: 0.35 });
  await walkTo(page, { x: 15.6, z: LOBBY.doors[cabin] }, { tolerance: 0.5, timeout: 9_000 }).catch(() => null);
}

async function arrivedAt(page: Page, place: string) {
  await expect(hud(page)).toHaveAttribute("data-place", place, { timeout: 60_000 });
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });
}

/** A key as a hand holds it: down once, and then said again and again by the keyboard itself (`event.repeat`), until it is let go of. */
async function holdDown(page: Page, key: string, repeats = 9) {
  await page.keyboard.down(key);
  for (let repeat = 0; repeat < repeats; repeat += 1) {
    await page.waitForTimeout(60);
    await page.keyboard.down(key);
  }
}

/** Tab, until the keyboard is on something: the order is the page's. */
async function tabTo(page: Page, id: string, most = 12) {
  const passed: string[] = [];
  for (let step = 0; step < most; step += 1) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => document.activeElement?.closest("[data-testid]")?.getAttribute("data-testid") ?? "");
    if (at === id) return;
    passed.push(at);
  }
  throw new Error(`Tab never came to ${id}: ${passed.join(", ")}`);
}

/** Nothing leaves this machine: whatever would, and any page that opens by itself, is written down. Links are read and never followed. */
async function stayHome(context: BrowserContext): Promise<string[]> {
  const left: string[] = [];
  context.on("page", (page) => left.push(`page ${page.url()}`));
  await context.route(
    (url) => /^https?:$/.test(url.protocol) && !["localhost", "127.0.0.1"].includes(url.hostname),
    (route) => {
      left.push(route.request().url());
      return route.abort();
    },
  );
  return left;
}

/** How far the words of an element run out of a box, to either side (pixels; less than nothing is room to spare). */
const overrun = (page: Page, words: string, box: string) =>
  page.evaluate(
    ([words, box]) => {
      const [inner, outer] = [document.querySelector(`[data-testid="${words}"]`)!, document.querySelector<HTMLElement>(`[data-testid="${box}"]`)!];
      const range = document.createRange();
      range.selectNodeContents(inner);
      const lines = [...range.getClientRects()];
      const edge = outer.getBoundingClientRect();
      return Math.max(outer.scrollWidth - outer.clientWidth, edge.left - Math.min(...lines.map((line) => line.left)), Math.max(...lines.map((line) => line.right)) - edge.right);
    },
    [words, box] as const,
  );

/* ------------------------------------------------------------------ coming in */

for (const { what, typed, said } of [
  { what: "somebody who gave no name", typed: "", said: "Oi! Sou a Stephany, guia da MilWeb. Por onde você quer começar?" },
  { what: "a name of two letters", typed: "Bo", said: "Oi, Bo! Eu sou a Stephany. Quer ver o que o Rick faz ou dar uma volta pela sede?" },
  { what: "a name with accents, an apostrophe and a hyphen", typed: "Conceição d'Ávila-Sá", said: "Oi, Conceição d'Ávila-Sá! Eu sou a Stephany. Quer ver o que o Rick faz ou dar uma volta pela sede?" },
  // The widest letter there is, more of them than are kept, and nowhere to break the line.
  { what: "a name longer than there is room for", typed: "W".repeat(31), said: `Oi, ${"W".repeat(24)}! Eu sou a Stephany. Quer ver o que o Rick faz ou dar uma volta pela sede?` },
] as const) {
  test(`she greets ${what}, and nothing runs out of its place`, async ({ page }) => {
    const errors = trackErrors(page);
    await arrive(page, { name: typed });
    await intoTheHall(page);
    await talkToHer(page);
    await expect(says(page)).toHaveText(said);
    expect(await overrun(page, "reception-says", "reception-panel")).toBeLessThanOrEqual(1);
    for (const id of ["say-works", "say-tour", "say-contact", "say-more", "say-floor", "say-alone", "panel-close"]) await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 });
    // The menu says who is playing with the same name, in less room.
    await page.keyboard.press("Escape");
    await page.getByTestId("menu-toggle").click();
    await expect(page.getByTestId("menu-visitor")).toHaveText(typed ? `${typed.slice(0, 24)}, como Rafa` : "Rafa");
    expect(await overrun(page, "menu-visitor", "menu-panel")).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test("with a keyboard and nothing else: in, called from the menu, a floor decided on, and up to it; and no lesson of the plaza comes along", async ({ page }) => {
  const errors = trackErrors(page);
  await enterSelection(page);
  test.skip(await rendersInSoftware(page), SOFTWARE);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("character-select")).toHaveAttribute("data-character", "nina");
  await expect(page.getByTestId("start-playing")).toBeFocused();
  await page.keyboard.press("Enter");
  await waitForPhase(page, "playing", 30_000);
  await expect(hud(page)).toHaveAttribute("data-character", "nina");
  await expect(page.getByTestId("scene-curtain")).toHaveCSS("opacity", "0", { timeout: 15_000 });

  // The view cannot be turned without a mouse or a finger. How to is said out here, for as long as it has not been done ...
  expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
  await expect(lesson(page)).toHaveAttribute("data-lesson", "look");
  expect((await walkTo(page, { x: 0, z: -7.4 }, { run: true })).reached).toBe(true);
  // ... and not in here, where there is somebody to talk to.
  await expect(lesson(page)).toHaveCount(0);

  await tabTo(page, "menu-toggle");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("menu-panel")).toBeVisible();
  await tabTo(page, "menu-reception");
  await page.keyboard.press("Enter");
  await expect(says(page)).toHaveText("O que você quer encontrar?");
  await expect(lesson(page)).toHaveCount(0);
  await expect(pointerHint(page)).toHaveCount(0);
  // The card has the keyboard, and keeps it: round by its two ends.
  await expect(page.getByTestId("say-works")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByTestId("panel-close")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByTestId("say-alone")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("panel-close")).toBeFocused();

  // Among the floors: the arrows look; Enter on a row goes on to its button, and Enter there decides.
  await tabTo(page, "say-floor");
  await page.keyboard.press("Enter");
  await expect(says(page)).toHaveText("Qual andar você quer conhecer?");
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByTestId("floor-media")).toBeFocused();
  expect(await lobby(page)).toMatchObject({ destination: "", preview: "media" });
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("floor-projects")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("floor-trace")).toBeFocused();
  expect((await lobby(page)).destination).toBe("");
  await page.keyboard.press("Enter");
  await expect(card(page)).toHaveCount(0);
  await expect(note(page)).toHaveAttribute("data-destination", "projects");

  // To the panel between the lifts, a step to the near side of it: from there it is ahead of somebody who looks straight in.
  expect((await walkTo(page, { x: 13.4, z: -8.1 }, { run: true, tolerance: 0.3 })).reached).toBe(true);
  await expect(prompt(page)).toHaveAttribute("data-kind", "call");
  await expect(lesson(page)).toHaveCount(0);
  await page.keyboard.press("KeyE");
  await stepInto(page, await whichCabin(page));
  await arrivedAt(page, "projects");
  expect(errors).toEqual([]);
});

test("one thing is taught at a time, each until it has been done, by whatever control does it, and never again", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  await expect(lesson(page)).toHaveText("Segure W ou ↑ para andar");
  await expect(pointerHint(page)).toHaveCount(0);
  await expect(page.getByTestId("controls-guide")).toHaveCount(0);
  // With the arrow: it goes with the first steps, and for a moment nothing is said over the picture of the building.
  await page.keyboard.down("ArrowUp");
  await expect(lesson(page)).toHaveCount(0, { timeout: 3_000 });
  await expect(lesson(page)).toHaveText("Clique na cena e mova o mouse para olhar", { timeout: 6_000 });
  await page.keyboard.up("ArrowUp");
  // Dragged, which is not how the line says it: it has been done all the same.
  await dragView(page, 140);
  await expect(lesson(page)).toHaveCount(0);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(2_400);
  await page.keyboard.up("KeyW");
  await expect(lesson(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ talking */

test("one press begins one conversation: in the middle of her wave, held down, and closed with the key still down", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  expect((await walkTo(page, { x: 0, z: 3 }, { run: true })).reached).toBe(true);
  expect((await walkTo(page, { x: -0.5, z: -1.7 }, { tolerance: 0.35 })).reached).toBe(true);
  // In with their eyes on the lifts, so that the hello is not made before they turn to her.
  await lookAt(page, -0.72);
  expect((await walkTo(page, { x: 1.8, z: -4.6 })).reached).toBe(true);
  expect((await walkTo(page, { x: 2.6, z: -7.4 })).reached).toBe(true);
  expect((await reception(page)).waves).toBe(0);
  await lookAt(page, LOBBY.her);
  await expect.poll(async () => (await reception(page)).gesture, { timeout: 8_000, intervals: [50] }).toBe("greet");
  await callHer(page);
  await expect(says(page)).toHaveText("O que você quer encontrar?");
  // Spoken to, she lets the hand down: the wave does not go on into the conversation.
  await expect.poll(async () => (await reception(page)).gesture, { timeout: 1_500 }).not.toBe("greet");

  // Enter on an answer, and kept there: the next sentence comes, and its first answer, which would be a ride, is not taken.
  await expect(page.getByTestId("say-works")).toBeFocused();
  const turn = Number(await body(page).getAttribute("data-turn"));
  await holdDown(page, "Enter");
  await expect(body(page)).toHaveAttribute("data-line", "works");
  await expect(body(page)).toHaveAttribute("data-turn", String(turn + 1));
  await expect(page.getByTestId("say-open")).toBeFocused();
  await expect(page.getByTestId("travel")).toHaveCount(0);
  await page.keyboard.up("Enter");
  // The number of an answer, the same.
  await page.getByTestId("say-back").click();
  await expect(body(page)).toHaveAttribute("data-line", "called");
  await holdDown(page, "Digit2");
  await page.keyboard.up("Digit2");
  await expect(body(page)).toHaveAttribute("data-line", "tour");
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);

  // The key that opens it, held: one card, and none of its answers.
  await comeToHer(page);
  await holdDown(page, "KeyE");
  await expect(card(page)).toBeVisible();
  await expect(body(page)).toHaveAttribute("data-line", "again");
  const again = await body(page).getAttribute("data-turn");
  await page.waitForTimeout(300);
  await expect(body(page)).toHaveAttribute("data-turn", again!);
  // Closed with it still down, it stays closed; and the visitor has their legs back.
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await holdDown(page, "KeyE");
  await expect(card(page)).toHaveCount(0);
  await page.keyboard.up("KeyE");
  const before = await player(page);
  await page.keyboard.down("KeyS");
  await page.waitForTimeout(700);
  await page.keyboard.up("KeyS");
  await expect.poll(async () => Math.hypot((await player(page)).x - before.x, (await player(page)).z - before.z)).toBeGreaterThan(0.4);
  // A hello is made once, spoken over or not.
  expect((await reception(page)).waves).toBe(1);
  expect(errors).toEqual([]);
});

/** Everything that can be asked of her, as it is asked, what she says to it, and what can be done about it, in the order they stand. */
const REQUESTS = [
  { id: "sites", asked: "Quero conhecer os sites", said: "Os sites ficam no primeiro andar. Posso abrir a galeria ou te mostrar o caminho.", answers: ["say-open", "say-trace"] },
  { id: "videos", asked: "Quero ver vídeos", said: "Na Mídia você encontra os vídeos que o Rick editou. É no segundo andar.", answers: ["say-open", "say-trace"] },
  { id: "ai", asked: "Quero ver inteligência artificial", said: "Os experimentos de inteligência artificial ficam no Laboratório, no quarto andar.", answers: ["say-open", "say-trace"] },
  { id: "artistic", asked: "Tem algo mais artístico?", said: "Eu gosto da Sala de rascunho. É onde você vê o Rick testando ideias visuais.", answers: ["say-open", "say-trace"] },
  { id: "does", asked: "O que a MilWeb faz?", said: "O Rick desenvolve sites, lojas virtuais e sistemas para empresas. Quer ver exemplos?", answers: ["say-works", "say-contact"] },
  { id: "process", asked: "Como o Rick trabalha?", said: "O Rick entende o seu negócio, desenha a solução e só programa depois que você aprova a direção. No fim, coloca no ar e explica como usar.", answers: ["say-process", "say-contact"] },
  { id: "redo", asked: "Já tenho um site. Preciso refazer tudo?", said: "Depende do que você quer mudar. Mande o link ao Rick e conte qual é o principal problema.", answers: ["say-whatsapp", "say-email"] },
  { id: "quote", asked: "Quero um orçamento", said: "O Rick pode avaliar seu projeto. Se quiser adiantar, conte o que precisa e mande o link do site atual, se tiver.", answers: ["say-whatsapp", "say-email", "say-works"] },
  { id: "recruiting", asked: "Estou recrutando", said: "Quer conhecer a trajetória do Rick ou ver primeiro o que ele entregou?", answers: ["say-background", "say-works", "say-about"] },
  { id: "contacts", asked: "Quero falar com o Rick", said: "Aqui estão os contatos do Rick. Você escolhe por onde falar.", answers: ["reception-whatsapp", "reception-email"] },
  { id: "recommend", asked: "O que você me recomenda?", said: "Eu começaria pelos Projetos. Se quiser ver uma ideia ganhando forma, passe também na Sala de rascunho.", answers: ["say-projects", "say-sketches"] },
  { id: "hurry", asked: "Estou com pressa", said: "Claro. Aqui estão os três atalhos.", answers: ["say-open", "say-background", "say-whatsapp"] },
  { id: "book", asked: "O que tem naquele livro?", said: "Ali você encontra algumas reflexões e um pouco de como a sede foi criada.", answers: ["say-book"] },
  { id: "exit", asked: "Onde fica a saída?", said: "A porta de vidro dá para a praça. Se preferir continuar sem o 3D, a versão leve está aqui.", answers: ["say-door", "say-light"] },
  { id: "nature", asked: "Você é uma pessoa?", said: "Sou a guia virtual da MilWeb. Eu mostro a sede e os trabalhos. Quem responde sobre o seu projeto é o Rick.", answers: ["say-contact", "say-again"] },
] as const;

/** Where each link of hers leads. Read, and never followed: writing to Rick is for whoever wants to. */
const LEADS_TO: Readonly<Record<string, RegExp>> = {
  "say-whatsapp": /^https:\/\/wa\.me\/\d{10,}\?text=/,
  "reception-whatsapp": /^https:\/\/wa\.me\/\d{10,}\?text=/,
  "say-email": /^mailto:[^@\s]+@[^@\s]+$/,
  "reception-email": /^mailto:[^@\s]+@[^@\s]+$/,
  "say-background": /^https:\/\/([a-z]+\.)?linkedin\.com\/in\//,
  "say-process": /^\/light#processo$/,
  "say-about": /^\/light#sobre$/,
  "say-light": /^\/light$/,
};

test("everything that can be asked is answered, has a way on and a way back; Rick is one choice away, and nobody is written to by asking", async ({ page, context }) => {
  const left = await stayHome(context);
  const errors = trackErrors(page);
  await arrive(page, { name: "Ana" });
  const address = page.url();
  await intoTheHall(page);
  await callHer(page);
  const answers = () => card(page).locator("[data-answer]").evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.testid));
  /** Its links lead where they say, in another tab when they leave the building, and are followed by nobody but the visitor. */
  const linked = async (ids: readonly string[]) => {
    for (const id of ids) {
      const to = LEADS_TO[id];
      if (!to) continue;
      const link = page.getByTestId(id);
      await expect(link).toHaveAttribute("href", to);
      if (/^https/.test((await link.getAttribute("href"))!)) {
        await expect(link).toHaveAttribute("target", "_blank");
        await expect(link).toHaveAttribute("rel", /noopener/);
      }
    }
  };

  // From where a conversation begins, Rick is one choice away: his channels, with nothing in between.
  await page.getByTestId("say-contact").click();
  await linked(await answers().then((ids) => ids.map(String)));
  await expect(page.getByTestId("reception-linkedin")).toHaveAttribute("href", /linkedin\.com/);
  await expect(page.getByTestId("reception-github")).toHaveAttribute("href", /github\.com/);
  await page.getByTestId("say-back").click();

  await page.getByTestId("say-more").click();
  await expect(says(page)).toHaveText("Pode dizer. O que você procura?");
  const requests = page.getByTestId("reception-requests");
  await expect(requests.getByRole("heading")).toHaveText(["Trabalhos", "Sobre o Rick", "Ajuda na sede"]);
  await expect(requests.getByRole("button")).toHaveText(REQUESTS.map(({ asked }) => asked));
  for (const { id, said, answers: offered } of REQUESTS) {
    await page.getByTestId(`ask-${id}`).click();
    await expect(body(page), id).toHaveAttribute("data-line", id);
    await expect(says(page), id).toHaveText(said);
    expect(await answers(), id).toEqual([...offered]);
    await linked(offered);
    await expect(page.getByTestId("panel-close"), id).toBeVisible();
    await page.getByTestId("say-back").click();
    await expect(body(page), id).toHaveAttribute("data-line", "more");
  }
  // Two steps in, two steps back; and at the beginning she does not introduce herself.
  await page.getByTestId("ask-recommend").click();
  await page.getByTestId("say-sketches").click();
  await expect(body(page)).toHaveAttribute("data-line", "artistic");
  for (const line of ["recommend", "more", "called"]) {
    await page.getByTestId("say-back").click();
    await expect(body(page)).toHaveAttribute("data-line", line);
  }

  // Asked where something of the room is, she shows it and says so, and the visitor is free.
  for (const [asked, answer, words] of [
    ["exit", "say-door", "É ali, a porta de vidro em frente ao balcão."],
    ["book", "say-book", "Fica ali, na mesa em frente ao sofá."],
  ] as const) {
    await page.getByTestId("say-more").click();
    await page.getByTestId(`ask-${asked}`).click();
    await page.getByTestId(answer).click();
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByTestId("lobby-says")).toContainText(words);
    await expect.poll(async () => (await reception(page)).gesture, { timeout: 6_000 }).toMatch(/^indicate/);
    if (asked === "exit") await callHer(page);
  }
  expect(await lobby(page)).toMatchObject({ destination: "", escort: false });
  expect(page.url()).toBe(address);
  expect(left).toEqual([]);
  expect(errors).toEqual([]);
});

test("told to stop coming along, she goes back; asked again and outrun, the miniature is the visitor's at once and she keeps out of it", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  // From beside her: somebody further off is waited for where she stands.
  await talkToHer(page);
  await page.getByTestId("say-tour").click();
  await page.getByTestId("say-walk").click();
  await expect(page.getByTestId("lobby-together")).toBeVisible();
  await expect.poll(async () => (await reception(page)).x, { timeout: 12_000 }).toBeLessThan(-3.6);
  await page.getByTestId("lobby-together-stop").click();
  await expect(page.getByTestId("lobby-together")).toHaveCount(0);
  await expect.poll(() => herFrom(page, LOBBY.her), { timeout: 20_000 }).toBeLessThan(0.2);
  expect((await lobby(page)).escort).toBe(false);

  await callHer(page);
  await page.getByTestId("say-tour").click();
  await page.getByTestId("say-walk").click();
  await comeToTheModel(page);
  // She has not got there: it opens for them all the same, and she comes to her own side of it and no nearer.
  await page.keyboard.press("KeyE");
  await expect(model(page)).toBeVisible();
  await expect.poll(async () => (await miniature(page)).open).toBe(1);
  await expect.poll(() => herFrom(page, LOBBY.aside), { timeout: 25_000 }).toBeLessThan(0.3);
  await expect(model(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(model(page)).toHaveCount(0);

  // Sent away from over there, she says how to have her back: she is not at her desk.
  await callHer(page);
  await page.getByTestId("say-alone").click();
  await expect(page.getByTestId("lobby-says")).toContainText("Fique à vontade. Pode me chamar pelo Menu.");
  await expect.poll(() => herFrom(page, LOBBY.her), { timeout: 30_000 }).toBeLessThan(0.2);
  expect(await lobby(page)).toMatchObject({ quiet: true, escort: false });
  expect(errors).toEqual([]);
});

test("in somebody else's shoes nothing goes on by itself, and she does not introduce herself again", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  await talkToHer(page);
  await page.keyboard.press("Digit1");
  await page.getByTestId("say-trace").click();
  await expect(note(page)).toHaveAttribute("data-destination", "projects");
  await callHer(page);
  await expect(says(page)).toHaveText("Seu caminho para Projetos já está marcado. Quer seguir por ele ou trocar de andar?");
  await page.keyboard.press("Escape");
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("change-character").click();
  await waitForPhase(page, "select", 30_000);
  await page.getByTestId("character-nina").click();
  await startPlaying(page);
  expect(await lobby(page)).toMatchObject({ destination: "", preview: "", cabin: "", escort: false });
  await expect(note(page)).toHaveCount(0);
  await intoTheHall(page);
  expect(await herFrom(page, LOBBY.her)).toBeLessThan(0.1);
  await talkToHer(page);
  await expect(says(page)).toHaveText("Quer escolher um andar ou falar com o Rick?");
  expect(errors).toEqual([]);
});

test("the menu goes before what is open: the conversation waits under it and hears nothing, what was decided stays, and she is called from it", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  await talkToHer(page);
  await page.keyboard.press("Digit1");
  await page.getByTestId("say-trace").click();
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
  await page.keyboard.press("KeyE");
  await expect(body(page)).toHaveAttribute("data-line", "marked");
  // It opens over the conversation, and not in its place: until it closes the keys are the menu's, and nothing is answered by them.
  await page.getByTestId("menu-toggle").click();
  await expect(page.getByTestId("menu-panel")).toBeVisible();
  await expect(card(page)).toBeVisible();
  for (const key of ["Digit2", "Digit3", "KeyE"]) await page.keyboard.press(key);
  await expect(body(page)).toHaveAttribute("data-line", "marked");
  // Escape closes what is on top, and the keyboard is back where it was: on an answer.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("menu-panel")).toHaveCount(0);
  await expect(card(page)).toBeVisible();
  await expect(page.getByTestId("say-follow")).toBeFocused();
  expect((await lobby(page)).destination).toBe("projects");
  await callHer(page);
  await expect(says(page)).toHaveText("Seu caminho para Projetos já está marcado. Quer seguir por ele ou trocar de andar?");
  // Given up from there: no way is lit, and the conversation goes on.
  await page.getByTestId("say-cancel").click();
  await expect(says(page)).toHaveText("Quer escolher um andar ou falar com o Rick?");
  expect((await lobby(page)).destination).toBe("");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await reception(page)).way, { timeout: 4_000 }).toBe("");
  await expect(note(page)).toHaveCount(0);
  // The menu by itself closes with Escape, and the key is then the room's again.
  await page.getByTestId("menu-toggle").click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("menu-panel")).toHaveCount(0);
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ the miniature */

test("04 looked at, 01 decided on, opened again and given up: one way to 01, and nothing of either after it", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  await comeToTheModel(page);
  await page.keyboard.press("KeyE");
  await expect(model(page)).toBeVisible();
  await page.keyboard.press("Digit4");
  await expect.poll(async () => await miniature(page)).toMatchObject({ open: 1, tray: "lab", out: 1, destination: "" });
  expect((await reception(page)).way).toBe("");
  // A mouse left lying where the list opens has pointed at nothing: it is the keyboard's, and the arrows go down under it.
  const row = (await page.getByTestId("floor-sketches").boundingBox())!;
  await page.keyboard.press("Escape");
  await expect(prompt(page)).toHaveAttribute("data-kind", "model");
  await page.mouse.move(row.x + 60, row.y + row.height / 2);
  await page.keyboard.press("KeyE");
  await expect(model(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect((await lobby(page)).preview).not.toBe("sketches");
  await page.keyboard.press("Digit1");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(500);
  expect(await lobby(page)).toMatchObject({ destination: "", preview: "media" });
  // Moved, it points.
  await page.mouse.move(row.x + 66, row.y + row.height / 2 + 3);
  await expect.poll(async () => (await lobby(page)).preview).toBe("sketches");

  // The keyboard on 01 and the pointer on 04: the name, the tray and the button are all 04's, the last thing done on purpose ...
  await page.keyboard.press("Digit1");
  await expect(page.getByTestId("floor-projects")).toBeFocused();
  await page.getByTestId("floor-lab").hover();
  await expect(page.getByTestId("floor-lab").getByTestId("floor-preview")).toBeVisible();
  await expect(page.getByTestId("floor-trace")).toHaveAccessibleName("Traçar caminho: 04 · Laboratório");
  await expect.poll(async () => (await miniature(page)).tray).toBe("lab");
  await expect(page.getByTestId("floor-projects")).toBeFocused();
  // ... and Enter, where the keyboard is, brings all three back to 01.
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("floor-trace")).toHaveAccessibleName("Traçar caminho: 01 · Projetos");
  await expect.poll(async () => (await miniature(page)).tray).toBe("projects");
  expect((await lobby(page)).destination).toBe("");
  await page.getByTestId("floor-trace").click();
  await expect(model(page)).toHaveCount(0);
  await restMouse(page);
  await expect.poll(async () => (await reception(page)).way, { timeout: 6_000 }).toBe("1.00");
  expect(await lobby(page)).toMatchObject({ destination: "projects", preview: "" });

  // Opened again, 04 looked at once more, and left without deciding: the way is as it was.
  await expect(prompt(page)).toHaveAttribute("data-kind", "model");
  await page.keyboard.press("KeyE");
  await expect(model(page)).toBeVisible();
  await page.keyboard.press("Digit4");
  await expect.poll(async () => await lobby(page)).toMatchObject({ destination: "projects", preview: "lab" });
  await page.keyboard.press("Escape");
  await expect(model(page)).toHaveCount(0);
  expect(await lobby(page)).toMatchObject({ destination: "projects", preview: "" });
  expect((await reception(page)).way).toBe("1.00");

  // Given up: no way, no name in the corner, no edge lit on the miniature; and none of them the next time it opens.
  await expect(prompt(page)).toHaveAttribute("data-kind", "model");
  await page.keyboard.press("KeyE");
  await page.getByTestId("model-cancel").click();
  await expect(page.getByTestId("model-cancel")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(model(page)).toHaveCount(0);
  await expect.poll(async () => (await reception(page)).way, { timeout: 4_000 }).toBe("");
  await expect(note(page)).toHaveCount(0);
  await expect(prompt(page)).toHaveAttribute("data-kind", "model");
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("lobby-directory")).toHaveAttribute("data-destination", "");
  await expect(page.getByTestId("floor-destination")).toHaveCount(0);
  await expect.poll(async () => (await miniature(page)).destination).toBe("");
  await page.keyboard.press("Escape");
  await expect.poll(async () => await lobby(page)).toMatchObject({ destination: "", preview: "", cabin: "" });
  expect(errors).toEqual([]);
});

test("changed from 01 to 04 to 02 faster than a tray moves, it goes on to the last one, and nothing late brings another back", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  await comeToTheModel(page);
  await page.keyboard.press("KeyE");
  await expect(model(page)).toBeVisible();
  // While it is still opening: it is worked from the start.
  for (const key of ["Digit1", "Digit4", "Digit2"]) await page.keyboard.press(key);
  await expect.poll(async () => await miniature(page)).toMatchObject({ open: 1, tray: "media", out: 1 });
  await page.waitForTimeout(900);
  expect(await miniature(page)).toMatchObject({ tray: "media", out: 1, destination: "" });
  await expect(page.getByTestId("lobby-directory")).toHaveAttribute("data-preview", "media");

  // Pointed at on the miniature itself, a tray is the row of the list: it looks, and decides nothing.
  await page.getByTestId("tray-lab").hover();
  await expect.poll(async () => await miniature(page)).toMatchObject({ tray: "lab", out: 1 });
  await page.getByTestId("tray-lab").click();
  await expect(model(page)).toBeVisible();
  expect(await lobby(page)).toMatchObject({ destination: "", preview: "lab" });
  // So is its key, on the edge of the pedestal; and a press that misses them all is no goodbye to the miniature.
  await page.getByTestId("key-sketches").click();
  await expect.poll(async () => await miniature(page)).toMatchObject({ tray: "sketches", out: 1 });
  const view = page.viewportSize()!;
  await page.mouse.click(view.width * 0.45, view.height * 0.8);
  await expect(model(page)).toBeVisible();
  expect(await lobby(page)).toMatchObject({ destination: "", preview: "sketches" });
  await restMouse(page);

  // Decided on one after another as fast as it opens: one way, to the last of them, and a second later still that one.
  for (const [key, floor] of [["Digit1", "projects"], ["Digit4", "lab"], ["Digit2", "media"]] as const) {
    if ((await model(page).count()) === 0) {
      await expect(prompt(page)).toHaveAttribute("data-kind", "model");
      await page.keyboard.press("KeyE");
      await expect(model(page)).toBeVisible();
    }
    await page.keyboard.press(key);
    await expect(page.getByTestId("lobby-directory")).toHaveAttribute("data-preview", floor);
    await page.getByTestId("floor-trace").click();
    await expect(note(page)).toHaveAttribute("data-destination", floor);
    await restMouse(page);
  }
  await expect.poll(async () => (await reception(page)).way, { timeout: 6_000 }).toBe("1.00");
  await page.waitForTimeout(1_000);
  expect(await lobby(page)).toMatchObject({ destination: "media", preview: "" });
  await expect(note(page)).toHaveText(/^Destino: 02 · Mídia/);
  // The menu opens over the miniature, which waits for it; and a number pressed meanwhile is no tray's.
  await expect(prompt(page)).toHaveAttribute("data-kind", "model");
  await page.keyboard.press("KeyE");
  await expect(model(page)).toBeVisible();
  await page.getByTestId("menu-toggle").click();
  await expect(page.getByTestId("menu-panel")).toBeVisible();
  await page.keyboard.press("Digit5");
  // (The list opens on what is decided: that is the row the keyboard is on, and the tray that is out.)
  expect(await lobby(page)).toMatchObject({ destination: "media", preview: "media" });
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("menu-panel")).toHaveCount(0);
  await expect(model(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(model(page)).toHaveCount(0);
  expect(await lobby(page)).toMatchObject({ destination: "media", preview: "" });
  expect(errors).toEqual([]);
});

/** What the page has asked the browser to listen for on the window and the document, and what it has on the graphics card, counted as each is made and let go. */
async function countWhatStays(page: Page) {
  await page.addInitScript(() => {
    const alive = { listeners: 0, buffer: 0, texture: 0, vertexArray: 0 };
    (window as unknown as { __alive: typeof alive }).__alive = alive;
    const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const [kind, make, drop] of [["buffer", "createBuffer", "deleteBuffer"], ["texture", "createTexture", "deleteTexture"], ["vertexArray", "createVertexArray", "deleteVertexArray"]] as const) {
      const [made, dropped] = [gl[make]!, gl[drop]!];
      const known = new WeakSet<object>();
      gl[make] = function (...args) {
        const thing = made.apply(this, args) as object | null;
        if (thing) {
          known.add(thing);
          alive[kind] += 1;
        }
        return thing;
      };
      gl[drop] = function (...args) {
        const thing = args[0] as object | null;
        if (thing && known.delete(thing)) alive[kind] -= 1;
        return dropped.apply(this, args);
      };
    }
    const [add, remove] = [EventTarget.prototype.addEventListener, EventTarget.prototype.removeEventListener];
    const heard = new Map<EventTarget, Map<object, Set<string>>>([[window, new Map()], [document, new Map()]]);
    const how = (type: string, options: unknown) => `${type}:${typeof options === "boolean" ? options : Boolean((options as { capture?: boolean } | undefined)?.capture)}`;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      const kept = listener && !(typeof options === "object" && options?.once) ? heard.get(this) : undefined;
      if (kept && listener) {
        const set = kept.get(listener) ?? new Set<string>();
        kept.set(listener, set);
        if (!set.has(how(type, options))) alive.listeners += 1;
        set.add(how(type, options));
      }
      return add.call(this, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      if (listener && heard.get(this)?.get(listener)?.delete(how(type, options))) alive.listeners -= 1;
      return remove.call(this, type, listener, options);
    };
  });
  return () => page.evaluate(() => ({ ...(window as unknown as { __alive: Record<string, number> }).__alive }));
}

test("opened and closed ten times, decided on and given up ten times, the miniature leaves nothing behind it", async ({ page }) => {
  test.setTimeout(200_000);
  const alive = await countWhatStays(page);
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  await comeToTheModel(page);
  const rounds: Record<string, number>[] = [];
  for (let round = 0; round < 10; round += 1) {
    await page.keyboard.press("KeyE");
    await expect(model(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(model(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "model");
    await page.keyboard.press("KeyE");
    await expect(model(page)).toBeVisible();
    await page.keyboard.press(`Digit${(round % 5) + 1}`);
    await page.getByTestId("floor-trace").click();
    await expect(model(page)).toHaveCount(0);
    await expect(note(page)).toBeVisible();
    await page.getByTestId("lobby-way-cancel").click();
    await expect(note(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveAttribute("data-kind", "model");
    // The way takes a moment to go out, and the building to close.
    await expect.poll(async () => (await reception(page)).way).toBe("");
    await expect.poll(async () => (await miniature(page)).open).toBe(0);
    rounds.push(await alive());
  }
  console.log(`alive after each round at the miniature: ${JSON.stringify(rounds)}`);
  // The first rounds may bring what stays (what is drawn for the first time, on each of the five floors); from the sixth on nothing grows.
  const [sixth, last] = [rounds[5]!, rounds.at(-1)!];
  for (const kind of Object.keys(last)) expect(last[kind]! - sixth[kind]!, kind).toBeLessThanOrEqual(0);
  expect(await lobby(page)).toMatchObject({ destination: "", preview: "", cabin: "" });
  // And it still does what it did the first time.
  await page.keyboard.press("KeyE");
  await expect(model(page)).toBeVisible();
  await page.keyboard.press("Digit3");
  await expect.poll(async () => await miniature(page)).toMatchObject({ open: 1, tray: "sketches", out: 1, destination: "" });
  expect(errors).toEqual([]);
});

test("a key held down does one thing: the press that opens a list of floors decides on none of them", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  await comeToTheModel(page);
  await holdDown(page, "KeyE");
  await page.keyboard.up("KeyE");
  await expect(model(page)).toBeVisible();
  expect((await lobby(page)).destination).toBe("");
  await page.keyboard.press("Escape");
  await expect(prompt(page)).toHaveAttribute("data-kind", "model");

  // Enter on the words at the foot of the screen, and kept down as the list comes up under it with the keyboard on its first row.
  await prompt(page).focus();
  await holdDown(page, "Enter");
  await page.keyboard.up("Enter");
  await expect(model(page)).toBeVisible();
  expect((await lobby(page)).destination).toBe("");
  // On a row of it: held, it does not go through the row, on to its button and past it.
  await page.getByTestId("floor-sketches").focus();
  await holdDown(page, "Enter");
  await page.keyboard.up("Enter");
  await expect(model(page)).toBeVisible();
  expect((await lobby(page)).destination).toBe("");
  await page.keyboard.press("Escape");
  await expect(model(page)).toHaveCount(0);

  // So at the lifts, where the list that comes up is that of a cabin.
  await comeToTheLifts(page);
  await page.getByTestId("lift-other").focus();
  await holdDown(page, "Enter");
  await page.keyboard.up("Enter");
  await expect(page.getByTestId("lift-panel")).toBeVisible();
  expect(await lobby(page)).toMatchObject({ destination: "", cabin: "" });
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ the corner to read in */

test("the studio's notebook: opened at its table, turned a page at a time, the four sentences a press away, and a way out to the projects", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  expect((await walkTo(page, LOBBY.byBook, { run: true, tolerance: 0.35 })).reached).toBe(true);
  await lookAt(page, LOBBY.book, 0.2);
  await expect(prompt(page)).toHaveAttribute("data-kind", "journal");
  await expect(prompt(page)).toContainText("Abrir caderno");
  const stood = await player(page);
  await page.keyboard.press("KeyE");
  const book = page.getByTestId("book-panel");
  const leaf = page.getByTestId("book-page");
  await expect(book).toBeVisible();
  await expect(leaf).toHaveAttribute("data-page", "1");
  // Each page is a drawing, said to be one made for explaining, and a few lines.
  await expect(leaf.getByRole("img")).toHaveAccessibleName(/fachada/i);
  await expect(leaf).toContainText("Desenho explicativo");
  // A key kept down turns one page, and not all of them.
  await expect(page.getByTestId("book-next")).toBeFocused();
  await holdDown(page, "Enter", 6);
  await page.keyboard.up("Enter");
  await expect(leaf).toHaveAttribute("data-page", "2");
  await page.keyboard.press("ArrowRight");
  await expect(leaf).toHaveAttribute("data-page", "3");
  await expect(leaf).toContainText("Quer ver como uma ideia vira um projeto?");
  await page.getByTestId("book-previous").click();
  await expect(leaf).toHaveAttribute("data-page", "2");

  // The four sentences, from any page: who, where, when, and what was said in the first place. It is text: it can be taken.
  await page.getByTestId("book-reflections").click();
  await expect(leaf).toHaveAttribute("data-page", "reflections");
  for (const [author, year, original] of [
    ["Alan Turing", "1950", "We can only see a short distance ahead"],
    ["Steve Jobs", "1995", "teaches you how to think"],
    ["Andrew Ng", "2017", "Just as electricity transformed almost everything 100 years ago"],
    ["Jensen Huang", "2025", "someone who uses AI"],
  ] as const) {
    const sentence = leaf.locator("[data-sentence]", { hasText: author });
    await expect(sentence).toContainText(year);
    await expect(sentence.locator('[lang="en"]')).toContainText(original);
  }
  await expect(leaf.locator("[data-sentence]")).toHaveCount(4);
  const taken = await leaf.evaluate((element) => {
    getSelection()!.selectAllChildren(element);
    return getSelection()!.toString();
  });
  expect(taken).toContain("teaches you how to think");

  // Out at once, where they stood; and in again, at its first page.
  await page.keyboard.press("Escape");
  await expect(book).toHaveCount(0);
  const after = await player(page);
  expect(Math.hypot(after.x - stood.x, after.z - stood.z)).toBeLessThan(0.05);
  await expect(prompt(page)).toHaveAttribute("data-kind", "journal");
  await page.keyboard.press("KeyE");
  await expect(leaf).toHaveAttribute("data-page", "1");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.getByTestId("book-route").click();
  await expect(book).toHaveCount(0);
  await expect(note(page)).toHaveText(/^Destino: 01 · Projetos/);
  await expect.poll(async () => (await reception(page)).way, { timeout: 6_000 }).toBe("1.00");
  // From the table to the miniature, two steps away: before it, it is the miniature's key, and no other.
  await comeToTheModel(page);
  await expect(prompt(page)).toHaveCount(1);
  await expect(prompt(page)).toContainText("Explorar maquete");
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ the lifts */

/**
 * Watches the rides from inside the page, a frame at a time: a look from out here every now and then would miss the one
 * frame in which something is written over something else. How many rides there have been; for how many frames the floor's
 * number was up before the picture was dark, and once it was; and what else of the interface was there with it then.
 */
async function watchRides(page: Page) {
  await page.evaluate(() => {
    const seen = { rides: 0, early: 0, dark: 0, over: [] as string[] };
    (window as unknown as { __rides: typeof seen }).__rides = seen;
    let riding = false;
    const look = () => {
      const travel = document.querySelector<HTMLElement>('[data-testid="travel"]');
      if (travel && !riding) seen.rides += 1;
      riding = travel !== null;
      if (travel) {
        const shown = getComputedStyle(travel).visibility !== "hidden";
        if (travel.dataset.dark !== "true") seen.early += shown ? 1 : 0;
        else {
          seen.dark += shown ? 1 : 0;
          for (const id of ["lift-panel", "interact-prompt", "lift-says", "lift-other", "lobby-way", "lobby-says", "first-steps", "pointer-hint", "controls-guide"]) {
            if (document.querySelector(`[data-testid="${id}"]`) && !seen.over.includes(id)) seen.over.push(id);
          }
        }
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  return () => page.evaluate(() => ({ ...(window as unknown as { __rides: { rides: number; early: number; dark: number; over: string[] } }).__rides }));
}

test("with no floor in mind: one lift answers however often it is called, its cabin has the list, and one walks out as one walked in", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  await comeToTheLifts(page);
  await expect(prompt(page)).toContainText("Chamar elevador");
  await expect(page.getByTestId("lift-other")).toContainText("Escolher andar");
  await expect(lift(page)).toHaveCount(0);
  // Held down, and then pressed again and again: one call, one lift, said to be coming and then to be there.
  await holdDown(page, "KeyE", 3);
  await page.keyboard.up("KeyE");
  await expect(lift(page)).toHaveText(/^Aguarde o elevador da (esquerda|direita)$/);
  await expect(page.getByTestId("lift-panel")).toHaveCount(0);
  const cabin = await whichCabin(page);
  await expect(lift(page)).toHaveText(cabin === 1 ? "Entre pela esquerda" : "Entre pela direita");
  // Called from the menu just then, she says which one it is; and let go of, the lift is still there.
  await callHer(page);
  await expect(says(page)).toHaveText(cabin === 1 ? "A cabine da esquerda está pronta." : "A cabine da direita está pronta.");
  await page.getByTestId("say-follow").click();
  await expect(card(page)).toHaveCount(0);
  await expect(lift(page)).toHaveAttribute("data-ready", "true");
  // Answered, it is not offered to be called: what is left to do here is to choose.
  await expect(prompt(page)).toHaveCount(0);
  for (let press = 0; press < 4; press += 1) await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  expect(await lobby(page)).toMatchObject({ destination: "", cabin: String(cabin), ready: true });
  await expect(lift(page)).toHaveAttribute("data-ready", "true");

  await stepInto(page, cabin);
  await expect(prompt(page)).toHaveAttribute("data-kind", "lift");
  await expect(prompt(page)).toContainText("Escolher andar");
  await expect(lift(page)).toHaveCount(0);
  await page.keyboard.press("KeyE");
  await expect(page.getByTestId("lift-panel").locator("[data-testid^=lift-stop-]")).toHaveCount(6);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("lift-panel")).toHaveCount(0);
  await expect(page.getByTestId("travel")).toHaveCount(0);
  // Out again without having chosen: a few steps off, no lift is said to be waiting for anybody.
  expect((await walkTo(page, { x: 10.8, z: LOBBY.doors[cabin] })).reached).toBe(true);
  await expect(lift(page)).toHaveCount(0);
  expect(await lobby(page)).toMatchObject({ destination: "", cabin: "" });
  expect((await player(page)).place).toBe("ground");
  expect(errors).toEqual([]);
});

test("a mind changed with the lift already there, and a stop in the doorway: one ride, to the last floor, its number only in the dark", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  await comeToTheLifts(page);
  // A floor chosen at the panel calls the lift with it.
  await page.keyboard.press("Digit2");
  await page.getByTestId("lift-stop-projects").click();
  await expect(note(page)).toHaveAttribute("data-destination", "projects");
  const cabin = await whichCabin(page);
  await expect(page.getByTestId("lift-other")).toContainText("Trocar destino");
  await page.getByTestId("lift-other").click();
  await expect(page.getByTestId("lift-stop-projects")).toBeFocused();
  await page.getByTestId("lift-stop-sketches").click();
  // The lift that had come waits: it is not called anew for another floor.
  expect(await lobby(page)).toMatchObject({ destination: "sketches", cabin: String(cabin), ready: true });
  await expect(note(page)).toHaveText(/^Destino: 03 · Sala de rascunho/);

  const rides = await watchRides(page);
  // In the doorway, past the wall and short of being in: nobody is taken, for as long as they stand there.
  await walkTo(page, { x: 12.6, z: LOBBY.doors[cabin] }, { tolerance: 0.35 });
  expect((await walkTo(page, { x: 14.45, z: LOBBY.doors[cabin] }, { tolerance: 0.2 })).reached).toBe(true);
  await page.waitForTimeout(2_600);
  expect((await player(page)).x).toBeGreaterThan(14.2);
  expect((await rides()).rides).toBe(0);
  expect(await lobby(page)).toMatchObject({ destination: "sketches", cabin: String(cabin), ready: true });
  // A step back is still theirs to take, and the door has not shut on them.
  expect((await walkTo(page, { x: 13.2, z: LOBBY.doors[cabin] }, { tolerance: 0.3 })).reached).toBe(true);
  await stepInto(page, cabin);
  await arrivedAt(page, "sketches");
  const seen = await rides();
  expect(seen).toMatchObject({ rides: 1, early: 0, over: [] });
  expect(seen.dark).toBeGreaterThan(10);
  expect(await lobby(page)).toMatchObject({ destination: "", cabin: "" });

  // Down again, by the menu: out of the cabin it came in, and no lift is called, nor said to be there, behind them.
  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("go-ground").click();
  await arrivedAt(page, "ground");
  await expect(prompt(page)).toHaveAttribute("data-kind", "lift");
  for (const x of [13.2, 11]) {
    expect((await walkTo(page, { x, z: LOBBY.doors[0] }, { tolerance: 0.35 })).reached).toBe(true);
    await expect(lift(page)).toHaveCount(0);
    expect(await lobby(page)).toMatchObject({ destination: "", cabin: "" });
  }
  expect(errors).toEqual([]);
});

test("given up, the lift is let go; and called to one door, it is the other that takes whoever walks up to it", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = trackErrors(page);
  await arrive(page);
  await intoTheHall(page);
  await comeToTheLifts(page);
  await page.keyboard.press("Digit2");
  await page.getByTestId("lift-stop-projects").click();
  const cabin = await whichCabin(page);
  // Given up with the lift there: no destination, no lift, and the panel as it was before anybody touched it.
  await page.getByTestId("lobby-way-cancel").click();
  await expect(lift(page)).toHaveCount(0);
  expect(await lobby(page)).toMatchObject({ destination: "", cabin: "" });
  await expect(prompt(page)).toContainText("Chamar elevador");

  await page.keyboard.press("Digit2");
  await page.getByTestId("lift-stop-projects").click();
  expect(await whichCabin(page)).toBe(cabin);
  // Up to the other one: that is the one that says it is there, and the first says nothing any longer.
  const other = cabin === 1 ? 0 : 1;
  expect((await walkTo(page, { x: 13.2, z: LOBBY.doors[other] }, { tolerance: 0.4 })).reached).toBe(true);
  await expect(lift(page)).toHaveAttribute("data-cabin", String(other));
  await expect(lift(page)).toHaveText(other === 1 ? "Entre pela esquerda" : "Entre pela direita");
  await stepInto(page, other);
  await arrivedAt(page, "projects");
  // Out of the same cabin upstairs as they went into below.
  expect((await player(page)).z).toBeCloseTo(LOBBY.doors[other], 0);
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ other ways of coming, and of going */

test("a stop on the stairs, and the glass taken at a run and on the diagonal: nobody through a pane, and in by the doors", async ({ page }) => {
  const errors = trackErrors(page);
  await arrive(page);
  const { podium, stairs, arch } = HQ;
  const middle = podium.frontZ + (stairs.risers * stairs.tread) / 2;
  const on = await walkTo(page, { x: 1.5, z: middle }, { tolerance: 0.25 });
  expect(on.reached).toBe(true);
  expect(on.at).toMatchObject({ grounded: true, zone: "stairs" });
  expect(on.at.y).toBeGreaterThan(podium.height * 0.25);
  expect(on.at.y).toBeLessThan(podium.height * 0.85);
  // Stood on, a stair holds: nobody slides down it, and the lights of the arrival do not start again.
  await page.waitForTimeout(1_500);
  const still = await player(page);
  expect(Math.hypot(still.x - on.at.x, still.y - on.at.y, still.z - on.at.z)).toBeLessThan(0.03);

  // Up on the terrace, well to the left of the doors, and at the glass with two keys held and Shift: along it, never through it.
  expect((await walkTo(page, { x: arch.left.innerX + 3.2, z: 4.6 }, { run: true })).reached).toBe(true);
  for (const key of ["ShiftLeft", "KeyW", "KeyD"]) await page.keyboard.down(key);
  const wrong: string[] = [];
  for (let look = 0; look < 34; look += 1) {
    await page.waitForTimeout(90);
    const { x, y, z } = await player(page);
    // Behind the front pane there is only the porch to be in, and behind the porch's only the doorway.
    if (z < -0.1 && Math.abs(x) > HQ.portal.halfWidth + 0.1) wrong.push(`${x},${y},${z}`);
    if (z < HQ.doors.z - 0.2 && z > HQ.doors.z - 0.9 && Math.abs(x) > HQ.doors.leafWidth + 0.1) wrong.push(`${x},${y},${z}`);
  }
  for (const key of ["KeyW", "KeyD", "ShiftLeft"]) await page.keyboard.up(key);
  expect(wrong).toEqual([]);
  // The camera came along and is not behind anything: they are still on the picture, and go in by the doors at a run.
  expect((await camera(page)).distance).toBeGreaterThan(1.8);
  await intoTheHall(page);
  expect((await player(page)).zone).toBe("reception");
  expect(errors).toEqual([]);
});

test("the page loaded again in the middle of it all, and the browser's own way back from the light version: the lobby begins again, with nothing open nor decided", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = trackErrors(page);
  await arrive(page, { name: "Ana" });
  await intoTheHall(page);
  await talkToHer(page);
  await page.keyboard.press("Digit1");
  await page.getByTestId("say-trace").click();
  await expect(note(page)).toHaveAttribute("data-destination", "projects");
  await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
  await page.keyboard.press("KeyE");
  await expect(card(page)).toBeVisible();

  const again = async () => {
    await waitForPhase(page, "ready");
    await page.keyboard.press("Enter");
    await waitForPhase(page, "select");
    // What was typed is kept by this browser, and by nobody else.
    await expect(page.getByTestId("visitor-name")).toHaveValue("Ana");
    await startPlaying(page);
    expect(await lobby(page)).toMatchObject({ destination: "", preview: "", cabin: "", ready: false, escort: false, quiet: false });
    await expect(card(page)).toHaveCount(0);
    await expect(note(page)).toHaveCount(0);
    expect((await reception(page)).waves).toBe(0);
    // Theirs to walk at once.
    const { z } = await player(page);
    await page.keyboard.down("KeyW");
    await expect.poll(async () => z - (await player(page)).z).toBeGreaterThan(1);
    await page.keyboard.up("KeyW");
  };
  await page.reload();
  await again();

  await page.getByTestId("menu-toggle").click();
  await page.getByTestId("menu-light").click();
  await page.waitForURL(/\/light$/);
  await expect(page.locator("h1")).toBeVisible();
  await page.goBack();
  await again();
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ other ways of being here */

test("with less movement, the lowest quality and no sound, everything is there, and is there at once", async ({ page }) => {
  test.setTimeout(200_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = trackErrors(page);
  await arrive(page, { path: "/?quality=low" });
  await expect(experience(page)).toHaveAttribute("data-tier", "low");
  await page.keyboard.press("KeyM");
  await expect(experience(page)).toHaveAttribute("data-audio", "off");
  await intoTheHall(page);
  await talkToHer(page);
  const theirs = await camera(page);
  await page.keyboard.press("Digit2");
  await page.getByTestId("say-walk").click();
  // Asked to come along, she shows it from where she is, and says so: nobody goes anywhere.
  await expect(page.getByTestId("lobby-says")).toContainText("É aquela maquete ali. De perto, dá para abrir o prédio por dentro.");
  await page.waitForTimeout(2_800);
  expect(await herFrom(page, LOBBY.her)).toBeLessThan(0.05);
  expect((await lobby(page)).escort).toBe(false);
  // The view is as they had it before the conversation.
  const back = await camera(page);
  expect(back.yaw).toBeCloseTo(theirs.yaw, 2);
  expect(back.pitch).toBeCloseTo(theirs.pitch, 2);

  // The miniature is open and shut, with nothing in between; a tray is out and in.
  await comeToTheModel(page);
  await page.keyboard.press("KeyE");
  await expect(model(page)).toBeVisible();
  await page.keyboard.press("Digit4");
  await expect.poll(async () => await miniature(page), { timeout: 700 }).toMatchObject({ open: 1, tray: "lab", out: 1 });
  await page.keyboard.press("Digit1");
  await page.getByTestId("floor-trace").click();
  await expect.poll(async () => (await reception(page)).way, { timeout: 1_200 }).toBe("1.00");
  await comeToTheLifts(page);
  await expect(prompt(page)).toContainText("Chamar para 01 · Projetos");
  await page.keyboard.press("KeyE");
  await stepInto(page, await whichCabin(page));
  await arrivedAt(page, "projects");
  await expect(experience(page)).toHaveAttribute("data-audio", "off");
  expect(errors).toEqual([]);
});

for (const { path, words } of [
  {
    path: "/en",
    words: {
      who: "Stephany Bernardi · Virtual guide",
      talk: "Talk to Stephany",
      open: "Hi! I'm Stephany, MilWeb's guide. Where would you like to start?",
      again: "Would you like to choose a floor or talk to Rick?",
      works: "Floor 1 has the websites and systems Rick has built.",
      tour: "Did you see the miniature over there? You can open it up and peek at each floor.",
      contacts: "Here's how to reach Rick. Pick whichever suits you.",
      groups: ["Work", "About Rick", "Getting around"],
      floors: "Which floor would you like to see?",
      trace: "Show the way",
      marked: "Your way to the Lab is already marked. Would you like to follow it or choose another floor?",
      way: /^Destination: 04 · Lab/,
      alone: "Make yourself at home. I'm at the desk if you need me.",
    },
  },
  {
    path: "/es",
    words: {
      who: "Stephany Bernardi · Guía virtual",
      talk: "Hablar con Stephany",
      open: "¡Hola! Soy Stephany, guía de MilWeb. ¿Por dónde quieres empezar?",
      again: "¿Quieres elegir un piso o hablar con Rick?",
      works: "En el piso 1 están los sitios web y sistemas que Rick desarrolló.",
      tour: "¿Viste la maqueta ahí al lado? Puedes abrir el edificio y asomarte a cada piso.",
      contacts: "Aquí tienes cómo hablar con Rick. Tú eliges por dónde.",
      groups: ["Trabajos", "Sobre Rick", "Ayuda en la sede"],
      floors: "¿Qué piso quieres conocer?",
      trace: "Trazar el camino",
      marked: "Tu camino al Laboratorio ya está marcado. ¿Quieres seguirlo o cambiar de piso?",
      way: /^Destino: 04 · Laboratorio/,
      alone: "Siéntete como en casa. Si me necesitas, estoy en el mostrador.",
    },
  },
] as const) {
  test(`she speaks the language of the address (${path}), and nothing of another comes through`, async ({ page }) => {
    const errors = trackErrors(page);
    await arrive(page, { path });
    await intoTheHall(page);
    await comeToHer(page);
    await expect(prompt(page)).toContainText(words.talk);
    await page.keyboard.press("KeyE");
    await expect(page.getByTestId("reception-who")).toHaveText(words.who);
    await expect(says(page)).toHaveText(words.open);
    for (const [answer, said] of [["say-works", words.works], ["say-tour", words.tour], ["say-contact", words.contacts]] as const) {
      await page.getByTestId(answer).click();
      await expect(says(page)).toHaveText(said);
      await page.getByTestId("say-back").click();
      await expect(says(page)).toHaveText(words.again);
    }
    await page.getByTestId("say-more").click();
    await expect(page.getByTestId("reception-requests").getByRole("heading")).toHaveText([...words.groups]);
    // Not a word of the Portuguese that is written first is left among what can be asked.
    await expect(card(page)).not.toContainText(/Quero|você|Rick faz|andar/);
    await page.getByTestId("say-back").click();
    await page.getByTestId("say-floor").click();
    await expect(says(page)).toHaveText(words.floors);
    await restMouse(page);
    await page.keyboard.press("Digit4");
    await expect(page.getByTestId("floor-trace")).toHaveText(words.trace);
    await page.getByTestId("floor-trace").click();
    await expect(note(page)).toHaveText(words.way);
    await expect(prompt(page)).toHaveAttribute("data-kind", "reception");
    await page.keyboard.press("KeyE");
    await expect(says(page)).toHaveText(words.marked);
    await page.getByTestId("say-alone").click();
    await expect(page.getByTestId("lobby-says")).toContainText(words.alone);
    expect(errors).toEqual([]);
  });
}

/* ------------------------------------------------------------------ in a hand */

test.describe("in a hand, 390 by 844", () => {
  // One describe with a finger in it, and not the phone project: the size is the brief's, and once is enough.
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  /** Every button and link of a panel: as tall as a finger, and inside the screen from side to side. */
  const withinReach = async (page: Page, panel: string) => {
    const wrong = await page.getByTestId(panel).evaluate((element) =>
      [...element.querySelectorAll<HTMLElement>("button, a[href]")]
        .filter((one) => one.getClientRects().length > 0)
        .map((one) => ({ id: one.dataset.testid ?? one.textContent, box: one.getBoundingClientRect() }))
        .filter(({ box }) => box.height < 43.5 || box.left < -0.5 || box.right > innerWidth + 0.5)
        .map(({ id, box }) => `${id} ${Math.round(box.left)}..${Math.round(box.right)} ${Math.round(box.height)} tall`),
    );
    expect(wrong).toEqual([]);
    expect(await page.getByTestId(panel).evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  };

  test("the keyboard of a phone over the name: the field and the way in stand on it, and it goes as it came", async ({ page }) => {
    const errors = trackErrors(page);
    await enterSelection(page);
    const name = page.getByTestId("visitor-name");
    await name.tap();
    await expect(name).toBeFocused();
    // A browser under test has no keyboard of its own: it is played by a visual viewport 330 pixels shorter, which is all a page is told of one.
    const keyboard = (high: number) =>
      page.evaluate((high) => {
        const view = window.visualViewport! as VisualViewport & { height?: number };
        if (high > 0) Object.defineProperty(view, "height", { configurable: true, get: () => window.innerHeight - high });
        else delete (view as { height?: number }).height;
        view.dispatchEvent(new Event("resize"));
      }, high);
    await keyboard(330);
    await expect(page.getByTestId("character-select")).toHaveAttribute("data-typing", "true");
    for (const id of ["visitor-name", "start-playing"]) {
      const box = (await page.getByTestId(id).boundingBox())!;
      expect(box.y + box.height, id).toBeLessThanOrEqual(844 - 330);
      expect(box.y, id).toBeGreaterThan(844 * 0.35);
    }
    await expect(name).toBeFocused();
    await page.keyboard.type("Zoë");
    await keyboard(0);
    await expect(page.getByTestId("character-select")).toHaveAttribute("data-typing", "false");
    await expect(page.getByTestId("character-nina")).toBeVisible();
    await expect(name).toHaveValue("Zoë");
    // Entered with the keyboard's own key, with it up.
    await keyboard(330);
    await name.press("Enter");
    await waitForPhase(page, "playing", 30_000);
    await keyboard(0);
    expect(errors).toEqual([]);
  });

  test("she is spoken to with a tap, her face and hands over the choices; and the phone turned in the middle of it loses nothing", async ({ page, context }) => {
    const left = await stayHome(context);
    const errors = trackErrors(page);
    await arrive(page, { name: "Maria Aparecida" });
    await expect(lesson(page)).toHaveText("Arraste o direcional para andar");
    await intoTheHall(page);
    await comeToHer(page);
    await expect(prompt(page)).toContainText("Usar");
    await prompt(page).tap();
    await expect(says(page)).toHaveText("Oi, Maria Aparecida! Eu sou a Stephany. Quer ver o que o Rick faz ou dar uma volta pela sede?");
    await expect(page.getByTestId("touch-stick")).toHaveCount(0);
    await expect(lesson(page)).toHaveCount(0);
    // The upper part of the screen is hers, whatever is being said.
    const over = async () => (await card(page).boundingBox())!.y;
    expect(await over()).toBeGreaterThan(844 * 0.4);
    await withinReach(page, "reception-panel");
    await page.waitForTimeout(400);
    await page.getByTestId("say-more").tap();
    await expect(page.getByTestId("reception-requests").getByRole("button")).toHaveCount(15);
    expect(await over()).toBeGreaterThan(844 * 0.4);
    await withinReach(page, "reception-panel");
    // The last of the fifteen is a scroll away, inside the card; the page itself does not move.
    await page.getByTestId("ask-nature").scrollIntoViewIfNeeded();
    await page.getByTestId("ask-nature").tap();
    await expect(body(page)).toHaveAttribute("data-line", "nature");
    expect(await page.evaluate(() => [scrollX, scrollY, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0, 0]);

    // On its side: the same sentence, every way on and the way out within reach.
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(600);
    await expect(body(page)).toHaveAttribute("data-line", "nature");
    await withinReach(page, "reception-panel");
    for (const id of ["say-contact", "say-again", "say-back"]) {
      await page.getByTestId(id).scrollIntoViewIfNeeded();
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 0.99 });
    }
    await page.getByTestId("say-contact").tap();
    await expect(page.getByTestId("reception-whatsapp")).toHaveAttribute("href", /^https:\/\/wa\.me\//);
    await withinReach(page, "reception-panel");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("panel-close").scrollIntoViewIfNeeded();
    await page.getByTestId("panel-close").tap();
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByTestId("touch-stick")).toBeVisible();
    expect(left).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("the miniature opens under a finger that taps twice, and decides nothing by it: a row or a tray looks, the button at the foot decides", async ({ page }) => {
    const errors = trackErrors(page);
    await arrive(page);
    await intoTheHall(page);
    await comeToTheModel(page);
    const at = (await prompt(page).boundingBox())!;
    const [x, y] = [at.x + at.width / 2, at.y + at.height / 2];
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await expect(model(page)).toBeVisible();
    await expect.poll(async () => (await miniature(page)).open).toBe(1);
    // Neither decided nor so much as looked at: the finger was on the button, and the row that came up under it is not its doing.
    expect(await lobby(page)).toMatchObject({ destination: "", preview: "" });
    await expect(model(page).getByRole("radio")).toHaveCount(5);
    await withinReach(page, "model-panel");

    await page.getByTestId("floor-media").tap();
    await expect.poll(async () => await miniature(page)).toMatchObject({ tray: "media", out: 1 });
    // The building over the list is a way to choose, too.
    await page.getByTestId("tray-lab").tap();
    await expect(page.getByTestId("lobby-directory")).toHaveAttribute("data-preview", "lab");
    expect((await lobby(page)).destination).toBe("");
    // However far the list is scrolled, the button that decides is there, whole.
    const decide = page.getByTestId("floor-trace-foot");
    for (const end of ["top", "bottom"] as const) {
      await model(page).evaluate((element, end) => element.scrollTo({ top: end === "top" ? 0 : element.scrollHeight }), end);
      await expect(decide).toBeInViewport({ ratio: 0.98 });
    }
    await expect(decide).toContainText("04 · Laboratório");
    await decide.tap();
    await expect(model(page)).toHaveCount(0);
    await expect(note(page)).toHaveText(/^Destino: 04 · Laboratório/);
    expect(await lobby(page)).toMatchObject({ destination: "lab", preview: "" });
    await page.getByTestId("lobby-way-cancel").tap();
    await expect(note(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the lifts are called, and a floor changed, with a thumb", async ({ page }) => {
    const errors = trackErrors(page);
    await arrive(page);
    await intoTheHall(page);
    await comeToTheLifts(page);
    await prompt(page).tap();
    const cabin = await whichCabin(page);
    // What is said and what can be done stand clear of the stick, inside the screen.
    const stick = (await page.getByTestId("touch-stick").boundingBox())!;
    for (const id of ["lift-says", "lift-other"]) {
      const box = (await page.getByTestId(id).boundingBox())!;
      expect(box.x, id).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, id).toBeLessThanOrEqual(390);
      expect(box.y + box.height <= stick.y || box.x >= stick.x + stick.width, id).toBe(true);
    }
    await page.getByTestId("lift-other").tap();
    await withinReach(page, "lift-panel");
    await page.getByTestId("lift-stop-office").scrollIntoViewIfNeeded();
    await page.getByTestId("lift-stop-office").tap();
    await expect(page.getByTestId("lift-panel")).toHaveCount(0);
    expect(await lobby(page)).toMatchObject({ destination: "office", cabin: String(cabin), ready: true });
    await expect(note(page)).toHaveText(/^Destino: 05 · Escritório/);
    await expect(page.getByTestId("travel")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
