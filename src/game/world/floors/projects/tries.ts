import { stageOf } from "@/data/stage";
import type { Sim } from "@/store/show";

/**
 * When what Caio asked for has happened (23 Dec 2026, the 27 scripts: "condição para a reação"). Each is a plain
 * question about where the work's controls came to rest, and what of it has been seen: never about what was said,
 * and never about where they are while a hand is still on them (store/show.ts confirms a place only once it is left).
 */
export interface Moment {
  readonly slug: string;
  readonly step: number;
  readonly progress: number;
  readonly sim: Sim;
  readonly plan: boolean;
  readonly part: number | null;
  /** The two paints are side by side (AUREX MOTORS). */
  readonly compared: boolean;
}

/** What a resting place leaves behind it: the marks of this work that have been seen. */
export function marksOf(now: Moment): string[] {
  const marks: string[] = [];
  const at = stageOf(now.slug)?.steps[now.step]?.id;
  if (at) marks.push(`step:${at}`);
  if (now.progress > 0.68) marks.push("far");
  if (now.part !== null) marks.push("part");
  if (now.compared) marks.push("compared");
  return marks;
}

type Asked = (now: Moment, seen: ReadonlySet<string>) => boolean;
const at = (id: string): Asked => (now) => stageOf(now.slug)?.steps[now.step]?.id === id;
const moved: Asked = (now) => now.sim.moved;
const inBetween = (low: number, high: number): Asked => (now) => now.progress > low && now.progress < high;

export const TRIES: Readonly<Record<string, Asked>> = {
  // The drum, and then back to the yard.
  terral: (now, seen) => seen.has("step:tambor") && at("terreiro")(now, seen),
  // A model chosen, and the summary open with it.
  "kavita-drones": (now, seen) => now.sim.moved && at("resumo")(now, seen),
  // A place on the itinerary, and the itinerary open.
  "mabrouk-zanzibar": (now) => now.sim.count > 0 && now.sim.moved,
  "debby-tour": at("transfer"),
  "ace-diving-miami": (now) => now.step > 0,
  "legends-of-hollywood-tours": (now) => now.step >= 0 && now.sim.moved,
  "serengeti-wildlife-safaris": at("pico"),
  "samira-store": (now) => now.progress > 0.3,
  rjjstore: at("branco"),
  "rjs-laticinios": (now) => now.sim.count > 1,
  "loja-joias": at("escala"),
  millead: moved,
  inkvision: at("pele"),
  "ecommerce-do-agro": (now) => now.sim.view === 2,
  ecoa: (now) => now.sim.view === 2,
  "alva-odontologia": (now) => now.progress > 0.95,
  // The plan over the scaffolding or the bare structure.
  "atelier-vertex": (now) => now.plan && now.step <= 1,
  "lumen-architecture": (now) => now.step > 0,
  // Off the lorry: the ship has it (props/objects.ts, `route`).
  "logistics-demo": (now) => now.progress >= 0.4,
  // Opened, a part of it looked at, and closed again.
  "aurex-timepieces": (now, seen) => seen.has("part") && now.progress < 0.02 && now.part === null,
  "aurex-motors": (now) => now.compared,
  rockverse: (now) => now.step >= 0,
  milweb: inBetween(0.08, 0.92),
  // Both openings looked at: on the bench, where they stand side by side (store/show.ts).
  "kavita-institucional": (_, seen) => seen.has("duet:product") && seen.has("duet:company"),
  "said-zanzibar": (_, seen) => seen.has("dossier"),
  // Past the middle, and back to it.
  "loja-de-iphone": (now, seen) => seen.has("far") && inBetween(0.18, 0.68)(now, seen),
  "loja-iphone": moved,
};

export const hasHappened = (now: Moment, seen: ReadonlySet<string>): boolean => TRIES[now.slug]?.(now, seen) ?? false;
