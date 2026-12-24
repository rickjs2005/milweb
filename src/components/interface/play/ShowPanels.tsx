"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { crewOf } from "@/data/characters";
import { DUET, inDuet, pageOf, sideAt } from "@/data/duet";
import { worksOf, type Work } from "@/data/portfolio";
import { scriptOf } from "@/data/scripts";
import { natureOf, routeWorks, stageOf, wayInto, type StageWork } from "@/data/stage";
import { BOARD, SIMS } from "@/data/stage-words";
import { hasLayers, LAYERS } from "@/game/world/floors/projects/layers";
import { markOf, orderLine, placesOnTrip } from "@/game/world/floors/projects/props/boards";
import { optionsOf, spoken, type OptionId } from "@/game/world/floors/projects/reply";
import { interactableById } from "@/game/interaction/interactables";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useCrew } from "@/store/crew";
import { useInteraction } from "@/store/interaction";
import { cannotCompare, isQuietWork, nextOnRoute, noPhones, useShow, type Device } from "@/store/show";
import { Answers, SpeakerCard } from "./CrewParts";
import { PanelShell } from "./PanelShell";

/*
 * The exhibition of the Projects floor, as it is read and used (22 Dec 2026, Rick's brief "Andar 01, Projetos v2";
 * 23 Dec, "Projetos 03"): the sheet beside the stage, with the one thing of the work that can be tried; Caio's bench;
 * the two pages of the same company side by side; the bar of the floor; and what Sofia and Caio say, one voice at a
 * time. What is done here is done to the scene (store/show.ts), and nothing of it leaves the page: the only ways out
 * are the work's own address, the office and "Seu projeto".
 */

export const workOf = (slug: string): Work | undefined => worksOf("projects").find((work) => work.slug === slug);

const [sofia, caio] = crewOf("projects");
/** Who is speaking, what they are, and the line: heard by a screen reader as it changes. */
export function ShowSaying({ who, children, testId }: { who: "sofia" | "caio"; children: ReactNode; testId: string }) {
  const { guides } = useDictionary();
  return (
    <p className="border-l-2 border-signal pl-3 text-[0.9375rem] leading-snug text-paper" aria-live="polite" data-testid={testId} data-who={who}>
      <span className="hq-label mb-1 block text-signal">
        {(who === "sofia" ? sofia : caio).definition.name} · {guides.kind}
      </span>
      {children}
    </p>
  );
}

/** The words of what can be answered now. What is said and what is offered come from one place (floors/projects/reply.ts). */
function useTurn() {
  const { stage } = useDictionary();
  const locale = useLocale();
  const turn = useShow((state) => state.turn);
  const duet = useShow((state) => state.duet);
  const paired = useInteraction((state) => state.panel?.kind === "duet");
  const reply = spoken(turn, optionsOf(turn, duet, paired, !noPhones(duet)), locale, stage.lines);
  const { callCaio, dismiss, face, askPhone, answerPhone } = useShow.getState();
  const options: Readonly<Record<OptionId, { label: string; act: () => void }>> = {
    caio: { label: stage.pass.call, act: callCaio },
    thanks: { label: stage.pass.thanks, act: dismiss },
    product: { label: pageOf("product").name[locale], act: () => face("product") },
    company: { label: pageOf("company").name[locale], act: () => face("company") },
    phone: { label: stage.duet.how, act: askPhone },
    yes: { label: stage.duet.yes, act: () => answerPhone(true) },
    no: { label: stage.duet.no, act: () => answerPhone(false) },
  };
  return { turn, reply, options };
}

/** Whoever has the word, what they say, and what can be answered: one line, and never over somebody else's. */
function Talk({ testId, hide = [] }: { testId: string; /** Answers that stand somewhere else on this panel already. */ hide?: readonly OptionId[] }) {
  const { stage } = useDictionary();
  const { turn, reply, options } = useTurn();
  if (!turn.voice || !reply.fala) return null;
  const offered = reply.opcoes.filter((id) => !hide.includes(id));
  return (
    <div data-testid={`${testId}-talk`} data-turn={turn.id} data-line={turn.line ?? ""}>
      <ShowSaying who={turn.voice} testId={testId}>
        {reply.fala}
      </ShowSaying>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 pl-3.5">
        {offered.map((id) => (
          <button key={id} type="button" className={choice(id === "caio" || id === "yes")} onClick={options[id].act} data-testid={`say-${id}`}>
            {options[id].label}
          </button>
        ))}
        <button type="button" className="hq-label hq-link min-h-11" onClick={useShow.getState().hush} data-testid="say-hush">
          {stage.pass.hush}
        </button>
      </div>
    </div>
  );
}

const choice = (on: boolean) => `min-h-11 border px-3 py-1.5 text-left text-sm transition-colors ${on ? "border-signal bg-signal/12 text-paper" : "border-line-strong text-ash hover:border-ash hover:text-paper focus-visible:border-signal"}`;

/** From an end to the other: a bar that takes the arrows, Home, End, a mouse and a finger, and says where it is. */
function Dial({ value, onChange, label, text, testId }: { value: number; onChange: (value: number) => void; label: string; text: string; testId: string }) {
  return (
    <input
      type="range"
      min={0}
      max={100}
      step={1}
      value={Math.round(value * 100)}
      onChange={(event) => onChange(Number(event.currentTarget.value) / 100)}
      onPointerDown={() => useShow.getState().grab(true)}
      onPointerUp={() => useShow.getState().grab(false)}
      onPointerCancel={() => useShow.getState().grab(false)}
      aria-label={label}
      aria-valuetext={text}
      className="hq-seek block w-full"
      style={{ "--along": `${value * 100}%` } as React.CSSProperties}
      data-testid={testId}
    />
  );
}

/** What of the work can be tried: its places, its control from an end to the other, its two states, or its small simulation. */
function Controls({ item, title }: { item: StageWork; title: string }) {
  const { stage } = useDictionary();
  const locale = useLocale();
  const { step, progress, sim, plan, part, paints, applied, trouble } = useShow();
  const { go, drag, simulate, togglePlan, hold, compare } = useShow.getState();
  const words = SIMS[item.slug];
  const now = item.steps[Math.max(0, step)];

  if (item.control === "sim") {
    const products = item.slug === "rjs-laticinios" ? BOARD.order.products : null;
    const messages = item.slug === "ecoa" ? BOARD.ecoa.messages : null;
    const views = products ? products.map((product) => product[locale]) : item.slug === "ecommerce-do-agro" || item.slug === "ecoa" ? item.steps.map((each) => each.label[locale]) : [];
    return (
      <div className="space-y-3" data-testid="stage-sim" data-moved={sim.moved} data-view={sim.view} data-count={sim.count}>
        {views.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={stage.control(title)}>
            {views.map((view, index) => (
              <button key={view} type="button" className={choice(sim.view === index)} aria-pressed={sim.view === index} onClick={() => simulate({ view: index })} data-autofocus={index === 0 ? "" : undefined} data-testid={`stage-view-${index}`}>
                {view}
              </button>
            ))}
          </div>
        )}
        {products && (
          <div className="flex items-center gap-3" role="group" aria-label={stage.count.amount}>
            <button type="button" className={`${choice(false)} w-11 text-center`} disabled={sim.count <= 1} onClick={() => simulate({ count: sim.count - 1 })} aria-label={stage.count.less} data-testid="stage-less">
              −
            </button>
            <output className="min-w-8 text-center font-mono text-lg text-paper" data-testid="stage-count">
              {sim.count}
            </output>
            <button type="button" className={`${choice(false)} w-11 text-center`} disabled={sim.count >= 9} onClick={() => simulate({ count: sim.count + 1 })} aria-label={stage.count.more} data-testid="stage-more">
              +
            </button>
          </div>
        )}
        {!products && words && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={sim.moved ? choice(false) : "hq-action"} onClick={() => simulate({ moved: !sim.moved })} data-autofocus={views.length === 0 ? "" : undefined} data-testid={sim.moved ? "stage-undo" : "stage-act"}>
              {(sim.moved ? words.undo : words.act)[locale]}
            </button>
            {messages && (
              <button type="button" className={choice(false)} onClick={() => simulate({ count: (sim.count + 1) % messages.length, moved: false })} data-testid="stage-other">
                {BOARD.ecoa.other[locale]}
              </button>
            )}
          </div>
        )}
        {words && (
          <p className="text-sm leading-snug text-ash" aria-live="polite" data-testid="stage-result">
            {products ? orderLine(sim, locale) : (sim.moved ? words.after : words.before)[locale]}
          </p>
        )}
      </div>
    );
  }

  const painted = item.prop === "paint";
  const [first, second] = stage.paint.tags;
  const place = (index: number) => {
    // From the itinerary, a place is on the map again.
    if (item.prop === "sea" && sim.moved) simulate({ moved: false });
    go(index);
  };
  const places = (
    <div className="flex flex-wrap gap-2" role="group" aria-label={stage.control(title)}>
      {item.steps.map((each, index) => {
        const tag = painted && paints.a === index ? first : painted && paints.b === index ? second : null;
        // A sample is chosen at once, and done only when it is really up.
        const waiting = painted && step === index && !paints.on && applied !== `step:${index}`;
        return (
          <button key={each.id} type="button" className={choice(step === index || (paints.on && tag !== null))} aria-pressed={step === index} aria-busy={waiting || undefined} onClick={() => place(index)} data-autofocus={index === 0 ? "" : undefined} data-tag={tag ?? undefined} data-testid={`stage-step-${each.id}`}>
            {tag && <span className="mr-2 border border-signal px-1.5 font-mono text-xs text-signal">{tag}</span>}
            {each.label[locale]}
            {waiting && (
              <>
                <span aria-hidden="true"> …</span>
                <span className="sr-only"> · {stage.paint.loading}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
  if (painted)
    return (
      <div className="space-y-3" data-testid="stage-paint" data-a={paints.a ?? ""} data-b={paints.b ?? ""} data-on={paints.on}>
        {places}
        {trouble && (
          <p className="text-sm leading-snug text-ash" role="status" data-testid="stage-trouble">
            {stage.paint.lost}
          </p>
        )}
        {paints.b !== null ? (
          <button type="button" className={paints.on ? choice(false) : "hq-action"} aria-pressed={paints.on} onClick={() => compare(!paints.on)} data-testid="stage-compare">
            {paints.on ? stage.paint.one : stage.paint.compare}
          </button>
        ) : (
          paints.a !== null && <p className="text-sm leading-snug text-ash">{stage.paint.second}</p>
        )}
        {paints.on && <Dial value={1 - progress} onChange={(value) => drag(1 - value)} label={stage.paint.divider} text={`${first} ${stage.percent(Math.round((1 - progress) * 100))}, ${second} ${stage.percent(Math.round(progress * 100))}`} testId="stage-dial" />}
      </div>
    );
  return (
    <div className="space-y-3">
      {places}
      {item.control !== "points" && <Dial value={progress} onChange={drag} label={stage.control(title)} text={`${now?.label[locale] ?? ""}, ${stage.percent(Math.round(progress * 100))}`} testId="stage-dial" />}
      {item.control !== "points" && item.prop !== "watch" && item.prop !== "works" && item.prop !== "skin" && <p className="hq-label hidden text-smoke sm:block">{stage.drag}</p>}
      {item.prop === "works" && (
        <button type="button" className={choice(plan)} aria-pressed={plan} onClick={togglePlan} data-testid="stage-plan">
          {plan ? stage.plan.hide : stage.plan.show}
        </button>
      )}
      {item.prop === "divider" && (
        <p className="text-sm leading-snug text-ash" aria-live="polite" data-testid="stage-mark">
          {progress < 0.08 ? stage.ending.marks[0] : progress > 0.92 ? stage.ending.marks[1] : stage.ending.marks.join(" ")}
        </p>
      )}
      {/* Kavita Drones: a model off the page's own shelf, and the summary it reaches. */}
      {item.prop === "drone" && step >= 1 && (
        <div role="group" aria-label={BOARD.quote.choose[locale]}>
          <p className="hq-label mb-2 text-smoke">{BOARD.quote.choose[locale]}</p>
          <div className="flex flex-wrap gap-2">
            {BOARD.quote.models.map((model, index) => (
              <button key={model} type="button" className={choice(sim.moved && sim.view === index)} aria-pressed={sim.moved && sim.view === index} onClick={() => simulate({ view: index, moved: true })} data-testid={`stage-model-${index}`}>
                {model.replace("DJI Agras ", "")}
              </button>
            ))}
          </div>
          {sim.moved && (
            <p className="mt-2 text-sm leading-snug text-ash" aria-live="polite" data-testid="stage-result">
              {BOARD.quote.reached(BOARD.quote.models[sim.view]!)[locale]}
            </p>
          )}
        </div>
      )}
      {/* Mabrouk Zanzibar: the place looked at goes on the itinerary, and the itinerary on the table. */}
      {item.prop === "sea" && item.steps.some((each) => markOf(each.id) > 0) && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {!sim.moved && now && markOf(now.id) > 0 && (
              <button type="button" className={choice((sim.count & markOf(now.id)) !== 0)} onClick={() => simulate({ count: sim.count ^ markOf(now.id) })} data-testid="stage-mark-place">
                {((sim.count & markOf(now.id)) !== 0 ? BOARD.trip.remove : BOARD.trip.add)(now.label[locale])[locale]}
              </button>
            )}
            {(sim.count > 0 || sim.moved) && (
              <button type="button" className={choice(sim.moved)} aria-pressed={sim.moved} onClick={() => simulate({ moved: !sim.moved })} data-testid="stage-trip">
                {(sim.moved ? BOARD.trip.close : BOARD.trip.open)[locale]}
              </button>
            )}
          </div>
          {sim.count > 0 && (
            <p className="text-sm leading-snug text-ash" aria-live="polite" data-testid="stage-result" data-stops={placesOnTrip(sim).length}>
              {BOARD.trip.count(placesOnTrip(sim).length)[locale]}: {placesOnTrip(sim).map((stop) => stop.label[locale]).join(", ")}
            </p>
          )}
        </div>
      )}
      {/* Legends: the same place of the page, as a phone shows it. */}
      {item.steps.some((each) => each.phone) && step >= 0 && (
        <button type="button" className={choice(sim.moved)} aria-pressed={sim.moved} onClick={() => simulate({ moved: !sim.moved })} data-testid="stage-fone">
          {(sim.moved ? BOARD.view.computer : BOARD.view.phone)[locale]}
        </button>
      )}
      {item.prop === "jewel" && (
        <div role="group" aria-label={BOARD.jewel.choose[locale]}>
          <p className="hq-label mb-2 text-smoke">{BOARD.jewel.choose[locale]}</p>
          <div className="flex flex-wrap gap-2">
            {BOARD.jewel.pieces.map((piece, index) => (
              <button key={piece.pt} type="button" className={choice(sim.view === index)} aria-pressed={sim.view === index} onClick={() => simulate({ view: index })} data-testid={`stage-piece-${index}`}>
                {piece[locale]}
              </button>
            ))}
          </div>
        </div>
      )}
      {item.prop === "watch" && progress > 0.02 && (
        <button type="button" className={choice(false)} onClick={() => go(0)} data-testid="stage-together">
          {stage.together}
        </button>
      )}
      {item.prop === "watch" && progress > 0.35 && (
        <div role="group" aria-label={stage.apart}>
          <p className="hq-label mb-2 text-smoke">{stage.apart}</p>
          <div className="flex flex-wrap gap-2">
            {stage.parts.map((name, index) => (
              <button key={name} type="button" className={choice(part === index)} aria-pressed={part === index} onClick={() => hold(index)} data-testid={`stage-part-${index}`}>
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
      {item.prop === "skin" && words && (
        <div>
          <button type="button" className={choice(sim.moved)} onClick={() => simulate({ moved: !sim.moved })} data-testid={sim.moved ? "stage-undo" : "stage-act"}>
            {(sim.moved ? words.undo : words.act)[locale]}
          </button>
          <p className="mt-2 text-sm leading-snug text-ash" aria-live="polite" data-testid="stage-result">
            {(sim.moved ? words.after : words.before)[locale]}
          </p>
        </div>
      )}
    </div>
  );
}

/** What a work is, in a line: as the catalogue says it, and whose or of what theme. */
export function natureLine(work: Work, stage: ReturnType<typeof useDictionary>["stage"], locale: ReturnType<typeof useLocale>): string {
  const nature = natureOf(work);
  const item = stageOf(work.slug);
  return [nature === "other" ? (work.status?.[locale] ?? stage.natures.other) : stage.natures[nature], item?.collection === "clients" && typeof work.client === "string" ? work.client : item && stage.collections[item.collection]].filter(Boolean).join(" · ");
}

/** Where a work's main button leads: its own address, in another tab; or, without one, what there is to read of it. */
function WayIn({ work, testId = "stage-open" }: { work: Work; testId?: string }) {
  const { stage } = useDictionary();
  const way = wayInto(work);
  if (work.live && (way === "site" || way === "demo"))
    return (
      <a href={work.live} target="_blank" rel="noopener noreferrer" className="hq-action" data-testid={testId} data-way={way}>
        {stage.open[way]} <span aria-hidden="true">↗</span>
      </a>
    );
  return (
    <button type="button" className="hq-action" onClick={useShow.getState().toDossier} data-testid={testId} data-way={way}>
      {stage.open[way]}
    </button>
  );
}

/** What comes after: the next stop of the visitor's route, or what the work itself leads to. Asked; never opened by itself. */
function Next({ item }: { item: StageWork }) {
  const { stage } = useDictionary();
  const locale = useLocale();
  const route = useShow((state) => state.route);
  const [refused, setRefused] = useState("");
  const { open, onRoute, leaveRoute } = useShow.getState();
  if (route) {
    const works = routeWorks(route);
    const next = nextOnRoute(route, item.slug);
    return (
      <section className="border-t border-line pt-4" data-testid="stage-route" data-route={route}>
        <p className="hq-label text-smoke">
          {stage.routes.names[route]} · {stage.routes.at(works.indexOf(item.slug) + 1, works.length)}
        </p>
        {stage.routes.systems[item.slug] && route === "systems" && <p className="mt-1 text-sm text-ash">{stage.routes.systems[item.slug]}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={choice(true)} onClick={onRoute} data-testid="route-next">
            {next ? stage.routes.next(workOf(next)?.title ?? "") : stage.routes.end}
          </button>
          {next && (
            <button type="button" className={choice(false)} onClick={leaveRoute} data-testid="route-leave">
              {stage.routes.leave}
            </button>
          )}
        </div>
      </section>
    );
  }
  const to = workOf(item.next.slug);
  if (!to || refused === item.slug) return null;
  return (
    <section className="border-t border-line pt-4" data-testid="stage-next" data-next={to.slug}>
      <p className="text-sm leading-snug text-ash">{item.next.why[locale]}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={choice(true)} onClick={() => open(to.slug)} data-testid="stage-next-see">
          {stage.see(to.title)}
        </button>
        <button type="button" className={choice(false)} onClick={() => setRefused(item.slug)} data-testid="stage-next-no">
          {stage.keep}
        </button>
      </div>
    </section>
  );
}

/** After the portfolio's two versions: a work again, the archive, the office; or nothing. Nobody says a word, and nothing opens by itself. */
function Ending() {
  const { stage } = useDictionary();
  const before = useShow((state) => state.before);
  const { open, toArchive } = useShow.getState();
  const work = before ? workOf(before) : undefined;
  return (
    <section className="flex flex-wrap gap-2 border-t border-line pt-4" data-testid="stage-ending">
      {work && !isQuietWork(work.slug) && (
        <button type="button" className={choice(false)} onClick={() => open(work.slug)} data-testid="ending-again">
          {stage.ending.again(work.title)}
        </button>
      )}
      <button type="button" className={choice(false)} onClick={toArchive} data-testid="ending-all">
        {stage.archive}
      </button>
      <button type="button" className={choice(false)} onClick={() => useInteraction.getState().requestVisit("contact:office", "office")} data-testid="ending-office">
        {stage.ending.office}
      </button>
    </section>
  );
}

/** A work on the stage, open: what it is, what can be tried of it, and the ways on from it. */
export function StagePanel() {
  const { stage } = useDictionary();
  const locale = useLocale();
  const slug = useShow((state) => state.slug);
  const touched = useShow((state) => state.step >= 0 || state.progress > 0 || state.sim.moved || state.sim.view > 0 || state.sim.count > 1 || state.plan);
  const comparing = useShow((state) => state.paints.on);
  const voice = useShow((state) => state.turn.voice);
  // While something is being tried, nothing else is put forward.
  const trying = useShow((state) => state.turn.phase === "demo");
  const held = useRef<{ x: number; at: number } | null>(null);
  // Back from what was opened over it: to the very control that opened it.
  useEffect(() => {
    const { origin } = useShow.getState();
    if (!origin) return;
    useShow.setState({ origin: null });
    document.querySelector<HTMLElement>(`[data-testid="stage-panel"] [data-testid="${CSS.escape(origin)}"]`)?.focus({ preventScroll: true });
  }, []);
  const work = workOf(slug);
  const item = stageOf(slug);
  if (!work || !item) return null;
  const { reset, toBench, toDossier, toQuote, toArchive, toDuet, drag, grab, callCaio, dismiss } = useShow.getState();
  const alone = isQuietWork(slug);

  // The scene itself is the control: dragged across, it goes along it. Its two ends are a little over half the picture apart.
  const draggable = item.control === "dial" || item.control === "pair" || comparing;
  const line = item.control === "pair" || item.prop === "divider" || comparing;
  const onScene = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggable) return;
    if (event.type === "pointerdown") {
      event.currentTarget.setPointerCapture(event.pointerId);
      held.current = { x: event.clientX, at: useShow.getState().progress };
      grab(true);
    } else if (event.type === "pointerup") {
      held.current = null;
      grab(false);
    } else if (held.current && event.buttons > 0) drag(held.current.at + ((event.clientX - held.current.x) / (event.currentTarget.clientWidth * 0.55)) * (line ? -1 : 1));
  };
  // Escape leaves what is innermost first: the two paints side by side, then Caio's demonstration, then the work.
  const onEscape = () => {
    const { paints, turn, compare } = useShow.getState();
    if (paints.on) compare(false);
    else if (turn.voice === "caio" && turn.phase === "demo") dismiss();
    else return false;
    return true;
  };

  return (
    <PanelShell label={natureLine(work, stage, locale)} title={work.title} testId="stage-panel" layout="aside" scene onScene={onScene} onEscape={onEscape}>
      <div className="flex flex-col gap-4" data-slug={slug} data-control={item.control}>
        <Talk testId="stage-line" />
        {alone && !voice && <p className="text-[0.9375rem] leading-snug text-paper" data-testid="stage-hint">{stage.ending.hint}</p>}
        <Controls key={slug} item={item} title={work.title} />
        <p className="text-sm leading-relaxed text-ash" data-testid="stage-context">
          {item.context[locale]}
          {item.example && <span className="hq-label mt-1.5 block text-smoke">{stage.example}</span>}
        </p>
        {inDuet(slug) && (
          <button type="button" className={`${choice(true)} self-start`} onClick={() => toDuet()} data-testid="stage-duet">
            {stage.duet.compare}
          </button>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <WayIn work={work} />
          <button type="button" className={choice(false)} onClick={() => toBench()} data-testid="stage-inside">
            {stage.inside}
          </button>
          {/* Without an address of its own, the button before these is the sheet already. */}
          {work.live && (
            <button type="button" className={choice(false)} onClick={toDossier} data-testid="stage-dossier">
              {stage.dossier}
            </button>
          )}
        </div>
        {alone ? <Ending /> : !trying && <Next item={item} />}
        <div className="-mb-2 flex flex-wrap gap-x-4 border-t border-line pt-1">
          {touched && (
            <button type="button" className="hq-label hq-link min-h-11" onClick={reset} data-testid="stage-reset">
              {stage.reset}
            </button>
          )}
          {/* Nobody is speaking: he can still be asked, and answers just that. */}
          {!voice && (
            <button type="button" className="hq-label hq-link min-h-11" onClick={callCaio} data-testid="stage-caio">
              {stage.pass.call}
            </button>
          )}
          {!alone && (
            <button type="button" className="hq-label hq-link min-h-11" onClick={toArchive} data-testid="stage-all">
              {stage.archive}
            </button>
          )}
          <button type="button" className="hq-label hq-link min-h-11" onClick={toQuote} data-testid="stage-quote">
            {stage.yours}
          </button>
        </div>
      </div>
    </PanelShell>
  );
}

/** Kavita's two pages, side by side on the bench: which of the two is looked at, on what screen, and the first thing each lets one do. */
export function DuetPanel() {
  const { stage } = useDictionary();
  const locale = useLocale();
  const duet = useShow((state) => state.duet);
  const quiet = useCrew((state) => state.quiet);
  const turn = useShow((state) => state.turn);
  const held = useRef<{ x: number; at: number } | null>(null);
  const { slide, face, setDuetDevice, grab, open, callCaio, dismiss } = useShow.getState();
  const close = useInteraction((state) => state.close);
  const side = sideAt(duet.at);
  const page = side ? pageOf(side) : null;
  const caio = turn.voice === "caio" && !turn.passage;
  const onScene = (event: PointerEvent<HTMLDivElement>) => {
    if (event.type === "pointerdown") {
      event.currentTarget.setPointerCapture(event.pointerId);
      held.current = { x: event.clientX, at: useShow.getState().duet.at };
      grab(true);
    } else if (event.type === "pointerup") {
      // A press and no drag, on one side of the picture: that one.
      const moved = held.current ? Math.abs(event.clientX - held.current.x) : 0;
      held.current = null;
      grab(false);
      if (moved < 6 && event.currentTarget.clientWidth >= 640) face(event.clientX < event.currentTarget.clientWidth * 0.39 ? "product" : "company");
    } else if (held.current && event.buttons > 0) slide(held.current.at + (event.clientX - held.current.x) / (event.currentTarget.clientWidth * 0.32));
  };
  const onEscape = () => {
    if (useShow.getState().turn.voice !== "caio") return false;
    dismiss();
    return true;
  };
  return (
    <PanelShell label={stage.duet.label} title={stage.duet.title} testId="duet-panel" layout="aside" scene onScene={onScene} onEscape={onEscape}>
      <div className="flex flex-col gap-4" data-side={side ?? ""} data-device={duet.device} data-seen={duet.seen.join(",")}>
        <Talk testId="duet-line" hide={["product", "company"]} />
        {duet.lost.length > 0 && (
          <div role="status" data-testid="duet-lost">
            <p className="text-sm leading-snug text-ash">{cannotCompare(duet) ? stage.duet.lost : stage.duet.lostPhone}</p>
            {cannotCompare(duet) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {DUET.filter((each) => !duet.lost.includes(`${each.side}:desktop`)).map((each) => (
                  <button key={each.side} type="button" className={choice(true)} onClick={() => open(each.slug)} data-testid={`duet-instead-${each.side}`}>
                    {stage.duet.open(workOf(each.slug)?.title ?? "")}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2" role="group" aria-label={stage.duet.title}>
          {DUET.map((each) => (
            <button key={each.side} type="button" className={`${choice(side === each.side)} flex-1`} aria-pressed={side === each.side} onClick={() => face(each.side)} data-autofocus={each.side === "product" ? "" : undefined} data-testid={`duet-${each.side}`}>
              {each.name[locale]}
            </button>
          ))}
        </div>
        <Dial value={duet.at} onChange={slide} label={stage.duet.piece} text={page?.name[locale] ?? stage.duet.between} testId="duet-dial" />
        <p className="hq-label hidden text-smoke sm:block">{stage.duet.drag}</p>
        {page && (
          <p className="text-sm leading-snug text-paper" aria-live="polite" data-testid="duet-first">
            <span className="text-ash">{stage.duet.first}: </span>
            {page.first[locale]}
          </p>
        )}
        {/* What a phone does to them: once Caio has been asked, or for whoever goes about it alone. */}
        {!noPhones(duet) && !cannotCompare(duet) && (caio || quiet || duet.refused || duet.device === "phone") && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={stage.duet.device}>
            {(["desktop", "phone"] as const).map((which) => (
              <button key={which} type="button" className={choice(duet.device === which)} aria-pressed={duet.device === which} onClick={() => setDuetDevice(which)} data-testid={`duet-${which}`}>
                {stage.duet[which]}
              </button>
            ))}
          </div>
        )}
        <div className="-mb-2 flex flex-wrap items-center gap-x-4 border-t border-line pt-1">
          {turn.voice !== "caio" && !cannotCompare(duet) && (
            <button type="button" className="hq-label hq-link min-h-11" onClick={callCaio} data-testid="duet-caio">
              {stage.pass.call}
            </button>
          )}
          {page && (
            <button type="button" className="hq-label hq-link min-h-11" onClick={() => open(page.slug)} data-testid="duet-open">
              {stage.duet.open(workOf(page.slug)?.title ?? "")}
            </button>
          )}
          <button type="button" className="hq-label hq-link min-h-11" onClick={close} data-testid="duet-end">
            {stage.duet.end}
          </button>
        </div>
      </div>
    </PanelShell>
  );
}

/** Caio's bench: the work that was on the stage, on each device's screen, or in the layers it is made of. */
export function BenchPanel() {
  const { stage } = useDictionary();
  const locale = useLocale();
  const { slug, bench, device, spread } = useShow();
  const work = workOf(slug);
  const item = stageOf(slug);
  if (!work || !item) return null;
  const { setDevice, setSpread, toDuet } = useShow.getState();
  const layered = hasLayers(slug);
  const inLayers = bench === "layers" && layered;
  return (
    <PanelShell label={stage.bench.title} title={work.title} testId="bench-panel" layout="aside" scene onScene={() => undefined}>
      <div className="flex flex-col gap-4" data-slug={slug} data-bench={inLayers ? "layers" : "screens"} data-device={device}>
        <Talk testId="bench-line" hide={["thanks"]} />
        {layered && (
          <div className="flex gap-2" role="group" aria-label={stage.bench.title}>
            <button type="button" className={choice(!inLayers)} aria-pressed={!inLayers} onClick={() => useShow.getState().setBench("screens")} data-testid="bench-screens">
              {stage.bench.screens}
            </button>
            <button type="button" className={choice(inLayers)} aria-pressed={inLayers} onClick={() => useShow.getState().setBench("layers")} data-testid="bench-layers">
              {stage.bench.layers}
            </button>
          </div>
        )}
        {inLayers ? (
          <div className="space-y-2">
            <Dial value={spread} onChange={setSpread} label={stage.bench.spread} text={stage.percent(Math.round(spread * 100))} testId="bench-spread" />
            <p className="hq-label text-smoke">
              {stage.bench.names.background} · {stage.bench.names.subject} · {stage.bench.names.interface}
            </p>
            <p className="text-sm text-ash">{LAYERS[slug]!.note[locale]}</p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2" role="group" aria-label={stage.bench.screens}>
            {(["desktop", "tablet", "phone"] as const).map((which: Device) => (
              <button key={which} type="button" className={choice(device === which)} aria-pressed={device === which} onClick={() => setDevice(which)} data-autofocus={which === "desktop" ? "" : undefined} data-testid={`bench-${which}`}>
                {stage.devices[which]}
              </button>
            ))}
          </div>
        )}
        {inDuet(slug) && (
          <button type="button" className={`${choice(true)} self-start`} onClick={() => toDuet("caio")} data-testid="bench-duet">
            {stage.duet.compare}
          </button>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
          <WayIn work={work} testId="bench-open" />
          <button type="button" className={choice(false)} onClick={() => useShow.getState().open(slug)} data-testid="bench-back">
            {stage.bench.back}
          </button>
        </div>
      </div>
    </PanelShell>
  );
}

/** Sofia, spoken to from wherever the visitor is: the camera goes to her, and they stay where they are. */
export const talkToSofia = () => {
  const her = interactableById("guide:projects");
  if (her) useInteraction.getState().use(her);
};
/** And Caio, at his bench. */
export const talkToCaio = () => useInteraction.getState().use({ id: "staff:caio", place: "projects", kind: "guide", position: [0, 0, 0], radius: 0, index: 0, slug: caio.definition.id });

/**
 * The bar of the floor: what can be done without talking to anybody. By the lifts, before anything has been opened,
 * the three ways to begin; anywhere else, the work that has the stage. Pointed at, a way in lights the floor towards it.
 */
export function ShowDock({ touch }: { touch: boolean }) {
  const { stage } = useDictionary();
  const locale = useLocale();
  const slug = useShow((state) => state.slug);
  const arriving = useShow((state) => state.hall && !state.begun);
  const quiet = useCrew((state) => state.quiet);
  const work = workOf(slug);
  const speaking = useShow((state) => state.cue !== null);
  // On a phone what Sofia says has the same ways on, where this bar would be.
  if (!work || (touch && speaking)) return null;
  const { open, toArchive, toBench } = useShow.getState();
  const link = "hq-label hq-link inline-flex min-h-11 items-center gap-2 px-1 text-paper";
  const towards = (to: "stage" | "board") => ({
    onPointerEnter: () => useShow.setState({ hint: to }),
    onPointerLeave: () => useShow.setState({ hint: null }),
    onFocus: () => useShow.setState({ hint: to }),
    onBlur: () => useShow.setState({ hint: null }),
  });
  return (
    <nav
      className={`hq-over-scene pointer-events-auto absolute z-20 flex flex-wrap items-center gap-x-5 gap-y-1 border border-line-strong bg-ink/70 px-4 ${touch ? "inset-x-4 bottom-[14.75rem] justify-between" : "bottom-9 right-10"}`}
      aria-label={arriving ? stage.hall.label : work.title}
      data-testid="show-dock"
      data-slug={slug}
      data-hall={arriving}
    >
      {arriving ? (
        <>
          <button type="button" className={`${link} text-signal`} onClick={toArchive} {...towards("board")} data-testid="dock-choose">
            {stage.hall.choose}
          </button>
          {quiet ? (
            <button type="button" className={link} onClick={() => open(slug)} {...towards("stage")} data-testid="dock-explore">
              {stageOf(slug)?.explore?.[locale] ?? stage.explore(work.title)}
            </button>
          ) : (
            <>
              <button type="button" className={link} onClick={talkToSofia} data-testid="dock-sofia">
                {stage.hall.guided}
              </button>
              <button type="button" className={link} onClick={useShow.getState().hush} data-testid="dock-alone">
                {stage.sofia.alone}
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <button type="button" className={`${link} text-signal`} onClick={() => open(slug)} {...towards("stage")} data-testid="dock-explore">
            {stageOf(slug)?.explore?.[locale] ?? stage.explore(work.title)}
          </button>
          <button type="button" className={link} onClick={() => toBench()} data-testid="dock-inside">
            {stage.inside}
          </button>
          {work.live && (
            <a href={work.live} target="_blank" rel="noopener noreferrer" className={link} data-testid="dock-site">
              {stage.open[wayInto(work)]} <span aria-hidden="true">↗</span>
            </a>
          )}
          <button type="button" className={link} onClick={toArchive} data-testid="dock-all">
            {touch ? stage.archive : stage.all}
          </button>
        </>
      )}
    </nav>
  );
}

/** What is said out in the room: Sofia's one question to whoever arrives, her answer when she is called, and the lit way, in words. */
export function ShowCue({ touch }: { touch: boolean }) {
  const { stage } = useDictionary();
  const locale = useLocale();
  const cue = useShow((state) => state.cue);
  const slug = useShow((state) => state.slug);
  const lead = useShow((state) => state.lead);
  if (!cue) return null;
  const title = workOf(slug)?.title ?? "";
  const { open, toArchive, say, dropLead, openLead, hush } = useShow.getState();
  const explore = { id: "start", label: stageOf(slug)?.explore?.[locale] ?? stage.explore(title), onChoose: () => open(slug) };
  const alone = { id: "alone", label: stage.sofia.alone, onChoose: hush };
  const answers =
    cue.id === "way"
      ? [
          { id: "open", label: stage.way.open, onChoose: openLead },
          { id: "stop", label: stage.way.stop, onChoose: dropLead },
        ]
      : cue.id === "called"
        ? [{ id: "sofia", label: stage.hall.guided, onChoose: talkToSofia }, { id: "caio", label: stage.sofia.wants.caio.title, onChoose: talkToCaio }, { id: "all", label: stage.all, onChoose: toArchive }]
        : [explore, { id: "other", label: stage.sofia.other, onChoose: talkToSofia }, alone];
  const line = cue.id === "way" ? stage.way.to[lead?.to ?? "stage"] : cue.id === "called" ? stage.sofia.called : (stageOf(slug)?.explore ? stage.sofia.welcome : (scriptOf(slug)?.opens[locale] ?? stage.sofia.talk));
  return (
    <SpeakerCard id={cue.id} who={cue.who} touch={touch} onDismiss={() => (cue.id === "way" ? dropLead() : say(null))} testId="show-cue" beside>
      <ShowSaying who={cue.who} testId="show-line">
        {line}
      </ShowSaying>
      <div className="mt-3">
        <Answers testId="show" touch={touch} answers={answers} />
      </div>
    </SpeakerCard>
  );
}
