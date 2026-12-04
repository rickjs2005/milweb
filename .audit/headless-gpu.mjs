// Which headless set-ups get a real GPU on this machine, and how fast does the scene run in each?
//   node .audit/headless-gpu.mjs [--fps] [--base=http://localhost:3210]
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, "").split("=");
    return [key, value.join("=") || "1"];
  }),
);
const base = args.base ?? "http://localhost:3210";

const CONFIGS = {
  "headless shell (default)": { headless: true },
  "new headless": { headless: true, channel: "chromium" },
  "new headless + d3d11": {
    headless: true,
    channel: "chromium",
    args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"],
  },
  "headless shell + d3d11": { headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] },
};

for (const [name, options] of Object.entries(CONFIGS)) {
  if (args.only && !name.includes(args.only)) continue;
  let browser;
  try {
    browser = await chromium.launch(options);
  } catch (error) {
    console.log(`${name}: cannot launch — ${String(error.message).split("\n")[0]}`);
    continue;
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return "no webgl2";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  let fps = "";
  if (args.fps) {
    await page.goto(base);
    await page.waitForSelector('main[data-phase="ready"]', { timeout: 240_000 });
    await page.keyboard.press("Enter");
    await page.waitForSelector('main[data-phase="select"]', { timeout: 60_000 });
    await page.waitForTimeout(4000);
    const measured = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let frames = 0;
          const start = performance.now();
          const tick = (now) => {
            frames += 1;
            if (now - start < 5000) requestAnimationFrame(tick);
            else resolve(((frames - 1) * 1000) / (now - start));
          };
          requestAnimationFrame(tick);
        }),
    );
    const tier = await page.evaluate(() => document.querySelector("main[data-phase]")?.dataset.tier);
    fps = ` · ${measured.toFixed(1)} fps at the selection (tier ${tier})`;
  }
  console.log(`${name}: ${renderer}${fps}`);
  await browser.close();
}
