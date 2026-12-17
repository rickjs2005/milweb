// Measures the building's sound without a loudspeaker: node .audit/audio-probe.mjs [--check] [--write]
//
//   --write   records the levels measured now in .audit/audio-levels.json (after a deliberate change)
//   --check   fails if any level has moved more than 1.5 dB from that record, or is not a number
//
// Every sound of the site is made by code (src/game/audio/voices.ts). This bundles those
// functions, renders each one in a browser's OfflineAudioContext through the same trims the
// engine uses, and prints its peak and RMS level in dB under full scale. It also writes each
// one as a WAV into .audit/audio/, and a half-minute walk from the plaza to a floor
// (walkthrough.wav), so a person can listen to what the numbers describe.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build } from "vite";

const root = resolve(".");
const out = resolve(".audit/audio");
mkdirSync(out, { recursive: true });

const bundle = await build({
  root,
  logLevel: "silent",
  configFile: false,
  resolve: { alias: { "@": resolve("src") } },
  build: {
    write: false,
    minify: false,
    lib: { entry: resolve(".audit/audio-entry.ts"), formats: ["iife"], name: "HQ" },
  },
});
const code = (Array.isArray(bundle) ? bundle[0] : bundle).output[0].code;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.on("pageerror", (error) => console.log("[pageerror]", error.message));
await page.setContent("<!doctype html><title>audio probe</title>");
await page.addScriptTag({ content: code });

const results = await page.evaluate(async () => {
  const HQ = window.HQ;
  const RATE = 48000;

  /** Renders `seconds` of whatever `stage` builds, and measures it. */
  async function render(name, seconds, stage, measureFrom = 0) {
    const ctx = new OfflineAudioContext(2, Math.ceil(RATE * seconds), RATE);
    const bank = HQ.createNoiseBank(ctx);
    await stage(ctx, bank);
    const buffer = await ctx.startRendering();
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    let peak = 0;
    let sum = 0;
    let count = 0;
    for (let i = Math.floor(measureFrom * RATE); i < left.length; i += 1) {
      const a = Math.abs(left[i]);
      const b = Math.abs(right[i]);
      if (a > peak) peak = a;
      if (b > peak) peak = b;
      sum += left[i] * left[i] + right[i] * right[i];
      count += 2;
    }
    const db = (value) => (value > 0 ? 20 * Math.log10(value) : -Infinity);
    // 16-bit WAV, so anybody can open it.
    const frames = left.length;
    const wav = new DataView(new ArrayBuffer(44 + frames * 4));
    const text = (offset, value) => [...value].forEach((char, i) => wav.setUint8(offset + i, char.charCodeAt(0)));
    text(0, "RIFF");
    wav.setUint32(4, 36 + frames * 4, true);
    text(8, "WAVEfmt ");
    wav.setUint32(16, 16, true);
    wav.setUint16(20, 1, true);
    wav.setUint16(22, 2, true);
    wav.setUint32(24, RATE, true);
    wav.setUint32(28, RATE * 4, true);
    wav.setUint16(32, 4, true);
    wav.setUint16(34, 16, true);
    text(36, "data");
    wav.setUint32(40, frames * 4, true);
    for (let i = 0; i < frames; i += 1) {
      wav.setInt16(44 + i * 4, Math.max(-1, Math.min(1, left[i])) * 32767, true);
      wav.setInt16(46 + i * 4, Math.max(-1, Math.min(1, right[i])) * 32767, true);
    }
    let binary = "";
    const bytes = new Uint8Array(wav.buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { name, seconds, peak: db(peak), rms: db(Math.sqrt(sum / Math.max(1, count))), wav: btoa(binary) };
  }

  const trimmed = (ctx, value, to = ctx.destination) => {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const { TRIM } = HQ;
  const rows = [];

  // The beds, each alone at its full level, measured after it has settled.
  const beds = { city: HQ.cityBed, wind: HQ.windBed, room: HQ.roomBed, water: HQ.waterBed };
  for (const [layer, make] of Object.entries(beds)) {
    rows.push(await render(`bed-${layer}`, 8, (ctx, bank) => make(ctx, trimmed(ctx, TRIM.layers[layer]), bank), 2));
  }
  rows.push(await render("bed-hum", 6, (ctx) => HQ.humBed(ctx, trimmed(ctx, TRIM.layers.hum)), 1));
  rows.push(
    await render("car", 7, (ctx, bank) => HQ.passingCar(ctx, trimmed(ctx, TRIM.car), 0.2, bank, 1, 1)),
  );

  for (const surface of ["wet-stone", "stone", "cabin"]) {
    for (const gait of ["walk", "run"]) {
      rows.push(
        await render(`step-${surface}-${gait}`, 0.5, (ctx, bank) =>
          HQ.footstep(ctx, trimmed(ctx, TRIM.step), 0.02, bank, { gait, surface, variation: 0.5, side: 1 }),
        ),
      );
    }
  }
  for (const kind of ["entrance", "lift"]) {
    for (const opening of [true, false]) {
      rows.push(
        await render(`door-${kind}-${opening ? "open" : "shut"}`, 2, (ctx, bank) =>
          HQ.doorSlide(ctx, trimmed(ctx, TRIM.door), 0.05, bank, { kind, opening, level: 1 }),
        ),
      );
    }
  }
  // The signal: the note of each stop, lobby first.
  for (const stop of [0, 3, 5]) {
    rows.push(await render(`signal-stop-${stop}`, 2, (ctx) => HQ.liftArrival(ctx, trimmed(ctx, TRIM.signal), 0.05, stop)));
  }
  rows.push(await render("signal-fifth", 2.4, (ctx) => HQ.signalFifth(ctx, trimmed(ctx, TRIM.ui), 0.05)));
  rows.push(await render("signal-confirm", 2, (ctx) => HQ.signal(ctx, trimmed(ctx, TRIM.ui), 0.05, HQ.STOP_NOTES[0], 0.3)));
  rows.push(
    await render(
      "motor-up",
      4,
      (ctx, bank) => {
        const motor = HQ.liftMotor(ctx, trimmed(ctx, TRIM.motor), 0.05, bank, true);
        motor.glide(0.5, 1);
        motor.glide(1, 2);
        motor.stop(3.2);
      },
      1,
    ),
  );
  rows.push(await render("ui-tick", 0.3, (ctx, bank) => HQ.uiTick(ctx, trimmed(ctx, TRIM.ui), 0.02, bank)));
  rows.push(await render("arrival", 3.6, (ctx, bank) => HQ.arrival(ctx, trimmed(ctx, TRIM.arrival), 0.05, bank)));

  // A walk: going in, across the plaza, through the doors, across the lobby, into a lift, up.
  rows.push(
    await render("walkthrough", 34, (ctx, bank) => {
      const master = trimmed(ctx, 0.9);
      const effects = trimmed(ctx, 1, master);
      const room = (seconds, seed, send, from, to) => {
        const convolver = ctx.createConvolver();
        convolver.buffer = HQ.impulseResponse(ctx, seconds, seed);
        convolver.connect(trimmed(ctx, 0.5, master));
        const gate = ctx.createGain();
        gate.gain.setValueAtTime(0, 0);
        gate.gain.setValueAtTime(send, from);
        gate.gain.setValueAtTime(0, to);
        effects.connect(gate).connect(convolver);
      };
      room(0.75, 23, 0.04, 0, 12);
      room(2.2, 11, 0.4, 12, 22);
      room(0.28, 37, 0.3, 22, 34);

      const layer = (make, trim, points) => {
        const node = trimmed(ctx, 0, master);
        node.gain.setValueAtTime(0, 0);
        for (const [time, level] of points) node.gain.setTargetAtTime(level * trim, time, 0.55);
        make(ctx, node, bank);
      };
      layer(HQ.cityBed, TRIM.layers.city, [[0.3, 1], [12, 0.1], [22, 0]]);
      layer(HQ.windBed, TRIM.layers.wind, [[0.3, 0.7], [10, 0.15], [12, 0]]);
      layer(HQ.roomBed, TRIM.layers.room, [[12, 0.8], [22, 0.35]]);
      layer((context, node) => HQ.humBed(context, node), TRIM.layers.hum, [[22, 0.5]]);

      HQ.arrival(ctx, trimmed(ctx, TRIM.arrival, master), 0.05, bank);
      HQ.passingCar(ctx, trimmed(ctx, TRIM.car, master), 3, bank, 1, 0.9);
      const steps = (from, to, every, gait, surface) => {
        let side = 1;
        for (let time = from, i = 0; time < to; time += every, i += 1) {
          side = -side;
          const variation = (Math.sin(i * 12.9898 + from) * 43758.5453) % 1;
          HQ.footstep(ctx, trimmed(ctx, TRIM.step, effects), time, bank, { gait, surface, variation: Math.abs(variation), side });
        }
      };
      steps(3.2, 9.6, 0.36, "run", "wet-stone");
      HQ.doorSlide(ctx, trimmed(ctx, TRIM.door, effects), 9.4, bank, { kind: "entrance", opening: true, level: 1 });
      steps(10, 20.5, 0.52, "walk", "stone");
      HQ.doorSlide(ctx, trimmed(ctx, TRIM.door, effects), 13.2, bank, { kind: "entrance", opening: false, level: 0.5 });
      HQ.doorSlide(ctx, trimmed(ctx, TRIM.door, effects), 19.6, bank, { kind: "lift", opening: true, level: 1 });
      steps(21, 22.6, 0.52, "walk", "cabin");
      HQ.doorSlide(ctx, trimmed(ctx, TRIM.door, effects), 23.2, bank, { kind: "lift", opening: false, level: 1 });
      const motor = HQ.liftMotor(ctx, trimmed(ctx, TRIM.motor, effects), 24.2, bank, true);
      for (let i = 1; i <= 8; i += 1) motor.glide(i / 8, 24.2 + i * 0.45);
      motor.stop(28.2);
      HQ.liftArrival(ctx, trimmed(ctx, TRIM.signal, effects), 28.6, 3);
      HQ.doorSlide(ctx, trimmed(ctx, TRIM.door, effects), 29.4, bank, { kind: "lift", opening: true, level: 1 });
      steps(30.6, 33.4, 0.52, "walk", "stone");
    }),
  );
  return rows;
});
await browser.close();

const pad = (value) => (Number.isFinite(value) ? value.toFixed(1).padStart(6) : "  -inf");
console.log("sound".padEnd(26), "  peak    rms   (dB under full scale)");
for (const row of results) {
  writeFileSync(`${out}/${row.name}.wav`, Buffer.from(row.wav, "base64"));
  console.log(row.name.padEnd(26), pad(row.peak), pad(row.rms));
}
console.log(`\n${results.length} files in ${out}`);

// The record: what each sound measured the last time somebody set it on purpose.
const recordPath = resolve(".audit/audio-levels.json");
const measured = Object.fromEntries(
  results.map((row) => [row.name, { peak: Number(row.peak.toFixed(1)), rms: Number(row.rms.toFixed(1)) }]),
);
if (process.argv.includes("--write")) {
  writeFileSync(recordPath, `${JSON.stringify(measured, null, 2)}\n`);
  console.log(`levels recorded in ${recordPath}`);
}
if (process.argv.includes("--check")) {
  if (!existsSync(recordPath)) {
    console.error("no record to check against: run with --write first");
    process.exit(1);
  }
  const record = JSON.parse(readFileSync(recordPath, "utf8"));
  const TOLERANCE = 1.5;
  const problems = [];
  for (const [name, level] of Object.entries(measured)) {
    const was = record[name];
    if (!Number.isFinite(level.peak) || !Number.isFinite(level.rms)) problems.push(`${name}: silent or not a number`);
    else if (!was) problems.push(`${name}: not in the record`);
    else if (Math.abs(level.peak - was.peak) > TOLERANCE || Math.abs(level.rms - was.rms) > TOLERANCE) {
      problems.push(`${name}: peak ${was.peak} -> ${level.peak}, rms ${was.rms} -> ${level.rms}`);
    }
  }
  for (const name of Object.keys(record)) if (!(name in measured)) problems.push(`${name}: recorded, no longer rendered`);
  if (problems.length > 0) {
    console.error(`\n${problems.length} level(s) off the record by more than ${TOLERANCE} dB:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`every level within ${TOLERANCE} dB of the record`);
}
