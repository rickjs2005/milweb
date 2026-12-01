// Renders the drawing of the proposed loading screen (.audit/loader-sketch-m.html) at a few
// languages and percentages:  node .audit/loader-sketch.mjs [--frames=pt-20,pt-62,pt-100,en-62,es-62]
// Writes .audit/sketch/loader-<frame>.png. A sketch to decide with, not the screen itself.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, "").split("=");
    return [key, value.join("=") || "1"];
  }),
);
const frames = (args.frames ?? "pt-62-A,pt-62-B,pt-62-C,pt-62-D,es-100-A,en-30-C").split(",");
const source = pathToFileURL(path.resolve(".audit/loader-sketch-m.html")).href;
fs.mkdirSync(".audit/sketch", { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
for (const frame of frames) {
  await page.goto(`${source}#${frame}`);
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const file = `.audit/sketch/loader-m-${frame}.png`;
  await page.screenshot({ path: file });
  console.log(file);
}
await browser.close();
