"use client";

import { useState } from "react";
import { GUIDE_FLOORS, GUIDES, HOST, isGuideFloor, SPECIALISTS, staffById } from "@/data/characters";
import { worksOf } from "@/data/portfolio";
import type { Interactable } from "@/game/interaction/interactables";
import { guideWays, specialistWays, type GuideWay } from "@/game/interaction/guideWays";
import { python } from "@/game/python/runtime";
import { staffOf } from "@/game/staff/reach";
import { useDictionary } from "@/i18n/LocaleProvider";
import { routeWorks } from "@/data/stage";
import { useCrew } from "@/store/crew";
import { useInteraction } from "@/store/interaction";
import { useShow } from "@/store/show";
import { CrewPanel } from "./CrewPanel";
import { PanelShell } from "./PanelShell";
import { talkToCaio } from "./ShowPanels";

type Question = "sales" | "like" | "said" | "beginner" | "code" | "made";

/**
 * Somebody who works on a floor, spoken to (game/world/floors/Guide.ts, game/staff/): who they
 * are, who they work with or answer to, and what their floor is, in a sheet on the right while
 * the camera stands in front of them on the left; the ways into what the floor has, each of which
 * takes the visitor there — they come along and present it — and opens it; what they do there;
 * and, for what is not done on their floor, whoever else in the building to ask: a specialist
 * calls their director over, and everybody points to the other directors and to Rick. It says
 * what they are at its foot: an agent of AI, not a member of a staff.
 */
export function GuidePanel({ target }: { target: Interactable }) {
  const words = useDictionary();
  const { guides, studio, stations, floors, showcase, atelier, stage } = words;
  const onStage = useShow((state) => state.slug);
  const requestVisit = useInteraction((state) => state.requestVisit);
  const open = useInteraction((state) => state.use);
  const close = useInteraction((state) => state.close);
  const call = useInteraction((state) => state.call);
  // On the media floor what is said is a question and its answers (CrewPanel.tsx); this whole sheet is a step behind it.
  const [about, setAbout] = useState(false);
  const [asked, setAsked] = useState<Question | null>(null);
  const begun = useShow((state) => state.begun);
  const place = target.place;
  if (!isGuideFloor(place)) return null;
  const who = staffById(staffOf(target) ?? GUIDES[place].id);
  if (!who) return null;
  const { definition, rank } = who;
  if (place === "media" && !about && (definition.id === "lara" || definition.id === "andre")) return <CrewPanel who={definition.id} onAbout={() => setAbout(true)} />;
  const director = GUIDES[place];
  const specialist = SPECIALISTS[place];
  const leads = rank === "director";
  const role = leads ? guides.roles[place] : guides.specialists[place].role;
  const ways = leads ? guideWays(place) : specialistWays(place);

  const go = (way: GuideWay) => {
    // Every project is a panel of its own (the index), not a place: it opens from here.
    if (way.kind === "index") open({ id: "projects-index", place: "projects", kind: "projects", position: [0, 0, 0], radius: 0, index: 0 });
    // Exploring alone: the conversation ends, and the room is left to the visitor, in silence.
    else if (way.kind === "alone") {
      if (place === "projects") useCrew.getState().stayQuiet();
      close();
    } else if (way.kind === "route") useShow.getState().startRoute(way.route);
    // A client's work: the way to the bench is lit, where its two pages are — walked, or opened from here. Or Caio, called by name.
    else if (way.kind === "want") {
      if (way.want === "caio") talkToCaio();
      else useShow.getState().leadTo({ to: "bench", wants: "duet" });
    }
    // Something to try, and he comes with it.
    else if (way.kind === "inside") {
      const show = useShow.getState();
      if (way.what === "screens") show.toBench("screens");
      else if (way.what === "page") show.toDuet("caio");
      else show.open(way.match, "caio");
    } else if (place === "projects" && way.kind === "featured") useShow.getState().open(way.match);
    else {
      // The invitation to the pit taken: the Lab's Python is begun on the way there.
      if (way.kind === "hole") python.warm();
      requestVisit(way.match, place, definition.id);
    }
  };
  const say = (way: GuideWay): { title: string; line?: string } => {
    switch (way.kind) {
      case "featured":
        return { title: guides.options.featured(way.name), line: guides.goes };
      case "index":
        return { title: guides.options.index };
      case "category":
        return { title: studio.categories[way.category].name, line: studio.categories[way.category].line };
      case "station":
        return { title: stations[way.station].name, line: way.name };
      case "bench":
        return { title: atelier.artist.ways[way.topic] };
      case "alone":
        return { title: place === "projects" ? stage.sofia.alone : atelier.artist.ways.alone };
      case "route":
        return { title: way.route === "objects" ? stage.sofia.wants.play.title : way.route === "systems" ? stage.sofia.wants.system.title : stage.routes.names[way.route], line: routeWorks(way.route).map((slug) => worksOf("projects").find((work) => work.slug === slug)?.title ?? "").join(" → ") };
      case "want":
        return stage.sofia.wants[way.want];
      case "inside":
        return way.what === "screens" ? { title: stage.caio.screens(worksOf("projects").find((work) => work.slug === onStage)?.title ?? "") } : stage.caio[way.what];
      case "piece": {
        // In the Lab, what somebody of the floor says of the experiment: a question, and its number in the gallery.
        const at = place === "lab" ? worksOf("lab").findIndex((work) => work.slug === way.match) : -1;
        const invite = at >= 0 ? showcase.invites[way.match] : undefined;
        return { title: way.name, line: invite ? `${invite} ${showcase.is(String(at + 1).padStart(2, "0"))}` : undefined };
      }
      default:
        return { title: guides.options[way.kind], line: way.kind === "quote" || way.kind === "cinema" || way.kind === "gallery" || way.kind === "hole" ? guides.goes : undefined };
    }
  };
  const summon = () => {
    close();
    call(director.id);
  };
  // For what is not done on this floor: the other directors, and Rick.
  const others = GUIDE_FLOORS.filter((floor) => floor !== place);
  // On the exhibition's floor: what people ask the two of them, and what they can truthfully say; and the work left open, if there was one.
  const quick: readonly Question[] = place !== "projects" ? [] : leads ? ["sales", "like", "said"] : ["beginner", "code", "made"];
  const after = (question: Question) => {
    const show = useShow.getState();
    if (question === "sales") show.open("kavita-drones");
    else if (question === "like") requestVisit("contact:office", "office");
    else if (question === "said") show.open("said-zanzibar");
    else if (question === "beginner") show.open("aurex-motors", "caio");
    else if (question === "code") show.open("atelier-vertex", "caio");
    else show.toDossier();
  };
  const kept = place === "projects" && leads && begun ? worksOf("projects").find((work) => work.slug === onStage) : undefined;

  return (
    <PanelShell label={`${guides.kind} · ${guides.departments[place]}`} title={definition.name} testId="guide-panel" scene>
      <p className="hq-label -mt-2 text-ash" data-testid="guide-role" data-staff={definition.id}>
        {role}
      </p>
      <p className="mt-1 text-sm text-smoke" data-testid="guide-team">
        {leads ? guides.leads(specialist.name, guides.specialists[place].role) : guides.answers(director.name, guides.roles[place])}
      </p>
      <p className="mt-5 text-base leading-relaxed text-paper" aria-live="polite" data-testid="guide-intro" data-asked={asked ?? undefined}>
        {asked ? stage.questions[asked].answer : leads && place === "sketches" ? atelier.artist.says : place === "projects" ? (leads ? stage.sofia.talk : stage.caio.ask) : leads ? guides.intro[place] : guides.specialists[place].intro}
      </p>
      {place === "media" && (
        <button type="button" className="hq-label hq-link mt-3 min-h-11" onClick={() => setAbout(false)} data-testid="guide-back">
          ← {studio.crew.short}
        </button>
      )}
      {asked && (
        <button type="button" className="mt-4 min-h-11 border border-signal bg-signal/12 px-3 py-1.5 text-left text-sm text-paper" onClick={() => after(asked)} data-testid="guide-answer-go">
          {stage.questions[asked].go}
        </button>
      )}
      <h3 className="hq-label mt-8 text-smoke">{guides.ways}</h3>
      <ul className="mt-3 border-t border-line" data-testid="guide-ways" data-floor={place}>
        {!leads && (
          <li className="border-b border-line">
            <button
              type="button"
              onClick={summon}
              className="group flex min-h-11 w-full items-center justify-between gap-4 py-3 text-left text-signal transition-colors hover:text-signal focus-visible:text-signal"
              data-testid="guide-call"
              data-autofocus=""
            >
              <span>
                <span className="block font-display text-base font-semibold leading-snug tracking-tight">{guides.call[place]}</span>
                <span className="mt-0.5 block text-sm text-ash">{guides.callLine[place]}</span>
              </span>
              <span aria-hidden="true" className="font-mono text-sm text-signal transition-transform group-hover:translate-x-1">
                →
              </span>
            </button>
          </li>
        )}
        {kept && (
          <li className="border-b border-line">
            <button type="button" onClick={() => useShow.getState().open(kept.slug)} className="group flex min-h-11 w-full items-center justify-between gap-4 py-3 text-left text-paper transition-colors hover:text-signal focus-visible:text-signal" data-testid="guide-resume">
              <span className="block font-display text-base font-semibold leading-snug tracking-tight">{stage.sofia.resume(kept.title)}</span>
              <span aria-hidden="true" className="font-mono text-sm text-signal">
                →
              </span>
            </button>
          </li>
        )}
        {ways.map((way, index) => {
          const { title, line } = say(way);
          const first = leads && index === 0;
          return (
            <li key={way.id} className="border-b border-line">
              <button
                type="button"
                onClick={() => go(way)}
                className={`group flex min-h-11 w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:text-signal focus-visible:text-signal ${first ? "text-signal" : "text-paper"}`}
                data-testid={`guide-way-${way.id}`}
                data-autofocus={first ? "" : undefined}
              >
                <span>
                  <span className="block font-display text-base font-semibold leading-snug tracking-tight">{title}</span>
                  {line && <span className="mt-0.5 block text-sm text-ash">{line}</span>}
                </span>
                <span aria-hidden="true" className="font-mono text-sm text-signal transition-transform group-hover:translate-x-1">
                  →
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {quick.length > 0 && (
        <>
          <h3 className="hq-label mt-8 text-smoke">{stage.questions.title}</h3>
          <ul className="mt-3 flex flex-wrap gap-2" data-testid="guide-questions">
            {quick.map((question) => (
              <li key={question}>
                <button type="button" className={`min-h-11 border px-3 py-1.5 text-left text-sm transition-colors ${asked === question ? "border-signal bg-signal/12 text-paper" : "border-line-strong text-ash hover:border-ash hover:text-paper"}`} aria-pressed={asked === question} onClick={() => setAsked(asked === question ? null : question)} data-testid={`guide-ask-${question}`}>
                  {stage.questions[question].ask}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="hq-label mt-8 text-smoke">{guides.dutiesTitle}</h3>
      <ul className="mt-3 space-y-1.5 text-sm leading-snug text-ash" data-testid="guide-duties">
        {guides.duties[definition.id].map((duty) => (
          <li key={duty} className="flex gap-2">
            <span aria-hidden="true" className="text-signal">
              ·
            </span>
            {duty}
          </li>
        ))}
      </ul>
      <h3 className="hq-label mt-8 text-smoke">{guides.elsewhere}</h3>
      <ul className="mt-3 border-t border-line" data-testid="guide-elsewhere">
        {others.map((floor) => (
          <li key={floor} className="border-b border-line">
            <button
              type="button"
              onClick={() => requestVisit(`guide:${floor}`, floor)}
              className="group flex min-h-11 w-full items-center justify-between gap-4 py-2.5 text-left text-paper transition-colors hover:text-signal focus-visible:text-signal"
              data-testid={`guide-elsewhere-${floor}`}
            >
              <span>
                <span className="block text-sm font-semibold">
                  {GUIDES[floor].name} · {guides.roles[floor]}
                </span>
                <span className="block text-xs text-ash">{floors[floor].name}</span>
              </span>
              <span aria-hidden="true" className="font-mono text-sm text-signal">
                ↗
              </span>
            </button>
          </li>
        ))}
        <li className="border-b border-line">
          <button
            type="button"
            onClick={() => requestVisit("contact:office", "office")}
            className="group flex min-h-11 w-full items-center justify-between gap-4 py-2.5 text-left text-paper transition-colors hover:text-signal focus-visible:text-signal"
            data-testid="guide-elsewhere-office"
          >
            <span>
              <span className="block text-sm font-semibold">
                {HOST.name} · {guides.president}
              </span>
              <span className="block text-xs text-ash">{floors.office.name}</span>
            </span>
            <span aria-hidden="true" className="font-mono text-sm text-signal">
              ↗
            </span>
          </button>
        </li>
      </ul>
      <p className="mt-7 text-xs leading-relaxed text-smoke" data-testid="guide-note">
        {leads ? guides.note[place] : guides.specialists[place].note}
      </p>
    </PanelShell>
  );
}
