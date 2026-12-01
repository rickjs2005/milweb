import { afterEach, describe, expect, it, vi } from "vitest";
import { AssetLoadError, download, preload } from "@/game/assets/download";

const bytes = (length: number) => Uint8Array.from({ length }, (_, index) => index % 251);
const answer = (length = 1000, status = 200) => new Response(bytes(length), { status });

/** Every address in a test is its own: the list of files asked for early outlives a test. */
let serial = 0;
const address = () => `/models/test-${(serial += 1)}.bin`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a download", () => {
  it("reads the whole file and says how much has come", async () => {
    const fetched = vi.fn(async () => answer(4096));
    vi.stubGlobal("fetch", fetched);
    const seen: number[] = [];
    const file = await download(address(), "the building model", (received) => seen.push(received), new AbortController().signal);
    expect(new Uint8Array(file)).toEqual(bytes(4096));
    expect(seen.at(-1)).toBe(4096);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it("names the file that would not come", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer(0, 404)));
    const failed = download(address(), "the baked lighting", () => {}, new AbortController().signal);
    await expect(failed).rejects.toBeInstanceOf(AssetLoadError);
    await expect(failed).rejects.toMatchObject({ code: "lighting" });
  });
});

describe("a file asked for early", () => {
  it("is asked for once: the download takes the answer that is already on its way", async () => {
    const fetched = vi.fn(async () => answer(2000));
    vi.stubGlobal("fetch", fetched);
    const url = address();
    preload(url);
    preload(url);
    expect(fetched).toHaveBeenCalledTimes(1);
    const file = await download(url, "the baked lighting", () => {}, new AbortController().signal);
    expect(file.byteLength).toBe(2000);
    expect(fetched).toHaveBeenCalledTimes(1);

    // The early answer was for one reader: the next download asks again.
    await download(url, "the baked lighting", () => {}, new AbortController().signal);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("is asked for again when the early attempt failed, or answered with an error", async () => {
    const fetched = vi
      .fn<() => Promise<Response>>()
      // Asked for early and dropped; asked for again. Asked for early and refused; asked for again.
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockImplementationOnce(async () => answer(300))
      .mockResolvedValueOnce(answer(0, 503))
      .mockImplementation(async () => answer(300));
    vi.stubGlobal("fetch", fetched);

    const dropped = address();
    preload(dropped);
    expect((await download(dropped, "the building model", () => {}, new AbortController().signal)).byteLength).toBe(300);

    const refused = address();
    preload(refused);
    expect((await download(refused, "the building model", () => {}, new AbortController().signal)).byteLength).toBe(300);
    expect(fetched).toHaveBeenCalledTimes(4);
  });

  it("waits for whoever really wants it: a reader that gives up leaves it for the next", async () => {
    let release: (response: Response) => void = () => {};
    const fetched = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
    vi.stubGlobal("fetch", fetched);
    const url = address();
    preload(url);

    // In development everything mounts twice: the first reader is gone before the answer comes.
    const first = new AbortController();
    const gone = download(url, "the baked lighting", () => {}, first.signal);
    first.abort();
    const stayed = download(url, "the baked lighting", () => {}, new AbortController().signal);
    release(answer(1234));

    await expect(gone).rejects.toMatchObject({ name: "AbortError" });
    expect((await stayed).byteLength).toBe(1234);
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it("stops being read when its reader gives up half way, and is never taken for a whole file", async () => {
    let feed: ReadableStreamDefaultController<Uint8Array> | null = null;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        feed = controller;
        controller.enqueue(bytes(100));
      },
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body)));
    const url = address();
    preload(url);

    const controller = new AbortController();
    const seen: number[] = [];
    const reading = download(url, "the building model", (received) => seen.push(received), controller.signal);
    await vi.waitFor(() => expect(seen).toEqual([100]));
    controller.abort();
    await expect(reading).rejects.toMatchObject({ name: "AbortError" });
    expect(feed).not.toBeNull();
  });
});
