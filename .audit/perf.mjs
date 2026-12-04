// Frame-rate check on the real GPU: node .audit/perf.mjs [--tiers=low,medium,high]
//   [--scenes=select,idle,run,terrace,approach,threshold] [--size=1440x810] [--dpr=1]
//   [--seconds=5] [--base=http://localhost:3210] [--shots_out=0]
// Opens system Chrome with a visible window (headless Chromium renders in software).
//   select    the character selection (casting shot)
//   idle      in play, standing on the plaza where the game starts
//   run       in play, sprinting up the axis towards the stairs (physics + animation + camera)
//   terrace   in play, standing in front of the open doors, looking into the reception
//   approach, threshold   two of the building views, as in Stage 2
//   projects, media, sketches, lab, office   a floor, reached through the menu's directory:
//             standing in the cabin with its doors open, looking down the room (and, in the
//             office, at the city in the window)
//   --walk=1  after each floor's reading, a second one while walking out of the cabin into the
//             room: the camera moves, so a floor that mirrors redraws a picture that changes
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, "").split("=");
    return [key, value.join("=") || "1"];
  }),
);
const tiers = (args.tiers ?? "low,medium,high").split(",");
const scenes = (args.scenes ?? "select,idle,run,terrace,projects,office").split(",");
const FLOORS = ["projects", "media", "sketches", "lab", "office"];
const [width, height] = (args.size ?? "1440x810").split("x").map(Number);
const seconds = Number(args.seconds ?? 5);
const base = args.base ?? "http://localhost:3210";

const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  args: ["--window-position=0,0", `--window-size=${width + 40},${height + 140}`],
});
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(args.dpr ?? 1) });
const page = await context.newPage();
page.on("pageerror", (error) => console.log("[pageerror]", error.message));
page.on("console", (message) => {
  if (message.type() === "error") console.log("[error]", message.text().slice(0, 300));
});

const measure = (duration) =>
  page.evaluate(async (time) => {
    const frames = [];
    let last = performance.now();
    const end = last + time * 1000;
    await new Promise((resolve) => {
      const tick = (now) => {
        frames.push(now - last);
        last = now;
        if (now < end) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    frames.shift();
    frames.sort((a, b) => a - b);
    const sum = frames.reduce((a, b) => a + b, 0);
    const canvas = document.querySelector("canvas");
    const gl = canvas.getContext("webgl2");
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      fps: Math.round((frames.length * 1000) / sum),
      p95ms: Number(frames[Math.floor(frames.length * 0.95)].toFixed(1)),
      worstMs: Number(frames[frames.length - 1].toFixed(1)),
      buffer: `${canvas.width}x${canvas.height}`,
      resolved: document.querySelector("main")?.dataset.tier,
      gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "hidden",
    };
  }, duration);

const hud = () =>
  page.evaluate(() => {
    const data = document.querySelector('[data-testid="play-hud"]')?.dataset;
    return data ? `${data.zone} ${data.position} doors=${data.doors}` : "";
  });

async function report(tier, scene, extra = {}) {
  const result = await measure(seconds);
  console.log(JSON.stringify({ tier, scene, ...extra, ...result }));
  if (args.shots_out !== "0") await page.screenshot({ path: `.audit/gpu-${tier}-${scene}.png` });
}

async function toSelection(url) {
  const started = Date.now();
  await page.goto(url);
  await page.waitForSelector('main[data-phase="ready"]', { timeout: 180_000 });
  const loadMs = Date.now() - started;
  await page.keyboard.press("Enter");
  await page.waitForSelector('main[data-phase="select"]', { timeout: 30_000 });
  await page.waitForTimeout(3000);
  return loadMs;
}

for (const tier of tiers) {
  const loadMs = await toSelection(`${base}/?quality=${tier}`);
  if (scenes.includes("select")) await report(tier, "select", { loadMs });

  const play = scenes.filter((scene) => ["idle", "run", "terrace"].includes(scene));
  const floors = scenes.filter((scene) => FLOORS.includes(scene));
  if (play.length > 0 || floors.length > 0) {
    await page.click('[data-testid="start-playing"]');
    await page.waitForSelector('main[data-phase="playing"]', { timeout: 30_000 });
    await page.waitForTimeout(3000);
    if (play.includes("idle")) await report(tier, "idle", { at: await hud() });

    if (play.includes("run") || play.includes("terrace")) {
      await page.keyboard.down("ShiftLeft");
      await page.keyboard.down("KeyW");
      // The sprint from the start mark to the doors takes about six and a half seconds.
      if (play.includes("run")) await report(tier, "run", { at: await hud() });
      await page.waitForTimeout(play.includes("run") ? Math.max(0, 6500 - seconds * 1000) : 6500);
      await page.keyboard.up("KeyW");
      await page.keyboard.up("ShiftLeft");
      await page.waitForTimeout(2500);
      if (play.includes("terrace")) await report(tier, "terrace", { at: await hud() });
    }

    for (const floor of floors) {
      const started = Date.now();
      await page.click('[data-testid="menu-toggle"]');
      await page.click(`[data-testid="go-${floor}"]`);
      await page.waitForSelector(`[data-testid="play-hud"][data-place="${floor}"]`, { timeout: 90_000 });
      const rideMs = Date.now() - started;
      // The curtain opens, the doors part, the name of the floor leaves the screen.
      await page.waitForTimeout(5500);
      await report(tier, floor, { rideMs, at: await hud() });
      if (args.walk === "1") {
        await page.keyboard.down("KeyW");
        await report(tier, `${floor}-walk`, { at: await hud() });
        await page.keyboard.up("KeyW");
      }
    }
  }

  for (const shot of scenes.filter((scene) => ["approach", "threshold"].includes(scene))) {
    await toSelection(`${base}/?quality=${tier}&shot=${shot}`);
    await page.click('[data-testid="open-tour"]');
    await page.waitForSelector('main[data-phase="tour"]', { timeout: 30_000 });
    await page.waitForTimeout(4000);
    await report(tier, shot);
  }
}
await browser.close();
