// What the browser really sends once the scene holds the mouse: run against the dev server.
//   node .audit/pointer-probe.mjs [--port=3210]
import { chromium } from "@playwright/test";

const port = Number((process.argv.find((arg) => arg.startsWith("--port=")) ?? "--port=3210").split("=")[1]);
const browser = await chromium.launch({ channel: "chromium" });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
await page.goto(`http://localhost:${port}/`);
await page.waitForSelector('main[data-phase="ready"]', { timeout: 120_000 });
await page.keyboard.press("Enter");
await page.waitForSelector('main[data-phase="select"]', { timeout: 60_000 });
await page.getByTestId("start-playing").click();
await page.waitForSelector('main[data-phase="playing"]', { timeout: 60_000 });
await page.waitForTimeout(2_500);

await page.evaluate(() => {
  window.__moves = [];
  document.addEventListener(
    "pointermove",
    (event) => {
      window.__moves.push({
        t: Math.round(event.timeStamp),
        mx: event.movementX,
        my: event.movementY,
        locked: document.pointerLockElement !== null,
        trusted: event.isTrusted,
      });
    },
    true,
  );
  document.addEventListener("pointerlockchange", () =>
    window.__moves.push({ t: Math.round(performance.now()), lock: document.pointerLockElement !== null }),
  );
});

const camera = async () => (await page.getByTestId("play-hud").getAttribute("data-camera")).split(",").map(Number);
console.log("camera before", await camera());
await page.mouse.click(720, 365);
await page.waitForTimeout(1_200);
console.log("after the click", JSON.stringify(await page.evaluate(() => window.__moves.splice(0))));
console.log("camera after lock", await camera());

// A real mouse move, as the automation sends it.
await page.mouse.move(920, 365, { steps: 10 });
await page.waitForTimeout(600);
console.log("after a real 200 px move", JSON.stringify(await page.evaluate(() => window.__moves.splice(0))));
console.log("camera after move", await camera());

await page.evaluate(() => document.exitPointerLock());
await page.waitForTimeout(400);
console.log("after exit", JSON.stringify(await page.evaluate(() => window.__moves.splice(0))));
await browser.close();
