import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXAMPLE_LINES, formatNumber, KM_PER_SUN, MASS, nextMass, readMass } from "@/game/python/mass";
import { DICTIONARIES } from "@/i18n";
import { LOCALES } from "@/i18n/config";
import { PYTHON_WORKER, PythonRuntime, type PythonOutcome, type WorkerLike } from "@/game/python/runtime";

/** A worker of the test's own: what the page posted to it, and a way to answer as the real one does. */
class FakeWorker implements WorkerLike {
  readonly posted: { type: string; id: number; mass: number }[] = [];
  terminated = false;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  postMessage(message: unknown): void {
    this.posted.push(message as { type: string; id: number; mass: number });
  }
  terminate(): void {
    this.terminated = true;
  }
  say(data: unknown): void {
    this.onmessage?.({ data });
  }
  /** Answers the last request as Python would. */
  answer(): void {
    const last = this.posted[this.posted.length - 1]!;
    this.say({ type: "result", id: last.id, mass: last.mass, radius: KM_PER_SUN * last.mass });
  }
}

const made = (): { runtime: PythonRuntime; workers: FakeWorker[] } => {
  const workers: FakeWorker[] = [];
  const runtime = new PythonRuntime(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker;
  }, 5000);
  return { runtime, workers };
};

/** What a promise came to, or "pending" while it has come to nothing. */
const settled = async (promise: Promise<PythonOutcome>): Promise<PythonOutcome | "pending"> => Promise.race([promise, Promise.resolve("pending" as const)]);

describe("the mass a visitor types at the Lab's pit", () => {
  it("is a whole number from 5 to 30, written in plain digits", () => {
    for (let mass = MASS.least; mass <= MASS.most; mass += 1) expect(readMass(String(mass)), String(mass)).toEqual({ ok: true, mass });
    // Spaces round it are not part of it.
    expect(readMass("  10 ")).toEqual({ ok: true, mass: 10 });
    expect(readMass("\t20\n")).toEqual({ ok: true, mass: 20 });
  });

  it("is asked for when nothing was typed", () => {
    expect(readMass("")).toEqual({ ok: false, reason: "empty" });
    expect(readMass("   ")).toEqual({ ok: false, reason: "empty" });
  });

  it.each([
    ["under the range", "4"],
    ["nothing", "0"],
    ["over the range", "31"],
    ["far over it", "300"],
    ["negative", "-1"],
    ["negative in the range", "-10"],
    ["signed", "+10"],
    ["a decimal", "1.5"],
    ["a decimal that is whole", "10.0"],
    ["a decimal with a comma", "10,0"],
    ["an exponent", "1e1"],
    ["an exponent in capitals", "2E1"],
    ["hexadecimal", "0x10"],
    ["a leading zero", "010"],
    ["words", "dez"],
    ["a number and words", "10 sóis"],
    ["two numbers", "10 20"],
    ["an underscore, which Python would take", "1_0"],
    ["digits of another script", "１０"],
    ["Arabic-Indic digits", "١٠"],
    ["code", "__import__('os')"],
    ["an expression", "5+5"],
    ["infinity", "Infinity"],
    ["not a number", "NaN"],
  ])("refuses %s (%s)", (_what, typed) => {
    expect(readMass(typed)).toEqual({ ok: false, reason: "invalid" });
  });

  it("suggests the double while there is one, and ten after that", () => {
    expect(nextMass(5)).toEqual({ mass: 10, doubled: true });
    expect(nextMass(10)).toEqual({ mass: 20, doubled: true });
    expect(nextMass(15)).toEqual({ mass: 30, doubled: true });
    expect(nextMass(16)).toEqual({ mass: 10, doubled: false });
    expect(nextMass(30)).toEqual({ mass: 10, doubled: false });
  });

  it("writes Python's number in the visitor's language, with two decimals at most", () => {
    expect(formatNumber(29.5, "pt")).toBe("29,5");
    expect(formatNumber(29.5, "en")).toBe("29.5");
    expect(formatNumber(29.5, "es")).toBe("29,5");
    expect(formatNumber(14.75, "pt")).toBe("14,75");
    expect(formatNumber(59, "pt")).toBe("59");
    expect(formatNumber(88.5, "en")).toBe("88.5");
    // What a float really is, for 7 Suns: 20.650000000000002.
    expect(formatNumber(KM_PER_SUN * 7, "pt")).toBe("20,65");
  });
});

describe("the Lab's Python, from the page's side", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is not there until somebody asks, and is one worker however often it is asked", () => {
    const { runtime, workers } = made();
    expect(runtime.status).toBe("idle");
    expect(workers).toHaveLength(0);
    expect(runtime.alive).toBe(0);
    runtime.warm();
    runtime.warm();
    runtime.warm();
    expect(runtime.status).toBe("loading");
    expect(workers).toHaveLength(1);
    expect(runtime.starts).toBe(1);
    expect(runtime.alive).toBe(1);
    workers[0]!.say({ type: "ready", ms: 30 });
    expect(runtime.status).toBe("ready");
    runtime.warm();
    expect(workers).toHaveLength(1);
  });

  it("tells whoever listens when its state changes, and stops when asked to", () => {
    const { runtime, workers } = made();
    const heard: string[] = [];
    const stop = runtime.subscribe(() => heard.push(runtime.status));
    runtime.warm();
    workers[0]!.say({ type: "ready" });
    expect(heard).toEqual(["loading", "ready"]);
    stop();
    runtime.release();
    expect(heard).toEqual(["loading", "ready"]);
  });

  it("gives back what Python returned, for the mass that was asked", async () => {
    const { runtime, workers } = made();
    runtime.warm();
    workers[0]!.say({ type: "ready" });
    const asked = runtime.run(10);
    expect(workers[0]!.posted).toEqual([{ type: "run", id: 1, mass: 10 }]);
    expect(runtime.busy).toBe(true);
    workers[0]!.say({ type: "result", id: 1, mass: 10, radius: 29.5 });
    await expect(asked).resolves.toEqual({ kind: "result", mass: 10, radius: 29.5 });
    expect(runtime.busy).toBe(false);
  });

  it("keeps one request while it loads: Enter before Python is up waits, and a second takes the first one's place", async () => {
    const { runtime, workers } = made();
    // Asking is what starts it, if nothing has.
    const first = runtime.run(10);
    expect(runtime.status).toBe("loading");
    expect(workers).toHaveLength(1);
    // Nothing is handed to an interpreter that is not up.
    expect(workers[0]!.posted).toEqual([]);
    expect(await settled(first)).toBe("pending");
    const second = runtime.run(20);
    await expect(first).resolves.toEqual({ kind: "dropped" });
    const third = runtime.run(15);
    await expect(second).resolves.toEqual({ kind: "dropped" });
    expect(workers[0]!.posted).toEqual([]);
    workers[0]!.say({ type: "ready" });
    // One request reaches Python: the last.
    expect(workers[0]!.posted).toEqual([{ type: "run", id: 3, mass: 15 }]);
    workers[0]!.answer();
    await expect(third).resolves.toEqual({ kind: "result", mass: 15, radius: KM_PER_SUN * 15 });
    expect(workers).toHaveLength(1);
  });

  it("takes no answer that is not the one it is waiting for", async () => {
    const { runtime, workers } = made();
    runtime.warm();
    const worker = workers[0]!;
    worker.say({ type: "ready" });
    const first = runtime.run(10);
    const second = runtime.run(20);
    await expect(first).resolves.toEqual({ kind: "dropped" });
    // The first one's answer comes late: it is for nobody.
    worker.say({ type: "result", id: 1, mass: 10, radius: 29.5 });
    expect(await settled(second)).toBe("pending");
    // The right number for another mass, a radius that is no number, a message of no kind.
    worker.say({ type: "result", id: 2, mass: 10, radius: 29.5 });
    worker.say({ type: "result", id: 2, mass: 20, radius: "59" });
    worker.say({ type: "result", id: 2, mass: 20, radius: Number.NaN });
    worker.say({ type: "result", id: 2, mass: 20, radius: Number.POSITIVE_INFINITY });
    worker.say(null);
    worker.say("result");
    worker.say({ type: "something" });
    expect(await settled(second)).toBe("pending");
    worker.say({ type: "result", id: 2, mass: 20, radius: 59 });
    await expect(second).resolves.toEqual({ kind: "result", mass: 20, radius: 59 });
    // And once answered, the same answer again changes nothing.
    worker.say({ type: "result", id: 2, mass: 20, radius: 1 });
    expect(runtime.busy).toBe(false);
  });

  it("tells whoever left nothing: a request cancelled is dropped, and its answer goes nowhere", async () => {
    const { runtime, workers } = made();
    runtime.warm();
    workers[0]!.say({ type: "ready" });
    const asked = runtime.run(10);
    runtime.cancel();
    await expect(asked).resolves.toEqual({ kind: "dropped" });
    expect(runtime.busy).toBe(false);
    workers[0]!.answer();
    expect(runtime.busy).toBe(false);
    // The worker is still the floor's: the next request uses it.
    const again = runtime.run(20);
    expect(workers).toHaveLength(1);
    workers[0]!.answer();
    await expect(again).resolves.toEqual({ kind: "result", mass: 20, radius: 59 });
  });

  it("hands Python whole numbers only", async () => {
    const { runtime, workers } = made();
    runtime.warm();
    workers[0]!.say({ type: "ready" });
    for (const mass of [1.5, Number.NaN, Number.POSITIVE_INFINITY, "10" as unknown as number]) await expect(runtime.run(mass)).resolves.toEqual({ kind: "refused" });
    expect(workers[0]!.posted).toEqual([]);
    // Python's own refusal comes back as one.
    const asked = runtime.run(31);
    workers[0]!.say({ type: "error", id: workers[0]!.posted[0]!.id, reason: "value" });
    await expect(asked).resolves.toEqual({ kind: "refused" });
    // Anything else going wrong in there is not a number worked out.
    const other = runtime.run(10);
    workers[0]!.say({ type: "error", id: workers[0]!.posted[1]!.id, reason: "runtime" });
    await expect(other).resolves.toEqual({ kind: "failed" });
  });

  it.each([
    ["the worker says so", (worker: FakeWorker) => worker.say({ type: "failed" })],
    ["the worker's file does not come", (worker: FakeWorker) => worker.onerror?.({})],
    ["it takes too long", () => vi.advanceTimersByTime(5001)],
  ])("says it could not be started when %s, and works nothing out in its place", async (_why, fail) => {
    const { runtime, workers } = made();
    const asked = runtime.run(10);
    fail(workers[0]!);
    expect(runtime.status).toBe("failed");
    await expect(asked).resolves.toEqual({ kind: "failed" });
    expect(workers[0]!.terminated).toBe(true);
    expect(runtime.alive).toBe(0);
    // Asked again as it is, it is still not there — and it does not start by itself.
    await expect(runtime.run(10)).resolves.toEqual({ kind: "failed" });
    runtime.warm();
    expect(workers).toHaveLength(1);
    // Tried again, it is another worker; and the one let go is not listened to.
    runtime.retry();
    expect(runtime.status).toBe("loading");
    expect(workers).toHaveLength(2);
    expect(runtime.starts).toBe(2);
    expect(runtime.alive).toBe(1);
    workers[0]!.say({ type: "ready" });
    expect(runtime.status).toBe("loading");
    const again = runtime.run(20);
    workers[1]!.say({ type: "ready" });
    workers[1]!.answer();
    await expect(again).resolves.toEqual({ kind: "result", mass: 20, radius: 59 });
  });

  it("does not give up a start that has come up in time", () => {
    const { runtime, workers } = made();
    runtime.warm();
    workers[0]!.say({ type: "ready" });
    vi.advanceTimersByTime(60000);
    expect(runtime.status).toBe("ready");
    expect(workers[0]!.terminated).toBe(false);
  });

  it("is let go when the floor is left, and made again by whoever comes back", async () => {
    const { runtime, workers } = made();
    const asked = runtime.run(10);
    runtime.release();
    await expect(asked).resolves.toEqual({ kind: "dropped" });
    expect(runtime.status).toBe("idle");
    expect(runtime.alive).toBe(0);
    expect(workers[0]!.terminated).toBe(true);
    expect(workers[0]!.onmessage).toBeNull();
    runtime.release();
    // Thirty visits: thirty workers one after another, never two.
    for (let visit = 0; visit < 30; visit += 1) {
      runtime.warm();
      expect(runtime.alive).toBe(1);
      runtime.release();
      expect(runtime.alive).toBe(0);
    }
    expect(workers).toHaveLength(31);
    expect(workers.every((worker) => worker.terminated)).toBe(true);
  });
});

describe("the Lab's Python itself: the site's own worker, with the real interpreter", () => {
  const file = fileURLToPath(new URL(`../../public${PYTHON_WORKER}`, import.meta.url));

  it("is one fixed function: nothing a visitor types is ever part of the program", () => {
    const source = readFileSync(file, "utf8");
    // The program of the brief, as it was given.
    expect(source).toContain(
      ["def calcular_raio(massa):", "    if type(massa) is not int or not 5 <= massa <= 30:", '        raise ValueError("massa")', "    raio_km = 2.95 * massa", "    return raio_km"].join("\n"),
    );
    // The only Python ever run is that constant: once, when the interpreter comes up.
    expect(source.match(/runPython(Async)?\(/g)).toEqual(["runPython("]);
    expect(source).toContain("python.runPython(PROGRAM)");
    expect(source).not.toMatch(/\beval\(|new Function|importScripts|fetch\(|XMLHttpRequest|WebSocket/);
    // The interpreter is the site's own file, beside the worker.
    expect(source).toContain('from "./micropython-1.29.0-6/micropython.mjs"');
    expect(source).not.toMatch(/https?:\/\//);
  });

  it("works out the radius of the horizon in Python, and refuses what is not a mass", async () => {
    vi.useRealTimers();
    const heard: { type: string; id?: number; mass?: number; radius?: number; reason?: string }[] = [];
    let listener: ((event: { data: unknown }) => void) | null = null;
    // The two things a worker has that Node has not.
    vi.stubGlobal("postMessage", (message: (typeof heard)[number]) => heard.push(message));
    vi.stubGlobal("addEventListener", (type: string, handler: (event: { data: unknown }) => void) => {
      if (type === "message") listener = handler;
    });
    try {
      await import(/* @vite-ignore */ pathToFileURL(file).href);
      await vi.waitFor(() => expect(heard.length).toBeGreaterThan(0), { timeout: 15000, interval: 20 });
      expect(heard[0]!.type).toBe("ready");
      const ask = async (mass: unknown) => {
        const id = heard.length + 100;
        const before = heard.length;
        listener!({ data: { type: "run", id, mass } });
        await vi.waitFor(() => expect(heard.length).toBeGreaterThan(before), { timeout: 5000, interval: 5 });
        const answer = heard[heard.length - 1]!;
        expect(answer.id).toBe(id);
        return answer;
      };
      for (const [mass, radius] of [
        [5, 14.75],
        [10, 29.5],
        [20, 59],
        [30, 88.5],
      ] as const) {
        const answer = await ask(mass);
        expect(answer.type).toBe("result");
        expect(answer.mass).toBe(mass);
        expect(answer.radius).toBeCloseTo(radius, 9);
      }
      // Every mass of the range, against the same multiplication done here.
      for (let mass = MASS.least; mass <= MASS.most; mass += 1) expect((await ask(mass)).radius, String(mass)).toBeCloseTo(KM_PER_SUN * mass, 9);
      // Whole numbers out of the range are refused by Python; what is not a whole number never reaches it.
      for (const mass of [0, 4, 31, -1, 1.5, "10", "1e1", "dez", null, true, [10], { mass: 10 }]) {
        const answer = await ask(mass);
        expect(answer.type, JSON.stringify(mass)).toBe("error");
        expect(answer.reason, JSON.stringify(mass)).toBe("value");
      }
      // A message that is not a request is not answered.
      const before = heard.length;
      listener!({ data: { type: "eval", code: "print(1)" } });
      listener!({ data: null });
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(heard.length).toBe(before);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30000);
});

describe("the exercise where there is no scene", () => {
  const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

  it("is two lines of code and an example written out, in every language", () => {
    expect(EXAMPLE_LINES).toBe("massa = 10\nraio_km = 2.95 * massa");
    for (const locale of LOCALES) {
      const { hole } = DICTIONARIES[locale].index;
      expect(hole.title.length, locale).toBeGreaterThan(10);
      // What the page of text says is what the exercise computes: the constant, the range, and ten Suns.
      expect(hole.line, locale).toContain(formatNumber(KM_PER_SUN, locale));
      expect(hole.line, locale).toMatch(new RegExp(`\\b${MASS.least}\\b.*\\b${MASS.most}\\b`));
      expect(hole.line, locale).toContain("Python");
      expect(hole.example, locale).toContain("massa = 10");
      expect(hole.example, locale).toContain(`${formatNumber(KM_PER_SUN * MASS.suggested, locale)} km`);
      expect(hole.example, locale).toContain(`${formatNumber(KM_PER_SUN * 20, locale)} km`);
    }
  });

  it("is on the page of text without the interpreter, the worker or the renderer", () => {
    const page = read("../../src/components/experience/SiteIndex.tsx");
    expect(page).toContain('data-index="hole"');
    expect(page).toContain("EXAMPLE_LINES");
    expect(page).not.toMatch(/python\/runtime|new Worker|from "three"|@react-three/);
    // What it takes the example from brings nothing with it but the dictionary's list of languages.
    const mass = read("../../src/game/python/mass.ts");
    expect([...mass.matchAll(/from "([^"]+)"/g)].map((found) => found[1])).toEqual(["@/i18n/config"]);
    // The light version shares none of the Lab: nothing of the exercise is in it.
    for (const file of ["LightPage.tsx", "work.ts"]) expect(read(`../../src/components/light/${file}`), file).not.toMatch(/game\/python|micropython|index\.hole|HolePanel/i);
  });
});
