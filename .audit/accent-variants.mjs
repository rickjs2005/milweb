// The real loading screen with other accent colours, to choose one by eye:
//   node .audit/accent-variants.mjs [--base=http://localhost:3211] [--out=.audit/accent]
//   [--colours=nome:#rrggbb,nome:#rrggbb]
// The accent is one token (--color-signal); this overrides it on the live page, takes the screen
// half-way through the loading and again when it is ready, and writes <out>/<nome>-{meio,pronto}.png.
import fs from "node:fs";
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, "").split("=");
    return [key, value.join("=") || "1"];
  }),
);
const base = args.base ?? "http://localhost:3211";
const out = args.out ?? ".audit/accent";
fs.mkdirSync(out, { recursive: true });

const DEFAULT = "laranja:#ff4f00,ambar:#ffb000,amarelo:#ffd60a,esmeralda:#16d38c,vermelho:#ff2b2b,champagne:#cdb083";
const colours = (args.colours ?? DEFAULT).split(",").map((entry) => entry.split(":"));

const darker = (hex) =>
  "#" + [1, 3, 5].map((at) => Math.round(parseInt(hex.slice(at, at + 2), 16) * 0.62).toString(16).padStart(2, "0")).join("");

const browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--window-position=0,0", "--window-size=1480,950"] });
for (const [name, hex] of colours) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 } });
  const page = await context.newPage();
  // Before anything paints: the token, and the utilities that carry its value inline.
  await page.addInitScript(
    ([colour, deep]) => {
      const css = `:root{--color-signal:${colour};--color-signal-deep:${deep}}
        .text-signal{color:${colour}!important}.border-signal{border-color:${colour}!important}.bg-signal{background-color:${colour}!important}
        ::selection{background:${colour}}`;
      const add = () => {
        const style = document.createElement("style");
        style.textContent = css;
        document.head.appendChild(style);
      };
      if (document.head) add();
      else new MutationObserver((_, observer) => { if (document.head) { add(); observer.disconnect(); } }).observe(document, { childList: true, subtree: true });
    },
    [hex, darker(hex)],
  );
  const session = await context.newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", { offline: false, latency: 40, downloadThroughput: 260_000, uploadThroughput: 260_000 });
  await page.goto(base, { waitUntil: "commit" });
  const percent = page.locator('[data-testid="loading-percent"]');
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const value = Number(await percent.textContent().catch(() => "0"));
    if (value >= 55) break;
    await page.waitForTimeout(80);
  }
  await page.screenshot({ path: `${out}/${name}-meio.png` });
  await page.waitForSelector('main[data-phase="ready"]', { timeout: 60_000 });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${out}/${name}-pronto.png` });
  console.log(name, hex);
  await context.close();
}
await browser.close();
