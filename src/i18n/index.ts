import { HTML_LANG, type Locale } from "./config";
import { en } from "./en";
import { es } from "./es";
import { pt } from "./pt";
import type { Dictionary } from "./types";

export const DICTIONARIES: Record<Locale, Dictionary> = { pt, en, es };

/**
 * What the loader is doing, as the world reports it: a code, never a sentence, so the
 * sentence can be said in the visitor's language.
 *   "download:<received MB>:<total MB>" · "raise" · "compile" · "reflect"
 */
export type ActivityCode = string;

export const activity = {
  download: (receivedBytes: number, totalBytes: number): ActivityCode =>
    `download:${(receivedBytes / 1_048_576).toFixed(1)}:${(totalBytes / 1_048_576).toFixed(1)}`,
  raise: "raise" as ActivityCode,
  compile: "compile" as ActivityCode,
  reflect: "reflect" as ActivityCode,
};

/** The sentence for an activity code, with numbers written the way the language writes them. */
export function describeActivity(code: ActivityCode, locale: Locale): string {
  const words = DICTIONARIES[locale].loading;
  const [kind, received, total] = code.split(":");
  const megabytes = (value: string | undefined) =>
    Number(value ?? 0).toLocaleString(HTML_LANG[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (kind === "download") return words.downloading(megabytes(received), megabytes(total));
  if (kind === "raise") return words.raising;
  if (kind === "compile") return words.compiling;
  if (kind === "reflect") return words.reflecting;
  return words.preparing;
}
