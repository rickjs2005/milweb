import manifest from "./manifest.json";

/**
 * Character asset contract. tools/characters/pack.mjs produces files that honour it and
 * measures the numbers below; anyone adding a character has to match it.
 *
 * File      one GLB per character model, Meshopt-compressed, no embedded lights or cameras
 * Rig       one skinned humanoid; clips are in-place cycles (no root motion)
 * Facing    +Z forward, +Y up, feet on y = 0 in the idle pose, any uniform scale
 *           (the packer measures the height; the runtime scales to the roster's height)
 * Clips     required: idle, walk, run
 *           carried when present: greet, interact — gestures, made once over the cycle
 *           authored at any pace: the packer measures each cycle's stride and the runtime
 *           plays it at the rate that matches the ground covered
 * Surface   one mesh in one material, named `figure`, and no textures: colour lives in the
 *           vertices (COLOR_0, scene-linear), written by the packer from the entry's table
 * Budget    up to 30 000 triangles and 1 draw call per character
 */
export const LOCOMOTION_CLIPS = ["idle", "walk", "run"] as const;
export type LocomotionClip = (typeof LOCOMOTION_CLIPS)[number];

/**
 * Gestures, carried when the source has them: a wave (the receptionist greets with it) and a
 * reach of the hand (the visitor's character uses what is within reach with it).
 */
export const OPTIONAL_CLIPS = ["greet", "interact"] as const;
/**
 * Gestures no file carries, worked out from a figure's own skeleton when it is taught them (hand.ts, posture.ts): an open
 * hand held out to either side, a hand that touches a screen, and a small wave with the elbow by the body.
 */
export const MADE_GESTURES = ["indicateLeft", "indicateRight", "touch", "wave"] as const;
export type MadeGesture = (typeof MADE_GESTURES)[number];
export type GestureClip = (typeof OPTIONAL_CLIPS)[number] | MadeGesture;

/** Ways of standing no file carries either (posture.ts): held for as long as they are asked for, over the standing cycle. */
export const STANCES = ["ease", "listen", "work", "casting"] as const;
export type StanceName = (typeof STANCES)[number];

/** The one material a packed character wears. */
export const FIGURE_MATERIAL = "figure";

export interface CharacterClipInfo {
  readonly duration: number;
  /** Ground speed the cycle was animated for, in the file's own units per second. */
  readonly speed?: number;
}

export interface CharacterAsset {
  readonly url: string;
  readonly bytes: number;
  readonly triangles: number;
  readonly drawCalls: number;
  /** A stand-in for art that does not exist yet. The interface says so wherever it shows. */
  readonly provisional: boolean;
  readonly credit: string;
  /** Standing height and lowest point in the file's own units, measured in the idle pose. */
  readonly height: number;
  readonly feetY: number;
  readonly radius: number;
  readonly clips: Readonly<Record<string, CharacterClipInfo>>;
}

export type CharacterModelId = keyof typeof manifest.characters;

export const CHARACTER_ASSETS: Readonly<Record<CharacterModelId, CharacterAsset>> = manifest.characters;

export const CHARACTER_MODEL_IDS = Object.keys(manifest.characters) as CharacterModelId[];
