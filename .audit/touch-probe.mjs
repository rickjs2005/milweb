// Two fingers on a phone: one on the stick, one dragging the scene. What does the page hear when
// the second one lifts? Run against a server:  node .audit/touch-probe.mjs [--port=3211] [--rounds=8]
//   [--lift=end|move]  how the second finger is lifted through the DevTools protocol:
//     end     touchEnd listing the finger that stays (what the suite did: it lifts THAT finger)
//     lifted  touchEnd listing the finger that lifts
//     move    touchMove listing only the finger that stays
import { chromium, devices } from "@playwright/test";

const arg = (name, fallback) => {
  const found = process.argv.find((item) => item.startsWith(`--${name}=`));
  return found ? found.split("=")[1] : fallback;
};
const port = Number(arg("port", 3211));
const rounds = Number(arg("rounds", 8));
const lift = arg("lift", "end");

const browser = await chromium.launch({ channel: "chromium" });
const context = await browser.newContext({ ...devices["Pixel 7"] });
const page = await context.newPage();
await page.goto(`http://localhost:${port}/`);
await page.waitForSelector('main[data-phase="ready"]', { timeout: 120_000 });
await page.keyboard.press("Enter");
await page.waitForSelector('main[data-phase="select"]', { timeout: 60_000 });
await page.getByTestId("start-playing").click();
await page.waitForSelector('main[data-phase="playing"]', { timeout: 60_000 });
await page.waitForTimeout(2_500);

await page.evaluate(() => {
  window.__heard = [];
  const say = (text) => window.__heard.push(`${Math.round(performance.now())} ${text}`);
  for (const type of ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"]) {
    document.addEventListener(
      type,
      (event) => say(`${type} #${event.pointerId} on ${event.target?.dataset?.testid ?? event.target?.tagName}`),
      true,
    );
  }
  window.addEventListener("blur", () => say("window blur"));
  document.addEventListener("visibilitychange", () => say(`visibility ${document.visibilityState}`));
});

const viewport = page.viewportSize();
const box = await page.getByTestId("touch-stick").boundingBox();
const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
const client = await context.newCDPSession(page);
const touch = (type, points) => client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
const state = () => page.getByTestId("play-hud").getAttribute("data-state");

let stopped = 0;
for (let round = 0; round < rounds; round += 1) {
  const rim = { x: centre.x, y: centre.y - 60, id: 1 };
  await touch("touchStart", [{ ...centre, id: 1 }]);
  await touch("touchMove", [rim]);
  await page.waitForTimeout(900);
  const look = { x: viewport.width * 0.75, y: viewport.height * 0.4 };
  await touch("touchStart", [rim, { ...look, id: 2 }]);
  for (let step = 1; step <= 8; step += 1) await touch("touchMove", [rim, { x: look.x - step * 20, y: look.y, id: 2 }]);
  await page.evaluate(() => window.__heard.splice(0));
  if (lift === "move") await touch("touchMove", [rim]);
  else if (lift === "lifted") await touch("touchEnd", [{ x: look.x - 160, y: look.y, id: 2 }]);
  else await touch("touchEnd", [rim]);
  await page.waitForTimeout(900);
  const after = await state();
  const heard = await page.evaluate(() => window.__heard.splice(0));
  if (after !== "run") stopped += 1;
  console.log(`round ${round + 1}: after the second finger lifts the character is "${after}"; heard: ${heard.join(" | ") || "nothing"}`);
  await touch("touchEnd", []);
  await page.waitForTimeout(700);
}
console.log(`lift by ${lift}: stopped ${stopped} of ${rounds} times`);
await browser.close();
