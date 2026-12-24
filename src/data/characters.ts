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
/** The name somebody goes by when they say hello: the first of their names. */
export const firstName = (name: string): string => name.split(" ")[0] ?? name;

export const ROSTER_MODELS: readonly CharacterModelId[] = [...new Set(CHARACTERS.map((character) => character.model))];

/**
 * Who is behind the desk in the lobby: always the same person, whoever walks in. She is not on
 * the roster — nobody plays her — and her name, like theirs, is the same in every language.
 * Stephany Bernardi since 18 Dec 2026 (Rick's choice; she was Samili before): her full name at
 * the desk, the first one in her hello.
 */
export const RECEPTIONIST = {
  id: "stephany",
  name: "Stephany Bernardi",
  model: "dress-woman",
  height: 1.66,
  /** What the game draws on her (game/characters/props.ts): the glasses of Rick's brief of 23 Dec 2026. */
  props: ["spectacles"],
} as const satisfies CharacterDefinition & { readonly props: readonly GuideProp[] };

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

/**
 * The guides of the departments (15 Dec 2026): one on each floor nobody receives on, between the
 * doors of the lifts. Rick first chose agents of AI over people for those floors — MilWeb is Rick
 * working with AI — and then gave them names, posts and looks of their own: Sofia shows the
 * projects, Andre the films, Leon the Lab's research, Maya the sketch room's concepts. They keep
 * what they are: the plate over each says "agente de IA", and so does the panel they talk in.
 * Each is a figure of its own (tools/characters/pack.mjs), fetched with its floor on the ride,
 * holding what the game draws for it (game/characters/props.ts).
 */
export const GUIDE_FLOORS = ["projects", "sketches", "media", "lab"] as const;
export type GuideFloor = (typeof GUIDE_FLOORS)[number];
export const isGuideFloor = (id: string): id is GuideFloor => (GUIDE_FLOORS as readonly string[]).includes(id);

/** What a guide holds or wears, drawn by the game on its bones. */
/** The atelier's artist (Maya, 20 Dec 2026) also wears a work apron — its skirt and its bib — with stains of paint, and a pencil behind the ear. */
export type GuideProp = "tablet" | "badge" | "headphones" | "headset" | "glasses" | "spectacles" | "sketchbook" | "apron" | "bib" | "pencil";

export interface GuideDefinition extends CharacterDefinition {
  readonly floor: GuideFloor;
  readonly props: readonly GuideProp[];
}

export const GUIDES = {
  projects: { id: "sofia", name: "Sofia", model: "sofia", height: 1.68, floor: "projects", props: ["tablet", "badge"] },
  media: { id: "andre", name: "Andre", model: "andre", height: 1.8, floor: "media", props: ["headset"] },
  lab: { id: "leon", name: "Leon", model: "leon", height: 1.79, floor: "lab", props: ["glasses", "tablet"] },
  sketches: { id: "maya", name: "Maya", model: "maya", height: 1.67, floor: "sketches", props: ["sketchbook", "apron", "bib", "pencil"] },
} as const satisfies Readonly<Record<GuideFloor, GuideDefinition>>;

/**
 * The specialists of the departments (16 Dec 2026): one on each of those floors, who answers to
 * its director — the guide above — and works beside them. Rick asked for a building that works
 * even when nobody visits it, with people who talk to each other and report to whoever leads
 * them; he chose one specialist a floor. They are agents of AI too, and say so, as the guides do.
 * Caio develops the projects, Lara edits the films, Iara builds the Lab's prototypes, Theo draws
 * the sketch room's concepts.
 */
export const SPECIALISTS = {
  projects: { id: "caio", name: "Caio", model: "caio", height: 1.77, floor: "projects", props: ["glasses", "tablet"] },
  media: { id: "lara", name: "Lara", model: "lara", height: 1.64, floor: "media", props: ["headphones", "tablet"] },
  lab: { id: "iara", name: "Iara", model: "iara", height: 1.7, floor: "lab", props: ["sketchbook", "badge"] },
  sketches: { id: "theo", name: "Theo", model: "theo", height: 1.82, floor: "sketches", props: ["tablet"] },
} as const satisfies Readonly<Record<GuideFloor, GuideDefinition>>;

/** Who leads a department, and who works in it under them. */
export type StaffRank = "director" | "specialist";

/** Everybody who works on the guide floors, by id. */
export type StaffId = (typeof GUIDES)[GuideFloor]["id"] | (typeof SPECIALISTS)[GuideFloor]["id"];

export interface StaffMember {
  readonly definition: GuideDefinition & { readonly id: StaffId };
  readonly rank: StaffRank;
}

/** The people of a floor: its director first, then its specialist. */
export function crewOf(floor: GuideFloor): readonly [StaffMember, StaffMember] {
  return [
    { definition: GUIDES[floor], rank: "director" },
    { definition: SPECIALISTS[floor], rank: "specialist" },
  ];
}

/** Everybody on the guide floors. */
export const STAFF: readonly StaffMember[] = GUIDE_FLOORS.flatMap((floor) => [...crewOf(floor)]);

export const isStaffId = (value: unknown): value is StaffId => STAFF.some((member) => member.definition.id === value);

/** Somebody who works on a guide floor, by id; null for anybody else. */
export const staffById = (id: string): StaffMember | null => STAFF.find((member) => member.definition.id === id) ?? null;

/** Every model the building needs loaded before it opens: the roster's, and the receptionist's. */
export const CAST_MODELS: readonly CharacterModelId[] = [...new Set([...ROSTER_MODELS, RECEPTIONIST.model])];
