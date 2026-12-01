// Mede as cores que um site realmente usa, para estudar referências de marca:
//   node .audit/brand-palettes.mjs [--set=agencies] [--out=.audit/ref/brands] [--wait=6000]
// Para cada site: captura da primeira tela, e o que o DOM diz — as cores de fundo por área ocupada,
// as de texto por quantidade de letras, e os acentos (cores saturadas em botões, links e ícones).
import fs from "node:fs";
import { chromium } from "@playwright/test";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, "").split("=");
    return [key, value.join("=") || "1"];
  }),
);
const out = args.out ?? ".audit/ref/brands";
const wait = Number(args.wait ?? 6000);
fs.mkdirSync(out, { recursive: true });

const SITES = {
  nvidia: "https://www.nvidia.com/",
  tesla: "https://www.tesla.com/",
  spacex: "https://www.spacex.com/",
  meta: "https://about.meta.com/",
  amazon: "https://www.aboutamazon.com/",
  anthropic: "https://www.anthropic.com/",
  openai: "https://openai.com/",
  xai: "https://x.ai/",
  google: "https://about.google/",
  apple: "https://www.apple.com/",
};

const AGENCIES = {
  pentagram: "https://www.pentagram.com/",
  wolffolins: "https://www.wolffolins.com/",
  collins: "https://www.collins.co/",
  koto: "https://koto.studio/",
  instrument: "https://www.instrument.com/",
  locomotive: "https://locomotive.ca/",
  activetheory: "https://activetheory.net/",
  basicagency: "https://basicagency.com/",
};
const chosen = args.set === "agencies" ? AGENCIES : SITES;

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--window-size=1440,900"] });
const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });

for (const [name, url] of Object.entries(chosen)) {
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForTimeout(wait);
    // Fecha o aviso de cookies, se houver, para não pintar a captura.
    for (const label of ["Accept all", "Accept All", "Accept", "Aceitar", "Reject all", "Reject All", "Got it", "I agree"]) {
      const button = page.getByRole("button", { name: label, exact: false }).first();
      if (await button.isVisible().catch(() => false)) {
        await button.click({ timeout: 1500 }).catch(() => {});
        break;
      }
    }
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/${name}.png` });
    const data = await page.evaluate(() => {
      const parse = (css) => {
        const m = css.match(/rgba?\(([^)]+)\)/);
        if (!m) return null;
        const [r, g, b, a = 1] = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);
        return a < 0.4 ? null : [r, g, b];
      };
      const hex = ([r, g, b]) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
      const sat = ([r, g, b]) => {
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        return max === 0 ? 0 : (max - min) / max;
      };
      const bg = new Map(), text = new Map(), accent = new Map();
      const bump = (map, key, n) => map.set(key, (map.get(key) ?? 0) + n);
      for (const el of document.querySelectorAll("body *")) {
        const box = el.getBoundingClientRect();
        if (box.width < 4 || box.height < 4 || box.bottom < 0 || box.top > innerHeight * 1.6) continue;
        const style = getComputedStyle(el);
        if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) < 0.2) continue;
        const area = Math.min(box.width, innerWidth) * Math.min(box.height, innerHeight);
        const back = parse(style.backgroundColor);
        if (back) {
          bump(bg, hex(back), area);
          if (sat(back) > 0.45 && area < innerWidth * innerHeight * 0.5) bump(accent, hex(back), Math.max(40, area / 20));
        }
        if (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
          const fore = parse(style.color);
          if (fore) {
            const letters = [...el.childNodes].filter((n) => n.nodeType === 3).reduce((s, n) => s + n.textContent.trim().length, 0);
            bump(text, hex(fore), letters);
            if (sat(fore) > 0.45 && (el.tagName === "A" || el.tagName === "BUTTON")) bump(accent, hex(fore), letters * 20);
          }
        }
        const fill = el.tagName === "svg" || el.tagName === "path" ? parse(style.fill) : null;
        if (fill && sat(fill) > 0.45) bump(accent, hex(fill), 60);
      }
      const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([c]) => c);
      return { bg: top(bg, 4), text: top(text, 3), accent: top(accent, 4), title: document.title.slice(0, 70) };
    });
    console.log(`${name.padEnd(10)} fundo ${data.bg.join(" ")} | texto ${data.text.join(" ")} | acentos ${data.accent.join(" ") || "—"}`);
  } catch (error) {
    console.log(`${name.padEnd(10)} FALHOU: ${String(error.message).split("\n")[0]}`);
  } finally {
    await page.close();
  }
}
await browser.close();
