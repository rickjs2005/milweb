// Studies somebody else's site the way a visitor meets it, on the real GPU:
//   node .audit/ref-site.mjs --url=https://example.com [--out=.audit/ref/name] [--seconds=24]
//   [--every=800] [--size=1440x810] [--mobile]
//   ["--do=wait:1000;click:640,400;key:Enter;hold:ArrowUp:2500;shot:label;text"] runs after the
//   loading strip: click is in CSS pixels, hold keeps a key down, shot saves <out>-label.png,
//   text prints what the page says at that moment, press:KeyM taps a key
// Writes <out>-load-NN.png while the page loads, with what the page says and how many bytes
// have arrived at each frame; then a summary of everything it downloaded.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, "").split("=");
    return [key, value.join("=") || "1"];
  }),
);
if (!args.url) throw new Error("--url= is required");
const out = args.out ?? ".audit/ref/site";
const seconds = Number(args.seconds ?? 24);
const every = Number(args.every ?? 800);
const mobile = args.mobile === "1";
const [width, height] = (args.size ?? (mobile ? "390x844" : "1440x810")).split("x").map(Number);
fs.mkdirSync(path.dirname(out), { recursive: true });

const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  args: ["--window-position=0,0", `--window-size=${width + 40},${height + 140}`, "--autoplay-policy=no-user-gesture-required"],
});
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile,
  hasTouch: mobile,
});
const page = await context.newPage();
const consoleLines = [];
page.on("console", (message) => {
  if (consoleLines.length < 40) consoleLines.push(`[${message.type()}] ${message.text().slice(0, 200)}`);
});
page.on("pageerror", (error) => consoleLines.push(`[pageerror] ${error.message.slice(0, 200)}`));

// Everything it downloads: what, how big on the wire, and when it finished.
const session = await context.newCDPSession(page);
await session.send("Network.enable");
const requests = new Map();
let started = 0;
session.on("Network.responseReceived", ({ requestId, response, type }) => {
  requests.set(requestId, { url: response.url, type, mime: response.mimeType, bytes: 0, done: 0 });
});
session.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
  const entry = requests.get(requestId);
  if (!entry) return;
  entry.bytes = encodedDataLength;
  entry.done = Date.now() - started;
});
const received = () => [...requests.values()].reduce((sum, entry) => sum + entry.bytes, 0);

/** What the page is saying right now: visible text, and what can be pressed. */
const say = () =>
  page.evaluate(() => {
    const visible = (element) => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return box.width > 2 && box.height > 2 && style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0.05;
    };
    const text = (document.body.innerText || "").replace(/\s+/g, " ").trim();
    const controls = [...document.querySelectorAll("button, a[href], [role=button], input, select")]
      .filter(visible)
      .map((element) => (element.innerText || element.getAttribute("aria-label") || element.getAttribute("title") || element.tagName).replace(/\s+/g, " ").trim().slice(0, 40))
      .filter(Boolean);
    return { text, controls: [...new Set(controls)].slice(0, 40) };
  });

started = Date.now();
await page.goto(args.url, { waitUntil: "commit", timeout: 60_000 });

let frame = 0;
let lastText = "";
while (Date.now() - started < seconds * 1000) {
  frame += 1;
  const name = `${out}-load-${String(frame).padStart(2, "0")}.png`;
  await page.screenshot({ path: name }).catch(() => {});
  const state = await say().catch(() => ({ text: "", controls: [] }));
  const changed = state.text !== lastText;
  lastText = state.text;
  console.log(
    `${String(Date.now() - started).padStart(6)} ms  ${path.basename(name)}  ${(received() / 1024).toFixed(0).padStart(6)} KB` +
      (changed ? `  "${state.text.slice(0, 150)}"` : ""),
  );
  await page.waitForTimeout(every);
}

const summary = await page.evaluate(() => {
  const canvases = [...document.querySelectorAll("canvas")].map((canvas) => {
    let kind = "unknown";
    for (const type of ["webgpu", "webgl2", "webgl", "2d"]) {
      try {
        if (canvas.getContext(type)) {
          kind = type;
          break;
        }
      } catch {
        /* a canvas holds one kind of context */
      }
    }
    return `${canvas.width}x${canvas.height} ${kind}`;
  });
  return {
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
    three: window.__THREE__ ?? null,
    webgpu: "gpu" in navigator,
    canvases,
    audio: document.querySelectorAll("audio").length,
  };
});
console.log("\npage:", JSON.stringify(summary));
const state = await say();
console.log("says:", state.text.slice(0, 700));
console.log("controls:", state.controls.join(" | "));

const byType = new Map();
for (const entry of requests.values()) {
  const key = entry.type;
  const group = byType.get(key) ?? { count: 0, bytes: 0 };
  group.count += 1;
  group.bytes += entry.bytes;
  byType.set(key, group);
}
console.log(`\ndownloaded in ${seconds} s: ${(received() / 1024).toFixed(0)} KB in ${requests.size} requests`);
for (const [type, group] of [...byType.entries()].sort((a, b) => b[1].bytes - a[1].bytes)) {
  console.log(`  ${type.padEnd(12)} ${String(group.count).padStart(4)} requests  ${(group.bytes / 1024).toFixed(0).padStart(7)} KB`);
}
console.log("largest:");
for (const entry of [...requests.values()].sort((a, b) => b.bytes - a.bytes).slice(0, 14)) {
  const file = entry.url.split("?")[0].split("/").slice(-2).join("/").slice(-60);
  console.log(`  ${(entry.bytes / 1024).toFixed(0).padStart(7)} KB  at ${String(entry.done).padStart(6)} ms  ${file}`);
}
const last = Math.max(0, ...[...requests.values()].filter((entry) => entry.bytes > 50_000).map((entry) => entry.done));
console.log(`last file over 50 KB finished at ${last} ms`);
if (consoleLines.length > 0) console.log("\nconsole:\n  " + consoleLines.slice(0, 14).join("\n  "));

// Then whatever the caller wants done to it.
for (const step of (args.do ?? "").split(";").filter(Boolean)) {
  const [verb, ...rest] = step.split(":");
  if (verb === "wait") await page.waitForTimeout(Number(rest[0]));
  else if (verb === "click") {
    const [x, y] = rest[0].split(",").map(Number);
    await page.mouse.click(x, y);
  } else if (verb === "clicktext") {
    await page.getByText(rest.join(":"), { exact: false }).first().click({ timeout: 4000 }).catch((error) => console.log("  (no such text)", error.message.split("\n")[0]));
  } else if (verb === "key" || verb === "press") await page.keyboard.press(rest[0]);
  else if (verb === "hold") {
    for (const key of rest[0].split("+")) await page.keyboard.down(key);
    await page.waitForTimeout(Number(rest[1]));
    for (const key of rest[0].split("+")) await page.keyboard.up(key);
  } else if (verb === "down") await page.keyboard.down(rest[0]);
  else if (verb === "up") await page.keyboard.up(rest[0]);
  else if (verb === "drag") {
    const [dx, dy] = rest[0].split(",").map(Number);
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down();
    await page.mouse.move(width / 2 + dx, height / 2 + dy, { steps: 12 });
    await page.mouse.up();
  } else if (verb === "wheel") await page.mouse.wheel(0, Number(rest[0]));
  else if (verb === "shot") {
    await page.screenshot({ path: `${out}-${rest[0]}.png` });
    console.log(`shot ${path.basename(out)}-${rest[0]}.png`);
  } else if (verb === "text") {
    const now = await say();
    console.log(`text: ${now.text.slice(0, 900)}\n  controls: ${now.controls.join(" | ")}`);
  } else console.log("unknown step", step);
}

await browser.close();
