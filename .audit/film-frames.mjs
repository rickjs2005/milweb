// One-off: frames of a scroll-driven film at several depths, to choose the picture its screen shows.
import { chromium } from "@playwright/test";
const [url, out, ...depths] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--window-position=0,0", "--window-size=1500,1000"] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage();
await page.goto(url, { waitUntil: "load", timeout: 60000 });
await page.waitForTimeout(5000);
const total = await page.evaluate(() => document.documentElement.scrollHeight);
console.log("height", total);
for (const depth of depths) {
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(total * Number(depth)));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}-${depth}.png` });
  console.log("frame", depth);
}
await browser.close();
