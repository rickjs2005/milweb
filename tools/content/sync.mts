/**
 * Brings the portfolio's content from the light site (projetos/milweb) into the headquarters:
 *
 *   npm run content:sync
 *
 * The light site stays the one place where a project is written, in its three languages. This
 * copies what each floor of the building shows — texts into src/data/portfolio.json, pictures
 * and clips into public/portfolio/ — so nothing is typed twice and nothing can drift apart.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { LIVE_DOWN, NO_EXTERNAL, getProject } from "../../../milweb/src/data/projects";
import { SOCIAL } from "../../../milweb/src/data/social";
import { buildProjectGuide } from "../../../milweb/src/data/project-guide";
import { DELIVERABLES, FAIR_PRICE, FAQ, LAB, LAB_PAGE, PROCESS, PROFILE, TECH, UI } from "../../../milweb/src/lib/content";
import { extraBySlug } from "./extras";
import { EXTRA_FILMS, FACTS, LIGHT_SECTION, ONE_TAKE, SECTIONS, SKILL, WALKS, type Walk } from "./films";
import { FEATURED, FILM_POSTERS, FLOORS, PROJECT_FILMS, UNOFFICIAL } from "./floors";

const SITE_PUBLIC = path.resolve("../milweb/public");
const MEDIA = path.resolve("public/portfolio");
mkdirSync(MEDIA, { recursive: true });

let pictures = 0;
let bytes = 0;

/** Resizes a picture into public/portfolio. `source` is a path under the light site's public folder, or an absolute one. */
async function picture(source: string | undefined | null, name: string): Promise<string | null> {
  if (!source) return null;
  // The light site names its pictures from its public folder ("/shots/x.webp"), which Windows
  // would take for a path from the root of the drive: its own folder is looked in first.
  const inSite = path.join(SITE_PUBLIC, source);
  const from = existsSync(inSite) ? inSite : source;
  if (!existsSync(from)) return null;
  const to = path.join(MEDIA, `${name}.webp`);
  await sharp(from).resize(960, 600, { fit: "cover", position: "top" }).webp({ quality: 74 }).toFile(to);
  pictures += 1;
  bytes += statSync(to).size;
  return `/portfolio/${name}.webp`;
}

const FILMS = path.join(MEDIA, "films");
mkdirSync(FILMS, { recursive: true });

/** Runs one of the tools the films are made with (ffmpeg, ffprobe), and says plainly when it is not there. */
function run(tool: string, args: readonly string[]): string {
  const done = spawnSync(tool, args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (done.error) throw new Error(`[content] ${tool} is needed for the films of the media floor: ${done.error.message}`);
  if (done.status !== 0) throw new Error(`[content] ${tool} failed: ${done.stderr.slice(-400)}`);
  return done.stdout;
}

/**
 * A film as a page streams it: as tall as a phone shows it (960 lines), at the rate it was made
 * at (60 frames a second at most: a screen shows no more), its sound kept, and its index at the
 * head of the file so it starts before it has all come. Made again only when the source is newer
 * than the one made from it.
 */
function encodeFilm(from: string, to: string): void {
  // Made again when the source is newer, or is another file than the one it was made from (a
  // film whose source changed to an older file — a version with its song made days before).
  mkdirSync(EDIT_CACHE, { recursive: true });
  const stamp = path.join(EDIT_CACHE, `${path.basename(to, ".mp4")}.from`);
  const mark = `${from}|${statSync(from).size}`;
  const sameSource = !existsSync(stamp) || readFileSync(stamp, "utf8") === mark;
  if (existsSync(to) && statSync(to).mtimeMs >= statSync(from).mtimeMs && sameSource) {
    if (!existsSync(stamp)) writeFileSync(stamp, mark);
    return;
  }
  encodeAgain(from, to);
  writeFileSync(stamp, mark);
}

function encodeAgain(from: string, to: string): void {
  const source = measureFilm(from);
  const faster = source.fps > 60;
  // A film made wide (the channel's long talks) keeps its shape, 540 lines tall. A long film is
  // squeezed harder: what it shows is talk and drawings, and it would otherwise weigh tens of MB.
  const wide = source.width > source.height;
  const long = source.duration > 90;
  const quality = long ? ["-crf", wide ? "28" : "26", "-maxrate", wide ? "1200k" : "1800k", "-bufsize", wide ? "2400k" : "3600k"] : ["-crf", "24", "-maxrate", "3M", "-bufsize", "6M"];
  run("ffmpeg", [
    "-v", "error", "-y", "-i", from,
    "-vf", `scale=${wide ? "960:540" : "540:960"}:flags=lanczos${faster ? ",fps=60" : ""}`,
    "-c:v", "libx264", "-preset", source.duration > 180 ? "medium" : "slow", ...quality,
    "-pix_fmt", "yuv420p", "-profile:v", "high",
    "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart",
    to,
  ]);
}

interface FilmMeasure {
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly frames: number;
  /** Seconds. */
  readonly duration: number;
  readonly sound: boolean;
}

/** What a film is, as its file says: how many frames a second, how many in all, how long, and whether it has sound. */
function measureFilm(file: string): FilmMeasure {
  const said = JSON.parse(run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,r_frame_rate,nb_frames,duration,width,height:format=duration", "-of", "json", file])) as {
    streams: { codec_type: string; r_frame_rate: string; nb_frames?: string; duration?: string; width?: number; height?: number }[];
    format: { duration: string };
  };
  const picture = said.streams.find((stream) => stream.codec_type === "video");
  if (!picture) throw new Error(`[content] ${file} has no picture`);
  const [top, bottom] = picture.r_frame_rate.split("/").map(Number);
  const fps = Math.round((top ?? 0) / (bottom || 1));
  // How long its picture is (its sound may run a frame or two past it).
  const duration = Math.round(Number(picture.duration ?? said.format.duration) * 1000) / 1000;
  const frames = Number(picture.nb_frames) || Math.round(duration * fps);
  const track = said.streams.some((stream) => stream.codec_type === "audio");
  return { width: picture.width ?? 0, height: picture.height ?? 0, fps, frames, duration, sound: track && !silentTrack(file) };
}

/**
 * Whether a film's sound track is silence: some come out of their renderer with a track that
 * holds nothing (the song is laid on in the app that posts them). The room says "no sound" of
 * those, as of a film with no track at all.
 */
function silentTrack(file: string): boolean {
  const done = spawnSync("ffmpeg", ["-v", "info", "-nostats", "-i", file, "-map", "0:a:0", "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  const loudest = /max_volume:\s*(-?[\d.]+|-inf) dB/.exec(done.stderr ?? "")?.[1];
  return loudest === undefined || loudest === "-inf" || Number(loudest) < -60;
}

/** How many times a second a film's colour is measured, for the light its screen throws on the floor. */
const TINT_RATE = 3;

/**
 * The colour of a film as it goes, measured here once rather than read off the screen while it
 * plays: the whole picture averaged, TINT_RATE times a second, as six hex figures each.
 */
function filmTint(file: string): { rate: number; colours: string } {
  const done = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `fps=${TINT_RATE},scale=1:1:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], {
    maxBuffer: 4 * 1024 * 1024,
  });
  if (done.status !== 0) throw new Error(`[content] ffmpeg could not measure ${file}: ${done.stderr.toString().slice(-300)}`);
  return { rate: TINT_RATE, colours: Buffer.from(done.stdout).toString("hex") };
}

/** What the cinema's far board draws of a film as its editor's timeline shows it: where it cuts, and how loud it is as it goes. */
interface FilmEdit {
  /** Seconds at which the picture cuts to another shot. */
  readonly cuts: number[];
  /** Its loudness in WAVE_COLUMNS columns, one base-36 figure each (0 silence … z full); "" for a film without sound. */
  readonly wave: string;
}

/** How sharp a change of picture must be to count as a cut (FFmpeg's scene score, 0 to 1). */
const CUT_SCORE = 0.3;
/** Two changes closer than this are one cut (a flash, a whip pan). */
const CUT_GAP = 0.25;
/** How many columns the sound is measured in, and the quietest level that still shows (dB under full). */
const WAVE_COLUMNS = 240;
const WAVE_FLOOR = 48;
/** Where those measures are kept between two runs: a ten-minute film takes a while to measure. */
const EDIT_CACHE = path.resolve("node_modules/.cache/hq-films");

/**
 * Where a film cuts and how loud it is, measured from its file: the cuts are the frames FFmpeg
 * scores as a change of scene (on a small copy of the picture), the sound its loudness (RMS) in
 * WAVE_COLUMNS stretches, from WAVE_FLOOR dB under full up to full. Kept until the film changes.
 */
function filmEdit(file: string, sound: boolean): FilmEdit {
  mkdirSync(EDIT_CACHE, { recursive: true });
  const kept = path.join(EDIT_CACHE, `${path.basename(file, ".mp4")}.json`);
  const looked = (edit: FilmEdit): FilmEdit => (ONE_TAKE.includes(path.basename(file, ".mp4")) ? { ...edit, cuts: [] } : edit);
  if (existsSync(kept) && statSync(kept).mtimeMs >= statSync(file).mtimeMs) return looked(JSON.parse(readFileSync(kept, "utf8")) as FilmEdit);
  const scenes = run("ffmpeg", ["-v", "error", "-i", file, "-an", "-vf", `scale=160:-2,select='gt(scene,${CUT_SCORE})',metadata=print:file=-`, "-f", "null", "-"]);
  const cuts: number[] = [];
  for (const [, at] of scenes.matchAll(/pts_time:([\d.]+)/g)) {
    const time = Math.round(Number(at) * 100) / 100;
    if (time > 0 && (cuts.length === 0 || time - cuts[cuts.length - 1]! >= CUT_GAP)) cuts.push(time);
  }
  let wave = "";
  if (sound) {
    const pcm = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], { maxBuffer: 64 * 1024 * 1024 });
    if (pcm.status !== 0) throw new Error(`[content] ffmpeg could not hear ${file}: ${pcm.stderr.toString().slice(-300)}`);
    const samples = new Int16Array(pcm.stdout.buffer, pcm.stdout.byteOffset, Math.floor(pcm.stdout.length / 2));
    const per = Math.max(1, Math.floor(samples.length / WAVE_COLUMNS));
    for (let column = 0; column < WAVE_COLUMNS; column += 1) {
      let sum = 0;
      const from = column * per;
      const to = Math.min(samples.length, from + per);
      for (let at = from; at < to; at += 1) sum += (samples[at]! / 32768) ** 2;
      const rms = to > from ? Math.sqrt(sum / (to - from)) : 0;
      const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
      const level = Math.max(0, Math.min(35, Math.round(((db + WAVE_FLOOR) / WAVE_FLOOR) * 35)));
      wave += level.toString(36);
    }
  }
  const edit = { cuts, wave };
  writeFileSync(kept, JSON.stringify(edit));
  return looked(edit);
}

/** A loudness as one base-36 figure, from WAVE_FLOOR dB under full (0) up to full (z). */
const figure = (level: number) => Math.max(0, Math.min(35, Math.round(level * 35))).toString(36);

/** The frames of a walked film's excerpt: how many, how large each, how many to a row (a wide film's, an upright one's). */
const SHEET = { frames: 48, wide: { cell: [400, 225], columns: 6 }, upright: { cell: [225, 400], columns: 12 } } as const;
/** How many columns the excerpt's trace is measured in. */
const TRACE_COLUMNS = 320;

/**
 * A film that can be walked through (films.ts, WALKS): its excerpt as one sheet of SHEET.frames frames,
 * evenly through it, each from the middle of its share; the frame the main screen rests on; and the
 * trace that runs along the floor — its loudness, or, for a film with no sound, how much its picture
 * changes from frame to frame (FFmpeg's scene score, summed): measured both, and called what it is.
 */
function walkOf(walk: Walk) {
  const clip = media.find((candidate) => candidate.slug === walk.slug);
  if (!clip?.video) {
    console.warn(`[content] "${walk.slug}" is not on the media floor: it cannot be walked through`);
    return null;
  }
  const page = path.join(MEDIA, "..", clip.video);
  const master = walk.source ? path.resolve("..", walk.source) : page;
  const from = existsSync(master) ? master : page;
  const length = walk.to - walk.from;
  const { cell, columns } = clip.wide ? SHEET.wide : SHEET.upright;
  const rows = SHEET.frames / columns;
  const sheet = path.join(FILMS, `${walk.slug}-walk.webp`);
  const still = path.join(FILMS, `${walk.slug}-still.webp`);
  const kept = path.join(EDIT_CACHE, `${walk.slug}.walk.json`);
  const stamp = `${from}|${statSync(from).size}|${walk.from}|${walk.to}|${walk.still}|${SHEET.frames}|${cell.join("x")}|${TRACE_COLUMNS}`;
  const before = existsSync(kept) ? (JSON.parse(readFileSync(kept, "utf8")) as { stamp: string; trace: string }) : null;
  let trace = before?.trace ?? "";
  if (before?.stamp !== stamp || !existsSync(sheet) || !existsSync(still)) {
    const grab = (args: readonly string[]) => {
      const done = spawnSync("ffmpeg", ["-v", "error", ...args, "-f", "image2pipe", "-vcodec", "png", "-"], { maxBuffer: 64 * 1024 * 1024 });
      if (done.status !== 0 || done.stdout.length === 0) throw new Error(`[content] no frames of ${walk.slug}: ${done.stderr.toString().slice(-300)}`);
      return done.stdout;
    };
    const step = length / SHEET.frames;
    const tiles = grab(["-ss", String(walk.from + step / 2), "-t", String(length), "-i", from, "-vf", `fps=${SHEET.frames}/${length}:round=down:start_time=0,scale=${cell[0]}:${cell[1]}:flags=lanczos,tile=${columns}x${rows}`, "-frames:v", "1"]);
    pending.push(sharp(tiles).webp({ quality: 74 }).toFile(sheet));
    const picture_ = grab(["-ss", String(walk.still), "-i", from, "-frames:v", "1"]);
    pending.push(sharp(picture_).resize(clip.wide ? 1600 : 810, clip.wide ? 900 : 1440, { fit: "cover", withoutEnlargement: true }).webp({ quality: 82 }).toFile(still));
    trace = clip.sound ? loudnessOf(page, walk) : motionOf(page, walk);
    mkdirSync(EDIT_CACHE, { recursive: true });
    writeFileSync(kept, JSON.stringify({ stamp, trace }));
  }
  pictures += 2;
  return { slug: walk.slug, from: walk.from, to: walk.to, sheet: `/portfolio/films/${walk.slug}-walk.webp`, still: `/portfolio/films/${walk.slug}-still.webp`, frames: SHEET.frames, columns, rows, trace, traces: clip.sound ? "sound" : "motion", cuts: walk.cuts };
}
/** The pictures of the walked films still being written. */
const pending: Promise<unknown>[] = [];

/** How loud an excerpt is as it goes. */
function loudnessOf(file: string, { from, to }: Walk): string {
  const pcm = spawnSync("ffmpeg", ["-v", "error", "-ss", String(from), "-t", String(to - from), "-i", file, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], { maxBuffer: 64 * 1024 * 1024 });
  if (pcm.status !== 0) throw new Error(`[content] ffmpeg could not hear ${file}: ${pcm.stderr.toString().slice(-300)}`);
  const samples = new Int16Array(pcm.stdout.buffer, pcm.stdout.byteOffset, Math.floor(pcm.stdout.length / 2));
  const per = Math.max(1, Math.floor(samples.length / TRACE_COLUMNS));
  let trace = "";
  for (let column = 0; column < TRACE_COLUMNS; column += 1) {
    let sum = 0;
    for (let at = column * per; at < Math.min(samples.length, (column + 1) * per); at += 1) sum += (samples[at]! / 32768) ** 2;
    const db = sum > 0 ? 20 * Math.log10(Math.sqrt(sum / per)) : -Infinity;
    trace += figure((db + WAVE_FLOOR) / WAVE_FLOOR);
  }
  return trace;
}

/** How much an excerpt's picture changes as it goes: FFmpeg's scene score of each frame against the one before, summed in each column, the most of them full. */
function motionOf(file: string, { from, to }: Walk): string {
  const said = run("ffmpeg", ["-v", "error", "-ss", String(from), "-t", String(to - from), "-i", file, "-an", "-vf", "scale=320:-2,select='gte(scene,0)',metadata=print:file=-", "-f", "null", "-"]);
  const sums = new Array<number>(TRACE_COLUMNS).fill(0);
  let time = 0;
  for (const line of said.split(/\r?\n/)) {
    const at = /pts_time:([\d.]+)/.exec(line)?.[1];
    if (at !== undefined) time = Number(at);
    const score = /scene_score=([\d.]+)/.exec(line)?.[1];
    if (score !== undefined) sums[Math.min(TRACE_COLUMNS - 1, Math.floor((time / (to - from)) * TRACE_COLUMNS))]! += Number(score);
  }
  // Its square root: the small moves of a scroll show beside its leaps.
  const most = Math.max(...sums, 1e-6);
  return sums.map((sum) => figure(Math.sqrt(sum / most))).join("");
}

/**
 * A film's poster, upright as the film is: the light site's own, or — where FILM_POSTERS says so,
 * or `at` for a film the light site does not show — a frame of the film itself, from that far into it.
 */
async function poster(source: string | null, film: string, name: string, at = FILM_POSTERS[name]): Promise<string | null> {
  const to = path.join(FILMS, `${name}-poster.webp`);
  let from: string | Buffer = source ? path.join(SITE_PUBLIC, source) : "";
  // In the film's own shape: a film made wide has a wide poster (the Content Wall turns its screen for it).
  const shape = existsSync(film) ? measureFilm(film) : null;
  const wide = shape !== null && shape.width > shape.height;
  if (at !== undefined && shape) {
    const { duration } = shape;
    const frame = spawnSync("ffmpeg", ["-v", "error", "-ss", String(duration * at), "-i", film, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], {
      maxBuffer: 32 * 1024 * 1024,
    });
    if (frame.status === 0 && frame.stdout.length > 0) from = frame.stdout;
  }
  if (typeof from === "string" && !existsSync(from)) return null;
  await sharp(from).resize(wide ? 960 : 540, wide ? 540 : 960, { fit: "cover" }).webp({ quality: 80 }).toFile(to);
  pictures += 1;
  bytes += statSync(to).size;
  return `/portfolio/films/${name}-poster.webp`;
}

/**
 * The frames that tell what a film goes through (films.ts, `moments`): taken from the film the site
 * plays, small, each with its second, so that whoever picks one lands on that very picture.
 */
async function momentsOf(film: string, name: string, at: readonly number[], closeUp?: readonly [number, number, number, number]): Promise<{ at: number; image: string }[]> {
  const shown: { at: number; image: string }[] = [];
  for (const [index, second] of at.entries()) {
    const frame = spawnSync("ffmpeg", ["-v", "error", "-ss", String(second), "-i", film, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], { maxBuffer: 32 * 1024 * 1024 });
    if (frame.status !== 0 || frame.stdout.length === 0) throw new Error(`[content] no frame of ${name} at ${second} s`);
    const file = `${name}-m${index + 1}.webp`;
    const picture_ = sharp(frame.stdout);
    if (closeUp) {
      const { width = 960, height = 540 } = await picture_.metadata();
      const [x, y, w, h] = closeUp;
      picture_.extract({ left: Math.round(x * width), top: Math.round(y * height), width: Math.round(w * width), height: Math.round(h * height) });
    }
    await picture_.resize(384, 216, { fit: "cover" }).webp({ quality: 74 }).toFile(path.join(FILMS, file));
    pictures += 1;
    bytes += statSync(path.join(FILMS, file)).size;
    shown.push({ at: second, image: `/portfolio/films/${file}` });
  }
  return shown;
}

type Words = { pt: string; en: string; es: string };

/** The words, at the end of a part of a status, that say the piece is on the air. */
const ON_AIR = / ?(no ar|live|en línea)$/i;

/**
 * What the light site says a piece is. Where it says the piece is live and the address has
 * stopped answering (LIVE_DOWN), those words are left out: the rest — whose project it is, what
 * kind of thing — stays.
 */
function statusOf(slug: string, status: Words | undefined): Words | null {
  if (!status) return null;
  if (!LIVE_DOWN.has(slug)) return status;
  const cut = (text: string) =>
    text
      .split(" · ")
      .map((part) => part.trim().replace(ON_AIR, ""))
      .filter((part) => part.length > 0)
      .join(" · ");
  const kept = { pt: cut(status.pt), en: cut(status.en), es: cut(status.es) };
  return kept.pt && kept.en && kept.es ? kept : null;
}

/** How many more pictures of a piece its panel shows, beyond the one on the wall. */
const MORE_PICTURES = 3;

const EXTRA_PICTURES = path.resolve("tools/content/extras/pictures");
const DEVICE_PICTURES = path.resolve("public/portfolio/devices");

/**
 * The piece as a desktop, a tablet and a phone show it: what `npm run devices:capture`
 * photographed of its live address. Null for a piece that was not online then.
 */
function devicesOf(slug: string) {
  const at = (device: string) => (existsSync(path.join(DEVICE_PICTURES, `${slug}-${device}.webp`)) ? `/portfolio/devices/${slug}-${device}.webp` : null);
  const devices = { desktop: at("desktop"), tablet: at("tablet"), phone: at("phone") };
  return devices.desktop || devices.tablet || devices.phone ? devices : null;
}

/** A piece the light site has no page for: what its repository says of itself (extras.ts). */
async function extra(slug: string) {
  const piece = extraBySlug(slug);
  if (!piece) throw new Error(`content:sync — neither the light site nor extras.ts has a piece "${slug}"`);
  const devices = devicesOf(slug);
  const image = piece.picture
    ? await picture(path.join(EXTRA_PICTURES, piece.picture), slug)
    : // Its picture is its live address, as a desktop shows it.
      await picture(devices?.desktop ? path.resolve("public", `.${devices.desktop}`) : null, slug);
  return {
    slug,
    // The light site has no page for it: nothing here leads there.
    page: false,
    title: piece.title,
    kind: null,
    year: piece.year,
    client: null,
    status: piece.status,
    note: null,
    metric: null,
    tagline: piece.tagline,
    summary: piece.summary,
    problem: null,
    result: null,
    stack: [...piece.stack],
    live: piece.live,
    image,
    highlights: [],
    gallery: [],
    unofficial: piece.unofficial,
    films: [...(PROJECT_FILMS[slug] ?? [])],
    featured: slug === FEATURED,
    devices,
  };
}

async function work(slug: string) {
  const project = getProject(slug);
  // The light site goes first; a piece it has no page for is written from its repository.
  if (!project) return extra(slug);
  // More of the piece than its first screen: the light site's own extra screens, each with
  // what it says is on it, and the few lines it sums the making up in.
  const study = project.caseStudy;
  const gallery: { image: string; alt: Words }[] = [];
  for (const [index, shot] of (study?.gallery ?? []).slice(0, MORE_PICTURES).entries()) {
    const image = await picture(shot.src, `${slug}-${index + 2}`);
    if (image) gallery.push({ image, alt: shot.alt });
  }
  const reachable = project.live && !LIVE_DOWN.has(slug) && !NO_EXTERNAL.has(slug);
  return {
    slug,
    page: true,
    title: project.title,
    kind: project.displayType ?? null,
    year: project.year ?? null,
    client: project.clientWork ? (project.clientName ?? true) : null,
    // What the light site says the piece is — delivered, a proposal, a demo, a study — and, where
    // it has one, the caveat it puts under it (a demo made for a real company is not that
    // company's site). Said here as it is said there: a wall never makes a demo look delivered.
    status: statusOf(slug, project.status),
    note: project.note ?? null,
    // The one line it sums the piece up in.
    metric: project.metric ?? null,
    tagline: project.tagline,
    summary: null,
    problem: project.problem,
    result: project.result,
    stack: project.stack.slice(0, 6),
    // Only addresses that answer: a dead link on a wall is worse than none.
    live: reachable ? project.live : null,
    image: await picture(project.image, slug),
    highlights: (study?.highlights ?? []).map(({ label, detail }) => ({ label, detail })),
    gallery,
    // A fan's or an independent concept about somebody else's brand: the wall says so.
    unofficial: UNOFFICIAL.has(slug),
    // The films of the media floor that show it, and whether it is the floor's featured project.
    films: [...(PROJECT_FILMS[slug] ?? [])],
    featured: slug === FEATURED,
    devices: devicesOf(slug),
  };
}

const floors: Record<string, unknown> = {};
for (const [floor, slugs] of Object.entries(FLOORS)) {
  // The featured project hangs first on the Projects floor, in front of the lifts, wherever the list has it.
  const hung = floor === "projects" && (slugs as readonly string[]).includes(FEATURED) ? [FEATURED, ...slugs.filter((slug) => slug !== FEATURED)] : [...slugs];
  floors[floor] = await Promise.all(hung.map(work));
}

/** What the Central Audiovisual says of a film (films.ts: FACTS): every film of the room has it. */
function factsOf(slug: string) {
  const facts = FACTS[slug];
  if (!facts) throw new Error(`[content] "${slug}" has no facts in tools/content/films.ts (FACTS): what it is for, what it was made for, its day`);
  return { objective: facts.objective, madeFor: facts.madeFor, posted: facts.posted, date: facts.date };
}

// The media floor: the films made in code, as the light site's lab shows them. They are films
// for a phone, upright, and the building plays the light site's whole version of each — the one
// with its sound — made lighter for a page to stream (encodeFilm). Each is measured as it comes
// out (its rate, its frames, its length): the room counts its frames as it plays.
const media = [];
for (const clip of LAB) {
  const name = path.basename(clip.src, ".mp4");
  const whole = path.join(SITE_PUBLIC, clip.full);
  const from = existsSync(whole) ? whole : path.join(SITE_PUBLIC, clip.src);
  let video: string | null = null;
  let measure: FilmMeasure | null = null;
  let tint: { rate: number; colours: string } | null = null;
  let edit: FilmEdit = { cuts: [], wave: "" };
  if (existsSync(from)) {
    const to = path.join(FILMS, `${name}.mp4`);
    encodeFilm(from, to);
    bytes += statSync(to).size;
    video = `/portfolio/films/${name}.mp4`;
    measure = measureFilm(to);
    tint = filmTint(to);
    edit = filmEdit(to, measure.sound);
  }
  media.push({
    slug: name,
    title: clip.title,
    description: clip.desc,
    tags: clip.tags.map((tag) => (typeof tag === "string" ? { pt: tag, en: tag, es: tag } : tag)),
    image: await poster(clip.poster, from, name),
    video,
    fps: measure?.fps ?? null,
    frames: measure?.frames ?? null,
    duration: measure?.duration ?? null,
    sound: measure?.sound ?? false,
    tint,
    ...edit,
    unofficial: false,
    section: LIGHT_SECTION,
    brand: null,
    ...factsOf(name),
    wide: measure ? measure.width > measure.height : false,
  });
}

// After them, films of Rick's own that the light site does not show (films.ts), made lighter the
// same way. Where the source is not on this machine, the film made from it before is kept; where
// neither is, the film is left out rather than hung without a picture.
for (const film of EXTRA_FILMS) {
  // Under projetos/, or (written "~/…") under the home folder: Downloads, Videos, OneDrive.
  const from = film.source.startsWith("~/") ? path.join(homedir(), film.source.slice(2)) : path.resolve("..", film.source);
  const to = path.join(FILMS, `${film.slug}.mp4`);
  if (existsSync(from)) encodeFilm(from, to);
  else if (!existsSync(to)) {
    console.warn(`[content] ${film.source} is not on this machine: "${film.title.en}" is left out of the media floor`);
    continue;
  }
  bytes += statSync(to).size;
  const measure = measureFilm(to);
  media.push({
    slug: film.slug,
    title: film.title,
    description: film.description,
    tags: film.tags.map((tag) => ({ pt: tag, en: tag, es: tag })),
    image: await poster(null, to, film.slug, film.poster),
    video: `/portfolio/films/${film.slug}.mp4`,
    fps: measure.fps,
    frames: measure.frames,
    duration: measure.duration,
    sound: measure.sound,
    tint: filmTint(to),
    ...filmEdit(to, measure.sound),
    unofficial: film.unofficial,
    section: film.section,
    brand: film.brand,
    ...factsOf(film.slug),
    wide: measure.width > measure.height,
    ...(film.moments ? { moments: await momentsOf(to, film.slug, film.moments, film.closeUp) } : {}),
  });
}

// A project's films are films of the room: one that is not here is a mistake in floors.ts.
for (const [slug, films] of Object.entries(PROJECT_FILMS)) {
  for (const film of films) if (!media.some((clip) => clip.slug === film)) throw new Error(`[content] ${slug}: the film "${film}" is not on the media floor`);
}

// The programme in its parts, in their order (films.ts: SECTIONS), each part in the order its
// films came above: the light site's first, then the list of films.ts.
media.sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section));

// Every film of the room in one picture (made for the video wall of 15 Dec 2026, Rick: "do outro lado poderia ser igual
// aquela tela jornal nacional com monte imagens passando"): three frames of every film of the
// room, upright (a film made wide shows its middle, filling the cell), in one picture the wall's
// screens read from. Made again only when the films changed.
const WALL = { cell: [108, 192] as const, frames: 3, columns: 18, at: [0.22, 0.5, 0.78] as const };
async function wallAtlas(): Promise<{ atlas: string; columns: number; rows: number; frames: number; order: string[] } | null> {
  const films = media.filter((clip) => clip.video);
  if (films.length === 0) return null;
  const [cw, ch] = WALL.cell;
  const rows = Math.ceil((films.length * WALL.frames) / WALL.columns);
  const to = path.join(FILMS, "wall-atlas.webp");
  const stampFile = path.join(EDIT_CACHE, "wall-atlas.from");
  const stamp = films.map((clip) => `${clip.slug}:${statSync(path.join(MEDIA, "..", clip.video!)).size}`).join("|") + `|${WALL.cell.join("x")}|${WALL.at.join(",")}|cover`;
  const order = films.map((clip) => clip.slug);
  const result = { atlas: "/portfolio/films/wall-atlas.webp", columns: WALL.columns, rows, frames: WALL.frames, order };
  if (existsSync(to) && existsSync(stampFile) && readFileSync(stampFile, "utf8") === stamp) {
    bytes += statSync(to).size;
    return result;
  }
  const cells: { input: Buffer; left: number; top: number }[] = [];
  for (const [index, clip] of films.entries()) {
    const file = path.join(MEDIA, "..", clip.video!);
    const duration = clip.duration ?? measureFilm(file).duration;
    for (const [frame, at] of WALL.at.entries()) {
      const grab = spawnSync("ffmpeg", ["-v", "error", "-ss", String(duration * at), "-i", file, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], { maxBuffer: 32 * 1024 * 1024 });
      if (grab.status !== 0 || grab.stdout.length === 0) throw new Error(`[content] no frame of ${clip.slug} at ${at}`);
      const picture = await sharp(grab.stdout)
        .resize(cw, ch, { fit: "cover" })
        .png()
        .toBuffer();
      const cell = index * WALL.frames + frame;
      cells.push({ input: picture, left: (cell % WALL.columns) * cw, top: Math.floor(cell / WALL.columns) * ch });
    }
  }
  await sharp({ create: { width: WALL.columns * cw, height: rows * ch, channels: 3, background: { r: 0, g: 0, b: 0 } } })
    .composite(cells)
    .webp({ quality: 72 })
    .toFile(to);
  mkdirSync(EDIT_CACHE, { recursive: true });
  writeFileSync(stampFile, stamp);
  bytes += statSync(to).size;
  return result;
}
const videoWall = await wallAtlas();
const walks = WALKS.map(walkOf).filter((walk) => walk !== null);
await Promise.all(pending);

// Rick's own picture, for the office's panel: the one the light site already shows.
let avatar: string | null = null;
if (existsSync(path.join(SITE_PUBLIC, "avatar.png"))) {
  copyFileSync(path.join(SITE_PUBLIC, "avatar.png"), path.join(MEDIA, "avatar.png"));
  avatar = "/portfolio/avatar.png";
}

// What Rick answers in the office's lounge, to the questions somebody asks before hiring: the
// light site's own words, taken whole — its questions and answers, the line under "how I price
// your project", and what its project guide says of arranging a project. A question the light
// site does not answer is null here, and the lounge says so instead of answering: nothing
// commercial is ever written in this project.
const said = (question: RegExp) => FAQ.find(({ q }) => question.test(q.pt))?.a ?? null;
const guide = { pt: buildProjectGuide("pt").copy, en: buildProjectGuide("en").copy, es: buildProjectGuide("es").copy };
const answers = {
  time: said(/quanto tempo/i),
  tech: said(/tecnologias/i),
  budget: FAIR_PRICE.sub,
  payment: said(/pagamento/i),
  support: said(/suporte/i),
  // The light site says there are maintenance plans; it does not say how they work.
  maintenance: null,
  hire: { pt: guide.pt.callA, en: guide.en.callA, es: guide.es.callA },
  // What it says of a question that depends on the project.
  unanswered: { pt: guide.pt.noAnswer, en: guide.en.noAnswer, es: guide.es.noAnswer },
};

const portfolio = {
  $comment: "Generated by tools/content/sync.mts from the light site (projetos/milweb). Do not edit by hand: run npm run content:sync.",
  // What the light site calls the parts of a case that the panels here show too.
  labels: { built: UI.labels.howItWasBuilt, more: UI.labels.gallery },
  floors: { ...floors, media },
  // What the light site's page of these films says of them, and its call under them.
  films: {
    title: LAB_PAGE.title,
    highlight: LAB_PAGE.titleHighlight,
    sub: LAB_PAGE.sub,
    madeWith: LAB_PAGE.madeWith,
    call: { title: LAB_PAGE.ctaTitle, message: LAB_PAGE.ctaWhats, button: LAB_PAGE.ctaButton },
    // The skill they are made with, as its own repository describes it.
    skill: SKILL,
    // The video wall's picture: three frames of each film, in `order`, row after row.
    wall: videoWall,
    // The films that can be walked through on the room's floor (films.ts: WALKS), the first the one it opens on.
    walks,
  },
  office: {
    headline: PROFILE.headline ?? null,
    role: PROFILE.role,
    subtitle: PROFILE.subtitle,
    location: PROFILE.location,
    email: PROFILE.email,
    whatsapp: PROFILE.whatsapp,
    github: PROFILE.github,
    linkedin: PROFILE.linkedin,
    // The other networks, where the light site has an address for them: one it has not got is
    // null here too, and whatever would lead to it stays shut. None is ever made up.
    instagram: (SOCIAL as Record<string, string | null>).instagram ?? null,
    youtube: (SOCIAL as Record<string, string | null>).youtube ?? null,
    avatar,
    deliverables: DELIVERABLES.map(({ title, desc }) => ({ title, description: desc })),
    process: PROCESS.map(({ n, title, desc }) => ({ n, title, description: desc })),
    technologies: TECH.map(({ group, items }) => ({ group, items })),
    answers,
    // What the light site puts where somebody decides: its call, and the guarantees it lists
    // there — each one already offered, none a price or a testimonial. And who is being hired.
    call: { title: UI.cta.title, sub: UI.cta.sub },
    trust: Object.values(UI.trust),
    about: { title: UI.sections.aboutTitle, body: UI.sections.aboutBody },
  },
};

writeFileSync("src/data/portfolio.json", JSON.stringify(portfolio, null, 2) + "\n");
const count = Object.values(portfolio.floors).reduce((sum, list) => sum + (list as unknown[]).length, 0);
console.log(`[content] ${count} pieces on four floors, ${pictures} pictures, ${(bytes / 1_048_576).toFixed(1)} MB in public/portfolio`);
for (const [floor, list] of Object.entries(portfolio.floors)) {
  console.log(`  ${floor.padEnd(9)} ${(list as { title: unknown; slug: string }[]).map((item) => item.slug).join(", ")}`);
}
