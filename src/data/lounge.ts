import { OFFICE, type Localized } from "./portfolio";

/**
 * What is asked in the office's lounge, and what Rick answers.
 *
 * The questions are the eight somebody asks before hiring; how each is worded is the
 * dictionary's (`lounge.questions`). The answers are data, apart from the interface that shows
 * them, and none of them is written in this project: each is the light site's own words
 * (projetos/milweb — its questions and answers, its line about how a price is worked out, its
 * steps of a project), brought over by `npm run content:sync` into `OFFICE.answers` and
 * `OFFICE.process`.
 *
 * A question the light site does not answer has no answer here either (`text: null`): the
 * lounge then says what the light site says of a question that depends on the project, and
 * offers WhatsApp. To answer one, answer it in the light site and run the sync; nothing
 * commercial — a price, a term, a guarantee — is ever to be typed here.
 */
export const LOUNGE_QUESTIONS = ["process", "time", "tech", "budget", "payment", "support", "maintenance", "hire"] as const;
export type LoungeQuestion = (typeof LOUNGE_QUESTIONS)[number];

export const isLoungeQuestion = (value: unknown): value is LoungeQuestion =>
  (LOUNGE_QUESTIONS as readonly unknown[]).includes(value);

export interface LoungeAnswer {
  /** What Rick says, in the light site's words; null where it has not said. */
  readonly text: Localized | null;
  /** The steps a project goes through: only the question about the process has them. */
  readonly steps: readonly { readonly n: string; readonly title: Localized; readonly description: Localized }[];
  /** Where in the light site the words are, for whoever wants to change them. */
  readonly source: string;
}

const { answers } = OFFICE;

export const LOUNGE_ANSWERS: Readonly<Record<LoungeQuestion, LoungeAnswer>> = {
  process: { text: null, steps: OFFICE.process, source: "src/lib/content.ts — PROCESS" },
  time: { text: answers.time, steps: [], source: "src/lib/content.ts — FAQ, “Quanto tempo leva um projeto?”" },
  tech: { text: answers.tech, steps: [], source: "src/lib/content.ts — FAQ, “Quais tecnologias você usa?”" },
  budget: { text: answers.budget, steps: [], source: "src/lib/content.ts — FAIR_PRICE.sub" },
  payment: { text: answers.payment, steps: [], source: "src/lib/content.ts — FAQ, “Como funciona o orçamento e o pagamento?”" },
  support: { text: answers.support, steps: [], source: "src/lib/content.ts — FAQ, “Você dá manutenção e suporte depois da entrega?”" },
  // PENDING — the light site says there are maintenance plans; it does not say how they work.
  maintenance: { text: answers.maintenance, steps: [], source: "not written yet in the light site" },
  hire: { text: answers.hire, steps: [], source: "src/data/project-guide.ts — callA" },
};

/** What is said in place of an answer that is not written: the light site's own line for it. */
export const LOUNGE_UNANSWERED: Localized = answers.unanswered;

/** True when the lounge has something of Rick's to say to a question. */
export const isAnswered = (question: LoungeQuestion): boolean =>
  LOUNGE_ANSWERS[question].text !== null || LOUNGE_ANSWERS[question].steps.length > 0;
