// What a first visit downloads from a production server: node .audit/bundle.mjs [base]
// Loads the page in headless Chromium and lists transferred JS/CSS/font/asset bytes,
// split into "before the 3D chunk" and "the 3D experience".
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3211";
const browser = await chromium.launch();
const page = await browser.newPage();
const client = await page.context().newCDPSession(page);
await client.send("Network.enable");

const requests = new Map();
client.on("Network.responseReceived", ({ requestId, response }) => {
  const headers = Object.fromEntries(Object.entries(response.headers).map(([key, value]) => [key.toLowerCase(), value]));
  requests.set(requestId, { url: response.url, type: response.mimeType, cache: headers["cache-control"] ?? "" });
});
client.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
  const entry = requests.get(requestId);
  if (entry) entry.bytes = encodedDataLength;
});

await page.goto(`${base}/?quality=high`);
await page.waitForSelector('main[data-phase="ready"]', { timeout: 120_000 });
await page.waitForTimeout(500);

const rows = [...requests.values()].filter((entry) => entry.bytes !== undefined);
const kb = (bytes) => `${(bytes / 1024).toFixed(0).padStart(6)} KB`;
const sum = (list) => list.reduce((total, entry) => total + entry.bytes, 0);
const group = (label, test) => {
  const list = rows.filter(test);
  console.log(`${label.padEnd(26)} ${kb(sum(list))}  (${list.length} requests)`);
  return list;
};

const js = group("JavaScript (all)", (entry) => entry.type.includes("javascript"));
group("CSS", (entry) => entry.type.includes("css"));
group("Fonts", (entry) => entry.type.includes("font"));
const models = group("3D assets (/models)", (entry) => entry.url.includes("/models/"));
group("Planet maps (/textures)", (entry) => entry.url.includes("/textures/"));
group(
  "HTML + other",
  (entry) => !/javascript|css|font/.test(entry.type) && !entry.url.includes("/models/") && !entry.url.includes("/textures/"),
);
console.log(`${"Total transferred".padEnd(26)} ${kb(sum(rows))}`);

console.log("\nLargest JS chunks:");
for (const entry of [...js].sort((a, b) => b.bytes - a.bytes).slice(0, 5)) {
  console.log(`  ${kb(entry.bytes)}  ${new URL(entry.url).pathname.split("/").pop()}`);
}
console.log("\n3D assets and their cache headers:");
for (const entry of models) {
  console.log(`  ${kb(entry.bytes)}  ${new URL(entry.url).pathname.split("/").pop()}  [${entry.cache}]`);
}
await browser.close();
