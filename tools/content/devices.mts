/**
 * Photographs each piece that is online as a desktop, a tablet and a phone show it:
 *
 *   npm run devices:capture [-- --only=terral,milweb] [--force] [--settle=6000]
 *
 * Opens the piece's own address in the system's Chrome (with the GPU: most of these pages draw
 * in WebGL) at three sizes, waits for the page to settle, and saves what the screen shows into
 * public/portfolio/devices/<slug>-<device>.webp. A piece whose address does not answer gets
 * none, and its panel shows none. Nothing is drawn or retouched: these are screenshots.
 * Look at every one before keeping it (an intro or a consent bar may be all it caught).
 */
import { existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { LIVE_DOWN, getProject } from "../../../milweb/src/data/projects";
import { EXTRAS } from "./extras";
import { FLOORS } from "./floors";

const OUT = path.resolve("public/portfolio/devices");
mkdirSync(OUT, { recursive: true });

const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=")).map(([key, value]) => [key, value ?? "1"]));
const only = args.only ? new Set(args.only.split(",")) : null;
const settle = Number(args.settle ?? 5000);

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

/** The three screens: what the browser is told it is, and how large the picture is kept. */
export const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 }, scale: 1, mobile: false, agent: undefined, keep: { width: 1200, height: 750 } },
  tablet: { viewport: { width: 820, height: 1180 }, scale: 1.5, mobile: true, agent: IPAD, keep: { width: 720, height: 1036 } },
  phone: { viewport: { width: 393, height: 852 }, scale: 2, mobile: true, agent: IPHONE, keep: { width: 480, height: 1040 } },
} as const;

/** Every piece on a floor with an address that answers: the light site's (even one it chooses not to link) and the extras'. */
const pieces: { slug: string; url: string }[] = [];
for (const slug of new Set(Object.values(FLOORS).flat())) {
  const project = getProject(slug);
  const url = project ? (project.live && !LIVE_DOWN.has(slug) ? project.live : null) : (EXTRAS.find((extra) => extra.slug === slug)?.live ?? null);
  if (url && (!only || only.has(slug))) pieces.push({ slug, url });
}

const browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--window-position=0,0", "--window-size=1500,1000"] });
let taken = 0;
for (const { slug, url } of pieces) {
  for (const [device, spec] of Object.entries(DEVICES)) {
    const file = path.join(OUT, `${slug}-${device}.webp`);
    if (existsSync(file) && !args.force) continue;
    const context = await browser.newContext({
      viewport: spec.viewport,
      deviceScaleFactor: spec.scale,
      isMobile: spec.mobile,
      hasTouch: spec.mobile,
      userAgent: spec.agent,
      locale: "pt-BR",
    });
    const page = await context.newPage();
    try {
      await page.goto(url, { waitUntil: "load", timeout: 60_000 });
      await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => {});
      await page.waitForTimeout(settle);
      const shot = await page.screenshot({ type: "png" });
      await sharp(shot).resize(spec.keep.width, spec.keep.height, { fit: "cover", position: "top" }).webp({ quality: 76 }).toFile(file);
      taken += 1;
      console.log(`[devices] ${slug} ${device} ${(statSync(file).size / 1024).toFixed(0)} KB`);
    } catch (error) {
      console.log(`[devices] ${slug} ${device} FAILED: ${(error as Error).message.split("\n")[0]}`);
    }
    await context.close();
  }
}
await browser.close();
console.log(`[devices] ${taken} pictures of ${pieces.length} pieces that are online, in public/portfolio/devices`);
