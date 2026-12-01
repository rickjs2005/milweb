/**
 * The files the visitor can be told about: the name each loader gives its file, and the code
 * the interface knows it by. A loader says which file it was; the sentence the visitor reads is
 * written by the interface, in the visitor's language (dictionary: `error.reason`).
 * A unit test checks that every name here is still the one a loader uses.
 */
export const ASSET_CODE = {
  "the building model": "building",
  "the baked lighting": "lighting",
  "the character model": "character",
} as const;

export type AssetCode = (typeof ASSET_CODE)[keyof typeof ASSET_CODE];

/** The code of the file a loader names; null for a file the interface has no sentence about. */
export function assetCode(asset: string): AssetCode | null {
  return Object.hasOwn(ASSET_CODE, asset) ? ASSET_CODE[asset as keyof typeof ASSET_CODE] : null;
}

/** A download or decode failure: which file, as a code, and the technical detail for us. */
export class AssetLoadError extends Error {
  readonly code: AssetCode | null;

  constructor(
    /** The loader's own name for the file. For us: the visitor is never shown it. */
    readonly asset: string,
    readonly detail: string,
    options?: ErrorOptions,
  ) {
    const code = assetCode(asset);
    // For a file the interface can name, the message is its code and not a sentence: whoever
    // hands it on (the world's loader gives `error.message` to the experience store) hands on
    // something every language can say. Any other file keeps a description for the console.
    super(code ?? `Could not load ${asset}.`, options);
    this.name = "AssetLoadError";
    this.code = code;
  }
}

/** Files asked for ahead of whoever will read them: address -> the answer on its way. */
const early = new Map<string, Promise<Response>>();

/**
 * Starts fetching a file before the code that reads it has even loaded: the scene's own script
 * is the largest thing on the page, and the building's light can travel while it does. The
 * next `download` of the same address takes this answer instead of asking again; if nobody
 * does, or it failed, nothing is lost but the attempt.
 */
export function preload(url: string): void {
  if (typeof fetch !== "function" || early.has(url)) return;
  const pending = fetch(url);
  // Not an error yet: nobody has asked for the file, and `download` will ask again.
  pending.catch(() => {});
  early.set(url, pending);
}

/**
 * The answer already on its way for this address, if it is one that can still be read. A caller
 * that gives up while waiting leaves it where it is, for whoever asks next (in development
 * React mounts everything twice: the first asker is gone before the answer comes).
 */
async function takeEarly(url: string, signal: AbortSignal): Promise<Response | null> {
  const pending = early.get(url);
  if (!pending) return null;
  let response: Response | null = null;
  try {
    response = await pending;
  } catch {
    // It failed before anybody wanted it: forgotten, and asked for again.
  }
  signal.throwIfAborted();
  if (early.get(url) !== pending) return null;
  early.delete(url);
  return response?.ok && !response.bodyUsed ? response : null;
}

/**
 * Streams a file, reporting bytes as they arrive. Rejects with AssetLoadError on a network
 * failure or a non-2xx answer; an abort rejects with the signal's own reason.
 */
export async function download(
  url: string,
  asset: string,
  onBytes: (received: number) => void,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  let response = await takeEarly(url, signal);
  if (!response) {
    try {
      response = await fetch(url, { signal });
    } catch (error) {
      if (signal.aborted) throw error;
      throw new AssetLoadError(asset, `Network error fetching ${url}`, { cause: error });
    }
  }
  if (!response.ok) {
    throw new AssetLoadError(asset, `${url} answered ${response.status} ${response.statusText}`.trim());
  }
  if (!response.body) return response.arrayBuffer();

  const reader = response.body.getReader();
  // An answer that was asked for early does not know about this signal: stop reading it by hand.
  const stop = () => void reader.cancel().catch(() => {});
  signal.addEventListener("abort", stop, { once: true });
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      onBytes(received);
    }
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AssetLoadError(asset, `Connection dropped while reading ${url}`, { cause: error });
  } finally {
    signal.removeEventListener("abort", stop);
  }
  // A reader that was cancelled ends quietly, with half a file: that is an abort, not a file.
  signal.throwIfAborted();

  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

/**
 * Turns several byte counters into one 0..1 figure. Each part reports its own running total;
 * the listener gets the sum over the total announced up front.
 */
export function createByteProgress(
  sizes: Record<string, number>,
  onProgress: (received: number, total: number) => void,
): Record<string, (received: number) => void> {
  const total = Object.values(sizes).reduce((sum, bytes) => sum + bytes, 0);
  const received: Record<string, number> = {};
  const reporters: Record<string, (bytes: number) => void> = {};
  for (const key of Object.keys(sizes)) {
    received[key] = 0;
    reporters[key] = (bytes) => {
      received[key] = bytes;
      const sum = Object.values(received).reduce((a, b) => a + b, 0);
      onProgress(Math.min(total, sum), total);
    };
  }
  return reporters;
}
