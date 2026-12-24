import { MUSIC } from "@/data/music";
import { indoors, LAYERS, SILENCE, type Layer, type SoundScene, type Space } from "./soundscape";
import type { Gait } from "./steps";
import {
  arrival,
  cityBed,
  createNoiseBank,
  discSwell,
  doorSlide,
  footstep,
  humBed,
  waterBed,
  impulseResponse,
  latch,
  pencil,
  liftArrival,
  liftMotor,
  passingCar,
  roomBed,
  signal,
  signalFifth,
  STOP_NOTES,
  uiTick,
  windBed,
  type Motor,
  type NoiseBank,
  type Sustained,
} from "./voices";

/**
 *   off       the visitor turned the sound off
 *   locked    wanted, but the browser has not been given a gesture yet (or has no audio at all)
 *   running   audible
 */
export type AudioState = "off" | "locked" | "running";

/**
 *   tick      something came within reach
 *   choice    a choice moved (who to be)
 *   confirm   a decision was made: the signal, softly
 *   contact   the conversation with Rick is about to start: the signal as a rising fifth
 */
export type UiSound = "tick" | "choice" | "confirm" | "contact";

/**
 * How loud each thing is, as gains on its way to the master. Set with the probe
 * (`node .audit/audio-probe.mjs`), which renders every voice offline and reports its level.
 * The targets, in decibels under full scale: the air about thirty down (the avenue on the plaza
 * -31 RMS, a room -40), a footstep peaking near -22, a door near -19, and the signal — the
 * loudest thing in the building — at -16.
 */
export const TRIM = {
  layers: { city: 0.25, wind: 0.22, room: 0.071, hum: 0.016, water: 0.09 } satisfies Record<Layer, number>,
  car: 0.2,
  step: 0.575,
  door: 0.48,
  signal: 0.38,
  motor: 0.2,
  ui: 0.5,
  arrival: 0.29,
  /** A film of the media floor: as its makers mixed it, less a little. */
  film: 0.7,
  /**
   * The music, under the building. "Late Night Radio" measures -13.2 LUFS as recorded; at this
   * gain about -29: ten decibels over the air of a room, a few under a footstep's peak.
   */
  music: 0.16,
  /** The swell of a black hole's disc forming at the Lab's pit: low, and under a door. */
  swell: 0.3,
} as const;

/** How much of the building's air is left while a black hole hangs over the Lab's pit. */
const HUSHED = 0.4;

/** How the music comes in and goes, as time constants in seconds: in slowly, out quickly. */
const MUSIC_FADE = { in: 1.6, out: 0.25 } as const;
/** Gone this long, the music's file stops too: nothing plays unheard. */
const MUSIC_PAUSE_AFTER = 1500;

interface Track {
  element: HTMLMediaElement;
  source: MediaElementAudioSourceNode;
  /** Played once inside a gesture: a phone lets it start later without one. */
  blessed: boolean;
}

type RoomName = "hall" | "room" | "cabin";

/** How much of an effect is sent to which room, per kind of space. */
const REVERB: Record<Space, { room: RoomName; send: number }> = {
  open: { room: "room", send: 0.04 },
  porch: { room: "room", send: 0.14 },
  hall: { room: "hall", send: 0.4 },
  room: { room: "room", send: 0.24 },
  cabin: { room: "cabin", send: 0.3 },
  cinema: { room: "room", send: 0.07 },
};

/** Each room's ring, in seconds, and how loud it comes back. A lobby twelve metres high: two seconds. */
const ROOMS: Record<RoomName, { seconds: number; seed: number; level: number }> = {
  hall: { seconds: 2, seed: 11, level: 0.5 },
  room: { seconds: 0.75, seed: 23, level: 0.5 },
  cabin: { seconds: 0.28, seed: 37, level: 0.6 },
};
const ROOM_NAMES = Object.keys(ROOMS) as RoomName[];

/** How fast a bed follows a change of scene, as a time constant in seconds. */
const SCENE_GLIDE = 0.55;
/** While a film plays the building says nothing: the film has the room to itself. */
const DUCKED = 0;
/** The city's top, in hertz: in the open air, and behind glass (see SoundScene.muffle). */
const CITY_TONE = { open: 9000, glazed: 220 };
/** Every sound is computed at this rate, whatever the sound card runs at: at 192 kHz it would cost four times as much. */
const SAMPLE_RATE = 48000;

interface Graph {
  context: AudioContext;
  master: GainNode;
  ambience: GainNode;
  effects: GainNode;
  ui: GainNode;
  film: GainNode;
  music: GainNode;
  /** The music's recording and its way into the graph, from the first gesture that could want it. */
  track: Track | null;
  layers: Record<Layer, GainNode>;
  /** Takes the top off the city when something stands between it and the listener. */
  cityTone: BiquadFilterNode;
  /** The rooms effects ring in. Built a moment after everything else: until then they ring dry. */
  sends: Record<RoomName, GainNode> | null;
  bank: NoiseBank;
  beds: Sustained[];
}

/** Makes the audio context, or says there is none to be had. */
export type ContextFactory = () => AudioContext | null;

const browserContext: ContextFactory = () => {
  if (typeof window === "undefined" || typeof window.AudioContext === "undefined") return null;
  try {
    return new window.AudioContext({ sampleRate: SAMPLE_RATE });
  } catch {
    // A device that will not run at that rate: let it choose.
    return new window.AudioContext();
  }
};

/** Makes the element the music streams through, or says there is none to be had. */
export type TrackFactory = (src: string) => HTMLMediaElement | null;

const browserTrack: TrackFactory = (src) => {
  if (typeof Audio === "undefined") return null;
  const element = new Audio();
  element.loop = true;
  element.preload = "auto";
  element.src = src;
  return element;
};

/** A film that can be heard right now: playing, and not muted. */
const heard = (video: HTMLMediaElement) => !video.paused && !video.muted;
/** What a film element says when it starts, stops or is muted. */
const FILM_EVENTS = ["play", "pause", "ended", "volumechange", "emptied"] as const;

const whenIdle = (work: () => void): void => {
  if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(work, { timeout: 1500 });
  } else {
    setTimeout(work, 200);
  }
};

/**
 * The building's sound, as one object the whole site talks to. It owns the audio context and
 * nothing else decides when a loudspeaker moves: the world says what is happening (a foot
 * landed, a door is opening, the visitor is now in the lab) and this turns it into sound — or
 * into nothing, when the visitor has turned sound off, when the tab is hidden, or before the
 * browser has been given the gesture it asks for.
 *
 * Nothing is created until that gesture: no context, no buffer, no node. And nothing here can
 * stop the picture: a sound that fails is logged once and the building goes on in silence.
 */
export class AudioEngine {
  private graph: Graph | null = null;
  private enabled = true;
  private hidden = false;
  private ducked = false;
  /** How much of the air is let through (1: all of it): less while a black hole hangs over the Lab's pit. */
  private quiet = 1;
  /** The swell of a disc forming, while it is still to be heard: there is never more than one, and it can be let go. */
  private swell: { out: GainNode; until: number } | null = null;
  private confirmed = -1;
  private scene: SoundScene = SILENCE;
  private motor: Motor | null = null;
  private nextCar = 0;
  private stepSide = 1;
  /** No audio to be had, or it failed: the engine does nothing from then on. */
  private dead = false;
  private readonly listeners = new Set<() => void>();
  /** The visitor's switch for the music alone (the sound's switch silences it too). */
  private musicOn = true;
  /** The films whose sound comes through the building's graph: while one is heard, the music waits. */
  private readonly films = new Set<HTMLMediaElement>();
  private filmHeard = false;
  private musicPause: ReturnType<typeof setTimeout> | null = null;

  /** How many feet have landed, whether or not they could be heard. Tests and tools read it. */
  steps = 0;
  /** How many swells of a disc forming have been begun. Tests and tools read it. */
  swells = 0;

  /** Whether a swell of a disc forming is still to be heard, or being heard. */
  get swelling(): boolean {
    return this.swell !== null;
  }

  /**
   * @param createContext how to make the audio context: the browser's own, unless a test says otherwise
   * @param music the recording to play (data/music.ts), and how to make the element it streams through
   */
  constructor(
    private readonly createContext: ContextFactory = browserContext,
    private readonly music: { src: string | null; createTrack: TrackFactory } = { src: MUSIC?.src ?? null, createTrack: browserTrack },
  ) {}

  get state(): AudioState {
    if (!this.enabled) return "off";
    return this.graph?.context.state === "running" ? "running" : "locked";
  }

  /** The scene being heard: for the HUD. */
  get sceneKey(): string {
    return this.scene.key;
  }

  /** Whether the music is playing (it may still be fading in or out): for the HUD and tests. */
  get musicPlaying(): boolean {
    const element = this.graph?.track?.element;
    return element !== undefined && !element.paused;
  }

  /** Calls `listener` whenever `state` may have changed. @returns how to stop listening */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private announce(): void {
    for (const listener of this.listeners) listener();
  }

  /** Runs something that touches the audio graph. If it throws, the sound ends; the site does not. */
  private safely(work: () => void): void {
    if (this.dead) return;
    try {
      work();
    } catch (error) {
      this.dead = true;
      console.warn("[hq] the sound stopped:", error);
      const graph = this.graph;
      this.graph = null;
      this.motor = null;
      if (graph) this.dropTrack(graph);
      void graph?.context.close().catch(() => {});
      this.announce();
    }
  }

  private get audible(): boolean {
    return this.enabled && !this.hidden;
  }

  /** The visitor's switch. Off, nothing sounds and nothing is computed. */
  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.safely(() => this.settle());
    this.announce();
  }

  /**
   * The visitor's switch for the music. Turning it on is a gesture too: the recording may start
   * inside it, as a phone asks.
   */
  setMusicEnabled(enabled: boolean): void {
    if (this.musicOn === enabled) return;
    this.musicOn = enabled;
    const graph = this.graph;
    if (graph) this.safely(() => this.applyMusic(graph));
    this.announce();
  }

  /** A hidden tab is silent. */
  setHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.safely(() => this.settle());
  }

  /**
   * To be called from inside a gesture of the visitor's (a click, a key): browsers start audio
   * for nothing less. Safe to call on every gesture: once the sound is running it does no more
   * than see that the music is ready to start (primeMusic).
   */
  unlock(): void {
    if (!this.enabled || this.dead) return;
    const running = this.graph;
    if (running?.context.state === "running") {
      this.safely(() => this.primeMusic(running));
      return;
    }
    this.safely(() => {
      if (!this.graph) this.graph = this.build();
      this.settle();
      if (this.graph) this.primeMusic(this.graph);
    });
  }

  private build(): Graph | null {
    const context = this.createContext();
    if (!context) {
      this.dead = true;
      return null;
    }
    context.onstatechange = () => this.announce();
    // On a phone: sound that sits under whatever the visitor is already listening to, and obeys
    // the silent switch, instead of taking the loudspeaker over.
    const session = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "ambient";

    // A limiter in all but name: nothing the building does should ever clip a loudspeaker.
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.2;
    limiter.connect(context.destination);
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(limiter);

    const bus = (to: AudioNode, value = 1) => {
      const node = context.createGain();
      node.gain.value = value;
      node.connect(to);
      return node;
    };
    const ambience = bus(master);
    const effects = bus(master);
    const ui = bus(master, TRIM.ui);
    const film = bus(master, TRIM.film);
    // Silent until the music is wanted: it fades in from nothing.
    const music = bus(master, 0);

    const bank = createNoiseBank(context);
    const cityTone = context.createBiquadFilter();
    cityTone.type = "lowpass";
    cityTone.frequency.value = CITY_TONE.open;
    cityTone.Q.value = 0.5;
    cityTone.connect(ambience);
    const layers = {} as Record<Layer, GainNode>;
    for (const layer of LAYERS) layers[layer] = bus(layer === "city" ? cityTone : ambience, 0);
    const beds = [
      cityBed(context, layers.city, bank),
      windBed(context, layers.wind, bank),
      roomBed(context, layers.room, bank),
      humBed(context, layers.hum),
      waterBed(context, layers.water, bank),
    ];
    const graph: Graph = { context, master, ambience, effects, ui, film, music, track: null, layers, cityTone, sends: null, bank, beds };
    this.nextCar = 0;

    // The rooms are the expensive part to make (seconds of noise, and a transform of each): not
    // inside the visitor's click. They arrive a moment later, and the first steps ring dry.
    whenIdle(() =>
      this.safely(() => {
        if (this.graph !== graph) return;
        const sends = {} as Record<RoomName, GainNode>;
        for (const name of ROOM_NAMES) {
          const { seconds, seed, level } = ROOMS[name];
          const convolver = context.createConvolver();
          convolver.buffer = impulseResponse(context, seconds, seed);
          convolver.connect(bus(master, level));
          const send = context.createGain();
          send.gain.value = 0;
          effects.connect(send).connect(convolver);
          sends[name] = send;
        }
        graph.sends = sends;
        this.applyScene(graph);
      }),
    );
    return graph;
  }

  /** Brings the context and the master in line with what is wanted right now. */
  private settle(): void {
    const graph = this.graph;
    if (!graph) return;
    const { context, master } = graph;
    if (this.audible) {
      // Always asked for, even if a suspend is still on its way: the last request wins.
      void context.resume().catch(() => {});
      master.gain.setTargetAtTime(0.9, context.currentTime, 0.12);
      this.applyScene(graph);
      this.applyMusic(graph);
      return;
    }
    master.gain.setTargetAtTime(0, context.currentTime, 0.06);
    this.applyMusic(graph);
    this.stopMotor();
    // Off, or out of sight: stop the clock too, so the tab costs nothing. If the visitor came
    // back in the meantime, start it again.
    setTimeout(() => {
      if (this.audible || this.graph !== graph || context.state !== "running") return;
      void context
        .suspend()
        .then(() => {
          if (this.audible && this.graph === graph) void context.resume().catch(() => {});
        })
        .catch(() => {});
    }, 400);
  }

  /** What the visitor is standing in. Beds glide to it; effects ring in its room from now on. */
  setScene(scene: SoundScene): void {
    const changed =
      scene.key !== this.scene.key ||
      scene.muffle !== this.scene.muffle ||
      LAYERS.some((layer) => scene.levels[layer] !== this.scene.levels[layer]);
    if (!changed) return;
    const wasIndoors = indoors(this.scene.space);
    this.scene = scene;
    const graph = this.graph;
    if (graph)
      this.safely(() => {
        this.applyScene(graph);
        // Through the doors the music comes in; back out on the plaza it leaves the air to the city.
        if (indoors(scene.space) !== wasIndoors) this.applyMusic(graph);
      });
  }

  private applyScene(graph: Graph): void {
    const now = graph.context.currentTime;
    for (const layer of LAYERS) {
      const level = this.scene.levels[layer];
      graph.layers[layer].gain.setTargetAtTime(Number.isFinite(level) ? level * TRIM.layers[layer] : 0, now, SCENE_GLIDE);
    }
    // Between the open air and the far side of the glass the city loses its top, octave by octave.
    const muffle = Number.isFinite(this.scene.muffle) ? Math.min(1, Math.max(0, this.scene.muffle)) : 0;
    graph.cityTone.frequency.setTargetAtTime(CITY_TONE.open * Math.pow(CITY_TONE.glazed / CITY_TONE.open, muffle), now, SCENE_GLIDE);
    if (graph.sends) {
      const reverb = REVERB[this.scene.space];
      for (const name of ROOM_NAMES) {
        graph.sends[name].gain.setTargetAtTime(name === reverb.room ? reverb.send : 0, now, 0.15);
      }
    }
    graph.ambience.gain.setTargetAtTime(this.ducked ? DUCKED : this.quiet, now, 0.4);
  }

  /** The hall goes quiet while a black hole hangs over the Lab's pit: the air of the building, not its music. */
  hush(on: boolean): void {
    const quiet = on ? HUSHED : 1;
    if (this.quiet === quiet) return;
    this.quiet = quiet;
    const graph = this.graph;
    if (graph) this.safely(() => this.applyScene(graph));
  }

  /**
   * A black hole is being made at the Lab's pit (lab/Hole.ts): the short confirmation now, as
   * the arms' fingers open; `delay` seconds on, the coils' hum rising for `hum` seconds; nothing
   * for `gap`; and then, as its disc forms, the low swell. With no hum (somebody who asked for
   * less movement: nothing forms, it is there) it is the swell alone. There is never more than
   * one: a run made while one is still to be heard has the confirmation only — and not that
   * either if the last was a moment ago.
   */
  forming(delay: number, hum = 0, gap = 0): void {
    const graph = this.live;
    if (!graph) return;
    const now = graph.context.currentTime;
    if (now - this.confirmed > 0.25) {
      this.confirmed = now;
      this.ui("confirm");
    }
    if (this.swell) return;
    this.safely(() => {
      const wait = Number.isFinite(delay) ? Math.max(0, delay) : 0;
      const out = graph.context.createGain();
      out.gain.value = TRIM.swell;
      out.connect(graph.effects);
      const seconds = wait + discSwell(graph.context, out, now + wait, graph.bank, hum, gap);
      const voice = { out, until: now + seconds };
      this.swell = voice;
      this.swells += 1;
      setTimeout(() => {
        out.disconnect();
        if (this.swell === voice) this.swell = null;
      }, (seconds + 0.3) * 1000);
    });
  }

  /** The black hole was left: what of its swell is still to be heard is let go, quickly. */
  unform(): void {
    const voice = this.swell;
    const graph = this.graph;
    if (!voice) return;
    this.swell = null;
    if (!graph) return;
    this.safely(() => {
      const now = graph.context.currentTime;
      voice.out.gain.cancelScheduledValues(now);
      voice.out.gain.setTargetAtTime(0, now, 0.05);
    });
  }

  /** A film is playing (or stopped): the building falls silent under it. */
  duck(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    const graph = this.graph;
    if (graph)
      this.safely(() => {
        this.applyScene(graph);
        this.applyMusic(graph);
      });
  }

  /** Whether the music should be heard right now: inside the building, and never over a film. */
  private get musicWanted(): boolean {
    return this.music.src !== null && this.musicOn && this.audible && indoors(this.scene.space) && !this.ducked && !this.filmHeard;
  }

  private makeTrack(graph: Graph, src: string): Track | null {
    const element = this.music.createTrack(src);
    if (!element) return null;
    const source = graph.context.createMediaElementSource(element);
    source.connect(graph.music);
    graph.track = { element, source, blessed: false };
    return graph.track;
  }

  /**
   * Inside a gesture of the visitor's. A phone starts a recording only inside one, and the music
   * starts later — when the visitor walks in — so the gesture is where its element is made and
   * blessed: played and taken back at once, in silence. Should a phone refuse it all the same,
   * every gesture after is another chance.
   */
  private primeMusic(graph: Graph): void {
    const { src } = this.music;
    if (src === null || !this.musicOn || !this.audible) return;
    const track = graph.track ?? this.makeTrack(graph, src);
    if (!track || !track.element.paused) return;
    if (this.musicWanted) {
      void track.element.play().catch(() => {});
    } else if (!track.blessed) {
      const started = track.element.play();
      track.element.pause();
      void started.catch(() => {});
    }
    track.blessed = true;
  }

  /** Brings the music in line with what is wanted: fades it in or out, and stops the file once it is out. */
  private applyMusic(graph: Graph): void {
    const { src } = this.music;
    if (src === null) return;
    const wanted = this.musicWanted;
    const track = graph.track ?? (wanted ? this.makeTrack(graph, src) : null);
    if (!track) return;
    if (this.musicPause !== null) clearTimeout(this.musicPause);
    this.musicPause = null;
    const now = graph.context.currentTime;
    if (wanted) {
      graph.music.gain.setTargetAtTime(TRIM.music, now, MUSIC_FADE.in);
      if (track.element.paused) void track.element.play().catch(() => {});
      return;
    }
    graph.music.gain.setTargetAtTime(0, now, MUSIC_FADE.out);
    this.musicPause = setTimeout(() => {
      this.musicPause = null;
      if (!this.musicWanted && this.graph === graph) track.element.pause();
    }, MUSIC_PAUSE_AFTER);
  }

  /** Stops the music's file and lets it go with the graph it played into. */
  private dropTrack(graph: Graph): void {
    if (this.musicPause !== null) clearTimeout(this.musicPause);
    this.musicPause = null;
    const track = graph.track;
    graph.track = null;
    if (!track) return;
    try {
      track.element.pause();
      track.element.removeAttribute("src");
      track.element.load();
      track.source.disconnect();
    } catch {
      // Already gone with its context.
    }
  }

  /** A film's sound started, stopped or was muted: the music steps aside for it, or comes back. */
  private readonly onFilm = (): void => {
    const now = [...this.films].some(heard);
    if (now === this.filmHeard) return;
    this.filmHeard = now;
    const graph = this.graph;
    if (graph) this.safely(() => this.applyMusic(graph));
  };

  private get live(): Graph | null {
    return !this.dead && this.graph && this.state === "running" ? this.graph : null;
  }

  /**
   * Plays one voice: gives it a way out at `trim`, into `bus`, and takes that way out apart
   * again when the voice has finished — a node left connected is a node never collected.
   */
  private play(
    bus: (graph: Graph) => AudioNode,
    trim: number,
    voice: (graph: Graph, out: AudioNode, at: number) => number,
    /** Where the sound sits between the loudspeakers, -1..1. Most of the building is in front. */
    pan = 0,
  ): void {
    const graph = this.live;
    if (!graph || !Number.isFinite(trim) || trim <= 0) return;
    this.safely(() => {
      const out = graph.context.createGain();
      out.gain.value = trim;
      let last: AudioNode = out;
      if (Number.isFinite(pan) && Math.abs(pan) > 0.02) {
        const panner = graph.context.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        out.connect(panner);
        last = panner;
      }
      last.connect(bus(graph));
      const seconds = voice(graph, out, graph.context.currentTime);
      setTimeout(() => {
        out.disconnect();
        if (last !== out) last.disconnect();
      }, (seconds + 0.3) * 1000);
    });
  }

  /** A foot landed. */
  step(gait: Gait): void {
    this.steps += 1;
    this.stepSide = -this.stepSide;
    const side = this.stepSide;
    const surface = this.scene.surface;
    this.play(
      (graph) => graph.effects,
      TRIM.step,
      (graph, out, at) => footstep(graph.context, out, at, graph.bank, { gait, surface, variation: Math.random(), side }),
    );
  }

  /** A pair of leaves starts to slide. `nearness` is 0..1: how close the listener is. */
  door(kind: "entrance" | "lift", opening: boolean, nearness = 1, pan = 0): void {
    if (!Number.isFinite(nearness) || nearness <= 0.02) return;
    const level = Math.min(1, nearness);
    this.play(
      (graph) => graph.effects,
      TRIM.door,
      (graph, out, at) => doorSlide(graph.context, out, at, graph.bank, { kind, opening, level }),
      pan,
    );
  }

  /** A pencil drawn across paper: the atelier's line drawing itself on the floor, the first time of the visit. */
  pencil(length = 2.2): void {
    this.play(
      (graph) => graph.effects,
      TRIM.door,
      (graph, out, at) => pencil(graph.context, out, at, graph.bank, length),
      0,
    );
  }

  /** The latch of the Lab's Genesis door, let go as its reader grants access. `nearness` as for a door. */
  latch(nearness = 1, pan = 0): void {
    if (!Number.isFinite(nearness) || nearness <= 0.02) return;
    const level = Math.min(1, nearness);
    this.play(
      (graph) => graph.effects,
      TRIM.door,
      (graph, out, at) => latch(graph.context, out, at, graph.bank, level),
      pan,
    );
  }

  /** The lift leaves: the machine starts, and climbs or sinks with it. */
  startRide(up: boolean): void {
    const graph = this.live;
    if (!graph || this.motor) return;
    this.safely(() => {
      const out = graph.context.createGain();
      out.gain.value = TRIM.motor;
      out.connect(graph.effects);
      const motor = liftMotor(graph.context, out, graph.context.currentTime, graph.bank, up);
      this.motor = {
        glide: motor.glide,
        stop(at, fade) {
          motor.stop(at, fade);
          setTimeout(() => out.disconnect(), 1500);
        },
      };
    });
  }

  /** How far the ride has got, 0..1: the machine's pitch follows it. */
  rideProgress(progress: number): void {
    const graph = this.graph;
    const motor = this.motor;
    if (!graph || !motor || !Number.isFinite(progress)) return;
    this.safely(() => motor.glide(Math.min(1, Math.max(0, progress)), graph.context.currentTime));
  }

  private stopMotor(): void {
    const motor = this.motor;
    this.motor = null;
    const graph = this.graph;
    if (motor && graph) this.safely(() => motor.stop(graph.context.currentTime));
  }

  /**
   * The lift stops. If it got where it was going it says where: the signal, at the note of that
   * stop (0 is the lobby, 5 the office).
   */
  endRide(arrived: boolean, stop = 0): void {
    this.stopMotor();
    if (!arrived) return;
    this.play(
      (graph) => graph.effects,
      TRIM.signal,
      (graph, out, at) => liftArrival(graph.context, out, at + 0.25, stop) + 0.25,
    );
  }

  /** The interface's own small sounds. They are never ducked and never ring in a room. */
  ui(sound: UiSound): void {
    this.play(
      (graph) => graph.ui,
      1,
      (graph, out, at) => {
        if (sound === "tick") return uiTick(graph.context, out, at, graph.bank);
        if (sound === "choice") return uiTick(graph.context, out, at, graph.bank, 0.7);
        if (sound === "confirm") return signal(graph.context, out, at, STOP_NOTES[0]!, 0.3);
        return signalFifth(graph.context, out, at);
      },
    );
  }

  /**
   * The visitor goes in. This is usually asked for in the very gesture that unlocks the sound,
   * a moment before the context is actually running: it waits for it.
   */
  arrive(): void {
    const graph = this.graph;
    if (!graph || !this.audible || this.dead) return;
    const go = () =>
      this.play(
        (live) => live.master,
        TRIM.arrival,
        (live, out, at) => arrival(live.context, out, at + 0.05, live.bank) + 0.05,
      );
    if (graph.context.state === "running") go();
    else void graph.context.resume().then(go, () => {});
  }

  /**
   * Takes a film's own sound into the building's: the same master, so the same switch, the same
   * silence when the tab is hidden, the same limiter. @returns how to let it go again
   */
  routeFilm(video: HTMLMediaElement): () => void {
    const graph = this.graph;
    if (!graph || this.dead) return () => {};
    // Typed so: it is set inside the callback, which the compiler does not follow.
    let source = null as MediaElementAudioSourceNode | null;
    this.safely(() => {
      source = graph.context.createMediaElementSource(video);
      source.connect(graph.film);
      // From here on how loud the film is belongs to the graph (a phone ignores `volume` anyway).
      video.volume = 1;
    });
    if (!source) return () => {};
    // While it is heard, the music waits.
    this.films.add(video);
    for (const name of FILM_EVENTS) video.addEventListener(name, this.onFilm);
    this.onFilm();
    return () => {
      for (const name of FILM_EVENTS) video.removeEventListener(name, this.onFilm);
      this.films.delete(video);
      this.onFilm();
      try {
        source?.disconnect();
      } catch {
        // The context it belonged to is already closed.
      }
    };
  }

  /**
   * Once a frame, from whoever runs the world: the few things that happen by themselves. Today
   * that is the traffic — now and then a car goes down the avenue, when the avenue can be heard.
   */
  update(): void {
    const graph = this.live;
    if (!graph) return;
    const now = graph.context.currentTime;
    if (now < this.nextCar) return;
    // Between eight and twenty seconds to the next one, whether this one is heard or not.
    this.nextCar = now + 8 + Math.random() * 12;
    const city = this.scene.levels.city;
    if (city < 0.3 || this.ducked) return;
    const direction = Math.random() < 0.5 ? -1 : 1;
    const level = 0.6 + Math.random() * 0.4;
    // Into the city's own layer: a car is as loud, and as muffled, as the avenue it is on.
    this.play(
      (live) => live.layers.city,
      TRIM.car / TRIM.layers.city,
      (live, out, at) => passingCar(live.context, out, at, live.bank, direction, level),
    );
  }

  /** Closes the context. The engine can be unlocked again afterwards. */
  dispose(): void {
    const graph = this.graph;
    this.graph = null;
    this.motor = null;
    if (!graph) return;
    this.dropTrack(graph);
    try {
      for (const bed of graph.beds) bed.stop(graph.context.currentTime);
    } catch {
      // Already stopped.
    }
    graph.context.onstatechange = null;
    void graph.context.close().catch(() => {});
    this.announce();
  }
}

/** The one sound engine of the site. */
export const audio = new AudioEngine();
