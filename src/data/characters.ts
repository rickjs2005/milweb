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
