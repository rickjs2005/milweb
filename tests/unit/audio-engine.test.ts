import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioEngine } from "@/game/audio/AudioEngine";
import { sceneFor } from "@/game/audio/soundscape";

/*
 * The engine against a stand-in for the browser's audio: enough of the Web Audio API to build
 * the real graph on, with every node, connection and change of state counted. It cannot say
 * what anything sounds like (the probe measures that); it says what the engine does and when —
 * above all, that nothing is made before the visitor's gesture or with the sound switched off.
 */
class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
  setTargetAtTime = vi.fn();
  cancelScheduledValues = vi.fn();
}

class FakeNode {
  readonly gain = new FakeParam();
  readonly frequency = new FakeParam();
  readonly Q = new FakeParam();
  readonly pan = new FakeParam();
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
  type = "";
  buffer: unknown = null;
  loop = false;
  constructor(
    readonly kind: string,
    private readonly owner: FakeContext,
  ) {}
  connect(target: FakeNode | FakeParam): FakeNode | FakeParam {
    this.owner.connections += 1;
    return target;
  }
  disconnect(): void {
    this.owner.disconnections += 1;
  }
  start = vi.fn();
  stop = vi.fn();
}

class FakeContext {
  state: "suspended" | "running" | "closed" = "suspended";
  currentTime = 0;
  readonly sampleRate = 8000;
  readonly destination = new FakeNode("destination", this);
  onstatechange: (() => void) | null = null;
  readonly made: Record<string, number> = {};
  connections = 0;
  disconnections = 0;
  resumes = 0;
  suspends = 0;
  /** Makes the next node of this kind throw, as a browser out of resources would. */
  failOn: string | null = null;

  private node(kind: string): FakeNode {
    if (this.failOn === kind) throw new Error(`no more ${kind} nodes`);
    this.made[kind] = (this.made[kind] ?? 0) + 1;
    return new FakeNode(kind, this);
  }
  get nodes(): number {
    return Object.values(this.made).reduce((sum, count) => sum + count, 0);
  }
  createGain = () => this.node("gain");
  createBiquadFilter = () => this.node("filter");
  createDynamicsCompressor = () => this.node("compressor");
  createBufferSource = () => this.node("source");
  createOscillator = () => this.node("oscillator");
  createStereoPanner = () => this.node("panner");
  createConvolver = () => this.node("convolver");
  createMediaElementSource = () => this.node("film");
  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { duration: length / sampleRate, getChannelData: (channel: number) => data[channel]! };
  }
  private become(state: FakeContext["state"]): void {
    this.state = state;
    this.onstatechange?.();
  }
  resume(): Promise<void> {
    this.resumes += 1;
    this.become("running");
    return Promise.resolve();
  }
  /** Like a browser's: it takes a moment, and lands whatever was asked for in the meantime. */
  suspend(): Promise<void> {
    this.suspends += 1;
    return Promise.resolve().then(() => this.become("suspended"));
  }
  close(): Promise<void> {
    this.become("closed");
    return Promise.resolve();
  }
}

function rig() {
  const contexts: FakeContext[] = [];
  const engine = new AudioEngine(() => {
    const context = new FakeContext();
    contexts.push(context);
    return context as unknown as AudioContext;
  });
  return { engine, contexts, context: () => contexts.at(-1)! };
}

describe("the sound engine", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("makes nothing at all before the visitor's gesture", () => {
    const { engine, contexts } = rig();
    engine.setScene(sceneFor("ground", "plaza"));
    engine.step("walk");
    engine.door("entrance", true);
    engine.ui("tick");
    engine.startRide(true);
    engine.endRide(true, 2);
    engine.arrive();
    engine.update();
    expect(contexts).toHaveLength(0);
    expect(engine.state).toBe("locked");
  });

  it("makes nothing with the sound switched off, gesture or not", () => {
    const { engine, contexts } = rig();
    engine.setEnabled(false);
    engine.unlock();
    engine.step("walk");
    expect(contexts).toHaveLength(0);
    expect(engine.state).toBe("off");
  });

  it("builds once, on the gesture, and every later gesture costs nothing", () => {
    const { engine, contexts, context } = rig();
    engine.unlock();
    expect(contexts).toHaveLength(1);
    expect(engine.state).toBe("running");
    const { nodes, resumes } = context();
    for (let i = 0; i < 20; i += 1) engine.unlock();
    expect(contexts).toHaveLength(1);
    expect(context().nodes).toBe(nodes);
    expect(context().resumes).toBe(resumes);
  });

  it("builds the rooms a moment after the gesture, not inside it", () => {
    const { engine, context } = rig();
    engine.unlock();
    expect(context().made.convolver ?? 0).toBe(0);
    vi.advanceTimersByTime(300);
    expect(context().made.convolver).toBe(3);
  });

  it("tells whoever listens when it starts", () => {
    const { engine } = rig();
    const heard = vi.fn();
    engine.subscribe(heard);
    engine.unlock();
    expect(heard).toHaveBeenCalled();
  });

  it("plays a voice and lets go of it when it has finished", () => {
    const { engine, context } = rig();
    engine.unlock();
    engine.setScene(sceneFor("ground", "reception"));
    const before = context().nodes;
    engine.step("walk");
    expect(engine.steps).toBe(1);
    expect(context().nodes).toBeGreaterThan(before);
    expect(context().disconnections).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(context().disconnections).toBe(1);
  });

  it("ignores a door the listener is too far from, and a level that is not a number", () => {
    const { engine, context } = rig();
    engine.unlock();
    const before = context().nodes;
    engine.door("entrance", true, 0);
    engine.door("lift", true, Number.NaN);
    engine.rideProgress(Number.NaN);
    expect(context().nodes).toBe(before);
  });

  it("puts a door on the side it is on, and one straight ahead in the middle", () => {
    const { engine, context } = rig();
    engine.unlock();
    engine.door("lift", true, 1, 0);
    expect(context().made.panner ?? 0).toBe(0);
    engine.door("lift", true, 1, 0.6);
    engine.door("entrance", false, 0.5, -3);
    expect(context().made.panner).toBe(2);
    // Both the voice and its place between the loudspeakers are let go of afterwards.
    vi.advanceTimersByTime(5000);
    expect(context().disconnections).toBe(5);
  });

  it("goes quiet and stops its clock when switched off or hidden, and comes back", async () => {
    const { engine, context } = rig();
    engine.unlock();
    engine.setHidden(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(context().state).toBe("suspended");
    engine.setHidden(false);
    expect(context().state).toBe("running");

    engine.setEnabled(false);
    expect(engine.state).toBe("off");
    await vi.advanceTimersByTimeAsync(500);
    expect(context().state).toBe("suspended");
    engine.setEnabled(true);
    expect(engine.state).toBe("running");
  });

  it("is never left stopped by a switch flicked off and on again", async () => {
    const { engine, context } = rig();
    engine.unlock();
    engine.setEnabled(false);
    // The suspend has been asked for and is still on its way when the visitor changes their mind.
    vi.advanceTimersByTime(400);
    expect(context().suspends).toBe(1);
    engine.setEnabled(true);
    await vi.advanceTimersByTimeAsync(50);
    expect(context().state).toBe("running");
    expect(engine.state).toBe("running");
  });

  it("ends in silence, not in an exception, when the browser's audio fails", () => {
    const { engine, context } = rig();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    engine.unlock();
    context().failOn = "gain";
    expect(() => engine.step("run")).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(engine.state).toBe("locked");
    // And stays that way: no second attempt, no second warning.
    expect(() => engine.door("lift", true)).not.toThrow();
    expect(() => engine.unlock()).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("takes a film's sound into its own, and lets it go", () => {
    const { engine, context } = rig();
    const video = { volume: 0.7 } as HTMLMediaElement;
    // Before the gesture there is nothing to route into: the film plays as any video does.
    expect(() => engine.routeFilm(video)()).not.toThrow();
    engine.unlock();
    const release = engine.routeFilm(video);
    expect(context().made.film).toBe(1);
    expect(video.volume).toBe(1);
    release();
    expect(context().disconnections).toBe(1);
  });

  it("can be closed and opened again", () => {
    const { engine, contexts } = rig();
    engine.unlock();
    engine.dispose();
    expect(contexts[0]!.state).toBe("closed");
    expect(engine.state).toBe("locked");
    engine.unlock();
    expect(contexts).toHaveLength(2);
    expect(engine.state).toBe("running");
  });
});
