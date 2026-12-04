import type { CharacterModelId } from "@/game/characters/contract";

export interface CharacterDefinition {
  /**
   * Also the key of the line under the name on the selection screen, which is written per
   * language in the dictionaries (`characters`).
   */
  readonly id: string;
  /** A person's name: the same in every language. */
  readonly name: string;
  readonly model: CharacterModelId;
  /** Standing height in metres. */
  readonly height: number;
}

/**
 * Who the visitor can be: two people in plain clothes, from Quaternius's public-domain
 * modular packs. Their clothes are recoloured by the packer to the site's palette — paper,
 * ink, and the signal colour on the feet.
 */
export const CHARACTERS = [
  {
    id: "rafa",
    name: "Rafa",
    model: "casual-man",
    height: 1.78,
  },
  {
    id: "nina",
    name: "Nina",
    model: "casual-woman",
    height: 1.68,
  },
] as const satisfies readonly CharacterDefinition[];

export type CharacterId = (typeof CHARACTERS)[number]["id"];

export const DEFAULT_CHARACTER: CharacterId = CHARACTERS[0].id;

export const isCharacterId = (value: unknown): value is CharacterId =>
  CHARACTERS.some((character) => character.id === value);

export const characterById = (id: CharacterId): CharacterDefinition =>
  CHARACTERS.find((character) => character.id === id) ?? CHARACTERS[0];

/** The models the roster needs loaded, each once. */
export const ROSTER_MODELS: readonly CharacterModelId[] = [...new Set(CHARACTERS.map((character) => character.model))];

/**
 * Who is behind the desk in the lobby: always the same person, whoever walks in. She is not on
 * the roster — nobody plays her — and her name, like theirs, is the same in every language.
 */
export const RECEPTIONIST = {
  id: "samili",
  name: "Samili",
  model: "dress-woman",
  height: 1.66,
} as const satisfies CharacterDefinition;

/**
 * Who receives in the office: the figure that stands for Rick, at his place behind the desk.
 * Nobody plays him either. He is a stand-in of his build and dress — a black T-shirt, short dark
 * hair, as in the picture of him the light site shows — and not a likeness. His file comes with
 * the office's floor, on the ride up: it is not among what the building loads before it opens.
 */
export const HOST = {
  id: "rick",
  name: "Rick",
  model: "tee-man",
  height: 1.76,
} as const satisfies CharacterDefinition;

/** Every model the building needs loaded before it opens: the roster's, and the receptionist's. */
export const CAST_MODELS: readonly CharacterModelId[] = [...new Set([...ROSTER_MODELS, RECEPTIONIST.model])];
