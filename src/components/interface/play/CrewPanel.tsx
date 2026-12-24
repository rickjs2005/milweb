"use client";

import { useEffect, useRef } from "react";
import type { CategoryId } from "@/data/categories";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useCrew, type CrewId } from "@/store/crew";
import { useExperience } from "@/store/experience";
import { useInteraction } from "@/store/interaction";
import { AllFilms, Answers, memberOf, useMade, useOffer, usePost, type Answer } from "./CrewParts";
import { PanelShell } from "./PanelShell";

/** The three kinds of film Andre asks between: each a category of the archive with films in it. */
const KINDS: readonly { readonly id: "commercial" | "presentation" | "edit"; readonly category: CategoryId }[] = [
  { id: "commercial", category: "comercial" },
  { id: "presentation", category: "apresentacoes" },
  { id: "edit", category: "edits" },
];

/**
 * Lara or Andre, spoken to: who they are and what they were at, one short line, and up to three answers,
 * each of which does something in the room. What else there is to know of them, and of the other floors, is
 * a step away (`onAbout`: GuidePanel.tsx).
 */
export function CrewPanel({ who, onAbout }: { who: CrewId; onAbout: () => void }) {
  const words = useDictionary();
  const { crew } = words.studio;
  const post = usePost();
  const talk = useCrew((state) => state.talk);
  const kept = useCrew((state) => state.kept);
  const near = useCrew((state) => state.near);
  const close = useInteraction((state) => state.close);
  const touch = useExperience((state) => state.device?.coarsePointer ?? false);
  const inside = useRef<HTMLDivElement>(null);
  const slug = "slug" in talk ? talk.slug : "";
  const step = who === "lara" ? "lara" : `${talk.step}:${slug}`;

  // Another question: the keyboard is on its first answer.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else inside.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
  }, [step]);

  const offer = useOffer(slug);
  const away: Answer = { id: "back", label: kept ? crew.options.back : crew.options.notNow, onChoose: close };
  const made = useMade(slug, away);
  const store = useCrew.getState();

  const said =
    who === "lara"
      ? {
          line: crew.lines.invite,
          answers: [
            { id: "direct", label: crew.options.direct, onChoose: store.preview },
            { id: "films", label: crew.options.films, onChoose: () => store.askAndre() },
            {
              id: "alone",
              label: crew.options.alone,
              onChoose: () => {
                close();
                useCrew.getState().stayQuiet();
              },
            },
          ],
        }
      : talk.step === "offer" && offer
        ? offer
        : talk.step === "made"
          ? made
          : talk.step === "called"
            ? {
                line: crew.lines.called,
                answers: [{ id: "direct", label: crew.options.direct, onChoose: store.preview }, { id: "films", label: crew.options.films, onChoose: () => useCrew.setState({ talk: { step: "kinds" } }) }, away],
              }
          : { line: crew.lines.kinds, answers: KINDS.map(({ id, category }) => ({ id, label: crew.options[id], onChoose: () => store.choose(category) })) };

  const doing = near?.who === who && near.doing !== "with" ? near.doing : who === "lara" ? "door" : "desk";
  return (
    <PanelShell label={words.guides.kind} title={memberOf(who).definition.name} testId="crew-panel" layout="aside" scene>
      <div ref={inside} data-testid="crew-talk" data-who={who} data-step={who === "lara" ? "lara" : talk.step} data-film={slug}>
        <p className="-mt-2 text-sm text-ash" data-testid="crew-doing">
          {post(who)} <span className="text-smoke">· {crew.doing[doing]}</span>
        </p>
        <p className="mt-4 text-lg leading-snug text-paper" aria-live="polite" data-testid="crew-says">
          {said.line}
        </p>
        <div className="mt-4">
          <Answers key={step} answers={said.answers} autoFocus touch={touch} testId="talk" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 border-t border-line pt-1">
          {who === "andre" && <AllFilms />}
          {who === "andre" && talk.step === "offer" && said.answers.every((answer) => answer.id !== "another") && (
            <button type="button" className="hq-label hq-link min-h-11" onClick={store.next} data-testid="talk-next">
              {crew.options.another}
            </button>
          )}
          {kept && talk.step !== "made" && talk.step !== "called" && (
            <button type="button" className="hq-label hq-link min-h-11" onClick={close} data-testid="talk-resume">
              {crew.options.back}
            </button>
          )}
          <button type="button" className="hq-label hq-link min-h-11" onClick={onAbout} data-testid="talk-about">
            {crew.about(memberOf(who).definition.name)}
          </button>
        </div>
      </div>
    </PanelShell>
  );
}
