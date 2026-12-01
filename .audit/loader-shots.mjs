// The loading screen as a strip of frames, on the real GPU:
//   node .audit/loader-shots.mjs [--base=http://localhost:3210] [--path=/es] [--kbps=3000]
//   [--every=500] [--mobile] [--reduced] [--out=.audit/loader/pt]
// Writes <out>-NN.png until a second after the world is ready, with the percentage, the drawing's
// progress and what the screen says at each frame; then goes in and writes <out>-in.png.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, "").split("=");
    return [key, value.join("=") || "1"];
  }),
);
const base = args.base ?? "http://localhost:3210";
const mobile = args.mobile === "1";
const out = args.out ?? ".audit/loader/frame";
const every = Number(args.every ?? 500);
fs.mkdirSync(path.dirname(out), { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--window-position=0,0", "--window-size=1480,950"] });
const context = await browser.newContext({
  viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 810 },
  deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile,
  hasTouch: mobile,
  reducedMotion: args.reduced === "1" ? "reduce" : "no-preference",
});
const page = await context.newPage();
page.on("pageerror", (error) => console.log("[pageerror]", error.message));
page.on("console", (message) => {
  if (message.type() === "error") console.log("[error]", message.text().slice(0, 200));
});
const session = await context.newCDPSession(page);
await session.send("Network.enable");
const bytesPerSecond = (Number(args.kbps ?? 3000) * 1000) / 8;
await session.send("Network.emulateNetworkConditions", { offline: false, latency: 40, downloadThroughput: bytesPerSecond, uploadThroughput: bytesPerSecond });

const started = Date.now();
await page.goto(`${base}${args.path ?? "/"}`, { waitUntil: "commit" });
let frame = 0;
let readyAt = 0;
while (Date.now() - started < 90_000) {
  frame += 1;
  const file = `${out}-${String(frame).padStart(2, "0")}.png`;
  await page.screenshot({ path: file });
  const state = await page.evaluate(() => ({
    phase: document.querySelector("main")?.dataset.phase ?? "",
    percent: document.querySelector('[data-testid="loading-percent"]')?.textContent ?? "",
    drawn: document.querySelector('[data-testid="loading-picture"]')?.getAttribute("data-progress") ?? "",
    says: document.querySelector('[data-testid="loading-activity"]')?.textContent ?? "",
  }));
  console.log(`${String(Date.now() - started).padStart(6)} ms  ${path.basename(file)}  ${state.percent}%  drawn=${state.drawn}  ${state.phase}  ${state.says}`);
  if (state.phase === "ready" && !readyAt) readyAt = Date.now();
  if (readyAt && Date.now() - readyAt > 1500) break;
  await page.waitForTimeout(every);
}
await page.keyboard.press("Enter");
await page.waitForSelector('main[data-phase="select"]', { timeout: 20_000 });
await page.waitForTimeout(2200);
await page.screenshot({ path: `${out}-in.png` });
console.log("entered → select");
await browser.close();
