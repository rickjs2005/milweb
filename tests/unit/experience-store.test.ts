import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { ASSET_CODE, assetCode, AssetLoadError } from "@/game/assets/download";
import type { DeviceSignals } from "@/game/quality/detect";
import {
  canTransition,
  ERROR_CODES,
  errorCode,
  FAILURES_IN_WORDS,
  isOnStage,
  useExperience,
  type ExperienceFailure,
  type ExperiencePhase,
} from "@/store/experience";

const device: DeviceSignals = { gpu: "integrated", coarsePointer: false, deviceMemory: 8 };
const store = () => useExperience.getState();

/** The text of every source file under a folder of the project, in one string. */
function sources(folder: string): string {
  const root = join(process.cwd(), folder);
  return readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => readFileSync(join(root, file), "utf8"))
    .join("\n");
}
const PHASES: ExperiencePhase[] = ["boot", "loading", "ready", "select", "tour", "playing", "error", "unsupported"];

beforeEach(() => {
  useExperience.setState({
    phase: "boot",
    progress: 0,
    activity: "",
    error: null,
    attempt: 0,
    device: null,
  });
});

describe("experience phases", () => {
  it("walks the happy path: load, enter, choose, play", () => {
    store().begin({ supported: true, device });
    expect(store().phase).toBe("loading");
    expect(store().device).toEqual(device);

    store().reportProgress(0.4, "Downloading");
    store().markReady();
    expect(store().phase).toBe("ready");
    expect(store().progress).toBe(1);

    store().enter();
    expect(store().phase).toBe("select");
    store().startPlaying();
    expect(store().phase).toBe("playing");
  });

  it("lets the visitor tour the building and come back to the selection", () => {
    useExperience.setState({ phase: "select" });
    store().openTour();
    expect(store().phase).toBe("tour");
    store().startPlaying();
    expect(store().phase).toBe("tour"); // play only starts from the selection
    store().closeTour();
    expect(store().phase).toBe("select");
  });

  it("returns from the game to the selection, and nowhere else", () => {
    useExperience.setState({ phase: "playing" });
    store().openTour();
    store().closeTour();
    expect(store().phase).toBe("playing");
    store().changeCharacter();
    expect(store().phase).toBe("select");
    store().changeCharacter();
    expect(store().phase).toBe("select");
  });

  it("goes to the static fallback when WebGL 2 is missing and stays there", () => {
    store().begin({ supported: false, device });
    expect(store().phase).toBe("unsupported");
    store().markReady();
    store().enter();
    store().startPlaying();
    store().retry();
    expect(store().phase).toBe("unsupported");
  });

  it("refuses to skip steps", () => {
    store().enter();
    store().startPlaying();
    expect(store().phase).toBe("boot");
    store().begin({ supported: true, device });
    store().enter();
    store().startPlaying();
    expect(store().phase).toBe("loading");
    store().markReady();
    store().startPlaying();
    expect(store().phase).toBe("ready");
  });

  it("is safe to begin twice (React strict mode runs effects twice)", () => {
    store().begin({ supported: true, device });
    store().markReady();
    store().begin({ supported: true, device });
    expect(store().phase).toBe("ready");
  });

  it("keeps progress monotonic and clamped", () => {
    store().begin({ supported: true, device });
    store().reportProgress(0.6, "Geometry");
    store().reportProgress(0.3, "Lightmap");
    expect(store().progress).toBe(0.6);
    expect(store().activity).toBe("Lightmap");
    store().reportProgress(7);
    expect(store().progress).toBe(1);
    store().reportProgress(-1);
    expect(store().progress).toBe(1);
  });

  it("ignores progress outside the loading phase", () => {
    store().reportProgress(0.5);
    expect(store().progress).toBe(0);
  });

  it.each<ExperiencePhase>(["loading", "ready", "select", "tour", "playing"])(
    "can fail from %s and recover",
    (phase) => {
      useExperience.setState({ phase });
      store().fail({ kind: "asset", code: "building" });
      expect(store().phase).toBe("error");
      expect(store().error?.kind).toBe("asset");

      store().retry();
      expect(store().phase).toBe("loading");
      expect(store().error).toBeNull();
      expect(store().progress).toBe(0);
      expect(store().attempt).toBe(1);
    },
  );

  it("does not let a late failure overwrite an error already shown", () => {
    useExperience.setState({ phase: "loading" });
    store().fail({ kind: "asset", code: "building" });
    store().fail({ kind: "context-lost", code: "memory" });
    expect(store().error).toEqual({ kind: "asset", code: "building" });
  });
});

describe("what went wrong", () => {
  /** The error the store keeps for a failure reported during loading. */
  const kept = (failure: ExperienceFailure) => {
    useExperience.setState({ phase: "loading", error: null });
    store().fail(failure);
    return store().error!;
  };

  it("is kept as a kind, a code and the technical detail: never as a sentence", () => {
    const error = kept({ kind: "renderer", code: "crash", detail: "Cannot read properties of undefined" });
    expect(error).toEqual({ kind: "renderer", code: "crash", detail: "Cannot read properties of undefined" });
    expect(Object.keys(error)).not.toContain("message");
    // Every code the store can keep is one the interface has a sentence for (see i18n.test.ts).
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
  });

  it("knows which file did not arrive from the loader's error", () => {
    for (const [asset, code] of Object.entries(ASSET_CODE)) {
      const error = new AssetLoadError(asset, "/models/file.glb answered 404");
      expect(error.code).toBe(code);
      // What the world's loader does with it: the message goes to the store as it is.
      expect(kept({ kind: "asset", message: error.message, detail: error.detail })).toEqual({
        kind: "asset",
        code,
        detail: "/models/file.glb answered 404",
      });
    }
  });

  it("says the plainest thing of the kind when nobody names a code", () => {
    expect(errorCode({ kind: "asset" })).toBe("world");
    expect(errorCode({ kind: "renderer" })).toBe("crash");
    expect(errorCode({ kind: "context-lost" })).toBe("memory");
    expect(errorCode({ kind: "renderer", message: "words nobody wrote down" })).toBe("crash");
    // A file the interface has no sentence about (the planet's maps, say) is not shown by name.
    const unnamed = new AssetLoadError("the map of the Earth", "/textures/earth.webp answered 500");
    expect(unnamed.code).toBeNull();
    expect(errorCode({ kind: "asset", message: unnamed.message })).toBe("world");
    // A name every object has is not a code either.
    expect(errorCode({ kind: "renderer", message: "constructor" })).toBe("crash");
    expect(assetCode("toString")).toBeNull();
  });

  it("still understands the failures the world reports in words", () => {
    expect(errorCode({ kind: "asset", message: "The world could not be put together." })).toBe("world");
    expect(
      errorCode({ kind: "renderer", message: "The building loaded, but the graphics card could not prepare it." }),
    ).toBe("warmup");
    // An explicit code always wins over the words.
    expect(errorCode({ kind: "renderer", code: "crash", message: "The world could not be put together." })).toBe("crash");
  });

  it("only bridges words and names the game still uses", () => {
    // These two lists match strings written in files this code does not own. If a loader is
    // reworded, its entry here is dead and the visitor gets the plainest sentence instead of the
    // exact one: reword the entry too, or better, make the loader pass the code.
    const world = sources("src/game/world");
    for (const sentence of Object.keys(FAILURES_IN_WORDS)) {
      expect(world.includes(`"${sentence}"`), `nothing in src/game/world says: ${sentence}`).toBe(true);
    }
    const loaders = world + sources("src/game/characters");
    for (const asset of Object.keys(ASSET_CODE)) {
      expect(loaders.includes(`"${asset}"`), `no loader names a file "${asset}"`).toBe(true);
    }
  });
});

describe("canTransition", () => {
  it("has no way out of unsupported and no way back into boot", () => {
    for (const to of PHASES) {
      expect(canTransition("unsupported", to)).toBe(false);
      expect(canTransition(to, "boot")).toBe(false);
    }
  });

  it("never reaches the game without passing the selection", () => {
    for (const from of PHASES) {
      expect(canTransition(from, "playing"), `${from} → playing`).toBe(from === "select");
    }
  });
});

describe("isOnStage", () => {
  it("is true exactly while the scene is what the visitor is looking at", () => {
    expect(PHASES.filter(isOnStage)).toEqual(["select", "tour", "playing"]);
  });
});
