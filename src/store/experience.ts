import { create } from "zustand";
import { ASSET_CODE } from "@/game/assets/download";
import type { DeviceSignals } from "@/game/quality/detect";

/**
 * Coarse state of the whole experience. Nothing per-frame ever lives here.
 *
 *   boot → loading → ready → select ⇄ tour
 *                              ⇅
 *                           playing
 */
export type ExperiencePhase =
  | "boot" // server render, before the capability check
  | "loading" // assets streaming and the scene warming up
  | "ready" // everything is on the GPU, waiting for the visitor's gesture
  | "select" // choosing who walks in, in front of the building
  | "tour" // composed views of the exterior, with no character on stage
  | "playing" // the visitor controls their character
  | "error" // recoverable failure: asset, renderer, lost context
  | "unsupported"; // no WebGL 2: static fallback

export type ExperienceErrorKind = "asset" | "renderer" | "context-lost";

/**
 * Exactly what went wrong, as a code. The interface has a sentence for each one in every
 * language (dictionary: `error.reason`); nothing below the interface writes that sentence.
 *
 *   building · lighting · character   a file of the world did not arrive, or was not what it should be
 *   world                             the world could not be put together, for any other reason
 *   warmup                            everything arrived, but the graphics card could not prepare it
 *   crash                             the scene stopped while it was running
 *   memory                            the browser took the graphics memory back (lost context)
 */
export const ERROR_CODES = [...Object.values(ASSET_CODE), "world", "warmup", "crash", "memory"] as const;
export type ExperienceErrorCode = (typeof ERROR_CODES)[number];

export interface ExperienceError {
  readonly kind: ExperienceErrorKind;
  readonly code: ExperienceErrorCode;
  /** Technical detail for the console and the support line under the message. Never translated. */
  readonly detail?: string;
}

/** A failure, as whoever met it reports it. */
export interface ExperienceFailure {
  readonly kind: ExperienceErrorKind;
  readonly code?: ExperienceErrorCode;
  /**
   * For reporters that describe the failure in words instead of naming its code (see errorCode).
   * It is read to find the code and for nothing else: the visitor never sees it.
   */
  readonly message?: string;
  readonly detail?: string;
}

/** What is said when a failure names no code: the plainest sentence of its kind. */
const PLAIN_CODE: Record<ExperienceErrorKind, ExperienceErrorCode> = {
  asset: "world",
  renderer: "crash",
  "context-lost": "memory",
};

/**
 * Failures still reported as an English sentence, and the code each one stands for. The world's
 * loaders (src/game/world) do this; once they pass `code` themselves, this list goes away.
 * A unit test checks that every sentence here is still written somewhere in that folder.
 */
export const FAILURES_IN_WORDS: Readonly<Record<string, ExperienceErrorCode>> = {
  "The world could not be put together.": "world",
  "The building loaded, but the graphics card could not prepare it.": "warmup",
};

const isErrorCode = (value: string | undefined): value is ExperienceErrorCode =>
  ERROR_CODES.includes(value as ExperienceErrorCode);

/** The code of a failure, however it was reported. */
export function errorCode({ kind, code, message }: ExperienceFailure): ExperienceErrorCode {
  if (code) return code;
  // An AssetLoadError's message is its code.
  if (isErrorCode(message)) return message;
  if (message !== undefined && Object.hasOwn(FAILURES_IN_WORDS, message)) return FAILURES_IN_WORDS[message]!;
  return PLAIN_CODE[kind];
}

const TRANSITIONS: Record<ExperiencePhase, readonly ExperiencePhase[]> = {
  boot: ["loading", "unsupported"],
  loading: ["ready", "error"],
  ready: ["select", "error"],
  select: ["tour", "playing", "error"],
  tour: ["select", "error"],
  playing: ["select", "error"],
  error: ["loading"],
  unsupported: [],
};

export function canTransition(from: ExperiencePhase, to: ExperiencePhase): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Phases in which the 3D scene is on screen. */
export const isOnStage = (phase: ExperiencePhase): boolean =>
  phase === "select" || phase === "tour" || phase === "playing";

interface ExperienceState {
  phase: ExperiencePhase;
  /** 0..1 while loading. */
  progress: number;
  /** What is being prepared right now, shown next to the percentage. */
  activity: string;
  error: ExperienceError | null;
  /** Bumped by retry(); the canvas uses it as key so a retry starts from a clean renderer. */
  attempt: number;
  /** What the capability check learned about this device; null until it ran. */
  device: DeviceSignals | null;

  begin: (capability: { supported: boolean; device: DeviceSignals }) => void;
  reportProgress: (progress: number, activity?: string) => void;
  markReady: () => void;
  /** The visitor's first gesture: from the loading screen to the character selection. */
  enter: () => void;
  openTour: () => void;
  closeTour: () => void;
  startPlaying: () => void;
  /** Back from the game to the character selection. */
  changeCharacter: () => void;
  fail: (failure: ExperienceFailure) => void;
  retry: () => void;
}

export const useExperience = create<ExperienceState>()((set, get) => {
  const go = (to: ExperiencePhase, patch: Partial<ExperienceState> = {}): boolean => {
    if (!canTransition(get().phase, to)) return false;
    set({ ...patch, phase: to });
    return true;
  };

  return {
    phase: "boot",
    progress: 0,
    activity: "",
    error: null,
    attempt: 0,
    device: null,

    begin: ({ supported, device }) => {
      go(supported ? "loading" : "unsupported", { device });
    },

    reportProgress: (progress, activity) => {
      if (get().phase !== "loading") return;
      const clamped = Math.min(1, Math.max(0, progress));
      // Progress never runs backwards, whatever order the downloads report in.
      set((state) => ({
        progress: Math.max(state.progress, clamped),
        activity: activity ?? state.activity,
      }));
    },

    markReady: () => {
      go("ready", { progress: 1, activity: "" });
    },

    enter: () => {
      go("select");
    },

    openTour: () => {
      if (get().phase === "select") go("tour");
    },

    closeTour: () => {
      if (get().phase === "tour") go("select");
    },

    startPlaying: () => {
      go("playing");
    },

    changeCharacter: () => {
      if (get().phase === "playing") go("select");
    },

    fail: (failure) => {
      go("error", { error: { kind: failure.kind, code: errorCode(failure), detail: failure.detail } });
    },

    retry: () => {
      go("loading", {
        error: null,
        progress: 0,
        activity: "",
        attempt: get().attempt + 1,
      });
    },
  };
});
