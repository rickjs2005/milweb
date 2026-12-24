import type { Gait } from "./steps";
import type { Surface } from "./soundscape";

/**
 * Every sound of the building, made here: nothing is recorded and nothing is downloaded. Each
 * voice is a function that builds a small Web Audio graph on whatever context it is given and
 * plays it into the node it is given — a live context in the site, an offline one in the probe
 * that measures them (`node .audit/audio-probe.mjs`), which is how their levels were set
 * without anybody having to trust their ears on a laptop loudspeaker.
 *
 * The palette, like the picture's: dark, dry and short. Filtered noise for everything that is
 * air or stone, low sines for everything that has weight, and one clear tone — the lift's
 * chime — where the building speaks.
 */
export type Ctx = BaseAudioContext;

export interface NoiseBank {
  /** Flat: clicks, hiss. */
  readonly white: AudioBuffer;
  /** Equal energy per octave: air, movement. */
  readonly pink: AudioBuffer;
  /** Falling 6 dB per octave: distance, mass. */
  readonly brown: AudioBuffer;
}

/** A repeatable 0..1 generator: the probe renders the same sound every time. */
function mulberry(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Two seconds of each colour of noise, made once per context and looped by everybody. It is
 * made inside the visitor's first gesture, so it is kept short: looped noise this long has no
 * rhythm an ear can find.
 */
export function createNoiseBank(ctx: Ctx): NoiseBank {
  const length = Math.floor(ctx.sampleRate * 2);
  const random = mulberry(20261130);
  const buffer = (fill: (data: Float32Array) => void) => {
    const made = ctx.createBuffer(1, length, ctx.sampleRate);
    fill(made.getChannelData(0));
    return made;
  };
  const white = buffer((data) => {
    for (let i = 0; i < length; i += 1) data[i] = random() * 2 - 1;
  });
  // Paul Kellet's filter: white in, pink out, to within a twentieth of a decibel.
  const pink = buffer((data) => {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const w = random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  });
  const brown = buffer((data) => {
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      last = (last + 0.02 * (random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
  });
  return { white, pink, brown };
}

/** A decaying burst of noise: the room's answer to anything sharp. `seconds` is its length. */
export function impulseResponse(ctx: Ctx, seconds: number, seed: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const made = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const random = mulberry(seed + channel * 7919);
    const data = made.getChannelData(channel);
    // Sixty decibels down by the end, one small multiplication at a time, with the first few
    // milliseconds held back: a wall is never at the listener's ear.
    const fall = Math.pow(10, -3 / length);
    const onset = ctx.sampleRate * 0.004;
    let level = 1;
    for (let i = 0; i < length; i += 1) {
      data[i] = (random() * 2 - 1) * level * Math.min(1, i / onset);
      level *= fall;
    }
  }
  return made;
}

// ---------------------------------------------------------------------------------- helpers

function noise(ctx: Ctx, buffer: AudioBuffer, at: number, seconds: number, offset = 0): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start(at, offset % buffer.duration);
  source.stop(at + seconds);
  return source;
}

function filter(ctx: Ctx, type: BiquadFilterType, frequency: number, q = 0.707): BiquadFilterNode {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  return node;
}

function gain(ctx: Ctx, value = 0): GainNode {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
}

/** Up in `attack` seconds, then down to nothing in `decay`: the shape of anything struck. */
function strike(param: AudioParam, at: number, peak: number, attack: number, decay: number): void {
  param.setValueAtTime(0.0001, at);
  param.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  param.exponentialRampToValueAtTime(0.0001, at + attack + decay);
}

/** Up, held, down: the shape of anything that slides or passes. */
function swell(param: AudioParam, at: number, peak: number, rise: number, hold: number, fall: number): void {
  param.setValueAtTime(0.0001, at);
  param.linearRampToValueAtTime(peak, at + rise);
  param.setValueAtTime(peak, at + rise + hold);
  param.linearRampToValueAtTime(0.0001, at + rise + hold + fall);
}

function tone(ctx: Ctx, type: OscillatorType, frequency: number, at: number, seconds: number): OscillatorNode {
  const oscillator = ctx.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, at);
  oscillator.start(at);
  oscillator.stop(at + seconds);
  return oscillator;
}

function pan(ctx: Ctx, value: number): StereoPannerNode {
  const node = ctx.createStereoPanner();
  node.pan.value = value;
  return node;
}

// ------------------------------------------------------------------------------------ steps

export interface StepOptions {
  gait: Gait;
  surface: Surface;
  /** 0..1, different for every step: no two feet land quite alike. */
  variation: number;
  /** -1 the left foot, 1 the right. */
  side: number;
}

const TREAD: Record<Surface, { click: number; q: number; decay: number; body: number }> = {
  // Wet paving: a brighter slap, and the film of water giving way after it.
  "wet-stone": { click: 1850, q: 0.9, decay: 0.07, body: 100 },
  // Honed stone indoors: a dry, lower tap.
  stone: { click: 1300, q: 1.1, decay: 0.055, body: 92 },
  // The cabin's floor is stone on a steel tray: the tap rings a little.
  cabin: { click: 920, q: 2.6, decay: 0.09, body: 84 },
};

/** One foot landing. @returns its length */
export function footstep(ctx: Ctx, out: AudioNode, at: number, bank: NoiseBank, options: StepOptions): number {
  const tread = TREAD[options.surface];
  const level = (options.gait === "run" ? 0.3 : 0.2) * (0.82 + 0.36 * options.variation);
  const place = pan(ctx, options.side * 0.09);
  place.connect(out);

  // The sole on the surface.
  const click = gain(ctx);
  strike(click.gain, at, level, 0.002, tread.decay);
  noise(ctx, bank.white, at, 0.3, options.variation * 3.1)
    .connect(filter(ctx, "bandpass", tread.click * (0.9 + 0.24 * options.variation), tread.q))
    .connect(click)
    .connect(place);

  // The weight behind it.
  const body = gain(ctx);
  strike(body.gain, at, level * 0.85, 0.004, 0.1);
  const thud = tone(ctx, "sine", tread.body + 12 * options.variation, at, 0.3);
  thud.frequency.exponentialRampToValueAtTime(tread.body * 0.56, at + 0.08);
  thud.connect(body).connect(place);

  if (options.surface === "wet-stone") {
    const wet = gain(ctx);
    strike(wet.gain, at + 0.004, level * 0.3, 0.004, 0.16);
    noise(ctx, bank.white, at, 0.3, options.variation * 1.7 + 1).connect(filter(ctx, "highpass", 5200)).connect(wet).connect(place);
  }
  return 0.32;
}

// ------------------------------------------------------------------------------------ doors

export interface DoorOptions {
  /** The glass leaves of the entrance, or the steel leaves of a lift. */
  kind: "entrance" | "lift";
  opening: boolean;
  /** 0..1: how near the listener is. */
  level: number;
}

/** A pair of leaves sliding, and the soft stop at the end of their travel. @returns its length */
export function doorSlide(ctx: Ctx, out: AudioNode, at: number, bank: NoiseBank, options: DoorOptions): number {
  const entrance = options.kind === "entrance";
  const seconds = entrance ? 1.5 : 0.85;
  const level = (entrance ? 0.5 : 0.42) * options.level;
  const [low, high] = entrance ? [380, 820] : [620, 1250];

  // Air and rollers: a band of noise that rises as the leaves part and falls as they meet.
  const run = filter(ctx, "bandpass", options.opening ? low : high, 1.4);
  run.frequency.setValueAtTime(options.opening ? low : high, at);
  run.frequency.linearRampToValueAtTime(options.opening ? high : low, at + seconds);
  const air = gain(ctx);
  swell(air.gain, at, level, 0.12, seconds - 0.37, 0.25);
  noise(ctx, bank.pink, at, seconds + 0.05, 0.6).connect(run).connect(air).connect(out);

  // The drive.
  const drive = gain(ctx);
  swell(drive.gain, at, level * 0.16, 0.12, seconds - 0.37, 0.25);
  tone(ctx, "triangle", entrance ? 92 : 140, at, seconds + 0.05).connect(drive).connect(out);

  // The stop: leaves against their buffers.
  const stop = at + seconds - 0.06;
  const bump = gain(ctx);
  strike(bump.gain, stop, level * 0.5, 0.004, 0.09);
  const knock = tone(ctx, "sine", 150, stop, 0.2);
  knock.frequency.exponentialRampToValueAtTime(88, stop + 0.08);
  knock.connect(bump).connect(out);
  return seconds + 0.15;
}

/** A latch let go: a short metallic click, two strikes close together. @returns its length */
export function latch(ctx: Ctx, out: AudioNode, at: number, bank: NoiseBank, level = 1): number {
  for (const [delay, frequency, strength] of [[0, 2600, 0.5], [0.045, 1800, 0.35]] as const) {
    const ring = filter(ctx, "bandpass", frequency, 9);
    const hit = gain(ctx);
    strike(hit.gain, at + delay, strength * level, 0.002, 0.05);
    noise(ctx, bank.white, at + delay, 0.07, 1).connect(ring).connect(hit).connect(out);
  }
  const body = gain(ctx);
  strike(body.gain, at, 0.18 * level, 0.002, 0.08);
  const knock = tone(ctx, "sine", 420, at, 0.12);
  knock.frequency.exponentialRampToValueAtTime(260, at + 0.06);
  knock.connect(body).connect(out);
  return 0.2;
}

/**
 * A pencil drawn across paper (the atelier's first arrival, its line drawing itself on the floor):
 * a long scratch of filtered noise whose grain comes and goes with the hand's pressure, a few
 * short strokes in it. Soft: it is under everything else. @returns its length
 */
export function pencil(ctx: Ctx, out: AudioNode, at: number, bank: NoiseBank, length = 2.2, level = 1): number {
  const grain = filter(ctx, "bandpass", 3400, 1.4);
  const paper = filter(ctx, "highpass", 900, 0.7);
  const pressure = gain(ctx);
  pressure.gain.setValueAtTime(0, at);
  // The hand presses and eases off as the line goes: four strokes in the one line.
  const strokes = 4;
  for (let i = 0; i < strokes; i += 1) {
    const start = at + (i / strokes) * length;
    const end = start + length / strokes;
    pressure.gain.linearRampToValueAtTime(0.06 * level, start + 0.06);
    pressure.gain.linearRampToValueAtTime(0.035 * level, (start + end) / 2);
    pressure.gain.linearRampToValueAtTime(0.012 * level, end - 0.02);
  }
  pressure.gain.linearRampToValueAtTime(0, at + length + 0.05);
  noise(ctx, bank.white, at, length + 0.1, 1).connect(grain).connect(paper).connect(pressure).connect(out);
  return length + 0.1;
}

// ------------------------------------------------------------------------------------- lift

/**
 * The stops of the lifts as notes: a pentatonic scale from the lobby up to the office. Whoever
 * rides hears where they have arrived before the doors open — and nobody has to know why.
 */
export const STOP_NOTES: readonly number[] = [587.33, 659.25, 739.99, 880, 987.77, 1174.66];

/**
 * The signal: the one tuned sound of the building, as the orange is its one colour. A struck
 * tone with two overtones, clear and short. It is kept for what is active: the lift arriving,
 * a choice made, the conversation with Rick about to start. @returns its length
 */
export function signal(ctx: Ctx, out: AudioNode, at: number, frequency: number, level = 1): number {
  const PARTIALS: readonly (readonly [ratio: number, level: number, decay: number])[] = [
    [1, 1, 1.5],
    [2, 0.3, 0.8],
    [3.01, 0.1, 0.45],
  ];
  for (const [ratio, partial, decay] of PARTIALS) {
    const envelope = gain(ctx);
    strike(envelope.gain, at, 0.3 * level * partial, 0.004, decay);
    tone(ctx, "sine", frequency * ratio, at, decay + 0.1).connect(envelope).connect(out);
  }
  return 1.6;
}

/** The lift has arrived at a stop (0 is the lobby): that stop's note. @returns its length */
export function liftArrival(ctx: Ctx, out: AudioNode, at: number, stop: number): number {
  return signal(ctx, out, at, STOP_NOTES[Math.max(0, Math.min(STOP_NOTES.length - 1, stop))]!);
}

/** The signal as an interval, a rising fifth: used once, where the visit turns into a conversation. */
export function signalFifth(ctx: Ctx, out: AudioNode, at: number): number {
  signal(ctx, out, at, STOP_NOTES[0]!, 0.7);
  return 0.24 + signal(ctx, out, at + 0.24, STOP_NOTES[3]!, 0.7);
}

/**
 * The machine run at the Lab's pit, and the disc of the black hole it makes: a hum that rises
 * with the coils while the points leave the ring (`hum` seconds), a moment with nothing in it as
 * they close on the sight (`gap`), and then, as the disc comes out, a low, soft, short swell — a
 * deep note with a slow beat in it, its octave and fifth so that a small loudspeaker has
 * something of it, and a breath of dark noise. Nothing is struck: it is felt more than heard.
 * With no hum and no gap it is the swell alone. @returns its length
 */
export function discSwell(ctx: Ctx, out: AudioNode, at: number, bank: NoiseBank, hum = 0, gap = 0): number {
  const RISE = 0.55;
  const HOLD = 0.25;
  const FALL = 1.15;
  const lead = Math.max(0, hum) + Math.max(0, gap);
  const seconds = lead + RISE + HOLD + FALL;
  if (hum > 0) {
    // The coils: a fifth that climbs a tone, through a filter that opens as it does, cut short before the dark.
    const drive = gain(ctx);
    drive.gain.setValueAtTime(0.0001, at);
    drive.gain.linearRampToValueAtTime(0.16, at + hum);
    drive.gain.linearRampToValueAtTime(0.0001, at + hum + Math.min(0.09, Math.max(0.03, gap * 0.4)));
    const open = filter(ctx, "lowpass", 220);
    open.frequency.setValueAtTime(220, at);
    open.frequency.linearRampToValueAtTime(620, at + hum);
    open.connect(drive).connect(out);
    for (const [frequency, level] of [[82.4, 1], [123.5, 0.5], [164.8, 0.22]] as const) {
      const part = gain(ctx, level);
      const voice = tone(ctx, "triangle", frequency, at, hum + 0.12);
      voice.frequency.linearRampToValueAtTime(frequency * 1.122, at + hum);
      voice.connect(part).connect(open);
    }
  }
  const from = at + lead;
  const PARTIALS: readonly (readonly [frequency: number, level: number])[] = [
    [55, 1],
    [55.6, 0.6],
    [110.3, 0.42],
    [164.8, 0.16],
  ];
  const body = gain(ctx);
  swell(body.gain, from, 0.4, RISE, HOLD, FALL);
  body.connect(out);
  for (const [frequency, level] of PARTIALS) {
    const part = gain(ctx, level);
    tone(ctx, "sine", frequency, from, RISE + HOLD + FALL + 0.05).connect(part).connect(body);
  }
  const breath = gain(ctx);
  swell(breath.gain, from, 0.18, RISE, HOLD, FALL * 0.7);
  noise(ctx, bank.brown, from, RISE + HOLD + FALL).connect(filter(ctx, "lowpass", 190)).connect(breath).connect(out);
  return seconds;
}

export interface Sustained {
  /** Fades it out over `fade` seconds from `at` and releases it. */
  stop(at: number, fade?: number): void;
}

/** A sustained sound whose pitch says how far something has got. */
export interface Motor extends Sustained {
  /** `progress` is 0..1: how much of the ride is done. */
  glide(progress: number, at: number): void;
}

/** Where the machine's note starts, and how far it climbs or sinks over a whole ride, in hertz. */
const MOTOR = { rest: 46, climb: 14, sink: -9 };

/**
 * The machine behind the cabin wall, for as long as a ride lasts. Its pitch is not on a clock:
 * it climbs or sinks as far as the ride has really got (see `glide`).
 */
export function liftMotor(ctx: Ctx, out: AudioNode, at: number, bank: NoiseBank, up: boolean): Motor {
  const far = 3600;
  const level = gain(ctx);
  level.gain.setValueAtTime(0.0001, at);
  level.gain.linearRampToValueAtTime(1, at + 0.6);
  level.connect(out);

  const motor = tone(ctx, "sawtooth", MOTOR.rest, at, far);
  motor.connect(filter(ctx, "lowpass", 170, 0.7)).connect(gain(ctx, 0.3)).connect(level);
  const octave = tone(ctx, "sine", MOTOR.rest * 2, at, far);
  octave.connect(gain(ctx, 0.12)).connect(level);
  const air = noise(ctx, bank.brown, at, far, 1.3);
  air.connect(filter(ctx, "bandpass", 300, 0.6)).connect(gain(ctx, 0.5)).connect(level);

  return {
    glide(progress, when) {
      const pitch = MOTOR.rest + (up ? MOTOR.climb : MOTOR.sink) * progress;
      motor.frequency.setTargetAtTime(pitch, when, 0.3);
      octave.frequency.setTargetAtTime(pitch * 2, when, 0.3);
    },
    stop(when, fade = 0.6) {
      level.gain.cancelScheduledValues(when);
      level.gain.setValueAtTime(level.gain.value, when);
      level.gain.linearRampToValueAtTime(0.0001, when + fade);
      for (const source of [motor, octave, air]) source.stop(when + fade + 0.05);
    },
  };
}

// -------------------------------------------------------------------------------- interface

/**
 * Something came within reach, or a choice moved: the smallest sound there is. A click of
 * filtered noise, not a note — the only note in the building is the signal's.
 */
export function uiTick(ctx: Ctx, out: AudioNode, at: number, bank: NoiseBank, pitch = 1): number {
  const envelope = gain(ctx);
  strike(envelope.gain, at, 0.5, 0.001, 0.022);
  noise(ctx, bank.white, at, 0.06, 0.7).connect(filter(ctx, "bandpass", 3200 * pitch, 2.4)).connect(envelope).connect(out);
  return 0.08;
}

/**
 * The moment of going in: weight underneath, a breath, and an open fifth that hangs for a
 * moment — the nearest thing the building has to a signature. @returns its length
 */
export function arrival(ctx: Ctx, out: AudioNode, at: number, bank: NoiseBank): number {
  const deep = gain(ctx);
  strike(deep.gain, at, 0.5, 0.05, 2.4);
  tone(ctx, "sine", 55, at, 2.6).connect(deep).connect(out);
  const chest = gain(ctx);
  strike(chest.gain, at, 0.16, 0.06, 1.8);
  tone(ctx, "sine", 110, at, 2).connect(chest).connect(out);

  const breath = filter(ctx, "lowpass", 300, 0.8);
  breath.frequency.setValueAtTime(300, at);
  breath.frequency.exponentialRampToValueAtTime(2400, at + 0.9);
  breath.frequency.exponentialRampToValueAtTime(500, at + 2.4);
  const air = gain(ctx);
  swell(air.gain, at, 0.3, 0.8, 0.2, 1.5);
  noise(ctx, bank.pink, at, 2.6, 0.9).connect(breath).connect(air).connect(out);

  [293.66, 440, 587.33].forEach((frequency, index) => {
    const envelope = gain(ctx);
    strike(envelope.gain, at + 0.15 + index * 0.05, 0.07, 0.5, 2.3);
    tone(ctx, "sine", frequency, at, 3.2).connect(envelope).connect(out);
  });
  return 3.2;
}

// ----------------------------------------------------------------------------------- beds

/** A car going down the avenue, a block away: heard, never seen. @returns its length */
export function passingCar(ctx: Ctx, out: AudioNode, at: number, bank: NoiseBank, direction: number, level: number): number {
  const seconds = 6;
  const body = filter(ctx, "bandpass", 760, 0.7);
  body.frequency.setValueAtTime(820, at);
  body.frequency.exponentialRampToValueAtTime(300, at + seconds);
  const envelope = gain(ctx);
  swell(envelope.gain, at, 0.9 * level, 2.4, 0.3, 3.2);
  const place = pan(ctx, -0.75 * direction);
  place.pan.setValueAtTime(-0.75 * direction, at);
  place.pan.linearRampToValueAtTime(0.75 * direction, at + seconds);
  noise(ctx, bank.pink, at, seconds + 0.1, 1.9).connect(body).connect(envelope).connect(place).connect(out);
  return seconds;
}

/** A slow oscillator moving a parameter round its resting value: how the beds breathe. */
function drift(ctx: Ctx, param: AudioParam, rate: number, depth: number): OscillatorNode {
  const oscillator = ctx.createOscillator();
  oscillator.frequency.value = rate;
  const amount = gain(ctx, depth);
  oscillator.connect(amount).connect(param);
  oscillator.start();
  return oscillator;
}

function bed(sources: AudioScheduledSourceNode[]): Sustained {
  return {
    stop(at, fade = 0) {
      for (const source of sources) source.stop(at + fade);
    },
  };
}

const forever = (ctx: Ctx, buffer: AudioBuffer, offset: number): AudioBufferSourceNode => {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start(0, offset % buffer.duration);
  return source;
};

/** The avenue: a low mass of traffic that never quite stops, and never comes near. */
export function cityBed(ctx: Ctx, out: AudioNode, bank: NoiseBank): Sustained {
  const mass = forever(ctx, bank.brown, 0.4);
  mass.connect(filter(ctx, "lowpass", 280, 0.6)).connect(gain(ctx, 0.5)).connect(out);
  const tyres = forever(ctx, bank.pink, 2.1);
  const surge = gain(ctx, 0.5);
  tyres.connect(filter(ctx, "bandpass", 700, 0.5)).connect(surge).connect(out);
  return bed([mass, tyres, drift(ctx, surge.gain, 0.07, 0.22)]);
}

/** Air in the trees of an open plaza. */
export function windBed(ctx: Ctx, out: AudioNode, bank: NoiseBank): Sustained {
  const air = forever(ctx, bank.pink, 3.3);
  const band = filter(ctx, "bandpass", 450, 0.8);
  const gust = gain(ctx, 0.75);
  air.connect(band).connect(gust).connect(out);
  return bed([air, drift(ctx, band.frequency, 0.045, 170), drift(ctx, gust.gain, 0.11, 0.25)]);
}

/** An enclosed space with its air handling on: what silence sounds like indoors. */
export function roomBed(ctx: Ctx, out: AudioNode, bank: NoiseBank): Sustained {
  const air = forever(ctx, bank.brown, 1.7);
  air.connect(filter(ctx, "lowpass", 140, 0.6)).connect(gain(ctx, 0.8)).connect(out);
  const duct = forever(ctx, bank.pink, 0.9);
  duct.connect(filter(ctx, "bandpass", 250, 1.6)).connect(gain(ctx, 0.35)).connect(out);
  return bed([air, duct]);
}

/**
 * A reef tank close by: water spilling into its overflow (a trickle whose level and pitch
 * wander), the fizz of fine bubbles, and a low gurgle where the water goes down to the pump.
 * Quiet: it is heard from a couple of metres, under the room.
 */
export function waterBed(ctx: Ctx, out: AudioNode, bank: NoiseBank): Sustained {
  const spill = forever(ctx, bank.pink, 0.6);
  const spillBand = filter(ctx, "bandpass", 1300, 0.7);
  const spillLevel = gain(ctx, 0.55);
  spill.connect(filter(ctx, "highpass", 380, 0.7)).connect(spillBand).connect(spillLevel).connect(out);
  const fizz = forever(ctx, bank.pink, 2.7);
  const fizzLevel = gain(ctx, 0.12);
  fizz.connect(filter(ctx, "highpass", 3200, 0.7)).connect(fizzLevel).connect(out);
  const gurgle = forever(ctx, bank.brown, 1.1);
  const gurgleBand = filter(ctx, "bandpass", 320, 1.4);
  const gurgleLevel = gain(ctx, 0.4);
  gurgle.connect(gurgleBand).connect(gurgleLevel).connect(out);
  return bed([
    spill,
    fizz,
    gurgle,
    drift(ctx, spillLevel.gain, 0.31, 0.25),
    drift(ctx, spillBand.frequency, 0.17, 260),
    drift(ctx, fizzLevel.gain, 2.3, 0.07),
    drift(ctx, gurgleLevel.gain, 0.53, 0.3),
    drift(ctx, gurgleBand.frequency, 0.41, 90),
  ]);
}

/** Machines at rest: mains and its first two harmonics, under everything. */
export function humBed(ctx: Ctx, out: AudioNode): Sustained {
  const low = filter(ctx, "lowpass", 500, 0.7);
  low.connect(out);
  const sources = (
    [
      ["sine", 60, 0.6],
      ["sine", 120, 0.34],
      ["triangle", 180, 0.1],
    ] as const
  ).map(([type, frequency, level]) => {
    const oscillator = ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    oscillator.connect(gain(ctx, level)).connect(low);
    oscillator.start();
    return oscillator;
  });
  return bed(sources);
}
