/**
 * The pictures of the Projects floor's stage (22 Dec 2026, Rick's brief "Andar 01, Projetos v2"): what the
 * big panel shows at each step of a work, and the cut-outs that stand before it. Every one is the work's own:
 * a frame of the film of its site, a photograph of its published page, a picture or a video of its own
 * repository. The studies Rick sent with the brief are art direction and are not among them.
 *
 *   node tools/content/stage.mts --sources <folder> [--only=legends-fone-1,milweb-projetos]
 *
 * <folder> holds `fontes/<repo>` (his public repositories, cloned) and `sites/<slug>-NN.jpg` (his published
 * sites photographed down the page; RJjstore run from its repository, one product in its two tones; the car of
 * AUREX MOTORS, his site's own model, in three paints under one light; Mabrouk's page run from its repository,
 * one of its experiences at a time; Legends on a phone; this building's own Projects floor). What a source does not have is left as it was, and said.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const at = process.argv.indexOf("--sources");
const SOURCES = at > 0 ? process.argv[at + 1]! : "";
if (!SOURCES) throw new Error("Say where the sources are: --sources <folder>");
const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice(7).split(",");
/** Whether a picture is asked for on this run: all of them, or those named. */
const wanted = (name: string): boolean => !only || only.includes(name);
const OUT = "public/portfolio/stage";
const FILMS = "public/portfolio/films";
const WIDE = { width: 1280, height: 720 } as const;
mkdirSync(OUT, { recursive: true });

type Frame = { readonly film: string; readonly second: number };
const film = (name: string, second: number): Frame => ({ film: join(FILMS, `${name}.mp4`), second });
const site = (slug: string, step: number): string => join(SOURCES, "sites", `${slug}-${String(step).padStart(2, "0")}.jpg`);
const repo = (path: string): string => join(SOURCES, "fontes", path);

/** What fills the panel, by its name: 16:9, from the top of a page where the source is taller. */
const PANELS: Readonly<Record<string, Frame | string>> = {
  "terral-caparao": film("terral-filme", 10.1),
  "terral-terreiro": film("terral-filme", 17.6),
  "terral-tambor": film("terral-filme", 24.7),
  "terral-moenda": film("terral-filme", 31.8),
  "terral-xicara": film("terral-filme", 40),
  "kavita-drones-resumo": film("kavita-drones-filme", 57.5),
  "kavita-institucional-1": film("kavita-institucional-filme", 2.5),
  "kavita-institucional-2": film("kavita-institucional-filme", 12.5),
  "kavita-institucional-3": film("kavita-institucional-filme", 17.5),
  "kavita-institucional-4": film("kavita-institucional-filme", 27.5),
  "mabrouk-stone-town": join(SOURCES, "sites", "mabrouk-stone-town.png"),
  "mabrouk-prison-island": join(SOURCES, "sites", "mabrouk-prison-island.png"),
  "mabrouk-costa": join(SOURCES, "sites", "mabrouk-costa.png"),
  "debby-tour-passeio": site("debby-tour", 3),
  "debby-tour-transfer": site("debby-tour", 6),
  "ace-0": site("ace-diving-miami", 0),
  "ace-1": site("ace-diving-miami", 2),
  "ace-2": site("ace-diving-miami", 5),
  "ace-3": site("ace-diving-miami", 6),
  "legends-1": site("legends-of-hollywood-tours", 0),
  "legends-2": site("legends-of-hollywood-tours", 6),
  "legends-3": site("legends-of-hollywood-tours", 5),
  "serengeti-1": site("serengeti-wildlife-safaris", 5),
  "serengeti-2": site("serengeti-wildlife-safaris", 6),
  "serengeti-3": site("serengeti-wildlife-safaris", 7),
  "aurex-motors-grafite": join(SOURCES, "sites", "motors-grafite.png"),
  "aurex-motors-glacier": join(SOURCES, "sites", "motors-glacier.png"),
  "aurex-motors-vermelho": join(SOURCES, "sites", "motors-vermelho.png"),
  "milweb-projetos": join(SOURCES, "sites", "milweb-projetos.jpg"),
  "rockverse-1": film("rockverse-filme", 7.5),
  "rockverse-2": film("rockverse-filme", 12.5),
  "rockverse-3": film("rockverse-filme", 32.5),
  "rockverse-4": film("rockverse-filme", 37.5),
  "loja-iphone-vitrine": film("loja-iphone-filme", 15.4),
  "loja-iphone-painel": film("loja-iphone-filme", 32.9),
  "rjjstore-areia": site("rjjstore", 0),
  "rjjstore-branco": site("rjjstore", 1),
  "aurex-timepieces-1": film("aurex-timepieces-filme", 9),
  "aurex-timepieces-2": film("aurex-timepieces-filme", 26.5),
  "aurex-timepieces-3": film("aurex-timepieces-filme", 34.5),
  ...Object.fromEntries([0.6, 5.2, 9.8, 14.4, 19.2, 24.2, 30.4].map((second, index) => [`alva-${index + 1}`, { film: repo("alva-odontologia/public/video/hero-hd.mp4"), second }])),
};

/** A continuous film as a sheet of frames, for a control dragged along it: read at once, whichever way it goes. */
const SHEETS: Readonly<Record<string, { readonly film: string; readonly from: number; readonly to: number; readonly columns: number; readonly rows: number; readonly width: number; readonly height: number }>> = {
  "atelier-vertex-obra": { film: repo("atelier-vertex-v2/public/video/hero-hd.mp4"), from: 0.05, to: 4.9, columns: 4, rows: 4, width: 640, height: 332 },
  "loja-de-iphone-caixa": { film: repo("loja-de-iphone/public/videos/iphone-unboxing.mp4"), from: 5.0, to: 8.7, columns: 8, rows: 2, width: 300, height: 532 },
};

/** A page as a phone shows it: whole, standing on the panel. */
const PHONES: Readonly<Record<string, string>> = Object.fromEntries([1, 2, 3].map((n) => [`legends-fone-${n}`, join(SOURCES, "sites", `legends-fone-${n}.jpg`)]));

/** What stands before the panel, cut out by the work itself. */
const CUTOUTS: Readonly<Record<string, { readonly source: string; readonly width: number }>> = {
  "recorte-drone": { source: "../milweb/public/shots/kavita-drones/t70p.webp", width: 900 },
  "recorte-xicara": { source: repo("terral/public/shot/cutout/cup.webp"), width: 420 },
  "recorte-moedor": { source: repo("terral/public/shot/cutout/grinder.webp"), width: 420 },
  "recorte-concha": { source: repo("terral/public/shot/cutout/scoop.webp"), width: 520 },
  "recorte-conteiner": { source: "../milweb/public/shots/logistics-demo/container.webp", width: 420 },
  "recorte-aviao": { source: "../milweb/public/shots/logistics-demo/plane.webp", width: 420 },
};
/** Pictures of a work that are a part of the scene, not the panel's. */
const FIELDS: Readonly<Record<string, string>> = { "campo-kavita": "../milweb/public/shots/kavita-drones/field.webp" };

const grab = (path: string, second: number, scale: string): Buffer =>
  execFileSync("ffmpeg", ["-v", "error", "-ss", second.toFixed(2), "-i", path, "-frames:v", "1", "-vf", scale, "-f", "image2pipe", "-c:v", "png", "-"], { maxBuffer: 64 * 1024 * 1024 });

let total = 0;
const missing: string[] = [];
const keep = async (name: string, picture: sharp.Sharp, quality = 80) => {
  const path = join(OUT, `${name}.webp`);
  await picture.webp({ quality, effort: 5 }).toFile(path);
  total += statSync(path).size;
};
for (const [name, source] of Object.entries(PANELS)) {
  if (!wanted(name)) continue;
  const path = typeof source === "string" ? source : source.film;
  if (!existsSync(path)) {
    missing.push(name);
    continue;
  }
  await keep(name, sharp(typeof source === "string" ? path : grab(path, source.second, "scale=1280:-2")).resize({ ...WIDE, fit: "cover", position: "top" }));
}
for (const [name, { film: path, from, to, columns, rows, width, height }] of Object.entries(SHEETS)) {
  if (!wanted(name)) continue;
  if (!existsSync(path)) {
    missing.push(name);
    continue;
  }
  const count = columns * rows;
  const cells = Array.from({ length: count }, (_, index) => ({ input: grab(path, from + ((to - from) * index) / (count - 1), `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`), left: (index % columns) * width, top: Math.floor(index / columns) * height }));
  await keep(name, sharp({ create: { width: columns * width, height: rows * height, channels: 3, background: "#000" } }).composite(cells), 74);
}
for (const [name, source] of Object.entries(PHONES)) {
  if (!wanted(name)) continue;
  if (existsSync(source)) await keep(name, sharp(source).resize({ width: 480 }), 78);
  else missing.push(name);
}
for (const [name, { source, width }] of Object.entries(CUTOUTS)) {
  if (!wanted(name)) continue;
  if (existsSync(source)) await keep(name, sharp(source).trim({ threshold: 4 }).resize({ width, withoutEnlargement: true }), 84);
  else missing.push(name);
}
for (const [name, source] of Object.entries(FIELDS)) {
  if (!wanted(name)) continue;
  if (existsSync(source)) await keep(name, sharp(source).resize({ width: 1160, withoutEnlargement: true }), 76);
  else missing.push(name);
}
console.log(`stage: ${(total / 1024).toFixed(0)} KB in ${OUT}${missing.length > 0 ? ` · without a source here: ${missing.join(", ")}` : ""}`);
