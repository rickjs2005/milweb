import { sideAt, pageOf } from "@/data/duet";
import { scriptOf } from "@/data/scripts";
import type { Locale } from "@/i18n/config";
import type { DuetState, LineId, Turn, Voice } from "@/store/show";

/**
 * What somebody of the exhibition says in a turn, in one shape (23 Dec 2026, Rick's brief "Projetos 03", "contrato
 * de saída"): a line, a gesture, up to three things that can be answered, and a colleague handed the word. There is
 * no model of language on this floor: every reply is written here, from the scripts and the dictionary. But all of
 * them go through one gate (`admit`), which knows nothing of who wrote them — so if a service ever writes one, it
 * can say no more than this: plain text, and only what the visitor could already choose, in the turn it was asked in.
 */
export const GESTURES = ["neutro", "acenar", "olhar_obra", "indicar_obra", "indicar_mesa", "indicar_colega", "retomar"] as const;
export type Gesture = (typeof GESTURES)[number];
export interface Reply {
  readonly fala: string;
  readonly gesto: Gesture;
  readonly opcoes: readonly OptionId[];
  readonly passagem: Voice | null;
}
/** What can be answered on this floor. Their words are the dictionary's; what they do, the interface's own. */
export type OptionId = "caio" | "thanks" | "product" | "company" | "phone" | "yes" | "no";
export const SILENCE: Reply = { fala: "", gesto: "neutro", opcoes: [], passagem: null };
/** The longest a line is. */
export const LONGEST = 220;

/** What a reply was asked for: whoever writes it is held to it. */
export interface Asked {
  readonly turn: number;
  readonly voice: Voice | null;
  readonly options: readonly OptionId[];
  readonly passage: Voice | null;
}

/**
 * A reply let through, or null: the turn it was asked in must still be the turn, its speaker the one who has the
 * word; nothing in it but what is known; no choice that is not on offer now; nobody handed the word unasked; and
 * no address in it. What it says is text, and is only ever shown as text.
 */
export function admit(raw: unknown, asked: Asked, now: Pick<Turn, "id" | "voice">): Reply | null {
  if (asked.turn !== now.id || asked.voice !== now.voice || asked.voice === null) return null;
  let said: unknown = raw;
  if (typeof raw === "string") {
    try {
      said = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (typeof said !== "object" || said === null || Array.isArray(said)) return null;
  const { fala, gesto, opcoes, passagem, ...rest } = said as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return null;
  if (typeof fala !== "string" || fala.length > LONGEST || /https?:|www\.|[<>]/i.test(fala)) return null;
  if (!GESTURES.includes(gesto as Gesture)) return null;
  if (!Array.isArray(opcoes) || opcoes.length > 3 || new Set(opcoes).size !== opcoes.length || !opcoes.every((id) => asked.options.includes(id as OptionId))) return null;
  if (passagem !== null && passagem !== asked.passage) return null;
  return { fala, gesto: gesto as Gesture, opcoes: opcoes as OptionId[], passagem: passagem as Voice | null };
}

/** What the body does with each line. */
export const GESTURE_OF: Readonly<Record<LineId, Gesture>> = {
  opens: "indicar_obra", coming: "neutro", tries: "indicar_obra", shows: "olhar_obra", again: "olhar_obra", screens: "indicar_mesa", layers: "indicar_mesa", phone: "olhar_obra", noticed: "neutro", ask: "indicar_mesa", chosen: "indicar_obra", offer: "neutro", test: "indicar_mesa", both: "olhar_obra",
};

/** What can be answered to a turn, as things stand: at most three. */
export function optionsOf(turn: Turn, duet: DuetState, paired: boolean, phones = true): readonly OptionId[] {
  if (turn.voice === "caio") return turn.passage ? [] : ["thanks"];
  if (turn.voice !== "sofia") return [];
  if (!paired) return turn.line === "opens" ? ["caio"] : [];
  if (turn.line === "offer") return ["yes", "no"];
  const side = sideAt(duet.at);
  const sides: OptionId[] = side === "product" ? ["company"] : side === "company" ? ["product"] : ["product", "company"];
  return side && phones && !duet.refused ? [...sides, "phone"] : sides;
}

type Words = Readonly<Record<"coming" | "again" | "screens" | "layers" | "noticed" | "ask" | "offer" | "test", string>>;
/** The line of a turn, in the visitor's language. */
export function lineOf(turn: Turn, locale: Locale, words: Words): string {
  const { line, about } = turn;
  if (!line) return "";
  switch (line) {
    case "opens":
    case "tries":
    case "shows":
    case "phone":
      return scriptOf(about)?.[line][locale] ?? "";
    case "both":
      return scriptOf("kavita-institucional")!.shows[locale];
    case "chosen":
      return pageOf(about === "kavita-institucional" ? "company" : "product").chosen[locale];
    default:
      return words[line];
  }
}

/** What is said now: written here, and through the same gate as anything else would be. */
export function spoken(turn: Turn, options: readonly OptionId[], locale: Locale, words: Words): Reply {
  if (!turn.voice || !turn.line) return SILENCE;
  const raw = { fala: lineOf(turn, locale, words), gesto: GESTURE_OF[turn.line], opcoes: options, passagem: turn.passage };
  return admit(raw, { turn: turn.id, voice: turn.voice, options, passage: turn.passage }, turn) ?? SILENCE;
}
