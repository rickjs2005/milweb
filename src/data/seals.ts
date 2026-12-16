import type { Locale } from "@/i18n/config";
import type { Work } from "./portfolio";

/** How a seal is drawn: online (the one colour), work for a client (filled), a fan's concept, or plain. */
export type SealTone = "live" | "client" | "concept" | "plain";

export interface Seal {
  readonly text: string;
  readonly tone: SealTone;
}

/** The part of a status that says the piece is online, in the light site's three languages. */
const ON_AIR = /^(no ar|live|en línea)$/i;

/**
 * What a piece of work is, as seals: work for a client, a fan's concept, and the parts of what
 * the light site says it is ("Projeto autoral · no ar" is two seals), the one that says it is
 * online first. Nothing is classified here that the data does not already say: the wall, the
 * plate of the featured project, the presentation and the index all show the same seals.
 */
export function sealsOf(work: Work, locale: Locale, words: { readonly client: string; readonly concept: string }): Seal[] {
  const parts = (work.status?.[locale] ?? "")
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((text): Seal => ({ text, tone: ON_AIR.test(text) ? "live" : "plain" }));
  return [
    ...parts.filter((seal) => seal.tone === "live"),
    ...(work.client ? [{ text: words.client, tone: "client" as const }] : []),
    ...(work.unofficial ? [{ text: words.concept, tone: "concept" as const }] : []),
    ...parts.filter((seal) => seal.tone !== "live"),
  ];
}
