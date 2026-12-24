"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { SPECIALISTS } from "@/data/characters";
import { worksOf } from "@/data/portfolio";
import { COVER_IMAGES } from "@/game/world/floors/lab/covers";
import { stepExperiment } from "@/game/world/floors/lab/experiments";
import { gallerySurface, type Rect } from "@/game/world/floors/lab/galleryView";
import { panelHead } from "@/game/world/floors/lab/galleryWords";
import { useDictionary, useLocale } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { useNeural } from "@/store/neural";
import { Academy } from "./showcase/Academy";
import { Clip } from "./showcase/Clip";
import { Clone } from "./showcase/Clone";
import { Company } from "./showcase/Company";
import { HowView } from "./showcase/HowView";
import { BlackHole, Cover, Film, Plain } from "./showcase/Pictures";
import { preloadImages, useReducedMotion, type ExperimentProps } from "./showcase/shared";
import { PanelShell } from "./PanelShell";

const two = (value: number) => String(value).padStart(2, "0");

/** What is done with each experiment, by its slug; one the gallery has nothing made for is shown plainly. */
const EXPERIENCES: Readonly<Record<string, ComponentType<ExperimentProps>>> = {
  "llm-interview-academy": Academy,
  "my-company-ai": Company,
  "rick-clone": Clone,
  "buraco-negro": BlackHole,
  "vorcaro-film": Film,
  milclip: Clip,
};

/** Narrower than this on the screen (pixels), the scene's panel is too small to work on: the interface takes the whole screen instead. */
const WIDE_ENOUGH = 940;
const TALL_ENOUGH = 560;
/** No smaller than this under a finger (pixels). */
const TARGET = 44;

const px = (rect: Rect, box: { width: number; height: number }) => ({
  left: Math.round(rect.left * box.width),
  top: Math.round(rect.top * box.height),
  width: Math.round(rect.width * box.width),
  height: Math.round(rect.height * box.height),
});

/**
 * The Lab's gallery of experiments, looked at (game/world/floors/lab/Showcase.ts). One
 * installation, six states: the camera stands square before the long panel, and this is laid on
 * the panel itself — its box is the panel's projection in the picture (lab/galleryView.ts), so
 * the scene's panel and the interface are one thing, and the scene's own painting of the same
 * words gives way to it. Each experiment shows what it is and has one thing to do that changes
 * what is seen; "how I built it" takes the panel for a while and gives it back as it was. The
 * six small pictures on the bench are six buttons, laid on them; Escape (and its own button)
 * closes how-it-was-built first, and then the gallery.
 *
 * On a narrow or upright screen the panel would be too small to work on: there the interface is
 * a stage over the whole screen — the picture first, then what is done with it, then the six in
 * a strip that scrolls sideways, with which of how many is shown.
 *
 * One experiment is chosen at a time, in one place (store/interaction: `experiment`); it is
 * kept while the page lives, so whoever comes back finds the one they left. Only the one shown
 * is mounted: leaving it ends whatever it was doing.
 */
export function ShowcasePanel() {
  const { showcase, walls, neural } = useDictionary();
  // Come to from a light of the Neural Core, the gallery closes back to it: the same light, the core as it was left.
  const fromCore = useNeural((state) => state.away !== null);
  const locale = useLocale();
  const works = worksOf("lab");
  const slug = useInteraction((state) => state.experiment);
  const choose = useInteraction((state) => state.chooseExperiment);
  const reading = useInteraction((state) => state.sheet);
  const setSheet = useInteraction((state) => state.setSheet);
  const arrived = useInteraction((state) => state.surface);
  const setCovered = useInteraction((state) => state.setCovered);
  const close = useInteraction((state) => state.close);
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const total = works.length;
  const at = Math.max(0, works.findIndex((work) => work.slug === slug));
  const work = works[at];

  // The picture's size, measured: where the panel and the six small pictures fall in it follows.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      if (width > 0 && height > 0) setBox((before) => (before && before.width === width && before.height === height ? before : { width, height }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const surface = box ? gallerySurface(box.width / box.height, 0, total) : null;
  const laid = box && surface ? { panel: px(surface.panel, box), thumbs: surface.thumbs.map((rect) => px(rect, box)) } : null;
  const mode: "panel" | "stage" | null = !box || !laid ? null : laid.panel.width >= WIDE_ENOUGH && box.height >= TALL_ENOUGH ? "panel" : "stage";
  const ready = mode === "stage" || (mode === "panel" && arrived);

  // The pictures the six are drawn from are asked for at once: changing to one shows it, not an empty frame.
  useEffect(() => preloadImages(Object.values(COVER_IMAGES)), []);

  // A stage covers the scene: its panel stops tracing behind it.
  useEffect(() => {
    setCovered(mode === "stage");
    return () => setCovered(false);
  }, [mode, setCovered]);

  // Once it can be used, the keyboard is on what is done with the experiment.
  useEffect(() => {
    if (!ready) return;
    const element = root.current;
    if (!element || element.contains(document.activeElement)) return;
    element.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
  }, [ready]);

  // The arrows go through the six, unless what has the focus uses them itself (a mark, the
  // window of a cut); Enter does what the experiment is for when nothing of its own has the focus.
  useEffect(() => {
    if (!ready || reading || total === 0) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const element = root.current;
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        if (active?.closest("[data-arrows]")) return;
        // Among the six, they go from the one that has the focus (Tab may have left it on another
        // than the one shown), and the focus goes with the choice.
        const held = active?.closest<HTMLElement>('[data-testid="showcase-items"] button');
        const from = held ? works.findIndex((item) => held.dataset.testid === `showcase-item-${item.slug}`) : -1;
        const next = works[stepExperiment(from >= 0 ? from : at, event.key === "ArrowRight" ? 1 : -1, total)];
        if (!next) return;
        event.preventDefault();
        choose(next.slug, "bench");
        if (held) element?.querySelector<HTMLElement>(`[data-testid="showcase-item-${next.slug}"]`)?.focus({ preventScroll: true });
      } else if (event.key === "Enter" && (!active || !element?.contains(active))) {
        event.preventDefault();
        element?.querySelector<HTMLElement>('[data-testid="showcase-action"]')?.click();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, reading, at, total, works, choose]);

  if (!work) return null;
  const head = panelHead(work, at, total, showcase, walls.experiment, locale);
  const own = showcase.pieces[work.slug];
  const nameOf = (item: (typeof works)[number]) => {
    const piece = showcase.pieces[item.slug];
    return piece ? (piece.subtitle ? `${piece.name}: ${piece.subtitle}` : piece.name) : item.title;
  };
  const Experience = EXPERIENCES[work.slug] ?? Plain;
  const position = showcase.position(two(at + 1), two(total));

  const closeHow = () => {
    setSheet(false);
    // The focus goes back to what opened it, once the experiment is shown again.
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[data-testid="showcase-how"]')?.focus({ preventScroll: true }));
  };

  const exit = (
    <button type="button" className="gx-exit" onClick={() => useNeural.getState().fromGallery() || close()} data-testid="showcase-exit" data-back={fromCore ? "core" : "hall"}>
      <span>Esc</span>
      <span>{fromCore ? neural.back : showcase.exit}</span>
    </button>
  );
  const says = own && (
    <p className="gx-says" data-testid="showcase-says">
      <b>{showcase.says(SPECIALISTS.lab.name)}</b>
      {own.says}
    </p>
  );

  return (
    <PanelShell
      label={showcase.title}
      title={`${position} · ${nameOf(work)}`}
      testId="showcase-panel"
      layout="surface"
      scene
      onEscape={() => {
        if (!reading) return useNeural.getState().fromGallery();
        closeHow();
        return true;
      }}
    >
      <div ref={root} className="gx" data-mode={mode ?? "panel"} data-ready={ready} data-slug={work.slug} data-index={at} data-reading={reading} data-testid="showcase-surface">
        {mode === "stage" && (
          // Which of how many is said once, over the experiment's name.
          <div className="gx-head">{exit}</div>
        )}
        {mode && laid && (
          <div
            className="gx-panel"
            data-through={work.slug === "buraco-negro" && !reading}
            style={mode === "panel" ? { ...laid.panel, fontSize: laid.panel.width / 100 } : undefined}
            data-testid="showcase-stage"
          >
            <Experience key={work.slug} work={work} head={head} words={showcase} mode={mode} active={!reading} reduced={reduced} onHow={() => setSheet(true)} />
            {reading && <HowView work={work} name={nameOf(work)} onBack={closeHow} />}
          </div>
        )}
        {mode === "stage" && says}
        {mode && laid && (
          <div role="group" aria-label={showcase.choose} className={mode === "stage" ? "gx-strip" : "gx-thumbs"} data-testid="showcase-items">
            {works.map((item, index) => {
              const on = index === at;
              const rect = laid.thumbs[index];
              // Laid on the bench's own picture, and never smaller than a finger.
              const style =
                mode === "panel" && rect
                  ? { left: rect.left, top: rect.top - Math.max(0, (TARGET - rect.height) / 2), width: rect.width, height: Math.max(TARGET, rect.height) }
                  : undefined;
              return (
                <button
                  key={item.slug}
                  type="button"
                  className="gx-thumb"
                  style={style}
                  aria-pressed={on}
                  aria-label={showcase.item(two(index + 1), nameOf(item))}
                  onClick={() => choose(item.slug, "bench")}
                  data-testid={`showcase-item-${item.slug}`}
                >
                  {mode === "stage" && (
                    <>
                      <span className="gx-thumb-picture">
                        <Cover slug={item.slug} fallback={item.image} />
                      </span>
                      <span className="gx-thumb-number">{two(index + 1)}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {mode === "panel" && says}
        {mode === "panel" && exit}
      </div>
    </PanelShell>
  );
}
