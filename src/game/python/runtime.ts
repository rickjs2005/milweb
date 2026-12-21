/**
 * The Lab's Python, from the page's side: a dedicated worker that holds a MicroPython interpreter
 * (public/python/horizon.worker.mjs, its files served by the site itself) and one function in it.
 *
 *   started on demand   nothing of it is fetched until somebody comes near the railing or takes
 *                       the invitation there (`warm`); the building's own load knows nothing of it.
 *   one worker          asked for twice, it is the same one; it is let go when the floor is left
 *                       (`release`), and made again by whoever comes back.
 *   one request         a mass asked for while it is still starting waits; a second one takes the
 *                       first one's place (the first is told it was dropped), so that one request
 *                       only ever reaches the interpreter, and the answer that comes back is for
 *                       the mass on the screen. `cancel` drops the one waiting: whoever left is
 *                       told nothing.
 *   no pretending       if it cannot be started — the files did not come, the browser will not
 *                       run it, it took too long — it says so (`failed`), and nothing is worked
 *                       out in its place.
 *
 * The mass given here has been checked already (game/python/mass.ts); the worker and the Python
 * program check it again, each for itself.
 */

/** Where it is: not asked for yet, starting, there, or not to be had. */
export type PythonStatus = "idle" | "loading" | "ready" | "failed";

/** What came of a request: Python's own number; Python refusing the mass; no Python; or the request dropped for another, or by leaving. */
export type PythonOutcome =
  | { readonly kind: "result"; readonly mass: number; readonly radius: number }
  | { readonly kind: "refused" }
  | { readonly kind: "failed" }
  | { readonly kind: "dropped" };

/** As much of a Worker as is used here: tests hand in one of their own. */
export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}
export type WorkerFactory = () => WorkerLike;

/** The worker's address: a module of the site's own, beside the interpreter it loads. */
export const PYTHON_WORKER = "/python/horizon.worker.mjs";

const browserWorker: WorkerFactory = () => new Worker(PYTHON_WORKER, { type: "module", name: "milweb-python" }) as unknown as WorkerLike;

interface Waiting {
  readonly id: number;
  readonly mass: number;
  /** Whether it has been handed to the worker (only once the interpreter is up). */
  sent: boolean;
  readonly settle: (outcome: PythonOutcome) => void;
}

export class PythonRuntime {
  private worker: WorkerLike | null = null;
  private state: PythonStatus = "idle";
  private tickets = 0;
  private waiting: Waiting | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly listeners = new Set<() => void>();
  private begun = 0;
  /** How many workers have been made since the page loaded, and how many are alive (0 or 1): tests and tools read them. */
  starts = 0;
  /** How long the last start took, from asking for the worker to the interpreter being up (ms); null until it is. */
  readyAfter: number | null = null;

  /**
   * @param create   makes the worker
   * @param patience how long a start may take before it is given up (ms)
   */
  constructor(
    private readonly create: WorkerFactory = browserWorker,
    private readonly patience = 20000,
  ) {}

  get status(): PythonStatus {
    return this.state;
  }

  get alive(): number {
    return this.worker ? 1 : 0;
  }

  /** Whether a request is waiting for its answer. */
  get busy(): boolean {
    return this.waiting !== null;
  }

  /** Tells `listener` whenever the status changes. @returns how to stop */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private become(state: PythonStatus): void {
    if (this.state === state) return;
    this.state = state;
    for (const listener of [...this.listeners]) listener();
  }

  /** Starts it, if it has not been: somebody is near the railing, or has been invited to it. */
  warm(): void {
    if (this.state !== "idle") return;
    this.start();
  }

  private start(): void {
    this.drop();
    this.begun = Date.now();
    this.readyAfter = null;
    let worker: WorkerLike;
    try {
      worker = this.create();
    } catch {
      this.fail();
      return;
    }
    this.worker = worker;
    this.starts += 1;
    worker.onmessage = (event) => {
      // An answer from a worker that has been let go is nobody's.
      if (this.worker !== worker) return;
      this.hear(event.data);
    };
    worker.onerror = () => {
      if (this.worker === worker) this.fail();
    };
    this.timer = setTimeout(() => {
      if (this.worker === worker && this.state === "loading") this.fail();
    }, this.patience);
    this.become("loading");
  }

  private hear(data: unknown): void {
    if (typeof data !== "object" || data === null) return;
    const message = data as { type?: unknown; id?: unknown; mass?: unknown; radius?: unknown; reason?: unknown };
    if (message.type === "ready") {
      if (this.state !== "loading") return;
      this.clearTimer();
      this.readyAfter = Date.now() - this.begun;
      this.become("ready");
      this.send();
      return;
    }
    if (message.type === "failed") {
      this.fail();
      return;
    }
    // An answer: only the one being waited for counts, and only for the mass that was asked.
    const waiting = this.waiting;
    if (!waiting || !waiting.sent || message.id !== waiting.id) return;
    if (message.type === "result") {
      if (message.mass !== waiting.mass || typeof message.radius !== "number" || !Number.isFinite(message.radius)) return;
      this.waiting = null;
      waiting.settle({ kind: "result", mass: waiting.mass, radius: message.radius });
    } else if (message.type === "error") {
      this.waiting = null;
      waiting.settle(message.reason === "value" ? { kind: "refused" } : { kind: "failed" });
    }
  }

  /** Hands the waiting request to the interpreter, once, when it is up. */
  private send(): void {
    const waiting = this.waiting;
    if (!waiting || waiting.sent || this.state !== "ready" || !this.worker) return;
    waiting.sent = true;
    try {
      this.worker.postMessage({ type: "run", id: waiting.id, mass: waiting.mass });
    } catch {
      this.fail();
    }
  }

  /**
   * Asks Python for the radius of the horizon of a black hole of `mass` Suns. Starts the
   * interpreter if nobody has; while it starts, the request waits. A request already waiting is
   * dropped for this one.
   */
  run(mass: number): Promise<PythonOutcome> {
    this.cancel();
    if (!Number.isInteger(mass)) return Promise.resolve({ kind: "refused" });
    return new Promise((settle) => {
      this.tickets += 1;
      this.waiting = { id: this.tickets, mass, sent: false, settle };
      if (this.state === "failed") {
        this.waiting = null;
        settle({ kind: "failed" });
      } else if (this.state === "idle") this.start();
      else this.send();
    });
  }

  /** Drops the request that is waiting, if any: its answer, should it still come, goes nowhere. */
  cancel(): void {
    const waiting = this.waiting;
    if (!waiting) return;
    this.waiting = null;
    waiting.settle({ kind: "dropped" });
  }

  /** Tries to start it again after it could not be. */
  retry(): void {
    if (this.state !== "failed") return;
    this.start();
  }

  private fail(): void {
    this.drop();
    const waiting = this.waiting;
    this.waiting = null;
    this.become("failed");
    waiting?.settle({ kind: "failed" });
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private drop(): void {
    this.clearTimer();
    const worker = this.worker;
    this.worker = null;
    if (!worker) return;
    worker.onmessage = null;
    worker.onerror = null;
    try {
      worker.terminate();
    } catch {
      // Already gone.
    }
  }

  /** Lets the worker go: the floor is left. Whoever was waiting is told it was dropped. */
  release(): void {
    this.cancel();
    this.drop();
    this.become("idle");
  }
}

/** The building's one Python. */
export const python = new PythonRuntime();
